import { describe, expect, it } from "vitest"
import { centsToInput, formatMoney, parseMoney } from "@/lib/money"
import { payStats } from "@/lib/pay"
import { dailyFor, planTrip, roundCash } from "@/lib/trips"
import { addMonths, formatDate, isISODate, todayIn } from "@/lib/dates"
import { monthlyEquivalent, nextOccurrence, occurrencesBetween, sinkingFund, type Schedule } from "@/lib/recurrence"
import { guessMapping, hashRows, mapRows, parseDate } from "@/lib/csv"

describe("money", () => {
  it("parses common inputs to cents", () => {
    expect(parseMoney("12")).toBe(1200)
    expect(parseMoney("1,234.5")).toBe(123450)
    expect(parseMoney("$1,234.56")).toBe(123456)
    expect(parseMoney("A$9.99")).toBe(999)
    expect(parseMoney("-45.10")).toBe(-4510)
    expect(parseMoney("$-12")).toBe(-1200)
    expect(parseMoney("(45.00)")).toBe(-4500)
    expect(parseMoney("12.00 DR")).toBe(-1200)
    expect(parseMoney("12.00 CR")).toBe(1200)
    expect(parseMoney("AUD 5")).toBe(500)
    expect(parseMoney(".5")).toBe(50)
    expect(parseMoney("0.1")).toBe(10)
  })

  it("rejects junk", () => {
    for (const bad of ["", "abc", "1.234", "1,23", "--5", "12a", "1.2.3", "5 apples"]) expect(parseMoney(bad), bad).toBeNull()
  })

  it("respects zero-decimal currencies", () => {
    expect(parseMoney("1500", "JPY")).toBe(1500)
    expect(parseMoney("15.5", "JPY")).toBeNull()
  })

  it("formats", () => {
    expect(formatMoney(123456)).toBe("$1,234.56")
    expect(formatMoney(-500)).toBe("-$5.00")
    expect(formatMoney(500, undefined, { signed: true })).toBe("+$5.00")
    expect(centsToInput(-123405)).toBe("-1234.05")
  })
})

describe("dates", () => {
  it("validates ISO dates", () => {
    expect(isISODate("2026-02-29")).toBe(false)
    expect(isISODate("2028-02-29")).toBe(true)
    expect(isISODate("2026-13-01")).toBe(false)
  })
  it("adds months without drifting", () => {
    expect(addMonths("2026-01-31", 1, 31)).toBe("2026-02-28")
    expect(addMonths("2026-02-28", 1, 31)).toBe("2026-03-31")
    expect(addMonths("2026-11-15", 3)).toBe("2027-02-15")
    expect(addMonths("2026-03-31", -1, 31)).toBe("2026-02-28")
  })
  it("formats dates day-first for AU, month-first for US", () => {
    expect(formatDate("2026-12-16", "en-AU")).toBe("16-12-2026")
    expect(formatDate("2026-01-05", "en-GB")).toBe("05-01-2026")
    expect(formatDate("2026-12-16", "en-US")).toBe("12-16-2026")
  })
  it("computes today in a timezone", () => {
    // 2026-12-15T14:30Z is already the 16th in Sydney (UTC+11).
    expect(todayIn("Australia/Sydney", new Date("2026-12-15T14:30:00Z"))).toBe("2026-12-16")
    expect(todayIn("UTC", new Date("2026-12-15T14:30:00Z"))).toBe("2026-12-15")
  })
})

