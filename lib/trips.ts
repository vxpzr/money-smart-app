import { diffDays, type ISODate } from "@/lib/dates"
import { minorUnits } from "@/lib/money"

// ---- Destinations ------------------------------------------------------------------------------
// Daily amounts are rough starting points per person per day in the local currency (major units),
// for food, getting around, things to do and extras. They're only estimates: every trip can
// override them, and the planner says so.

export const STYLES = ["budget", "mid", "comfort"] as const
export type TripStyle = (typeof STYLES)[number]
export const STYLE_LABELS: Record<TripStyle, { label: string; hint: string }> = {
  budget: { label: "Budget", hint: "Hostels, street food, public transport" },
  mid: { label: "Mid-range", hint: "Hotels, sit-down meals, a few big activities" },
  comfort: { label: "Comfort", hint: "Nice hotels, restaurants, taxis, tours" },
}

export const DAILY_KEYS = ["food", "transport", "activities", "extras"] as const
export type DailyKey = (typeof DAILY_KEYS)[number]
export type Daily = Record<DailyKey, number>
export const DAILY_LABELS: Record<DailyKey, string> = {
  food: "Food & drink",
  transport: "Getting around",
  activities: "Things to do",
  extras: "Shopping & extras",
}

type Destination = {
  name: string
  flag: string
  currency: string
  daily: Record<TripStyle, Daily>
  /** Share of day-to-day spending you'll likely want in cash. */
  cash: number
  tips: string[]
  /** Fixed costs worth planning for here, beyond flights and accommodation. */
  extras: { category: CostCategory; name: string }[]
}

const d = (food: number, transport: number, activities: number, extras: number): Daily => ({ food, transport, activities, extras })

