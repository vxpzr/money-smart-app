// Australian resident tax and HECS/HELP estimates. These are ESTIMATES for planning: the ATO's
// numbers change each year, so the rates live here in one place. All amounts are dollars.

export type FinancialYear = { start: string; end: string; label: string }

/** 1 July – 30 June. "2026-27" for any date from 1 Jul 2026 to 30 Jun 2027. */
export function financialYear(date: string): FinancialYear {
  const [y, m] = date.split("-").map(Number) as [number, number]
  const startYear = m >= 7 ? y : y - 1
  return { start: `${startYear}-07-01`, end: `${startYear + 1}-06-30`, label: `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}` }
}

// Resident rates from 1 July 2026 (the 16% bracket drops to 15%).
const BRACKETS = [
  { over: 190_000, base: 51_370, rate: 0.45 },
  { over: 135_000, base: 31_020, rate: 0.37 },
  { over: 45_000, base: 4_020, rate: 0.3 },
  { over: 18_200, base: 0, rate: 0.15 },
]
const MEDICARE_RATE = 0.02
const MEDICARE_LOW = 27_222 // below this, no levy; it phases in at 10c per dollar over

function lito(income: number) {
  if (income <= 37_500) return 700
  if (income <= 45_000) return 700 - (income - 37_500) * 0.05
  if (income <= 66_667) return Math.max(0, 325 - (income - 45_000) * 0.015)
  return 0
}

/** Income tax + Medicare levy for a full year's taxable income. */
export function incomeTax(income: number) {
  if (income <= 0) return 0
  const b = BRACKETS.find((x) => income > x.over)
  const tax = b ? b.base + (income - b.over) * b.rate : 0
  const medicare = income <= MEDICARE_LOW ? 0 : Math.min(income * MEDICARE_RATE, (income - MEDICARE_LOW) * 0.1)
  return Math.max(0, tax - lito(income)) + medicare
}

// HECS/HELP compulsory repayments (marginal system from 2025-26): nothing up to the threshold,
// then 15c per dollar over it, and 17c per dollar over the upper threshold.
export const HECS = { threshold: 67_000, upper: 125_000, rate: 0.15, upperRate: 0.17 }

export function hecsRepayment(income: number) {
  if (income <= HECS.threshold) return 0
  if (income <= HECS.upper) return (income - HECS.threshold) * HECS.rate
  return (HECS.upper - HECS.threshold) * HECS.rate + (income - HECS.upper) * HECS.upperRate
}

/** Take-home pay for a year (tax, Medicare and HECS withheld). */
export function netIncome(gross: number, withHecs = false) {
  return gross - incomeTax(gross) - (withHecs ? hecsRepayment(gross) : 0)
}

/** Works back from take-home pay to income before tax. */
export function grossFromNet(net: number, withHecs = false) {
  if (net <= 0) return 0
  let lo = net
  let hi = net * 2.5
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (netIncome(mid, withHecs) < net) lo = mid
    else hi = mid
  }
  return Math.round((lo + hi) / 2)
}

/**
 * HECS/HELP over time: indexed on 1 June each year (on the balance then), compulsory repayments
 * come out through your tax return at the end of each financial year, plus any extra you pay.
 */
export function projectHecs(opts: { balance: number; indexation: number; income: number; incomeGrowth?: number; extraPerYear?: number; today: string }) {
  const growth = opts.incomeGrowth ?? 0.03
  const extra = opts.extraPerYear ?? 0
  let balance = opts.balance
  let income = opts.income
  let totalIndexation = 0
  let totalRepaid = 0
  const timeline: { year: string; balance: number; indexation: number; repaid: number }[] = []
  const fy = financialYear(opts.today)
  let startYear = Number(fy.start.slice(0, 4))
  // Part of this year is already gone: only the rest of the year's extra payments count.
  const daysLeftThisYear = Math.max(0, (Date.parse(fy.end) - Date.parse(opts.today)) / 86_400_000)
  let first = true

  for (let i = 0; i < 60 && balance > 0.5; i++) {
    const thisExtra = first ? extra * Math.min(1, daysLeftThisYear / 365) : extra
    // Extra payments through the year (assume about half lands before 1 June indexation).
    balance = Math.max(0, balance - thisExtra * 0.92)
    const indexation = balance * opts.indexation
    balance += indexation
    balance = Math.max(0, balance - thisExtra * 0.08)
    const compulsory = Math.min(balance, hecsRepayment(income))
    balance -= compulsory
    totalIndexation += indexation
    totalRepaid += compulsory + thisExtra
    timeline.push({ year: `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`, balance, indexation, repaid: compulsory + thisExtra })
    income *= 1 + growth
    startYear++
    first = false
  }

  const nextIndexDate = (() => {
    const y = Number(opts.today.slice(0, 4))
    const june = `${y}-06-01`
    return opts.today < june ? june : `${y + 1}-06-01`
  })()

  return {
    compulsoryThisYear: Math.min(opts.balance, hecsRepayment(opts.income)),
    nextIndexDate,
    nextIndexAmount: opts.balance * opts.indexation,
    paidOff: balance <= 0.5,
    years: timeline.length,
    paidOffYear: balance <= 0.5 ? (timeline.at(-1)?.year ?? null) : null,
    totalIndexation,
    totalRepaid,
    timeline,
    belowThreshold: opts.income <= HECS.threshold,
  }
}

// ---- Deductions ---------------------------------------------------------------------------------

/** What a work-related expense can be tagged as (matches transactions.tax_tag). */
export const TAX_TAGS = [
  { value: "work_travel", label: "Work travel & car", hint: "Travel between work sites, not to and from work" },
  { value: "work_clothing", label: "Uniform & protective gear", hint: "Not everyday clothes" },
  { value: "self_education", label: "Self-education", hint: "Courses tied to your current job" },
  { value: "tools", label: "Tools & equipment", hint: "Over $300: claimed over several years" },
  { value: "phone_internet", label: "Phone & internet (work %)", hint: "Only the work-use share" },
  { value: "home_office", label: "Working from home", hint: "Or use the fixed rate per hour" },
  { value: "donation", label: "Donations", hint: "$2+ to registered charities (DGR)" },
  { value: "tax_agent", label: "Tax agent fees", hint: "Last year's tax return" },
  { value: "income_protection", label: "Income protection insurance", hint: "Not through super" },
  { value: "other", label: "Other work expense", hint: "Keep the receipt" },
] as const
export type TaxTag = (typeof TAX_TAGS)[number]["value"]
export const TAX_TAG_LABEL = Object.fromEntries(TAX_TAGS.map((t) => [t.value, t.label])) as Record<TaxTag, string>

/** Working-from-home fixed rate, per hour (covers power, internet, phone, stationery). */
export const WFH_RATE = 0.7

/** The marginal rate (incl. Medicare) on the next dollar: what a deduction roughly saves. */
export function marginalRate(income: number) {
  if (income <= 18_200) return 0
  const step = incomeTax(income + 100) - incomeTax(income)
  return Math.max(0, Math.min(0.47, step / 100))
}
