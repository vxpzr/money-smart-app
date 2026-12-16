// Plain calendar dates ("yyyy-MM-dd") handled without timezones: a bill due on the 3rd is due on
// the 3rd wherever you are. "Today" is computed in the owner's timezone.

export type ISODate = string

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export function isISODate(s: string): s is ISODate {
  const m = ISO_RE.exec(s)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  return mo >= 1 && mo <= 12 && d >= 1 && d <= daysInMonth(y, mo)
}

export function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function parts(date: ISODate) {
  const [y, m, d] = date.split("-").map(Number)
  return { y: y!, m: m!, d: d! }
}

export function fromParts(y: number, m: number, d: number): ISODate {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
}

export function todayIn(timeZone: string, now = new Date()): ISODate {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now)
  } catch {
    return now.toISOString().slice(0, 10)
  }
}

export function addDays(date: ISODate, days: number): ISODate {
  const { y, m, d } = parts(date)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Adds months, clamping to the end of the month and preferring `anchorDay` when it fits. */
export function addMonths(date: ISODate, months: number, anchorDay?: number): ISODate {
  const { y, m, d } = parts(date)
  const total = y * 12 + (m - 1) + months
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  return fromParts(ny, nm, Math.min(anchorDay ?? d, daysInMonth(ny, nm)))
}

export function diffDays(a: ISODate, b: ISODate) {
  const pa = parts(a)
  const pb = parts(b)
  return Math.round((Date.UTC(pa.y, pa.m - 1, pa.d) - Date.UTC(pb.y, pb.m - 1, pb.d)) / 86_400_000)
}

export function startOfMonth(date: ISODate): ISODate {
  const { y, m } = parts(date)
  return fromParts(y, m, 1)
}

/**
 * Display a calendar date. With no options it's numeric with dashes in the locale's order:
 * en-AU -> "16-12-2026", en-US -> "12-16-2026". Pass options for other styles ("Wed 16 Dec").
 */
export function formatDate(date: ISODate, locale = "en-AU", opts?: Intl.DateTimeFormatOptions) {
  const { y, m, d } = parts(date)
  const when = new Date(Date.UTC(y, m - 1, d))
  if (opts) return new Intl.DateTimeFormat(locale, { ...opts, timeZone: "UTC" }).format(when)
  return new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" })
    .formatToParts(when)
    .map((p) => (p.type === "literal" ? "-" : p.value))
    .join("")
}

export function monthLabel(date: ISODate, locale = "en-AU") {
  return formatDate(date, locale, { month: "short", year: "2-digit" })
}