export const DESTINATIONS: Record<string, Destination> = {
  JP: {
    name: "Japan",
    flag: "🇯🇵",
    currency: "JPY",
    daily: { budget: d(3000, 1000, 1500, 1000), mid: d(6000, 1800, 3500, 2500), comfort: d(12000, 3500, 7000, 5000) },
    cash: 0.4,
    tips: [
      "Cards are widely accepted in cities, but many small restaurants, shrines, markets and rural spots are still cash only.",
      "Get an IC card (Suica, PASMO or ICOCA) for trains, buses and convenience stores. It can usually be added to a phone wallet.",
      "7-Eleven and post office ATMs reliably take foreign cards if you need more yen.",
      "Tipping isn't customary and can cause confusion.",
      "Carry a coin purse: you'll collect lots of ¥100 and ¥500 coins.",
    ],
    extras: [
      { category: "transport", name: "Rail pass / IC card top-up" },
      { category: "phone", name: "eSIM or pocket Wi-Fi" },
    ],
  },
  ID: {
    name: "Bali / Indonesia",
    flag: "🇮🇩",
    currency: "IDR",
    daily: { budget: d(150000, 50000, 100000, 50000), mid: d(350000, 150000, 300000, 150000), comfort: d(800000, 350000, 700000, 300000) },
    cash: 0.5,
    tips: [
      "Smaller warungs, markets and drivers often want cash.",
      "Use bank ATMs inside banks or malls, and count notes carefully.",
      "Agree on prices before rides if not using an app.",
    ],
    extras: [
      { category: "entry", name: "Visa on arrival / tourist levy" },
      { category: "phone", name: "Local SIM or eSIM" },
    ],
  },
  TH: {
    name: "Thailand",
    flag: "🇹🇭",
    currency: "THB",
    daily: { budget: d(400, 150, 300, 150), mid: d(900, 400, 800, 400), comfort: d(2000, 1000, 2000, 800) },
    cash: 0.5,
    tips: ["Street food, markets and tuk-tuks are cash. Malls and hotels take cards.", "Thai ATMs charge a flat fee per withdrawal, so take out larger amounts less often."],
    extras: [{ category: "phone", name: "Local SIM or eSIM" }],
  },
  VN: {
    name: "Vietnam",
    flag: "🇻🇳",
    currency: "VND",
    daily: { budget: d(250000, 80000, 150000, 80000), mid: d(600000, 200000, 400000, 200000), comfort: d(1500000, 500000, 1000000, 500000) },
    cash: 0.6,
    tips: ["Cash is king outside hotels and bigger restaurants.", "Notes look alike (20,000 vs 500,000), so check before paying."],
    extras: [{ category: "entry", name: "E-visa" }],
  },
  KR: {
    name: "South Korea",
    flag: "🇰🇷",
    currency: "KRW",
    daily: { budget: d(30000, 8000, 15000, 10000), mid: d(60000, 15000, 35000, 25000), comfort: d(120000, 30000, 70000, 50000) },
    cash: 0.15,
    tips: ["Cards work almost everywhere, even small shops.", "Get a T-money card for subways and buses."],
    extras: [{ category: "entry", name: "K-ETA (if required)" }],
  },
  SG: {
    name: "Singapore",
    flag: "🇸🇬",
    currency: "SGD",
    daily: { budget: d(30, 8, 20, 10), mid: d(70, 15, 50, 25), comfort: d(150, 40, 120, 50) },
    cash: 0.1,
    tips: ["Tap-to-pay cards work on public transport.", "Some hawker stalls are cash or local QR only."],
    extras: [],
  },
  NZ: {
    name: "New Zealand",
    flag: "🇳🇿",
    currency: "NZD",
    daily: { budget: d(50, 15, 30, 15), mid: d(90, 30, 80, 30), comfort: d(180, 70, 200, 60) },
    cash: 0.05,
    tips: ["Cards and phone payments are accepted almost everywhere."],
    extras: [{ category: "transport", name: "Car or campervan hire" }],
  },
  US: {
    name: "United States",
    flag: "🇺🇸",
    currency: "USD",
    daily: { budget: d(50, 15, 30, 20), mid: d(100, 30, 70, 40), comfort: d(200, 70, 150, 80) },
    cash: 0.1,
    tips: ["Tipping is expected (about 18–20% at restaurants), so it's included in food above.", "Prices usually show before sales tax."],
    extras: [{ category: "entry", name: "ESTA" }],
  },
  GB: {
    name: "United Kingdom",
    flag: "🇬🇧",
    currency: "GBP",
    daily: { budget: d(35, 12, 20, 15), mid: d(70, 20, 50, 30), comfort: d(140, 40, 100, 60) },
    cash: 0.05,
    tips: ["Contactless works almost everywhere, including London transport."],
    extras: [{ category: "entry", name: "ETA" }],
  },
  EU: {
    name: "Europe (euro)",
    flag: "🇪🇺",
    currency: "EUR",
    daily: { budget: d(40, 12, 25, 15), mid: d(80, 20, 50, 30), comfort: d(160, 40, 100, 60) },
    cash: 0.15,
    tips: [
      "Cards are common, but small cafés, markets and some museums prefer cash.",
      "When a card machine offers to charge in your home currency, choose the local currency instead.",
    ],
    extras: [{ category: "transport", name: "Rail tickets / pass" }],
  },
  FJ: {
    name: "Fiji",
    flag: "🇫🇯",
    currency: "FJD",
    daily: { budget: d(60, 20, 40, 20), mid: d(120, 40, 120, 40), comfort: d(250, 80, 250, 80) },
    cash: 0.4,
    tips: ["Resorts take cards; villages, markets and small shops want cash."],
    extras: [{ category: "transport", name: "Island transfers" }],
  },
  PH: {
    name: "Philippines",
    flag: "🇵🇭",
    currency: "PHP",
    daily: { budget: d(800, 250, 500, 300), mid: d(2000, 600, 1500, 600), comfort: d(4500, 1500, 3500, 1500) },
    cash: 0.5,
    tips: ["Carry small notes: change is often short for big ones."],
    extras: [{ category: "transport", name: "Domestic flights / ferries" }],
  },
  CA: {
    name: "Canada",
    flag: "🇨🇦",
    currency: "CAD",
    daily: { budget: d(60, 15, 35, 20), mid: d(110, 30, 80, 40), comfort: d(220, 70, 170, 80) },
    cash: 0.1,
    tips: ["Tipping (15–20%) is expected at restaurants.", "Prices usually show before tax."],
    extras: [{ category: "entry", name: "eTA" }],
  },
  AU: {
    name: "Around Australia",
    flag: "🇦🇺",
    currency: "AUD",
    daily: { budget: d(50, 15, 30, 20), mid: d(100, 30, 70, 40), comfort: d(200, 60, 150, 80) },
    cash: 0.05,
    tips: ["Almost everything takes cards."],
    extras: [{ category: "transport", name: "Car hire / fuel" }],
  },
}

