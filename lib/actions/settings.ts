"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"
import { dbError, withOwner } from "@/lib/actions/shared"
import { ownerOrError, requestMeta } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { isISODate } from "@/lib/dates"
import { EMPLOYMENT, HOUSING, RELATIONSHIP } from "@/lib/onboarding"
import { type ActionResult, fail, firstIssue, formObject, money, ok, text } from "@/lib/validation"

function validCurrency(code: string) {
  try {
    new Intl.NumberFormat("en", { style: "currency", currency: code })
    return true
  } catch {
    return false
  }
}
function validLocale(tag: string) {
  try {
    return Intl.NumberFormat.supportedLocalesOf([tag]).length > 0
  } catch {
    return false
  }
}
function validTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export async function saveProfile(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase, currency }) => {
    const parsed = z
      .object({
        display_name: z.preprocess((v) => (v === "" ? null : v), text(80).nullable()),
        currency: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z]{3}$/)
          .refine(validCurrency, "Unknown currency code"),
        locale: z.string().trim().min(2).max(35).refine(validLocale, "Unknown locale"),
        timezone: z.string().trim().max(64).refine(validTimeZone, "Unknown timezone"),
        date_format: z.enum(["dd/MM/yyyy", "MM/dd/yyyy", "yyyy-MM-dd"]),
        date_of_birth: z.preprocess((v) => (v === "" ? null : v), z.string().refine(isISODate, "Enter a valid date").nullable()),
        relationship: z.preprocess((v) => (v === "" ? null : v), z.enum(RELATIONSHIP.map((r) => r.value) as [string, ...string[]]).nullable()),
        dependants: z.coerce.number().int().min(0).max(20),
        employment: z.preprocess((v) => (v === "" ? null : v), z.enum(EMPLOYMENT.map((r) => r.value) as [string, ...string[]]).nullable()),
        housing: z.preprocess((v) => (v === "" ? null : v), z.enum(HOUSING.map((r) => r.value) as [string, ...string[]]).nullable()),
        annual_income_cents: z.preprocess((v) => (v === "" || v == null ? null : v), money(currency).nullable()),
        reminder_days: z.coerce.number().int().min(0).max(30),
      })
      .safeParse(formObject(form))
    if (!parsed.success) return fail(firstIssue(parsed.error))
    const err = dbError((await supabase.from("profiles").update(parsed.data).not("user_id", "is", null)).error)
    if (err) return err
    await supabase.from("audit_log").insert({ event: "settings_changed", ...(await requestMeta()) })
    revalidatePath("/", "layout")
    return ok("Settings saved")
  })
}

export async function deleteAllData(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return withOwner(async ({ supabase }) => {
    if (form.get("confirm") !== "DELETE") return fail("Type DELETE to confirm")
    const err = dbError((await supabase.rpc("delete_all_my_data")).error)
    if (err) return err
    revalidatePath("/", "layout")
    return ok("All data deleted")
  })
}

export async function signOut() {
  const supabase = await createClient()
  const auth = await ownerOrError()
  if (!("error" in auth)) await auth.supabase.from("audit_log").insert({ event: "sign_out", ...(await requestMeta()) })
  await supabase.auth.signOut({ scope: "local" })
  redirect("/login")
}

/** Ends every session on every device. */
export async function signOutEverywhere() {
  const supabase = await createClient()
  const auth = await ownerOrError()
  if (!("error" in auth)) await auth.supabase.from("audit_log").insert({ event: "sign_out", ...(await requestMeta()) })
  await supabase.auth.signOut({ scope: "global" })
  redirect("/login")
}
