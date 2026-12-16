"use server"

import type { SupabaseClient } from "@supabase/supabase-js"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"
import { dbError, withOwner } from "@/lib/actions/shared"
import { addDays, diffDays } from "@/lib/dates"
import { liveRate } from "@/lib/fx"
import { minorUnits } from "@/lib/money"
import { COST_CATEGORIES, DAILY_KEYS, DESTINATIONS, planTrip, STYLES } from "@/lib/trips"
import { toTrip } from "@/lib/data"
import type { Trip } from "@/lib/types"
import { fail, firstIssue, formObject, isoDate, money, name, ok, text, uuid, type ActionResult } from "@/lib/validation"

function refresh() {
  revalidatePath("/", "layout")
}

const optionalNumber = (max: number) => z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).max(max).nullable())
const percent = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).max(100).nullable())

/** The rate used for a trip: its override, else today's live rate. Destination per 1 home. */
async function rateFor(trip: Pick<Trip, "fx_rate" | "currency">, home: string) {
  if (trip.fx_rate) return trip.fx_rate
  return (await liveRate(home, trip.currency))?.rate ?? null
}

/** Keeps the trip's savings goal aiming at what's still to pay, by the day you leave. */
async function syncGoal(supabase: SupabaseClient, tripId: string, home: string) {
  const { data: trip } = await supabase.from("trips").select("*").eq("id", tripId).single()
  if (!trip?.goal_id) return
  const { data: costs } = await supabase.from("trip_costs").select("amount_cents, paid_cents").eq("trip_id", tripId)
  const t = toTrip(trip)
  const rate = await rateFor(t, home)
  const plan = planTrip(
    t,
    (costs ?? []).map((c) => ({ amount_cents: Number(c.amount_cents), paid_cents: Number(c.paid_cents) })),
    { rate: rate ?? 0, homeCurrency: home, saved: 0, today: trip.start_date },
  )
  await supabase
    .from("savings_goals")
    .update({ target_cents: Math.max(1, plan.stillToPay), target_date: addDays(trip.start_date, -1) })
    .eq("id", trip.goal_id)
}

const tripFields = {
  name: name(),
  start_date: isoDate,
  end_date: isoDate,
  travellers: z.coerce.number().int().min(1).max(20),
  style: z.enum(STYLES),
}

export async function createTrip(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  let created: string | null = null
  const result = await withOwner(async ({ supabase, currency }) => {
    const parsed = z.object({ ...tripFields, destination: z.string().max(3), currency: z.string().trim().toUpperCase().max(3) }).safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const v = parsed.data
    if (v.end_date < v.start_date) return fail("The trip has to end on or after the day it starts")
    if (diffDays(v.end_date, v.start_date) > 366) return fail("Trips can be up to a year long")
    const preset = DESTINATIONS[v.destination]
    const tripCurrency = preset?.currency ?? v.currency
    if (!/^[A-Z]{3}$/.test(tripCurrency)) return fail("Enter the local currency code, e.g. JPY")
    try {
      new Intl.NumberFormat("en", { style: "currency", currency: tripCurrency })
    } catch {
      return fail("That currency code isn't recognised")
    }

    const { data: savings } = await supabase.from("accounts").select("id").eq("type", "savings").eq("archived", false).order("sort_order").limit(1)
    const { data: goal, error: goalErr } = await supabase
      .from("savings_goals")
      .insert({ name: v.name, target_cents: 1, target_date: addDays(v.start_date, -1), account_id: savings?.[0]?.id ?? null, color: "#0ea5e9" })
      .select("id")
      .single()
    if (goalErr || !goal) return dbError(goalErr) ?? fail("Couldn't create the savings goal")

    const { data: trip, error } = await supabase
      .from("trips")
      .insert({
        name: v.name,
        destination: preset ? v.destination : null,
        currency: tripCurrency,
        start_date: v.start_date,
        end_date: v.end_date,
        travellers: v.travellers,
        style: v.style,
        goal_id: goal.id,
      })
      .select("id")
      .single()
    if (error || !trip) {
      await supabase.from("savings_goals").delete().eq("id", goal.id)
      return dbError(error) ?? fail("Couldn't create the trip")
    }
    await syncGoal(supabase, trip.id, currency)
    created = trip.id
    refresh()
    return ok("Trip created")
  })
  if (created) redirect(`/trips/${created}`)
  return result
}

