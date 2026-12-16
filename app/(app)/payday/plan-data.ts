import "server-only"
import { getAccounts, getGoals, getPays, getRecurring, getTrips } from "@/lib/data"
import { addMonths, diffDays } from "@/lib/dates"
import { getEssentials } from "@/lib/essentials"
import { payStats } from "@/lib/pay"
import { emergencySlice, payPlan, type PlanGoal } from "@/lib/payday"
import { planTrips } from "../trips/plan-context"

/**
 * Builds the pay day plan: for a given pay amount (default: your latest pay), what goes where.
 * Shared by the Pay day page and the dashboard card.
 */
export async function buildPayPlan(today: string, override?: number | null) {
  const [pays, recurring, goals, accounts, essentials, trips] = await Promise.all([
    getPays(addMonths(today, -12)),
    getRecurring(),
    getGoals(),
    getAccounts(),
    getEssentials(today),
    getTrips(),
  ])
  const stats = payStats(pays)
  const gapDays = stats.gapDays ?? 14
  const latest = pays[0] ?? null
  // The latest pay is "this pay" until the next one is due; after that, plan from today.
  const latestIsCurrent = latest ? diffDays(today, latest.occurred_on) < gapDays : false
  const payDate = latestIsCurrent && latest ? latest.occurred_on : today
  const amount = override ?? (latestIsCurrent && latest ? latest.amount_cents : stats.planOnPay || stats.typicalPay || latest?.amount_cents || 0)

  const planGoals: PlanGoal[] = []
  const { planned } = await planTrips(trips)
  const tripGoalIds = new Set(trips.map((t) => t.goal_id).filter(Boolean))
  for (const { trip, plan } of planned) {
    if (plan.daysLeft <= 0 || plan.toSave <= 0) continue
    const left = Math.max(1, Math.floor(plan.daysLeft / gapDays))
    planGoals.push({ id: trip.id, name: trip.name, perPay: Math.ceil(plan.toSave / left), kind: "trip", href: `/trips/${trip.id}` })
  }
  for (const g of goals) {
    if (g.archived || g.kind === "emergency" || tripGoalIds.has(g.id) || !g.target_date) continue
    const left = Number(g.target_cents) - g.saved_cents
    const daysLeft = diffDays(g.target_date, today)
    if (left <= 0 || daysLeft <= 0) continue
    planGoals.push({ id: g.id, name: g.name, perPay: Math.ceil(left / Math.max(1, Math.floor(daysLeft / gapDays))), kind: "goal", href: "/savings" })
  }
  const emergency = goals.find((g) => g.kind === "emergency" && !g.archived)
  const slice = emergencySlice(amount, emergency ? Number(emergency.target_cents) : essentials.target, emergency?.saved_cents ?? 0)
  if (slice > 0)
    planGoals.push({ id: emergency?.id ?? "emergency", name: emergency ? emergency.name : "Emergency fund (start one)", perPay: slice, kind: "emergency", href: "/savings" })
  for (const a of accounts.filter((a) => a.type === "hecs" && a.min_repayment_cents))
    planGoals.push({ id: a.id, name: `${a.name} extra`, perPay: Math.ceil((Number(a.min_repayment_cents) * gapDays) / (365.25 / 12)), kind: "debt", href: "/accounts" })

  const plan = payPlan({ amount, payDate, gapDays, bills: recurring, goals: planGoals })
  return { plan, amount, payDate, gapDays, latest, latestIsCurrent, hasPays: pays.length > 0 }
}
