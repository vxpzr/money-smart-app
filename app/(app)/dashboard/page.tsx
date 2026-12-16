import type { Metadata } from "next"
import { ArrowRight, BellRing } from "lucide-react"
import Link from "next/link"
import { after } from "next/server"
import { CashflowChart, CategoryDonut } from "@/components/charts"
import { LogPayCard } from "@/components/log-pay"
import { AnimatedMoney } from "@/components/motion"
import { Card, CardTitle, Empty, PageHeader, Progress } from "@/components/ui"
import { getAccounts, getBudgets, getCashflow, getCategories, getCategorySpend, getGoals, getPays, getPrefs, getProfile, getRecurring, getTrips, recordNetWorth } from "@/lib/data"
import { addDays, addMonths, diffDays, formatDate, monthLabel, startOfMonth } from "@/lib/dates"
import { formatMoney, type MoneyPrefs } from "@/lib/money"
import { netWorthTotals } from "@/lib/networth"
import { monthlyEquivalent, occurrencesBetween } from "@/lib/recurrence"
import { dueSoon } from "@/lib/reminders"
import { cn } from "@/lib/utils"
import { KIND_STYLE } from "../payday/kinds"
import { buildPayPlan } from "../payday/plan-data"
import { planTrips } from "../trips/plan-context"

export const metadata: Metadata = { title: "Dashboard" }