describe("recurrence", () => {
  const monthly: Schedule = { frequency: "monthly", interval_months: 1, anchor_day: 31 }
  const yearly: Schedule = { frequency: "yearly", interval_months: 1, anchor_day: 1 }

  it("advances schedules", () => {
    expect(nextOccurrence("2026-01-31", monthly)).toBe("2026-02-28")
    expect(nextOccurrence("2026-12-16", { frequency: "fortnightly", interval_months: 1, anchor_day: 16 })).toBe("2026-12-30")
    expect(nextOccurrence("2026-07-01", yearly)).toBe("2027-07-01")
    expect(nextOccurrence("2026-01-10", { frequency: "custom", interval_months: 6, anchor_day: 10 })).toBe("2026-07-10")
  })

  it("normalises to monthly", () => {
    expect(monthlyEquivalent(120000, yearly)).toBe(10000)
    expect(monthlyEquivalent(1000, { frequency: "weekly", interval_months: 1 })).toBe(4333)
    expect(monthlyEquivalent(30000, { frequency: "quarterly", interval_months: 1 })).toBe(10000)
  })

  it("lists occurrences in a window", () => {
    expect(occurrencesBetween("2026-12-20", { frequency: "weekly", interval_months: 1, anchor_day: 20 }, "2026-12-16", "2027-01-10")).toEqual([
      "2026-12-20",
      "2026-12-27",
      "2027-01-03",
      "2027-01-10",
    ])
  })

  it("tracks sinking funds", () => {
    // $1,200 rego due 1 Jul 2027; on 1 Jan 2027 half the year has passed.
    const s = sinkingFund(120000, "2027-07-01", yearly, "2027-01-01")
    expect(s.monthly).toBe(10000)
    expect(s.shouldHave).toBeGreaterThan(59000)
    expect(s.shouldHave).toBeLessThan(61000)
    expect(s.daysLeft).toBe(181)
  })
})

describe("csv", () => {
  it("parses dates in several formats", () => {
    expect(parseDate("05/01/2026", "dd/MM/yyyy")).toBe("2026-01-05")
    expect(parseDate("01/05/2026", "MM/dd/yyyy")).toBe("2026-01-05")
    expect(parseDate("2026-01-05", "yyyy-MM-dd")).toBe("2026-01-05")
    expect(parseDate("5 Jan 2026", "dd/MM/yyyy")).toBe("2026-01-05")
    expect(parseDate("05-Jan-26", "dd/MM/yyyy")).toBe("2026-01-05")
    expect(parseDate("31/02/2026", "dd/MM/yyyy")).toBeNull()
  })

  it("maps signed and debit/credit layouts", () => {
    const signed = mapRows(
      [
        ["Date", "Amount", "Description"],
        ["01/12/2026", "-4.50", "COFFEE  CO"],
        ["02/12/2026", "2500.00", "SALARY"],
        ["bad", "1", "x"],
      ],
      { date: 0, amount: 1, description: 2, dateFormat: "dd/MM/yyyy", invertAmounts: false, hasHeader: true },
    )
    expect(signed.parsed.map((r) => r.amount_cents)).toEqual([-450, 250000])
    expect(signed.parsed[0]!.payee).toBe("COFFEE CO")
    expect(signed.errors).toHaveLength(1)

    const split = mapRows(
      [
        ["03/12/2026", "COLES", "52.10", ""],
        ["04/12/2026", "REFUND", "", "10"],
      ],
      {
        date: 0,
        description: 1,
        amount: null,
        debit: 2,
        credit: 3,
        dateFormat: "dd/MM/yyyy",
        invertAmounts: false,
        hasHeader: false,
      },
    )
    expect(split.parsed.map((r) => r.amount_cents)).toEqual([-5210, 1000])
  })

  it("hashes duplicates distinctly but stably", async () => {
    const rows = [
      { occurred_on: "2026-12-01", amount_cents: -450, payee: "Coffee" },
      { occurred_on: "2026-12-01", amount_cents: -450, payee: "Coffee" },
    ]
    const a = await hashRows("acc", rows)
    const b = await hashRows("acc", rows)
    expect(a[0]).not.toBe(a[1])
    expect(a).toEqual(b)
  })

  it("guesses mappings", () => {
    expect(guessMapping(["Date", "Narrative", "Debit Amount", "Credit Amount", "Balance"])).toMatchObject({ date: 0, description: 1, debit: 2, credit: 3 })
    expect(guessMapping(["Transaction Date", "Amount", "Description"])).toMatchObject({ date: 0, amount: 1, description: 2 })
  })
})

