import { PresenceItem, PresenceList } from "@/components/presence-list"
import { ArrowLeft, Banknote, Check, CreditCard, Landmark, Lightbulb, Plane, Smartphone, Trash2 } from "lucide-react"
import { accountLabels } from "@/lib/types"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { DatePicker } from "@/components/date-picker"
import { RowAction } from "@/components/forms"
import { AnimatedMoney, SlidingPill } from "@/components/motion"
import { Badge, buttonVariants, Card, CardTitle, Disclosure, Field, Input, Progress, Select, Textarea } from "@/components/ui"
import { addContribution } from "@/lib/actions/planning"
import { deleteTrip, deleteTripCost, setTripAccount, setTripAccountBalance, setTripBudget, setTripCash, setTripStyle, toggleTripCostPaid, updateTrip } from "@/lib/actions/trips"
import { getTrips } from "@/lib/data"
import { formatDate } from "@/lib/dates"
import { centsToInput, formatMoney, minorUnits } from "@/lib/money"
import { COST_CATEGORIES, COST_LABELS, DAILY_KEYS, DAILY_LABELS, DESTINATIONS, STYLE_LABELS, STYLES, suggestedCosts } from "@/lib/trips"
import { cn } from "@/lib/utils"
import { planTrips } from "../plan-context"
import { AddCost } from "./add-cost"
import { PaymentEditor } from "./payment"

export const metadata: Metadata = { title: "Trip" }

const GENERAL_TIPS = [
  "Use a card with no foreign transaction fees, and always choose to pay in the local currency.",
  "Keep a backup card separate from your wallet.",
  "Let your bank know you're travelling if it asks you to.",
]

const full = (c: { amount_cents: number; paid_cents: number }) => c.paid_cents >= c.amount_cents