export default async function DashboardPage() {
  const [prefs, profile] = await Promise.all([getPrefs(), getProfile()])
  const monthStart = startOfMonth(prefs.today)
  const nextMonth = addMonths(monthStart, 1)
  const sixAgo = addMonths(monthStart, -5)

  const [accounts, categories, budgets, goals, recurring, spend, cashflow, pays] = await Promise.all([
    getAccounts(),
    getCategories(),
    getBudgets(),
    getGoals(),
    getRecurring(),
    getCategorySpend(monthStart, nextMonth),
    getCashflow(sixAgo, nextMonth),
    getPays(addMonths(prefs.today, -6)),
  ])

  const fmt = (c: number) => formatMoney(c, prefs)
  const thisMonth = cashflow.find((c) => c.month === monthStart) ?? {
    income: 0,
    spend: 0,
  }
  const net = thisMonth.income - thisMonth.spend
  const savingsRate = thisMonth.income > 0 ? Math.round((net / thisMonth.income) * 100) : null
  // Spendable = everyday, savings and cash. Net worth adds investments and super, minus debts.
  const available = accounts.filter((a) => ["everyday", "savings", "cash"].includes(a.type)).reduce((s, a) => s + Number(a.balance_cents), 0)
  const netWorth = accounts.reduce((s, a) => s + Number(a.balance_cents), 0)
  // Save today's total for the net worth chart (after the page is sent).
  after(await recordNetWorth(prefs.today, netWorthTotals(accounts.map((a) => Number(a.balance_cents)))))

  const months = Array.from({ length: 6 }, (_, i) => addMonths(sixAgo, i))
  const chart = months.map((m) => {
    const row = cashflow.find((c) => c.month === m)
    return {
      label: monthLabel(m, prefs.locale),
      income: row?.income ?? 0,
      spend: row?.spend ?? 0,
    }
  })

  const catById = new Map(categories.map((c) => [c.id, c]))
  const donut = [...spend.entries()]
    .map(([id, value]) => ({
      name: id ? (catById.get(id)?.name ?? "Other") : "Uncategorised",
      value,
      color: id ? (catById.get(id)?.color ?? "#64748b") : "#94a3b8",
    }))
    .sort((a, b) => b.value - a.value)

  const outgoing = recurring.filter((r) => r.active && r.kind !== "income")
  const committed = outgoing.reduce((s, r) => s + monthlyEquivalent(r.amount_cents, r), 0)
  const horizon = addDays(prefs.today, 30)
  const upcoming = outgoing
    .flatMap((r) => (diffDays(r.next_due, prefs.today) < 0 ? [{ r, date: r.next_due }] : occurrencesBetween(r.next_due, r, prefs.today, horizon).map((date) => ({ r, date }))))
    .sort((a, b) => a.date.localeCompare(b.date))
  const dueSoonTotal = upcoming.reduce((s, u) => s + u.r.amount_cents, 0)

  // Bills to flag now (Settings → Bill reminders), and an active trip to jump into.
  const reminders = dueSoon(recurring, prefs.today, profile.reminder_days)
  const [payday, { planned }] = await Promise.all([buildPayPlan(prefs.today), planTrips(await getTrips())])
  const awayTrip = planned.find((p) => p.trip.start_date <= prefs.today && p.trip.end_date >= prefs.today)?.trip

  // People with pay that changes (or no predictable income set up) get the quick "log a pay" card.
  const logsPays = profile.irregular_income || !recurring.some((r) => r.active && r.kind === "income")
  const hasData = cashflow.length > 0 || recurring.length > 0

  return (
    <>
      <PageHeader
        title={profile.display_name ? `Hi ${profile.display_name}` : "Dashboard"}
        description={formatDate(prefs.today, prefs.locale, {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })}
      />

      {!hasData ? (
        <Card className="animate-fade-up mb-6">
          <h2 className="font-semibold">Getting started</h2>
          <ol className="text-muted mt-2 list-decimal space-y-1 pl-5 text-sm">
            <li>
              Check your{" "}
              <Link className="underline" href="/accounts">
                accounts
              </Link>{" "}
              and set starting balances.
            </li>
            <li>
              <Link className="underline" href="/transactions/import">
                Import a CSV
              </Link>{" "}
              from your bank, or add transactions by hand.
            </li>
            <li>
              Add your{" "}
              <Link className="underline" href="/recurring">
                subscriptions and yearly bills
              </Link>
              .
            </li>
            <li>
              Set{" "}
              <Link className="underline" href="/budgets">
                budgets
              </Link>{" "}
              and{" "}
              <Link className="underline" href="/savings">
                savings goals
              </Link>
              .
            </li>
          </ol>
        </Card>
      ) : null}

      <div className="stagger mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Money in this month" cents={thisMonth.income} prefs={prefs} tone="ok" />
        <Stat label="Money out this month" cents={thisMonth.spend} prefs={prefs} />
        <Stat label="Left over" cents={net} prefs={prefs} tone={net < 0 ? "danger" : "ok"} sub={savingsRate !== null ? `${savingsRate}% savings rate` : undefined} />
        <Stat label="Available cash" cents={available} prefs={prefs} sub={`Net worth ${fmt(netWorth)}`} tone={available < 0 ? "danger" : undefined} />
      </div>

      {awayTrip ? (
        <Link
          href={`/trips/${awayTrip.id}/away`}
          className="border-accent/50 bg-accent/10 hover:bg-accent/15 animate-fade-up mb-6 flex items-center justify-between gap-3 rounded-2xl border px-5 py-4 transition-colors"
        >
          <span>
            <span className="block font-semibold">You&apos;re on {awayTrip.name}! ✈️</span>
            <span className="text-muted text-sm">Open trip mode to log spending and see what&apos;s left today.</span>
          </span>
          <ArrowRight className="text-accent size-5 shrink-0" aria-hidden />
        </Link>
      ) : null}

      {reminders.length ? (
        <Card className="border-warn/40 animate-fade-up mb-6">
          <CardTitle
            action={
              <Link href="/recurring" className="text-accent text-sm font-medium hover:underline">
                Bills &amp; subs →
              </Link>
            }
          >
            <span className="flex items-center gap-2">
              <BellRing className="text-warn size-4" aria-hidden /> Coming up
            </span>
          </CardTitle>
          <ul className="stagger-rows grid gap-2">
            {reminders.map(({ item, date, inDays }) => (
              <li key={item.id + date} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{item.name}</span>
                  <span className={cn("text-xs", inDays < 0 ? "text-danger" : inDays === 0 ? "text-warn" : "text-muted")}>
                    {inDays < 0 ? `Overdue since ${formatDate(date, prefs.locale)}` : inDays === 0 ? "Due today" : inDays === 1 ? "Due tomorrow" : `Due in ${inDays} days`}
                    {item.auto_pay ? " · auto-pay" : ""}
                  </span>
                </span>
                <span className="tabular font-medium">{fmt(Number(item.amount_cents))}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {payday.amount > 0 ? (
        <Link href="/payday" className="group mb-6 block">
          <Card className="group-hover:border-accent/50 transition-colors">
            <CardTitle action={<ArrowRight className="text-muted group-hover:text-accent size-4 transition-colors" aria-hidden />}>
              {payday.latestIsCurrent ? "This pay" : "Next pay"}: {fmt(payday.amount)}
            </CardTitle>
            <div className="bg-surface-2 flex h-3 overflow-hidden rounded-full">
              {[...payday.plan.lines.reduce((m, l) => m.set(l.kind, (m.get(l.kind) ?? 0) + l.amount), new Map<string, number>()).entries()].map(([kind, amount], i) => (
                <div
                  key={kind}
                  className="animate-grow-x h-full"
                  style={{
                    width: `${(amount / Math.max(payday.amount, payday.plan.committed)) * 100}%`,
                    background: KIND_STYLE[kind as keyof typeof KIND_STYLE].color,
                    animationDelay: `${i * 80}ms`,
                  }}
                />
              ))}
              {payday.plan.left > 0 ? <div className="bg-accent animate-grow-x h-full" style={{ width: `${(payday.plan.left / payday.amount) * 100}%` }} /> : null}
            </div>
            <p className="mt-3 text-sm">
              {payday.plan.short ? (
                <span className="text-warn">Bills and savings are {fmt(payday.plan.short)} more than this pay. See the plan.</span>
              ) : (
                <>
                  {fmt(payday.plan.bills)} for bills, {fmt(payday.plan.committed - payday.plan.bills)} to savings, and{" "}
                  <span className="text-accent font-semibold">{fmt(payday.plan.left)} to spend</span> <span className="text-muted">(about {fmt(payday.plan.perDay)} a day)</span>
                </>
              )}
            </p>
          </Card>
        </Link>
      ) : null}

      {logsPays ? <LogPayCard pays={pays} accounts={accounts} prefs={prefs} /> : null}

      <div className="stagger grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardTitle>Last 6 months</CardTitle>
          <CashflowChart data={chart} prefs={prefs} />
        </Card>

        <Card>
          <CardTitle action={<span className="text-muted text-xs">{fmt(dueSoonTotal)}</span>}>Due in 30 days</CardTitle>
          {upcoming.length === 0 ? (
            <Empty>Nothing due.</Empty>
          ) : (
            <ul className="grid gap-2">
              {upcoming.slice(0, 8).map(({ r, date }) => {
                const d = diffDays(date, prefs.today)
                return (
                  <li key={r.id + date} className="flex justify-between gap-3 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.name}</span>
                      <span className={cn("text-xs", d < 0 ? "text-danger" : d <= 3 ? "text-warn" : "text-muted")}>
                        {d < 0
                          ? `${-d}d overdue`
                          : d === 0
                            ? "Today"
                            : formatDate(date, prefs.locale, {
                                weekday: "short",
                                day: "numeric",
                                month: "short",
                              })}
                      </span>
                    </span>
                    <span className="tabular">{fmt(r.amount_cents)}</span>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="border-border text-muted mt-4 border-t pt-3 text-xs">
            Bills & subscriptions average {fmt(committed)}/month.{" "}
            <Link href="/recurring" className="underline">
              Manage
            </Link>
          </p>
        </Card>

        <Card>
          <CardTitle>Spending by category</CardTitle>
          {donut.length === 0 ? (
            <Empty>No spending this month yet.</Empty>
          ) : (
            <>
              <CategoryDonut data={donut} prefs={prefs} />
              <ul className="mt-3 grid gap-1.5 text-sm">
                {donut.slice(0, 6).map((d) => (
                  <li key={d.name} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 truncate">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: d.color }} aria-hidden />
                      {d.name}
                    </span>
                    <span className="tabular">{fmt(d.value)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        <Card>
          <CardTitle
            action={
              <Link href="/budgets" className="text-muted text-xs hover:underline">
                All
              </Link>
            }
          >
            Budgets
          </CardTitle>
          {budgets.length === 0 ? (
            <Empty>No budgets set.</Empty>
          ) : (
            <ul className="grid gap-3">
              {budgets.slice(0, 6).map((b) => {
                const cat = catById.get(b.category_id)
                const spent = spend.get(b.category_id) ?? 0
                const pct = (spent / Number(b.monthly_limit_cents)) * 100
                return (
                  <li key={b.id} className="text-sm">
                    <div className="mb-1 flex justify-between">
                      <span>{cat?.name}</span>
                      <span className={cn("tabular text-xs", pct > 100 ? "text-danger" : "text-muted")}>
                        {fmt(spent)} / {fmt(b.monthly_limit_cents)}
                      </span>
                    </div>
                    <Progress value={pct} color={cat?.color} danger={pct > 100} />
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle
            action={
              <Link href="/savings" className="text-muted text-xs hover:underline">
                All
              </Link>
            }
          >
            Savings goals
          </CardTitle>
          {goals.filter((g) => !g.archived).length === 0 ? (
            <Empty>No goals yet.</Empty>
          ) : (
            <ul className="grid gap-3">
              {goals
                .filter((g) => !g.archived)
                .slice(0, 5)
                .map((g) => (
                  <li key={g.id} className="text-sm">
                    <div className="mb-1 flex justify-between">
                      <span>{g.name}</span>
                      <span className="text-muted tabular text-xs">
                        {fmt(g.saved_cents)} / {fmt(g.target_cents)}
                      </span>
                    </div>
                    <Progress value={(g.saved_cents / Number(g.target_cents)) * 100} color={g.color} />
                  </li>
                ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}

function Stat({ label, cents, prefs, sub, tone }: { label: string; cents: number; prefs: MoneyPrefs; sub?: string; tone?: "ok" | "danger" }) {
  return (
    <Card className="p-4">
      <p className="text-muted text-xs font-medium uppercase">{label}</p>
      <p className={cn("tabular mt-1 text-2xl font-semibold", tone === "ok" && "text-ok", tone === "danger" && "text-danger")}>
        <AnimatedMoney cents={cents} prefs={prefs} />
      </p>
      {sub ? <p className="text-muted mt-0.5 text-xs">{sub}</p> : null}
    </Card>
  )
}
