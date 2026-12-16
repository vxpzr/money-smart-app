"use server"

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import {
  audit,
  consumeChallenge,
  hashCode,
  isSessionVerified,
  listPasskeys,
  markSessionVerified,
  passwordSession,
  regenerateRecoveryCodes,
  relyingParty,
  saveChallenge,
} from "@/lib/passkeys"
import { createAdminClient } from "@/lib/supabase/admin"

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string }

const EXPIRED = { ok: false as const, error: "Your session has expired. Sign in again." }
const b64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url")

function fail(e: unknown, message: string): { ok: false; error: string } {
  console.error("[passkeys]", e)
  return { ok: false, error: message }
}

/**
 * Who may add a passkey: the first one can be added straight after the password step (that's
 * first-run setup). Once one exists, adding more needs a session that already passed a passkey.
 */
async function canRegister(session: NonNullable<Awaited<ReturnType<typeof passwordSession>>>) {
  const existing = await listPasskeys(session.userId)
  if (existing.length === 0) return { existing, firstPasskey: true }
  return (await isSessionVerified(session.supabase)) ? { existing, firstPasskey: false } : null
}

// ---- Registration ----------------------------------------------------------------------------

export async function passkeyRegistrationOptions(): Promise<Result<{ options: PublicKeyCredentialCreationOptionsJSON }>> {
  const session = await passwordSession()
  if (!session) return EXPIRED
  try {
    const allowed = await canRegister(session)
    if (!allowed) return { ok: false, error: "Verify with an existing passkey first." }
    const rp = await relyingParty()
    const options = await generateRegistrationOptions({
      rpName: rp.rpName,
      rpID: rp.rpID,
      userName: session.email,
      userID: new TextEncoder().encode(session.userId),
      attestationType: "none",
      excludeCredentials: allowed.existing.map((p) => ({ id: p.credential_id, transports: p.transports })),
      authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
    })
    await saveChallenge(session.userId, session.sessionId, "register", options.challenge)
    return { ok: true, options }
  } catch (e) {
    return fail(e, "Couldn't start passkey setup.")
  }
}

export async function verifyPasskeyRegistration(
  response: RegistrationResponseJSON,
  rawName: string
): Promise<Result<{ recoveryCodes: string[] | null }>> {
  const session = await passwordSession()
  if (!session) return EXPIRED
  const name = z.string().trim().min(1).max(60).catch("Passkey").parse(rawName)
  try {
    const allowed = await canRegister(session)
    if (!allowed) return { ok: false, error: "Verify with an existing passkey first." }
    const challenge = await consumeChallenge(session.userId, session.sessionId, "register")
    if (!challenge) return { ok: false, error: "That took too long. Try again." }

    const rp = await relyingParty()
    const result = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      requireUserVerification: true,
    })
    if (!result.verified) return { ok: false, error: "The passkey couldn't be verified." }

    const info = result.registrationInfo
    const { error } = await createAdminClient()
      .from("passkeys")
      .insert({
        user_id: session.userId,
        credential_id: info.credential.id,
        public_key: b64url(info.credential.publicKey),
        counter: info.credential.counter,
        transports: info.credential.transports ?? [],
        device_type: info.credentialDeviceType,
        backed_up: info.credentialBackedUp,
        name,
      })
    if (error) return fail(error, error.code === "23505" ? "That passkey is already registered." : "Couldn't save the passkey.")
    await audit(session.userId, "passkey_added")

    // First passkey: the owner just proved possession of it, so this session counts as verified,
    // and they get recovery codes for the day the device is lost.
    let recoveryCodes: string[] | null = null
    if (allowed.firstPasskey) {
      await markSessionVerified(session.userId, session.sessionId, "enrolment")
      recoveryCodes = await regenerateRecoveryCodes(session.userId)
    }
    revalidatePath("/settings")
    return { ok: true, recoveryCodes }
  } catch (e) {
    return fail(e, "Passkey setup failed. Try again.")
  }
}

// ---- Authentication --------------------------------------------------------------------------

