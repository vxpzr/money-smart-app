-- Fix: check_trip_refs referenced new.trip_id on trips rows (PL/pgSQL doesn't short-circuit).
-- 20261216060000_trips.sql already has the fixed version for fresh installs; this is idempotent.
create or replace function private.check_trip_refs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'trips' then
    if new.goal_id is not null and not exists (select 1 from public.savings_goals g where g.id = new.goal_id and g.user_id = new.user_id) then
      raise exception 'Referenced savings goal does not exist' using errcode = '23503';
    end if;
  elsif tg_table_name = 'trip_costs' then
    if not exists (select 1 from public.trips t where t.id = new.trip_id and t.user_id = new.user_id) then
      raise exception 'Referenced trip does not exist' using errcode = '23503';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.check_trip_refs() from public;
