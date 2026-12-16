-- Auto-pay: recurring items charged automatically (direct debits, subscriptions) are recorded as
-- transactions on their due date, without the owner clicking "Mark paid".
--   recurring_items.auto_pay       switched on per item
--   recurring_items.auto_pay_from  never back-fill before the day it was switched on (set by trigger)
--   transactions.auto_recorded     made by auto-pay and not yet confirmed (by a bank import or the owner)

alter table public.recurring_items
  add column auto_pay boolean not null default false,
  add column auto_pay_from date;

alter table public.transactions
  add column auto_recorded boolean not null default false;

create index transactions_auto_recorded_idx on public.transactions (account_id, occurred_on) where auto_recorded;

-- The owner's "today", in their timezone.
create or replace function public.owner_today()
returns date
language sql
stable
security invoker
set search_path = ''
as $$
  select (now() at time zone coalesce((select timezone from public.profiles where user_id = (select auth.uid())), 'UTC'))::date
$$;

-- Same rules as nextOccurrence() in lib/recurrence.ts: monthly-type schedules keep their anchor day.
create or replace function public.next_occurrence(p_from date, p_frequency text, p_interval_months int, p_anchor_day int)
returns date
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v_months int;
  v_first date;
  v_last_day int;
begin
  if p_frequency = 'weekly' then return p_from + 7; end if;
  if p_frequency = 'fortnightly' then return p_from + 14; end if;
  v_months := case p_frequency when 'monthly' then 1 when 'quarterly' then 3 when 'yearly' then 12 else greatest(p_interval_months, 1) end;
  v_first := (date_trunc('month', p_from) + make_interval(months => v_months))::date;
  v_last_day := extract(day from (v_first + interval '1 month' - interval '1 day'))::int;
  return make_date(extract(year from v_first)::int, extract(month from v_first)::int, least(p_anchor_day, v_last_day));
end;
$$;

-- Switching auto-pay on starts from today: it never records payments from before it was on.
create or replace function public.recurring_auto_pay_from()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.auto_pay and (tg_op = 'INSERT' or not old.auto_pay) then
    new.auto_pay_from := public.owner_today();
  elsif not new.auto_pay then
    new.auto_pay_from := null;
  end if;
  return new;
end;
$$;

create trigger recurring_auto_pay_from
before insert or update of auto_pay on public.recurring_items
for each row execute function public.recurring_auto_pay_from();

-- Records every auto-pay occurrence that has come due. Safe to call often and concurrently:
-- each item row is locked while it's processed, and next_due moves on in the same transaction.
create or replace function public.run_auto_pay()
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := public.owner_today();
  v_default_account uuid;
  v_item public.recurring_items;
  v_account uuid;
  v_count int := 0;
  v_n int;
begin
  if v_uid is null then return 0; end if;

  select id into v_default_account from public.accounts
  where user_id = v_uid and type = 'everyday' and not archived
  order by sort_order, created_at limit 1;

  for v_item in
    select * from public.recurring_items
    where user_id = v_uid and auto_pay and active
      and next_due <= v_today and next_due >= coalesce(auto_pay_from, next_due)
    for update skip locked
  loop
    v_account := coalesce(v_item.account_id, v_default_account);
    continue when v_account is null;
    v_n := 0;
    -- Catch up on missed occurrences (capped, in case it hasn't been opened for a long time).
    while v_item.next_due <= v_today and v_n < 60 loop
      insert into public.transactions (account_id, category_id, amount_cents, occurred_on, payee, recurring_item_id, auto_recorded)
      values (
        v_account,
        v_item.category_id,
        case when v_item.kind = 'income' then v_item.amount_cents else -v_item.amount_cents end,
        v_item.next_due,
        v_item.name,
        v_item.id,
        true
      );
      v_item.next_due := public.next_occurrence(v_item.next_due, v_item.frequency, v_item.interval_months, v_item.anchor_day);
      v_n := v_n + 1;
    end loop;
    update public.recurring_items set next_due = v_item.next_due where id = v_item.id;
    v_count := v_count + v_n;
  end loop;
  return v_count;
end;
$$;

-- "That auto payment didn't actually happen (or was different)."
--   cancelled    remove it, and stop the subscription (inactive, auto-pay off)
--   failed       remove it, and put the bill back to due on that date. Auto-pay waits until it's
--                paid by hand, so a retried payment isn't recorded twice.
--   skipped      remove it (free month, paused, refunded); the schedule carries on
--   other        remove it
--   amount       keep it but correct the amount; p_update_future also changes the bill's amount
create or replace function public.auto_payment_not_paid(p_tx uuid, p_reason text, p_amount_cents bigint default null, p_update_future boolean default false)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tx public.transactions;
  v_item public.recurring_items;
begin
  select * into v_tx from public.transactions where id = p_tx and auto_recorded for update;
  if not found then
    raise exception 'That payment was not recorded by auto-pay' using errcode = 'P0001';
  end if;
  select * into v_item from public.recurring_items where id = v_tx.recurring_item_id for update;

  if p_reason = 'amount' then
    if p_amount_cents is null or p_amount_cents <= 0 then
      raise exception 'Enter the amount that was charged' using errcode = 'P0001';
    end if;
    update public.transactions
      set amount_cents = case when v_tx.amount_cents > 0 then p_amount_cents else -p_amount_cents end, auto_recorded = false
      where id = p_tx;
    if p_update_future and v_item.id is not null then
      update public.recurring_items set amount_cents = p_amount_cents,
        typical_cents = case when typical_cents is not null and typical_cents < p_amount_cents then null else typical_cents end
        where id = v_item.id;
    end if;
    return;
  end if;

  if p_reason not in ('cancelled', 'failed', 'skipped', 'other') then
    raise exception 'Unknown reason' using errcode = 'P0001';
  end if;

  delete from public.transactions where id = p_tx;
  if v_item.id is null then return; end if;

  if p_reason = 'cancelled' then
    update public.recurring_items set active = false, auto_pay = false where id = v_item.id;
  elsif p_reason = 'failed'
    and v_item.next_due = public.next_occurrence(v_tx.occurred_on, v_item.frequency, v_item.interval_months, v_item.anchor_day) then
    -- Only roll back if this was the latest auto payment. auto_pay_from goes past it so auto-pay
    -- doesn't immediately record it again; marking it paid by hand moves things on as normal.
    update public.recurring_items set next_due = v_tx.occurred_on, auto_pay_from = v_tx.occurred_on + 1 where id = v_item.id;
  end if;
end;
$$;

revoke all on function public.owner_today() from public, anon;
revoke all on function public.next_occurrence(date, text, int, int) from public, anon;
revoke all on function public.recurring_auto_pay_from() from public, anon, authenticated;
revoke all on function public.run_auto_pay() from public, anon;
revoke all on function public.auto_payment_not_paid(uuid, text, bigint, boolean) from public, anon;
grant execute on function public.owner_today() to authenticated;
grant execute on function public.next_occurrence(date, text, int, int) to authenticated;
grant execute on function public.run_auto_pay() to authenticated;
grant execute on function public.auto_payment_not_paid(uuid, text, bigint, boolean) to authenticated;
