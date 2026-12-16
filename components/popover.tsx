"use client"

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { EASE_OUT, motion } from "@/components/motion"
import { cn } from "@/lib/utils"

/**
 * Floating panel anchored to a trigger. Portalled to <body> so cards with overflow:hidden can't
 * clip it; flips above the trigger when there's no room below; closes on outside click / Escape.
 * Render it inside <AnimatePresence> so it animates out.
 */
export function FloatingPanel({
  anchor,
  onClose,
  width,
  matchWidth,
  className,
  children,
  ...aria
}: {
  anchor: React.RefObject<HTMLElement | null>
  onClose: (refocus: boolean) => void
  width?: number
  matchWidth?: boolean
  className?: string
  children: ReactNode
  role?: string
  "aria-label"?: string
  id?: string
}) {
  const panel = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{
    top: number
    left: number
    width: number
    above: boolean
    maxHeight: number
  } | null>(null)

  useLayoutEffect(() => {
    function place() {
      const a = anchor.current?.getBoundingClientRect()
      if (!a) return
      const w = matchWidth ? Math.max(a.width, width ?? 180) : (width ?? 296)
      const natural = panel.current?.scrollHeight ?? 320
      const below = window.innerHeight - a.bottom - 16
      const aboveSpace = a.top - 16
      const above = below < Math.min(natural, 320) && aboveSpace > below
      const maxHeight = Math.max(160, above ? aboveSpace : below)
      const height = Math.min(natural, maxHeight)
      setPos({
        top: above ? a.top - height - 6 : a.bottom + 6,
        left: Math.max(8, Math.min(a.left, window.innerWidth - w - 8)),
        width: w,
        above,
        maxHeight,
      })
    }
    place()
    const ro = new ResizeObserver(place)
    if (panel.current) ro.observe(panel.current)
    window.addEventListener("resize", place)
    window.addEventListener("scroll", place, true)
    return () => {
      ro.disconnect()
      window.removeEventListener("resize", place)
      window.removeEventListener("scroll", place, true)
    }
  }, [anchor, matchWidth, width])

  useEffect(() => {
    function onPointer(e: PointerEvent) {
      const t = e.target as Node
      if (!panel.current?.contains(t) && !anchor.current?.contains(t)) onClose(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault()
        onClose(true)
      } else if (e.key === "Tab") {
        onClose(false)
      }
    }
    document.addEventListener("pointerdown", onPointer)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onPointer)
      document.removeEventListener("keydown", onKey)
    }
  }, [anchor, onClose])

  return createPortal(
    <motion.div
      ref={panel}
      {...aria}
      initial={{ opacity: 0, scale: 0.96, y: pos?.above ? 6 : -6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{
        opacity: 0,
        scale: 0.97,
        y: pos?.above ? 4 : -4,
        transition: { duration: 0.12 },
      }}
      transition={{ duration: 0.2, ease: EASE_OUT }}
      style={{
        position: "fixed",
        top: pos?.top ?? -9999,
        left: pos?.left ?? -9999,
        width: pos?.width,
        maxHeight: pos?.maxHeight,
        transformOrigin: pos?.above ? "bottom left" : "top left",
      }}
      className={cn("border-border bg-surface z-50 rounded-2xl border shadow-2xl shadow-black/40", className)}
    >
      {children}
    </motion.div>,
    document.body,
  )
}