export const COST_CATEGORIES = ["flights", "accommodation", "transport", "insurance", "entry", "activities", "phone", "gear", "other"] as const
export type CostCategory = (typeof COST_CATEGORIES)[number]
export const COST_LABELS: Record<CostCategory, string> = {
  flights: "Flights",
  accommodation: "Accommodation",
  transport: "Transport & passes",
  insurance: "Travel insurance",
  entry: "Visas & entry",
  activities: "Booked activities",
  phone: "Phone & data",
  gear: "Gear & luggage",
  other: "Other",
}

/** The costs almost every trip has, plus destination-specific ones. */
export function suggestedCosts(destination: string | null): { category: CostCategory; name: string }[] {
  return [
    { category: "flights", name: "Flights" },
    { category: "accommodation", name: "Accommodation" },
    { category: "insurance", name: "Travel insurance" },
    ...(destination ? (DESTINATIONS[destination]?.extras ?? []) : []),
    { category: "transport", name: "Airport transfers" },
  ]
}

// ---- Maths -------------------------------------------------------------------------------------

export type TripInput = {
  start_date: ISODate
  end_date: ISODate
  travellers: number
  style: TripStyle
  destination: string | null
  currency: string
  daily: Partial<Daily> | null
  cash_share: number | null
  buffer: number
  /** A set spending-money total (home cents) instead of the daily estimate. */
  spending_budget_cents?: number | null
  /** Foreign cash already bought, and what it cost (home cents; converted at today's rate if unknown). */
  cash_have_local?: number | null
  cash_have_cents?: number | null
}
export type CostInput = { amount_cents: number; paid_cents: number }

/** Daily amounts (per person, local major units) for a trip: its overrides, else the preset. */
export function dailyFor(trip: Pick<TripInput, "destination" | "style" | "daily">): Daily {
  const preset = trip.destination ? DESTINATIONS[trip.destination]?.daily[trip.style] : undefined
  const out = { ...(preset ?? d(0, 0, 0, 0)) }
  for (const k of DAILY_KEYS) {
    const v = trip.daily?.[k]
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) out[k] = v
  }
  return out
}

/** Rounds up to a sensible amount of cash to carry (no ¥3,847 withdrawals). */
export function roundCash(amount: number) {
  if (amount <= 0) return 0
  const step = 10 ** Math.max(0, Math.floor(Math.log10(amount)) - 1)
  return Math.ceil(amount / step) * step
}

/**
 * Everything the planner shows. `rate` is destination currency per 1 home currency.
 * Money out is in home-currency minor units (cents).
 */
export function planTrip(trip: TripInput, costs: CostInput[], opts: { rate: number; homeCurrency: string; saved: number; today: ISODate; payGapDays?: number | null }) {
  const days = diffDays(trip.end_date, trip.start_date) + 1
  const minor = 10 ** minorUnits(opts.homeCurrency)
  const hasRate = opts.rate > 0
  const toHome = (local: number) => (hasRate ? Math.round((local / opts.rate) * minor) : 0)
  const toLocal = (cents: number) => (cents / minor) * opts.rate

  // What the destination usually costs, from the daily amounts.
  const daily = dailyFor(trip)
  const perDayLocal = DAILY_KEYS.reduce((s, k) => s + daily[k], 0) * trip.travellers
  const estimateLocal = perDayLocal * days
  const estimate = toHome(estimateLocal)

  // Spending money: your own budget if set (it's a cap, so no buffer), else the estimate + buffer.
  const budget = trip.spending_budget_cents ?? null
  const spending = budget ?? estimate
  const buffer = budget ? 0 : Math.round(estimate * trip.buffer)
  const spendingLocal = budget ? toLocal(budget) : estimateLocal
  const allowanceLocal = spendingLocal / days // per day, whole group

  // Cash already bought is money already spent on the trip.
  const cashHaveLocal = trip.cash_have_local ?? 0
  const cashHaveCost = trip.cash_have_cents ?? toHome(cashHaveLocal)

  const fixed = costs.reduce((s, c) => s + c.amount_cents, 0)
  const paid = costs.reduce((s, c) => s + Math.min(c.paid_cents, c.amount_cents), 0) + cashHaveCost
  const total = fixed + spending + buffer
  // What still has to come out of your pocket, and how much of that is already put aside.
  const stillToPay = Math.max(0, total - paid)
  const toSave = Math.max(0, stillToPay - opts.saved)

  const daysLeft = diffDays(trip.start_date, opts.today)
  const weeksLeft = daysLeft / 7
  const per = (periodDays: number) => (daysLeft > 0 ? Math.ceil(toSave / Math.max(1, daysLeft / periodDays)) : toSave)

  const cashShare = trip.cash_share ?? (trip.destination ? (DESTINATIONS[trip.destination]?.cash ?? 0.2) : 0.2)
  const cashLocal = roundCash(spendingLocal * cashShare)
  const cashToGet = Math.max(0, roundCash(cashLocal - cashHaveLocal))

  return {
    days,
    nights: Math.max(0, days - 1),
    daily,
    perDayLocal,
    perDayHome: toHome(perDayLocal),
    estimateLocal,
    estimate,
    usingBudget: budget != null,
    allowanceLocal,
    allowanceHome: Math.round(spending / days),
    spendingLocal,
    spending,
    buffer,
    fixed,
    paid,
    total,
    stillToPay,
    saved: opts.saved,
    toSave,
    daysLeft,
    weeksLeft,
    perWeek: per(7),
    perFortnight: per(14),
    perMonth: per(365.25 / 12),
    perPay: opts.payGapDays ? per(opts.payGapDays) : null,
    paysLeft: opts.payGapDays && daysLeft > 0 ? Math.max(1, Math.floor(daysLeft / opts.payGapDays)) : null,
    cashShare,
    cashLocal,
    cashHome: toHome(cashLocal),
    cashHaveLocal,
    cashHaveCost,
    cashToGet,
    cardLocal: Math.max(0, spendingLocal - Math.max(cashLocal, cashHaveLocal)),
  }
}

