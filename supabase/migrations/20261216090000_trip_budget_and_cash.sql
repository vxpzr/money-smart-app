-- Trips: a fixed spending-money budget (instead of the daily estimate), and foreign cash already
-- bought (counts as paid; the cash plan shows what's still needed).
alter table public.trips
  add column spending_budget_cents bigint check (spending_budget_cents is null or (spending_budget_cents > 0 and spending_budget_cents <= 1e13)),
  add column cash_have_local numeric(18, 2) check (cash_have_local is null or cash_have_local >= 0),
  add column cash_have_cents bigint check (cash_have_cents is null or (cash_have_cents >= 0 and cash_have_cents <= 1e13));