describe("onboarding", async () => {
  const { ageFrom, onboardingSchema } = await import("@/lib/onboarding")
  it("computes age around birthdays", () => {
    expect(ageFrom("1998-12-16", "2026-12-16")).toBe(28)
    expect(ageFrom("1998-12-17", "2026-12-16")).toBe(27)
    expect(ageFrom("", "2026-12-16")).toBeNull()
  })
  it("rejects bad payloads", () => {
    const base = {
      display_name: "",
      date_of_birth: "",
      country: "AU",
      region: "",
      currency: "AUD",
      locale: "en-AU",
      timezone: "Australia/Sydney",
      relationship: "",
      dependants: 0,
      employment: "",
      housing: "",
      irregular_income: false,
      priorities: [],
      accounts: [{ name: "Everyday", type: "everyday", balance_cents: 0, interest_rate: null, min_repayment_cents: null, sort_order: 0 }],
      recurring: [],
      goals: [],
    }
    expect(onboardingSchema.safeParse(base).success).toBe(true)
    expect(onboardingSchema.safeParse({ ...base, accounts: [] }).success).toBe(false)
    expect(onboardingSchema.safeParse({ ...base, priorities: ["hack"] }).success).toBe(false)
    expect(
      onboardingSchema.safeParse({
        ...base,
        recurring: [{ name: "x", kind: "bill", category: "", amount_cents: -5, frequency: "monthly", interval_months: 1, next_due: "2026-12-16", sinking_fund: false }],
      }).success,
    ).toBe(false)
  })
})

describe("payStats", () => {
  const pay = (d: string, c: number) => ({ id: d + c, occurred_on: d, amount_cents: c, payee: "" })
  it("needs a few pays before estimating monthly income", () => {
    expect(payStats([]).count).toBe(0)
    const two = payStats([pay("2026-12-01", 135000), pay("2026-12-15", 160000)])
    expect(two.typicalMonthly).toBeNull()
    expect(two.needed).toBe(1)
  })
  it("detects fortnightly pay and gives a cautious plan-on figure", () => {
    const s = payStats([pay("2026-11-03", 140000), pay("2026-11-17", 135000), pay("2026-12-01", 150000), pay("2026-12-15", 165000)])
    expect(s.frequency).toBe("fortnightly")
    expect(s.planOnPay).toBeLessThanOrEqual(s.typicalPay)
    expect(s.planOnPay).toBeGreaterThanOrEqual(135000)
    // ~2.17 fortnightly pays a month
    expect(s.typicalMonthly).toBe(Math.round(s.typicalPay * (365.25 / 12 / 14)))
  })
  it("leaves out one-off big pays and isn't thrown by a late payday", () => {
    const s = payStats([pay("2026-10-20", 135000), pay("2026-11-03", 140000), pay("2026-11-18", 138000), pay("2026-12-01", 600000), pay("2026-12-15", 136000)])
    expect(s.oneOffs).toBe(1)
    expect(s.typicalPay).toBeLessThan(150000)
    expect(s.frequency).toBe("fortnightly")
  })
  it("treats pays a couple of days apart as one pay cycle", () => {
    const s = payStats([pay("2026-10-28", 137047), pay("2026-10-30", 29577), pay("2026-11-11", 144300), pay("2026-11-25", 115446), pay("2026-12-09", 171477)])
    expect(s.count).toBe(4)
    expect(s.lowest).toBe(115446)
    expect(s.frequency).toBe("fortnightly")
  })
  it("weights recent pays more and reports the trend", () => {
    const old = ["2026-09-08", "2026-09-22", "2026-10-06"].map((d) => pay(d, 100000))
    const now = ["2026-10-20", "2026-11-03", "2026-11-17"].map((d) => pay(d, 150000))
    const s = payStats([...old, ...now])
    expect(s.typicalPay).toBeGreaterThan(125000)
    expect(s.trend).toBeCloseTo(0.5)
  })
})

