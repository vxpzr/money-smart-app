"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { dbError, withOwner } from "@/lib/actions/shared"
import { checkbox, color, fail, firstIssue, formObject, isoDate, money, name, ok, optionalIsoDate, optionalUuid, text, uuid, type ActionResult } from "@/lib/validation"

function refresh() {
  revalidatePath("/", "layout")
}

// ---- Budgets -------------------------------------------------------------------------------

export async function saveBudget(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z.object({ category_id: uuid, limit: money(currency) }).safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { error } = await supabase.from("budgets").upsert({ category_id: parsed.data.category_id, monthly_limit_cents: parsed.data.limit }, { onConflict: "user_id,category_id" })
    const err = dbError(error)
    if (err) return err
    refresh()
    return ok("Budget saved")
  })
}

export async function deleteBudget(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase }) => {
    const id = uuid.safeParse(form.get("id"))
    if (!id.success) return fail("Invalid budget")
    const err = dbError((await supabase.from("budgets").delete().eq("id", id.data)).error)
    if (err) return err
    refresh()
    return ok("Budget removed")
  })
}

// ---- Savings goals -------------------------------------------------------------------------

export async function saveGoal(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z
      .object({
        id: optionalUuid,
        name: name(),
        target: money(currency),
        target_date: optionalIsoDate,
        account_id: optionalUuid,
        color,
        archived: checkbox,
        kind: z.enum(["general", "emergency"]).optional(),
      })
      .safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { id, target, kind, ...rest } = parsed.data
    // Kind is only set when creating (the emergency fund button); editing keeps it.
    const row = { ...rest, target_cents: target, ...(id || !kind ? {} : { kind }) }
    const { error } = id ? await supabase.from("savings_goals").update(row).eq("id", id) : await supabase.from("savings_goals").insert(row)
    const err = dbError(error)
    if (err) return error?.code === "23505" && kind === "emergency" ? fail("You already have an emergency fund") : err
    refresh()
    return ok(id ? "Goal updated" : kind === "emergency" ? "Emergency fund started" : "Goal created")
  })
}

export async function deleteGoal(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase }) => {
    const id = uuid.safeParse(form.get("id"))
    if (!id.success) return fail("Invalid goal")
    const err = dbError((await supabase.from("savings_goals").delete().eq("id", id.data)).error)
    if (err) return err
    refresh()
    return ok("Goal deleted")
  })
}

export async function addContribution(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z
      .object({
        goal_id: uuid,
        direction: z.enum(["add", "withdraw"]),
        amount: money(currency),
        contributed_on: isoDate,
        note: text(300),
      })
      .safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const { direction, amount, ...rest } = parsed.data
    const err = dbError((await supabase.from("goal_contributions").insert({ ...rest, amount_cents: direction === "add" ? amount : -amount })).error)
    if (err) return err
    refresh()
    return ok(direction === "add" ? "Added to goal" : "Withdrawal recorded")
  })
}

export async function deleteContribution(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase }) => {
    const id = uuid.safeParse(form.get("id"))
    if (!id.success) return fail("Invalid entry")
    const err = dbError((await supabase.from("goal_contributions").delete().eq("id", id.data)).error)
    if (err) return err
    refresh()
    return ok("Removed")
  })
}
