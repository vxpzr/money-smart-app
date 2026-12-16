"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { dbError, withOwner } from "@/lib/actions/shared"
import { isLoanType } from "@/lib/debt"
import { accountType, checkbox, color, fail, firstIssue, formObject, money, name, ok, optionalUuid, uuid, type ActionResult } from "@/lib/validation"

function refresh() {
  revalidatePath("/", "layout")
}

export async function saveAccount(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z
      .object({
        id: optionalUuid,
        name: name(),
        type: accountType,
        balance: z.preprocess((v) => (v === "" || v == null ? "0" : v), money(currency, "any")),
        archived: checkbox,
        interest_rate: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0, "Interest can't be negative").max(100, "That's over 100%").nullable()),
        min_repayment: z.preprocess((v) => (v === "" || v == null ? null : v), money(currency).nullable()),
      })
      .safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { id, balance, interest_rate, min_repayment, ...fields } = parsed.data
    // Interest and repayments belong to loans. HECS keeps its own settings in these columns (see
    // saveHecs), so it's left alone; any other type clears them.
    const loan = isLoanType(fields.type)
    const rest =
      fields.type === "hecs"
        ? fields
        : loan && !form.has("interest_rate")
          ? fields
          : { ...fields, interest_rate: loan ? interest_rate : null, min_repayment_cents: loan ? min_repayment : null }
    // The balance entered is "what's in the account right now". Earlier transactions are already
    // inside it, so it becomes the new starting point (see account_balances.balance_as_of).
    let row: typeof rest & { opening_balance_cents?: number; balance_as_of?: string } = rest
    if (!id) row = { ...rest, opening_balance_cents: balance }
    else {
      const { data: current, error: readErr } = await supabase.from("account_balances").select("balance_cents").eq("id", id).single()
      if (readErr || !current) return fail("Account not found")
      if (Number(current.balance_cents) !== balance) row = { ...rest, opening_balance_cents: balance, balance_as_of: new Date().toISOString() }
    }
    const { error } = id ? await supabase.from("accounts").update(row).eq("id", id) : await supabase.from("accounts").insert(row)
    const err = dbError(error)
    if (err) return err
    refresh()
    return ok(id ? "Account updated" : "Account added")
  })
}

/** HECS/HELP settings: indexation rate (kept in interest_rate) and extra repayments a month. */
export async function saveHecs(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z
      .object({
        id: uuid,
        indexation: z.coerce.number().min(0, "Indexation can't be negative").max(20, "That's a very high rate"),
        extra: z.preprocess((v) => (v === "" || v == null ? null : v), money(currency).nullable()),
      })
      .safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { id, indexation, extra } = parsed.data
    const err = dbError((await supabase.from("accounts").update({ interest_rate: indexation, min_repayment_cents: extra }).eq("id", id).eq("type", "hecs")).error)
    if (err) return err
    revalidatePath("/", "layout")
    return ok("HECS updated")
  })
}

export async function deleteAccount(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase }) => {
    const id = uuid.safeParse(form.get("id"))
    if (!id.success) return fail("Invalid account")
    const { count } = await supabase.from("transactions").select("id", { count: "exact", head: true }).eq("account_id", id.data)
    if (count) return fail(`This account has ${count} transactions. Archive it instead, or delete those first.`)
    const err = dbError((await supabase.from("accounts").delete().eq("id", id.data)).error)
    if (err) return err
    refresh()
    return ok("Account deleted")
  })
}

export async function saveCategory(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase }) => {
    const parsed = z.object({ id: optionalUuid, name: name(60), kind: z.enum(["expense", "income"]), color, archived: checkbox }).safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { id, ...row } = parsed.data
    const { error } = id ? await supabase.from("categories").update(row).eq("id", id) : await supabase.from("categories").insert(row)
    const err = dbError(error)
    if (err) return err
    refresh()
    return ok(id ? "Category updated" : "Category added")
  })
}

export async function deleteCategory(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase }) => {
    const id = uuid.safeParse(form.get("id"))
    if (!id.success) return fail("Invalid category")
    const err = dbError((await supabase.from("categories").delete().eq("id", id.data)).error)
    if (err) return err
    refresh()
    return ok("Category deleted. Its transactions are now uncategorised.")
  })
}
