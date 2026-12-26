set search_path=app,pg_catalog;
create function ensure(ok boolean,code text default 'FORBIDDEN') returns void language plpgsql as $$
begin if ok is not true then raise exception '%',code using errcode='P0001';end if; end$$;
create function field(p jsonb,k text,lo int default 1,hi int default 2000) returns text language plpgsql immutable as $$
declare v text:=trim(p->>k); begin perform app.ensure(length(v) between lo and hi and jsonb_typeof(p->k)='string','INVALID_INPUT'); return v; end$$;
create function notify_user(u uuid,msg text) returns void language sql as $$
 insert into app.notifications(member,body) select id,msg from app.profiles where id=u and alerts and deleted_at is null
$$;
create view eligible as select a.* from applications a join profiles p on p.id=a.owner left join organizations o on o.id=a.org
where a.status='approved' and a.expires>now() and not p.suspended and p.deleted_at is null and (a.org is null or (o.active and exists(select from memberships m where m.application=a.id and m.org=o.id and m.member=a.owner)));
create view totals as select i.*,coalesce(c.pledged,0)::bigint pledged,coalesce(c.reserved,0)::bigint reserved,coalesce(c.confirmed,0)::bigint confirmed,(i.target-coalesce(c.confirmed,0)-coalesce(c.reserved,0))::bigint remaining
from items i left join lateral(select sum(qty) filter(where status='pledged') pledged,sum(qty) filter(where status in ('accepted','scheduled','delivered','disputed')) reserved,sum(qty) filter(where status='confirmed') confirmed from contributions where item=i.id)c on true;
create view visible as select n.* from needs n join eligible a on a.id=n.application cross join settings s
where s.live and (n.status='completed' or (n.status in ('published','in_progress','fulfilled') and n.deadline>=current_date)) and (s.money or not exists(select from items where need=n.id and kind='Money'));
create function progress(n uuid) returns int stable language sql as $$
 select coalesce(floor(avg(100.0*confirmed/target)),0)::int from app.totals where need=n
$$;
create function card(n app.needs,u uuid,internal boolean default false) returns jsonb stable language sql set search_path=pg_catalog,app,pg_temp as $$
 select (to_jsonb(n)-'reason'-'application')||jsonb_build_object('org',o.id,'requester',coalesce(o.name,'Verified individual'),'progress',progress(n.id),
 'saved',exists(select from saved where member=u and need=n.id),
 'items',coalesce((select jsonb_agg(t order by t.id) from totals t where need=n.id),'[]'),
 'media',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'purpose',purpose) order by created) from media m where retired_at is null and need=n.id and (internal or (purpose='photo' and approved))),'[]'),
 'updates',coalesce((select jsonb_agg(b order by b.created desc) from (select id,body,approved,created from updates where need=n.id and (internal or approved) order by created desc limit 20)b),'[]'))
 ||case when internal then jsonb_build_object('application',n.application,'reason',n.reason,'owner',a.owner,'payment',(select instructions from payments where need=n.id),'duplicate',exists(select from needs d where d.id<>n.id and lower(d.title)=lower(n.title) and d.district=n.district and d.status not in ('archived','cancelled'))) else '{}' end
 from applications a left join organizations o on o.id=a.org where a.id=n.application
$$;
create function verify_action(u uuid,staff boolean,op text,p jsonb) returns uuid language plpgsql set search_path=pg_catalog,app,pg_temp as $$
declare a applications; oid uuid; k text; dest text:=p->>'status'; independent boolean:=coalesce((p->>'independent')::boolean,false); r rules;
begin
 if p->>'id' is not null then
 select * into a from applications where id=(p->>'id')::uuid for update;
 perform ensure(found);
 end if;
 if op='apply' then
 k:=field(p,'kind'); select * into r from rules where kind=k; perform ensure(found,'INVALID_INPUT');
 if a.id is null then
 if k<>'Individual' then insert into organizations(name,kind) values(field(p,'name',3,100),k) returning id into oid;end if;
 insert into applications(owner,kind,org,reference,contact,statement) values(u,k,oid,'','','') returning * into a;
 end if;
 perform ensure(a.owner=u and a.kind=k and a.status in ('draft','information','expired','rejected','approved') and (a.status<>'approved' or a.expires<=now()+interval '30 days'));
 if a.org is not null then update organizations set name=field(p,'name',3,100) where id=a.org;end if;
 update applications set reference=case when k='Individual' then '' else field(p,'reference',2,120) end,contact=case when k='Individual' then '' else field(p,'contact',5,200) end,statement=field(p,'statement',10),status='draft',reviewer=null,reason=null where id=a.id;
 elsif op='submit' then
 perform ensure(a.owner=u and a.status='draft');
 perform ensure(not (select evidence from rules where kind=a.kind) or exists(select from media where retired_at is null and application=a.id),'EVIDENCE_REQUIRED');
 update applications set status='submitted' where id=a.id;
 else
 perform ensure(staff and a.owner<>u);
 perform ensure((dest='reviewing' and a.status in ('submitted','reviewing')) or (a.status='reviewing' and a.reviewer=u and dest in ('information','approved','rejected')) or (a.status='approved' and dest in ('suspended','revoked')) or (a.status='suspended' and dest in ('revoked','reviewing')),'INVALID_STATE');
 if dest='approved' then
 perform ensure((a.org is null or independent) and (not (select evidence from rules where kind=a.kind) or exists(select from media where retired_at is null and application=a.id)),'CHECK_REQUIRED');
 if a.org is not null then insert into memberships values(a.org,a.owner,a.id) on conflict(org,member) do update set application=a.id;end if;
 end if;
 insert into reviews(application,reviewer,decision,notes,independent) values(a.id,u,dest,field(p,'notes',2),independent);
 update applications set status=dest,reviewer=u,reason=field(p,'reason',2,400),expires=case when dest='approved' then now()+interval '1 year' else expires end where id=a.id;
 perform notify_user(a.owner,'Verification • '||dest);
 end if;
 return a.id;
