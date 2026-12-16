-- A trip can have its own account (e.g. a no-fee travel account). When linked, that account's
-- balance is what's saved for the trip, and its card is the one to use overseas.
alter table public.trips add column account_id uuid references public.accounts (id) on delete set null;
create index trips_account_id_idx on public.trips (account_id);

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
    if new.account_id is not null and not exists (select 1 from public.accounts a where a.id = new.account_id and a.user_id = new.user_id) then
      raise exception 'Referenced account does not exist' using errcode = '23503';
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
