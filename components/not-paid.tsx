"use client"

import { Undo2 } from "lucide-react"
import { useRef, useState } from "react"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { AnimatePresence, EASE_OUT, motion } from "@/components/motion"
import { FloatingPanel } from "@/components/popover"
import { Input } from "@/components/ui"
import { autoPaymentNotPaid } from "@/lib/actions/recurring"
import { cn } from "@/lib/utils"

const REASONS = [
  { value: "cancelled", label: "I cancelled it", hint: "Removes this payment and stops the subscription" },
  { value: "failed", label: "Payment failed or declined", hint: "Shows as due again so you can mark it paid when it goes through" },
  { value: "skipped", label: "Wasn't charged this time", hint: "Free month, paused or refunded. The schedule carries on" },
  { value: "amount", label: "Charged a different amount", hint: "Keep it, but fix the amount" },
  { value: "other", label: "Something else", hint: "Just remove this payment" },
] as const

/** "That auto payment didn't actually go through": asks why, then fixes things up accordingly. */
export function NotPaidButton({ txId, name, amount, compact }: { txId: string; name: string; amount: string; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<(typeof REASONS)[number]["value"]>("failed")
  const trigger = useRef<HTMLButtonElement>(null)

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          "text-muted hover:text-fg hover:bg-surface-2 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors",
          compact ? "size-8 justify-center" : "px-2 py-1",
          open && "bg-surface-2 text-fg",
        )}
        aria-label={compact ? `${name} wasn't paid` : undefined}
      >
        <Undo2 className="size-3.5" aria-hidden />
        {compact ? null : "Not paid?"}
      </button>
      <AnimatePresence>
        {open ? (
          <FloatingPanel
            anchor={trigger}
            width={320}
            role="dialog"
            aria-label={`Why wasn't ${name} paid?`}
            className="p-3"
            onClose={(refocus) => {
              setOpen(false)
              if (refocus) trigger.current?.focus()
            }}
          >
            <p className="mb-1 text-sm font-semibold">What happened?</p>
            <p className="text-muted mb-3 text-xs">
              {name} · {amount} was recorded automatically.
            </p>
            <ActionForm action={autoPaymentNotPaid} onSuccess={() => setOpen(false)} className="grid gap-1">
              <input type="hidden" name="id" value={txId} />
              <div role="radiogroup" aria-label="Reason" className="grid gap-1">
                {REASONS.map((r) => {
                  const on = reason === r.value
                  return (
                    <label
                      key={r.value}
                      className={cn(
                        "relative flex cursor-pointer gap-3 rounded-xl border p-2.5 transition-colors",
                        on ? "border-accent/60" : "hover:bg-surface-2 border-transparent",
                      )}
                    >
                      {on ? (
                        <motion.span
                          layoutId={`reason-${txId}`}
                          className="bg-accent/10 absolute inset-0 rounded-xl"
                          transition={{ type: "spring", stiffness: 500, damping: 38 }}
                        />
                      ) : null}
                      <input type="radio" name="reason" value={r.value} checked={on} onChange={() => setReason(r.value)} className="accent-accent relative mt-0.5" />
                      <span className="relative">
                        <span className="block text-sm font-medium">{r.label}</span>
                        <span className="text-muted block text-xs">{r.hint}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
              <AnimatePresence initial={false}>
                {reason === "amount" ? (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.25, ease: EASE_OUT }}
                    className="overflow-hidden"
                  >
                    <div className="grid gap-2 px-1 pt-2">
                      <Input name="amount" inputMode="decimal" placeholder="Amount charged" aria-label="Amount charged" required />
                      <label className="flex items-center gap-2 text-xs">
                        <input type="checkbox" name="update_future" /> Use this amount from now on
                      </label>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
              <SubmitButton size="sm" className="mt-2">
                {reason === "amount" ? "Fix amount" : "Remove payment"}
              </SubmitButton>
            </ActionForm>
          </FloatingPanel>
        ) : null}
      </AnimatePresence>
    </>
  )
}
