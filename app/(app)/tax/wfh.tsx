"use client"

import { Home } from "lucide-react"
import { useState } from "react"
import { AnimatedMoney } from "@/components/motion"
import { Input } from "@/components/ui"
import type { MoneyPrefs } from "@/lib/money"

/** Working-from-home fixed-rate method: hours × rate. Just a calculator; nothing is saved. */
export function WfhCalculator({ rate, marginal, prefs }: { rate: number; marginal: number; prefs: MoneyPrefs }) {
  const [hours, setHours] = useState("")
  const h = Math.min(8760, Math.max(0, Number(hours) || 0))
  const claim = Math.round(h * rate * 100)
  return (
    <div className="grid gap-3">
      <label className="grid gap-1.5 text-sm">
        <span className="flex items-center gap-2 font-medium">
          <Home className="text-accent size-4" aria-hidden /> Hours worked from home this year
        </span>
        <Input inputMode="numeric" placeholder="e.g. 120" value={hours} onChange={(e) => setHours(e.target.value.replace(/[^\d.]/g, ""))} />
      </label>
      <div className="bg-surface-2 grid grid-cols-2 gap-2 rounded-xl p-3 text-sm">
        <div>
          <p className="text-muted text-xs">You can claim</p>
          <p className="tabular text-lg font-semibold">
            <AnimatedMoney cents={claim} prefs={prefs} />
          </p>
        </div>
        <div>
          <p className="text-muted text-xs">Roughly saves you</p>
          <p className="tabular text-accent text-lg font-semibold">
            <AnimatedMoney cents={Math.round(claim * marginal)} prefs={prefs} />
          </p>
        </div>
      </div>
      <p className="text-muted text-xs">
        {Math.round(rate * 100)}c an hour covers power, internet, phone and stationery. You need a record of the actual hours (a timesheet or diary), not an estimate.
      </p>
    </div>
  )
}
