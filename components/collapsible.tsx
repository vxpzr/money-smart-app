"use client"

import { ChevronDown } from "lucide-react"
import { useId, useState, type ReactNode } from "react"
import { AnimatePresence, EASE_OUT, motion } from "@/components/motion"
import { cn } from "@/lib/utils"

// Animated show/hide, replacing <details> (which only animates in some browsers, and never on
// close). Opens and closes with height + fade in every browser; respects reduced motion.

export function Collapsible({
  trigger,
  children,
  defaultOpen = false,
  className,
  triggerClassName,
  contentClassName,
  icon = "chevron",
}: {
  trigger: ReactNode | ((open: boolean) => ReactNode)
  children: ReactNode
  defaultOpen?: boolean
  className?: string
  triggerClassName?: string
  contentClassName?: string
  /** "plus" (rotates to ×), "chevron" (flips), or none. */
  icon?: "plus" | "chevron" | null
}) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()

  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={cn("flex w-full cursor-pointer items-center gap-2 text-left select-none", triggerClassName)}
      >
        {icon === "plus" ? (
          <motion.span
            animate={{ rotate: open ? 45 : 0 }}
            transition={{ type: "spring", stiffness: 400, damping: 26 }}
            className="bg-accent text-accent-fg grid size-5 shrink-0 place-items-center rounded-md"
            aria-hidden
          >
            +
          </motion.span>
        ) : null}
        <span className="min-w-0 flex-1">{typeof trigger === "function" ? trigger(open) : trigger}</span>
        {icon === "chevron" ? (
          <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.3, ease: EASE_OUT }} className="text-muted shrink-0" aria-hidden>
            <ChevronDown className="size-4" />
          </motion.span>
        ) : null}
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            id={id}
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: { height: { duration: 0.35, ease: EASE_OUT }, opacity: { duration: 0.25, delay: 0.05 } } }}
            exit={{ height: 0, opacity: 0, transition: { height: { duration: 0.28, ease: EASE_OUT }, opacity: { duration: 0.15 } } }}
            style={{ overflow: "hidden" }}
          >
            <motion.div initial={{ y: -6 }} animate={{ y: 0 }} exit={{ y: -6 }} transition={{ duration: 0.3, ease: EASE_OUT }} className={contentClassName}>
              {children}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

/** The card-style "Add…" panel used across the app. */
export function Disclosure({ summary, children, defaultOpen }: { summary: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <Collapsible
      trigger={summary}
      defaultOpen={defaultOpen}
      icon="plus"
      className="border-border bg-surface rounded-2xl border"
      triggerClassName="hover:bg-surface-2/60 rounded-2xl px-5 py-4 text-sm font-medium transition-colors"
      contentClassName="border-border border-t p-5"
    >
      {children}
    </Collapsible>
  )
}
