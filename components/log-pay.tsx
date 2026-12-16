import { PresenceItem, PresenceList } from "@/components/presence-list"
import { HandCoins } from "lucide-react"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { DatePicker } from "@/components/date-picker"
import { AccountOptions } from "@/components/forms"
import { AnimatedMoney } from "@/components/motion"
import { Card, CardTitle, Field, Input, Select } from "@/components/ui"
import { logPay } from "@/lib/actions/transactions"
import { formatDate } from "@/lib/dates"
import { formatMoney, type MoneyPrefs } from "@/lib/money"
import { payStats, type Pay } from "@/lib/pay"
import type { AccountBalance } from "@/lib/types"

/** For pay that changes every time: log each pay as it lands and see your real average. */
export function LogPayCard({ pays, accounts, prefs }: { pays: Pay[]; accounts: AccountBalance[]; prefs: MoneyPrefs & { today: string } }) {
  const stats = payStats(pays)
  const fmt = (c: number) => formatMoney(c, prefs)
  const payInto = accounts.filter((a) => ["everyday", "savings", "cash"].includes(a.type))
  const freq = { weekly: "Paid weekly", fortnightly: "Paid fortnightly", monthly: "Paid monthly", irregular: "Paid irregularly" }
  const insights = [
    stats.frequency ? freq[stats.frequency] : null,
    stats.count >= 2 ? `usually ~${fmt(stats.typicalPay)} a pay` : null,
    stats.trend != null && Math.abs(stats.trend) >= 0.05 ? `trending ${stats.trend > 0 ? "up" : "down"} ${Math.round(Math.abs(stats.trend) * 100)}%` : null,
    stats.oneOffs ? `${stats.oneOffs} one-off${stats.oneOffs === 1 ? "" : "s"} left out` : null,
    stats.count >= 3 ? `${stats.confidence} confidence` : null,
  ].filter(Boolean)
  const defaultAccount = payInto.find((a) => a.type === "everyday")?.id ?? payInto[0]?.id ?? ""

  return (
    <Card className="mb-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <CardTitle>
            <span className="flex items-center gap-2">
              <HandCoins className="text-accent size-4" aria-hidden /> Log a pay
            </span>
          </CardTitle>
          <p className="text-muted -mt-2 text-sm">Got paid? Pop it in and we&apos;ll work out what you really earn.</p>
        </div>
        {stats.count ? (
          <div className="flex gap-6 text-right">
            <div>
              <p className="text-muted text-xs">Plan on / month</p>
              <p className="text-lg font-semibold">
                {stats.planOnMonthly != null ? (
                  <AnimatedMoney cents={stats.planOnMonthly} prefs={prefs} />
                ) : (
                  <span className="text-muted text-sm font-normal">Log {stats.needed} more</span>
                )}
              </p>
            </div>
            <div>
              <p className="text-muted text-xs">Usually / month</p>
              <p className="text-ok text-lg font-semibold">
                {stats.typicalMonthly != null ? <AnimatedMoney cents={stats.typicalMonthly} prefs={prefs} /> : <span className="text-muted text-sm font-normal">—</span>}
              </p>
            </div>
          </div>
        ) : null}
      </div>

      <ActionForm action={logPay} className="mt-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1.2fr_auto]">
        <Field label="Amount (after tax)">
          <Input name="amount" inputMode="decimal" placeholder="0.00" required />
        </Field>
        <Field label="Paid on">
          <DatePicker name="occurred_on" required defaultValue={prefs.today} max={prefs.today} />
        </Field>
        <Field label="Into">
          <Select name="account_id" defaultValue={defaultAccount}>
            <AccountOptions accounts={payInto} />
          </Select>
        </Field>
        <Field label="From (optional)">
          <Input name="payee" maxLength={200} placeholder="e.g. employer" />
        </Field>
        <SubmitButton>Log pay</SubmitButton>
      </ActionForm>
      <p className="text-muted mt-2 text-xs">
        Adding older pays is fine: they count towards your history and pay estimate, but not your account balance, since that already includes them.
      </p>

      {stats.count ? (
        <div className="border-border mt-5 border-t pt-4">
          {insights.length ? <p className="text-muted mb-3 text-xs">{insights.join(" · ")}</p> : null}
          <div className="text-muted mb-2 flex justify-between text-xs">
            <span>Recent pays</span>
            {stats.count > 1 ? (
              <span>
                Range {fmt(stats.lowest)} – {fmt(stats.highest)}
              </span>
            ) : null}
          </div>
          <PresenceList as="ul" className="grid gap-1.5">
            {pays.slice(0, 5).map((p) => (
              <PresenceItem as="li" key={p.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-muted tabular w-24 shrink-0">{formatDate(p.occurred_on, prefs.locale)}</span>
                <span className="flex-1 truncate">{p.payee || "Pay"}</span>
                <span className="tabular text-ok font-medium">{fmt(p.amount_cents)}</span>
              </PresenceItem>
            ))}
          </PresenceList>
          {stats.typicalMonthly == null ? (
            <p className="text-muted mt-3 text-xs">After {stats.needed + stats.count} pays we&apos;ll work out what you earn a month.</p>
          ) : (
            <p className="text-muted mt-3 text-xs">
              &ldquo;Plan on&rdquo; is a cautious figure about 3 in 4 of your pays beat, so it&apos;s the safe one to budget with. Newer pays count more, and one-offs like bonuses
              are left out.
            </p>
          )}
        </div>
      ) : null}
    </Card>
  )
}
