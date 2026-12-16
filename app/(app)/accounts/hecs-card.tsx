import { GraduationCap } from "lucide-react"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { Collapsible } from "@/components/collapsible"
import { Card, Field, Input } from "@/components/ui"
import { saveHecs } from "@/lib/actions/accounts"
import { formatDate } from "@/lib/dates"
import { centsToInput, formatMoney, type MoneyPrefs } from "@/lib/money"
import { HECS, projectHecs } from "@/lib/tax"
import type { AccountBalance } from "@/lib/types"
import { cn } from "@/lib/utils"

const DEFAULT_INDEXATION = 3

/** What a HECS/HELP debt will do: indexation, compulsory repayments, when it's gone. */
export function HecsCard({
  account,
  income,
  prefs,
  today,
}: {
  account: AccountBalance
  income: { gross: number; source: "settings" | "pays" } | null
  prefs: MoneyPrefs & { locale: string }
  today: string
}) {
  const owed = Math.max(0, -Number(account.balance_cents)) / 100
  const indexation = (account.interest_rate ?? DEFAULT_INDEXATION) / 100
  const extraMonthly = (account.min_repayment_cents ?? 0) / 100
  const p = projectHecs({ balance: owed, indexation, income: income?.gross ?? 0, extraPerYear: extraMonthly * 12, today })
  const $ = (dollars: number) => formatMoney(Math.round(dollars * 100), prefs)
  const max = Math.max(owed, ...p.timeline.slice(0, 20).map((t) => t.balance), 1)
  const bars = [{ year: "Now", balance: owed }, ...p.timeline.slice(0, 15)]

  return (
    <Card className="border-accent/30">
      <Collapsible
        trigger={
          <span className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="text-muted flex items-center gap-2 text-xs font-medium tracking-wide uppercase">
                <GraduationCap className="size-4" aria-hidden />
                {/^(hecs|help)\b/i.test(account.name.trim()) ? "HECS / HELP" : `${account.name}: HECS / HELP`}
              </span>
              <span className="tabular mt-1 block text-3xl font-semibold">{$(owed)}</span>
              <span className="text-muted block text-sm">
                {p.belowThreshold ? "$0 repayments this year" : `About ${$(p.compulsoryThisYear)} repaid this year`} · +{$(p.nextIndexAmount)} on{" "}
                {formatDate(p.nextIndexDate, prefs.locale, { day: "numeric", month: "short" })}
              </span>
            </span>
          </span>
        }
      >
        <p className="text-muted mt-4 text-sm">No interest, but it grows with indexation every 1 June.</p>

        <ul className="mt-4 grid gap-2 text-sm">
          <li className="bg-surface-2 rounded-xl px-3 py-2.5">
            <span className="text-muted block text-xs">Next indexation</span>
            {formatDate(p.nextIndexDate, prefs.locale, { day: "numeric", month: "short", year: "numeric" })}: about{" "}
            <span className="text-warn font-medium">+{$(p.nextIndexAmount)}</span> ({(indexation * 100).toFixed(1)}%)
          </li>
          <li className="bg-surface-2 rounded-xl px-3 py-2.5">
            <span className="text-muted block text-xs">Compulsory repayment this financial year</span>
            {income ? (
              p.belowThreshold ? (
                <>
                  <span className="font-medium">$0</span>. Your income ({income.source === "pays" ? "about " : ""}
                  {$(income.gross)} a year) is under the {$(HECS.threshold)} threshold, so nothing comes out of your tax.
                </>
              ) : (
                <>
                  About <span className="font-medium">{$(p.compulsoryThisYear)}</span>, taken through your tax on {income.source === "pays" ? "about " : ""}
                  {$(income.gross)} a year.
                </>
              )
            ) : (
              "Add your income in Settings (or log a few pays) to estimate it."
            )}
          </li>
          <li className={cn("rounded-xl px-3 py-2.5", p.paidOff ? "bg-ok/10" : "bg-warn/10")}>
            <span className="text-muted block text-xs">At this rate</span>
            {p.paidOff ? (
              <>
                Paid off around <span className="font-medium">{p.paidOffYear}</span> ({p.years} year{p.years === 1 ? "" : "s"}), with about {$(p.totalIndexation)} of indexation
                added along the way.
              </>
            ) : (
              <>It keeps growing for now. Repayments only start once your income passes {$(HECS.threshold)}.</>
            )}
          </li>
        </ul>

        {owed > 0 ? (
          <div className="mt-4" aria-hidden>
            <div className="flex h-20 items-end gap-1">
              {bars.map((b, i) => (
                <div
                  key={b.year}
                  title={`${b.year}: ${$(b.balance)}`}
                  className={cn("animate-grow-y flex-1 origin-bottom rounded-t", i === 0 ? "bg-accent" : "bg-accent/35")}
                  style={{ height: `${Math.max(2, (b.balance / max) * 100)}%`, animationDelay: `${i * 30}ms` }}
                />
              ))}
            </div>
            <div className="text-muted mt-1 flex justify-between text-[11px]">
              <span>Now</span>
              <span>{bars.at(-1)?.year}</span>
            </div>
          </div>
        ) : null}

        <p className="text-muted mt-4 text-xs">
          Tip: extra payments made before 1 June skip that year&apos;s indexation. Estimates use this year&apos;s ATO thresholds, so check the ATO for exact figures.
        </p>

        <ActionForm action={saveHecs} resetOnSuccess={false} className="border-border mt-4 grid grid-cols-2 items-end gap-3 border-t pt-4">
          <input type="hidden" name="id" value={account.id} />
          <Field label="Indexation %" hint="Last year's rate is a good guess">
            <Input name="indexation" inputMode="decimal" defaultValue={account.interest_rate ?? DEFAULT_INDEXATION} />
          </Field>
          <Field label="Extra per month" hint="Voluntary, optional">
            <Input name="extra" inputMode="decimal" placeholder="0" defaultValue={account.min_repayment_cents ? centsToInput(account.min_repayment_cents, prefs.currency) : ""} />
          </Field>
          <SubmitButton size="sm" variant="secondary" className="col-span-2 justify-self-start">
            Update
          </SubmitButton>
        </ActionForm>
      </Collapsible>
    </Card>
  )
}
