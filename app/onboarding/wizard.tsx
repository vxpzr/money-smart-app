"use client"

import { DatePicker } from "@/components/date-picker"
import { ArrowLeft, ArrowRight, Check, Plus, ShieldCheck, X } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { AnimatedMoney, AnimatePresence, AutoHeight, EASE_OUT, motion, SPRING } from "@/components/motion"
import { Button, Card, Field, Input, Select } from "@/components/ui"
import { completeOnboarding } from "@/lib/actions/onboarding"
import { formatDate } from "@/lib/dates"
import { formatMoney, parseMoney } from "@/lib/money"
import { PAYS_FOR_ESTIMATE } from "@/lib/pay"
import {
  ageFrom,
  BILL_PRESETS,
  COUNTRIES,
  DEBT_TYPES,
  REMINDER_OPTIONS,
  EMERGENCY_MONTHS,
  EMPLOYMENT,
  HOUSING,
  PRIORITIES,
  RELATIONSHIP,
  VARIABLE_PAY_EMPLOYMENT,
  type OnboardingPayload,
} from "@/lib/onboarding"
import { FREQUENCIES, FREQUENCY_LABELS, monthlyEquivalent, type Frequency } from "@/lib/recurrence"
import { cn } from "@/lib/utils"

type Income = {
  key: string
  name: string
  /** Fixed salary, or base pay that can go up with extra hours / overtime. */
  varies: boolean
  /** Pay is too unpredictable to estimate: log each pay on the dashboard instead. */
  logEach: boolean
  amount: string
  typical: string
  frequency: Frequency
  next_due: string
}
type Acct = {
  key: string
  name: string
  type: "everyday" | "savings" | "cash" | "investment"
  balance: string
}
type Debt = {
  key: string
  name: string
  type: "credit" | "bnpl" | "loan" | "hecs"
  balance: string
  rate: string
  min: string
}
type Bill = {
  key: string
  name: string
  kind: "subscription" | "bill"
  category: string
  amount: string
  frequency: Frequency
  interval: string
  next_due: string
  sinking: boolean
}
type Goal = { key: string; name: string; target: string; date: string }

const STEPS = ["About you", "Your situation", "Income", "Accounts", "Debts", "Bills & subscriptions", "Goals", "Review"] as const
const key = () => crypto.randomUUID()

