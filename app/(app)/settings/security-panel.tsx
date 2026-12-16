"use client"

import { PresenceItem, PresenceList } from "@/components/presence-list"
import { Fingerprint, KeyRound, Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { createPasskey } from "@/components/passkey-client"
import { RecoveryCodes } from "@/components/recovery-codes"
import { Button, Card, CardTitle, Input } from "@/components/ui"
import { newRecoveryCodes, removePasskey } from "@/lib/actions/passkeys"

export type PasskeySummary = {
  id: string
  name: string
  created_at: string
  last_used_at: string | null
  backed_up: boolean
}

export function SecurityPanel({ passkeys, codesLeft, locale }: { passkeys: PasskeySummary[]; codesLeft: number; locale: string }) {
  const router = useRouter()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState("")
  const [codes, setCodes] = useState<string[] | null>(null)
  const [pending, setPending] = useState(false)
  const [asking, setAsking] = useState<{ message: string; label: string; run: () => void } | null>(null)
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" })

  async function add() {
    setPending(true)
    const res = await createPasskey(name.trim() || "Passkey")
    setPending(false)
    if (!res.ok) return toast.error(res.error)
    toast.success("Passkey added")
    setAdding(false)
    setName("")
    router.refresh()
  }

  function remove(p: PasskeySummary) {
    setAsking({ message: `Remove "${p.name}"? That device won't be able to sign in any more.`, label: "Remove passkey", run: () => void doRemove(p) })
  }
  async function doRemove(p: PasskeySummary) {
    const res = await removePasskey(p.id)
    if (!res.ok) return toast.error(res.error)
    toast.success("Passkey removed")
    router.refresh()
  }

  function regenerate() {
    setAsking({ message: "Create 10 new recovery codes? Your old ones stop working.", label: "Create new codes", run: () => void doRegenerate() })
  }
  async function doRegenerate() {
    const res = await newRecoveryCodes()
    if (!res.ok) return toast.error(res.error)
    setCodes(res.codes)
    router.refresh()
  }

  return (
    <Card>
      <ConfirmDialog
        open={!!asking}
        message={asking?.message ?? ""}
        confirmLabel={asking?.label}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          asking?.run()
          setAsking(null)
        }}
      />
      <CardTitle>Sign-in security</CardTitle>
      <PresenceList as="ul" className="mb-4 grid gap-2">
        {passkeys.map((p) => (
          <PresenceItem as="li" key={p.id} className="bg-surface-2 flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <Fingerprint className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0">
                <span className="block truncate font-medium">{p.name}</span>
                <span className="text-muted block text-xs">
                  Added {date.format(new Date(p.created_at))}
                  {p.last_used_at ? ` · last used ${date.format(new Date(p.last_used_at))}` : ""}
                  {p.backed_up ? " · synced" : ""}
                </span>
              </span>
            </span>
            <Button variant="ghost" size="icon" onClick={() => remove(p)} aria-label={`Remove ${p.name}`}>
              <Trash2 aria-hidden />
            </Button>
          </PresenceItem>
        ))}
      </PresenceList>

      {passkeys.length === 1 ? <p className="text-warn mb-3 text-sm">Only one passkey. Add a second device (e.g. your phone) so losing one doesn&apos;t lock you out.</p> : null}

      {adding ? (
        <div className="mb-4 flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Device name, e.g. iPhone" maxLength={60} aria-label="Passkey name" autoFocus />
          <Button onClick={add} disabled={pending}>
            {pending ? "Waiting…" : "Create"}
          </Button>
          <Button variant="ghost" onClick={() => setAdding(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setAdding(true)} className="mb-4">
          <Fingerprint aria-hidden /> Add passkey
        </Button>
      )}

      <div className="border-border border-t pt-4">
        <p className="mb-2 flex items-center gap-2 text-sm">
          <KeyRound className="size-4" aria-hidden /> Recovery codes: <strong>{codesLeft}</strong> of 10 left
        </p>
        {codes ? (
          <RecoveryCodes codes={codes} />
        ) : (
          <Button variant="secondary" size="sm" onClick={regenerate}>
            Generate new codes
          </Button>
        )}
        {codesLeft <= 3 && !codes ? <p className="text-warn mt-2 text-xs">Running low. Generate a new set.</p> : null}
      </div>
    </Card>
  )
}
