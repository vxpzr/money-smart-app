-- HECS/HELP as its own account type (indexed yearly, repaid through tax), an emergency-fund goal
-- kind, tax-deduction tags on transactions, and how early to flag upcoming bills.

alter table public.accounts drop constraint accounts_type_check;
alter table public.accounts add constraint accounts_type_check
  check (type in ('everyday', 'savings', 'credit', 'cash', 'investment', 'loan', 'super', 'bnpl', 'hecs'));
-- Loans already called HECS/HELP become the new type.
update public.accounts set type = 'hecs' where type = 'loan' and lower(btrim(name)) in ('hecs', 'help', 'hecs-help', 'hecs/help', 'hecs debt', 'help debt');

alter table public.savings_goals add column kind text not null default 'general' check (kind in ('general', 'emergency'));
-- One emergency fund per person.
create unique index savings_goals_one_emergency on public.savings_goals (user_id) where kind = 'emergency' and not archived;

alter table public.transactions add column tax_tag text check (
  tax_tag is null or tax_tag in ('work_travel', 'work_clothing', 'self_education', 'tools', 'phone_internet', 'home_office', 'donation', 'tax_agent', 'income_protection', 'other')
);
create index transactions_tax_idx on public.transactions (user_id, occurred_on) where tax_tag is not null;

alter table public.profiles add column reminder_days smallint not null default 3 check (reminder_days between 0 and 30);
