import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { ownerOrError } from "@/lib/auth"
import { fail, type ActionResult } from "@/lib/validation"

type Ctx = { supabase: SupabaseClient; userId: string; currency: string }

/**
 * Wraps every mutating server action: re-verifies the owner + aal2 session, loads the currency
 * for money parsing, and turns unexpected errors into a generic message (details stay in logs,
 * never sent to the browser).
 */
export async function withOwner(fn: (ctx: Ctx) => Promise<ActionResult>): Promise<ActionResult> {
  const auth = await ownerOrError()
  if ("error" in auth) return fail(auth.error)
  try {
    const { data } = await auth.supabase.from("profiles").select("currency").single()
    return await fn({ supabase: auth.supabase, userId: auth.userId, currency: data?.currency ?? "AUD" })
  } catch (e) {
    console.error("[action]", e)
    return fail("Something went wrong. Please try again.")
  }
}

/** Maps a Postgres/PostgREST error to a safe, human message. */
export function dbError(error: { code?: string; message: string } | null, fallback = "Couldn't save that. Please try again."): ActionResult | null {
  if (!error) return null
  console.error("[db]", error.code, error.message)
  if (error.code === "23505") return fail("That already exists.")
  if (error.code === "23503") return fail("Something it refers to no longer exists. Refresh and try again.")
  if (error.code === "23514") return fail("One of the values isn't allowed.")
  if (error.code === "P0001") return fail(error.message.slice(0, 200))
  return fail(fallback)
}