export async function updateTrip(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z
      .object({
        id: uuid,
        ...tripFields,
        buffer: percent,
        cash_share: percent,
        fx_rate: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().positive().max(1e9).nullable()),
        notes: text(2000),
        ...Object.fromEntries(DAILY_KEYS.map((k) => [`daily_${k}`, optionalNumber(1e9)])),
      })
      .safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const v = parsed.data as typeof parsed.data & Record<string, number | null>
    if (v.end_date < v.start_date) return fail("The trip has to end on or after the day it starts")
    if (diffDays(v.end_date, v.start_date) > 366) return fail("Trips can be up to a year long")

    const daily = Object.fromEntries(DAILY_KEYS.flatMap((k) => (v[`daily_${k}`] != null ? [[k, v[`daily_${k}`]]] : [])))
    const err = dbError(
      (
        await supabase
          .from("trips")
          .update({
            name: v.name,
            start_date: v.start_date,
            end_date: v.end_date,
            travellers: v.travellers,
            style: v.style,
            buffer: (v.buffer ?? 10) / 100,
            cash_share: v.cash_share == null ? null : v.cash_share / 100,
            fx_rate: v.fx_rate,
            notes: v.notes || null,
            daily: Object.keys(daily).length ? daily : null,
          })
          .eq("id", v.id)
      ).error,
    )
    if (err) return err
    await syncGoal(supabase, v.id, currency)
    refresh()
    return ok("Trip updated")
  })
}

/** Switching style resets the daily amounts to that style's preset. */
export async function setTripStyle(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z.object({ id: uuid, style: z.enum(STYLES) }).safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const err = dbError((await supabase.from("trips").update({ style: parsed.data.style, daily: null }).eq("id", parsed.data.id)).error)
    if (err) return err
    await syncGoal(supabase, parsed.data.id, currency)
    refresh()
    return ok()
  })
}

export async function deleteTrip(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  let done = false
  const result = await withOwner(async ({ supabase }) => {
    const id = uuid.safeParse(form.get("id"))
    if (!id.success) return fail("Invalid trip")
    const { data: trip } = await supabase.from("trips").select("goal_id").eq("id", id.data).single()
    const err = dbError((await supabase.from("trips").delete().eq("id", id.data)).error)
    if (err) return err
    if (trip?.goal_id) await supabase.from("savings_goals").delete().eq("id", trip.goal_id)
    done = true
    refresh()
    return ok("Trip deleted")
  })
  if (done) redirect("/trips")
  return result
}

export async function addTripCost(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z
      .object({
        trip_id: uuid,
        category: z.enum(COST_CATEGORIES),
        name: name(),
        amount: z.string().trim().min(1, "Enter an amount").max(40),
        in: z.enum(["home", "local"]),
        paid: z.string().trim().max(40).optional(),
      })
      .safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const v = parsed.data

    let amount_cents: number
    let paid_cents = 0
    let local_amount: number | null = null
    if (v.in === "home") {
      const c = money(currency, "any").safeParse(v.amount)
      if (!c.success || c.data < 0) return fail("Enter a valid amount")
      amount_cents = c.data
      if (v.paid) {
        const p = money(currency, "any").safeParse(v.paid)
        if (!p.success || p.data < 0) return fail("Check the amount paid so far")
        paid_cents = p.data
      }
    } else {
      const { data: trip } = await supabase.from("trips").select("currency, fx_rate").eq("id", v.trip_id).single()
      if (!trip) return fail("Trip not found")
      const local = Number(v.amount.replace(/[^\d.]/g, ""))
      if (!(local >= 0) || local > 1e12) return fail("Enter a valid amount")
      const rate = await rateFor({ currency: trip.currency, fx_rate: trip.fx_rate == null ? null : Number(trip.fx_rate) }, currency)
      if (!rate) return fail(`Couldn't get an exchange rate for ${trip.currency}. Set one in the trip settings, or enter the amount in ${currency}.`)
      amount_cents = Math.round((local / rate) * 10 ** minorUnits(currency))
      local_amount = local || null
      if (v.paid) {
        const paidLocal = Number(v.paid.replace(/[^\d.]/g, ""))
        if (!(paidLocal >= 0)) return fail("Check the amount paid so far")
        // Same rate as the cost, so paying it all in yen comes out exactly fully paid.
        paid_cents = paidLocal >= local ? amount_cents : Math.round((paidLocal / rate) * 10 ** minorUnits(currency))
      }
    }
    if (paid_cents > amount_cents) return fail("You can't have paid more than it costs")

    const err = dbError((await supabase.from("trip_costs").insert({ trip_id: v.trip_id, category: v.category, name: v.name, amount_cents, local_amount, paid_cents })).error)
    if (err) return err
    await syncGoal(supabase, v.trip_id, currency)
    refresh()
    return ok("Added")
  })
}

