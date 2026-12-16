"use client"

import { LogOut, MoreHorizontal, ShieldCheck, X } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { AnimatePresence, EASE_OUT, motion, SPRING } from "@/components/motion"
import { MOBILE_TABS, NAV, NavBadge } from "@/components/nav"
import { cn } from "@/lib/utils"

// Phones: a slim top bar, a bottom tab bar for the main pages, and a "More" sheet for the rest.

const isActive = (path: string, href: string) => path === href || path.startsWith(href + "/")

export function MobileTopBar() {
  const path = usePathname()
  const current = NAV.find((n) => isActive(path, n.href))
  return (
    <header className="border-border bg-bg/85 sticky top-0 z-30 flex h-12 items-center gap-2 border-b px-4 backdrop-blur-lg md:hidden">
      <span className="bg-accent text-accent-fg grid size-7 place-items-center rounded-lg">
        <ShieldCheck className="size-3.5" aria-hidden />
      </span>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={current?.href ?? "app"}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          className="text-sm font-semibold"
        >
          {current?.label ?? "Money Smart"}
        </motion.span>
      </AnimatePresence>
    </header>
  )
}

export function MobileTabBar({ email, signOut, badges = {} }: { email: string; signOut: () => Promise<void>; badges?: Record<string, number> }) {
  const path = usePathname()
  const [more, setMore] = useState(false)
  const tabs = NAV.filter((n) => (MOBILE_TABS as readonly string[]).includes(n.href))
  const rest = NAV.filter((n) => !(MOBILE_TABS as readonly string[]).includes(n.href))
  const moreActive = rest.some((n) => isActive(path, n.href))

  // Close the sheet when you navigate, and on Escape.
  const [lastPath, setLastPath] = useState(path)
  if (path !== lastPath) {
    setLastPath(path)
    setMore(false)
  }
  useEffect(() => {
    if (!more) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMore(false)
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [more])

  return (
    <>
      <nav aria-label="Main" className="border-border bg-bg/90 fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden">
        {tabs.map(({ href, short, icon: Icon }) => {
          const active = isActive(path, href)
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn("relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors", active ? "text-fg" : "text-muted")}
            >
              {active ? <motion.span layoutId="tab-pill" className="bg-accent/15 absolute inset-x-2 top-1 bottom-1 rounded-xl" transition={SPRING} aria-hidden /> : null}
              <motion.span whileTap={{ scale: 0.85 }} className="relative">
                <Icon className={cn("size-5 transition-colors", active && "text-accent")} aria-hidden />
                <NavBadge count={badges[href]} className="absolute -top-1.5 -right-2.5" />
              </motion.span>
              <span className="relative">{short}</span>
            </Link>
          )
        })}
        <button
          type="button"
          onClick={() => setMore((m) => !m)}
          aria-expanded={more}
          className={cn("relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors", moreActive || more ? "text-fg" : "text-muted")}
        >
          {moreActive && !more ? <motion.span layoutId="tab-pill" className="bg-accent/15 absolute inset-x-2 top-1 bottom-1 rounded-xl" transition={SPRING} aria-hidden /> : null}
          <motion.span whileTap={{ scale: 0.85 }} animate={{ rotate: more ? 90 : 0 }} className="relative">
            {more ? <X className="text-accent size-5" aria-hidden /> : <MoreHorizontal className={cn("size-5", moreActive && "text-accent")} aria-hidden />}
          </motion.span>
          <span className="relative">More</span>
        </button>
      </nav>

      <AnimatePresence>
        {more ? (
          <>
            <motion.div
              className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMore(false)}
            />
            <motion.div
              role="dialog"
              aria-label="More pages"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 420, damping: 38 }}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 80 || info.velocity.y > 400) setMore(false)
              }}
              className="border-border bg-surface fixed inset-x-0 bottom-0 z-30 rounded-t-3xl border-t p-4 pb-[calc(env(safe-area-inset-bottom)+5rem)] shadow-2xl md:hidden"
            >
              <div className="bg-border mx-auto mb-4 h-1 w-10 rounded-full" aria-hidden />
              <ul className="grid grid-cols-3 gap-2">
                {rest.map(({ href, label, icon: Icon }, i) => {
                  const active = isActive(path, href)
                  return (
                    <motion.li key={href} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i, duration: 0.3, ease: EASE_OUT }}>
                      <Link
                        href={href}
                        className={cn(
                          "flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-center text-xs font-medium transition-colors",
                          active ? "border-accent/50 bg-accent/10 text-fg" : "border-border bg-surface-2 text-muted active:bg-surface",
                        )}
                      >
                        <Icon className={cn("size-5", active && "text-accent")} aria-hidden />
                        {label}
                      </Link>
                    </motion.li>
                  )
                })}
              </ul>
              <div className="border-border mt-4 flex items-center justify-between gap-3 border-t pt-3">
                <p className="text-muted truncate text-xs">{email}</p>
                <form action={signOut}>
                  <button className="text-muted hover:text-fg flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm">
                    <LogOut className="size-4" aria-hidden /> Sign out
                  </button>
                </form>
              </div>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>
    </>
  )
}
