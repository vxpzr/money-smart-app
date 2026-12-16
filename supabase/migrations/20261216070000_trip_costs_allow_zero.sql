-- Allow $0 trip costs for things that are included elsewhere (e.g. insurance bundled with flights).
alter table public.trip_costs drop constraint trip_costs_amount_cents_check;
alter table public.trip_costs add constraint trip_costs_amount_cents_check check (amount_cents >= 0 and amount_cents <= 1e13);