describe("trip planner", () => {
  const trip = {
    start_date: "2027-02-10",
    end_date: "2027-02-23",
    travellers: 1,
    style: "mid" as const,
    destination: "JP",
    currency: "JPY",
    daily: null,
    cash_share: null,
    buffer: 0.1,
  }
  it("uses the destination preset unless overridden", () => {
    expect(dailyFor(trip).food).toBe(6000)
    expect(dailyFor({ ...trip, daily: { food: 4000 } }).food).toBe(4000)
    expect(dailyFor({ ...trip, daily: { food: 4000 } }).transport).toBe(1800)
  })
  it("adds booked costs, daily spending and a buffer, then works out what to save", () => {
    const p = planTrip(
      trip,
      [
        { amount_cents: 90000, paid_cents: 90000 },
        { amount_cents: 150000, paid_cents: 0 },
      ],
      {
        rate: 100,
        homeCurrency: "AUD",
        saved: 50000,
        today: "2026-12-16",
        payGapDays: 14,
      },
    )
    expect(p.days).toBe(14)
    // (6000+1800+3500+2500) yen a day x 14 days at 100 yen/AUD = $1,932
    expect(p.spending).toBe(193200)
    expect(p.buffer).toBe(19320)
    expect(p.total).toBe(90000 + 150000 + 193200 + 19320)
    expect(p.stillToPay).toBe(p.total - 90000)
    expect(p.toSave).toBe(p.stillToPay - 50000)
    expect(p.daysLeft).toBe(56)
    expect(p.perPay).toBe(Math.ceil(p.toSave / 4))
    expect(p.cashLocal).toBeGreaterThanOrEqual(13800 * 14 * 0.4)
  })
  it("counts part-paid costs (deposits) towards what's already paid", () => {
    const p = planTrip(trip, [{ amount_cents: 200000, paid_cents: 50000 }], { rate: 100, homeCurrency: "AUD", saved: 0, today: "2026-12-16" })
    expect(p.paid).toBe(50000)
    expect(p.stillToPay).toBe(p.total - 50000)
  })
  it("uses a set spending budget and counts cash already bought as paid", () => {
    const p = planTrip({ ...trip, spending_budget_cents: 400000, cash_have_local: 90000, cash_have_cents: 92000 }, [], {
      rate: 100,
      homeCurrency: "AUD",
      saved: 0,
      today: "2026-12-16",
    })
    expect(p.spending).toBe(400000)
    expect(p.buffer).toBe(0)
    expect(p.spendingLocal).toBe(400000)
    expect(p.allowanceLocal).toBeCloseTo(400000 / 14)
    expect(p.paid).toBe(92000)
    expect(p.stillToPay).toBe(400000 - 92000)
    // 40% of 400,000 yen = 160,000; already have 90,000
    expect(p.cashLocal).toBe(160000)
    expect(p.cashToGet).toBe(70000)
  })
  it("rounds cash to a sensible amount", () => {
    expect(roundCash(77280)).toBe(78000)
    expect(roundCash(0)).toBe(0)
  })
})

describe("accountLabels", () => {
  it("adds the type only to same-named accounts", async () => {
    const { accountLabels } = await import("@/lib/types")
    const l = accountLabels([
      { id: "a", name: "ING", type: "everyday" },
      { id: "b", name: "ing", type: "savings" },
      { id: "c", name: "Up Bank", type: "everyday" },
      { id: "d", name: "ING", type: "savings" },
    ])
    expect(l.get("a")).toBe("ING · Everyday")
    expect(l.get("b")).toBe("ing · Savings")
    expect(l.get("c")).toBe("Up Bank")
    expect(l.get("d")).toBe("ING · Savings (2)")
  })
})

