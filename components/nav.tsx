"use client"

import { ArrowLeftRight, CalendarClock, Gauge, HandCoins, LayoutDashboard, Lightbulb, PiggyBank, Plane, Receipt, Settings, Wallet } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { AnimatePresence, motion, SPRING } from "@/components/motion"
import { cn } from "@/lib/utils"

export const NAV = [
  { href: "/dashboard", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { href: "/transactions", label: "Transactions", short: "Spending", icon: ArrowLeftRight },
  { href: "/payday", label: "Pay day", short: "Pay day", icon: HandCoins },
  { href: "/recurring", label: "Bills & subs", short: "Bills", icon: CalendarClock },
  { href: "/savings", label: "Savings", short: "Savings", icon: PiggyBank },
  { href: "/budgets", label: "Budgets", short: "Budgets", icon: Gauge },
  { href: "/insights", label: "Insights", short: "Insights", icon: Lightbulb },
  { href: "/tax", label: "Tax time", short: "Tax", icon: Receipt },
  { href: "/trips", label: "Trips", short: "Trips", icon: Plane },
  { href: "/accounts", label: "Accounts", short: "Accounts", icon: Wallet },
  { href: "/settings", label: "Settings", short: "Settings", icon: Settings },
] as const

/** The pages on the phone tab bar; everything else is under "More". */
export const MOBILE_TABS = ["/dashboard", "/transactions", "/recurring", "/trips"] as const

export function Nav({ compact, badges = {} }: { compact?: boolean; badges?: Record<string, number> }) {
  const path = usePathname()
  return (
    <nav aria-label="Main" className={cn(compact ? "flex gap-1 overflow-x-auto" : "grid gap-1")}>
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = path === href || path.startsWith(href + "/")
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active ? "text-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
              compact && "gap-2 px-2.5",
            )}
          >
            {active ? (
              <motion.span layoutId={compact ? "nav-pill-mobile" : "nav-pill"} className="bg-accent/15 absolute inset-0 rounded-lg" transition={SPRING} aria-hidden />
            ) : null}
            <Icon className={cn("relative size-4 transition-colors", active && "text-accent")} aria-hidden />
            <span className="relative">{label}</span>
            <NavBadge count={badges[href]} className="relative ml-auto" />
          </Link>
        )
      })}
    </nav>
  )
}

/** A small count bubble (bills due soon), popping in when it appears. */
export function NavBadge({ count, className }: { count?: number; className?: string }) {
  return (
    <AnimatePresence>
      {count ? (
        <motion.span
          key="badge"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          exit={{ scale: 0 }}
          transition={{ type: "spring", stiffness: 500, damping: 22 }}
          className={cn("bg-warn grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10px] font-bold text-black", className)}
          aria-label={`${count} due soon`}
        >
          {count}
        </motion.span>
      ) : null}
    </AnimatePresence>
  )
}
