"use client"

import { AlertTriangle } from "lucide-react"
import { useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, EASE_OUT, motion } from "@/components/motion"
import { Button } from "@/components/ui"

/** Our own "Are you sure?" (instead of the browser's plain confirm popup), animated in and out. */
export function ConfirmDialog({
  open,
  message,
  confirmLabel = "Yes, do it",
  onConfirm,
  onCancel,
}: {
  open: boolean
  message: string
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
}) {
  const cancel = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<Element | null>(null)

  useEffect(() => {
    if (!open) return
    returnTo.current = document.activeElement
    const t = setTimeout(() => cancel.current?.focus(), 20)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        onCancel()
      }
    }
    document.addEventListener("keydown", onKey)
    return () => {
      clearTimeout(t)
      document.removeEventListener("keydown", onKey)
      ;(returnTo.current as HTMLElement | null)?.focus?.()
    }
  }, [open, onCancel])

  if (typeof document === "undefined") return null
  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[60] grid place-items-center p-4">
          <motion.div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onCancel}
          />
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            initial={{ opacity: 0, scale: 0.94, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 4, transition: { duration: 0.15 } }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            className="border-border bg-surface relative w-full max-w-sm rounded-2xl border p-5 shadow-2xl shadow-black/40"
          >
            <div className="flex gap-3">
              <motion.span
                initial={{ scale: 0.6, rotate: -12 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.05, type: "spring", stiffness: 500, damping: 18 }}
                className="bg-danger/15 text-danger grid size-9 shrink-0 place-items-center rounded-full"
              >
                <AlertTriangle className="size-4" aria-hidden />
              </motion.span>
              <div>
                <p id="confirm-title" className="font-semibold">
                  Are you sure?
                </p>
                <p className="text-muted mt-1 text-sm">{message}</p>
              </div>
            </div>
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08, duration: 0.25, ease: EASE_OUT }}
              className="mt-5 flex justify-end gap-2"
            >
              <Button ref={cancel} variant="secondary" size="sm" onClick={onCancel}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </motion.div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
