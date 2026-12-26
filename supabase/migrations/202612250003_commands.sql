set search_path=app,pg_catalog;
create function contribute(u uuid,staff boolean,op text,p jsonb) returns uuid language plpgsql set search_path=pg_catalog,app,pg_temp as $$
declare c contributions; n needs; t totals; own uuid; dest text:=p->>'status'; k uuid; s settings; closed record; donor boolean; recipient boolean; resolving boolean:=false;
begin
 select * into s from settings for share;
 if op='pledge' then k:=(p->>'item')::uuid;else select item into k from contributions where id=(p->>'id')::uuid; end if;
 select * into n from needs where id=(select need from items where id=k) for update;
 perform ensure(found);
 select * into t from totals where id=k;
 select owner into own from applications where id=n.application for share;
 if op='pledge' then
 perform ensure(u<>own and s.offers and (s.money or t.kind<>'Money') and n.status in ('published','in_progress') and exists(select from visible where id=n.id),'UNAVAILABLE');
 perform ensure((p->>'qty')::bigint between 1 and t.remaining,'CAPACITY');
 insert into contributions(item,donor,qty,anonymous,message) values(k,u,(p->>'qty')::bigint,coalesce((p->>'anonymous')::boolean,true),left(p->>'message',400)) returning * into c;
 else
 select * into c from contributions where id=(p->>'id')::uuid for update;
 donor:=u=c.donor;recipient:=u=own;
 resolving:=c.status='disputed' and staff and not donor and not recipient and dest in ('confirmed','cancelled');
 perform ensure(resolving or (recipient and ((c.status='pledged' and dest in ('accepted','declined')) or (c.status='delivered' and dest='confirmed'))) or (donor and c.status in ('accepted','scheduled') and dest='delivered') or ((donor or recipient) and ((dest='scheduled' and c.status='accepted') or (dest='cancelled' and c.status in ('pledged','accepted','scheduled')) or (dest='disputed' and c.status in ('accepted','scheduled','delivered')))),'INVALID_STATE');
 if dest in ('accepted','scheduled','delivered','confirmed') then
 perform ensure((s.money or t.kind<>'Money') and exists(select from eligible where id=n.application) and (n.status in ('published','in_progress','expired') or resolving),'UNAVAILABLE');
 end if;
 if dest='accepted' then
 perform ensure(s.offers and exists(select from visible where id=n.id) and exists(select from profiles where id=c.donor and not suspended),'UNAVAILABLE');
 perform ensure(c.qty<=t.remaining,'CAPACITY');
 elsif dest='scheduled' then perform ensure((p->>'schedule')::timestamptz>now(),'INVALID_INPUT');
 elsif dest='disputed' then insert into cases(owner,kind,contribution,need,reason,body) values(u,'dispute',c.id,n.id,'Delivery',field(p,'body',5));
 elsif resolving then
 update cases set status='resolved',decision=field(p,'reason',5) where contribution=c.id and kind='dispute' and status<>'resolved';perform ensure(found);
 end if;
 update contributions set status=dest,modified=now(),schedule=case when dest='scheduled' then (p->>'schedule')::timestamptz else schedule end where id=c.id returning * into c;
 if dest in ('accepted','confirmed') and n.status in ('published','in_progress','expired') then
 update needs set status=case when progress(n.id)=100 then 'fulfilled' when n.status='expired' then 'expired' else 'in_progress' end,modified=now() where id=n.id;
 if progress(n.id)=100 then
 for closed in update contributions set status='declined',modified=now() where item in (select id from items where need=n.id) and status='pledged' returning contributions.id,contributions.donor loop
 insert into events(contribution,actor,status) values(closed.id,u,'declined');
 perform notify_user(closed.donor,n.title||' • declined');
 end loop;
 end if;
 end if;
 end if;
 insert into events(contribution,actor,status) values(c.id,u,c.status);
 if own<>u then perform notify_user(own,n.title||' • '||c.status);end if;
 if c.donor<>u then perform notify_user(c.donor,n.title||' • '||c.status);end if;
 return c.id;
