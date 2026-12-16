"use client"

import { startAuthentication, startRegistration, WebAuthnError } from "@simplewebauthn/browser"
import { passkeyAuthenticationOptions, passkeyRegistrationOptions, verifyPasskeyAuthentication, verifyPasskeyRegistration } from "@/lib/actions/passkeys"

type Outcome<T = object> = ({ ok: true } & T) | { ok: false; error: string }

function browserError(e: unknown): { ok: false; error: string } {
  if (e instanceof WebAuthnError || e instanceof Error) {
    if (e.name === "NotAllowedError" || e.name === "AbortError") return { ok: false, error: "The passkey prompt was cancelled or timed out." }
    if (e.name === "InvalidStateError") return { ok: false, error: "This device already has a passkey for Money Smart." }
    if (e.name === "SecurityError") return { ok: false, error: "Passkeys need a secure site (https or localhost)." }
  }
  console.error(e)
  return { ok: false, error: "Your browser couldn't complete the passkey step." }
}

/** Create a passkey on this device. Returns recovery codes when it's the first passkey. */
export async function createPasskey(name: string): Promise<Outcome<{ recoveryCodes: string[] | null }>> {
  const start = await passkeyRegistrationOptions()
  if (!start.ok) return start
  let response
  try {
    response = await startRegistration({ optionsJSON: start.options })
  } catch (e) {
    return browserError(e)
  }
  return verifyPasskeyRegistration(response, name)
}

/** Prove this session with an existing passkey. */
export async function signInWithPasskey(): Promise<Outcome> {
  const start = await passkeyAuthenticationOptions()
  if (!start.ok) return start
  let response
  try {
    response = await startAuthentication({ optionsJSON: start.options })
  } catch (e) {
    return browserError(e)
  }
  return verifyPasskeyAuthentication(response)
}
