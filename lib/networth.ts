import { addDays, type ISODate } from "@/lib/dates"

export type NetWorthPoint = { date: ISODate; cents: number; estimated: boolean }

/** Totals across active accounts: what you own, what you owe, and the difference. */
export function netWorthTotals(balances: number[]) {
  let assets = 0
  let debts = 0
  for (const b of balances) {
    if (b >= 0) assets += b
    else debts -= b
  }
  return { assets, debts, net: assets - debts }
}

/**
 * Net worth for every day from `since` to `today`.
 * It walks backwards from today's real total. A saved daily snapshot is taken as the truth for its
 * day, which keeps balance corrections and HECS indexation honest. Between known points, each
 * day's transactions are undone, so the value at the end of day D is the next day's value minus
 * what happened on that next day. Days before the first snapshot are marked estimated.
 */
export function netWorthSeries({
  today,
  since,
  current,
  snapshots,
  txs,
}: {
  today: ISODate
  since: ISODate
  current: number
  snapshots: { on_date: string; net_cents: number }[]
  txs: { occurred_on: string; amount_cents: number }[]
}): NetWorthPoint[] {
  if (since > today) return []
  const snap = new Map(snapshots.map((s) => [s.on_date, Number(s.net_cents)]))
  const byDay = new Map<string, number>()
  for (const t of txs) byDay.set(t.occurred_on, (byDay.get(t.occurred_on) ?? 0) + Number(t.amount_cents))
  const firstSnapshot = snapshots.reduce<string | null>((m, s) => (m === null || s.on_date < m ? s.on_date : m), null)

  const out: NetWorthPoint[] = []
  let value = current
  for (let d = today; d >= since; d = addDays(d, -1)) {
    if (d !== today && snap.has(d)) value = snap.get(d)!
    out.push({ date: d, cents: value, estimated: d !== today && (firstSnapshot === null || d < firstSnapshot) })
    value -= byDay.get(d) ?? 0
  }
  return out.reverse()
}
