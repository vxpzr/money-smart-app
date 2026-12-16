"use client"

import { CheckCircle2, Fingerprint } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { createPasskey } from "@/components/passkey-client"
import { RecoveryCodes } from "@/components/recovery-codes"
import { Button, Field, Input } from "@/components/ui"

export function EnrollFlow() {
  const router = useRouter()
  const [codes, setCodes] = useState<string[] | null>(null)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function addPasskey(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setPending(true)
    const res = await createPasskey(String(new FormData(e.currentTarget).get("name") || "Passkey"))
    setPending(false)
    if (!res.ok) return setError(res.error)
    setCodes(res.recoveryCodes ?? [])
  }

  if (!codes)
    return (
      <form onSubmit={addPasskey} className="grid gap-4">
        <Field label="Name this passkey" hint="So you can tell your devices apart later.">
          <Input name="name" defaultValue="My laptop" maxLength={60} required />
        </Field>
        <Button type="submit" disabled={pending}>
          <Fingerprint aria-hidden />
          {pending ? "Waiting for your device…" : "Create passkey"}
        </Button>
        {error ? (
          <p role="alert" className="text-danger text-sm">
            {error}
          </p>
        ) : null}
      </form>
    )

  return (
    <div className="grid gap-4">
      <p className="text-ok flex items-center gap-2 text-sm">
        <CheckCircle2 className="size-4" aria-hidden /> Passkey added.
      </p>
      {codes.length ? (
        <>
          <p className="text-sm">
            <strong>Save your recovery codes.</strong> If you lose this device, one of these gets you back in.
          </p>
          <RecoveryCodes codes={codes} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I&apos;ve saved them somewhere safe
          </label>
        </>
      ) : null}
      <Button
        disabled={codes.length > 0 && !saved}
        onClick={() => {
          router.replace("/dashboard")
          router.refresh()
        }}
      >
        Continue to Money Smart
      </Button>
    </div>
  )
}
