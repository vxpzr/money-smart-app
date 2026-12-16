import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { redirect } from "next/navigation"
import { headers } from "next/headers"
import { env } from "@/lib/env"
import { createClient } from "@/lib/supabase/server"

export type Claims = { sub: string; email?: string; aal?: string }

export function isOwnerEmail(email: string | undefined | null) {
  return !!email && email.trim().toLowerCase() === env.ownerEmail
}

/**
 * Every page and server action in the app goes through this. It re-checks on the server what the
 * proxy already enforced (defence in depth): signed in, the owner, and the passkey passed.
 * The database checks the same thing again with RLS.
 */
export async function requireOwner() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims as Claims | undefined
  if (!claims) redirect("/login")
  if (!isOwnerEmail(claims.email)) {
    await supabase.auth.signOut()
    redirect("/login?error=denied")
  }
  // Second factor = our own passkey check, recorded per session (see lib/passkeys.ts).
  const { data: verified } = await supabase.rpc("second_factor_ok")
  if (verified !== true) redirect("/login/verify")
  return { supabase, userId: claims.sub, email: claims.email! }
}

/** For server actions: same checks, but returns an error instead of redirecting mid-action. */
export async function ownerOrError(): Promise<{ error: string } | { supabase: SupabaseClient; userId: string }> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims as Claims | undefined
  if (!claims || !isOwnerEmail(claims.email)) return { error: "Your session has expired. Sign in again." }
  const { data: verified } = await supabase.rpc("second_factor_ok")
  if (verified !== true) return { error: "Your session has expired. Sign in again." }
  return { supabase, userId: claims.sub }
}

export async function requestMeta() {
  const h = await headers()
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || h.get("x-real-ip") || null
  return { ip: ip?.slice(0, 64) ?? null, user_agent: h.get("user-agent")?.slice(0, 400) ?? null }
}
