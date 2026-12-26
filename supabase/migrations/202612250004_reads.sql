create function public.browse(section text,f jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path=pg_catalog,app,pg_temp as $$
declare u uuid:=auth.uid(); who profiles; level text; staff boolean; admin boolean; off_n int:=least(5000,greatest(0,coalesce((f->>'page')::int,0)))*12; outp jsonb; k uuid:=(f->>'id')::uuid; q text:=left(trim(f->>'q'),100);
begin
 select * into who from profiles where id=u;
 select role into level from roles where member=u;
 staff:=coalesce(level is not null and auth.jwt()->>'aal'='aal2' and not who.suspended,false);
 admin:=staff and level in ('admin','super_admin');
 if section='context' then
 return jsonb_build_object('userId',u,'profile',case when who.id is not null then to_jsonb(who) end,'role',level,'staff',staff,'admin',admin,'unread',(select count(*) from notifications where member=u and not seen),'settings',(select to_jsonb(s)-'retention_days' from settings s),'categories',(select jsonb_agg(name order by name) from categories where active),'locations',(select jsonb_agg(l order by district) from locations l),'rules',(select jsonb_agg(r order by kind) from rules r));
 elsif section in ('needs','saved') then
 select jsonb_agg(card(d::needs,u)) into outp from (
 select n.* from visible n join locations l on n.district=l.district
 where (section='needs' or exists(select from saved where member=u and need=n.id))
 and (k is null or n.id=k) and (f->>'org' is null or exists(select from eligible a where a.id=n.application and a.org=(f->>'org')::uuid))
 and (nullif(q,'') is null or to_tsvector('simple',n.title||' '||n.description) @@ plainto_tsquery('simple',q) or position(lower(q) in lower(n.title||' '||n.district||' '||n.category))>0)
 and (nullif(f->>'category','') is null or n.category=f->>'category')
 and (nullif(f->>'district','') is null or n.district=f->>'district')
 and (nullif(f->>'province','') is null or l.province=f->>'province')
 and (nullif(f->>'priority','') is null or n.priority=f->>'priority')
 and (nullif(f->>'kind','') is null or exists(select from items where need=n.id and kind=f->>'kind'))
 and (nullif(f->>'since','') is null or n.created>= (f->>'since')::date)
 and (nullif(f->>'progress','') is null or progress(n.id)>= (f->>'progress')::int)
 and (k is not null or case when nullif(f->>'status','') is null then n.status in ('published','in_progress') when f->>'status'='all' then true else n.status=f->>'status' end)
 order by case when f->>'sort'='Deadline' then n.deadline end,case when f->>'sort'='Progress' then progress(n.id) end desc,n.created desc,n.id limit 13 offset off_n)d;
 elsif section='organizations' then
 select jsonb_agg(b) into outp from (select o.* from organizations o,settings s where s.live and (k is null or o.id=k) and exists(select from eligible where org=o.id) order by o.name,o.id limit 13 offset off_n)b;
 else
 perform ensure(who.id is not null and who.deleted_at is null);
 if section='notifications' then
 select jsonb_agg(b) into outp from (select * from notifications where member=u order by created desc,id limit 13 offset off_n)b;
 elsif section in ('applications','verification') then
 select jsonb_agg(to_jsonb(b)||jsonb_build_object('name',o.name,'representative',(select name from profiles where id=b.owner),'eligible',exists(select from eligible where id=b.id),'media',coalesce((select jsonb_agg(jsonb_build_object('id',id,'purpose',purpose)) from media where retired_at is null and application=b.id),'[]'),'reviews',case when staff and section='verification' then (select jsonb_agg(r) from (select * from reviews where application=b.id order by created desc limit 20)r) end)) into outp from (select * from applications where case when section='applications' then owner=u else staff end order by (status in ('submitted','reviewing')) desc,created desc,id limit 13 offset off_n)b left join organizations o on b.org=o.id;
 elsif section in ('mine','moderation') then
 select jsonb_agg(card(b::needs,u,true)) into outp from (select n.* from needs n join applications a on n.application=a.id where case when section='mine' then a.owner=u else staff end and (k is null or n.id=k) order by (n.status='pending') desc,n.modified desc,n.id limit 13 offset off_n)b;
 elsif section in ('incoming','outgoing','disputes') then
 select jsonb_agg(b) into outp from (select c.*,i.label,i.unit,n.title,n.id need,a.owner,pr.name donor_name,case when i.kind='Money' and c.status in ('accepted','scheduled') and exists(select from visible where id=n.id) then (select instructions from payments where need=n.id and verified_by is not null) end payment,
 (select jsonb_agg(e) from events e where e.contribution=c.id) history
 from contributions c join profiles pr on pr.id=c.donor join items i on c.item=i.id join needs n on i.need=n.id join applications a on n.application=a.id where case section when 'incoming' then a.owner=u when 'outgoing' then c.donor=u else staff and c.status='disputed' end order by c.modified desc,c.id limit 13 offset off_n)b;
 elsif section in ('tickets','cases') then
 select jsonb_agg(b) into outp from (select * from cases where case when section='tickets' then owner=u else staff and (admin or kind not in ('privacy','deletion')) end order by (status='resolved'),created desc,id limit 13 offset off_n)b;
 elsif section='admin' then
 perform ensure(admin);
 return jsonb_build_object('accounts',(select jsonb_agg(b) from (select p.*,coalesce(r.role,'member') role from profiles p left join roles r on p.id=r.member order by p.accepted_at desc,p.id limit 13 offset off_n)b),
 'organizations',(select jsonb_agg(b) from (select * from organizations order by name,id limit 13 offset off_n)b),
 'audit',(select jsonb_agg(b) from (select * from audit order by id desc limit 13 offset off_n)b),
 'categories',(select jsonb_agg(c order by name) from categories c),'settings',(select to_jsonb(s) from settings s),
 'counts',jsonb_build_object('Members',(select count(*) from profiles),'Pending requests',(select count(*) from needs where status='pending'),'Open cases',(select count(*) from cases where status<>'resolved')));
 else perform ensure(false);end if;
 end if;
 return coalesce(outp,'[]');
end$$;
revoke execute on function public.browse from public;
grant execute on function public.browse to anon,authenticated;
create function public.media_path(actor uuid,assured boolean,file_id uuid) returns text language sql stable security definer set search_path=pg_catalog,app,pg_temp as $$
select m.path from media m left join needs n on n.id=m.need join applications a on a.id=coalesce(n.application,m.application)
where m.id=file_id and m.retired_at is null and ((m.approved and m.purpose='photo' and exists(select from visible where id=n.id)) or (exists(select from profiles where id=actor and not suspended) and (actor=a.owner or (assured and exists(select from roles where member=actor)))))
$$;
revoke execute on function public.media_path from public,anon,authenticated;
grant execute on function public.media_path to service_role;
create function app.expire() returns void language plpgsql set search_path=pg_catalog,app,pg_temp as $$
declare rec record;
begin
 for rec in select id,owner,expires from applications a where status='approved' and expires>now() and expires<=now()+interval '30 days' and not exists(select from audit where operation='renewal_notice' and subject=a.id and created>=a.expires-interval '30 days') loop
 insert into audit(operation,subject) values('renewal_notice',rec.id);
 perform notify_user(rec.owner,'Please renew verification before '||rec.expires::date);
 end loop;
 for rec in update applications set status='expired' where status='approved' and expires<=now() returning owner loop perform notify_user(rec.owner,'Verification expired');end loop;
 for rec in update needs set status='expired',modified=now() where status in ('published','in_progress','pending') and deadline<current_date returning id,title,application loop
 perform notify_user((select owner from applications where id=rec.application),rec.title||' • expired');
 end loop;
 for rec in update contributions c set status='expired',modified=now() where status='pledged' and (created<now()-interval '7 days' or exists(select from items i join needs n on n.id=i.need where i.id=c.item and n.status='expired')) returning id,donor loop
 insert into events(contribution,status) values(rec.id,'expired'); perform notify_user(rec.donor,'Pledge expired');
 end loop;
 delete from notifications where seen and created<now()-(select retention_days from settings)*interval '1 day';
 delete from receipts where created<now()-interval '90 days';
end$$;
revoke execute on function app.expire from public,anon,authenticated;
