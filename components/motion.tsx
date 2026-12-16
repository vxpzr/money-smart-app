"use client"

import { animate, AnimatePresence, motion, MotionConfig, useMotionValue, useReducedMotion, useTransform } from "motion/react"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { formatMoney, type MoneyPrefs } from "@/lib/money"

// Shared motion vocabulary: one easing curve and one spring, so everything moves the same way.
export const EASE_OUT = [0.16, 1, 0.3, 1] as const
export const SPRING = {
  type: "spring",
  stiffness: 420,
  damping: 34,
  mass: 0.8,
} as const

/** Respects the OS "reduce motion" setting for every motion component below it. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.35, ease: EASE_OUT }}>
      {children}
    </MotionConfig>
  )
}

/** Fades/slides page content in on every navigation. */
export function PageTransition({ children }: { children: ReactNode }) {
  const path = usePathname()
  return (
    <motion.div key={path} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE_OUT }}>
      {children}
    </motion.div>
  )
}

/** Money that counts up to its value when it appears or changes. */
export function AnimatedMoney({ cents, prefs, signed, compact }: { cents: number; prefs: MoneyPrefs; signed?: boolean; compact?: boolean }) {
  const reduced = useReducedMotion()
  const value = useMotionValue(reduced ? cents : 0)
  const text = useTransform(value, (v) => formatMoney(Math.round(v), prefs, { signed, compact }))
  useEffect(() => {
    const controls = animate(value, cents, {
      duration: reduced ? 0 : 0.9,
      ease: EASE_OUT,
    })
    return () => controls.stop()
  }, [cents, reduced, value])
  return <motion.span className="tabular">{text}</motion.span>
}

/** Animates its height to fit whatever is inside (step changes, rows added/removed). */
export function AutoHeight({ children, className }: { children: ReactNode; className?: string }) {
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | "auto">("auto")
  useEffect(() => {
    const el = inner.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setHeight(entry!.contentRect.height))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <motion.div animate={{ height }} transition={{ duration: 0.35, ease: EASE_OUT }} style={{ overflow: "hidden" }} className={className}>
      <div ref={inner}>{children}</div>
    </motion.div>
  )
}

/** Wraps a list so items animate in and out (use <ListItem> for each child). */
export function AnimatedList({ children }: { children: ReactNode }) {
  return <AnimatePresence initial={false}>{children}</AnimatePresence>
}

export function ListItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, height: 0, scale: 0.98 }}
      animate={{ opacity: 1, height: "auto", scale: 1 }}
      exit={{ opacity: 0, height: 0, scale: 0.98 }}
      transition={{ duration: 0.3, ease: EASE_OUT }}
      className={className}
      style={{ overflow: "hidden" }}
    >
      {children}
    </motion.div>
  )
}

export { AnimatePresence, motion }

/** The highlight that slides between options in a segmented switch. Usable from server components. */
export function SlidingPill({ id, className }: { id: string; className?: string }) {
  return <motion.span layoutId={id} className={className} transition={{ type: "spring", stiffness: 450, damping: 34 }} aria-hidden />
}
