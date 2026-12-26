-- Loaded only in a newly created disposable cluster.
set search_path=app,pg_catalog;
insert into auth.users select ('00000000-0000-4000-8000-00000000000'||i)::uuid from generate_series(1,6)i;
insert into profiles(id,name,language) select id,(array['Amaya Perera','Nimal Silva','Nadi Fernando','Ravi Kumar','Asha Sen','Maya Dias'])[right(id::text,1)::int],'en' from auth.users;
insert into roles select id,case right(id::text,1) when '3' then 'moderator' when '4' then 'super_admin' else 'admin' end from profiles where right(id::text,1) in ('3','4','6');
update settings set live=true;
do $$
declare r record; own uuid:='00000000-0000-4000-8000-000000000002'; donor uuid:='00000000-0000-4000-8000-000000000001'; o uuid; a uuid; n uuid; t uuid;
begin
for r in select * from (values
(1,'Desks and chairs for a rural school','Education','Kandy','Hillview Learning Circle','School','Desk and chair sets','Goods','sets',30,18,'Help equip two classrooms with sturdy wooden desks and matching chairs for the new term.'),
(2,'Hospital beds for a community ward','Healthcare','Galle','Southern Care Collective','Hospital','Adjustable beds','Goods','beds',12,5,'The ward team is seeking approved adjustable beds. Contact the coordinator before arranging transport.'),
(3,'Mangrove restoration volunteers','Environment','Negombo','Lagoon Guardians','Community','Planting volunteers','Volunteering','people',40,28,'Join a supervised morning of planting and shoreline care. Tools and orientation are provided.'),
(4,'School supplies for the new term','Education','Badulla','Valley Education Circle','School','Stationery kits','Goods','kits',60,20,'Supply notebooks, pencils and rulers in complete kits for a community learning programme.'),
(5,'Dry food packs for families','Food & essentials','Jaffna','North Neighbours','Charity','Food packs','Goods','packs',100,82,'Provide sealed packs of rice, dhal and shelf-stable food for a neighbourhood food pantry.'),
(6,'Painting a community centre','Community','Matara','Sunrise Community Hub','Community','Painting service','Services','hours',50,10,'Help repaint the reading room and fit protective covers before opening the hall.')
)x(i,title,category,district,name,kind,label,method,unit,target,qty,description) loop
o:=md5('org'||r.i)::uuid;a:=md5('app'||r.i)::uuid;n:=md5('need'||r.i)::uuid;t:=md5('item'||r.i)::uuid;
insert into organizations values(o,r.name,r.kind,true);
insert into applications(id,owner,kind,org,reference,contact,statement,status,expires) values(a,own,r.kind,o,'Fictional reference','Demo coordinator','Training scenario only','approved',now()+interval '1 year');
insert into memberships values(o,own,a);
insert into needs(id,application,title,description,justification,category,district,location,arrangements,priority,deadline,status,demo_image,created) values(n,a,r.title,r.description,'This fictional project supports shared local facilities.',r.category,case when r.i=3 then 'Gampaha' else r.district end,r.district,'Coordinate at the main reception on weekdays, 9 am to noon.',case when r.i=2 then 'Urgent' else 'Standard' end,current_date+10+r.i*3,'in_progress',r.i,now()-r.i*interval '1 day');
insert into items values(t,n,r.label,r.method,r.unit,r.target);
insert into contributions(item,donor,qty,status) values(t,donor,r.qty,'confirmed');
end loop;end$$;
reset search_path;
