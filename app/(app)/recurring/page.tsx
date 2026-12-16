import { PresenceItem, PresenceList } from "@/components/presence-list"
import { CalendarPlus, ExternalLink, Pencil, SkipForward, Trash2 } from "lucide-react"
import { DatePicker } from "@/components/date-picker"
import type { Metadata } from "next"
import Link from "next/link"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { AccountOptions, RowAction } from "@/components/forms"
import { AnimatedMoney } from "@/components/motion"
import { NotPaidButton } from "@/components/not-paid"
import { RecurringForm } from "@/components/recurring-form"
import { Badge, buttonVariants, Card, CardTitle, Disclosure, Empty, Input, PageHeader, Progress, Select } from "@/components/ui"
import { deleteRecurring, markRecurringPaid, skipRecurring } from "@/lib/actions/recurring"
import { getAccounts, getAutoPayments, getCategories, getPrefs, getRecurring } from "@/lib/data"
import { addDays, diffDays, formatDate } from "@/lib/dates"
import { centsToInput, formatMoney, type MoneyPrefs } from "@/lib/money"
import { FREQUENCY_LABELS, monthlyEquivalent, occurrencesBetween, sinkingFund, yearlyEquivalent } from "@/lib/recurrence"
import type { RecurringItem } from "@/lib/types"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Bills & subscriptions" }

