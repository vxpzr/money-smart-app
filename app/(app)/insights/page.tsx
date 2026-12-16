import { ArrowDownRight, ArrowUpRight, Info, Lightbulb, TrendingDown, TrendingUp } from "lucide-react"
import type { Metadata } from "next"
import { Card, CardTitle, Empty, PageHeader } from "@/components/ui"
import { getCategories, getPrefs, getTransactionsSince } from "@/lib/data"
import { addMonths, startOfMonth } from "@/lib/dates"
import { spendingInsights } from "@/lib/insights"
import { formatMoney } from "@/lib/money"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Insights" }

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

export default async function InsightsPage() {
  const prefs = await getPrefs()
  const [txs, categories] = await Promise.all([getTransactionsSince(addMonths(startOfMonth(prefs.today), -3)), getCategories()])
  const fmt = (c: number) => formatMoney(c, prefs)
  const r = spendingInsights({ txs, categories, today: prefs.today, fmt })

  if (!txs.some((t) => t.amount_cents < 0)) {
    return (
      <>
        <PageHeader title="Insights" description="What your spending is telling you." />
        <Empty>Once you&apos;ve added or imported some spending, this page shows trends, your biggest categories and where the money goes.</Empty>
      </>
    )
  }

  // Cumulative chart: this month vs last month.
  const W = 600
  const H = 200
  const days = Math.max(r.daysInMonth, r.lastCurve.length)
  const top = Math.max(1, ...r.thisCurve, ...r.lastCurve) * 1.08
  const path = (curve: number[]) => curve.map((v, i) => `${i ? "L" : "M"}${((i + 0.5) / days) * W},${H - (v / top) * H}`).join(" ")
  const lastPoint = r.thisCurve.length ? { x: ((r.thisCurve.length - 0.5) / days) * W, y: H - (r.thisCurve.at(-1)! / top) * H } : null
  const maxCat = Math.max(1, ...r.catRows.map((c) => Math.max(c.now, c.then)))
  const maxDay = Math.max(1, ...r.weekdayAvg)

  return (
    <>
      <PageHeader title="Insights" description="What your spending is telling you, compared fairly: this month so far vs the same point last month." />

      {r.insights.length ? (
        <div className="stagger mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {r.insights.map((i) => {
            const Icon = i.tone === "good" ? TrendingDown : i.tone === "bad" ? TrendingUp : i.title.startsWith("Biggest") ? Info : Lightbulb
            return (
              <div
                key={i.title}
                className={cn(
                  "flex gap-3 rounded-2xl border p-4",
                  i.tone === "good" ? "border-ok/30 bg-ok/5" : i.tone === "bad" ? "border-warn/30 bg-warn/5" : "border-border bg-surface",
                )}
              >
                <Icon className={cn("mt-0.5 size-5 shrink-0", i.tone === "good" ? "text-ok" : i.tone === "bad" ? "text-warn" : "text-accent")} aria-hidden />
                <div>
                  <p className="font-semibold">{i.title}</p>
                  <p className="text-muted mt-0.5 text-sm">{i.detail}</p>
                </div>
              </div>
            )
          })}
        </div>
      ) : null}

      <div className="stagger grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardTitle
            action={
              <span className="text-muted flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1.5">
                  <span className="bg-accent h-0.5 w-4 rounded" /> This month
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="border-muted h-0 w-4 border-t border-dashed" /> Last month
                </span>
              </span>
            }
          >
            Spending this month
          </CardTitle>
          <div className="mb-3 flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <p className="tabular text-3xl font-semibold">{fmt(r.mtd)}</p>
            {r.change !== null ? (
              <p className={cn("flex items-center gap-1 text-sm font-medium", r.change > 0 ? "text-warn" : "text-ok")}>
                {r.change > 0 ? <ArrowUpRight className="size-4" aria-hidden /> : <ArrowDownRight className="size-4" aria-hidden />}
                {Math.abs(Math.round(r.change * 100))}% vs this point last month
              </p>
            ) : null}
            {r.projected ? <p className="text-muted text-sm">On pace for {fmt(r.projected)}</p> : null}
          </div>
          <svg viewBox={`0 0 ${W} ${H + 4}`} className="h-48 w-full overflow-visible" role="img" aria-label="Running total of spending this month compared with last month">
            {[0.25, 0.5, 0.75].map((f) => (
              <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="var(--border)" strokeDasharray="2 4" />
            ))}
            <path d={path(r.lastCurve)} fill="none" stroke="var(--muted)" strokeOpacity="0.6" strokeWidth="2" strokeDasharray="5 5" />
            <path d={path(r.thisCurve)} pathLength={1} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="animate-draw" />
            {lastPoint ? <circle cx={lastPoint.x} cy={lastPoint.y} r="5" fill="var(--accent)" className="animate-pop" style={{ animationDelay: "1s" }} /> : null}
          </svg>
          <div className="text-muted mt-1 flex justify-between text-[11px]">
            <span>1st</span>
            <span>{days}th</span>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardTitle>By day of the week</CardTitle>
          <div className="flex h-44 items-end gap-2">
            {r.weekdayAvg.map((v, i) => (
              <div key={DAYS[i]} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-muted tabular text-[10px]">{v ? fmt(Math.round(v)).replace(/\.\d+$/, "") : ""}</span>
                <div
                  className={cn("animate-grow-y w-full rounded-t-md", v === maxDay ? "bg-accent" : "bg-accent/35")}
                  style={{ height: `${Math.max(2, (v / maxDay) * 100)}%`, animationDelay: `${i * 40}ms` }}
                />
                <span className="text-muted text-xs">{DAYS[i]}</span>
              </div>
            ))}
          </div>
          <p className="text-muted mt-3 text-xs">Average spend on each day over the last 3 months.</p>
        </Card>

        <Card className="lg:col-span-3">
          <CardTitle action={<span className="text-muted text-xs">vs same point last month</span>}>Categories</CardTitle>
          <ul className="grid gap-3">
            {r.catRows.slice(0, 10).map((c) => {
              const delta = c.now - c.then
              return (
                <li key={c.id ?? "none"} className="text-sm">
                  <div className="mb-1 flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ background: c.color }} />
                      {c.name}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="tabular font-medium">{fmt(c.now)}</span>
                      {c.then || c.now ? (
                        <span className={cn("tabular w-20 text-right text-xs", delta > 0 ? "text-warn" : delta < 0 ? "text-ok" : "text-muted")}>
                          {delta === 0 ? "same" : `${delta > 0 ? "+" : "−"}${fmt(Math.abs(delta))}`}
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <div className="bg-surface-2 relative h-2 overflow-hidden rounded-full">
                    <div className="absolute inset-y-0 left-0 rounded-full opacity-30" style={{ width: `${(c.then / maxCat) * 100}%`, background: c.color }} />
                    <div className="animate-grow-x absolute inset-y-0 left-0 rounded-full" style={{ width: `${(c.now / maxCat) * 100}%`, background: c.color }} />
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="text-muted mt-3 text-xs">Solid bar: this month so far. Faded bar: the same point last month.</p>
        </Card>

        <Card className="lg:col-span-2">
          <CardTitle action={<span className="text-muted text-xs">last 3 months</span>}>Where it goes</CardTitle>
          {r.topPayees.length ? (
            <ol className="grid gap-2">
              {r.topPayees.map((p, i) => (
                <li key={p.name} className="flex items-center gap-3 text-sm">
                  <span className="bg-surface-2 text-muted grid size-7 shrink-0 place-items-center rounded-lg text-xs font-semibold">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="text-muted text-xs">
                      {p.count} time{p.count === 1 ? "" : "s"} · about {fmt(Math.round(p.total / p.count))} each
                    </span>
                  </span>
                  <span className="tabular font-medium">{fmt(p.total)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-muted text-sm">Add payees to your transactions to see where your money goes.</p>
          )}
        </Card>
      </div>
    </>
  )
}
