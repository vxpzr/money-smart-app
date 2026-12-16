import { PresenceItem, PresenceList } from "@/components/presence-list"
import { Trash2 } from "lucide-react"
import { Collapsible } from "@/components/collapsible"
import type { Metadata } from "next"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { RowAction } from "@/components/forms"
import { Badge, Card, CardTitle, Disclosure, Field, Input, PageHeader, Select } from "@/components/ui"
import { deleteAccount, deleteCategory, saveAccount, saveCategory } from "@/lib/actions/accounts"
import { after } from "next/server"
import { NetWorthChart } from "@/components/net-worth-chart"
import { getAccounts, getCategories, getNetWorthHistory, getPays, getPrefs, getProfile, recordNetWorth } from "@/lib/data"
import { addDays, addMonths } from "@/lib/dates"
import { netWorthSeries, netWorthTotals } from "@/lib/networth"
import { isLoan, LoanProjection, loanSummary } from "./debt-info"
import { incomeEstimate } from "@/lib/income"
import { HecsCard } from "./hecs-card"
import { centsToInput, formatMoney } from "@/lib/money"
import { ACCOUNT_TYPE_LABELS, type AccountType } from "@/lib/types"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Accounts" }

const TYPES = Object.keys(ACCOUNT_TYPE_LABELS) as AccountType[]

