-- Optional, owner-only examples. No relation to publishable needs or contributions.
create table app.sample_needs (
  owner uuid not null references app.profiles(id) on delete cascade,
  slot smallint not null check (slot between 1 and 6),
  title text not null check (length(title) between 5 and 120),
  category text not null references app.categories(name),
  district text not null references app.locations(district),
  location text not null check (length(location) between 1 and 100),
  item text not null check (length(item) between 2 and 80),
  method text not null check (method in ('Goods','Services','Volunteering')),
  unit text not null check (length(unit) between 1 and 24),
  target integer not null check (target between 1 and 1000000),
  description text not null check (length(description) between 10 and 1000),
  primary key (owner,slot)
);
alter table app.sample_needs enable row level security;
revoke all on app.sample_needs from public,anon,authenticated;

create function public.sample_needs() returns jsonb
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slot',s.slot,'title',s.title,'category',s.category,'district',s.district,
    'location',s.location,'item',s.item,'method',s.method,'unit',s.unit,
    'target',s.target,'description',s.description
  ) order by s.slot),'[]'::jsonb)
  from app.sample_needs s join app.profiles p on p.id=s.owner
  where s.owner=auth.uid() and not p.suspended and p.deleted_at is null
$$;
revoke all on function public.sample_needs() from public,anon,authenticated;
grant execute on function public.sample_needs() to authenticated;