export default async function TripPage({ params }: PageProps<"/trips/[id]">) {
  const { id } = await params
  const trips = await getTrips()
  const { prefs, planned, payLabel, accounts } = await planTrips(trips)
  const found = planned.find((p) => p.trip.id === id)
  if (!found) notFound()
  const { trip, plan, rate, liveRate, goal, account } = found
  const linkable = accounts.filter((a) => !a.archived && ["everyday", "savings", "cash"].includes(a.type))

  const dest = trip.destination ? DESTINATIONS[trip.destination] : undefined
  const fmt = (c: number) => formatMoney(c, prefs)
  const local = { currency: trip.currency, locale: prefs.locale }
  const fmtLocal = (major: number) => formatMoney(Math.round(major * 10 ** minorUnits(trip.currency)), local, { narrow: true })
  const foreign = trip.currency !== prefs.currency
  const noRate = foreign && !rate
  const done = trip.end_date < prefs.today
  const away = !done && plan.daysLeft <= 0
  const have = new Set(trip.costs.map((c) => c.name.toLowerCase()))
  const suggestions = suggestedCosts(trip.destination).filter((s) => !have.has(s.name.toLowerCase()))
  const covered = plan.stillToPay > 0 ? Math.min(100, (plan.saved / plan.stillToPay) * 100) : 100

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/trips" className="text-muted hover:text-fg mb-2 inline-flex items-center gap-1 text-sm transition-colors">
            <ArrowLeft className="size-3.5" aria-hidden /> All trips
          </Link>
          <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
            <span className="text-3xl" aria-hidden>
              {dest?.flag ?? <Plane className="text-accent size-7" />}
            </span>
            {trip.name}
          </h1>
          <p className="text-muted mt-1 text-sm">
            {formatDate(trip.start_date, prefs.locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} →{" "}
            {formatDate(trip.end_date, prefs.locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · {plan.days} days, {plan.nights} nights
            {trip.travellers > 1 ? ` · ${trip.travellers} travellers` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {!done ? (
            <Link href={`/trips/${trip.id}/away`} className={buttonVariants({ variant: away ? "primary" : "secondary", size: "sm" })}>
              <Smartphone className="size-4" aria-hidden /> Trip mode
            </Link>
          ) : null}
          <span className={cn("rounded-full px-3 py-1.5 text-sm font-semibold", done ? "bg-surface-2 text-muted" : "bg-accent/15 text-accent")}>
            {done ? "Trip done" : away ? "You're away! 🎉" : plan.daysLeft === 1 ? "Tomorrow!" : `${plan.daysLeft} days to go`}
          </span>
          <RowAction action={deleteTrip} id={trip.id} label="Delete trip" confirm={`Delete ${trip.name}? Its costs and savings goal are deleted too.`}>
            <Trash2 aria-hidden />
          </RowAction>
        </div>
      </div>

      {away ? (
        <Link
          href={`/trips/${trip.id}/away`}
          className="border-accent/50 bg-accent/10 hover:bg-accent/15 mb-6 flex items-center justify-between gap-3 rounded-2xl border px-5 py-4 transition-colors"
        >
          <span>
            <span className="block font-semibold">You&apos;re away! Log spending in trip mode</span>
            <span className="text-muted text-sm">See what&apos;s left for today in {trip.currency}, and the cash on you.</span>
          </span>
          <Smartphone className="text-accent size-6 shrink-0" aria-hidden />
        </Link>
      ) : null}

      {noRate ? (
        <p className="bg-warn/10 text-warn mb-6 rounded-xl px-4 py-3 text-sm">
          There&apos;s no live exchange rate for {trip.currency}. Set one under <strong>Trip settings</strong> below so costs in {trip.currency} can be converted.
        </p>
      ) : null}

      <div className="stagger mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total trip cost" sub={`${fmt(plan.fixed)} booked costs + ${fmt(plan.spending + plan.buffer)} spending${plan.usingBudget ? " (your budget)" : ""}`}>
          <AnimatedMoney cents={plan.total} prefs={prefs} />
        </Stat>
        <Stat label="Already paid" sub="Deposits, plus cash already bought">
          <AnimatedMoney cents={plan.paid} prefs={prefs} />
        </Stat>
        <Stat label="Saved for it" sub={account ? `In your ${account.name} account` : goal ? "In the trip's savings goal" : "No savings goal linked"}>
          <AnimatedMoney cents={plan.saved} prefs={prefs} />
        </Stat>
        <Stat label="Still to save" sub={plan.toSave > 0 ? `${fmt(plan.stillToPay)} left to pay, minus savings` : "You're covered"} tone={plan.toSave > 0 ? undefined : "ok"}>
          <AnimatedMoney cents={plan.toSave} prefs={prefs} />
        </Stat>
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <div className="stagger grid content-start gap-6 xl:col-span-3">
          {/* ---- Savings plan ---- */}
          {!done ? (
            <Card className="border-accent/40">
              <CardTitle>Savings plan</CardTitle>
              {plan.toSave <= 0 ? (
                <p className="text-ok font-medium">Everything&apos;s covered. Enjoy the trip!</p>
              ) : plan.daysLeft <= 0 ? (
                <p className="text-sm">You&apos;re {fmt(plan.toSave)} short of the plan. Keep an eye on daily spending to stay on track.</p>
              ) : (
                <>
                  <p className="text-sm">
                    To have it all saved by the time you leave, put aside <span className="text-accent text-xl font-semibold">{fmt(plan.perPay ?? plan.perWeek)}</span>{" "}
                    {plan.perPay ? `from each ${payLabel ?? "pay"}` : "a week"}
                    {account ? ` into ${account.name}` : ""}
                    {plan.paysLeft ? ` (${plan.paysLeft} pay${plan.paysLeft === 1 ? "" : "s"} left)` : ""}.
                  </p>
                  <div className="text-muted mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                    {[
                      ["Per week", plan.perWeek],
                      ["Per fortnight", plan.perFortnight],
                      ["Per month", plan.perMonth],
                    ].map(([label, value]) => (
                      <div key={label as string} className="bg-surface-2 rounded-xl p-2.5">
                        <p>{label}</p>
                        <p className="text-fg tabular mt-0.5 text-sm font-semibold">{fmt(value as number)}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}
              {account ? (
                <div className="border-border mt-4 border-t pt-4">
                  <div className="text-muted mb-1.5 flex justify-between text-xs">
                    <span>
                      {fmt(plan.saved)} in {account.name}, of {fmt(Math.max(plan.stillToPay, 0))} needed
                    </span>
                    <span>{Math.round(covered)}%</span>
                  </div>
                  <Progress value={covered} />
                  <ActionForm action={setTripAccountBalance} resetOnSuccess={false} className="mt-3 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="account_id" value={account.id} />
                    <Input
                      name="balance"
                      inputMode="decimal"
                      defaultValue={centsToInput(Number(account.balance_cents), prefs.currency)}
                      className="h-8 w-32"
                      aria-label={`${account.name} balance`}
                      required
                    />
                    <SubmitButton size="sm" variant="secondary">
                      Update {account.name} balance
                    </SubmitButton>
                  </ActionForm>
                </div>
              ) : goal ? (
                <div className="border-border mt-4 border-t pt-4">
                  <div className="text-muted mb-1.5 flex justify-between text-xs">
                    <span>
                      {fmt(plan.saved)} of {fmt(Math.max(plan.stillToPay, 0))} saved
                    </span>
                    <span>{Math.round(covered)}%</span>
                  </div>
                  <Progress value={covered} />
                  <ActionForm action={addContribution} className="mt-3 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="goal_id" value={goal.id} />
                    <input type="hidden" name="direction" value="add" />
                    <input type="hidden" name="note" value="" />
                    <Input name="amount" inputMode="decimal" placeholder="Amount" className="h-8 w-28" aria-label="Amount to add" required />
                    <DatePicker name="contributed_on" defaultValue={prefs.today} max={prefs.today} className="h-8 w-40" aria-label="Date" required />
                    <SubmitButton size="sm" variant="secondary">
                      Add to trip savings
                    </SubmitButton>
                  </ActionForm>
                </div>
              ) : null}
            </Card>
          ) : null}

          {/* ---- Costs ---- */}
          <Card>
            <CardTitle action={<span className="text-muted text-xs">{fmt(plan.fixed)} total</span>}>Booked costs</CardTitle>
            <AddCost tripId={trip.id} home={prefs.currency} local={trip.currency} suggestions={suggestions} />
            {trip.costs.length ? (
              <PresenceList as="ul" className="border-border mt-5 grid gap-1 border-t pt-3">
                {[...trip.costs]
                  .sort((a, b) => COST_CATEGORIES.indexOf(a.category) - COST_CATEGORIES.indexOf(b.category))
                  .map((c) => (
                    <PresenceItem as="li" key={c.id} className="hover:bg-surface-2/50 -mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5">
                      <RowAction action={toggleTripCostPaid} id={c.id} label={full(c) ? `Mark ${c.name} as not paid` : `Mark ${c.name} as paid in full`}>
                        <span
                          className={cn(
                            "relative grid size-5 place-items-center rounded-full border transition-colors",
                            full(c) ? "border-accent bg-accent text-accent-fg" : "border-border",
                          )}
                          // Part-paid: the ring fills up like a pie.
                          style={
                            !full(c) && c.paid_cents > 0 ? { background: `conic-gradient(var(--accent) ${(c.paid_cents / c.amount_cents) * 360}deg, transparent 0)` } : undefined
                          }
                        >
                          {full(c) ? <Check className="animate-pop size-3" aria-hidden /> : null}
                        </span>
                      </RowAction>
                      <div className="min-w-0 flex-1">
                        <p className={cn("truncate text-sm font-medium", full(c) && "text-muted")}>{c.name}</p>
                        {c.paid_cents > 0 && !full(c) ? (
                          <>
                            <p className="text-xs">
                              <span className="text-accent font-medium">{fmt(c.paid_cents)} paid</span>
                              <span className="text-muted"> · {fmt(c.amount_cents - c.paid_cents)} to go</span>
                            </p>
                            <div className="bg-surface-2 mt-1 h-1 max-w-48 overflow-hidden rounded-full">
                              <div className="animate-grow-x bg-accent h-full rounded-full" style={{ width: `${(c.paid_cents / c.amount_cents) * 100}%` }} />
                            </div>
                          </>
                        ) : (
                          <p className="text-muted text-xs">{COST_LABELS[c.category]}</p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="tabular text-sm font-medium">{c.amount_cents === 0 ? <span className="text-muted">Included</span> : fmt(c.amount_cents)}</p>
                        {c.local_amount ? <p className="text-muted tabular text-xs">{fmtLocal(c.local_amount)}</p> : null}
                      </div>
                      {full(c) && c.amount_cents > 0 ? <Badge className="text-accent">Paid</Badge> : null}
                      {c.amount_cents > 0 ? (
                        <PaymentEditor
                          id={c.id}
                          name={c.name}
                          amount={fmt(c.amount_cents)}
                          paid={c.paid_cents ? centsToInput(c.paid_cents, prefs.currency) : ""}
                          total={centsToInput(c.amount_cents, prefs.currency)}
                        />
                      ) : null}
                      <RowAction action={deleteTripCost} id={c.id} label={`Remove ${c.name}`}>
                        <Trash2 aria-hidden />
                      </RowAction>
                    </PresenceItem>
                  ))}
              </PresenceList>
            ) : (
              <p className="text-muted mt-4 text-sm">Add flights, accommodation and anything else you&apos;ve booked or will book. Tick them off once paid, or record a deposit.</p>
            )}
          </Card>

          {/* ---- Spending money ---- */}
          <Card>
            <CardTitle action={<span className="text-muted text-xs">{fmt(plan.spending + plan.buffer)} total</span>}>Spending money</CardTitle>
            <ActionForm action={setTripBudget} resetOnSuccess={false} className="bg-surface-2 mb-4 grid gap-2 rounded-xl p-3">
              <input type="hidden" name="id" value={trip.id} />
              <p className="text-sm font-medium">How much spending money are you taking?</p>
              <p className="text-muted -mt-1 text-xs">
                {plan.usingBudget
                  ? "Your total is used as-is, so changing travellers or style only changes the comparison below. Clear it to go back to the estimate."
                  : "Set a total and we'll work out your daily allowance. Leave it blank to use the typical costs below."}
              </p>
              <div className="flex gap-2">
                <Input
                  name="budget"
                  inputMode="decimal"
                  defaultValue={trip.spending_budget_cents ? centsToInput(trip.spending_budget_cents, prefs.currency) : ""}
                  placeholder={`e.g. ${centsToInput(Math.round((plan.estimate * (1 + trip.buffer)) / 100) * 100, prefs.currency)}`}
                  aria-label={`Spending money in ${prefs.currency}`}
                  className="bg-surface min-w-0 flex-1"
                />
                <SubmitButton size="sm" variant="secondary" className="h-10">
                  Save
                </SubmitButton>
              </div>
            </ActionForm>

            {plan.usingBudget ? (
              <div className="border-accent/40 mb-5 rounded-xl border p-4">
                <p className="text-muted text-xs">Your daily allowance{trip.travellers > 1 ? ` (for all ${trip.travellers} of you)` : ""}</p>
                <p className="mt-0.5 text-2xl font-semibold">
                  {fmtLocal(Math.floor(plan.allowanceLocal))}
                  {foreign ? (
                    <span className="text-muted text-sm font-normal"> ≈ {fmt(plan.allowanceHome)} a day</span>
                  ) : (
                    <span className="text-muted text-sm font-normal"> a day</span>
                  )}
                </p>
                {plan.perDayLocal > 0 ? (
                  <p className="mt-1.5 text-xs">
                    {compare(
                      plan.allowanceLocal / plan.perDayLocal,
                      `${STYLE_LABELS[trip.style].label.toLowerCase()} day${dest ? ` in ${dest.name}` : ""}`,
                      fmtLocal(plan.perDayLocal),
                    )}
                  </p>
                ) : null}
              </div>
            ) : null}

            <p className="text-muted mb-2 text-xs font-medium tracking-wide uppercase">Typical day{dest ? ` in ${dest.name}` : ""}, per person</p>
            <div className="bg-surface-2 mb-4 grid grid-cols-3 gap-1 rounded-xl p-1">
              {STYLES.map((s) => (
                <ActionForm key={s} action={setTripStyle} resetOnSuccess={false}>
                  <input type="hidden" name="id" value={trip.id} />
                  <input type="hidden" name="style" value={s} />
                  <button
                    type="submit"
                    aria-pressed={trip.style === s}
                    className={cn("relative w-full rounded-lg px-2 py-2 text-left transition-colors", trip.style === s ? "text-fg" : "text-muted hover:text-fg")}
                  >
                    {trip.style === s ? <SlidingPill id="trip-style" className="bg-surface border-border absolute inset-0 rounded-lg border shadow-sm" /> : null}
                    <span className="relative block text-sm font-medium">{STYLE_LABELS[s].label}</span>
                    <span className="text-muted relative hidden text-xs sm:block">{STYLE_LABELS[s].hint}</span>
                  </button>
                </ActionForm>
              ))}
            </div>
            <ul className="grid gap-2 text-sm">
              {DAILY_KEYS.map((k) => (
                <li key={k} className="flex justify-between gap-3">
                  <span>{DAILY_LABELS[k]}</span>
                  <span className="tabular">
                    {fmtLocal(plan.daily[k])}
                    {foreign && rate ? <span className="text-muted"> ≈ {fmt(Math.round((plan.daily[k] / rate) * 10 ** minorUnits(prefs.currency)))}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
            <div className="border-border mt-3 grid gap-1.5 border-t pt-3 text-sm">
              {plan.usingBudget ? (
                <>
                  <Row
                    label={`Typical for this trip: ${fmtLocal(plan.perDayLocal)} a day${trip.travellers > 1 ? ` for ${trip.travellers}` : ""} × ${plan.days} days`}
                    value={fmt(plan.estimate)}
                  />
                  <Row label="Your spending budget" value={fmt(plan.spending)} strong />
                </>
              ) : (
                <>
                  <Row label={`${fmtLocal(plan.perDayLocal)} a day${trip.travellers > 1 ? ` for ${trip.travellers}` : ""} × ${plan.days} days`} value={fmt(plan.spending)} />
                  <Row label={`Buffer for surprises (${Math.round(trip.buffer * 100)}%)`} value={fmt(plan.buffer)} />
                  <Row label="Spending money total" value={fmt(plan.spending + plan.buffer)} strong />
                </>
              )}
            </div>
            <p className="text-muted mt-3 text-xs">
              {dest ? `Typical costs are rough starting points for ${dest.name}. Change any of them under Trip settings.` : "Set your daily amounts under Trip settings."}
            </p>
          </Card>
        </div>

        <div className="stagger grid content-start gap-6 md:grid-cols-2 xl:col-span-2 xl:grid-cols-1">
          {/* ---- Trip account ---- */}
          <Card>
            <CardTitle action={<Landmark className="text-muted size-4" aria-hidden />}>Trip account</CardTitle>
            {account ? (
              <div className="bg-surface-2 mb-3 flex items-center justify-between gap-3 rounded-xl p-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{account.name}</p>
                  <p className="text-muted text-xs">Saving into it, and the card to use{dest ? ` in ${dest.name}` : " overseas"}</p>
                </div>
                <p className="tabular text-lg font-semibold">{fmt(Number(account.balance_cents))}</p>
              </div>
            ) : (
              <p className="text-muted mb-3 text-sm">
                Got an account just for this trip, like a no-fee travel card? Link it and its balance counts as your savings.
                {linkable.length ? "" : " Add it on the Accounts page first."}
              </p>
            )}
            {linkable.length ? (
              <ActionForm action={setTripAccount} resetOnSuccess={false} className="flex gap-2">
                <input type="hidden" name="id" value={trip.id} />
                <Select name="account_id" defaultValue={trip.account_id ?? ""} aria-label="Trip account" className="min-w-0 flex-1">
                  <option value="">No trip account</option>
                  {linkable.map((a) => (
                    <option key={a.id} value={a.id}>
                      {accountLabels(accounts).get(a.id)}
                    </option>
                  ))}
                </Select>
                <SubmitButton size="sm" variant="secondary" className="h-10">
                  {account ? "Change" : "Link"}
                </SubmitButton>
              </ActionForm>
            ) : (
              <Link href="/accounts" className="text-accent text-sm font-medium hover:underline">
                Add an account →
              </Link>
            )}
          </Card>

          {/* ---- Cash ---- */}
          <Card>
            <CardTitle>Money to take</CardTitle>
            <div className="grid gap-3">
              <div className="bg-surface-2 rounded-xl p-3">
                <div className="flex items-center gap-3">
                  <Banknote className="text-accent size-5 shrink-0" aria-hidden />
                  <div>
                    <p className="text-lg font-semibold">{fmtLocal(plan.cashLocal)}</p>
                    <p className="text-muted text-xs">
                      in cash is about right{foreign && rate ? ` (≈ ${fmt(plan.cashHome)})` : ""}, around {Math.round(plan.cashShare * 100)}% of your spending
                    </p>
                  </div>
                </div>
                {plan.cashHaveLocal > 0 ? (
                  <div className="border-border mt-3 flex items-center justify-between gap-3 border-t pt-3 text-sm">
                    <span>
                      <Check className="text-accent mr-1 inline size-4" aria-hidden />
                      You have {fmtLocal(plan.cashHaveLocal)}
                    </span>
                    {plan.cashToGet > 0 ? (
                      <span className="text-warn font-medium">Get about {fmtLocal(plan.cashToGet)} more</span>
                    ) : (
                      <span className="text-ok font-medium">That&apos;s enough cash</span>
                    )}
                  </div>
                ) : null}
              </div>
              <div className="bg-surface-2 flex items-center gap-3 rounded-xl p-3">
                <CreditCard className="text-accent size-5 shrink-0" aria-hidden />
                <div>
                  <p className="text-lg font-semibold">{fmtLocal(plan.cardLocal)}</p>
                  <p className="text-muted text-xs">
                    on {account ? `your ${account.name} card` : "card"} over the trip, ≈ {fmtLocal(plan.cardLocal / plan.days)} a day
                  </p>
                </div>
              </div>
            </div>
            <ActionForm action={setTripCash} resetOnSuccess={false} className="mt-4 grid gap-2">
              <input type="hidden" name="id" value={trip.id} />
              <p className="text-sm font-medium">Cash you already have</p>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  name="local"
                  inputMode="decimal"
                  defaultValue={trip.cash_have_local ?? ""}
                  placeholder={`${trip.currency} amount`}
                  aria-label={`Cash you have in ${trip.currency}`}
                />
                {foreign ? (
                  <Input
                    name="cost"
                    inputMode="decimal"
                    defaultValue={trip.cash_have_cents != null ? centsToInput(trip.cash_have_cents, prefs.currency) : ""}
                    placeholder={`Cost in ${prefs.currency} (optional)`}
                    aria-label={`What it cost in ${prefs.currency}`}
                  />
                ) : (
                  <input type="hidden" name="cost" value="" />
                )}
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="text-muted text-xs">Counts as already paid.{foreign ? " Leave the cost blank to use today's rate." : ""}</p>
                <SubmitButton size="sm" variant="secondary">
                  Save
                </SubmitButton>
              </div>
            </ActionForm>
            <ul className="mt-4 grid gap-2">
              {[...(dest?.tips ?? []), ...GENERAL_TIPS].map((t) => (
                <li key={t} className="text-muted flex gap-2 text-sm">
                  <Lightbulb className="text-warn mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </Card>

          {/* ---- Exchange rate ---- */}
          {foreign ? (
            <Card>
              <CardTitle>Exchange rate</CardTitle>
              {rate ? (
                <p className="text-lg font-semibold">
                  1 {prefs.currency} ={" "}
                  {new Intl.NumberFormat(prefs.locale, { style: "currency", currency: trip.currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: 4 }).format(rate)}
                </p>
              ) : (
                <p className="text-warn text-sm">No rate yet. Set one below.</p>
              )}
              <p className="text-muted mt-1 text-xs">
                {trip.fx_rate
                  ? "Your own rate (set in Trip settings)."
                  : liveRate
                    ? `Live rate from the European Central Bank, ${liveRate.date ? formatDate(liveRate.date, prefs.locale) : "today"}. Card and cash rates are usually a little worse.`
                    : ""}
              </p>
            </Card>
          ) : null}

          {/* ---- Settings ---- */}
          <Disclosure summary="Trip settings">
            <ActionForm action={updateTrip} resetOnSuccess={false} className="grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="id" value={trip.id} />
              <input type="hidden" name="style" value={trip.style} />
              <Field label="Trip name" className="sm:col-span-2">
                <Input name="name" required maxLength={80} defaultValue={trip.name} />
              </Field>
              <Field label="Leaving">
                <DatePicker name="start_date" required defaultValue={trip.start_date} />
              </Field>
              <Field label="Coming home">
                <DatePicker name="end_date" required defaultValue={trip.end_date} />
              </Field>
              <Field label="Travellers">
                <Input name="travellers" type="number" min={1} max={20} defaultValue={trip.travellers} required />
              </Field>
              <Field label="Buffer %" hint="Extra for surprises">
                <Input name="buffer" type="number" min={0} max={100} defaultValue={Math.round(trip.buffer * 100)} />
              </Field>
              {DAILY_KEYS.map((k) => (
                <Field key={k} label={`${DAILY_LABELS[k]} / day (${trip.currency})`}>
                  <Input name={`daily_${k}`} inputMode="decimal" defaultValue={plan.daily[k] || ""} placeholder="0" />
                </Field>
              ))}
              <Field label="Cash %" hint="Share of spending in cash">
                <Input
                  name="cash_share"
                  type="number"
                  min={0}
                  max={100}
                  defaultValue={trip.cash_share == null ? "" : Math.round(trip.cash_share * 100)}
                  placeholder={String(Math.round(plan.cashShare * 100))}
                />
              </Field>
              {foreign ? (
                <Field label={`Own rate (${trip.currency} per 1 ${prefs.currency})`} hint="Leave blank for the live rate">
                  <Input name="fx_rate" inputMode="decimal" defaultValue={trip.fx_rate ?? ""} placeholder={liveRate ? String(liveRate.rate) : ""} />
                </Field>
              ) : null}
              <Field label="Notes" className="sm:col-span-2">
                <Textarea name="notes" maxLength={2000} defaultValue={trip.notes ?? ""} placeholder="Booking refs, ideas, things to sort…" />
              </Field>
              <div className="sm:col-span-2">
                <SubmitButton size="sm">Save trip</SubmitButton>
              </div>
            </ActionForm>
          </Disclosure>
        </div>
      </div>
    </>
  )
}

function Stat({ label, sub, tone, children }: { label: string; sub: string; tone?: "ok"; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <p className="text-muted text-xs font-medium uppercase">{label}</p>
      <p className={cn("mt-1 text-2xl font-semibold", tone === "ok" && "text-ok")}>{children}</p>
      <p className="text-muted mt-0.5 text-xs">{sub}</p>
    </Card>
  )
}

/** How a chosen daily allowance compares with a typical day there. */
function compare(ratio: number, what: string, typical: string) {
  if (ratio >= 1.15) return `That's more than a typical ${what} (${typical}), so there's room for extras.`
  if (ratio >= 0.9) return `That's right around a typical ${what} (${typical}).`
  if (ratio >= 0.6) return `That's tighter than a typical ${what} (${typical}). Mix in some cheaper meals and walking days.`
  return `That's well under a typical ${what} (${typical}). Plan on budget-style food, transport and free sights.`
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", strong ? "font-semibold" : "text-muted")}>
      <span>{label}</span>
      <span className="tabular text-fg">{value}</span>
    </div>
  )
}