end$$;
create function need_action(u uuid,staff boolean,op text,p jsonb) returns uuid language plpgsql set search_path=pg_catalog,app,pg_temp as $$
declare n needs; a applications; dest text:=p->>'status'; s settings; it jsonb; locked boolean; v uuid; money_item boolean;
begin
 select * into s from settings for share;
 if p->>'id' is not null then
 select * into n from needs where id=(p->>'id')::uuid for update;perform ensure(found);
 select * into a from applications where id=n.application for share;
 else select * into a from applications where id=(p->>'application')::uuid for share;end if;
 perform ensure(a.id is not null);
 if op='draft' then
 perform ensure(a.owner=u and exists(select from eligible where id=a.id));
 perform ensure(n.id is null or n.status in ('draft','changes','rejected','published','in_progress','expired'),'INVALID_STATE');
 perform ensure((p->>'deadline')::date between current_date and current_date+730 and exists(select from categories where name=p->>'category' and active),'INVALID_INPUT');
 select exists(select from contributions c join items i on i.id=c.item where i.need=n.id) into locked;
 perform ensure(not exists(select from contributions c join items i on i.id=c.item where i.need=n.id and c.status in ('pledged','accepted','scheduled','delivered','disputed')),'ACTIVE_OFFERS');
 insert into needs(id,application,title,description,justification,category,district,location,arrangements,priority,deadline)
 values(coalesce(n.id,gen_random_uuid()),a.id,field(p,'title',5,120),field(p,'description',10),field(p,'justification',5),field(p,'category'),field(p,'district'),field(p,'location',2,160),field(p,'arrangements',5,500),field(p,'priority'),(p->>'deadline')::date)
 on conflict(id) do update set title=excluded.title,description=excluded.description,justification=excluded.justification,category=excluded.category,district=excluded.district,location=excluded.location,arrangements=excluded.arrangements,priority=excluded.priority,deadline=excluded.deadline,status='draft',revision=needs.revision+1,modified=now(),reason=null returning * into n;
 perform ensure(jsonb_array_length(p->'items') between 1 and 12,'INVALID_INPUT');
 if not locked then delete from items where need=n.id;end if;
 for it in select value from jsonb_array_elements(p->'items') loop
 perform ensure(s.money or it->>'kind'<>'Money','MONEY_DISABLED');
 if locked and it->>'id' is not null then
 update items set target=(it->>'target')::bigint where id=(it->>'id')::uuid and need=n.id and kind=it->>'kind' and label=it->>'label' and unit=it->>'unit' and target<=(it->>'target')::bigint;
 perform ensure(found,'ITEM_LOCKED');
 else insert into items(need,label,kind,unit,target) values(n.id,field(it,'label',2,80),field(it,'kind'),field(it,'unit',1,24),(it->>'target')::bigint);end if;
 end loop;
 delete from payments where need=n.id;
 if exists(select from items where need=n.id and kind='Money') then insert into payments(need,instructions) values(n.id,field(p,'payment',10,500));end if;
 update media set approved=false where need=n.id;
 elsif op='update' then
 perform ensure(a.owner=u and n.status in ('published','in_progress','fulfilled'));
 insert into updates(need,body) values(n.id,field(p,'body',5,800));
 elsif op='approve_update' then
 perform ensure(staff and a.owner<>u);
 update updates set approved=true where id=(p->>'update')::uuid and need=n.id and not approved;perform ensure(found);
 else
 perform ensure(n.id is not null);
 if dest in ('pending','cancelled','archived') then
 perform ensure(a.owner=u);
 perform ensure((dest='pending' and n.status='draft' and n.deadline>=current_date and exists(select from eligible where id=a.id) and s.publications and s.live) or (dest='cancelled' and n.status in ('draft','changes','published','pending','in_progress')) or (dest='archived' and n.status in ('rejected','completed','cancelled','expired')),'INVALID_STATE');
 if dest<>'pending' then perform ensure(not exists(select from contributions c join items i on i.id=c.item where i.need=n.id and c.status in ('pledged','accepted','scheduled','delivered','disputed')),'ACTIVE_OFFERS');end if;
 else
 perform ensure(staff and a.owner<>u);
 perform ensure((n.status='pending' and dest in ('published','changes','rejected')) or (n.status in ('published','in_progress','fulfilled','completed') and dest='suspended') or (n.status='suspended' and dest='changes') or (n.status='fulfilled' and dest='completed'),'INVALID_STATE');
 if dest='published' then
 perform ensure(s.live and s.publications and n.deadline>=current_date and exists(select from eligible where id=a.id),'PUBLICATION_BLOCKED');
 select exists(select from items where need=n.id and kind='Money') into money_item;
 if money_item then
 perform ensure(s.money and (p->>'independent')::boolean,'CHECK_REQUIRED');
 update payments set verified_by=u where need=n.id;perform ensure(found);
 end if;
 update media set approved=true where retired_at is null and need=n.id and purpose='photo';
 insert into versions values(n.id,n.revision,card(n,u,true),u,now());
 elsif dest='completed' then perform ensure(progress(n.id)=100 and exists(select from media where retired_at is null and need=n.id and purpose='completion'),'EVIDENCE_REQUIRED');
 end if;
 perform notify_user(a.owner,n.title||' • '||dest);
 end if;
 update needs set status=dest,modified=now(),reason=case when a.owner<>u then field(p,'reason',2,400) end where id=n.id;
 end if;
 return n.id;
end$$;
reset search_path;
