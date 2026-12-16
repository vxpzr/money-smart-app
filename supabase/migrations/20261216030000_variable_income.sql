-- Variable pay (part-time / casual / commission): amount_cents is the guaranteed base, typical_cents
-- is what usually comes in with extra hours. Budgets plan on the base; anything above is a bonus.
alter table public.recurring_items
  add column typical_cents bigint
  check (typical_cents is null or (kind = 'income' and typical_cents >= amount_cents and typical_cents <= 1e13));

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
