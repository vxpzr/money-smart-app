import type { Frequency } from "@/lib/recurrence"

export type Profile = {
  user_id: string
  display_name: string | null
  currency: string
  locale: string
  timezone: string
  date_format: "dd/MM/yyyy" | "MM/dd/yyyy" | "yyyy-MM-dd"
  date_of_birth: string | null
  country: string | null
  region: string | null
  relationship: string | null
  dependants: number | null
  employment: string | null
  housing: string | null
  irregular_income: boolean
  priorities: string[]
  onboarded_at: string | null
  annual_income_cents: number | null
  reminder_days: number
}

export type AccountType = "everyday" | "savings" | "credit" | "cash" | "investment" | "loan" | "super" | "bnpl" | "hecs"

export type AccountBalance = {
  id: string
  name: string
  type: AccountType
  archived: boolean
  sort_order: number
  opening_balance_cents: number
  balance_cents: number
  interest_rate: number | null
  min_repayment_cents: number | null
  balance_as_of: string
}

export type Category = { id: string; name: string; kind: "expense" | "income"; color: string; archived: boolean }

export type Transaction = {
  id: string
  account_id: string
  category_id: string | null
  amount_cents: number
  occurred_on: string
  payee: string
  note: string
  transfer_id: string | null
  recurring_item_id: string | null
  /** Recorded by auto-pay and not yet confirmed by a bank import or the owner. */
  auto_recorded: boolean
  tax_tag?: string | null
}

export type RecurringItem = {
  id: string
  name: string
  kind: "subscription" | "bill" | "income"
  amount_cents: number
  /** Income only: what usually comes in with extra hours (amount_cents is the guaranteed base). */
  typical_cents: number | null
  frequency: Frequency
  interval_months: number
  next_due: string
  anchor_day: number
  category_id: string | null
  account_id: string | null
  sinking_fund: boolean
  /** Recorded automatically on the due date. */
  auto_pay: boolean
  /** Auto-pay only records due dates on/after this (the day it was switched on, or after a failed payment). */
  auto_pay_from: string | null
  active: boolean
  url: string | null
  notes: string | null
}

export type Budget = { id: string; category_id: string; monthly_limit_cents: number }

export type SavingsGoal = {
  id: string
  name: string
  target_cents: number
  target_date: string | null
  account_id: string | null
  color: string
  archived: boolean
  kind: "general" | "emergency"
}

export type GoalContribution = { id: string; goal_id: string; amount_cents: number; contributed_on: string; note: string }

export type AuditEntry = { id: number; event: string; ip: string | null; user_agent: string | null; created_at: string }

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  everyday: "Everyday",
  savings: "Savings",
  credit: "Credit card",
  cash: "Cash",
  investment: "Investment",
  loan: "Loan",
  super: "Super / retirement",
  bnpl: "Buy now pay later",
  hecs: "HECS / HELP",
}

export type Trip = {
  id: string
  name: string
  destination: string | null
  currency: string
  start_date: string
  end_date: string
  travellers: number
  style: "budget" | "mid" | "comfort"
  daily: Partial<Record<"food" | "transport" | "activities" | "extras", number>> | null
  fx_rate: number | null
  cash_share: number | null
  buffer: number
  goal_id: string | null
  notes: string | null
  spending_budget_cents: number | null
  cash_have_local: number | null
  cash_have_cents: number | null
  account_id: string | null
}

export type TripCost = {
  id: string
  trip_id: string
  category: "flights" | "accommodation" | "transport" | "insurance" | "entry" | "activities" | "phone" | "gear" | "other"
  name: string
  amount_cents: number
  local_amount: number | null
  /** How much of it is paid so far (deposits, instalments). Fully paid when = amount_cents. */
  paid_cents: number
}

/**
 * Display names for accounts that tell same-named ones apart: "ING · Everyday", "ING · Savings".
 * Unique names are left alone.
 */
export function accountLabels(accounts: { id: string; name: string; type: AccountType }[]) {
  const key = (s: string) => s.trim().toLowerCase()
  const byName = new Map<string, number>()
  for (const a of accounts) byName.set(key(a.name), (byName.get(key(a.name)) ?? 0) + 1)
  const labels = new Map<string, string>()
  const seen = new Map<string, number>()
  for (const a of accounts) {
    let label = byName.get(key(a.name))! > 1 ? `${a.name} · ${ACCOUNT_TYPE_LABELS[a.type]}` : a.name
    const n = (seen.get(key(label)) ?? 0) + 1
    seen.set(key(label), n)
    if (n > 1) label += ` (${n})`
    labels.set(a.id, label)
  }
  return labels
}

export type TripSpend = {
  id: string
  trip_id: string
  spent_on: string
  kind: "spend" | "withdrawal"
  category: "food" | "transport" | "activities" | "extras" | null
  method: "cash" | "card"
  amount_local: number
  amount_cents: number
  note: string | null
  created_at: string
}
