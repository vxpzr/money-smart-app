-- Trip costs can be part-paid (deposits, instalments): track how much is paid, not just yes/no.
alter table public.trip_costs add column paid_cents bigint not null default 0;
update public.trip_costs set paid_cents = case when paid then amount_cents else 0 end;
alter table public.trip_costs drop column paid;
alter table public.trip_costs add constraint trip_costs_paid_cents_check check (paid_cents >= 0 and paid_cents <= amount_cents);
