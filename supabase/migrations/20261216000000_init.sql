-- Money Smart: initial schema.
--
-- Security model
--   * One owner per instance. A trigger on auth.users refuses a second account, so even if
--     sign-ups are switched on by mistake nobody else can get in.
--   * Every table has RLS: rows belong to auth.uid(), AND a restrictive policy demands an
--     aal2 session (password + passkey / authenticator). A stolen password alone reads nothing.
--   * anon gets no privileges on anything.
--   * Money is integer cents (bigint). Spending is negative, income positive.

create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------------------------

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  currency text not null default 'AUD' check (currency ~ '^[A-Z]{3}$'),
  locale text not null default 'en-AU' check (char_length(locale) between 2 and 35),
  timezone text not null default 'Australia/Sydney' check (char_length(timezone) <= 64),
  date_format text not null default 'dd/MM/yyyy' check (date_format in ('dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  type text not null default 'everyday' check (type in ('everyday', 'savings', 'credit', 'cash', 'investment', 'loan')),
  opening_balance_cents bigint not null default 0,
  archived boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind text not null check (kind in ('expense', 'income')),
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, name)
);

create table public.recurring_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  kind text not null default 'subscription' check (kind in ('subscription', 'bill', 'income')),
  amount_cents bigint not null check (amount_cents > 0),
  frequency text not null check (frequency in ('weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly', 'custom')),
  -- For 'custom': repeats every N months.
  interval_months int not null default 1 check (interval_months between 1 and 120),
  next_due date not null,
  -- Day of month the bill normally falls on, so 31 Jan -> 28 Feb -> 31 Mar doesn't drift.
  anchor_day int not null check (anchor_day between 1 and 31),
  category_id uuid references public.categories (id) on delete set null,
  account_id uuid references public.accounts (id) on delete set null,
  sinking_fund boolean not null default false,
  active boolean not null default true,
  url text check (url is null or (char_length(url) <= 300 and url ~* '^https?://')),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  amount_cents bigint not null check (amount_cents <> 0),
  occurred_on date not null,
  payee text not null default '' check (char_length(payee) <= 200),
  note text not null default '' check (char_length(note) <= 1000),
  -- Both legs of a transfer share an id; transfers are excluded from spending/income.
  transfer_id uuid,
  recurring_item_id uuid references public.recurring_items (id) on delete set null,
  import_hash text check (char_length(import_hash) <= 128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, import_hash)
);
create index transactions_user_date_idx on public.transactions (user_id, occurred_on desc);
create index transactions_account_idx on public.transactions (account_id);
create index transactions_category_idx on public.transactions (category_id);
create index transactions_transfer_idx on public.transactions (transfer_id) where transfer_id is not null;
create index transactions_recurring_idx on public.transactions (recurring_item_id) where recurring_item_id is not null;
create index recurring_category_idx on public.recurring_items (category_id);
create index recurring_account_idx on public.recurring_items (account_id);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  monthly_limit_cents bigint not null check (monthly_limit_cents > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category_id)
);
create index budgets_category_idx on public.budgets (category_id);

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  target_cents bigint not null check (target_cents > 0),
  target_date date,
  account_id uuid references public.accounts (id) on delete set null,
  color text not null default '#10b981' check (color ~ '^#[0-9a-fA-F]{6}$'),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index savings_goals_account_idx on public.savings_goals (account_id);

create table public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null references public.savings_goals (id) on delete cascade,
  amount_cents bigint not null check (amount_cents <> 0),
  contributed_on date not null default current_date,
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index goal_contributions_goal_idx on public.goal_contributions (goal_id);

create table public.csv_import_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  mapping jsonb not null check (pg_column_size(mapping) <= 4096),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

-- Append-only: no update/delete policies.
create table public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event text not null check (event in ('sign_in', 'sign_out', 'passkey_added', 'passkey_removed', 'totp_added', 'totp_removed', 'export', 'delete_all', 'settings_changed')),
  ip text check (char_length(ip) <= 64),
  user_agent text check (char_length(user_agent) <= 400),
  created_at timestamptz not null default now()
);
create index audit_log_user_idx on public.audit_log (user_id, created_at desc);

