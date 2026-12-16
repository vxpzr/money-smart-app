import { addMonths, formatDate, type ISODate } from "@/lib/dates"
import { isLoanType, payoff, suggestedExtra } from "@/lib/debt"
import { formatMoney, type MoneyPrefs } from "@/lib/money"
import type { AccountBalance } from "@/lib/types"

export const isLoan = (a: Pick<AccountBalance, "type">) => isLoanType(a.type)

function plan(a: AccountBalance) {
  const owed = Math.max(0, -Number(a.balance_cents))
  const rate = a.interest_rate == null ? null : Number(a.interest_rate)
  const min = a.min_repayment_cents == null ? null : Number(a.min_repayment_cents)
  return { owed, rate, min }
}

/** One line for the collapsed account row, e.g. "20.99% · $150/mo · gone Mar 2029". */
export function loanSummary(a: AccountBalance, prefs: MoneyPrefs, today: ISODate) {
  const { owed, rate, min } = plan(a)
  if (owed === 0) return "Paid off"
  if (rate == null && min == null) return "Add interest and repayments"
  const bits = [rate != null ? `${rate}%` : null, min ? `${formatMoney(min, prefs)}/mo` : null]
  if (min) {
    const p = payoff(owed, rate ?? 0, min)
    bits.push(p.months == null ? "never paid off at this rate" : `gone ${formatDate(addMonths(today, p.months), prefs.locale, { month: "short", year: "numeric" })}`)
  }
  return bits.filter(Boolean).join(" · ")
}

/** Payoff projection shown inside the account editor. */
export function LoanProjection({ account, prefs, today }: { account: AccountBalance; prefs: MoneyPrefs; today: ISODate }) {
  const { owed, rate, min } = plan(account)
  const $ = (c: number) => formatMoney(c, prefs)
  const when = (months: number) => formatDate(addMonths(today, months), prefs.locale, { month: "long", year: "numeric" })
  if (owed === 0) return null
  if (!min) return <p className="text-muted mt-4 text-sm">Add the interest rate and your monthly repayment below to see when it&apos;ll be paid off and what it costs you.</p>

  const p = payoff(owed, rate ?? 0, min)
  if (p.months == null)
    return (
      <div className="bg-danger/10 text-danger mt-4 rounded-xl p-3 text-sm">
        <p className="font-medium">This repayment never clears it.</p>
        <p className="mt-1">
          Interest adds about {$(p.firstInterest)} a month, so {$(min)} barely touches the {$(owed)} owing. Paying at least {$(p.firstInterest + suggestedExtra(min))} a month would
          start bringing it down.
        </p>
      </div>
    )

  const extra = suggestedExtra(min)
  const faster = payoff(owed, rate ?? 0, min + extra)
  const saved = p.interest - faster.interest
  return (
    <ul className="mt-4 grid gap-2 text-sm">
      <li className="bg-surface-2 rounded-xl p-3">
        <p className="text-muted text-xs">At {$(min)} a month</p>
        <p>
          Paid off by <strong>{when(p.months)}</strong> ({p.months} {p.months === 1 ? "month" : "months"})
          {p.interest > 0 ? (
            <>
              , costing <strong className="text-warn">{$(p.interest)}</strong> in interest
            </>
          ) : (
            ", no interest"
          )}
          .
        </p>
      </li>
      {faster.months != null && faster.months < p.months ? (
        <li className="bg-accent/10 rounded-xl p-3">
          <p className="text-muted text-xs">Add {$(extra)} a month</p>
          <p>
            Done by <strong>{when(faster.months)}</strong>, {p.months - faster.months} {p.months - faster.months === 1 ? "month" : "months"} sooner
            {saved > 0 ? (
              <>
                {" "}
                and <strong className="text-ok">{$(saved)}</strong> less interest
              </>
            ) : null}
            .
          </p>
        </li>
      ) : null}
    </ul>
  )
}
