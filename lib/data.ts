import "server-only"
import { cache } from "react"
import { requireOwner } from "@/lib/auth"
import { todayIn } from "@/lib/dates"
import type { MoneyPrefs } from "@/lib/money"
import type { Pay } from "@/lib/pay"
import type { AccountBalance, Budget, Category, GoalContribution, Profile, RecurringItem, SavingsGoal, Transaction, Trip, TripCost, TripSpend } from "@/lib/types"

// Read helpers for server components. Each call goes through requireOwner() (cached per request),
// and RLS limits every query to the owner's rows anyway.

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export const getSession = cache(requireOwner)

export const getProfile = cache(async (): Promise<Profile> => {
  const { supabase } = await getSession()
  return must(
    await supabase
      .from("profiles")
      .select(
        "user_id, display_name, currency, locale, timezone, date_format, date_of_birth, country, region, relationship, dependants, employment, housing, irregular_income, priorities, onboarded_at, annual_income_cents, reminder_days",
      )
      .single(),
  )
})

export async function getPrefs(): Promise<MoneyPrefs & { today: string; timezone: string; dateFormat: Profile["date_format"] }> {
  const p = await getProfile()
  return { currency: p.currency, locale: p.locale, timezone: p.timezone, today: todayIn(p.timezone), dateFormat: p.date_format }
}

export const getAccounts = cache(async (includeArchived = false): Promise<AccountBalance[]> => {
  const { supabase } = await getSession()
  let q = supabase.from("account_balances").select("*").order("sort_order").order("name")
  if (!includeArchived) q = q.eq("archived", false)
  return must(await q)
})

export const getCategories = cache(async (): Promise<Category[]> => {
  const { supabase } = await getSession()
  return must(await supabase.from("categories").select("id, name, kind, color, archived").order("kind").order("name"))
})

export const getRecurring = cache(async (): Promise<RecurringItem[]> => {
  const { supabase } = await getSession()
  return must(await supabase.from("recurring_items").select("*").order("next_due"))
})

export const getBudgets = cache(async (): Promise<Budget[]> => {
  const { supabase } = await getSession()
  return must(await supabase.from("budgets").select("id, category_id, monthly_limit_cents"))
})

export const getGoals = cache(async (): Promise<(SavingsGoal & { saved_cents: number; contributions: GoalContribution[] })[]> => {
  const { supabase } = await getSession()
  const goals = must(await supabase.from("savings_goals").select("*").order("archived").order("created_at"))
  const contributions: GoalContribution[] = must(
    await supabase.from("goal_contributions").select("id, goal_id, amount_cents, contributed_on, note").order("contributed_on", { ascending: false }),
  )
  return (goals as SavingsGoal[]).map((g) => {
    const mine = contributions.filter((c) => c.goal_id === g.id)
    return { ...g, contributions: mine, saved_cents: mine.reduce((s, c) => s + Number(c.amount_cents), 0) }
  })
})

export async function getCategorySpend(from: string, to: string) {
  const { supabase } = await getSession()
  const rows: { category_id: string | null; spend_cents: number }[] = must(await supabase.rpc("category_spend", { p_from: from, p_to: to }))
  return new Map(rows.map((r) => [r.category_id, Number(r.spend_cents)]))
}

export async function getCashflow(from: string, to: string) {
  const { supabase } = await getSession()
  const rows: { month: string; income_cents: number; spend_cents: number }[] = must(await supabase.rpc("monthly_cashflow", { p_from: from, p_to: to }))
  return rows.map((r) => ({ month: r.month, income: Number(r.income_cents), spend: Number(r.spend_cents) }))
}

/** Pays (income transactions, not transfers) since a date, newest first. */
export const getPays = cache(async (since: string): Promise<Pay[]> => {
  const { supabase } = await getSession()
  const incomeIds = (await getCategories()).filter((c) => c.kind === "income").map((c) => c.id)
  if (!incomeIds.length) return []
  const rows = must(
    await supabase
      .from("transactions")
      .select("id, amount_cents, occurred_on, payee")
      .in("category_id", incomeIds)
      .is("transfer_id", null)
      .gt("amount_cents", 0)
      .gte("occurred_on", since)
      .order("occurred_on", { ascending: false })
      .limit(50),
  )
  return rows.map((r) => ({ ...r, amount_cents: Number(r.amount_cents) }))
})

/** Auto-pay payments not yet confirmed, since a date (newest first). */
export const getAutoPayments = cache(async (since: string): Promise<Transaction[]> => {
  const { supabase } = await getSession()
  return must(
    await supabase
      .from("transactions")
      .select("id, account_id, category_id, amount_cents, occurred_on, payee, note, transfer_id, recurring_item_id, auto_recorded")
      .eq("auto_recorded", true)
      .gte("occurred_on", since)
      .order("occurred_on", { ascending: false }),
  )
})

