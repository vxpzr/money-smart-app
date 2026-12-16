import "server-only"
import { createHash, randomBytes } from "node:crypto"
import { headers } from "next/headers"
import { isOwnerEmail, requestMeta } from "@/lib/auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

// Server half of the app's own passkey system. See supabase/migrations/*_own_passkeys.sql for how
// the database enforces it.

export type PasskeyRow = {
  id: string
  user_id: string
  credential_id: string
  public_key: string
  counter: number
  transports: string[]
  device_type: "singleDevice" | "multiDevice"
  backed_up: boolean
  name: string
  created_at: string
  last_used_at: string | null
}

/** The signed-in owner's Supabase session (password step done; second factor not required). */
export async function passwordSession() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims as { sub?: string; email?: string; session_id?: string } | undefined
  if (!claims?.sub || !claims.session_id || !isOwnerEmail(claims.email)) return null
  return { supabase, userId: claims.sub, sessionId: claims.session_id, email: claims.email! }
}

export async function isSessionVerified(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.rpc("second_factor_ok")
  return data === true
}

/** Relying party = this site. APP_ORIGIN pins it in production; otherwise it's the request host. */
export async function relyingParty() {
  const h = await headers()
  const fromRequest = `${h.get("x-forwarded-proto")?.split(",")[0] ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`
  const origin = (process.env.APP_ORIGIN || fromRequest).replace(/\/$/, "")
  return { origin, rpID: new URL(origin).hostname, rpName: "Money Smart" }
}

export async function listPasskeys(userId: string): Promise<PasskeyRow[]> {
  const { data, error } = await createAdminClient().from("passkeys").select("*").eq("user_id", userId).order("created_at")
  if (error) throw new Error(error.message)
  return data as PasskeyRow[]
}

export async function saveChallenge(userId: string, sessionId: string, kind: "register" | "authenticate", challenge: string) {
  const admin = createAdminClient()
  await admin.from("webauthn_challenges").delete().or(`expires_at.lt.${new Date().toISOString()},and(session_id.eq.${sessionId},kind.eq.${kind})`)
  const { error } = await admin.from("webauthn_challenges").insert({ user_id: userId, session_id: sessionId, kind, challenge })
  if (error) throw new Error(error.message)
}

/** Fetches and deletes the challenge in one go, so it can never be used twice. */
export async function consumeChallenge(userId: string, sessionId: string, kind: "register" | "authenticate") {
  const { data } = await createAdminClient()
    .from("webauthn_challenges")
    .delete()
    .eq("user_id", userId)
    .eq("session_id", sessionId)
    .eq("kind", kind)
    .gt("expires_at", new Date().toISOString())
    .select("challenge")
  return (data?.[0]?.challenge as string | undefined) ?? null
}

export async function markSessionVerified(userId: string, sessionId: string, method: "passkey" | "recovery_code" | "enrolment") {
  const { error } = await createAdminClient()
    .from("verified_sessions")
    .upsert({ session_id: sessionId, user_id: userId, method, verified_at: new Date().toISOString() })
  if (error) throw new Error(error.message)
}

type AuditEvent = "sign_in" | "passkey_added" | "passkey_removed" | "recovery_code_used" | "recovery_codes_generated"

export async function audit(userId: string, event: AuditEvent) {
  await createAdminClient().from("audit_log").insert({ user_id: userId, event, ...(await requestMeta()) })
}

// ---- Recovery codes -------------------------------------------------------------------------

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789" // no 0/o/1/l/i

export function normaliseCode(code: string) {
  return code.toLowerCase().replace(/[^a-z0-9]/g, "")
}

export function hashCode(code: string) {
  // Codes carry ~70 bits of randomness, so a fast hash is enough (no dictionary to attack).
  return createHash("sha256").update(`money-smart-recovery:${normaliseCode(code)}`).digest("hex")
}

function randomCode() {
  const bytes = randomBytes(14)
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("")
  return `${chars.slice(0, 5)}-${chars.slice(5, 10)}-${chars.slice(10, 14)}`
}

/** Replaces all recovery codes with 10 new ones and returns them (shown to the owner once). */
export async function regenerateRecoveryCodes(userId: string) {
  const codes = Array.from({ length: 10 }, randomCode)
  const admin = createAdminClient()
  await admin.from("recovery_codes").delete().eq("user_id", userId)
  const { error } = await admin.from("recovery_codes").insert(codes.map((c) => ({ user_id: userId, code_hash: hashCode(c) })))
  if (error) throw new Error(error.message)
  await audit(userId, "recovery_codes_generated")
  return codes
}

export async function remainingRecoveryCodes(userId: string) {
  const { count } = await createAdminClient().from("recovery_codes").select("id", { count: "exact", head: true }).eq("user_id", userId).is("used_at", null)
  return count ?? 0
}
