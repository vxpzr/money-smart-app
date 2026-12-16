import { fromParts, isISODate, type ISODate } from "@/lib/dates"
import { parseMoney } from "@/lib/money"

// Bank CSV import: the owner maps columns once per bank, rows become transactions, and each row
// gets a stable hash so importing the same file twice doesn't duplicate anything.

export const DATE_FORMATS = ["dd/MM/yyyy", "MM/dd/yyyy", "yyyy-MM-dd"] as const
export type DateFormat = (typeof DATE_FORMATS)[number]

export type CsvMapping = {
  date: number
  description: number
  /** Either a single signed amount column... */
  amount?: number | null
  /** ...or separate debit/credit columns. */
  debit?: number | null
  credit?: number | null
  dateFormat: DateFormat
  /** Some banks export spending as positive numbers. */
  invertAmounts: boolean
  hasHeader: boolean
}

export type ParsedRow = { occurred_on: ISODate; amount_cents: number; payee: string }
export type RowError = { line: number; reason: string }

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }

export function parseDate(raw: string, format: DateFormat): ISODate | null {
  const s = raw.trim().split(/[ T]/)[0] ?? ""
  let y: number, m: number, d: number

  // "05 Jan 2026" / "5-Jan-26" style dates work regardless of the chosen format.
  const named = /^(\d{1,2})[\s\-/]([A-Za-z]{3})[A-Za-z]*[\s\-/](\d{2,4})$/.exec(raw.trim())
  if (named) {
    d = Number(named[1])
    m = MONTHS[named[2]!.toLowerCase()] ?? 0
    y = Number(named[3])
  } else {
    const nums = s.split(/[\/\-.]/).map((p) => p.trim())
    if (nums.length !== 3 || nums.some((p) => !/^\d+$/.test(p))) return null
    const [a, b, c] = nums.map(Number) as [number, number, number]
    if (format === "yyyy-MM-dd") [y, m, d] = [a, b, c]
    else if (format === "MM/dd/yyyy") [m, d, y] = [a, b, c]
    else [d, m, y] = [a, b, c]
  }
  if (y < 100) y += 2000
  const iso = fromParts(y, m, d)
  return isISODate(iso) ? iso : null
}

export function mapRows(rows: string[][], mapping: CsvMapping, currency = "AUD") {
  const parsed: (ParsedRow & { line: number })[] = []
  const errors: RowError[] = []
  const start = mapping.hasHeader ? 1 : 0

  for (let i = start; i < rows.length; i++) {
    const row = rows[i]!
    const line = i + 1
    if (row.every((c) => !c?.trim())) continue

    const date = parseDate(row[mapping.date] ?? "", mapping.dateFormat)
    if (!date) {
      errors.push({ line, reason: `Couldn't read the date "${row[mapping.date] ?? ""}"` })
      continue
    }

    let cents: number | null = null
    if (mapping.amount != null) {
      cents = parseMoney(row[mapping.amount] ?? "", currency)
    } else {
      const debitRaw = mapping.debit != null ? (row[mapping.debit] ?? "").trim() : ""
      const creditRaw = mapping.credit != null ? (row[mapping.credit] ?? "").trim() : ""
      const debit = debitRaw ? parseMoney(debitRaw, currency) : 0
      const credit = creditRaw ? parseMoney(creditRaw, currency) : 0
      if (debit !== null && credit !== null) cents = Math.abs(credit) - Math.abs(debit)
    }
    if (cents === null) {
      errors.push({ line, reason: "Couldn't read the amount" })
      continue
    }
    if (mapping.invertAmounts) cents = -cents
    if (cents === 0) continue

    const payee = (row[mapping.description] ?? "").replace(/\s+/g, " ").trim().slice(0, 200)
    parsed.push({ line, occurred_on: date, amount_cents: cents, payee })
  }
  return { parsed, errors }
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("")
}

/**
 * Stable per-row hash. Identical rows within one file (two $4.50 coffees on the same day) get an
 * occurrence counter so both are kept, while re-importing the same file matches the same hashes.
 */
export async function hashRows(accountId: string, rows: ParsedRow[]) {
  const seen = new Map<string, number>()
  return Promise.all(
    rows.map((r) => {
      const base = `${accountId}|${r.occurred_on}|${r.amount_cents}|${r.payee.toLowerCase()}`
      const n = (seen.get(base) ?? 0) + 1
      seen.set(base, n)
      return sha256(`${base}|${n}`)
    })
  )
}

/** Best-guess column mapping from header names. */
export function guessMapping(header: string[]): Partial<CsvMapping> {
  const find = (...needles: RegExp[]) => {
    const i = header.findIndex((h) => needles.some((n) => n.test(h.trim())))
    return i >= 0 ? i : undefined
  }
  const debit = find(/^debit/i, /withdraw/i, /money out/i)
  const credit = find(/^credit/i, /deposit/i, /money in/i)
  const amount = find(/^amount/i, /^value/i)
  return {
    date: find(/date/i),
    description: find(/desc/i, /narrat/i, /details/i, /payee/i, /merchant/i, /memo/i),
    ...(amount !== undefined || debit === undefined ? { amount: amount ?? null } : { amount: null, debit, credit: credit ?? null }),
  }
}