describe("awayStats", () => {
  it("rolls the daily allowance and tracks cash", async () => {
    const { awayStats } = await import("@/lib/trips")
    const trip = { start_date: "2027-05-11", end_date: "2027-05-20", buffer: 0.1, cash_have_local: 50000 }
    const plan = { spendingLocal: 100000, usingBudget: true, days: 10 }
    const spends = [
      { spent_on: "2027-05-11", kind: "spend" as const, category: "food" as const, method: "cash" as const, amount_local: 5000 },
      { spent_on: "2027-05-12", kind: "spend" as const, category: "transport" as const, method: "card" as const, amount_local: 3000 },
      { spent_on: "2027-05-12", kind: "withdrawal" as const, category: null, method: "card" as const, amount_local: 10000 },
    ]
    const s = awayStats(trip, plan, spends, "2027-05-12")
    expect(s.dayNumber).toBe(2)
    expect(s.daysLeft).toBe(9)
    // (100000 - 5000 spent before today) / 9 days left
    expect(s.perDay).toBeCloseTo(95000 / 9)
    expect(s.leftToday).toBeCloseTo(95000 / 9 - 3000)
    expect(s.spent).toBe(8000)
    expect(s.cashInPocket).toBe(55000)
    expect(s.pace).toBeCloseTo(8000 - 20000)
    // Before the trip: whole budget over every day.
    const early = awayStats(trip, plan, [], "2027-05-01")
    expect(early.before).toBe(true)
    expect(early.perDay).toBe(10000)
  })
})

describe("tax and HECS", () => {
  it("works out the financial year", async () => {
    const { financialYear } = await import("@/lib/tax")
    expect(financialYear("2026-12-16")).toEqual({ start: "2026-07-01", end: "2027-06-30", label: "2026-27" })
    expect(financialYear("2027-06-30").label).toBe("2026-27")
    expect(financialYear("2027-07-01").label).toBe("2027-28")
  })
  it("estimates tax and inverts take-home pay", async () => {
    const { incomeTax, grossFromNet, netIncome } = await import("@/lib/tax")
    expect(incomeTax(18_000)).toBe(0)
    // 45,000: 4,020 tax - 325 LITO + 900 Medicare
    expect(incomeTax(45_000)).toBeCloseTo(4_595)
    const gross = grossFromNet(39_000)
    expect(netIncome(gross)).toBeCloseTo(39_000, -1)
  })
  it("uses marginal HECS repayments", async () => {
    const { hecsRepayment } = await import("@/lib/tax")
    expect(hecsRepayment(60_000)).toBe(0)
    expect(hecsRepayment(77_000)).toBeCloseTo(1_500)
    expect(hecsRepayment(135_000)).toBeCloseTo(8_700 + 1_700)
  })
  it("projects a HECS debt that only indexes below the threshold", async () => {
    const { projectHecs } = await import("@/lib/tax")
    const p = projectHecs({ balance: 20_000, indexation: 0.03, income: 45_000, incomeGrowth: 0, today: "2026-12-16" })
    expect(p.belowThreshold).toBe(true)
    expect(p.compulsoryThisYear).toBe(0)
    expect(p.paidOff).toBe(false)
    expect(p.nextIndexDate).toBe("2027-06-01")
    expect(p.nextIndexAmount).toBeCloseTo(600)
    const q = projectHecs({ balance: 20_000, indexation: 0.03, income: 90_000, incomeGrowth: 0, today: "2026-12-16" })
    expect(q.paidOff).toBe(true)
    expect(q.years).toBeGreaterThan(4)
  })
})

describe("emergencyTarget", () => {
  it("uses real spending, never less than bills", async () => {
    const { emergencyTarget, monthsCovered } = await import("@/lib/emergency")
    expect(emergencyTarget({ monthlySpend: [150000, 0, 130000], billsMonthly: 43055 })).toMatchObject({ essentials: 140000, target: 420000, basis: "spending" })
    expect(emergencyTarget({ monthlySpend: [], billsMonthly: 43055 })).toMatchObject({ essentials: 43055, target: 130000, basis: "bills" })
    expect(monthsCovered(70000, 140000)).toBe(0.5)
  })
})

