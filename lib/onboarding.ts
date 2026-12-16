import { z } from "zod"
import { isISODate } from "@/lib/dates"
import { FREQUENCIES, type Frequency } from "@/lib/recurrence"

// Presets and the validated payload for first-run onboarding. Kept free of server imports so the
// wizard (client) and the server action share it.

export type CountryPreset = { code: string; name: string; currency: string; locale: string; regions: { name: string; tz: string }[] }

export const COUNTRIES: CountryPreset[] = [
  {
    code: "AU",
    name: "Australia",
    currency: "AUD",
    locale: "en-AU",
    regions: [
      { name: "New South Wales", tz: "Australia/Sydney" },
      { name: "Victoria", tz: "Australia/Melbourne" },
      { name: "Queensland", tz: "Australia/Brisbane" },
      { name: "South Australia", tz: "Australia/Adelaide" },
      { name: "Western Australia", tz: "Australia/Perth" },
      { name: "Tasmania", tz: "Australia/Hobart" },
      { name: "Northern Territory", tz: "Australia/Darwin" },
      { name: "ACT", tz: "Australia/Sydney" },
    ],
  },
  { code: "NZ", name: "New Zealand", currency: "NZD", locale: "en-NZ", regions: [{ name: "New Zealand", tz: "Pacific/Auckland" }] },
  { code: "GB", name: "United Kingdom", currency: "GBP", locale: "en-GB", regions: [{ name: "United Kingdom", tz: "Europe/London" }] },
  { code: "IE", name: "Ireland", currency: "EUR", locale: "en-IE", regions: [{ name: "Ireland", tz: "Europe/Dublin" }] },
  {
    code: "US",
    name: "United States",
    currency: "USD",
    locale: "en-US",
    regions: [
      { name: "Eastern", tz: "America/New_York" },
      { name: "Central", tz: "America/Chicago" },
      { name: "Mountain", tz: "America/Denver" },
      { name: "Arizona", tz: "America/Phoenix" },
      { name: "Pacific", tz: "America/Los_Angeles" },
      { name: "Alaska", tz: "America/Anchorage" },
      { name: "Hawaii", tz: "Pacific/Honolulu" },
    ],
  },
  {
    code: "CA",
    name: "Canada",
    currency: "CAD",
    locale: "en-CA",
    regions: [
      { name: "Eastern (Toronto)", tz: "America/Toronto" },
      { name: "Central (Winnipeg)", tz: "America/Winnipeg" },
      { name: "Mountain (Edmonton)", tz: "America/Edmonton" },
      { name: "Pacific (Vancouver)", tz: "America/Vancouver" },
      { name: "Atlantic (Halifax)", tz: "America/Halifax" },
    ],
  },
  { code: "SG", name: "Singapore", currency: "SGD", locale: "en-SG", regions: [{ name: "Singapore", tz: "Asia/Singapore" }] },
  { code: "ZA", name: "South Africa", currency: "ZAR", locale: "en-ZA", regions: [{ name: "South Africa", tz: "Africa/Johannesburg" }] },
  { code: "IN", name: "India", currency: "INR", locale: "en-IN", regions: [{ name: "India", tz: "Asia/Kolkata" }] },
]

export const RELATIONSHIP = [
  { value: "single", label: "Single" },
  { value: "partner_joint", label: "Partnered — we share money" },
  { value: "partner_separate", label: "Partnered — we keep money separate" },
  { value: "prefer_not", label: "Prefer not to say" },
] as const

/** Jobs where pay usually changes from one payday to the next. */
export const VARIABLE_PAY_EMPLOYMENT = ["part_time", "casual", "self_employed"]

export const EMPLOYMENT = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "casual", label: "Casual" },
  { value: "self_employed", label: "Self-employed / contractor" },
  { value: "student", label: "Student" },
  { value: "unemployed", label: "Between jobs" },
  { value: "retired", label: "Retired" },
  { value: "carer", label: "Carer / parent at home" },
  { value: "other", label: "Other" },
] as const

export const HOUSING = [
  { value: "renting", label: "Renting" },
  { value: "mortgage", label: "Paying off a mortgage" },
  { value: "own_outright", label: "Own outright" },
  { value: "family", label: "Living with family / board" },
  { value: "other", label: "Other" },
] as const

