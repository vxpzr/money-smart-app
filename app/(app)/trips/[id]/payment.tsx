"use client"

import { Wallet } from "lucide-react"
import { useRef, useState } from "react"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { AnimatePresence } from "@/components/motion"
import { FloatingPanel } from "@/components/popover"
import { Input } from "@/components/ui"
import { setTripCostPaid } from "@/lib/actions/trips"
import { cn } from "@/lib/utils"

/** "Update payment": record a deposit, an instalment, or that it's all paid. Amounts in home currency. */
export function PaymentEditor({ id, name, amount, paid, total }: { id: string; name: string; amount: string; paid: string; total: string }) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(paid)
  const trigger = useRef<HTMLButtonElement>(null)

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => {
          setValue(paid)
          setOpen((o) => !o)
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Update payment for ${name}`}
        className={cn("text-muted hover:text-fg hover:bg-surface-2 grid size-8 place-items-center rounded-lg transition-colors", open && "bg-surface-2 text-fg")}
      >
        <Wallet className="size-4" aria-hidden />
      </button>
      <AnimatePresence>
        {open ? (
          <FloatingPanel
            anchor={trigger}
            width={280}
            role="dialog"
            aria-label={`Payment for ${name}`}
            className="p-3"
            onClose={(refocus) => {
              setOpen(false)
              if (refocus) trigger.current?.focus()
            }}
          >
            <p className="text-sm font-semibold">How much have you paid?</p>
            <p className="text-muted mb-3 text-xs">
              {name} costs {amount}. Enter the total paid so far, e.g. a deposit.
            </p>
            <ActionForm action={setTripCostPaid} onSuccess={() => setOpen(false)} resetOnSuccess={false} className="grid gap-2">
              <input type="hidden" name="id" value={id} />
              <Input name="paid" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Paid so far" autoFocus required />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setValue("0")}
                  className="bg-surface-2 hover:text-fg text-muted flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors"
                >
                  Nothing yet
                </button>
                <button
                  type="button"
                  onClick={() => setValue(total)}
                  className="bg-surface-2 hover:text-fg text-muted flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors"
                >
                  Paid in full
                </button>
              </div>
              <SubmitButton size="sm">Save</SubmitButton>
            </ActionForm>
          </FloatingPanel>
        ) : null}
      </AnimatePresence>
    </>
  )
}