export async function passkeyAuthenticationOptions(): Promise<Result<{ options: PublicKeyCredentialRequestOptionsJSON }>> {
  const session = await passwordSession()
  if (!session) return EXPIRED
  try {
    const passkeys = await listPasskeys(session.userId)
    if (!passkeys.length) return { ok: false, error: "No passkey is set up yet." }
    const rp = await relyingParty()
    const options = await generateAuthenticationOptions({
      rpID: rp.rpID,
      allowCredentials: passkeys.map((p) => ({ id: p.credential_id, transports: p.transports })),
      userVerification: "required",
    })
    await saveChallenge(session.userId, session.sessionId, "authenticate", options.challenge)
    return { ok: true, options }
  } catch (e) {
    return fail(e, "Couldn't start passkey sign-in.")
  }
}

export async function verifyPasskeyAuthentication(response: AuthenticationResponseJSON): Promise<Result> {
  const session = await passwordSession()
  if (!session) return EXPIRED
  try {
    const challenge = await consumeChallenge(session.userId, session.sessionId, "authenticate")
    if (!challenge) return { ok: false, error: "That took too long. Try again." }

    const passkey = (await listPasskeys(session.userId)).find((p) => p.credential_id === response.id)
    if (!passkey) return { ok: false, error: "That passkey isn't registered here." }

    const rp = await relyingParty()
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      credential: {
        id: passkey.credential_id,
        publicKey: new Uint8Array(Buffer.from(passkey.public_key, "base64url")),
        counter: Number(passkey.counter),
        transports: passkey.transports,
      },
      requireUserVerification: true,
    })
    if (!result.verified) return { ok: false, error: "The passkey couldn't be verified." }

    // A counter that goes backwards suggests a cloned authenticator (synced passkeys report 0).
    const next = result.authenticationInfo.newCounter
    if (next !== 0 && next <= Number(passkey.counter)) return { ok: false, error: "This passkey looks cloned and was rejected." }

    await createAdminClient().from("passkeys").update({ counter: next, last_used_at: new Date().toISOString() }).eq("id", passkey.id)
    await markSessionVerified(session.userId, session.sessionId, "passkey")
    await audit(session.userId, "sign_in")
    return { ok: true }
  } catch (e) {
    return fail(e, "Passkey sign-in failed. Try again.")
  }
}

// ---- Recovery codes --------------------------------------------------------------------------

export async function verifyRecoveryCode(code: string): Promise<Result> {
  const session = await passwordSession()
  if (!session) return EXPIRED
  // A small fixed delay keeps scripted guessing slow (codes are ~70 bits, so it's belt and braces).
  await new Promise((r) => setTimeout(r, 500))
  if (typeof code !== "string" || code.length > 40) return { ok: false, error: "That code isn't valid." }
  try {
    const { data } = await createAdminClient()
      .from("recovery_codes")
      .update({ used_at: new Date().toISOString() })
      .eq("user_id", session.userId)
      .eq("code_hash", hashCode(code))
      .is("used_at", null)
      .select("id")
    if (!data?.length) return { ok: false, error: "That code isn't valid or was already used." }
    await markSessionVerified(session.userId, session.sessionId, "recovery_code")
    await audit(session.userId, "recovery_code_used")
    return { ok: true }
  } catch (e) {
    return fail(e, "Couldn't check that code.")
  }
}

/** Needs a verified session. Old codes stop working immediately. */
export async function newRecoveryCodes(): Promise<Result<{ codes: string[] }>> {
  const session = await passwordSession()
  if (!session || !(await isSessionVerified(session.supabase))) return EXPIRED
  try {
    return { ok: true, codes: await regenerateRecoveryCodes(session.userId) }
  } catch (e) {
    return fail(e, "Couldn't create new codes.")
  }
}

// ---- Management ------------------------------------------------------------------------------

export async function removePasskey(id: string): Promise<Result> {
  const session = await passwordSession()
  if (!session || !(await isSessionVerified(session.supabase))) return EXPIRED
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid passkey." }
  try {
    const passkeys = await listPasskeys(session.userId)
    if (!passkeys.some((p) => p.id === id)) return { ok: false, error: "Passkey not found." }
    if (passkeys.length <= 1) return { ok: false, error: "Add another passkey before removing your last one." }
    await createAdminClient().from("passkeys").delete().eq("id", id).eq("user_id", session.userId)
    await audit(session.userId, "passkey_removed")
    revalidatePath("/settings")
    return { ok: true }
  } catch (e) {
    return fail(e, "Couldn't remove the passkey.")
  }
}