export const PRIORITIES = [
  { value: "track_spending", label: "See where my money goes" },
  { value: "emergency_fund", label: "Build an emergency fund" },
  { value: "pay_off_debt", label: "Pay off debt" },
  { value: "stop_paycheck", label: "Stop living pay to pay" },
  { value: "cut_subscriptions", label: "Cut back on subscriptions" },
  { value: "house_deposit", label: "Save a house deposit" },
  { value: "big_purchase", label: "Save for something big (car, holiday, wedding)" },
  { value: "invest", label: "Start investing" },
  { value: "retirement", label: "Plan for retirement" },
  { value: "never_miss_bill", label: "Never miss a bill" },
] as const

export type BillPreset = { name: string; kind: "subscription" | "bill"; category: string; frequency: Frequency; sinking?: boolean; group: string }

export const BILL_PRESETS: BillPreset[] = [
  { group: "Streaming & apps", name: "Netflix", kind: "subscription", category: "Subscriptions", frequency: "monthly" },
  { group: "Streaming & apps", name: "Spotify", kind: "subscription", category: "Subscriptions", frequency: "monthly" },
  { group: "Streaming & apps", name: "Disney+", kind: "subscription", category: "Subscriptions", frequency: "monthly" },
  { group: "Streaming & apps", name: "Stan", kind: "subscription", category: "Subscriptions", frequency: "monthly" },
  { group: "Streaming & apps", name: "Binge / Foxtel", kind: "subscription", category: "Subscriptions", frequency: "monthly" },
  { group: "Streaming & apps", name: "Amazon Prime", kind: "subscription", category: "Subscriptions", frequency: "monthly" },
  { group: "Streaming & apps", name: "YouTube Premium", kind: "subscription", category: "Subscriptions", frequency: "monthly" },
  { group: "Streaming & apps", name: "Apple iCloud+ / One", kind: "subscription", category: "Subscriptions", frequency: "monthly" },
  { group: "Streaming & apps", name: "Google One", kind: "subscription", category: "Subscriptions", frequency: "monthly" },
  { group: "Streaming & apps", name: "Microsoft 365", kind: "subscription", category: "Subscriptions", frequency: "yearly", sinking: true },
  { group: "Streaming & apps", name: "Gaming (Xbox / PlayStation / Nintendo)", kind: "subscription", category: "Subscriptions", frequency: "monthly" },
  { group: "Streaming & apps", name: "AI tools (ChatGPT, Claude…)", kind: "subscription", category: "Subscriptions", frequency: "monthly" },
  { group: "Streaming & apps", name: "News / magazines", kind: "subscription", category: "Subscriptions", frequency: "monthly" },
  { group: "Home", name: "Electricity", kind: "bill", category: "Utilities", frequency: "quarterly", sinking: true },
  { group: "Home", name: "Gas", kind: "bill", category: "Utilities", frequency: "quarterly", sinking: true },
  { group: "Home", name: "Water", kind: "bill", category: "Utilities", frequency: "quarterly", sinking: true },
  { group: "Home", name: "Internet", kind: "bill", category: "Utilities", frequency: "monthly" },
  { group: "Home", name: "Mobile phone", kind: "bill", category: "Utilities", frequency: "monthly" },
  { group: "Home", name: "Council rates", kind: "bill", category: "Rent / Mortgage", frequency: "quarterly", sinking: true },
  { group: "Home", name: "Strata / body corporate", kind: "bill", category: "Rent / Mortgage", frequency: "quarterly", sinking: true },
  { group: "Insurance", name: "Health insurance", kind: "bill", category: "Insurance", frequency: "monthly" },
  { group: "Insurance", name: "Car insurance", kind: "bill", category: "Insurance", frequency: "yearly", sinking: true },
  { group: "Insurance", name: "Home & contents insurance", kind: "bill", category: "Insurance", frequency: "yearly", sinking: true },
  { group: "Insurance", name: "Life / income protection", kind: "bill", category: "Insurance", frequency: "monthly" },
  { group: "Insurance", name: "Pet insurance", kind: "bill", category: "Insurance", frequency: "monthly" },
  { group: "Car & transport", name: "Car registration", kind: "bill", category: "Transport", frequency: "yearly", sinking: true },
  { group: "Car & transport", name: "Car service", kind: "bill", category: "Transport", frequency: "yearly", sinking: true },
  { group: "Car & transport", name: "Roadside assistance", kind: "bill", category: "Transport", frequency: "yearly", sinking: true },
  { group: "Car & transport", name: "Public transport pass", kind: "bill", category: "Transport", frequency: "monthly" },
  { group: "Car & transport", name: "Tolls", kind: "bill", category: "Transport", frequency: "monthly" },
  { group: "Health & family", name: "Gym membership", kind: "subscription", category: "Health", frequency: "fortnightly" },
  { group: "Health & family", name: "Childcare", kind: "bill", category: "Other", frequency: "weekly" },
  { group: "Health & family", name: "School fees", kind: "bill", category: "Other", frequency: "quarterly", sinking: true },
  { group: "Health & family", name: "Child support", kind: "bill", category: "Other", frequency: "monthly" },
  { group: "Health & family", name: "Pet food & vet", kind: "bill", category: "Other", frequency: "monthly" },
]

