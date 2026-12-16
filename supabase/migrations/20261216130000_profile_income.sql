-- Yearly income before tax, for HECS repayments and tax-time estimates. Null = estimate from pays.
alter table public.profiles add column annual_income_cents bigint check (annual_income_cents is null or (annual_income_cents >= 0 and annual_income_cents <= 1e12));