export async function toggleTripCostPaid(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const id = uuid.safeParse(form.get("id"))
    if (!id.success) return fail("Invalid cost")
    const { data: cost } = await supabase.from("trip_costs").select("trip_id, amount_cents, paid_cents").eq("id", id.data).single()
    if (!cost) return fail("Not found")
    const fullyPaid = Number(cost.paid_cents) >= Number(cost.amount_cents)
    const err = dbError(
      (
        await supabase
          .from("trip_costs")
          .update({ paid_cents: fullyPaid ? 0 : cost.amount_cents })
          .eq("id", id.data)
      ).error,
    )
    if (err) return err
    await syncGoal(supabase, cost.trip_id, currency)
    refresh()
    return ok(fullyPaid ? "Marked as not paid" : "Marked as paid")
  })
}

/** Records how much of a cost is paid so far (a deposit, an instalment, or all of it). */
export async function setTripCostPaid(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z.object({ id: uuid, paid: money(currency, "any") }).safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { id, paid } = parsed.data
    const { data: cost } = await supabase.from("trip_costs").select("trip_id, amount_cents").eq("id", id).single()
    if (!cost) return fail("Not found")
    if (paid < 0) return fail("Check the amount paid")
    if (paid > Number(cost.amount_cents)) return fail("That's more than it costs")
    const err = dbError((await supabase.from("trip_costs").update({ paid_cents: paid }).eq("id", id)).error)
    if (err) return err
    await syncGoal(supabase, cost.trip_id, currency)
    refresh()
    return ok(paid >= Number(cost.amount_cents) ? "Paid in full" : paid === 0 ? "Marked as not paid" : "Payment updated")
  })
}

/** Link the trip to its own account (or none). The goal moves to that account too. */
export async function setTripAccount(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase }) => {
    const parsed = z.object({ id: uuid, account_id: z.preprocess((v) => (v === "" || v == null ? null : v), uuid.nullable()) }).safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { id, account_id } = parsed.data
    const { data: trip, error } = await supabase.from("trips").update({ account_id }).eq("id", id).select("goal_id").single()
    const err = dbError(error)
    if (err) return err
    if (account_id && trip?.goal_id) await supabase.from("savings_goals").update({ account_id }).eq("id", trip.goal_id)
    refresh()
    return ok(account_id ? "Trip account linked" : "Trip account unlinked")
  })
}

/** "There's $X in it now": the same as editing the balance on the Accounts page. */
export async function setTripAccountBalance(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z.object({ account_id: uuid, balance: money(currency, "any") }).safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { account_id, balance } = parsed.data
    const err = dbError((await supabase.from("accounts").update({ opening_balance_cents: balance, balance_as_of: new Date().toISOString() }).eq("id", account_id)).error)
    if (err) return err
    refresh()
    return ok("Balance updated")
  })
}

