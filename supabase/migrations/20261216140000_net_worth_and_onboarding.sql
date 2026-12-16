-- Net worth over time: one row per day with the totals across active accounts. Written by the
-- app when the dashboard or accounts page loads; days before the first snapshot are rebuilt from
-- transactions instead.
create table public.net_worth_snapshots (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  on_date date not null,
  assets_cents bigint not null check (assets_cents >= 0),
  debts_cents bigint not null check (debts_cents >= 0),
  net_cents bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, on_date)
);

create trigger touch_updated_at before update on public.net_worth_snapshots for each row execute function private.touch_updated_at();
alter table public.net_worth_snapshots enable row level security;
alter table public.net_worth_snapshots force row level security;
revoke all on public.net_worth_snapshots from anon, public;
create policy require_second_factor on public.net_worth_snapshots as restrictive to authenticated
  using ((select public.second_factor_ok())) with check ((select public.second_factor_ok()));
grant select, insert, update, delete on public.net_worth_snapshots to authenticated;
create policy owner_all on public.net_worth_snapshots for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Onboarding now also asks for income before tax and bill reminder timing, and marks the
-- emergency fund goal as one.
create or replace function public.complete_onboarding(p jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_default_account uuid;
  v_item jsonb;
  v_cat uuid;
  v_acc uuid;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;
  if exists (select 1 from public.profiles where user_id = v_uid and onboarded_at is not null) then
    raise exception 'Onboarding is already complete' using errcode = 'P0001';
  end if;

  update public.profiles set
    display_name = nullif(p ->> 'display_name', ''),
    date_of_birth = nullif(p ->> 'date_of_birth', '')::date,
    country = p ->> 'country',
    region = nullif(p ->> 'region', ''),
    currency = p ->> 'currency',
    locale = p ->> 'locale',
    timezone = p ->> 'timezone',
    relationship = nullif(p ->> 'relationship', ''),
    dependants = coalesce((p ->> 'dependants')::int, 0),
    employment = nullif(p ->> 'employment', ''),
    housing = nullif(p ->> 'housing', ''),
    irregular_income = coalesce((p ->> 'irregular_income')::boolean, false),
    priorities = coalesce(array(select jsonb_array_elements_text(p -> 'priorities')), '{}'),
    annual_income_cents = nullif(p ->> 'annual_income_cents', '')::bigint,
    reminder_days = coalesce((p ->> 'reminder_days')::int, 3),
    onboarded_at = now()
  where user_id = v_uid;

  -- Replace the placeholder accounts (only ones nothing refers to yet).
  delete from public.accounts a
  where a.user_id = v_uid
    and not exists (select 1 from public.transactions t where t.account_id = a.id)
    and not exists (select 1 from public.recurring_items r where r.account_id = a.id)
    and not exists (select 1 from public.savings_goals g where g.account_id = a.id);

  for v_item in select x.v from jsonb_array_elements(coalesce(p -> 'accounts', '[]')) with ordinality as x(v, n) order by x.n
  loop
    insert into public.accounts (name, type, opening_balance_cents, interest_rate, min_repayment_cents, sort_order)
    values (
      v_item ->> 'name',
      v_item ->> 'type',
      coalesce((v_item ->> 'balance_cents')::bigint, 0),
      nullif(v_item ->> 'interest_rate', '')::numeric,
      nullif(v_item ->> 'min_repayment_cents', '')::bigint,
      coalesce((v_item ->> 'sort_order')::int, 0)
    );
  end loop;

  select id into v_default_account from public.accounts
  where user_id = v_uid and type = 'everyday' and not archived
  order by sort_order, created_at limit 1;

  -- Income, housing, bills and subscriptions all become recurring items.
  for v_item in select * from jsonb_array_elements(coalesce(p -> 'recurring', '[]'))
  loop
    select id into v_cat from public.categories
    where user_id = v_uid and name = v_item ->> 'category' and kind = case when v_item ->> 'kind' = 'income' then 'income' else 'expense' end
    limit 1;

    insert into public.recurring_items (name, kind, amount_cents, typical_cents, frequency, interval_months, next_due, anchor_day, category_id, account_id, sinking_fund)
    values (
      v_item ->> 'name',
      v_item ->> 'kind',
      (v_item ->> 'amount_cents')::bigint,
      nullif(v_item ->> 'typical_cents', '')::bigint,
      v_item ->> 'frequency',
      coalesce((v_item ->> 'interval_months')::int, 1),
      (v_item ->> 'next_due')::date,
      extract(day from (v_item ->> 'next_due')::date)::int,
      v_cat,
      v_default_account,
      coalesce((v_item ->> 'sinking_fund')::boolean, false)
    );
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p -> 'goals', '[]'))
  loop
    select id into v_acc from public.accounts where user_id = v_uid and type = 'savings' and not archived order by sort_order limit 1;
    insert into public.savings_goals (name, kind, target_cents, target_date, account_id, color)
    values (
      v_item ->> 'name',
      coalesce(nullif(v_item ->> 'kind', ''), 'general'),
      (v_item ->> 'target_cents')::bigint,
      nullif(v_item ->> 'target_date', '')::date,
      v_acc,
      coalesce(v_item ->> 'color', '#10b981')
    );
  end loop;

  insert into public.audit_log (event) values ('settings_changed');
end;
$$;

-- Emergency funds created by onboarding before goals had a kind.
update public.savings_goals g set kind = 'emergency'
where g.kind = 'general' and not g.archived and lower(trim(g.name)) = 'emergency fund'
  and not exists (select 1 from public.savings_goals e where e.user_id = g.user_id and e.kind = 'emergency' and not e.archived)
  and g.id = (select min(x.id::text)::uuid from public.savings_goals x where x.user_id = g.user_id and not x.archived and lower(trim(x.name)) = 'emergency fund');

create or replace function public.delete_all_my_data()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.net_worth_snapshots where user_id = (select auth.uid());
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
