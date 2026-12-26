-- Operator only. In SQL Editor set a transaction-local app.bootstrap_member to
-- the independently confirmed Auth user UUID before running this block.
do $$
declare target uuid:=current_setting('app.bootstrap_member')::uuid;
begin
 lock table app.roles in exclusive mode;
 if exists(select from app.roles where role='super_admin') then raise exception 'Already initialized';end if;
 if not exists(select from app.profiles p join auth.users u on u.id=p.id
 where p.id=target and not p.suspended and u.email_confirmed_at is not null) then raise exception 'Verified profile required';end if;
 insert into app.roles values(target,'super_admin');
 insert into app.audit(actor,operation,subject) values(target,'bootstrap',target);
end$$;
