import { PresenceItem, PresenceList } from "@/components/presence-list"
import { Trash2 } from "lucide-react"
import type { Metadata } from "next"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { RowAction } from "@/components/forms"
import { Card, CardTitle, Empty, Field, Input, PageHeader, Progress, Select } from "@/components/ui"
import { deleteBudget, saveBudget } from "@/lib/actions/planning"
import { getBudgets, getCategories, getCategorySpend, getPrefs } from "@/lib/data"
import { addMonths, daysInMonth, formatDate, parts, startOfMonth } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Budgets" }

export default async function BudgetsPage() {
  const prefs = await getPrefs()
  const from = startOfMonth(prefs.today)
  const to = addMonths(from, 1)
  const [budgets, categories, spend] = await Promise.all([getBudgets(), getCategories(), getCategorySpend(from, to)])
  const catById = new Map(categories.map((c) => [c.id, c]))
  const unbudgeted = categories.filter((c) => c.kind === "expense" && !c.archived && !budgets.some((b) => b.category_id === c.id))

  const { y, m, d } = parts(prefs.today)
  const monthProgress = (d / daysInMonth(y, m)) * 100
  const totalLimit = budgets.reduce((s, b) => s + Number(b.monthly_limit_cents), 0)
  const totalSpent = budgets.reduce((s, b) => s + (spend.get(b.category_id) ?? 0), 0)

  return (
    <>
      <PageHeader title="Budgets" description={`${formatDate(from, prefs.locale, { month: "long", year: "numeric" })} · ${Math.round(monthProgress)}% of the month gone`} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="stagger grid content-start gap-3 lg:col-span-2">
          {budgets.length ? (
            <Card>
              <div className="mb-2 flex justify-between text-sm">
                <span className="font-semibold">All budgets</span>
                <span className="tabular">
                  {formatMoney(totalSpent, prefs)} of {formatMoney(totalLimit, prefs)}
                </span>
              </div>
              <Progress value={(totalSpent / totalLimit) * 100} danger={totalSpent > totalLimit} />
            </Card>
          ) : (
            <Empty>Set a monthly limit for the categories you want to keep an eye on.</Empty>
          )}
          <PresenceList as="fragment">
            {budgets.map((b) => {
              const cat = catById.get(b.category_id)
              const spent = spend.get(b.category_id) ?? 0
              const pct = (spent / Number(b.monthly_limit_cents)) * 100
              const ahead = pct > monthProgress + 10
              return (
                <PresenceItem as="div" key={b.id}>
                  <Card className="p-4">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 font-medium">
                        <span className="size-2.5 rounded-full" style={{ background: cat?.color }} aria-hidden />
                        {cat?.name ?? "Deleted category"}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={cn("tabular text-sm", pct > 100 ? "text-danger" : ahead ? "text-warn" : "text-muted")}>
                          {formatMoney(spent, prefs)} / {formatMoney(b.monthly_limit_cents, prefs)}
                        </span>
                        <RowAction action={deleteBudget} id={b.id} label="Remove budget" confirm="Remove this budget?">
                          <Trash2 aria-hidden />
                        </RowAction>
                      </div>
                    </div>
                    <Progress value={pct} color={cat?.color} danger={pct > 100} />
                    <p className="text-muted mt-1.5 text-xs">
                      {pct > 100
                        ? `${formatMoney(spent - Number(b.monthly_limit_cents), prefs)} over`
                        : `${formatMoney(Number(b.monthly_limit_cents) - spent, prefs)} left${ahead ? " · spending faster than the month" : ""}`}
                    </p>
                  </Card>
                </PresenceItem>
              )
            })}
          </PresenceList>
        </div>

        <Card className="h-fit">
          <CardTitle>Set a budget</CardTitle>
          <ActionForm action={saveBudget} className="grid gap-4">
            <Field label="Category" hint="Choosing one that already has a budget updates it.">
              <Select name="category_id" required>
                {[...unbudgeted, ...categories.filter((c) => c.kind === "expense" && budgets.some((b) => b.category_id === c.id))].map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Monthly limit">
              <Input name="limit" inputMode="decimal" placeholder="0.00" required />
            </Field>
            <SubmitButton>Save budget</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  )
}
