import "server-only"
import { addMonths } from "@/lib/dates"
import { getAccounts, getGoals, getPays, getPrefs, getProfile, getRecurring } from "@/lib/data"
import { liveRate, type Rate } from "@/lib/fx"
import { payStats } from "@/lib/pay"
import { planTrip } from "@/lib/trips"
import type { Trip, TripCost } from "@/lib/types"

const GAP: Record<string, number> = { weekly: 7, fortnightly: 14, monthly: 365.25 / 12 }

/** Everything needed to plan trips: prefs, saved amounts, live rates and how often you're paid. */
export async function planTrips<T extends Trip & { costs: TripCost[] }>(trips: T[]) {
  const prefs = await getPrefs()
  const [profile, goals, recurring, pays, accounts] = await Promise.all([getProfile(), getGoals(), getRecurring(), getPays(addMonths(prefs.today, -6)), getAccounts()])

  // How often money comes in: from logged pays, else a regular income, else nothing.
  const fromPays = payStats(pays)
  const income = recurring.find((r) => r.active && r.kind === "income")
  const payGapDays = fromPays.count >= 3 && fromPays.gapDays ? fromPays.gapDays : income ? (GAP[income.frequency] ?? null) : null
  const payLabel = payGapDays ? (Math.abs(payGapDays - 14) <= 2 ? "fortnightly pay" : Math.abs(payGapDays - 7) <= 1 ? "weekly pay" : "pay") : null

  const currencies = [...new Set(trips.map((t) => t.currency))]
  const live = new Map<string, Rate | null>(await Promise.all(currencies.map(async (c) => [c, await liveRate(prefs.currency, c)] as const)))

  const planned = trips.map((t) => {
    const liveR = live.get(t.currency) ?? null
    const rate = t.fx_rate ?? liveR?.rate ?? 0
    const goal = goals.find((g) => g.id === t.goal_id)
    // A dedicated trip account: whatever's in it is what's saved. Otherwise, the goal's contributions.
    const account = t.account_id ? accounts.find((a) => a.id === t.account_id) : undefined
    const saved = account ? Math.max(0, Number(account.balance_cents)) : (goal?.saved_cents ?? 0)
    const plan = planTrip(t, t.costs, { rate, homeCurrency: prefs.currency, saved, today: prefs.today, payGapDays })
    return { trip: t, plan, rate, liveRate: liveR, goal, account }
  })
  return { prefs, profile, planned, payLabel, accounts }
}
