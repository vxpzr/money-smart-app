-- Expose debt details through the balances view (columns appended, so existing readers are unaffected).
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
  a.opening_balance_cents + coalesce(sum(t.amount_cents), 0) as balance_cents,
  a.interest_rate,
  a.min_repayment_cents
from public.accounts a
left join public.transactions t on t.account_id = a.id
group by a.id;
