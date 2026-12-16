"use client"

import { Monitor, Moon, Sun } from "lucide-react"
import { useState, useTransition } from "react"
import { Card, CardTitle } from "@/components/ui"
import { setTheme } from "@/lib/actions/theme"
import type { Theme } from "@/lib/theme"
import { motion } from "@/components/motion"
import { cn } from "@/lib/utils"

const OPTIONS = [
  { value: "dark", label: "Dark", icon: Moon },
  { value: "light", label: "Light", icon: Sun },
  { value: "system", label: "Match device", icon: Monitor },
] as const

export function Appearance({ current }: { current: Theme }) {
  const [theme, setLocal] = useState<Theme>(current)
  const [, start] = useTransition()

  function choose(t: Theme) {
    setLocal(t)
    const apply = () => document.documentElement.setAttribute("data-theme", t) // the cookie keeps it for next time
    // Cross-fade between themes where the browser supports view transitions.
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
    if (doc.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) doc.startViewTransition(apply)
    else apply()
    start(() => setTheme(t))
  }

  return (
    <Card>
      <CardTitle>Appearance</CardTitle>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Theme">
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            role="radio"
            aria-checked={theme === value}
            onClick={() => choose(value)}
            className={cn(
              "border-border relative flex flex-col items-center gap-2 rounded-xl border p-4 text-sm transition-colors",
              theme === value ? "font-medium" : "hover:bg-surface-2",
            )}
          >
            {theme === value ? (
              <motion.span
                layoutId="theme-choice"
                className="border-accent bg-accent/10 absolute -inset-px rounded-xl border"
                transition={{ type: "spring", stiffness: 450, damping: 34 }}
              />
            ) : null}
            <Icon className={cn("relative size-5 transition-colors", theme === value && "text-accent")} aria-hidden />
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>
    </Card>
  )
}
