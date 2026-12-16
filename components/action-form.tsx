"use client"

import { Loader2 } from "lucide-react"
import { useActionState, useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { useFormStatus } from "react-dom"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { AnimatePresence, motion } from "@/components/motion"
import { Button } from "@/components/ui"
import type { ActionResult } from "@/lib/validation"
import { cn } from "@/lib/utils"

type Action = (prev: ActionResult | null, form: FormData) => Promise<ActionResult>

/** A form bound to a server action: shows errors/success as toasts and resets on success. */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = true,
  confirm,
  onSuccess,
}: {
  action: Action
  children: ReactNode
  className?: string
  resetOnSuccess?: boolean
  confirm?: string
  onSuccess?: () => void
}) {
  const [state, formAction] = useActionState(action, null)
  const ref = useRef<HTMLFormElement>(null)
  // Each result is handled exactly once. (Re-running on every render, e.g. when an inline
  // onSuccess changes identity, re-showed the toast and wiped whatever was typed next.)
  const handled = useRef<ActionResult | null>(null)
  const latest = useRef({ resetOnSuccess, onSuccess })
  useEffect(() => {
    latest.current = { resetOnSuccess, onSuccess }
  })

  useEffect(() => {
    if (!state || handled.current === state) return
    handled.current = state
    if (state.ok) {
      if (state.message) toast.success(state.message)
      if (latest.current.resetOnSuccess) ref.current?.reset()
      latest.current.onSuccess?.()
    } else {
      toast.error(state.error)
    }
  }, [state])

  // Our animated confirm dialog: hold the submit, ask, then submit for real.
  const [asking, setAsking] = useState(false)
  const approved = useRef(false)
  const cancel = useCallback(() => setAsking(false), [])

  return (
    <form
      ref={ref}
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (!confirm || approved.current) {
          approved.current = false
          return
        }
        e.preventDefault()
        setAsking(true)
      }}
    >
      {children}
      {confirm ? (
        <ConfirmDialog
          open={asking}
          message={confirm}
          onCancel={cancel}
          onConfirm={() => {
            setAsking(false)
            approved.current = true
            ref.current?.requestSubmit()
          }}
        />
      ) : null}
    </form>
  )
}

export function SubmitButton({
  children,
  className,
  variant,
  size,
  "aria-label": ariaLabel,
}: {
  children: ReactNode
  className?: string
  variant?: "primary" | "secondary" | "ghost" | "danger"
  size?: "sm" | "md" | "icon"
  "aria-label"?: string
}) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending} variant={variant} size={size} className={cn("relative", className)} aria-busy={pending} aria-label={ariaLabel}>
      <motion.span animate={{ opacity: pending ? 0 : 1, scale: pending ? 0.9 : 1 }} transition={{ duration: 0.15 }} className="inline-flex items-center gap-2">
        {children}
      </motion.span>
      <AnimatePresence>
        {pending ? (
          <motion.span
            key="spin"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 grid place-items-center"
            aria-hidden
          >
            <Loader2 className="size-4 animate-spin" />
          </motion.span>
        ) : null}
      </AnimatePresence>
    </Button>
  )
}
