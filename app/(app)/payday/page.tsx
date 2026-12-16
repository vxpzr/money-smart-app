import { AlertTriangle, ArrowRight } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Card, CardTitle, Empty, Input, PageHeader, buttonVariants } from "@/components/ui"
import { getPrefs } from "@/lib/data"
import { formatDate } from "@/lib/dates"
import { centsToInput, formatMoney, minorUnits } from "@/lib/money"
import type { PayPlanLine } from "@/lib/payday"
import { cn } from "@/lib/utils"
import { KIND_STYLE } from "./kinds"
import { buildPayPlan } from "./plan-data"

export const metadata: Metadata = { title: "Pay day" }

export default async function PayDayPage({ searchParams }: PageProps<"/payday">) {
  const prefs = await getPrefs()
  const raw = (await searchParams).amount
  const typed = typeof raw === "string" ? Number(raw.replace(/[^\d.]/g, "")) : NaN
  const override = Number.isFinite(typed) && typed > 0 && typed < 1e9 ? Math.round(typed * 10 ** minorUnits(prefs.currency)) : null
  const { plan, amount, payDate, latest, latestIsCurrent, hasPays } = await buildPayPlan(prefs.today, override)
  const fmt = (c: number) => formatMoney(c, prefs)
  const date = (d: string) => formatDate(d, prefs.locale, { weekday: "short", day: "numeric", month: "short" })

  if (!hasPays && !override) {
    return (
      <>
        <PageHeader title="Pay day" description="Where each pay should go, before you spend it." />
        <Empty>Log a pay on the dashboard (or import your transactions) and this page splits it into bills, savings and spending money.</Empty>
      </>
    )
  }

  const segments = [...groupByKind(plan.lines), ...(plan.left > 0 ? [{ kind: "free" as const, amount: plan.left }] : [])]
  const total = Math.max(amount, plan.committed)

  return (
    <>
      <PageHeader
        title="Pay day"
        description={
          override
            ? `Planning a pay of ${fmt(amount)}.`
            : latestIsCurrent && latest
              ? `Your pay on ${date(latest.occurred_on)}: ${fmt(amount)}. Here's where it should go before ${date(plan.nextPay)}.`
              : `Your next pay, about ${fmt(amount)}. Here's where it should go.`
        }
      />

      {/* ---- The split ---- */}
      <Card className="mb-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-muted text-sm">{plan.short ? "This pay is short by" : `Yours to spend until ${date(plan.nextPay)}`}</p>
            <p className={cn("tabular text-4xl font-semibold tracking-tight", plan.short ? "text-warn" : "text-accent")}>{fmt(plan.short || plan.left)}</p>
            {!plan.short ? (
              <p className="text-muted text-sm">
                About {fmt(plan.perDay)} a day for {plan.days} days
              </p>
            ) : null}
          </div>
          <form className="flex items-center gap-2" role="search" aria-label="Plan a different amount">
            <Input name="amount" inputMode="decimal" placeholder="Try another amount" defaultValue={override ? centsToInput(amount, prefs.currency) : ""} className="w-44" />
            <button className={buttonVariants({ variant: "secondary" })}>Plan</button>
            {override ? (
              <Link href="/payday" className="text-muted hover:text-fg text-sm">
                Reset
              </Link>
            ) : null}
          </form>
        </div>

        <div className="bg-surface-2 mt-6 flex h-5 overflow-hidden rounded-full" role="img" aria-label="How this pay is split">
          {segments.map((s, i) => (
            <div
              key={s.kind}
              className="animate-grow-x h-full first:rounded-l-full last:rounded-r-full"
              style={{ width: `${(s.amount / total) * 100}%`, background: KIND_STYLE[s.kind].color, animationDelay: `${i * 80}ms` }}
              title={`${KIND_STYLE[s.kind].label}: ${fmt(s.amount)}`}
            />
          ))}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
          {segments.map((s) => (
            <li key={s.kind} className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: KIND_STYLE[s.kind].color }} />
              <span className="text-muted">{KIND_STYLE[s.kind].label}</span>
              <span className="tabular font-medium">{fmt(s.amount)}</span>
            </li>
          ))}
        </ul>

        {plan.short ? (
          <p className="bg-warn/10 text-warn mt-5 flex gap-2 rounded-xl px-4 py-3 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            Bills and savings add up to {fmt(plan.committed)}, more than this pay. Bills come first. Savings for trips and goals are the easiest to trim this time, then catch up
            next pay.
          </p>
        ) : null}
      </Card>

      {/* ---- Step by step ---- */}
      <div className="stagger grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle action={<span className="text-muted tabular text-sm">{fmt(plan.bills)}</span>}>Bills before {date(plan.nextPay)}</CardTitle>
          {plan.lines.some((l) => l.kind === "bill") ? (
            <Lines lines={plan.lines.filter((l) => l.kind === "bill")} fmt={fmt} date={date} />
          ) : (
            <p className="text-muted text-sm">Nothing due before your next pay. 🎉</p>
          )}
          <p className="text-muted mt-4 text-xs">Leave this in your everyday account so the payments go through.</p>
        </Card>

        <Card>
          <CardTitle action={<span className="text-muted tabular text-sm">{fmt(plan.committed - plan.bills)}</span>}>Move to savings</CardTitle>
          {plan.lines.some((l) => l.kind !== "bill") ? (
            <Lines lines={plan.lines.filter((l) => l.kind !== "bill")} fmt={fmt} date={date} />
          ) : (
            <p className="text-muted text-sm">No savings goals with a deadline yet.</p>
          )}
          <p className="text-muted mt-4 text-xs">Moving it on pay day, before you spend, is what makes it stick.</p>
        </Card>
      </div>

      <p className="text-muted mt-6 text-xs">
        Based on {payDate === prefs.today ? "today" : `your pay on ${date(payDate)}`} and a pay every {plan.days} days. Bills come from Bills &amp; subs, savings from your trips,
        goals with a date, and your emergency fund.
      </p>
    </>
  )
}

function groupByKind(lines: PayPlanLine[]) {
  const m = new Map<PayPlanLine["kind"], number>()
  for (const l of lines) m.set(l.kind, (m.get(l.kind) ?? 0) + l.amount)
  return [...m.entries()].map(([kind, amount]) => ({ kind, amount }))
}

function Lines({ lines, fmt, date }: { lines: PayPlanLine[]; fmt: (c: number) => string; date: (d: string) => string }) {
  return (
    <ul className="stagger-rows grid gap-1">
      {lines.map((l) => {
        const { icon: Icon, color } = KIND_STYLE[l.kind]
        const body = (
          <>
            <span className="grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: `color-mix(in oklch, ${color} 18%, transparent)` }}>
              <Icon className="size-4" style={{ color }} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{l.label}</span>
              <span className={cn("text-xs", l.detail === "Overdue" ? "text-danger" : "text-muted")}>{l.kind === "sinking" && l.date ? `Saving for ${date(l.date)}` : l.date && l.detail !== "Overdue" ? `Due ${date(l.date)}` : l.detail}</span>
            </span>
            <span className="tabular text-sm font-medium">{fmt(l.amount)}</span>
            {l.href ? <ArrowRight className="text-muted size-3.5" aria-hidden /> : null}
          </>
        )
        return (
          <li key={l.key}>
            {l.href ? (
              <Link href={l.href} className="hover:bg-surface-2/60 -mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors">
                {body}
              </Link>
            ) : (
              <div className="-mx-2 flex items-center gap-3 px-2 py-1.5">{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
