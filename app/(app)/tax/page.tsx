import { CheckCircle2, Download, FileText, GraduationCap, Receipt } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Card, CardTitle, PageHeader, buttonVariants } from "@/components/ui"
import { getAccounts, getCategories, getPays, getPrefs, getProfile, getTransactionsSince } from "@/lib/data"
import { addMonths, formatDate } from "@/lib/dates"
import { incomeEstimate } from "@/lib/income"
import { formatMoney } from "@/lib/money"
import { financialYear, hecsRepayment, incomeTax, marginalRate, TAX_TAGS, WFH_RATE } from "@/lib/tax"
import { cn } from "@/lib/utils"
import { WfhCalculator } from "./wfh"

export const metadata: Metadata = { title: "Tax time" }

export default async function TaxPage({ searchParams }: PageProps<"/tax">) {
  const prefs = await getPrefs()
  const current = financialYear(prefs.today)
  const years = [0, 1, 2].map((n) => financialYear(addMonths(current.start, -12 * n)))
  const wanted = (await searchParams).fy
  const fy = years.find((y) => y.label === wanted) ?? current
  const isCurrent = fy.label === current.label

  const [txs, categories, profile, accounts, pays] = await Promise.all([
    getTransactionsSince(fy.start),
    getCategories(),
    getProfile(),
    getAccounts(),
    getPays(addMonths(prefs.today, -12)),
  ])
  const inYear = txs.filter((t) => t.occurred_on <= fy.end)
  const incomeIds = new Set(categories.filter((c) => c.kind === "income").map((c) => c.id))
  const received = inYear.filter((t) => t.amount_cents > 0 && t.category_id && incomeIds.has(t.category_id)).reduce((s, t) => s + t.amount_cents, 0)
  const deductions = inYear.filter((t) => t.tax_tag && t.amount_cents < 0)
  const deductionTotal = deductions.reduce((s, t) => s - t.amount_cents, 0)
  const byTag = TAX_TAGS.map((t) => ({ ...t, items: deductions.filter((d) => d.tax_tag === t.value) })).filter((t) => t.items.length)

  const hasHecs = accounts.some((a) => a.type === "hecs" && Number(a.balance_cents) < 0)
  const est = incomeEstimate({ annualIncomeCents: profile.annual_income_cents ? Number(profile.annual_income_cents) : null, pays, hasHecs })
  const gross = est?.gross ?? 0
  const taxable = Math.max(0, gross - deductionTotal / 100)
  const taxBefore = incomeTax(gross)
  const taxAfter = incomeTax(taxable)
  const marginal = marginalRate(gross)
  const $ = (dollars: number) => formatMoney(Math.round(dollars * 100), prefs)
  const fmt = (c: number) => formatMoney(c, prefs)

  const lodgeBy = `${Number(fy.end.slice(0, 4))}-10-31`
  const checklist = [
    { done: deductions.length > 0, text: "Tag work expenses and donations as you go (edit a transaction → Tax deductible?)" },
    { done: false, text: "Keep receipts for everything you claim. A photo in a folder is fine." },
    { done: false, text: `Your income statement in myGov is usually "tax ready" by late July.` },
    { done: false, text: `Lodge by ${formatDate(lodgeBy, prefs.locale, { day: "numeric", month: "long", year: "numeric" })}, or later if you use a registered tax agent.` },
  ]

  return (
    <>
      <PageHeader
        title="Tax time"
        description={`Financial year ${fy.label} (${formatDate(fy.start, prefs.locale, { day: "numeric", month: "short", year: "numeric" })} – ${formatDate(fy.end, prefs.locale, { day: "numeric", month: "short", year: "numeric" })})`}
        action={
          <div className="bg-surface-2 flex gap-1 rounded-xl p-1 text-sm">
            {years.map((y) => (
              <Link
                key={y.label}
                href={y.label === current.label ? "/tax" : `/tax?fy=${y.label}`}
                className={cn(
                  "rounded-lg px-3 py-1.5 font-medium transition-colors",
                  y.label === fy.label ? "bg-surface border-border border shadow-sm" : "text-muted hover:text-fg",
                )}
              >
                {y.label}
              </Link>
            ))}
          </div>
        }
      />

      <div className="stagger mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Take-home received" value={fmt(received)} sub={isCurrent ? "So far this year" : "That year"} />
        <Stat label="Deductions tagged" value={fmt(deductionTotal)} sub={`${deductions.length} transaction${deductions.length === 1 ? "" : "s"}`} />
        <Stat
          label="Deductions could save"
          value={$(Math.max(0, taxBefore - taxAfter))}
          sub={gross ? `At about ${Math.round(marginal * 100)}c in the dollar` : "Add your income in Settings"}
          accent
        />
        <Stat
          label={isCurrent ? "Estimated tax for the year" : "Estimated tax"}
          value={gross ? $(taxAfter) : "—"}
          sub={gross ? `On ${est?.source === "settings" ? "" : "about "}${$(gross)} before tax` : "Needs your income"}
        />
      </div>

      <div className="stagger grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardTitle
            action={
              deductions.length ? (
                <a href={`/api/tax?fy=${fy.label}`} download className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  <Download className="size-4" aria-hidden /> CSV for your tax agent
                </a>
              ) : null
            }
          >
            Deductions
          </CardTitle>
          {byTag.length ? (
            <div className="grid gap-5">
              {byTag.map((t) => {
                const total = t.items.reduce((s, d) => s - d.amount_cents, 0)
                return (
                  <section key={t.value}>
                    <div className="mb-2 flex items-baseline justify-between gap-3">
                      <h3 className="text-sm font-semibold">{t.label}</h3>
                      <span className="tabular text-sm font-medium">{fmt(total)}</span>
                    </div>
                    <ul className="border-border grid gap-1 border-l pl-3">
                      {t.items.map((d) => (
                        <li key={d.id} className="text-muted flex justify-between gap-3 text-sm">
                          <span className="truncate">
                            {formatDate(d.occurred_on, prefs.locale)} · {d.payee || d.note || "No description"}
                          </span>
                          <span className="tabular">{fmt(-d.amount_cents)}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>
          ) : (
            <div className="text-muted grid justify-items-center gap-2 py-6 text-center text-sm">
              <Receipt className="size-8 opacity-50" aria-hidden />
              <p>Nothing tagged for {fy.label} yet.</p>
              <p>
                On{" "}
                <Link href="/transactions" className="text-accent hover:underline">
                  Transactions
                </Link>
                , edit a work expense or donation and set <span className="text-fg">Tax deductible?</span>
              </p>
            </div>
          )}
        </Card>

        <div className="grid content-start gap-6 lg:col-span-2">
          <Card>
            <CardTitle>Working from home</CardTitle>
            <WfhCalculator rate={WFH_RATE} marginal={marginal} prefs={prefs} />
          </Card>

          {hasHecs && gross ? (
            <Card>
              <CardTitle action={<GraduationCap className="text-muted size-4" aria-hidden />}>HECS / HELP</CardTitle>
              <p className="text-sm">
                {hecsRepayment(taxable) > 0 ? (
                  <>
                    About <span className="font-semibold">{$(hecsRepayment(taxable))}</span> comes off your HECS through this year&apos;s tax return.
                  </>
                ) : (
                  <>No compulsory HECS repayment at this income. It still grows with indexation each June.</>
                )}
              </p>
            </Card>
          ) : null}

          <Card>
            <CardTitle action={<FileText className="text-muted size-4" aria-hidden />}>Checklist</CardTitle>
            <ul className="grid gap-2.5 text-sm">
              {checklist.map((c) => (
                <li key={c.text} className="flex gap-2.5">
                  <CheckCircle2 className={cn("mt-0.5 size-4 shrink-0", c.done ? "text-ok" : "text-muted/50")} aria-hidden />
                  <span className={c.done ? "text-muted line-through" : undefined}>{c.text}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <p className="text-muted mt-6 text-xs">
        Estimates for planning, using Australian resident rates with Medicare levy and the low income offset. They&apos;re not tax advice: the ATO and myTax have the final word.
      </p>
    </>
  )
}

function Stat({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className={cn("border-border bg-surface rounded-2xl border p-4", accent && "border-accent/40")}>
      <p className="text-muted text-sm">{label}</p>
      <p className={cn("tabular mt-1 text-2xl font-semibold", accent && "text-accent")}>{value}</p>
      {sub ? <p className="text-muted mt-0.5 text-xs">{sub}</p> : null}
    </div>
  )
}