export const REMINDER_OPTIONS = [
  { value: 0, label: "On the day" },
  { value: 1, label: "1 day before" },
  { value: 2, label: "2 days before" },
  { value: 3, label: "3 days before" },
  { value: 5, label: "5 days before" },
  { value: 7, label: "A week before" },
  { value: 14, label: "Two weeks before" },
] as const

export const DEBT_TYPES = [
  { value: "credit", label: "Credit card" },
  { value: "bnpl", label: "Buy now pay later (Afterpay, Zip…)" },
  { value: "hecs", label: "HECS / HELP student debt" },
  { value: "loan", label: "Loan (car, personal)" },
] as const

/** Minimum months of essentials an emergency fund should cover. */
export const EMERGENCY_MONTHS = 3

// ---- Payload ----------------------------------------------------------------------------------

const cents = z.number().int().safe()
const positiveCents = cents.positive().max(1e13)
const date = z.string().refine(isISODate, "Invalid date")
const label = (max = 80) => z.string().trim().min(1).max(max)

export const onboardingSchema = z.object({
  display_name: z.string().trim().max(80),
  date_of_birth: z.union([z.literal(""), date]),
  country: z.string().regex(/^[A-Z]{2}$/),
  region: z.string().trim().max(60),
  currency: z.string().regex(/^[A-Z]{3}$/),
  locale: z.string().min(2).max(35),
  timezone: z.string().min(1).max(64),
  relationship: z.union([z.literal(""), z.enum(RELATIONSHIP.map((r) => r.value) as [string, ...string[]])]),
  dependants: z.number().int().min(0).max(20),
  employment: z.union([z.literal(""), z.enum(EMPLOYMENT.map((r) => r.value) as [string, ...string[]])]),
  housing: z.union([z.literal(""), z.enum(HOUSING.map((r) => r.value) as [string, ...string[]])]),
  irregular_income: z.boolean(),
  annual_income_cents: positiveCents.nullable().optional(),
  reminder_days: z.number().int().min(0).max(30).optional(),
  priorities: z.array(z.enum(PRIORITIES.map((r) => r.value) as [string, ...string[]])).max(12),
  accounts: z
    .array(
      z.object({
        name: label(),
        type: z.enum(["everyday", "savings", "credit", "cash", "investment", "loan", "super", "bnpl", "hecs"]),
        balance_cents: cents.min(-1e13).max(1e13),
        interest_rate: z.number().min(0).max(100).nullable(),
        min_repayment_cents: cents.min(0).max(1e13).nullable(),
        sort_order: z.number().int().min(0).max(1000),
      }),
    )
    .min(1, "Add at least one account")
    .max(50),
  recurring: z
    .array(
      z
        .object({
          name: label(),
          kind: z.enum(["subscription", "bill", "income"]),
          category: z.string().max(60),
          amount_cents: positiveCents,
          typical_cents: positiveCents.nullable().optional(),
          frequency: z.enum(FREQUENCIES),
          interval_months: z.number().int().min(1).max(120),
          next_due: date,
          sinking_fund: z.boolean(),
        })
        .refine((r) => r.typical_cents == null || (r.kind === "income" && r.typical_cents >= r.amount_cents), "Usual pay can't be less than base pay"),
    )
    .max(200),
  goals: z
    .array(
      z.object({
        name: label(),
        kind: z.enum(["general", "emergency"]).optional(),
        target_cents: positiveCents,
        target_date: z.union([z.literal(""), date]),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      }),
    )
    .max(30),
})

export type OnboardingPayload = z.infer<typeof onboardingSchema>

export function ageFrom(dob: string, today: string) {
  if (!isISODate(dob)) return null
  const [y, m, d] = dob.split("-").map(Number) as [number, number, number]
  const [ty, tm, td] = today.split("-").map(Number) as [number, number, number]
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0)
}
