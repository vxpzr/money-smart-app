"use client"

import { Children, createContext, isValidElement, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { useFormStatus } from "react-dom"
import { AnimatePresence, EASE_OUT, motion } from "@/components/motion"
import { cn } from "@/lib/utils"

// Lists whose rows animate: they cascade in on first paint, new rows slide in, deleted rows fade
// out while the rest glide into place. Works from server components:
//   <PresenceList as="ul" className="grid gap-2">{items.map((i) => <PresenceItem key={i.id} as="li">…)}</PresenceList>

type ListTag = "ul" | "ol" | "div" | "tbody" | "fragment"
type ItemTag = "li" | "div" | "tr"

const ListCtx = createContext<{ mountedAt: number; table: boolean }>({ mountedAt: 0, table: false })
const IndexCtx = createContext(0)

export function PresenceList({ as: Tag = "ul", className, children }: { as?: ListTag; className?: string; children: ReactNode }) {
  const [mountedAt] = useState(() => performance.now())
  const table = Tag === "tbody"
  const list = (
    <ListCtx.Provider value={{ mountedAt, table }}>
      {/* Table rows can't be lifted out of layout, so they fade in place instead of popping. */}
      <AnimatePresence mode={table ? "sync" : "popLayout"}>
        {Children.toArray(children).map((child, i) =>
          isValidElement(child) ? (
            <IndexCtx.Provider key={child.key} value={i}>
              {child}
            </IndexCtx.Provider>
          ) : null,
        )}
      </AnimatePresence>
    </ListCtx.Provider>
  )
  // "fragment": no element of its own, for items that share a grid with other things (give that grid `relative`).
  if (Tag === "fragment") return list
  return <Tag className={cn(!table && "relative", className)}>{list}</Tag>
}

export function PresenceItem({ as = "li", className, children }: { as?: ItemTag; className?: string; children: ReactNode }) {
  const { mountedAt, table } = useContext(ListCtx)
  const index = useContext(IndexCtx)
  // Rows there on first paint cascade in; rows added later slide in straight away.
  const [delay] = useState(() => (performance.now() - mountedAt < 250 ? Math.min(index, 20) * 0.025 : 0))
  const [fresh] = useState(() => performance.now() - mountedAt >= 250)
  const M = motion[as] as typeof motion.div

  return (
    <M
      layout={table ? false : "position"}
      initial={fresh ? { opacity: 0, x: -16, scale: 0.98 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, x: 0, y: 0, scale: 1, transition: { duration: fresh ? 0.4 : 0.3, delay, ease: EASE_OUT } }}
      exit={{ opacity: 0, scale: 0.97, filter: "blur(2px)", transition: { duration: 0.22, ease: "easeIn" } }}
      transition={{ layout: { type: "spring", stiffness: 500, damping: 40 } }}
      className={className}
      data-presence-item=""
    >
      {children}
    </M>
  )
}

/** Inside a delete form: dims its row straight away while the delete is on its way. */
export function DimRowWhilePending() {
  const { pending } = useFormStatus()
  const marker = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const row = marker.current?.closest<HTMLElement>("[data-presence-item]")
    if (!row) return
    row.style.transition = "opacity 0.2s"
    row.style.opacity = pending ? "0.4" : ""
    row.style.pointerEvents = pending ? "none" : ""
  }, [pending])
  return <span ref={marker} hidden />
}