export type TripPlan = ReturnType<typeof planTrip>

// ---- Trip mode (while away) ---------------------------------------------------------------------

export type SpendInput = { spent_on: ISODate; kind: "spend" | "withdrawal"; category: DailyKey | null; method: "cash" | "card"; amount_local: number }

/**
 * Where you're at while away, all in the local currency. The daily allowance rolls: whatever's
 * left (before today) is spread over the days left, so a cheap day gives you more tomorrow.
 */
export function awayStats(
  trip: Pick<TripInput, "start_date" | "end_date" | "buffer" | "cash_have_local">,
  plan: Pick<TripPlan, "spendingLocal" | "usingBudget" | "days">,
  spends: SpendInput[],
  today: ISODate,
) {
  const total = plan.usingBudget ? plan.spendingLocal : plan.spendingLocal * (1 + trip.buffer)
  const out = spends.filter((s) => s.kind === "spend")
  const spent = out.reduce((s, x) => s + x.amount_local, 0)
  const spentToday = out.filter((s) => s.spent_on === today).reduce((s, x) => s + x.amount_local, 0)
  const spentBefore = out.filter((s) => s.spent_on < today).reduce((s, x) => s + x.amount_local, 0)

  // Day 1..days while away; before the trip it's day 0 (counts the whole trip), after it's done.
  const raw = diffDays(today, trip.start_date) + 1
  const dayNumber = Math.min(plan.days, Math.max(0, raw))
  const before = raw < 1
  const after = raw > plan.days
  const daysLeft = before ? plan.days : Math.max(1, plan.days - dayNumber + 1) // including today
  const perDay = Math.max(0, (total - spentBefore) / daysLeft)
  const leftToday = perDay - spentToday

  // Pace: what you'd have spent by the end of today if spending evenly.
  const expected = before ? 0 : (total * Math.min(dayNumber, plan.days)) / plan.days
  const byCategory = Object.fromEntries(DAILY_KEYS.map((k) => [k, out.filter((s) => s.category === k).reduce((s, x) => s + x.amount_local, 0)])) as Record<DailyKey, number>

  const withdrawn = spends.filter((s) => s.kind === "withdrawal").reduce((s, x) => s + x.amount_local, 0)
  const cashSpent = out.filter((s) => s.method === "cash").reduce((s, x) => s + x.amount_local, 0)

  return {
    total,
    spent,
    left: total - spent,
    spentToday,
    perDay,
    leftToday,
    dayNumber,
    daysLeft,
    before,
    after,
    expected,
    pace: before ? 0 : spent - expected, // > 0: ahead of (over) budget
    byCategory,
    cashInPocket: (trip.cash_have_local ?? 0) + withdrawn - cashSpent,
    cardSpent: spent - cashSpent,
    cashSpent,
  }
}

export type AwayStats = ReturnType<typeof awayStats>
