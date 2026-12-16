"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { Button, Field, Input } from "@/components/ui"
import { safeNext } from "@/lib/safe-next"
import { createClient } from "@/lib/supabase/client"

export function LoginForm({ next }: { next: string }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setPending(true)
    const form = new FormData(e.currentTarget)
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    })
    if (error) {
      setPending(false)
      // Same message for every failure so it doesn't reveal which part was wrong.
      setError(error.status === 429 ? "Too many attempts. Wait a few minutes and try again." : "Email or password is incorrect.")
      return
    }
    // The proxy sends us on to the passkey step (or first-time enrolment).
    router.replace(`/login/verify?next=${encodeURIComponent(safeNext(next))}`)
    router.refresh()
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <Field label="Email">
        <Input name="email" type="email" autoComplete="username webauthn" required autoFocus />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" autoComplete="current-password" required minLength={8} />
      </Field>
      {error ? (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Signing in…" : "Continue"}
      </Button>
    </form>
  )
}
