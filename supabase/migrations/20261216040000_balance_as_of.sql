-- A starting balance is "the balance as of a moment". Transactions dated before it are history
-- (charts, pay estimates) but are already inside that balance, so they mustn't be added again.
-- Same-day transactions count only if they were entered after the balance was set.
alter table public.accounts add column balance_as_of timestamptz not null default now();
update public.accounts set balance_as_of = created_at;

create or replace view public.account_balances
with (security_invoker = true)
as
select
  a.id,
  a.name,
  a.type,
  a.archived,
  a.sort_order,
  a.opening_balance_cents,
  a.opening_balance_cents + coalesce(sum(t.amount_cents) filter (
    where t.occurred_on > (a.balance_as_of at time zone coalesce(p.timezone, 'UTC'))::date
       or (t.occurred_on = (a.balance_as_of at time zone coalesce(p.timezone, 'UTC'))::date and t.created_at > a.balance_as_of)
  ), 0) as balance_cents,
  a.interest_rate,
  a.min_repayment_cents,
  a.balance_as_of
from public.accounts a
left join public.profiles p on p.user_id = a.user_id
left join public.transactions t on t.account_id = a.id
group by a.id, p.timezone;
