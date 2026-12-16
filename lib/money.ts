// Money is always integer cents. Display goes through Intl so currency/locale are swappable.

export type MoneyPrefs = { currency: string; locale: string }

export const DEFAULT_PREFS: MoneyPrefs = { currency: "AUD", locale: "en-AU" }

const formatters = new Map<string, Intl.NumberFormat>()

function formatter(prefs: MoneyPrefs, compact: boolean, narrow = false) {
  const key = `${prefs.locale}|${prefs.currency}|${compact}|${narrow}`
  let f = formatters.get(key)
  if (!f) {
    f = new Intl.NumberFormat(prefs.locale, {
      style: "currency",
      currency: prefs.currency,
      ...(narrow ? { currencyDisplay: "narrowSymbol" as const } : {}),
      ...(compact ? { notation: "compact", maximumFractionDigits: 1 } : {}),
    })
    formatters.set(key, f)
  }
  return f
}

/** Number of minor units for a currency (JPY = 0, AUD = 2, KWD = 3). */
export function minorUnits(currency: string): number {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2
}

/** `narrow` shows the local symbol (¥, ฿, €) instead of a code (JPY), e.g. for trip spending money. */
export function formatMoney(cents: number | bigint, prefs: MoneyPrefs = DEFAULT_PREFS, opts?: { compact?: boolean; signed?: boolean; narrow?: boolean }) {
  const units = minorUnits(prefs.currency)
  const value = Number(cents) / 10 ** units
  const text = formatter(prefs, !!opts?.compact, !!opts?.narrow).format(Math.abs(value))
  if (value < 0) return `-${text}`
  if (opts?.signed && value > 0) return `+${text}`
  return text
}

/**
 * Parses a user-typed amount ("1,234.50", "$12", "(45.00)", "-3") into integer cents.
 * Returns null for anything that isn't a clean number. Never goes through floats for the
 * fractional part, so 0.1 + 0.2 problems can't creep in.
 */
export function parseMoney(input: string, currency = "AUD"): number | null {
  const units = minorUnits(currency)
  let s = input.trim()
  if (!s) return null

  let negative = false
  if (/^\(.*\)$/.test(s)) {
    negative = true
    s = s.slice(1, -1).trim()
  }
  // "DR"/"CR" suffixes some banks use.
  const drcr = /\s*(DR|CR)$/i.exec(s)
  if (drcr) {
    if (drcr[1]!.toUpperCase() === "DR") negative = !negative
    s = s.slice(0, drcr.index)
  }
  // Strip currency codes, then exactly one optional sign anywhere ("-$12", "$-12", "12-").
  s = s.replace(/^[A-Z]{3}\s*/i, "").replace(/\s*[A-Z]{3}$/i, "")
  const minus = (s.match(/-/g) ?? []).length
  if (minus > 1 || (s.match(/\+/g) ?? []).length > 1) return null
  if (minus === 1) negative = !negative
  s = s.replace(/[-+]/g, "")
  // Only currency symbols and spaces may remain besides the number itself.
  if (/[^\d.,\s$€£¥₹₩₦₱฿₫₪₴₺₽¢]/u.test(s.replace(/^(A|NZ|US|C|HK|S|R)\$/i, "$"))) return null
  s = s.replace(/[^\d.,]/g, "")

  if (!/^\d{1,3}(,\d{3})*(\.\d+)?$|^\d+(\.\d+)?$|^\.\d+$/.test(s)) return null
  s = s.replace(/,/g, "")

  const [whole = "0", frac = ""] = s.split(".")
  if (frac.length > units) return null
  const cents = Number(whole || "0") * 10 ** units + Number((frac + "0".repeat(units)).slice(0, units) || "0")
  if (!Number.isSafeInteger(cents)) return null
  return negative ? -cents : cents
}

/** Cents -> plain editable string, e.g. 123456 -> "1234.56" (no grouping, for inputs). */
export function centsToInput(cents: number, currency = "AUD") {
  const units = minorUnits(currency)
  const abs = Math.abs(cents)
  const whole = Math.floor(abs / 10 ** units)
  const frac = units ? "." + String(abs % 10 ** units).padStart(units, "0") : ""
  return `${cents < 0 ? "-" : ""}${whole}${frac}`
}
