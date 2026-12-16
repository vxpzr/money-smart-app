/** Account types that charge interest and take a minimum repayment. */
export const LOAN_TYPES = ["credit", "loan", "bnpl"] as const

export function isLoanType(type: string) {
  return (LOAN_TYPES as readonly string[]).includes(type)
}

// Paying off a debt with interest charged monthly on the balance.

export type Payoff = {
  /** Months until it's gone, or null if the repayment never gets ahead of the interest. */
  months: number | null
  interest: number
  /** Interest added in the first month. */
  firstInterest: number
}

const MAX_MONTHS = 600

/** `owed` and `monthly` in cents (owed positive), rate as a yearly percentage. */
export function payoff(owed: number, ratePct: number, monthly: number): Payoff {
  const r = Math.max(0, ratePct) / 100 / 12
  const firstInterest = Math.round(owed * r)
  if (owed <= 0) return { months: 0, interest: 0, firstInterest: 0 }
  if (monthly <= firstInterest || monthly <= 0) return { months: null, interest: 0, firstInterest }
  let bal = owed
  let interest = 0
  let months = 0
  while (bal > 0 && months < MAX_MONTHS) {
    const i = Math.round(bal * r)
    interest += i
    bal += i - monthly
    months++
  }
  return { months: bal > 0 ? null : months, interest, firstInterest }
}

/** A round extra amount worth suggesting: about a quarter of the repayment, at least $10. */
export function suggestedExtra(monthly: number) {
  const step = monthly >= 400_00 ? 50_00 : monthly >= 100_00 ? 25_00 : 10_00
  return Math.max(10_00, Math.round(monthly / 4 / step) * step)
}