/** Spending money as a set total (e.g. "$4,000 tops"), or blank to go back to the daily estimate. */
export async function setTripBudget(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z.object({ id: uuid, budget: z.preprocess((v) => (v === "" || v == null ? null : v), money(currency).nullable()) }).safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { id, budget } = parsed.data
    const err = dbError((await supabase.from("trips").update({ spending_budget_cents: budget }).eq("id", id)).error)
    if (err) return err
    await syncGoal(supabase, id, currency)
    refresh()
    return ok(budget ? "Spending budget set" : "Back to the daily estimate")
  })
}

/** Foreign cash already bought, and (optionally) what it cost. */
export async function setTripCash(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z
      .object({
        id: uuid,
        local: z.preprocess((v) => (typeof v === "string" ? v.replace(/[^\d.]/g, "") : v), z.coerce.number().min(0).max(1e12)),
        cost: z.preprocess((v) => (v === "" || v == null ? null : v), money(currency, "any").nullable()),
      })
      .safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { id, local, cost } = parsed.data
    if (cost != null && cost < 0) return fail("Check what it cost")
    const err = dbError(
      (
        await supabase
          .from("trips")
          .update({ cash_have_local: local || null, cash_have_cents: local ? cost : null })
          .eq("id", id)
      ).error,
    )
    if (err) return err
    await syncGoal(supabase, id, currency)
    refresh()
    return ok(local ? "Cash saved" : "Cash cleared")
  })
}

export async function deleteTripCost(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const id = uuid.safeParse(form.get("id"))
    if (!id.success) return fail("Invalid cost")
    const { data: cost } = await supabase.from("trip_costs").select("trip_id").eq("id", id.data).single()
    const err = dbError((await supabase.from("trip_costs").delete().eq("id", id.data)).error)
    if (err) return err
    if (cost) await syncGoal(supabase, cost.trip_id, currency)
    refresh()
    return ok("Removed")
  })
}

// ---- Trip mode --------------------------------------------------------------------------------

const localAmount = z.preprocess((v) => (typeof v === "string" ? v.replace(/[^\d.]/g, "") : v), z.coerce.number().positive("Enter an amount").max(1e12))

/** Log money spent (or cash taken out) while away, in the local currency. */
export async function addTripSpend(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z
      .object({
        trip_id: uuid,
        spent_on: isoDate,
        kind: z.enum(["spend", "withdrawal"]),
        category: z.preprocess((v) => (v === "" || v == null ? null : v), z.enum(DAILY_KEYS).nullable()),
        method: z.enum(["cash", "card"]),
        amount: localAmount,
        note: text(120),
      })
      .safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const v = parsed.data
    if (v.kind === "spend" && !v.category) return fail("Pick what it was for")
    const { data: trip } = await supabase.from("trips").select("fx_rate, currency").eq("id", v.trip_id).single()
    if (!trip) return fail("Trip not found")
    const rate = await rateFor({ fx_rate: trip.fx_rate == null ? null : Number(trip.fx_rate), currency: trip.currency }, currency)
    const amount_cents = rate ? Math.round((v.amount / rate) * 10 ** minorUnits(currency)) : 0
    // A withdrawal isn't spending: no category, and it comes off a card.
    const withdrawal = v.kind === "withdrawal"
    const row = {
      trip_id: v.trip_id,
      spent_on: v.spent_on,
      kind: v.kind,
      category: withdrawal ? null : v.category,
      method: withdrawal ? ("card" as const) : v.method,
      amount_local: v.amount,
      amount_cents,
      note: v.note || null,
    }
    const err = dbError((await supabase.from("trip_spends").insert(row)).error)
    if (err) return err
    refresh()
    return ok(v.kind === "withdrawal" ? "Cash withdrawal logged" : "Logged")
  })
}

export async function deleteTripSpend(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase }) => {
    const id = uuid.safeParse(form.get("id"))
    if (!id.success) return fail("Invalid entry")
    const err = dbError((await supabase.from("trip_spends").delete().eq("id", id.data)).error)
    if (err) return err
    refresh()
    return ok("Removed")
  })
}
