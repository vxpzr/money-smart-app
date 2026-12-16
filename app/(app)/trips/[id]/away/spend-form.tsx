"use client"

import { Banknote, CreditCard, ShoppingBag, Ticket, TrainFront, Utensils } from "lucide-react"
import { useState } from "react"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { DatePicker } from "@/components/date-picker"
import { AnimatePresence, EASE_OUT, motion } from "@/components/motion"
import { Input } from "@/components/ui"
import { addTripSpend } from "@/lib/actions/trips"
import { formatMoney, minorUnits } from "@/lib/money"
import { cn } from "@/lib/utils"

const CATEGORIES = [
  { key: "food", label: "Food", icon: Utensils },
  { key: "transport", label: "Transport", icon: TrainFront },
  { key: "activities", label: "Activities", icon: Ticket },
  { key: "extras", label: "Shopping", icon: ShoppingBag },
] as const

/** The quick "I just spent ¥1,200 on ramen" form: big amount, one tap for what and how. */
export function SpendForm({
  tripId,
  currency,
  locale,
  today,
  min,
  max,
  leftToday,
}: {
  tripId: string
  currency: string
  locale: string
  today: string
  min: string
  max: string
  leftToday: number
}) {
  const [kind, setKind] = useState<"spend" | "withdrawal">("spend")
  const [category, setCategory] = useState<string>("food")
  const [method, setMethod] = useState<"cash" | "card">("card")
  const [amount, setAmount] = useState("")
  const value = Number(amount.replace(/[^\d.]/g, "")) || 0
  const fmt = (major: number) => formatMoney(Math.round(major * 10 ** minorUnits(currency)), { currency, locale }, { narrow: true })
  const after = leftToday - value

  return (
    <ActionForm action={addTripSpend} onSuccess={() => setAmount("")} resetOnSuccess={false} className="grid gap-4">
      <input type="hidden" name="trip_id" value={tripId} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="category" value={kind === "spend" ? category : ""} />
      <input type="hidden" name="method" value={kind === "spend" ? method : "card"} />

      <div className="bg-surface-2 grid grid-cols-2 gap-1 rounded-xl p-1 text-sm font-medium">
        {(
          [
            ["spend", "I spent"],
            ["withdrawal", "I took out cash"],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={cn("relative rounded-lg py-2 transition-colors", kind === k ? "text-fg" : "text-muted")}>
            {kind === k ? (
              <motion.span
                layoutId="spend-kind"
                className="bg-surface border-border absolute inset-0 rounded-lg border shadow-sm"
                transition={{ type: "spring", stiffness: 450, damping: 34 }}
              />
            ) : null}
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>

      <label className="block">
        <span className="sr-only">Amount in {currency}</span>
        <div className="border-border bg-surface focus-within:border-accent/60 focus-within:ring-accent/15 flex items-center gap-2 rounded-2xl border px-4 py-3 transition-[border-color,box-shadow] focus-within:ring-3">
          <span className="text-muted text-2xl font-semibold">{fmt(0).replace(/[\d.,\s]/g, "") || currency}</span>
          <input
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="tabular placeholder:text-muted/50 min-w-0 flex-1 bg-transparent text-4xl font-semibold outline-none"
            required
          />
        </div>
      </label>

      <AnimatePresence initial={false} mode="popLayout">
        {kind === "spend" ? (
          <motion.div
            key="spend"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className="grid gap-3 overflow-hidden"
          >
            <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="What for">
              {CATEGORIES.map(({ key, label, icon: Icon }) => (
                <motion.button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={category === key}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => setCategory(key)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-xl border py-3 text-xs font-medium transition-colors",
                    category === key ? "border-accent/60 bg-accent/10 text-fg" : "border-border text-muted",
                  )}
                >
                  <Icon className={cn("size-5", category === key && "text-accent")} aria-hidden />
                  {label}
                </motion.button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Paid with">
              {(
                [
                  ["card", "Card", CreditCard],
                  ["cash", "Cash", Banknote],
                ] as const
              ).map(([m, label, Icon]) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={method === m}
                  onClick={() => setMethod(m)}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-medium transition-colors",
                    method === m ? "border-accent/60 bg-accent/10 text-fg" : "border-border text-muted",
                  )}
                >
                  <Icon className={cn("size-4", method === m && "text-accent")} aria-hidden /> {label}
                </button>
              ))}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Input name="note" placeholder="Note (optional)" maxLength={120} autoComplete="off" />
        <DatePicker name="spent_on" defaultValue={today < min ? min : today > max ? max : today} min={min} max={max} className="w-36" aria-label="Date" required />
      </div>

      <AnimatePresence initial={false}>
        {kind === "spend" && value > 0 ? (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className={cn("-mt-1 text-center text-sm", after < 0 ? "text-warn" : "text-muted")}
          >
            {after >= 0 ? `That leaves ${fmt(Math.floor(after))} for today` : `That's ${fmt(Math.ceil(-after))} over today's allowance`}
          </motion.p>
        ) : null}
      </AnimatePresence>

      <SubmitButton className="h-12 w-full text-base">{kind === "spend" ? `Log ${value ? fmt(value) : "spend"}` : `Log ${value ? fmt(value) : "withdrawal"}`}</SubmitButton>
    </ActionForm>
  )
}
