import { PresenceItem, PresenceList } from "@/components/presence-list"
import { LifeBuoy, Trash2 } from "lucide-react"
import { Collapsible } from "@/components/collapsible"
import { DatePicker } from "@/components/date-picker"
import type { Metadata } from "next"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { AccountOptions, RowAction } from "@/components/forms"
import { Badge, Card, Disclosure, Empty, Field, Input, PageHeader, Progress, Select } from "@/components/ui"
import { addContribution, deleteContribution, deleteGoal, saveGoal } from "@/lib/actions/planning"
import { getAccounts, getGoals, getPrefs } from "@/lib/data"
import { monthsCovered } from "@/lib/emergency"
import { getEssentials } from "@/lib/essentials"
import { diffDays, formatDate } from "@/lib/dates"
import { centsToInput, formatMoney } from "@/lib/money"

export const metadata: Metadata = { title: "Savings" }

export default async function SavingsPage() {
  const prefs = await getPrefs()
  const [goals, accounts, essentials] = await Promise.all([getGoals(), getAccounts(), getEssentials(prefs.today)])
  const active = goals.filter((g) => !g.archived)
  const emergency = active.find((g) => g.kind === "emergency")
  // Hold it somewhere you can reach but won't spend: a savings account, not one tied to a trip.
  const savingsAccount = accounts.find((a) => a.type === "savings" && !a.archived)
  const totalSaved = active.reduce((s, g) => s + g.saved_cents, 0)
  const totalTarget = active.reduce((s, g) => s + Number(g.target_cents), 0)

  return (
    <>
      <PageHeader
        title="Savings goals"
        description={
          active.length ? `${formatMoney(totalSaved, prefs)} saved of ${formatMoney(totalTarget, prefs)} across ${active.length} goal${active.length === 1 ? "" : "s"}` : undefined
        }
      />

      {!emergency ? (
        <Card className="border-accent/40 mb-6">
          <div className="flex flex-wrap items-start gap-4">
            <span className="bg-accent/15 text-accent grid size-11 shrink-0 place-items-center rounded-xl">
              <LifeBuoy className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">Start an emergency fund</h2>
              <p className="text-muted mt-1 text-sm">
                Money for the unexpected: a car repair, losing shifts, a dental bill. Aim for {essentials.months} months of essentials. For you that&apos;s about{" "}
                <span className="text-fg font-semibold">{formatMoney(essentials.target, prefs)}</span> ({formatMoney(essentials.essentials, prefs)} a month, based on{" "}
                {essentials.basis === "spending" ? "what you've actually spent lately" : "your regular bills"}).
              </p>
            </div>
            <ActionForm action={saveGoal} className="self-center">
              <input type="hidden" name="name" value="Emergency fund" />
              <input type="hidden" name="kind" value="emergency" />
              <input type="hidden" name="target" value={centsToInput(essentials.target, prefs.currency)} />
              <input type="hidden" name="account_id" value={savingsAccount?.id ?? ""} />
              <input type="hidden" name="color" value="#f59e0b" />
              <SubmitButton>Start it</SubmitButton>
            </ActionForm>
          </div>
        </Card>
      ) : null}

      <div className="mb-6">
        <Disclosure summary="New goal">
          <ActionForm action={saveGoal} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Field label="Name">
              <Input name="name" required maxLength={80} placeholder="e.g. Emergency fund" />
            </Field>
            <Field label="Target">
              <Input name="target" inputMode="decimal" required placeholder="0.00" />
            </Field>
            <Field label="By (optional)">
              <DatePicker name="target_date" />
            </Field>
            <Field label="Held in (optional)">
              <Select name="account_id" defaultValue="">
                <AccountOptions accounts={accounts} empty="—" />
              </Select>
            </Field>
            <Field label="Colour">
              <input type="color" name="color" defaultValue="#10b981" className="border-border bg-surface h-10 w-full rounded-lg border" />
            </Field>
            <div className="sm:col-span-2 lg:col-span-5">
              <SubmitButton>Create goal</SubmitButton>
            </div>
          </ActionForm>
        </Disclosure>
      </div>

      {goals.length === 0 ? <Empty>No goals yet. Holiday, house deposit, emergency fund…</Empty> : null}

      <div className="stagger relative grid gap-4 lg:grid-cols-2">
        <PresenceList as="fragment">
          {goals.map((g) => {
            const pct = (g.saved_cents / Number(g.target_cents)) * 100
            const left = Number(g.target_cents) - g.saved_cents
            const daysLeft = g.target_date ? diffDays(g.target_date, prefs.today) : null
            const perMonth = daysLeft && daysLeft > 0 && left > 0 ? Math.ceil(left / Math.max(1, daysLeft / 30.44)) : null
            return (
              <PresenceItem as="div" key={g.id}>
                <Card className={g.archived ? "opacity-60" : undefined}>
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <h2 className="flex items-center gap-2 font-semibold">
                        {g.name} {pct >= 100 ? <Badge className="bg-ok/20">Reached 🎉</Badge> : null}
                        {g.archived ? <Badge>Archived</Badge> : null}
                      </h2>
                      <p className="text-muted tabular text-sm">
                        {formatMoney(g.saved_cents, prefs)} of {formatMoney(g.target_cents, prefs)}
                        {g.target_date ? ` · by ${formatDate(g.target_date, prefs.locale)}` : ""}
                      </p>
                    </div>
                    <RowAction action={deleteGoal} id={g.id} label="Delete goal" confirm={`Delete ${g.name} and its history?`}>
                      <Trash2 aria-hidden />
                    </RowAction>
                  </div>
                  <Progress value={pct} color={g.color} />
                  {g.kind === "emergency" ? (
                    <p className="mt-2 flex items-center gap-1.5 text-sm">
                      <LifeBuoy className="text-accent size-4" aria-hidden />
                      Covers <span className="font-semibold">{monthsCovered(g.saved_cents, essentials.essentials).toFixed(1)} months</span> of essentials
                      <span className="text-muted">({formatMoney(essentials.essentials, prefs)}/month)</span>
                    </p>
                  ) : null}
                  <p className="text-muted mt-2 text-xs">
                    {left > 0 ? `${formatMoney(left, prefs)} to go` : "Goal reached"}
                    {perMonth ? ` · about ${formatMoney(perMonth, prefs)}/month to hit the date` : ""}
                    {daysLeft !== null && daysLeft < 0 && left > 0 ? " · target date has passed" : ""}
                  </p>

                  <ActionForm action={addContribution} className="border-border mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
                    <input type="hidden" name="goal_id" value={g.id} />
                    <Select name="direction" className="h-8 w-28" aria-label="Add or withdraw">
                      <option value="add">Add</option>
                      <option value="withdraw">Withdraw</option>
                    </Select>
                    <Input name="amount" inputMode="decimal" placeholder="0.00" className="h-8 w-28" aria-label="Amount" required />
                    <DatePicker name="contributed_on" defaultValue={prefs.today} className="h-8 w-40" aria-label="Date" required />
                    <Input name="note" placeholder="Note" maxLength={300} className="h-8 w-32 flex-1" aria-label="Note" />
                    <SubmitButton size="sm" variant="secondary">
                      Save
                    </SubmitButton>
                  </ActionForm>

                  {g.contributions.length ? (
                    <Collapsible className="mt-3 text-sm" triggerClassName="text-muted hover:text-fg w-auto transition-colors" trigger={`History (${g.contributions.length})`}>
                      <PresenceList as="ul" className="mt-2 grid gap-1">
                        {g.contributions.slice(0, 50).map((c) => (
                          <PresenceItem as="li" key={c.id} className="flex items-center justify-between gap-2">
                            <span className="text-muted">
                              {formatDate(c.contributed_on, prefs.locale)}
                              {c.note ? ` · ${c.note}` : ""}
                            </span>
                            <span className="flex items-center gap-1">
                              <span className="tabular">
                                {formatMoney(c.amount_cents, prefs, {
                                  signed: true,
                                })}
                              </span>
                              <RowAction action={deleteContribution} id={c.id} label="Remove entry" confirm="Remove this entry?">
                                <Trash2 aria-hidden />
                              </RowAction>
                            </span>
                          </PresenceItem>
                        ))}
                      </PresenceList>
                    </Collapsible>
                  ) : null}

                  <Collapsible className="mt-3 text-sm" triggerClassName="text-muted hover:text-fg w-auto transition-colors" trigger="Edit goal">
                    <ActionForm action={saveGoal} resetOnSuccess={false} className="mt-3 grid gap-3 sm:grid-cols-2">
                      <input type="hidden" name="id" value={g.id} />
                      <Field label="Name">
                        <Input name="name" required maxLength={80} defaultValue={g.name} />
                      </Field>
                      <Field label="Target">
                        <Input name="target" inputMode="decimal" required defaultValue={centsToInput(g.target_cents, prefs.currency)} />
                      </Field>
                      <Field label="By">
                        <DatePicker name="target_date" defaultValue={g.target_date ?? ""} />
                      </Field>
                      <Field label="Held in">
                        <Select name="account_id" defaultValue={g.account_id ?? ""}>
                          <AccountOptions accounts={accounts} empty="—" />
                        </Select>
                      </Field>
                      <Field label="Colour">
                        <input type="color" name="color" defaultValue={g.color} className="border-border bg-surface h-10 w-full rounded-lg border" />
                      </Field>
                      <label className="flex items-center gap-2 self-end pb-2">
                        <input type="checkbox" name="archived" defaultChecked={g.archived} /> Archived
                      </label>
                      <div>
                        <SubmitButton size="sm">Save goal</SubmitButton>
                      </div>
                    </ActionForm>
                  </Collapsible>
                </Card>
              </PresenceItem>
            )
          })}
        </PresenceList>
      </div>
    </>
  )
}