const TRIP_COLUMNS =
  "id, name, destination, currency, start_date, end_date, travellers, style, daily, fx_rate, cash_share, buffer, goal_id, notes, spending_budget_cents, cash_have_local, cash_have_cents, account_id"
const num = (v: unknown) => (v == null ? null : Number(v))
/** Postgres numeric/bigint arrive as strings: make them numbers. */
export const toTrip = (t: Record<string, unknown>) =>
  ({
    ...t,
    fx_rate: num(t.fx_rate),
    cash_share: num(t.cash_share),
    buffer: Number(t.buffer),
    spending_budget_cents: num(t.spending_budget_cents),
    cash_have_local: num(t.cash_have_local),
    cash_have_cents: num(t.cash_have_cents),
  }) as Trip

export const getTrips = cache(async (): Promise<(Trip & { costs: TripCost[] })[]> => {
  const { supabase } = await getSession()
  const [trips, costs] = await Promise.all([
    must(await supabase.from("trips").select(TRIP_COLUMNS).order("start_date")),
    must(await supabase.from("trip_costs").select("id, trip_id, category, name, amount_cents, local_amount, paid_cents").order("created_at")),
  ])
  return trips.map((t) => ({
    ...toTrip(t),
    costs: (costs as TripCost[])
      .filter((c) => c.trip_id === t.id)
      .map((c) => ({ ...c, amount_cents: Number(c.amount_cents), paid_cents: Number(c.paid_cents), local_amount: c.local_amount == null ? null : Number(c.local_amount) })),
  }))
})

export const getTripSpends = cache(async (tripId: string): Promise<TripSpend[]> => {
  const { supabase } = await getSession()
  const rows = must(
    await supabase
      .from("trip_spends")
      .select("id, trip_id, spent_on, kind, category, method, amount_local, amount_cents, note, created_at")
      .eq("trip_id", tripId)
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false }),
  )
  return (rows as TripSpend[]).map((r) => ({ ...r, amount_local: Number(r.amount_local), amount_cents: Number(r.amount_cents) }))
})

/** Non-transfer transactions since a date, for insights and tax. */
export const getTransactionsSince = cache(async (since: string) => {
  const { supabase } = await getSession()
  const rows: {
    id: string
    amount_cents: number
    occurred_on: string
    category_id: string | null
    payee: string | null
    recurring_item_id: string | null
    tax_tag: string | null
    note: string | null
  }[] = []
  // Page through: a busy year can be more than one request's worth.
  for (let from = 0; ; from += 1000) {
    const page = must(
      await supabase
        .from("transactions")
        .select("id, amount_cents, occurred_on, category_id, payee, recurring_item_id, tax_tag, note")
        .is("transfer_id", null)
        .gte("occurred_on", since)
        .order("occurred_on")
        .range(from, from + 999),
    )
    rows.push(...page.map((r) => ({ ...r, amount_cents: Number(r.amount_cents) })))
    if (page.length < 1000) break
  }
  return rows
})

/** Saved daily net worth totals and every transaction on active accounts since a date. */
export const getNetWorthHistory = cache(async (since: string, activeAccountIds: string[]) => {
  const { supabase } = await getSession()
  const active = new Set(activeAccountIds)
  const snapshots = must(await supabase.from("net_worth_snapshots").select("on_date, net_cents").gte("on_date", since).order("on_date")).map((s) => ({
    on_date: s.on_date as string,
    net_cents: Number(s.net_cents),
  }))
  const txs: { occurred_on: string; amount_cents: number }[] = []
  for (let from = 0; ; from += 1000) {
    const page = must(
      await supabase
        .from("transactions")
        .select("account_id, occurred_on, amount_cents")
        .gte("occurred_on", since)
        .order("occurred_on")
        .range(from, from + 999),
    )
    for (const t of page) if (active.has(t.account_id)) txs.push({ occurred_on: t.occurred_on, amount_cents: Number(t.amount_cents) })
    if (page.length < 1000) break
  }
  return { snapshots, txs }
})

/** Save today's net worth. Called after a page has rendered; failures only cost one day's dot. */
export async function recordNetWorth(today: string, totals: { assets: number; debts: number; net: number }) {
  const { supabase } = await getSession()
  return async () => {
    const { error } = await supabase
      .from("net_worth_snapshots")
      .upsert({ on_date: today, assets_cents: totals.assets, debts_cents: totals.debts, net_cents: totals.net }, { onConflict: "user_id,on_date" })
    if (error) console.error("[net worth snapshot]", error.code, error.message)
  }
}
