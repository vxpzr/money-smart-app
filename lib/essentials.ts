import "server-only"
import { getCashflow, getRecurring } from "@/lib/data"
import { addMonths, startOfMonth } from "@/lib/dates"
import { emergencyTarget } from "@/lib/emergency"
import { monthlyEquivalent } from "@/lib/recurrence"

/** Monthly bills (not income) and what an emergency fund should be, from the last 3 full months. */
export async function getEssentials(today: string) {
  const thisMonth = startOfMonth(today)
  const [flow, recurring] = await Promise.all([getCashflow(addMonths(thisMonth, -3), thisMonth), getRecurring()])
  const billsMonthly = recurring.filter((r) => r.active && r.kind !== "income").reduce((s, r) => s + monthlyEquivalent(Number(r.amount_cents), r), 0)
  return { billsMonthly: Math.round(billsMonthly), ...emergencyTarget({ monthlySpend: flow.map((f) => f.spend), billsMonthly }) }
}