export default async function AccountsPage() {
  const prefs = await getPrefs()
  const [accounts, categories, profile, pays] = await Promise.all([getAccounts(true), getCategories(), getProfile(), getPays(addMonths(prefs.today, -12))])
  const hecs = accounts.filter((a) => a.type === "hecs" && !a.archived)
  const income = hecs.length ? incomeEstimate({ annualIncomeCents: profile.annual_income_cents ? Number(profile.annual_income_cents) : null, pays, hasHecs: true }) : null
  const active = accounts.filter((a) => !a.archived)
  const totals = netWorthTotals(active.map((a) => Number(a.balance_cents)))
  const since = addDays(prefs.today, -365)
  const history = await getNetWorthHistory(
    since,
    active.map((a) => a.id),
  )
  const series = netWorthSeries({ today: prefs.today, since, current: totals.net, ...history })
  after(await recordNetWorth(prefs.today, totals))

  return (
    <>
      <PageHeader title="Accounts & categories" description="Everything you own and owe, and how it's changing." />

      <Card className="mb-6">
        <CardTitle
          action={
            <span className="text-muted text-xs">
              Own <span className="text-fg tabular font-medium">{formatMoney(totals.assets, prefs)}</span> · Owe{" "}
              <span className="text-danger tabular font-medium">{formatMoney(totals.debts, prefs)}</span>
            </span>
          }
        >
          Net worth
        </CardTitle>
        <NetWorthChart points={series} prefs={{ currency: prefs.currency, locale: prefs.locale }} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="stagger grid content-start gap-3">
          {hecs.map((a) => (
            <HecsCard key={a.id} account={a} income={income} prefs={prefs} today={prefs.today} />
          ))}
          <Disclosure summary="Add account">
            <ActionForm action={saveAccount} className="grid gap-4 sm:grid-cols-3">
              <Field label="Name">
                <Input name="name" required maxLength={80} placeholder="e.g. ING Savings" />
              </Field>
              <Field label="Type">
                <Select name="type" defaultValue="everyday">
                  {TYPES.map((t) => (
                    <option key={t} value={t}>
                      {ACCOUNT_TYPE_LABELS[t]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Current balance" hint="What's in it right now. Negative for debts">
                <Input name="balance" inputMode="decimal" placeholder="0.00" />
              </Field>
              <Field label="Interest % a year" hint="Credit cards, loans and BNPL only">
                <Input name="interest_rate" inputMode="decimal" placeholder="e.g. 20.99" />
              </Field>
              <Field label="Repayment a month" hint="What you pay each month, at least the minimum">
                <Input name="min_repayment" inputMode="decimal" placeholder="0.00" />
              </Field>
              <div className="sm:col-span-3">
                <SubmitButton>Add account</SubmitButton>
              </div>
            </ActionForm>
          </Disclosure>

          <PresenceList as="fragment">
            {accounts.map((a) => (
              <PresenceItem as="div" key={a.id}>
                <Card className={cn("p-4", a.archived && "opacity-60")}>
                  <Collapsible
                    trigger={
                      <span className="flex items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 font-semibold">
                            {a.name} <Badge>{ACCOUNT_TYPE_LABELS[a.type]}</Badge>
                            {a.archived ? <Badge>Archived</Badge> : null}
                          </div>
                          <div className="text-muted text-xs">{isLoan(a) ? loanSummary(a, prefs, prefs.today) : "Edit"}</div>
                        </div>
                        <span className={cn("tabular text-lg font-semibold", Number(a.balance_cents) < 0 && "text-danger")}>{formatMoney(a.balance_cents, prefs)}</span>
                      </span>
                    }
                  >
                    {isLoan(a) ? <LoanProjection account={a} prefs={prefs} today={prefs.today} /> : null}
                    <div className="border-border mt-4 flex flex-wrap items-end gap-3 border-t pt-4">
                      <ActionForm action={saveAccount} resetOnSuccess={false} className="grid flex-1 gap-3 sm:grid-cols-3">
                        <input type="hidden" name="id" value={a.id} />
                        <Field label="Name">
                          <Input name="name" required maxLength={80} defaultValue={a.name} />
                        </Field>
                        <Field label="Type">
                          <Select name="type" defaultValue={a.type}>
                            {TYPES.map((t) => (
                              <option key={t} value={t}>
                                {ACCOUNT_TYPE_LABELS[t]}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <Field label="Current balance" hint="Change it to match your bank app">
                          <Input name="balance" inputMode="decimal" defaultValue={centsToInput(a.balance_cents, prefs.currency)} />
                        </Field>
                        {isLoan(a) ? (
                          <>
                            <Field label="Interest % a year">
                              <Input name="interest_rate" inputMode="decimal" placeholder="0" defaultValue={a.interest_rate ?? ""} />
                            </Field>
                            <Field label="Repayment a month" hint="What you actually pay">
                              <Input
                                name="min_repayment"
                                inputMode="decimal"
                                placeholder="0.00"
                                defaultValue={a.min_repayment_cents ? centsToInput(a.min_repayment_cents, prefs.currency) : ""}
                              />
                            </Field>
                          </>
                        ) : null}
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" name="archived" defaultChecked={a.archived} /> Archived
                        </label>
                        <div className="sm:col-span-2">
                          <SubmitButton size="sm">Save</SubmitButton>
                        </div>
                      </ActionForm>
                      <RowAction action={deleteAccount} id={a.id} label="Delete account" confirm={`Delete ${a.name}?`}>
                        <Trash2 aria-hidden />
                      </RowAction>
                    </div>
                  </Collapsible>
                </Card>
              </PresenceItem>
            ))}
          </PresenceList>
        </section>

        <Card>
          <CardTitle>Categories</CardTitle>
          <ActionForm action={saveCategory} className="mb-5 grid grid-cols-[1fr_auto_auto_auto] items-end gap-2">
            <Field label="New category">
              <Input name="name" required maxLength={60} />
            </Field>
            <Select name="kind" defaultValue="expense" aria-label="Kind" className="w-28">
              <option value="expense">Spending</option>
              <option value="income">Income</option>
            </Select>
            <input type="color" name="color" defaultValue="#64748b" className="border-border bg-surface h-10 w-10 rounded-lg border" aria-label="Colour" />
            <SubmitButton>Add</SubmitButton>
          </ActionForm>
          {(["expense", "income"] as const).map((kind) => (
            <div key={kind} className="mb-4">
              <h3 className="text-muted mb-2 text-xs font-medium uppercase">{kind === "expense" ? "Spending" : "Income"}</h3>
              <PresenceList as="ul" className="grid gap-1.5">
                {categories
                  .filter((c) => c.kind === kind)
                  .map((c) => (
                    <PresenceItem as="li" key={c.id} className="flex items-center gap-2">
                      <ActionForm action={saveCategory} resetOnSuccess={false} className="flex flex-1 items-center gap-2">
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="kind" value={c.kind} />
                        <input
                          type="color"
                          name="color"
                          defaultValue={c.color}
                          className="border-border bg-surface size-8 shrink-0 rounded-md border"
                          aria-label={`${c.name} colour`}
                        />
                        <Input name="name" defaultValue={c.name} required maxLength={60} className="h-8" aria-label="Category name" />
                        <SubmitButton size="sm" variant="secondary">
                          Save
                        </SubmitButton>
                      </ActionForm>
                      <RowAction action={deleteCategory} id={c.id} label={`Delete ${c.name}`} confirm={`Delete ${c.name}? Its transactions become uncategorised.`}>
                        <Trash2 aria-hidden />
                      </RowAction>
                    </PresenceItem>
                  ))}
              </PresenceList>
            </div>
          ))}
        </Card>
      </div>
    </>
  )
}