-- ---------------------------------------------------------------------------------------------
-- updated_at triggers, RLS, grants
-- ---------------------------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'accounts', 'categories', 'recurring_items', 'transactions', 'budgets', 'savings_goals', 'goal_contributions', 'csv_import_profiles']
  loop
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function private.touch_updated_at()', t);
  end loop;

  foreach t in array array['profiles', 'accounts', 'categories', 'recurring_items', 'transactions', 'budgets', 'savings_goals', 'goal_contributions', 'csv_import_profiles', 'audit_log']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, public', t);
    -- Restrictive: whatever else is allowed, the session must have passed the second factor.
    execute format($p$create policy require_aal2 on public.%I as restrictive to authenticated using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2')$p$, t);
  end loop;

  foreach t in array array['profiles', 'accounts', 'categories', 'recurring_items', 'transactions', 'budgets', 'savings_goals', 'goal_contributions', 'csv_import_profiles']
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end;
$$;

grant select, insert on public.audit_log to authenticated;
create policy owner_read on public.audit_log for select to authenticated using (user_id = (select auth.uid()));
create policy owner_insert on public.audit_log for insert to authenticated with check (user_id = (select auth.uid()));

-- Referenced rows must belong to the same user (defence in depth on top of the single-owner lock).
create or replace function private.check_owned_refs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ref record;
begin
  for ref in
    select * from (values
      ('accounts', case when tg_table_name in ('transactions', 'recurring_items', 'savings_goals') then (to_jsonb(new) ->> 'account_id')::uuid end),
      ('categories', case when tg_table_name in ('transactions', 'recurring_items', 'budgets') then (to_jsonb(new) ->> 'category_id')::uuid end),
      ('recurring_items', case when tg_table_name = 'transactions' then (to_jsonb(new) ->> 'recurring_item_id')::uuid end),
      ('savings_goals', case when tg_table_name = 'goal_contributions' then (to_jsonb(new) ->> 'goal_id')::uuid end)
    ) as v(tbl, ref_id)
    where ref_id is not null
  loop
    if not exists (
      select 1 from (
        select id, user_id from public.accounts where ref.tbl = 'accounts'
        union all select id, user_id from public.categories where ref.tbl = 'categories'
        union all select id, user_id from public.recurring_items where ref.tbl = 'recurring_items'
        union all select id, user_id from public.savings_goals where ref.tbl = 'savings_goals'
      ) owned
      where owned.id = ref.ref_id and owned.user_id = new.user_id
    ) then
      raise exception 'Referenced % row does not exist', ref.tbl using errcode = '23503';
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function private.check_owned_refs() from public;

do $$
declare
  t text;
begin
  foreach t in array array['transactions', 'recurring_items', 'savings_goals', 'budgets', 'goal_contributions']
  loop
    execute format('create trigger check_owned_refs before insert or update on public.%I for each row execute function private.check_owned_refs()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Single owner + first-run seed
-- ---------------------------------------------------------------------------------------------

create or replace function private.enforce_single_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from auth.users where id <> new.id) then
    raise exception 'This Money Smart instance already has an owner';
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_single_owner() from public;

create trigger enforce_single_owner
  before insert on auth.users
  for each row execute function private.enforce_single_owner();

create or replace function private.seed_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id);

  insert into public.accounts (user_id, name, type, sort_order) values
    (new.id, 'Everyday', 'everyday', 0),
    (new.id, 'Savings', 'savings', 1);

  insert into public.categories (user_id, name, kind, color) values
    (new.id, 'Groceries', 'expense', '#22c55e'),
    (new.id, 'Eating out', 'expense', '#f97316'),
    (new.id, 'Transport', 'expense', '#3b82f6'),
    (new.id, 'Fuel', 'expense', '#0ea5e9'),
    (new.id, 'Rent / Mortgage', 'expense', '#a855f7'),
    (new.id, 'Utilities', 'expense', '#eab308'),
    (new.id, 'Insurance', 'expense', '#14b8a6'),
    (new.id, 'Subscriptions', 'expense', '#ec4899'),
    (new.id, 'Health', 'expense', '#ef4444'),
    (new.id, 'Shopping', 'expense', '#f43f5e'),
    (new.id, 'Entertainment', 'expense', '#8b5cf6'),
    (new.id, 'Gifts', 'expense', '#d946ef'),
    (new.id, 'Fees & charges', 'expense', '#78716c'),
    (new.id, 'Other', 'expense', '#64748b'),
    (new.id, 'Salary', 'income', '#10b981'),
    (new.id, 'Interest', 'income', '#06b6d4'),
    (new.id, 'Other income', 'income', '#84cc16');
  return new;
end;
$$;
revoke all on function private.seed_owner() from public;

create trigger seed_owner
  after insert on auth.users
  for each row execute function private.seed_owner();

