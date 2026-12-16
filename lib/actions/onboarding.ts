"use server"

import { revalidatePath } from "next/cache"
import { ownerOrError } from "@/lib/auth"
import { onboardingSchema, type OnboardingPayload } from "@/lib/onboarding"
import { firstIssue } from "@/lib/validation"

function validTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export async function completeOnboarding(input: OnboardingPayload): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await ownerOrError()
  if ("error" in auth) return { ok: false, error: auth.error }

  const parsed = onboardingSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) }
  if (!validTimeZone(parsed.data.timezone)) return { ok: false, error: "Unknown timezone" }

  const { error } = await auth.supabase.rpc("complete_onboarding", { p: parsed.data })
  if (error) {
    console.error("[onboarding]", error.code, error.message)
    return { ok: false, error: error.code === "P0001" ? error.message : "Couldn't save your answers. Nothing was changed, so you can try again." }
  }
  revalidatePath("/", "layout")
  return { ok: true }
}
