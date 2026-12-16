/**
 * How big an emergency fund should be: a few months of what life actually costs you. Uses your
 * average monthly spending (recent complete months), never less than your regular bills.
 * All amounts in cents.
 */
export function emergencyTarget(opts: { monthlySpend: number[]; billsMonthly: number; months?: number }) {
  const months = opts.months ?? 3
  const real = opts.monthlySpend.filter((m) => m > 0)
  const avg = real.length ? real.reduce((s, m) => s + m, 0) / real.length : 0
  const essentials = Math.max(avg, opts.billsMonthly)
  const target = Math.ceil((essentials * months) / 10000) * 10000 // to the next $100
  return { essentials: Math.round(essentials), target, months, basis: avg >= opts.billsMonthly && real.length ? ("spending" as const) : ("bills" as const) }
}

/** How many months of essentials a balance covers. */
export const monthsCovered = (saved: number, essentials: number) => (essentials > 0 ? saved / essentials : 0)
