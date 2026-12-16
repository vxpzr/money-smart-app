"use server"

import { TAX_TAGS, type TaxTag } from "@/lib/tax"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { dbError, withOwner } from "@/lib/actions/shared"
import { hashRows } from "@/lib/csv"
import { addDays, diffDays } from "@/lib/dates"
import { fail, firstIssue, formObject, isoDate, money, ok, optionalUuid, text, uuid, type ActionResult } from "@/lib/validation"

function refresh() {
  revalidatePath("/", "layout")
}

export async function saveTransaction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z
      .object({
        id: optionalUuid,
        direction: z.enum(["out", "in"]),
        amount: money(currency, "positive"),
        occurred_on: isoDate,
        account_id: uuid,
        category_id: optionalUuid,
        payee: text(200),
        note: text(1000),
        tax_tag: z.preprocess((v) => (v === "" || v == null ? null : v), z.enum(TAX_TAGS.map((t) => t.value) as [TaxTag, ...TaxTag[]]).nullable()),
      })
      .safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { id, direction, amount, ...rest } = parsed.data
    const row = { ...rest, amount_cents: direction === "out" ? -amount : amount }

    const { error } = id ? await supabase.from("transactions").update(row).eq("id", id) : await supabase.from("transactions").insert(row)
    const err = dbError(error)
    if (err) return err
    refresh()
    return ok(id ? "Transaction updated" : "Transaction added")
  })
}

/** Quick "I just got paid" entry for people whose pay changes every time. */
export async function logPay(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z.object({ amount: money(currency, "positive"), occurred_on: isoDate, account_id: uuid, payee: text(200) }).safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { data: cats, error: catErr } = await supabase.from("categories").select("id, name").eq("kind", "income").eq("archived", false)
    if (catErr) return fail("Couldn't save that. Please try again.")
    const category = cats?.find((c) => c.name === "Salary") ?? cats?.[0]
    const { amount, ...rest } = parsed.data
    const err = dbError((await supabase.from("transactions").insert({ ...rest, payee: rest.payee || "Pay", amount_cents: amount, category_id: category?.id ?? null })).error)
    if (err) return err
    refresh()
    return ok("Pay logged")
  })
}

export async function deleteTransaction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase }) => {
    const id = uuid.safeParse(form.get("id"))
    if (!id.success) return fail("Invalid transaction")
    // Deleting one leg of a transfer removes both.
    const { data: tx } = await supabase.from("transactions").select("transfer_id").eq("id", id.data).maybeSingle()
    const { error } = tx?.transfer_id
      ? await supabase.from("transactions").delete().eq("transfer_id", tx.transfer_id)
      : await supabase.from("transactions").delete().eq("id", id.data)
    const err = dbError(error)
    if (err) return err
    refresh()
    return ok("Deleted")
  })
}

export async function createTransfer(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z
      .object({ from_account: uuid, to_account: uuid, amount: money(currency), occurred_on: isoDate, note: text(1000) })
      .refine((v) => v.from_account !== v.to_account, "Pick two different accounts")
      .safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const v = parsed.data
    const { error } = await supabase.rpc("create_transfer", {
      p_from_account: v.from_account,
      p_to_account: v.to_account,
      p_amount_cents: v.amount,
      p_occurred_on: v.occurred_on,
      p_note: v.note,
    })
    const err = dbError(error)
    if (err) return err
    refresh()
    return ok("Transfer recorded")
  })
}

const importSchema = z.object({
  account_id: uuid,
  rows: z
    .array(
      z.object({
        occurred_on: isoDate,
        amount_cents: z
          .number()
          .int()
          .refine((n) => n !== 0 && Math.abs(n) <= 1e13),
        payee: z.string().max(200),
        category_id: z.uuid().nullable(),
      }),
    )
    .min(1, "Nothing to import")
    .max(5000, "Import at most 5,000 rows at a time"),
  profile: z
    .object({ name: z.string().trim().min(1).max(60), mapping: z.record(z.string(), z.unknown()) })
    .nullable()
    .optional(),
})

export async function importTransactions(input: z.input<typeof importSchema>): Promise<ActionResult & { inserted?: number; skipped?: number }> {
  return withOwner(async ({ supabase }) => {
    const parsed = importSchema.safeParse(input)
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { account_id, rows, profile } = parsed.data

    const hashes = await hashRows(account_id, rows)
    let records = rows.map((r, i) => ({ ...r, account_id, import_hash: hashes[i]! }))

    // A bank row that matches an auto-pay payment (same amount, within 4 days) confirms it rather
    // than adding a second copy. The bank's date wins.
    const dates = records.map((r) => r.occurred_on).sort()
    const { data: autos } = await supabase
      .from("transactions")
      .select("id, amount_cents, occurred_on")
      .eq("account_id", account_id)
      .eq("auto_recorded", true)
      .gte("occurred_on", addDays(dates[0]!, -4))
      .lte("occurred_on", addDays(dates.at(-1)!, 4))
    const unmatched = [...(autos ?? [])]
    let matched = 0
    const rest: typeof records = []
    for (const r of records) {
      const i = unmatched.findIndex((t) => Number(t.amount_cents) === r.amount_cents && Math.abs(diffDays(t.occurred_on, r.occurred_on)) <= 4)
      if (i < 0) {
        rest.push(r)
        continue
      }
      const [t] = unmatched.splice(i, 1)
      const { error } = await supabase.from("transactions").update({ auto_recorded: false, occurred_on: r.occurred_on, import_hash: r.import_hash }).eq("id", t!.id)
      if (error) rest.push(r)
      else matched++
    }
    records = rest

    let inserted = 0
    for (let i = 0; i < records.length; i += 500) {
      const chunk = records.slice(i, i + 500)
      const { data, error } = await supabase.from("transactions").upsert(chunk, { onConflict: "user_id,import_hash", ignoreDuplicates: true }).select("id")
      const err = dbError(error, "Import failed part-way. Re-run it: rows already imported are skipped.")
      if (err) return err
      inserted += data?.length ?? 0
    }

    if (profile && JSON.stringify(profile.mapping).length <= 2000) {
      await supabase.from("csv_import_profiles").upsert({ name: profile.name, mapping: profile.mapping }, { onConflict: "user_id,name" })
    }

    refresh()
    const skipped = records.length - inserted
    return {
      ok: true,
      message: `Imported ${inserted} transaction${inserted === 1 ? "" : "s"}${matched ? `, matched ${matched} auto-pay payment${matched === 1 ? "" : "s"}` : ""}${skipped ? `, skipped ${skipped} already imported` : ""}`,
      inserted,
      skipped,
    }
  })
}