-- ---------------------------------------------------------------------------------------------
-- Views and RPCs (security invoker: RLS still applies)
-- ---------------------------------------------------------------------------------------------

create view public.account_balances
with (security_invoker = true)
as
select
  a.id,
  a.name,
  a.type,
  a.archived,
  a.sort_order,
  a.opening_balance_cents,
  a.opening_balance_cents + coalesce(sum(t.amount_cents), 0) as balance_cents
from public.accounts a
left join public.transactions t on t.account_id = a.id
group by a.id;
revoke all on public.account_balances from anon, public;
grant select on public.account_balances to authenticated;

-- Income/spend per month, transfers excluded.
create or replace function public.monthly_cashflow(p_from date, p_to date)
returns table (month date, income_cents bigint, spend_cents bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    date_trunc('month', t.occurred_on)::date as month,
    coalesce(sum(t.amount_cents) filter (where t.amount_cents > 0), 0)::bigint as income_cents,
    coalesce(-sum(t.amount_cents) filter (where t.amount_cents < 0), 0)::bigint as spend_cents
  from public.transactions t
  where t.transfer_id is null
    and t.occurred_on >= p_from
    and t.occurred_on < p_to
  group by 1
  order by 1;
$$;

-- Spend per category in a date range, transfers excluded.
create or replace function public.category_spend(p_from date, p_to date)
returns table (category_id uuid, spend_cents bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select t.category_id, (-sum(t.amount_cents))::bigint
  from public.transactions t
  where t.transfer_id is null
    and t.amount_cents < 0
    and t.occurred_on >= p_from
    and t.occurred_on < p_to
  group by t.category_id;
$$;

-- Logs a payment for a recurring item and moves its due date on, atomically.
create or replace function public.mark_recurring_paid(
  p_item uuid,
  p_paid_on date,
  p_amount_cents bigint,
  p_account uuid,
  p_next_due date
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item public.recurring_items;
  v_tx uuid;
begin
  select * into v_item from public.recurring_items where id = p_item for update;
  if not found then
    raise exception 'Recurring item not found' using errcode = 'P0002';
  end if;
  if p_amount_cents <= 0 then
    raise exception 'Amount must be positive';
  end if;
  if p_next_due <= v_item.next_due then
    raise exception 'Next due date must move forward';
  end if;

  insert into public.transactions (account_id, category_id, amount_cents, occurred_on, payee, recurring_item_id)
  values (
    p_account,
    v_item.category_id,
    case when v_item.kind = 'income' then p_amount_cents else -p_amount_cents end,
    p_paid_on,
    v_item.name,
    v_item.id
  )
  returning id into v_tx;

  update public.recurring_items set next_due = p_next_due where id = p_item;
  return v_tx;
end;
$$;

create or replace function public.create_transfer(
  p_from_account uuid,
  p_to_account uuid,
  p_amount_cents bigint,
  p_occurred_on date,
  p_note text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_transfer uuid := gen_random_uuid();
begin
  if p_amount_cents <= 0 then
    raise exception 'Amount must be positive';
  end if;
  if p_from_account = p_to_account then
    raise exception 'Pick two different accounts';
  end if;
  insert into public.transactions (account_id, amount_cents, occurred_on, payee, note, transfer_id) values
    (p_from_account, -p_amount_cents, p_occurred_on, 'Transfer', coalesce(p_note, ''), v_transfer),
    (p_to_account, p_amount_cents, p_occurred_on, 'Transfer', coalesce(p_note, ''), v_transfer);
  return v_transfer;
end;
$$;

-- Wipes every row the caller owns (keeps the profile and the account itself).
create or replace function public.delete_all_my_data()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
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

revoke all on function public.monthly_cashflow(date, date) from public, anon;
revoke all on function public.category_spend(date, date) from public, anon;
revoke all on function public.mark_recurring_paid(uuid, date, bigint, uuid, date) from public, anon;
revoke all on function public.create_transfer(uuid, uuid, bigint, date, text) from public, anon;
revoke all on function public.delete_all_my_data() from public, anon;
grant execute on function public.monthly_cashflow(date, date) to authenticated;
grant execute on function public.category_spend(date, date) to authenticated;
grant execute on function public.mark_recurring_paid(uuid, date, bigint, uuid, date) to authenticated;
grant execute on function public.create_transfer(uuid, uuid, bigint, date, text) to authenticated;
grant execute on function public.delete_all_my_data() to authenticated;

-- New tables/functions created later are not exposed to anon by default.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on functions from anon, public;
