-- Trip mode: spending logged while away, in the local currency.
-- kind 'spend' is money spent (cash or card); 'withdrawal' is cash taken out (not spending, but it
-- tops up the cash in your pocket).
create table public.trip_spends (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid not null references public.trips (id) on delete cascade,
  spent_on date not null,
  kind text not null default 'spend' check (kind in ('spend', 'withdrawal')),
  category text check (category is null or category in ('food', 'transport', 'activities', 'extras')),
  method text not null default 'card' check (method in ('cash', 'card')),
  amount_local numeric(18, 2) not null check (amount_local > 0 and amount_local <= 1e12),
  -- What it was worth at home when logged (rate at the time).
  amount_cents bigint not null check (amount_cents >= 0 and amount_cents <= 1e13),
  note text check (note is null or char_length(note) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'spend' or (category is null and method = 'card'))
);
create index trip_spends_trip_idx on public.trip_spends (trip_id, spent_on);

create trigger touch_updated_at before update on public.trip_spends for each row execute function private.touch_updated_at();
alter table public.trip_spends enable row level security;
alter table public.trip_spends force row level security;
revoke all on public.trip_spends from anon, public;
create policy require_second_factor on public.trip_spends as restrictive to authenticated
  using ((select public.second_factor_ok())) with check ((select public.second_factor_ok()));
grant select, insert, update, delete on public.trip_spends to authenticated;
create policy owner_all on public.trip_spends for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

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
  elsif tg_table_name in ('trip_costs', 'trip_spends') then
    if not exists (select 1 from public.trips t where t.id = new.trip_id and t.user_id = new.user_id) then
      raise exception 'Referenced trip does not exist' using errcode = '23503';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.check_trip_refs() from public;
create trigger check_trip_refs before insert or update on public.trip_spends for each row execute function private.check_trip_refs();

create or replace function public.delete_all_my_data()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.trip_spends where user_id = (select auth.uid());
  delete from public.trip_costs where user_id = (select auth.uid());
  delete from public.trips where user_id = (select auth.uid());
  delete from public.transactions where user_id = (select auth.uid());
  delete from public.goal_contributions where user_id = (select auth.uid());
  delete from public.savings_goals where user_id = (select auth.uid());
  delete from public.budgets where user_id = (select auth.uid());
  delete from public.recurring_items where user_id = (select auth.uid());
  delete from public.csv_import_profiles where user_id = (select auth.uid());
  delete from public.accounts where user_id = (select auth.uid());
  delete from public.categories where user_id = (select auth.uid());
  insert into public.audit_log (event) values ('delete_all');
end;
$$;
