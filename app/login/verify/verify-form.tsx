"use client"

import { Fingerprint, LifeBuoy } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { signInWithPasskey } from "@/components/passkey-client"
import { Button, Field, Input } from "@/components/ui"
import { verifyRecoveryCode } from "@/lib/actions/passkeys"
import { createClient } from "@/lib/supabase/client"

export function VerifyForm({ next }: { next: string }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [showRecovery, setShowRecovery] = useState(false)

  function done() {
    router.replace(next)
    router.refresh()
  }

  async function verifyPasskey() {
    setError(null)
    setPending(true)
    const res = await signInWithPasskey()
    setPending(false)
    if (!res.ok) {
      // The usual cause: a passkey made on another address (e.g. localhost) can't be used here.
      setError(`${res.error} If you set up your passkey on a different web address, it won't work on this one: use a recovery code, then add a passkey for this site in Settings.`)
      setShowRecovery(true)
      return
    }
    done()
  }

  async function verifyCode(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setPending(true)
    const res = await verifyRecoveryCode(String(new FormData(e.currentTarget).get("code") ?? ""))
    setPending(false)
    if (!res.ok) return setError(res.error)
    done()
  }

  async function signOut() {
    await createClient().auth.signOut({ scope: "local" })
    router.replace("/login")
    router.refresh()
  }

  return (
    <div className="grid gap-4">
      <Button onClick={verifyPasskey} disabled={pending} autoFocus>
        <Fingerprint aria-hidden />
        {pending && !showRecovery ? "Waiting for your passkey…" : "Use passkey"}
      </Button>

      {showRecovery ? (
        <form onSubmit={verifyCode} className="grid gap-3">
          <Field label="Recovery code" hint="One of the codes you saved when you set up your passkey. Each works once.">
            <Input name="code" autoComplete="off" spellCheck={false} maxLength={40} required autoFocus placeholder="xxxxx-xxxxx-xxxx" className="font-mono" />
          </Field>
          <Button type="submit" variant="secondary" disabled={pending}>
            Use recovery code
          </Button>
        </form>
      ) : (
        <Button variant="ghost" onClick={() => setShowRecovery(true)}>
          <LifeBuoy aria-hidden /> Lost your passkey? Use a recovery code
        </Button>
      )}

      {error ? (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      ) : null}

      <button onClick={signOut} className="text-muted text-sm underline-offset-4 hover:underline">
        Sign out
      </button>
    </div>
  )
}