describe("spendingInsights", () => {
  it("compares this month with the same point last month", async () => {
    const { spendingInsights, payeeKey } = await import("@/lib/insights")
    const tx = (id: string, d: string, a: number, c: string | null, p: string | null = null) => ({
      id,
      occurred_on: d,
      amount_cents: a,
      category_id: c,
      payee: p,
      recurring_item_id: null,
    })
    const txs = [
      tx("1", "2026-11-03", -10000, "food", "WOOLWORTHS 1234 SYDNEY"),
      tx("2", "2026-11-20", -50000, "food"), // after the comparison point
      tx("3", "2026-12-02", -20000, "food", "Woolworths"),
      tx("4", "2026-12-05", -3000, "fun"),
      tx("5", "2026-12-06", 150000, null), // income: ignored
    ]
    const r = spendingInsights({ txs, categories: [{ id: "food", name: "Food", color: "#000" }], today: "2026-12-16", fmt: (c) => `$${c / 100}` })
    expect(r.mtd).toBe(23000)
    expect(r.lastMtd).toBe(10000)
    expect(r.change).toBeCloseTo(1.3)
    expect(r.thisCurve.at(-1)).toBe(23000)
    expect(r.thisCurve).toHaveLength(16)
    expect(r.insights[0]!.title).toBe("Spending is up 130%")
    expect(payeeKey("WOOLWORTHS 1234 SYDNEY")).toBe(payeeKey("Woolworths sydney"))
    expect(r.topPayees[0]).toMatchObject({ count: 2, total: 30000 })
  })
})

describe("payPlan", () => {
  it("puts bills first, then goals, and spreads the rest", async () => {
    const { payPlan, emergencySlice } = await import("@/lib/payday")
    const bill = (id: string, next_due: string, amount_cents: number, frequency: "monthly" | "yearly" | "weekly", sinking_fund = false) => ({
      id,
      name: id,
      kind: "bill",
      amount_cents,
      next_due,
      frequency,
      interval_months: 1,
      anchor_day: Number(next_due.slice(8)),
      sinking_fund,
      active: true,
    })
    const p = payPlan({
      amount: 150000,
      payDate: "2026-12-09",
      gapDays: 14,
      bills: [
        bill("phone", "2026-12-15", 4000, "monthly"),
        bill("gym", "2026-12-30", 3000, "monthly"),
        bill("rego", "2027-08-01", 73050, "yearly", true),
        bill("late", "2026-12-01", 1000, "monthly"),
      ],
      goals: [
        { id: "e", name: "Emergency fund", perPay: 15000, kind: "emergency" },
        { id: "j", name: "Japan", perPay: 74000, kind: "trip" },
      ],
    })
    expect(p.lines.map((l) => l.label)).toEqual(["phone", "late", "rego fund", "Japan", "Emergency fund"])
    expect(p.bills).toBe(5000)
    expect(Math.abs(p.lines.find((l) => l.label === "rego fund")!.amount - ((73050 / 12) * 14) / (365.25 / 12))).toBeLessThan(2) // about $28 a fortnight
    expect(p.left).toBe(150000 - p.committed)
    expect(p.nextPay).toBe("2026-12-23")
    expect(p.perDay).toBe(Math.floor(p.left / 14))
    expect(emergencySlice(150000, 420000, 0)).toBe(15000)
    expect(emergencySlice(150000, 420000, 415000)).toBe(5000)
  })
})

