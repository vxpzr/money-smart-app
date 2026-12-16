import { diffDays, type ISODate } from "@/lib/dates"

export type Pay = { id: string; amount_cents: number; occurred_on: ISODate; payee: string }

export const PAYS_FOR_ESTIMATE = 3
const DAYS_PER_MONTH = 365.25 / 12
const MAX_PAYS = 13 // ~6 months of fortnightly pays
const OUTLIER_FACTOR = 2 // a pay over 2x the median is a one-off (bonus, tax refund, back pay)
const HALF_LIFE = 4 // a pay 4 paydays ago counts half as much as the latest one
const SAME_PAY_DAYS = 3 // pays this close together are one pay cycle (e.g. penalty rates paid separately)

export type PayFrequency = "weekly" | "fortnightly" | "monthly" | "irregular"

export type PayEstimate = {
  count: number
  needed: number
  frequency: PayFrequency | null
  /** Average days between paydays (median, so one late pay doesn't skew it). */
  gapDays: number | null
  /** Recency-weighted typical pay, one-offs excluded. */
  typicalPay: number
  /** Conservative pay: about 3 in 4 pays beat it. Budget on this. */
  planOnPay: number
  typicalMonthly: number | null
  planOnMonthly: number | null
  lowest: number
  highest: number
  /** Pays left out as one-offs. */
  oneOffs: number
  /** Recent 3 pays vs the 3 before, as a fraction (0.1 = up 10%). */
  trend: number | null
  confidence: "low" | "medium" | "high"
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

/** Linear-interpolated percentile (p in 0..1). */
const percentile = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b)
  const i = (s.length - 1) * p
  const lo = Math.floor(i)
  return s[lo]! + (s[Math.ceil(i)]! - s[lo]!) * (i - lo)
}

function frequencyOf(gap: number): PayFrequency {
  const near = (target: number) => Math.abs(gap - target) <= target * 0.2
  return near(7) ? "weekly" : near(14) ? "fortnightly" : near(DAYS_PER_MONTH) ? "monthly" : "irregular"
}

/**
 * Estimates what someone with unpredictable pay really earns, from the pays they've logged.
 * Robust to the things casual pay does: one-off big pays, a late or missed payday, and hours
 * creeping up or down over time.
 */
export function payStats(pays: Pay[]): PayEstimate {
  // Group pays a few days apart into one pay cycle (penalty rates, a second job, a top-up),
  // dated at the cycle's first pay. Each cycle is then one "pay" below.
  const cycles: Pay[] = []
  for (const p of [...pays].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))) {
    const last = cycles.at(-1)
    if (last && diffDays(p.occurred_on, last.occurred_on) <= SAME_PAY_DAYS) last.amount_cents += p.amount_cents
    else cycles.push({ ...p })
  }
  const recent = cycles.reverse().slice(0, MAX_PAYS)
  const count = recent.length
  const needed = Math.max(0, PAYS_FOR_ESTIMATE - count)
  if (!count)
    return {
      count,
      needed,
      frequency: null,
      gapDays: null,
      typicalPay: 0,
      planOnPay: 0,
      typicalMonthly: null,
      planOnMonthly: null,
      lowest: 0,
      highest: 0,
      oneOffs: 0,
      trend: null,
      confidence: "low",
    }

  const amounts = recent.map((p) => p.amount_cents)
  const mid = median(amounts)
  const normal = recent.filter((p) => count < PAYS_FOR_ESTIMATE || p.amount_cents <= mid * OUTLIER_FACTOR)
  const normalAmounts = normal.map((p) => p.amount_cents)

  // Newest pays weigh most: weight halves every HALF_LIFE paydays back.
  let wSum = 0
  let total = 0
  normal.forEach((p, i) => {
    const w = Math.pow(0.5, i / HALF_LIFE)
    wSum += w
    total += w * p.amount_cents
  })
  const typicalPay = Math.round(total / wSum)
  const planOnPay = Math.round(Math.min(typicalPay, normalAmounts.length >= 4 ? percentile(normalAmounts, 0.25) : Math.min(...normalAmounts)))

  // Payday rhythm from the median gap between pay cycles.
  const gaps = recent.slice(1).map((p, i) => diffDays(recent[i]!.occurred_on, p.occurred_on))
  const gapDays = gaps.length ? median(gaps) : null
  const frequency = gapDays ? frequencyOf(gapDays) : null
  const perMonth =
    frequency === "weekly" ? DAYS_PER_MONTH / 7 : frequency === "fortnightly" ? DAYS_PER_MONTH / 14 : frequency === "monthly" ? 1 : gapDays ? DAYS_PER_MONTH / gapDays : 0
  const ready = count >= PAYS_FOR_ESTIMATE && perMonth > 0

  const trend =
    normal.length >= 6
      ? (() => {
          const a = normalAmounts.slice(0, 3).reduce((s, x) => s + x, 0)
          const b = normalAmounts.slice(3, 6).reduce((s, x) => s + x, 0)
          return b > 0 ? (a - b) / b : null
        })()
      : null

  const mean = normalAmounts.reduce((s, x) => s + x, 0) / normalAmounts.length
  const cv = mean > 0 ? Math.sqrt(normalAmounts.reduce((s, x) => s + (x - mean) ** 2, 0) / normalAmounts.length) / mean : 1
  const confidence = count < PAYS_FOR_ESTIMATE ? "low" : count >= 6 && cv < 0.25 && frequency !== "irregular" ? "high" : "medium"

  return {
    count,
    needed,
    frequency,
    gapDays,
    typicalPay,
    planOnPay,
    typicalMonthly: ready ? Math.round(typicalPay * perMonth) : null,
    planOnMonthly: ready ? Math.round(planOnPay * perMonth) : null,
    lowest: Math.min(...amounts),
    highest: Math.max(...amounts),
    oneOffs: count - normal.length,
    trend,
    confidence,
  }
}