export default async function RecurringPage({ searchParams }: PageProps<"/recurring">) {
  const { edit } = await searchParams
  const prefs = await getPrefs()
  const [items, accounts, categories, autoPayments] = await Promise.all([getRecurring(), getAccounts(), getCategories(), getAutoPayments(addDays(prefs.today, -45))])
  const editing = typeof edit === "string" ? items.find((i) => i.id === edit) : undefined

  const active = items.filter((i) => i.active)
  const outgoing = active.filter((i) => i.kind !== "income")
  const subs = outgoing.filter((i) => i.kind === "subscription")
  const bills = outgoing.filter((i) => i.kind === "bill")
  const monthlyOf = (list: RecurringItem[]) => list.reduce((s, i) => s + monthlyEquivalent(i.amount_cents, i), 0)
  const sinking = outgoing.filter((i) => i.sinking_fund)

  const horizon = addDays(prefs.today, 60)
  const upcoming = outgoing
    .flatMap((i) => occurrencesBetween(i.next_due, i, addDays(prefs.today, -60), horizon).map((d) => ({ item: i, date: d })))
    .filter(({ item, date }) => date === item.next_due || diffDays(date, prefs.today) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 25)

  const fmt = (c: number) => formatMoney(c, prefs)

  return (
    <>
      <PageHeader
        title="Bills & subscriptions"
        description="Everything that comes around again — weekly to yearly."
        action={
          <a
            href="/api/calendar"
            download
            className={buttonVariants({ variant: "secondary" })}
            title="Download once and open it on your phone: each bill repeats with an alert before it's due"
          >
            <CalendarPlus className="size-4" aria-hidden /> Add to my calendar
          </a>
        }
      />

      <div className="stagger mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Subscriptions / month"
          cents={monthlyOf(subs)}
          prefs={prefs}
          sub={`${subs.length} active · ${fmt(subs.reduce((s, i) => s + yearlyEquivalent(i.amount_cents, i), 0))}/yr`}
        />
        <Stat
          label="Bills / month (avg)"
          cents={monthlyOf(bills)}
          prefs={prefs}
          sub={`${bills.length} active · ${fmt(bills.reduce((s, i) => s + yearlyEquivalent(i.amount_cents, i), 0))}/yr`}
        />
        <Stat
          label="Total committed / month"
          cents={monthlyOf(outgoing)}
          prefs={prefs}
          sub={`${fmt(outgoing.reduce((s, i) => s + yearlyEquivalent(i.amount_cents, i), 0))} a year`}
        />
        <Stat label="Set aside / month" cents={monthlyOf(sinking)} prefs={prefs} sub={`for ${sinking.length} sinking fund${sinking.length === 1 ? "" : "s"}`} />
      </div>

      {editing ? (
        <Card className="mb-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Edit {editing.name}</h2>
            <Link href="/recurring" className="text-muted text-sm hover:underline">
              Cancel
            </Link>
          </div>
          <RecurringForm accounts={accounts} categories={categories} today={prefs.today} currency={prefs.currency} item={editing} />
        </Card>
      ) : (
        <div className="mb-6">
          <Disclosure summary="Add a subscription or bill">
            <RecurringForm accounts={accounts} categories={categories} today={prefs.today} currency={prefs.currency} />
          </Disclosure>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardTitle>Next 60 days</CardTitle>
          {upcoming.length === 0 ? (
            <Empty>Nothing due.</Empty>
          ) : (
            <ul className="stagger-rows grid gap-2">
              {upcoming.map(({ item, date }) => {
                const days = diffDays(date, prefs.today)
                return (
                  <li key={item.id + date} className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{item.name}</div>
                      <div className={cn("text-xs", days < 0 ? "text-danger" : days <= 7 ? "text-warn" : "text-muted")}>
                        {formatDate(date, prefs.locale, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}{" "}
                        · {days < 0 ? `${-days}d overdue` : days === 0 ? "today" : `in ${days}d`}
                      </div>
                    </div>
                    <span className="tabular font-medium">{fmt(item.amount_cents)}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <div className="stagger relative grid content-start gap-3 lg:col-span-3">
          {items.length === 0 ? <Empty>Add Netflix, phone, car rego, insurance… anything that repeats.</Empty> : null}
          <PresenceList as="fragment">
            {items.map((i) => {
              const days = diffDays(i.next_due, prefs.today)
              const fund = i.sinking_fund && i.kind !== "income" ? sinkingFund(i.amount_cents, i.next_due, i, prefs.today) : null
              const autoPaid = autoPayments.filter((t) => t.recurring_item_id === i.id).slice(0, 3)
              // A failed auto payment puts the bill back to due, before where auto-pay restarts.
              const failed = i.active && i.auto_pay && i.auto_pay_from != null && i.next_due < i.auto_pay_from
              const showMarkPaid = i.active && (!i.auto_pay || failed || days < 0)
              return (
                <PresenceItem as="div" key={i.id}>
                  <Card className={cn("p-4", !i.active && "opacity-60")}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">{i.name}</h3>
                          <Badge>{i.kind === "subscription" ? "Subscription" : i.kind === "bill" ? "Bill" : "Income"}</Badge>
                          {!i.active ? <Badge>Cancelled</Badge> : null}
                          {i.active && i.auto_pay ? <Badge className="bg-accent/15 text-accent">Auto-pay</Badge> : null}
                          {i.url ? (
                            <a href={i.url} target="_blank" rel="noopener noreferrer" className="text-muted hover:text-fg" aria-label={`Open ${i.name} website`}>
                              <ExternalLink className="size-3.5" />
                            </a>
                          ) : null}
                        </div>
                        <p className="text-muted mt-1 text-sm">
                          {fmt(i.amount_cents)}
                          {i.typical_cents ? ` (usually ~${fmt(i.typical_cents)})` : ""} ·{" "}
                          {i.frequency === "custom" ? `Every ${i.interval_months} months` : FREQUENCY_LABELS[i.frequency]}
                          {i.frequency !== "monthly" ? ` · ≈ ${fmt(monthlyEquivalent(i.amount_cents, i))}/mo` : ""}
                        </p>
                        {i.active ? (
                          <p className={cn("text-sm", days < 0 ? "text-danger" : days <= 7 ? "text-warn" : "text-muted")}>
                            Due {formatDate(i.next_due, prefs.locale)} {days < 0 ? `(${-days} days overdue)` : days === 0 ? "(today)" : `(in ${days} days)`}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex gap-1">
                        <Link
                          href={`/recurring?edit=${i.id}`}
                          className={buttonVariants({
                            variant: "ghost",
                            size: "icon",
                          })}
                          aria-label="Edit"
                        >
                          <Pencil aria-hidden />
                        </Link>
                        {i.active ? (
                          <RowAction action={skipRecurring} id={i.id} label="Skip to next due date" confirm="Move to the next due date without logging a payment?">
                            <SkipForward aria-hidden />
                          </RowAction>
                        ) : null}
                        <RowAction action={deleteRecurring} id={i.id} label="Delete" confirm={`Delete ${i.name}? Past payments stay in your transactions.`}>
                          <Trash2 aria-hidden />
                        </RowAction>
                      </div>
                    </div>

                    {fund ? (
                      <div className="bg-surface-2 mt-3 grid gap-1.5 rounded-xl p-3 text-xs">
                        <div className="flex justify-between">
                          <span>Sinking fund: put aside {fmt(fund.monthly)}/month</span>
                          <span className="text-muted">
                            should have {fmt(fund.shouldHave)} of {fmt(i.amount_cents)}
                          </span>
                        </div>
                        <Progress value={(fund.shouldHave / i.amount_cents) * 100} />
                      </div>
                    ) : null}

                    {failed ? (
                      <p className="bg-danger/10 text-danger mt-3 rounded-lg px-3 py-2 text-xs">
                        The last payment failed. Once it goes through, mark it paid below and auto-pay carries on from the next one.
                      </p>
                    ) : null}

                    {autoPaid.length ? (
                      <PresenceList as="ul" className="border-border mt-3 grid gap-1 border-t pt-3">
                        {autoPaid.map((t) => (
                          <PresenceItem as="li" key={t.id} className="flex items-center justify-between gap-2 text-sm">
                            <span className="text-muted">
                              Auto-{i.kind === "income" ? "received" : "paid"} {formatDate(t.occurred_on, prefs.locale)} ·{" "}
                              <span className="text-fg tabular">{fmt(Math.abs(t.amount_cents))}</span>
                            </span>
                            <NotPaidButton txId={t.id} name={i.name} amount={fmt(Math.abs(t.amount_cents))} />
                          </PresenceItem>
                        ))}
                      </PresenceList>
                    ) : null}

                    {showMarkPaid && accounts.length ? (
                      <ActionForm action={markRecurringPaid} resetOnSuccess={false} className="border-border mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
                        <input type="hidden" name="id" value={i.id} />
                        <Input
                          name="amount"
                          inputMode="decimal"
                          defaultValue={centsToInput(i.amount_cents, prefs.currency)}
                          className="h-8 w-28"
                          aria-label="Amount paid"
                          required
                        />
                        <DatePicker name="paid_on" defaultValue={prefs.today} className="h-8 w-40" aria-label="Date paid" required />
                        <Select name="account_id" defaultValue={i.account_id ?? accounts[0]?.id} className="h-8 w-40" aria-label="Account" required>
                          <AccountOptions accounts={accounts} />
                        </Select>
                        <SubmitButton size="sm" variant="secondary">
                          {i.kind === "income" ? "Mark received" : "Mark paid"}
                        </SubmitButton>
                      </ActionForm>
                    ) : null}
                  </Card>
                </PresenceItem>
              )
            })}
          </PresenceList>
        </div>
      </div>
    </>
  )
}

function Stat({ label, cents, prefs, sub }: { label: string; cents: number; prefs: MoneyPrefs; sub: string }) {
  return (
    <Card className="p-4">
      <p className="text-muted text-xs font-medium uppercase">{label}</p>
      <p className="mt-1 text-2xl font-semibold">
        <AnimatedMoney cents={cents} prefs={prefs} />
      </p>
      <p className="text-muted mt-0.5 text-xs">{sub}</p>
    </Card>
  )
}