describe("reminders", () => {
  const item = (id: string, next_due: string, frequency: "monthly" | "fortnightly" | "yearly", extra: Partial<{ kind: string; active: boolean; anchor_day: number }> = {}) => ({
    id,
    name: id,
    kind: "bill",
    amount_cents: 1999,
    next_due,
    frequency,
    interval_months: 1,
    anchor_day: Number(next_due.slice(8)),
    active: true,
    auto_pay: false,
    ...extra,
  })
  it("finds bills due soon, including overdue", async () => {
    const { dueSoon } = await import("@/lib/reminders")
    const r = dueSoon(
      [
        item("late", "2026-12-10", "monthly"),
        item("soon", "2026-12-18", "monthly"),
        item("far", "2027-01-30", "monthly"),
        item("pay", "2026-12-17", "fortnightly", { kind: "income" }),
      ],
      "2026-12-16",
      3,
    )
    expect(r.map((x) => [x.item.id, x.inDays])).toEqual([
      ["late", -6],
      ["soon", 2],
    ])
  })
  it("writes a valid repeating calendar with alerts", async () => {
    const { billsCalendar, rrule } = await import("@/lib/reminders")
    expect(rrule(item("a", "2027-01-31", "monthly", { anchor_day: 31 }))).toBe("FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=-1")
    expect(rrule(item("b", "2027-04-01", "yearly"))).toBe("FREQ=YEARLY;INTERVAL=1")
    const ics = billsCalendar([item("Netflix, Inc; plan", "2026-12-20", "monthly")], { remindDays: 3, fmt: (c) => `$${c / 100}`, stamp: "20261216T000000Z" })
    expect(ics).toContain("SUMMARY:Netflix\\, Inc\\; plan $19.99")
    expect(ics).toContain("DTSTART;VALUE=DATE:20261220")
    expect(ics).toContain("TRIGGER:-P2DT15H")
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true)
  })
})

describe("marginalRate", () => {
  it("is the tax on the next dollar, including Medicare", async () => {
    const { marginalRate } = await import("@/lib/tax")
    expect(marginalRate(10_000)).toBe(0)
    expect(marginalRate(90_000)).toBeCloseTo(0.32, 2)
    expect(marginalRate(200_000)).toBeCloseTo(0.47, 2)
  })
})

describe("netWorthSeries", async () => {
  const { netWorthSeries, netWorthTotals } = await import("@/lib/networth")
  it("splits assets and debts", () => {
    expect(netWorthTotals([500_00, -200_00, 0])).toEqual({ assets: 500_00, debts: 200_00, net: 300_00 })
  })
  it("undoes transactions walking back from today", () => {
    const s = netWorthSeries({
      today: "2026-12-10",
      since: "2026-12-07",
      current: 1000_00,
      snapshots: [],
      txs: [
        { occurred_on: "2026-12-10", amount_cents: -50_00 },
        { occurred_on: "2026-12-08", amount_cents: 300_00 },
      ],
    })
    expect(s.map((p) => p.cents)).toEqual([750_00, 1050_00, 1050_00, 1000_00])
    expect(s[0]!.estimated).toBe(true)
    expect(s[3]!.estimated).toBe(false)
  })
  it("trusts snapshots over reconstruction", () => {
    const s = netWorthSeries({ today: "2026-12-10", since: "2026-12-08", current: 1000_00, snapshots: [{ on_date: "2026-12-09", net_cents: 400_00 }], txs: [] })
    expect(s.map((p) => [p.cents, p.estimated])).toEqual([
      [400_00, true],
      [400_00, false],
      [1000_00, false],
    ])
  })
})

describe("debt payoff", async () => {
  const { payoff, suggestedExtra } = await import("@/lib/debt")
  it("pays off an interest-free debt exactly", () => {
    expect(payoff(1000_00, 0, 100_00)).toEqual({ months: 10, interest: 0, firstInterest: 0 })
  })
  it("adds interest and takes longer", () => {
    const p = payoff(5000_00, 20, 150_00)
    expect(p.months).toBeGreaterThan(40)
    expect(p.interest).toBeGreaterThan(1500_00)
  })
  it("flags repayments that never get ahead of interest", () => {
    expect(payoff(10000_00, 24, 200_00).months).toBeNull()
  })
  it("suggests a round extra", () => {
    expect(suggestedExtra(150_00)).toBe(50_00)
    expect(suggestedExtra(30_00)).toBe(10_00)
  })
})

