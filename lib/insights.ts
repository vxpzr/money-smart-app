import { addDays, addMonths, diffDays, startOfMonth, type ISODate } from "@/lib/dates"

// Spending insights from plain transactions. Spending = money out that isn't a transfer between
// your own accounts. All amounts in cents (spending as positive numbers).

export type InsightTx = { id: string; amount_cents: number; occurred_on: ISODate; category_id: string | null; payee: string | null; recurring_item_id: string | null }
export type InsightCategory = { id: string; name: string; color: string }

export type Insight = { tone: "good" | "bad" | "info"; title: string; detail: string }

const spendOf = (t: InsightTx) => (t.amount_cents < 0 ? -t.amount_cents : 0)
const sum = (xs: InsightTx[]) => xs.reduce((s, t) => s + spendOf(t), 0)

function byCategory(xs: InsightTx[]) {
  const m = new Map<string | null, number>()
  for (const t of xs) if (t.amount_cents < 0) m.set(t.category_id, (m.get(t.category_id) ?? 0) + spendOf(t))
  return m
}

/** Tidies payee text so "WOOLWORTHS 1234 SYDNEY" and "Woolworths" group together. */
export function payeeKey(p: string | null) {
  if (!p) return null
  const clean = p
    .toLowerCase()
    .replace(/\b(pty|ltd|limited|au|aus|nsw|vic|qld|sa|wa|tas|act|nt)\b/g, "")
    .replace(/[^a-z\s&']/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  // Banks tack on store numbers and suburbs, so the first real word is the most stable key.
  const words = clean.split(" ").filter((w) => w.length > 1)
  if (!words.length) return null
  return words[0]!.length <= 3 && words[1] ? `${words[0]} ${words[1]}` : words[0]!
}

export function spendingInsights(opts: { txs: InsightTx[]; categories: InsightCategory[]; today: ISODate; fmt: (cents: number) => string }) {
  const { txs, today, fmt } = opts
  const cat = new Map(opts.categories.map((c) => [c.id, c]))
  const catName = (id: string | null) => (id ? (cat.get(id)?.name ?? "Other") : "Uncategorised")
  const out = txs.filter((t) => t.amount_cents < 0)

  const monthStart = startOfMonth(today)
  const lastStart = addMonths(monthStart, -1)
  const dayOfMonth = diffDays(today, monthStart) + 1
  // Compare like with like: this month so far vs the same number of days last month.
  const lastSamePoint = addDays(lastStart, Math.min(dayOfMonth, diffDays(monthStart, lastStart)) - 1)

  const thisMonth = out.filter((t) => t.occurred_on >= monthStart && t.occurred_on <= today)
  const lastMonthToDate = out.filter((t) => t.occurred_on >= lastStart && t.occurred_on <= lastSamePoint)
  const lastMonth = out.filter((t) => t.occurred_on >= lastStart && t.occurred_on < monthStart)
  const threeMonths = out.filter((t) => t.occurred_on >= addMonths(monthStart, -3) && t.occurred_on < monthStart)

  const mtd = sum(thisMonth)
  const lastMtd = sum(lastMonthToDate)
  const change = lastMtd > 0 ? (mtd - lastMtd) / lastMtd : null

  // Daily running totals for the chart.
  const daysInMonth = diffDays(addMonths(monthStart, 1), monthStart)
  const lastDays = diffDays(monthStart, lastStart)
  const cumulative = (xs: InsightTx[], start: ISODate, days: number) => {
    const perDay = Array.from({ length: days }, () => 0)
    for (const t of xs) {
      const i = diffDays(t.occurred_on, start)
      if (i >= 0 && i < days) perDay[i]! += spendOf(t)
    }
    let run = 0
    return perDay.map((v) => (run += v))
  }
  const thisCurve = cumulative(thisMonth, monthStart, daysInMonth).slice(0, dayOfMonth)
  const lastCurve = cumulative(lastMonth, lastStart, lastDays)

  // Categories: this month so far vs the same point last month.
  const nowCats = byCategory(thisMonth)
  const thenCats = byCategory(lastMonthToDate)
  const catRows = [...new Set([...nowCats.keys(), ...thenCats.keys()])]
    .map((id) => ({ id, name: catName(id), color: id ? (cat.get(id)?.color ?? "#64748b") : "#94a3b8", now: nowCats.get(id) ?? 0, then: thenCats.get(id) ?? 0 }))
    .sort((a, b) => b.now - a.now)

  // Payees over 3 months + this month.
  const payees = new Map<string, { name: string; total: number; count: number }>()
  for (const t of [...threeMonths, ...thisMonth]) {
    const k = payeeKey(t.payee)
    if (!k) continue
    const p = payees.get(k) ?? { name: t.payee!.trim(), total: 0, count: 0 }
    p.total += spendOf(t)
    p.count++
    payees.set(k, p)
  }
  const topPayees = [...payees.values()].sort((a, b) => b.total - a.total).slice(0, 6)

  // Weekday pattern over 3 months + this month (Mon..Sun).
  const weekday = Array.from({ length: 7 }, () => 0)
  const weekdayDays = Array.from({ length: 7 }, () => new Set<string>())
  const span = [...threeMonths, ...thisMonth]
  const firstDay = addMonths(monthStart, -3)
  for (let d = firstDay; d <= today; d = addDays(d, 1)) weekdayDays[(new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7]!.add(d)
  for (const t of span) weekday[(new Date(t.occurred_on + "T00:00:00Z").getUTCDay() + 6) % 7]! += spendOf(t)
  const weekdayAvg = weekday.map((v, i) => (weekdayDays[i]!.size ? v / weekdayDays[i]!.size : 0))

  const biggest = [...thisMonth].sort((a, b) => a.amount_cents - b.amount_cents)[0] ?? null
  const recurringShare = mtd > 0 ? sum(thisMonth.filter((t) => t.recurring_item_id)) / mtd : 0
  const avgMonth = threeMonths.length ? sum(threeMonths) / 3 : null
  const projected = dayOfMonth > 3 ? Math.round((mtd / dayOfMonth) * daysInMonth) : null

  // Plain-English observations, most useful first.
  const insights: Insight[] = []
  if (change !== null && Math.abs(change) >= 0.1) {
    insights.push(
      change > 0
        ? { tone: "bad", title: `Spending is up ${Math.round(change * 100)}%`, detail: `${fmt(mtd)} so far this month, vs ${fmt(lastMtd)} by this point last month.` }
        : { tone: "good", title: `Spending is down ${Math.round(-change * 100)}%`, detail: `${fmt(mtd)} so far this month, vs ${fmt(lastMtd)} by this point last month.` },
    )
  }
  if (projected && avgMonth) {
    const diff = projected - avgMonth
    if (Math.abs(diff) / avgMonth >= 0.1)
      insights.push({
        tone: diff > 0 ? "bad" : "good",
        title: `On pace for ${fmt(projected)} this month`,
        detail: `That's ${fmt(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than your usual ${fmt(Math.round(avgMonth))}.`,
      })
  }
  const movers = catRows.filter((c) => c.then > 0 || c.now > 0).map((c) => ({ ...c, delta: c.now - c.then }))
  const up = movers.filter((c) => c.delta > 2000 && c.then > 0).sort((a, b) => b.delta - a.delta)[0]
  if (up) insights.push({ tone: "bad", title: `${up.name} is up ${fmt(up.delta)}`, detail: `${fmt(up.now)} this month so far, vs ${fmt(up.then)} by now last month.` })
  const down = movers.filter((c) => c.delta < -2000).sort((a, b) => a.delta - b.delta)[0]
  if (down)
    insights.push({ tone: "good", title: `${down.name} is down ${fmt(-down.delta)}`, detail: `${fmt(down.now)} this month so far, vs ${fmt(down.then)} by now last month.` })
  if (biggest)
    insights.push({ tone: "info", title: `Biggest spend: ${fmt(spendOf(biggest))}`, detail: `${biggest.payee || catName(biggest.category_id)}, ${catName(biggest.category_id)}.` })
  if (recurringShare >= 0.25)
    insights.push({
      tone: "info",
      title: `${Math.round(recurringShare * 100)}% of this month is bills & subs`,
      detail: "Worth a look on the Bills page for anything you no longer use.",
    })
  const maxDay = weekdayAvg.indexOf(Math.max(...weekdayAvg))
  const avgAll = weekdayAvg.reduce((s, v) => s + v, 0) / 7
  if (avgAll > 0 && weekdayAvg[maxDay]! > avgAll * 1.5)
    insights.push({
      tone: "info",
      title: `${["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"][maxDay]} cost the most`,
      detail: `About ${fmt(Math.round(weekdayAvg[maxDay]!))} on an average ${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][maxDay]}, vs ${fmt(Math.round(avgAll))} a day overall.`,
    })

  return { mtd, lastMtd, change, projected, avgMonth, dayOfMonth, daysInMonth, thisCurve, lastCurve, catRows, topPayees, weekdayAvg, insights, count: thisMonth.length }
}
