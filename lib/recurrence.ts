import { addDays, addMonths, diffDays, type ISODate } from "@/lib/dates"

export const FREQUENCIES = ["weekly", "fortnightly", "monthly", "quarterly", "yearly", "custom"] as const
export type Frequency = (typeof FREQUENCIES)[number]

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  weekly: "Weekly",
  fortnightly: "Fortnightly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly",
  custom: "Every N months",
}

export type Schedule = { frequency: Frequency; interval_months: number; anchor_day: number }

/** Months between occurrences for month-based schedules, or null for week-based ones. */
export function monthStep(s: Pick<Schedule, "frequency" | "interval_months">): number | null {
  switch (s.frequency) {
    case "monthly":
      return 1
    case "quarterly":
      return 3
    case "yearly":
      return 12
    case "custom":
      return Math.max(1, s.interval_months)
    default:
      return null
  }
}

export function nextOccurrence(from: ISODate, s: Schedule): ISODate {
  if (s.frequency === "weekly") return addDays(from, 7)
  if (s.frequency === "fortnightly") return addDays(from, 14)
  return addMonths(from, monthStep(s)!, s.anchor_day)
}

/** How many times it happens per year. */
export function perYear(s: Pick<Schedule, "frequency" | "interval_months">): number {
  if (s.frequency === "weekly") return 52
  if (s.frequency === "fortnightly") return 26
  return 12 / monthStep(s)!
}

/** Average monthly cost, rounded to the cent. */
export function monthlyEquivalent(amountCents: number, s: Pick<Schedule, "frequency" | "interval_months">) {
  return Math.round((amountCents * perYear(s)) / 12)
}

export function yearlyEquivalent(amountCents: number, s: Pick<Schedule, "frequency" | "interval_months">) {
  return Math.round(amountCents * perYear(s))
}

/** Every due date in [from, to] (inclusive), starting at nextDue. Capped to avoid runaway loops. */
export function occurrencesBetween(nextDue: ISODate, s: Schedule, from: ISODate, to: ISODate, cap = 400): ISODate[] {
  const out: ISODate[] = []
  let d = nextDue
  for (let i = 0; i < cap && diffDays(d, to) <= 0; i++) {
    if (diffDays(d, from) >= 0) out.push(d)
    d = nextOccurrence(d, s)
  }
  return out
}

/**
 * Sinking fund for a big irregular bill: how much should be set aside each month, and how much
 * should already be sitting there by `today` if saving evenly since the previous due date.
 */
export function sinkingFund(amountCents: number, nextDue: ISODate, s: Schedule, today: ISODate) {
  const monthly = monthlyEquivalent(amountCents, s)
  const step = monthStep(s)
  const prevDue = step ? addMonths(nextDue, -step, s.anchor_day) : addDays(nextDue, s.frequency === "weekly" ? -7 : -14)
  const cycleDays = Math.max(1, diffDays(nextDue, prevDue))
  const elapsed = Math.min(cycleDays, Math.max(0, diffDays(today, prevDue)))
  const shouldHave = Math.round((amountCents * elapsed) / cycleDays)
  const daysLeft = Math.max(0, diffDays(nextDue, today))
  return { monthly, shouldHave, daysLeft }
}
