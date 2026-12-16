import { addDays, diffDays, type ISODate } from "@/lib/dates"
import { monthlyEquivalent, occurrencesBetween, type Schedule } from "@/lib/recurrence"

// Pay day planner: when a pay lands, where it should go, in priority order. Bills due before the
// next pay come first, then money set aside for big yearly bills, then goals with a deadline (a trip),
// then the emergency fund, and whatever's left is yours to spend until the next pay. Cents.

export type PlanBill = Schedule & { id: string; name: string; kind: string; amount_cents: number; next_due: ISODate; sinking_fund: boolean; active: boolean }
export type PlanGoal = { id: string; name: string; perPay: number; href?: string; kind: "trip" | "goal" | "emergency" | "debt" }

export type PayPlanLine = { key: string; label: string; detail: string; amount: number; kind: "bill" | "sinking" | PlanGoal["kind"]; href?: string; date?: ISODate }

export function payPlan(opts: { amount: number; payDate: ISODate; gapDays: number; bills: PlanBill[]; goals: PlanGoal[] }) {
  const { amount, payDate } = opts
  const gap = Math.max(1, Math.round(opts.gapDays))
  const nextPay = addDays(payDate, gap)
  const windowEnd = addDays(nextPay, -1)
  const lines: PayPlanLine[] = []

  // 1. Bills due before the next pay (and anything already overdue).
  const outgoing = opts.bills.filter((b) => b.active && b.kind !== "income")
  for (const b of outgoing) {
    const overdue = b.next_due < payDate
    const dates = overdue ? [b.next_due] : occurrencesBetween(b.next_due, b, payDate, windowEnd)
    dates.forEach((d, i) =>
      lines.push({
        key: `${b.id}-${i}`,
        label: b.name,
        detail: overdue ? "Overdue" : `Due ${d}`,
        amount: Number(b.amount_cents),
        kind: "bill",
        date: d,
      }),
    )
  }

  // 2. Big irregular bills (yearly rego, insurance): put a little aside every pay, unless it's
  //    already being paid from this pay.
  const dueNow = new Set(lines.map((l) => l.key.split("-").slice(0, -1).join("-")))
  for (const b of outgoing.filter((b) => b.sinking_fund && !dueNow.has(b.id))) {
    const perPay = Math.ceil((monthlyEquivalent(Number(b.amount_cents), b) * gap) / (365.25 / 12))
    if (perPay > 0) lines.push({ key: `sink-${b.id}`, label: `${b.name} fund`, detail: "Saving up", amount: perPay, kind: "sinking", date: b.next_due })
  }

  // 3. Goals with deadlines, emergency fund, extra debt repayments.
  const order: PlanGoal["kind"][] = ["trip", "goal", "debt", "emergency"]
  for (const g of [...opts.goals].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)))
    if (g.perPay > 0)
      lines.push({
        key: `goal-${g.id}`,
        label: g.name,
        detail: g.kind === "emergency" ? "Safety net" : g.kind === "debt" ? "Extra repayment" : "To be ready in time",
        amount: g.perPay,
        kind: g.kind,
        href: g.href,
      })

  const committed = lines.reduce((s, l) => s + l.amount, 0)
  const left = amount - committed
  const days = Math.max(1, diffDays(nextPay, payDate))
  return {
    lines,
    committed,
    left,
    short: left < 0 ? -left : 0,
    perDay: Math.max(0, Math.floor(left / days)),
    nextPay,
    days,
    bills: lines.filter((l) => l.kind === "bill").reduce((s, l) => s + l.amount, 0),
  }
}

/** Something to start an emergency fund with: a slice of the pay, never more than what's left to save. */
export function emergencySlice(pay: number, target: number, saved: number) {
  const remaining = Math.max(0, target - saved)
  if (!remaining) return 0
  return Math.min(remaining, Math.ceil((pay * 0.1) / 500) * 500) // 10%, to the next $5
}
