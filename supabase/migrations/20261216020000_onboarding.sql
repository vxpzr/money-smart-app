-- First-run onboarding: personal details on the profile, debt details on accounts, and one
-- atomic function that turns the onboarding answers into accounts, recurring items and goals.

alter table public.profiles
  add column date_of_birth date check (date_of_birth is null or (date_of_birth > '1900-01-01' and date_of_birth < current_date)),
  add column country text check (country is null or country ~ '^[A-Z]{2}$'),
  add column region text check (char_length(region) <= 60),
  add column relationship text check (relationship in ('single', 'partner_joint', 'partner_separate', 'prefer_not')),
  add column dependants int check (dependants between 0 and 20),
  add column employment text check (employment in ('full_time', 'part_time', 'casual', 'self_employed', 'student', 'unemployed', 'retired', 'carer', 'other')),
  add column housing text check (housing in ('renting', 'mortgage', 'own_outright', 'family', 'other')),
  add column irregular_income boolean not null default false,
  add column priorities text[] not null default '{}' check (cardinality(priorities) <= 12),
  add column onboarded_at timestamptz;

alter table public.accounts drop constraint accounts_type_check;
alter table public.accounts add constraint accounts_type_check check (type in ('everyday', 'savings', 'credit', 'cash', 'investment', 'loan', 'super', 'bnpl'));
alter table public.accounts
  add column interest_rate numeric(6, 3) check (interest_rate is null or interest_rate between 0 and 100),
  add column min_repayment_cents bigint check (min_repayment_cents is null or min_repayment_cents >= 0);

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

    insert into public.recurring_items (name, kind, amount_cents, frequency, interval_months, next_due, anchor_day, category_id, account_id, sinking_fund)
    values (
      v_item ->> 'name',
      v_item ->> 'kind',
      (v_item ->> 'amount_cents')::bigint,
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
    insert into public.savings_goals (name, target_cents, target_date, account_id, color)
    values (
      v_item ->> 'name',
      (v_item ->> 'target_cents')::bigint,
      nullif(v_item ->> 'target_date', '')::date,
      v_acc,
      coalesce(v_item ->> 'color', '#10b981')
    );
  end loop;

  insert into public.audit_log (event) values ('settings_changed');
end;
$$;

revoke all on function public.complete_onboarding(jsonb) from public, anon;
grant execute on function public.complete_onboarding(jsonb) to authenticated;
