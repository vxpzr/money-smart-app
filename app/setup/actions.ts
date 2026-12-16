"use server"

import { createHash, timingSafeEqual } from "node:crypto"
import { redirect } from "next/navigation"
import { z } from "zod"
import { env } from "@/lib/env"
import { createClient, createSetupAdminClient } from "@/lib/supabase/server"
import { fail, firstIssue, type ActionResult } from "@/lib/validation"

function sameSecret(a: string, b: string) {
  // Hash first so lengths always match and nothing leaks through timing.
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest())
}

const schema = z
  .object({
    token: z.string().min(1, "Enter the setup token"),
    email: z.email("Enter a valid email").transform((e) => e.trim().toLowerCase()),
    password: z
      .string()
      .min(12, "Use at least 12 characters")
      .max(128)
      .refine((p) => /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p), "Mix upper case, lower case and numbers"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] })

export async function createOwner(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const admin = createSetupAdminClient()
  const expected = env.setupToken
  if (!admin || !expected) return fail("Setup is closed.")

  const parsed = schema.safeParse(Object.fromEntries(form))
  if (!parsed.success) return fail(firstIssue(parsed.error))
  const { token, email, password } = parsed.data

  // Slow down guessing a little; Vercel's firewall can rate-limit /setup too.
  await new Promise((r) => setTimeout(r, 400))
  if (!sameSecret(token, expected)) return fail("Setup token is incorrect.")
  if (email !== env.ownerEmail) return fail("Use the email set in OWNER_EMAIL.")

  const { data: existing } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 })
  if (existing && existing.users.length > 0) return fail("Setup is closed.")

  // The database trigger refuses a second user even if two requests race here.
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) {
    console.error("[setup]", error.message)
    return fail("Couldn't create the account. Check the server logs.")
  }

  const supabase = await createClient()
  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
  if (signInError) return fail("Account created. Sign in at /login.")
  redirect("/enroll")
}