end$$;
create function public.command(actor uuid,assured boolean,op text,p jsonb,nonce uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,app,pg_temp as $$
declare u uuid:=actor; who profiles; level text; staff boolean; admin boolean; target uuid:=(p->>'id')::uuid; prev receipts; erase_id uuid; answer jsonb; hash text:=encode(sha256(convert_to(p::text,'UTF8')),'hex'); ticket cases; n needs; a applications; purpose text:=p->>'purpose';
begin
 perform ensure(u is not null and nonce is not null and octet_length(p::text)<=32000,'INVALID_INPUT');
 perform pg_advisory_xact_lock(hashtextextended(u::text,42));
 select * into who from profiles where id=u;
 perform ensure(op='profile' or who.id is not null,'ONBOARD');
 perform ensure(who.id is null or (who.deleted_at is null and (not who.suspended or op in ('case','read'))),'SUSPENDED');
 select * into prev from receipts where receipts.actor=u and key=nonce;
 if found then perform ensure(op=prev.operation and prev.payload_hash=hash,'KEY_REUSED');return prev.result; end if;
 perform ensure((select count(*) from audit where audit.actor=u and created>now()-interval '1 minute')<45 and (op not in ('case','apply','pledge','file') or (select count(*) from audit where audit.actor=u and operation=op and created>now()-interval '1 hour')<30),'RATE_LIMIT');
 select role into level from roles where member=u;
 staff:=coalesce(assured and level is not null and not who.suspended,false);
 admin:=staff and level in ('admin','super_admin');
 if op='profile' then
 perform ensure(who.id is not null or (p->>'accept')::boolean,'ACCEPT_TERMS');
 insert into profiles(id,name,language,alerts) values(u,field(p,'name',2,80),field(p,'language'),coalesce((p->>'alerts')::boolean,true))
 on conflict(id) do update set name=excluded.name,language=excluded.language,alerts=excluded.alerts;
 target:=u;
 elsif op in ('apply','submit','verify') then target:=verify_action(u,staff,op,p);
 elsif op in ('draft','transition','update','approve_update') then target:=need_action(u,staff,op,p);
 elsif op in ('pledge','move') then target:=contribute(u,staff,op,p);
 elsif op='retire_file' then
 select * into n from needs where id=(select m.need from media m where m.id=target) for update;
 select * into a from applications where id=coalesce(n.application,(select m.application from media m where m.id=target)) for update;
 perform ensure(a.owner=u and coalesce(n.status,a.status)='draft');
 update media set retired_at=now(),approved=false where id=target and retired_at is null; perform ensure(found);
 elsif op='file' then
 perform ensure(target is not null and (select count(*) from media where retired_at is null and (need=(p->>'need')::uuid or application=(p->>'application')::uuid))<10,'FILE_LIMIT');
 if purpose='authorization' then
 select * into a from applications where id=(p->>'application')::uuid for update;
 perform ensure(a.owner=u and a.status='draft');
 insert into media(id,application,purpose,path) values(target,a.id,purpose,u||'/'||target||'.jpg');
 else
 select * into n from needs where id=(p->>'need')::uuid for update;
 perform ensure(exists(select from applications where owner=u and id=n.application) and ((n.status='draft' and purpose in ('photo','support')) or (n.status='fulfilled' and purpose='completion')));
 insert into media(id,need,purpose,path) values(target,n.id,purpose,u||'/'||target||'.jpg');
 end if;
 elsif op='save' then
 if (p->>'saved')::boolean then perform ensure(exists(select from visible where id=target));insert into saved values(u,target) on conflict do nothing;
 else delete from saved where member=u and need=target;end if;
 elsif op='read' then update notifications set seen=true where member=u and (target is null or id=target) and not seen;
 elsif op='case' then
 if p->>'kind'='report' then perform ensure(exists(select from visible where id=target) and p->>'reason' in ('Fraud','Unsafe','Duplicate','Privacy','Other'),'INVALID_INPUT');
 elsif p->>'kind'='appeal' then perform ensure(exists(select from applications where owner=u and id=target) or exists(select from needs join applications on applications.id=needs.application where owner=u and needs.id=target));
 else perform ensure(p->>'kind' in ('privacy','deletion') and target is null);end if;
 insert into cases(owner,kind,reason,body,need,application) values(u,p->>'kind',field(p,'reason',2,100),field(p,'body',5), (select id from needs where id=target),(select id from applications where id=target)) returning id into target;
 elsif op='resolve' then
 select * into ticket from cases where id=target for update;
 perform ensure(staff and ticket.owner<>u and ticket.kind<>'dispute' and (ticket.kind not in ('privacy','deletion') or admin) and not exists(select from needs n1 join applications a1 on a1.id=n1.application where n1.id=ticket.need and a1.owner=u));
 perform ensure((ticket.status='open' and p->>'status'='investigating') or (ticket.status='investigating' and p->>'status'='resolved'),'INVALID_STATE');
 if ticket.kind='deletion' and p->>'status'='resolved' and (p->>'erase')::boolean then
 perform ensure(not exists(select from roles where member=ticket.owner) and not exists(select from contributions c join items i on i.id=c.item join needs d on d.id=i.need join applications x on x.id=d.application where (c.donor=ticket.owner or x.owner=ticket.owner) and c.status in ('pledged','accepted','scheduled','delivered','disputed')),'ACTIVE_OFFERS');
 update profiles set name='Deleted member',deleted_at=now(),suspended=true,alerts=false where id=ticket.owner;
 update applications set statement='',contact='',reference='',status='revoked' where owner=ticket.owner;
 erase_id:=ticket.owner;
 delete from saved where member=ticket.owner;
 delete from notifications where member=ticket.owner;
 end if;
 update cases set status=p->>'status',decision=field(p,'reason',5) where id=target;
 perform notify_user(ticket.owner,ticket.kind||' • '||(p->>'status'));
 else
 perform ensure(admin);
 if op='role' then
 perform ensure(level='super_admin' and u<>target);
 delete from roles where member=target;
 if field(p,'role')<>'member' then insert into roles values(target,p->>'role');end if;
 elsif op='suspend' then
 perform ensure(u<>target and (level='super_admin' or not exists(select from roles where member=target)));
 update profiles set suspended=(p->>'value')::boolean where id=target and deleted_at is null;perform ensure(found);
 elsif op='organization' then
 perform ensure(not exists(select from applications where org=target and owner=u));
 update organizations set active=(p->>'value')::boolean where id=target;perform ensure(found);
 elsif op='category' then insert into categories values(field(p,'name',2,50),(p->>'value')::boolean) on conflict(name) do update set active=excluded.active;
 elsif op='rule' then update rules set instructions=field(p,'instructions',5,500),evidence=(p->>'value')::boolean where kind=p->>'kind';perform ensure(found);
 elsif op='settings' then
 perform ensure(level='super_admin' or not (p ?| array['live','money','retention_days']));
 perform ensure(not(coalesce((p->>'live')::boolean,false) or coalesce((p->>'money')::boolean,false)) or (p->>'approved')::boolean,'CHECK_REQUIRED');
 update settings set live=coalesce((p->>'live')::boolean,live),money=coalesce((p->>'money')::boolean,money),publications=coalesce((p->>'publications')::boolean,publications),offers=coalesce((p->>'offers')::boolean,offers),retention_days=coalesce((p->>'retention_days')::int,retention_days);
 else perform ensure(false,'UNKNOWN_ACTION');end if;
 end if;
 insert into audit(actor,operation,subject,detail) values(u,op,target,case when op in ('settings','role','suspend','organization','category','rule') then left(p::text,650) else left(p->>'status',30) end);
 answer:=jsonb_strip_nulls(jsonb_build_object('id',target,'erase_id',erase_id));
 insert into receipts values(u,nonce,op,hash,answer,now());
 return answer;
end$$;
revoke execute on all functions in schema app from public,anon,authenticated;
revoke execute on function public.command from public,anon,authenticated;
grant execute on function public.command to service_role;
reset search_path;