export function Wizard({ today }: { today: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const go = (n: number) => {
    setDir(n >= step ? 1 : -1)
    setStep(n)
  }
  const [error, setError] = useState<string | null>(null)

  // About you
  const [name, setName] = useState("")
  const [dob, setDob] = useState("")
  const [country, setCountry] = useState("AU")
  const preset = COUNTRIES.find((c) => c.code === country)
  const [region, setRegion] = useState(COUNTRIES[0]!.regions[0]!.name)
  const [customCurrency, setCustomCurrency] = useState("USD")
  const [customTz, setCustomTz] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone)
  const currency = preset?.currency ?? customCurrency.toUpperCase()
  const locale = preset?.locale ?? (typeof navigator !== "undefined" ? navigator.language : "en")
  const timezone = preset ? (preset.regions.find((r) => r.name === region) ?? preset.regions[0]!).tz : customTz
  const prefs = {
    currency: /^[A-Z]{3}$/.test(currency) ? currency : "USD",
    locale,
  }

  // Situation
  const [relationship, setRelationship] = useState("")
  const [dependants, setDependants] = useState("0")
  const [employment, setEmployment] = useState("")
  const [housing, setHousing] = useState("")
  const [housingAmount, setHousingAmount] = useState("")
  const [housingFreq, setHousingFreq] = useState<Frequency>("monthly")
  const [housingDue, setHousingDue] = useState(today)

  // Money
  const [incomes, setIncomes] = useState<Income[]>([
    {
      key: key(),
      name: "Salary",
      varies: false,
      logEach: false,
      amount: "",
      typical: "",
      frequency: "fortnightly",
      next_due: today,
    },
  ])
  const [accounts, setAccounts] = useState<Acct[]>([
    { key: key(), name: "Everyday", type: "everyday", balance: "" },
    { key: key(), name: "Savings", type: "savings", balance: "" },
  ])
  const [superBalance, setSuperBalance] = useState("")
  const [debts, setDebts] = useState<Debt[]>([])
  const [gross, setGross] = useState("")
  const [remindDays, setRemindDays] = useState("3")
  const [bills, setBills] = useState<Bill[]>([])
  const [priorities, setPriorities] = useState<string[]>([])
  const [emergency, setEmergency] = useState(true)
  const [goals, setGoals] = useState<Goal[]>([])

  const money = (s: string) => parseMoney(s, prefs.currency)
  const fmt = (c: number) => formatMoney(c, prefs)
  const retirementName = country === "AU" ? "Superannuation" : country === "NZ" ? "KiwiSaver" : country === "US" ? "401(k) / IRA" : "Retirement savings"

  const monthlyIncome = incomes.reduce(
    (s, i) =>
      s +
      monthlyEquivalent(i.logEach ? 0 : Math.max(0, money(i.amount) ?? 0), {
        frequency: i.frequency,
        interval_months: 1,
      }),
    0,
  )
  const monthlyTypical = incomes.reduce(
    (s, i) =>
      s +
      monthlyEquivalent(i.logEach ? 0 : Math.max(0, (i.varies && i.typical.trim() ? money(i.typical) : null) ?? money(i.amount) ?? 0), {
        frequency: i.frequency,
        interval_months: 1,
      }),
    0,
  )
  const housingMonthly =
    housing === "renting" || housing === "mortgage" || housing === "family"
      ? monthlyEquivalent(Math.max(0, money(housingAmount) ?? 0), {
          frequency: housingFreq,
          interval_months: 1,
        })
      : 0
  const billsMonthly = bills.reduce(
    (s, b) =>
      s +
      monthlyEquivalent(Math.max(0, money(b.amount) ?? 0), {
        frequency: b.frequency,
        interval_months: Number(b.interval) || 1,
      }),
    0,
  )
  const debtMin = debts.reduce((s, d) => s + Math.max(0, money(d.min) ?? 0), 0)
  const essentials = housingMonthly + billsMonthly + debtMin
  const emergencyTarget = Math.max(100_00, Math.round((essentials * EMERGENCY_MONTHS) / 100_00) * 100_00)

  const age = ageFrom(dob, today)

  // ---- Validation per step ----------------------------------------------------------------
  function check(s: number): string | null {
    const bad = (v: string, allowEmpty = true, allowNegative = false) => {
      if (!v.trim()) return !allowEmpty
      const c = money(v)
      return c === null || (!allowNegative && c < 0)
    }
    if (s === 0) {
      if (dob && (age === null || age < 10 || age > 120)) return "Check your date of birth."
      if (!preset && !/^[A-Za-z]{3}$/.test(customCurrency)) return "Enter a 3-letter currency code, e.g. EUR."
    }
    if (s === 1 && ["renting", "mortgage", "family"].includes(housing) && bad(housingAmount)) return "Check the housing amount."
    if (s === 2)
      for (const i of incomes) {
        if (i.logEach) continue
        if (!i.name.trim() || bad(i.amount, false)) return `Enter ${i.varies ? "your base pay" : "an amount"} for "${i.name || "income"}", or remove it.`
        if (i.varies && i.typical.trim() && (bad(i.typical, false) || (money(i.typical) ?? 0) < (money(i.amount) ?? 0)))
          return `Your usual pay for "${i.name}" should be at least your base pay.`
      }
    if (s === 3) {
      if (!accounts.length) return "Add at least one account."
      for (const a of accounts) if (!a.name.trim() || bad(a.balance, true, true)) return `Check the balance for "${a.name || "account"}".`
      if (bad(superBalance)) return `Check the ${retirementName} balance.`
    }
    if (s === 4)
      for (const d of debts)
        if (!d.name.trim() || bad(d.balance, false) || bad(d.min) || (d.rate && !(Number(d.rate) >= 0 && Number(d.rate) <= 100)))
          return `Check the details for "${d.name || "debt"}".`
    if (s === 5) for (const b of bills) if (!b.name.trim() || bad(b.amount, false)) return `Enter an amount for "${b.name || "bill"}", or untick it.`
    if (s === 6) for (const g of goals) if (!g.name.trim() || bad(g.target, false)) return `Check the target for "${g.name || "goal"}".`
    return null
  }

  function next() {
    const problem = check(step)
    setError(problem)
    if (!problem) {
      if (step === 1 && VARIABLE_PAY_EMPLOYMENT.includes(employment))
        setIncomes((l) => l.map((i) => (i.amount === "" && !i.varies ? { ...i, varies: true, name: i.name === "Salary" ? "Wages" : i.name } : i)))
      go(Math.min(STEPS.length - 1, step + 1))
      window.scrollTo({ top: 0 })
    }
  }

  // ---- Build payload ----------------------------------------------------------------------
  const payload = ((): OnboardingPayload => {
    const c = (s: string) => money(s) ?? 0
    const accountRows: OnboardingPayload["accounts"] = [
      ...accounts.map((a, i) => ({
        name: a.name.trim(),
        type: a.type,
        balance_cents: c(a.balance),
        interest_rate: null,
        min_repayment_cents: null,
        sort_order: i,
      })),
      ...(c(superBalance) > 0
        ? [
            {
              name: retirementName,
              type: "super" as const,
              balance_cents: c(superBalance),
              interest_rate: null,
              min_repayment_cents: null,
              sort_order: 100,
            },
          ]
        : []),
      ...debts.map((d, i) => ({
        name: d.name.trim(),
        type: d.type,
        balance_cents: -Math.abs(c(d.balance)),
        interest_rate: d.rate ? Number(d.rate) : null,
        min_repayment_cents: d.min ? c(d.min) : null,
        sort_order: 200 + i,
      })),
    ]
    const recurring: OnboardingPayload["recurring"] = [
      ...incomes
        .filter((i) => !i.logEach && c(i.amount) > 0)
        .map((i) => ({
          name: i.name.trim(),
          kind: "income" as const,
          category: "Salary",
          amount_cents: c(i.amount),
          typical_cents: i.varies && i.typical.trim() && c(i.typical) > c(i.amount) ? c(i.typical) : null,
          frequency: i.frequency,
          interval_months: 1,
          next_due: i.next_due,
          sinking_fund: false,
        })),
      ...(housingMonthly > 0
        ? [
            {
              name: housing === "mortgage" ? "Mortgage" : housing === "family" ? "Board" : "Rent",
              kind: "bill" as const,
              category: "Rent / Mortgage",
              amount_cents: c(housingAmount),
              frequency: housingFreq,
              interval_months: 1,
              next_due: housingDue,
              sinking_fund: false,
            },
          ]
        : []),
      ...bills
        .filter((b) => c(b.amount) > 0)
        .map((b) => ({
          name: b.name.trim(),
          kind: b.kind,
          category: b.category,
          amount_cents: c(b.amount),
          frequency: b.frequency,
          interval_months: Number(b.interval) || 1,
          next_due: b.next_due,
          sinking_fund: b.sinking,
        })),
    ]
    const goalRows: OnboardingPayload["goals"] = [
      ...(emergency
        ? [
            {
              name: "Emergency fund",
              kind: "emergency" as const,
              target_cents: emergencyTarget,
              target_date: "",
              color: "#f59e0b",
            },
          ]
        : []),
      ...goals.map((g) => ({
        name: g.name.trim(),
        target_cents: c(g.target),
        target_date: g.date,
        color: "#10b981",
      })),
    ]
    return {
      display_name: name.trim(),
      date_of_birth: dob,
      country: preset?.code ?? "ZZ",
      region: preset ? region : "",
      currency: prefs.currency,
      locale,
      timezone,
      relationship,
      dependants: Math.max(0, Math.min(20, Number(dependants) || 0)),
      employment,
      housing,
      irregular_income: incomes.some((i) => i.varies || i.logEach),
      priorities,
      annual_income_cents: c(gross) > 0 ? c(gross) : null,
      reminder_days: Number(remindDays),
      accounts: accountRows,
      recurring,
      goals: goalRows,
    }
  })()

  function finish() {
    for (let s = 0; s < STEPS.length - 1; s++) {
      const problem = check(s)
      if (problem) {
        go(s)
        setError(problem)
        return
      }
    }
    start(async () => {
      const res = await completeOnboarding(payload)
      if (!res.ok) {
        setError(res.error)
        return
      }
      toast.success("You're all set up")
      router.replace("/dashboard")
      router.refresh()
    })
  }

  // ---- List helpers -----------------------------------------------------------------------
  function update<T extends { key: string }>(set: React.Dispatch<React.SetStateAction<T[]>>, k: string, patch: Partial<T>) {
    set((list) => list.map((x) => (x.key === k ? { ...x, ...patch } : x)))
  }
  function removeFrom<T extends { key: string }>(set: React.Dispatch<React.SetStateAction<T[]>>, k: string) {
    set((list) => list.filter((x) => x.key !== k))
  }
  function togglePreset(p: (typeof BILL_PRESETS)[number]) {
    setBills((list) =>
      list.some((b) => b.name === p.name)
        ? list.filter((b) => b.name !== p.name)
        : [
            ...list,
            {
              key: key(),
              name: p.name,
              kind: p.kind,
              category: p.category,
              amount: "",
              frequency: p.frequency,
              interval: "1",
              next_due: today,
              sinking: !!p.sinking,
            },
          ],
    )
  }

  const groups = [...new Set(BILL_PRESETS.map((p) => p.group))]

  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-8">
      <div className="mb-6 flex items-center gap-2 text-sm font-semibold">
        <span className="bg-accent text-accent-fg grid size-8 place-items-center rounded-lg">
          <ShieldCheck className="size-4" aria-hidden />
        </span>
        Money Smart
      </div>
      <div className="mb-2 flex items-baseline justify-between gap-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.h1
            key={step}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="text-2xl font-semibold tracking-tight"
          >
            {STEPS[step]}
          </motion.h1>
        </AnimatePresence>
        <span className="text-muted text-sm">
          Step {step + 1} of {STEPS.length}
        </span>
      </div>
      <div className="bg-surface-2 h-1.5 overflow-hidden rounded-full" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={STEPS.length}>
        <motion.div className="bg-accent h-full rounded-full" initial={false} animate={{ width: `${((step + 1) / STEPS.length) * 100}%` }} transition={SPRING} />
      </div>
      <motion.p key={`d${step}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35, delay: 0.05 }} className="text-muted mt-3 mb-6 text-sm">
        {step === 0 && "A few basics so everything shows in your currency, time and stage of life. Only you can ever see this."}
        {step === 1 && "This helps us suggest sensible budgets and goals. Skip anything you'd rather not say."}
        {step === 2 && "Your take-home pay (after tax). Add every regular source: wages, Centrelink, rent from a housemate, side hustle."}
        {step === 3 && "Roughly what's in each account right now. You can import real transactions afterwards."}
        {step === 4 && "Money you owe. We'll show it against your savings so you see your true position. Skip if you have none."}
        {step === 5 &&
          "Tick everything you pay, then fill in the amount and when it's next due. Big yearly bills get a sinking fund, so you save a little each month and they never sting."}
        {step === 6 && "What do you want Money Smart to help with most?"}
        {step === 7 && "Check everything looks right. You can change any of it later."}
      </motion.p>

      <Card className="grid gap-5">
        <AutoHeight className="-m-2">
          <AnimatePresence mode="wait" initial={false} custom={dir}>
            <motion.div
              key={step}
              custom={dir}
              variants={{
                enter: (d: number) => ({ opacity: 0, x: d * 36 }),
                center: { opacity: 1, x: 0 },
                exit: (d: number) => ({ opacity: 0, x: d * -36 }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.28, ease: EASE_OUT }}
              className="grid gap-5 p-2"
            >
              {step === 0 ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="What should we call you?">
                    <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus placeholder="First name" />
                  </Field>
                  <Field label="Date of birth" hint={age !== null && age >= 0 ? `You're ${age}.` : "Used for age-based tips like super and retirement."}>
                    <DatePicker
                      locale={locale}
                      startView="years"
                      openTo={`${Number(today.slice(0, 4)) - 30}${today.slice(4)}`}
                      placeholder="dd-mm-yyyy"
                      value={dob}
                      max={today}
                      onChange={(e) => setDob(e)}
                    />
                  </Field>
                  <Field label="Country">
                    <Select
                      value={country}
                      onChange={(e) => {
                        setCountry(e.target.value)
                        setRegion(COUNTRIES.find((c) => c.code === e.target.value)?.regions[0]?.name ?? "")
                      }}
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name}
                        </option>
                      ))}
                      <option value="OTHER">Somewhere else</option>
                    </Select>
                  </Field>
                  {preset ? (
                    preset.regions.length > 1 ? (
                      <Field label={country === "AU" ? "State / territory" : "Time zone"}>
                        <Select value={region} onChange={(e) => setRegion(e.target.value)}>
                          {preset.regions.map((r) => (
                            <option key={r.name}>{r.name}</option>
                          ))}
                        </Select>
                      </Field>
                    ) : (
                      <Field label="Currency">
                        <Input value={preset.currency} disabled />
                      </Field>
                    )
                  ) : (
                    <>
                      <Field label="Currency code" hint="3 letters, e.g. EUR, JPY">
                        <Input value={customCurrency} onChange={(e) => setCustomCurrency(e.target.value.toUpperCase())} maxLength={3} />
                      </Field>
                      <Field label="Time zone" hint="e.g. Europe/Berlin">
                        <Input value={customTz} onChange={(e) => setCustomTz(e.target.value)} maxLength={64} />
                      </Field>
                    </>
                  )}
                  <p className="text-muted text-xs sm:col-span-2">
                    Amounts will show like {formatMoney(123456, prefs)}. Dates will show like {formatDate(today, locale)} (today, in {timezone}).
                  </p>
                </div>
              ) : null}

              {step === 1 ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Relationship">
                    <Select value={relationship} onChange={(e) => setRelationship(e.target.value)}>
                      <option value="">—</option>
                      {RELATIONSHIP.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Kids or other dependants">
                    <Input type="number" min={0} max={20} value={dependants} onChange={(e) => setDependants(e.target.value)} />
                  </Field>
                  <Field label="Work">
                    <Select value={employment} onChange={(e) => setEmployment(e.target.value)}>
                      <option value="">—</option>
                      {EMPLOYMENT.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Where you live">
                    <Select value={housing} onChange={(e) => setHousing(e.target.value)}>
                      <option value="">—</option>
                      {HOUSING.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {["renting", "mortgage", "family"].includes(housing) ? (
                    <>
                      <Field label={housing === "mortgage" ? "Mortgage repayment" : housing === "family" ? "Board you pay" : "Rent"}>
                        <Input inputMode="decimal" placeholder="0.00" value={housingAmount} onChange={(e) => setHousingAmount(e.target.value)} />
                      </Field>
                      <div className="grid grid-cols-2 gap-3">
                        <Field label="How often">
                          <FreqSelect value={housingFreq} onChange={setHousingFreq} />
                        </Field>
                        <Field label="Next due">
                          <DatePicker locale={locale} value={housingDue} onChange={(e) => setHousingDue(e)} />
                        </Field>
                      </div>
                    </>
                  ) : null}
                </div>
              ) : null}

              {step === 2 ? (
                <>
                  <AnimatePresence initial={false}>
                    {incomes.map((i) => (
                      <Row key={i.key} onRemove={incomes.length > 0 ? () => removeFrom(setIncomes, i.key) : undefined}>
                        <div className="col-span-full">
                          <PayType
                            id={i.key}
                            mode={i.logEach ? "log" : i.varies ? "varies" : "fixed"}
                            onChange={(mode) => update(setIncomes, i.key, { varies: mode === "varies", logEach: mode === "log" })}
                          />
                        </div>
                        {i.logEach ? (
                          <motion.p
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.25, ease: EASE_OUT }}
                            className="text-muted col-span-full text-sm"
                          >
                            No problem. Skip the numbers for now. After setup, use <span className="text-fg font-medium">Log a pay</span> on your dashboard each time you get paid.
                            After {PAYS_FOR_ESTIMATE} pays we&apos;ll work out your real average and monthly income.
                          </motion.p>
                        ) : (
                          <>
                            <Field label="Source">
                              <Input
                                value={i.name}
                                onChange={(e) =>
                                  update(setIncomes, i.key, {
                                    name: e.target.value,
                                  })
                                }
                                maxLength={80}
                              />
                            </Field>
                            <Field label={i.varies ? "Base pay (after tax)" : "Amount (after tax)"} hint={i.varies ? "A normal pay with no extra shifts" : undefined}>
                              <Input
                                inputMode="decimal"
                                placeholder="0.00"
                                value={i.amount}
                                onChange={(e) =>
                                  update(setIncomes, i.key, {
                                    amount: e.target.value,
                                  })
                                }
                              />
                            </Field>
                            {i.varies ? (
                              <motion.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, ease: EASE_OUT }}>
                                <Field label="Usually, with extra hours" hint="Optional: a typical pay when you pick up more">
                                  <Input inputMode="decimal" placeholder="0.00" value={i.typical} onChange={(e) => update(setIncomes, i.key, { typical: e.target.value })} />
                                </Field>
                              </motion.div>
                            ) : null}
                            <Field label="How often">
                              <FreqSelect value={i.frequency} onChange={(f) => update(setIncomes, i.key, { frequency: f })} />
                            </Field>
                            <Field label="Next payday">
                              <DatePicker
                                locale={locale}
                                value={i.next_due}
                                onChange={(e) =>
                                  update(setIncomes, i.key, {
                                    next_due: e,
                                  })
                                }
                              />
                            </Field>
                          </>
                        )}
                      </Row>
                    ))}
                  </AnimatePresence>
                  <AddButton
                    onClick={() =>
                      setIncomes((l) => [
                        ...l,
                        {
                          key: key(),
                          name: "",
                          varies: VARIABLE_PAY_EMPLOYMENT.includes(employment),
                          logEach: false,
                          amount: "",
                          typical: "",
                          frequency: "monthly",
                          next_due: today,
                        },
                      ])
                    }
                  >
                    Add income
                  </AddButton>
                  {monthlyIncome > 0 ? (
                    <motion.p layout className="text-muted text-sm">
                      {monthlyTypical > monthlyIncome ? (
                        <>
                          That&apos;s at least <span className="text-fg font-medium">{fmt(monthlyIncome)}</span> a month, and around{" "}
                          <span className="text-fg font-medium">{fmt(monthlyTypical)}</span> in a usual month. We&apos;ll plan your budget on the guaranteed amount, so extra shifts
                          are a bonus you can put towards goals.
                        </>
                      ) : (
                        <>That&apos;s about {fmt(monthlyIncome)} a month.</>
                      )}
                    </motion.p>
                  ) : null}
                  <Field
                    label="Income per year, before tax (optional)"
                    hint="From your payslip or last tax return. Used for tax time, HECS and pay day estimates. Leave it blank and we'll estimate it from your pays."
                  >
                    <Input inputMode="decimal" placeholder="e.g. 65,000" value={gross} onChange={(e) => setGross(e.target.value)} className="sm:max-w-xs" />
                  </Field>
                </>
              ) : null}

              {step === 3 ? (
                <>
                  <AnimatePresence initial={false}>
                    {accounts.map((a) => (
                      <Row key={a.key} onRemove={accounts.length > 1 ? () => removeFrom(setAccounts, a.key) : undefined}>
                        <Field label="Account name">
                          <Input
                            value={a.name}
                            onChange={(e) =>
                              update(setAccounts, a.key, {
                                name: e.target.value,
                              })
                            }
                            maxLength={80}
                            placeholder="e.g. CommBank Smart Access"
                          />
                        </Field>
                        <Field label="Type">
                          <Select
                            value={a.type}
                            onChange={(e) =>
                              update(setAccounts, a.key, {
                                type: e.target.value as Acct["type"],
                              })
                            }
                          >
                            <option value="everyday">Everyday / transaction</option>
                            <option value="savings">Savings</option>
                            <option value="cash">Cash</option>
                            <option value="investment">Investments / shares</option>
                          </Select>
                        </Field>
                        <Field label="Balance now">
                          <Input
                            inputMode="decimal"
                            placeholder="0.00"
                            value={a.balance}
                            onChange={(e) =>
                              update(setAccounts, a.key, {
                                balance: e.target.value,
                              })
                            }
                          />
                        </Field>
                      </Row>
                    ))}
                  </AnimatePresence>
                  <AddButton onClick={() => setAccounts((l) => [...l, { key: key(), name: "", type: "savings", balance: "" }])}>Add account</AddButton>
                  <Field label={`${retirementName} balance (optional)`} hint="Check your fund's app. Tracked separately, not counted as spendable.">
                    <Input inputMode="decimal" placeholder="0.00" value={superBalance} onChange={(e) => setSuperBalance(e.target.value)} className="sm:max-w-xs" />
                  </Field>
                </>
              ) : null}

              {step === 4 ? (
                <>
                  {debts.length === 0 ? <p className="text-muted text-sm">No debts? Great. Skip ahead.</p> : null}
                  <AnimatePresence initial={false}>
                    {debts.map((d) => (
                      <Row key={d.key} onRemove={() => removeFrom(setDebts, d.key)}>
                        <Field label="Name">
                          <Input value={d.name} onChange={(e) => update(setDebts, d.key, { name: e.target.value })} maxLength={80} placeholder="e.g. Amex, HECS" />
                        </Field>
                        <Field label="Type">
                          <Select
                            value={d.type}
                            onChange={(e) =>
                              update(setDebts, d.key, {
                                type: e.target.value as Debt["type"],
                              })
                            }
                          >
                            {DEBT_TYPES.map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <Field label="Owing">
                          <Input
                            inputMode="decimal"
                            placeholder="0.00"
                            value={d.balance}
                            onChange={(e) =>
                              update(setDebts, d.key, {
                                balance: e.target.value,
                              })
                            }
                          />
                        </Field>
                        <Field
                          label={d.type === "hecs" ? "Indexation %" : "Interest % a year"}
                          hint={d.type === "hecs" ? "Last year's rate is a good guess (about 3%)" : undefined}
                        >
                          <Input
                            inputMode="decimal"
                            placeholder={d.type === "hecs" ? "3" : d.type === "bnpl" ? "0" : "e.g. 20.99"}
                            value={d.rate}
                            onChange={(e) => update(setDebts, d.key, { rate: e.target.value })}
                          />
                        </Field>
                        <Field
                          label={d.type === "hecs" ? "Extra a month (optional)" : "Repayment a month"}
                          hint={d.type === "hecs" ? "HECS comes out through tax. Only add voluntary payments." : "What you pay, at least the minimum"}
                        >
                          <Input inputMode="decimal" placeholder="0.00" value={d.min} onChange={(e) => update(setDebts, d.key, { min: e.target.value })} />
                        </Field>
                      </Row>
                    ))}
                  </AnimatePresence>
                  <AddButton
                    onClick={() =>
                      setDebts((l) => [
                        ...l,
                        {
                          key: key(),
                          name: "",
                          type: "credit",
                          balance: "",
                          rate: "",
                          min: "",
                        },
                      ])
                    }
                  >
                    Add a debt
                  </AddButton>
                </>
              ) : null}

              {step === 5 ? (
                <>
                  {groups.map((g) => (
                    <div key={g}>
                      <h2 className="text-muted mb-2 text-xs font-semibold uppercase">{g}</h2>
                      <div className="flex flex-wrap gap-2">
                        {BILL_PRESETS.filter((p) => p.group === g).map((p) => {
                          const on = bills.some((b) => b.name === p.name)
                          return (
                            <motion.button
                              key={p.name}
                              whileTap={{ scale: 0.94 }}
                              layout
                              type="button"
                              onClick={() => togglePreset(p)}
                              aria-pressed={on}
                              className={cn(
                                "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors",
                                on ? "border-accent bg-accent/15" : "border-border hover:bg-surface-2",
                              )}
                            >
                              {on ? <Check className="animate-pop text-accent size-3.5" aria-hidden /> : null}
                              {p.name}
                            </motion.button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                  {bills.length ? (
                    <div className="border-border grid gap-3 border-t pt-5">
                      <h2 className="text-sm font-semibold">Amounts & due dates</h2>
                      <AnimatePresence initial={false}>
                        {bills.map((b) => (
                          <Row key={b.key} onRemove={() => removeFrom(setBills, b.key)}>
                            <Field label="Name">
                              <Input
                                value={b.name}
                                onChange={(e) =>
                                  update(setBills, b.key, {
                                    name: e.target.value,
                                  })
                                }
                                maxLength={80}
                              />
                            </Field>
                            <Field label="Amount">
                              <Input
                                inputMode="decimal"
                                placeholder="0.00"
                                value={b.amount}
                                onChange={(e) =>
                                  update(setBills, b.key, {
                                    amount: e.target.value,
                                  })
                                }
                              />
                            </Field>
                            <Field label="How often">
                              <FreqSelect
                                value={b.frequency}
                                onChange={(f) =>
                                  update(setBills, b.key, {
                                    frequency: f,
                                    sinking: f === "yearly" || f === "quarterly" || f === "custom" ? true : b.sinking,
                                  })
                                }
                              />
                            </Field>
                            <Field label="Next due">
                              <DatePicker
                                locale={locale}
                                value={b.next_due}
                                onChange={(e) =>
                                  update(setBills, b.key, {
                                    next_due: e,
                                  })
                                }
                              />
                            </Field>
                            {b.frequency === "custom" ? (
                              <Field label="Every N months">
                                <Input
                                  type="number"
                                  min={1}
                                  max={120}
                                  value={b.interval}
                                  onChange={(e) =>
                                    update(setBills, b.key, {
                                      interval: e.target.value,
                                    })
                                  }
                                />
                              </Field>
                            ) : null}
                            <label className="flex items-center gap-2 self-end pb-2 text-xs">
                              <input
                                type="checkbox"
                                checked={b.sinking}
                                onChange={(e) =>
                                  update(setBills, b.key, {
                                    sinking: e.target.checked,
                                  })
                                }
                              />{" "}
                              Sinking fund
                            </label>
                          </Row>
                        ))}
                      </AnimatePresence>
                    </div>
                  ) : null}
                  <AddButton
                    onClick={() =>
                      setBills((l) => [
                        ...l,
                        {
                          key: key(),
                          name: "",
                          kind: "bill",
                          category: "Other",
                          amount: "",
                          frequency: "monthly",
                          interval: "1",
                          next_due: today,
                          sinking: false,
                        },
                      ])
                    }
                  >
                    Add something else
                  </AddButton>
                  {billsMonthly > 0 ? <p className="text-muted text-sm">These average {fmt(billsMonthly)} a month.</p> : null}
                  <Field label="Remind me about bills" hint="Shown on your dashboard, and as alerts if you add your bills to your phone's calendar">
                    <Select value={remindDays} onChange={(e) => setRemindDays(e.target.value)} className="sm:max-w-xs">
                      {REMINDER_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </>
              ) : null}

              {step === 6 ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    {PRIORITIES.map((p) => {
                      const on = priorities.includes(p.value)
                      return (
                        <motion.button
                          key={p.value}
                          whileTap={{ scale: 0.94 }}
                          layout
                          type="button"
                          aria-pressed={on}
                          onClick={() => setPriorities((l) => (on ? l.filter((x) => x !== p.value) : [...l, p.value]))}
                          className={cn(
                            "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm",
                            on ? "border-accent bg-accent/15" : "border-border hover:bg-surface-2",
                          )}
                        >
                          {on ? <Check className="animate-pop text-accent size-3.5" aria-hidden /> : null}
                          {p.label}
                        </motion.button>
                      )
                    })}
                  </div>
                  <label className="bg-surface-2 flex items-start gap-2 rounded-xl p-4 text-sm">
                    <input type="checkbox" checked={emergency} onChange={(e) => setEmergency(e.target.checked)} className="mt-0.5" />
                    <span>
                      <strong>Create an emergency fund goal of {fmt(emergencyTarget)}</strong>
                      <span className="text-muted block">
                        {EMERGENCY_MONTHS} months of your essentials ({fmt(essentials)}/month for housing, bills and minimum repayments). Covers job loss, car trouble or a surprise
                        bill.
                      </span>
                    </span>
                  </label>
                  <AnimatePresence initial={false}>
                    {goals.map((g) => (
                      <Row key={g.key} onRemove={() => removeFrom(setGoals, g.key)}>
                        <Field label="Goal">
                          <Input value={g.name} onChange={(e) => update(setGoals, g.key, { name: e.target.value })} maxLength={80} placeholder="e.g. Japan trip" />
                        </Field>
                        <Field label="Target">
                          <Input
                            inputMode="decimal"
                            placeholder="0.00"
                            value={g.target}
                            onChange={(e) =>
                              update(setGoals, g.key, {
                                target: e.target.value,
                              })
                            }
                          />
                        </Field>
                        <Field label="By (optional)">
                          <DatePicker locale={locale} value={g.date} min={today} onChange={(e) => update(setGoals, g.key, { date: e })} />
                        </Field>
                      </Row>
                    ))}
                  </AnimatePresence>
                  <AddButton onClick={() => setGoals((l) => [...l, { key: key(), name: "", target: "", date: "" }])}>Add a savings goal</AddButton>
                </>
              ) : null}

              {step === 7 ? (
                <div className="stagger grid gap-4 text-sm">
                  <Summary label="You">
                    {[
                      name || "No name",
                      age !== null ? `${age} years old` : null,
                      COUNTRIES.find((c) => c.code === country)?.name ?? "Other country",
                      `${prefs.currency} · ${timezone}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Summary>
                  <Summary label="Situation">
                    {[
                      RELATIONSHIP.find((r) => r.value === relationship)?.label,
                      Number(dependants) ? `${dependants} dependant${Number(dependants) === 1 ? "" : "s"}` : null,
                      EMPLOYMENT.find((r) => r.value === employment)?.label,
                      HOUSING.find((r) => r.value === housing)?.label,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Not given"}
                  </Summary>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Big
                      label="Income / month"
                      value={<AnimatedMoney cents={monthlyIncome} prefs={prefs} />}
                      sub={
                        incomes.some((i) => i.logEach)
                          ? "+ pays you log on the dashboard"
                          : monthlyTypical > monthlyIncome
                            ? `Guaranteed · usually ~${fmt(monthlyTypical)}`
                            : undefined
                      }
                    />
                    <Big label="Essentials / month" value={<AnimatedMoney cents={essentials} prefs={prefs} />} />
                    <Big
                      label="Left after essentials"
                      value={<AnimatedMoney cents={monthlyIncome - essentials} prefs={prefs} />}
                      tone={monthlyIncome - essentials < 0 ? "danger" : "ok"}
                    />
                  </div>
                  <Summary label="Accounts">
                    {payload.accounts
                      .filter((a) => a.balance_cents >= 0)
                      .map((a) => `${a.name} ${fmt(a.balance_cents)}`)
                      .join(" · ")}
                  </Summary>
                  {debts.length ? <Summary label="Debts">{debts.map((d) => `${d.name} ${fmt(money(d.balance) ?? 0)}`).join(" · ")}</Summary> : null}
                  <Summary label="Recurring">{payload.recurring.length} incomes, bills & subscriptions</Summary>
                  <Summary label="Goals">{payload.goals.length ? payload.goals.map((g) => `${g.name} ${fmt(g.target_cents)}`).join(" · ") : "None yet"}</Summary>
                </div>
              ) : null}
            </motion.div>
          </AnimatePresence>
        </AutoHeight>

        <AnimatePresence>
          {error ? (
            <motion.p
              key={error}
              role="alert"
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: [0, -4, 4, -2, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
              className="text-danger text-sm"
            >
              {error}
            </motion.p>
          ) : null}
        </AnimatePresence>

        <div className="border-border flex items-center justify-between gap-3 border-t pt-5">
          <Button variant="ghost" onClick={() => (setError(null), go(Math.max(0, step - 1)))} disabled={step === 0 || pending}>
            <ArrowLeft aria-hidden /> Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button onClick={next}>
              {[1, 4, 5, 6].includes(step) ? "Next (or skip)" : "Next"} <ArrowRight aria-hidden />
            </Button>
          ) : (
            <Button onClick={finish} disabled={pending}>
              {pending ? "Setting things up…" : "Finish setup"} <Check aria-hidden />
            </Button>
          )}
        </div>
      </Card>
    </main>
  )
}

function FreqSelect({ value, onChange }: { value: Frequency; onChange: (f: Frequency) => void }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value as Frequency)}>
      {FREQUENCIES.map((f) => (
        <option key={f} value={f}>
          {FREQUENCY_LABELS[f]}
        </option>
      ))}
    </Select>
  )
}

function Row({ children, onRemove }: { children: React.ReactNode; onRemove?: () => void }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.18 } }}
      transition={{ duration: 0.3, ease: EASE_OUT }}
      className="border-border relative grid gap-3 rounded-xl border p-4 pr-12 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]"
    >
      {children}
      {onRemove ? (
        <button type="button" onClick={onRemove} className="text-muted hover:bg-surface-2 hover:text-fg absolute top-3 right-3 rounded-md p-1" aria-label="Remove">
          <X className="size-4" />
        </button>
      ) : null}
    </motion.div>
  )
}

function AddButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <Button type="button" variant="secondary" size="sm" onClick={onClick} className="w-fit">
      <Plus aria-hidden /> {children}
    </Button>
  )
}

function Summary({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[8rem_1fr]">
      <span className="text-muted text-xs font-medium uppercase">{label}</span>
      <span>{children}</span>
    </div>
  )
}

function Big({ label, value, tone, sub }: { label: string; value: React.ReactNode; tone?: "ok" | "danger"; sub?: string }) {
  return (
    <div className="bg-surface-2 rounded-xl p-3">
      <p className="text-muted text-xs">{label}</p>
      <p className={cn("tabular text-lg font-semibold", tone === "ok" && "text-ok", tone === "danger" && "text-danger")}>{value}</p>
      {sub ? <p className="text-muted mt-0.5 text-xs">{sub}</p> : null}
    </div>
  )
}

type PayMode = "fixed" | "varies" | "log"

/** Fixed salary, pay that goes up with extra shifts / overtime, or too unpredictable to guess. */
function PayType({ id, mode, onChange }: { id: string; mode: PayMode; onChange: (mode: PayMode) => void }) {
  const options: { value: PayMode; label: string; hint: string }[] = [
    { value: "fixed", label: "Fixed pay", hint: "Salary, same every time" },
    { value: "varies", label: "Varies", hint: "Base + extra shifts / overtime" },
    { value: "log", label: "Not sure", hint: "I'll log each pay as it comes" },
  ]
  return (
    <div className="bg-surface-2 grid gap-1 rounded-xl p-1 sm:grid-cols-3" role="radiogroup" aria-label="Pay type">
      {options.map((o) => {
        const on = mode === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn("relative rounded-lg px-3 py-2 text-left transition-colors", on ? "text-fg" : "text-muted hover:text-fg")}
          >
            {on ? <motion.span layoutId={`pay-type-${id}`} className="bg-surface border-border absolute inset-0 rounded-lg border shadow-sm" transition={SPRING} /> : null}
            <span className="relative block text-sm font-medium">{o.label}</span>
            <span className="text-muted relative block text-xs">{o.hint}</span>
          </button>
        )
      })}
    </div>
  )
}
