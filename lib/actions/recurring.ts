"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { dbError, withOwner } from "@/lib/actions/shared"
import { parts } from "@/lib/dates"
import { nextOccurrence, type Frequency } from "@/lib/recurrence"
import { checkbox, fail, firstIssue, formObject, frequency, isoDate, money, name, ok, optionalUuid, text, uuid, type ActionResult } from "@/lib/validation"

function refresh() {
  revalidatePath("/", "layout")
}

export async function saveRecurring(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z
      .object({
        id: optionalUuid,
        name: name(),
        kind: z.enum(["subscription", "bill", "income"]),
        amount: money(currency),
        typical: z.preprocess((v) => (v === "" || v === undefined ? null : v), money(currency).nullable()),
        frequency,
        interval_months: z.coerce.number().int().min(1).max(120).catch(1),
        next_due: isoDate,
        category_id: optionalUuid,
        account_id: optionalUuid,
        sinking_fund: checkbox,
        auto_pay: checkbox,
        active: z.preprocess((v) => (v === undefined ? true : v), checkbox),
        url: z.preprocess(
          (v) => (v === "" ? null : v),
          z
            .url({ protocol: /^https?$/ })
            .max(300)
            .nullable(),
        ),
        notes: z.preprocess((v) => (v === "" ? null : v), text(1000).nullable()),
      })
      .safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { id, amount, typical, ...rest } = parsed.data
    if (typical != null && rest.kind === "income" && typical < amount) return fail("Usual pay can't be less than the base amount")
    const typical_cents = rest.kind === "income" && typical != null && typical > amount ? typical : null
    const row = { ...rest, amount_cents: amount, typical_cents, anchor_day: parts(rest.next_due).d }
    const { error } = id ? await supabase.from("recurring_items").update(row).eq("id", id) : await supabase.from("recurring_items").insert(row)
    const err = dbError(error)
    if (err) return err
    if (rest.auto_pay) await supabase.rpc("run_auto_pay") // record it now if it's due today
    refresh()
    return ok(id ? "Updated" : "Added")
  })
}

export async function deleteRecurring(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase }) => {
    const id = uuid.safeParse(form.get("id"))
    if (!id.success) return fail("Invalid item")
    const err = dbError((await supabase.from("recurring_items").delete().eq("id", id.data)).error)
    if (err) return err
    refresh()
    return ok("Deleted")
  })
}

/** Logs the payment as a transaction and rolls the due date forward to the next occurrence. */
export async function markRecurringPaid(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z.object({ id: uuid, paid_on: isoDate, amount: money(currency), account_id: uuid }).safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const v = parsed.data

    const { data: item, error: readErr } = await supabase.from("recurring_items").select("next_due, frequency, interval_months, anchor_day").eq("id", v.id).single()
    if (readErr || !item) return fail("That item no longer exists.")

    const next = nextOccurrence(item.next_due, { frequency: item.frequency as Frequency, interval_months: item.interval_months, anchor_day: item.anchor_day })
    const { error } = await supabase.rpc("mark_recurring_paid", {
      p_item: v.id,
      p_paid_on: v.paid_on,
      p_amount_cents: v.amount,
      p_account: v.account_id,
      p_next_due: next,
    })
    const err = dbError(error)
    if (err) return err
    refresh()
    return ok("Marked as paid")
  })
}

/** Moves the due date on without logging a payment (e.g. skipped or paid elsewhere). */
export async function skipRecurring(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase }) => {
    const id = uuid.safeParse(form.get("id"))
    if (!id.success) return fail("Invalid item")
    const { data: item } = await supabase.from("recurring_items").select("next_due, frequency, interval_months, anchor_day").eq("id", id.data).single()
    if (!item) return fail("That item no longer exists.")
    const next = nextOccurrence(item.next_due, { frequency: item.frequency as Frequency, interval_months: item.interval_months, anchor_day: item.anchor_day })
    const err = dbError((await supabase.from("recurring_items").update({ next_due: next }).eq("id", id.data).eq("next_due", item.next_due)).error)
    if (err) return err
    refresh()
    return ok("Skipped to next due date")
  })
}

/** An auto-recorded payment that didn't actually go through as recorded. See auto_payment_not_paid(). */
export async function autoPaymentNotPaid(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const base = z.object({ id: uuid, reason: z.enum(["cancelled", "failed", "skipped", "amount", "other"]), update_future: checkbox }).safeParse(formObject(form))
    if (!base.success) return fail(firstIssue(base.error))
    let amount: number | null = null
    if (base.data.reason === "amount") {
      const a = money(currency).safeParse(form.get("amount"))
      if (!a.success) return fail(firstIssue(a.error))
      amount = a.data
    }
    const err = dbError(
      (
        await supabase.rpc("auto_payment_not_paid", {
          p_tx: base.data.id,
          p_reason: base.data.reason,
          p_amount_cents: amount,
          p_update_future: base.data.update_future,
        })
      ).error,
    )
    if (err) return err
    refresh()
    const msg = { cancelled: "Removed, and marked as cancelled", failed: "Removed. It's due again", skipped: "Removed", amount: "Amount fixed", other: "Removed" }
    return ok(msg[base.data.reason])
  })
}
