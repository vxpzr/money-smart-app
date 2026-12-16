-- Trip planner: a trip has fixed costs (flights, accommodation…) plus a daily spending budget
-- for the destination, and saves towards the total through a linked savings goal.

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  -- Preset key from lib/trips.ts (e.g. 'JP'), or null for somewhere without a preset.
  destination text check (destination is null or destination ~ '^[A-Z]{2,3}$'),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  start_date date not null,
  end_date date not null,
  travellers int not null default 1 check (travellers between 1 and 20),
  style text not null default 'mid' check (style in ('budget', 'mid', 'comfort')),
  -- Per person per day, in the destination currency (major units). Null = use the preset.
  daily jsonb check (daily is null or jsonb_typeof(daily) = 'object'),
  -- Destination currency per 1 home currency. Null = use the live rate.
  fx_rate numeric(18, 6) check (fx_rate is null or fx_rate > 0),
  -- Share of daily spending to carry as cash (0..1). Null = preset.
  cash_share numeric(4, 3) check (cash_share is null or cash_share between 0 and 1),
  -- Extra on top for surprises (0..1).
  buffer numeric(4, 3) not null default 0.1 check (buffer between 0 and 1),
  goal_id uuid references public.savings_goals (id) on delete set null,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date and end_date - start_date <= 366)
);
create index trips_goal_idx on public.trips (goal_id);

create table public.trip_costs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid not null references public.trips (id) on delete cascade,
  category text not null check (category in ('flights', 'accommodation', 'transport', 'insurance', 'entry', 'activities', 'phone', 'gear', 'other')),
  name text not null check (char_length(name) between 1 and 80),
  -- Always stored in the home currency; local_amount keeps what was typed if it was foreign.
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 1e13),
  local_amount numeric(18, 2) check (local_amount is null or local_amount > 0),
  paid boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index trip_costs_trip_idx on public.trip_costs (trip_id);

do $$
declare
  t text;
begin
  foreach t in array array['trips', 'trip_costs']
  loop
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function private.touch_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, public', t);
    execute format('create policy require_second_factor on public.%I as restrictive to authenticated using ((select public.second_factor_ok())) with check ((select public.second_factor_ok()))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end;
$$;

-- Linked rows must belong to the same user.
create or replace function private.check_trip_refs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Nested ifs: PL/pgSQL doesn't short-circuit, and each table only has its own fields.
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

create trigger check_trip_refs before insert or update on public.trips for each row execute function private.check_trip_refs();
create trigger check_trip_refs before insert or update on public.trip_costs for each row execute function private.check_trip_refs();

-- "Delete everything" must include trips too.
create or replace function public.delete_all_my_data()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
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
