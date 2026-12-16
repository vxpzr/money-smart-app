"use client"

import { Plus } from "lucide-react"
import { useRef, useState } from "react"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { AnimatePresence, motion } from "@/components/motion"
import { Field, Input, Select } from "@/components/ui"
import { addTripCost } from "@/lib/actions/trips"
import { COST_CATEGORIES, COST_LABELS, type CostCategory } from "@/lib/trips"
import { cn } from "@/lib/utils"

export function AddCost({ tripId, home, local, suggestions }: { tripId: string; home: string; local: string; suggestions: { category: CostCategory; name: string }[] }) {
  const [category, setCategory] = useState<CostCategory>(suggestions[0]?.category ?? "flights")
  const [name, setName] = useState(suggestions[0]?.name ?? "")
  const [currency, setCurrency] = useState<"home" | "local">("home")
  const amount = useRef<HTMLInputElement>(null)
  const [paid, setPaid] = useState("")

  return (
    <div className="grid gap-3">
      {suggestions.length ? (
        <div className="flex flex-wrap gap-2">
          <span className="text-muted self-center text-xs">Still to add:</span>
          <AnimatePresence initial={false}>
            {suggestions.map((s) => (
              <motion.button
                key={s.name}
                layout
                type="button"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  setCategory(s.category)
                  setName(s.name)
                  amount.current?.focus()
                }}
                className={cn(
                  "border-border inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors",
                  name === s.name ? "border-accent bg-accent/10 text-fg" : "text-muted hover:text-fg hover:bg-surface-2",
                )}
              >
                <Plus className="size-3" aria-hidden /> {s.name}
              </motion.button>
            ))}
          </AnimatePresence>
        </div>
      ) : null}
      <ActionForm
        action={addTripCost}
        onSuccess={() => {
          setName("")
          setPaid("")
        }}
        className="grid items-end gap-3 sm:grid-cols-2"
      >
        <input type="hidden" name="trip_id" value={tripId} />
        <Field label="Type">
          <Select name="category" value={category} onChange={(e) => setCategory(e.target.value as CostCategory)}>
            {COST_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {COST_LABELS[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="What">
          <Input name="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Jetstar return" />
        </Field>
        <Field label="Cost" hint="0 if it's included in something else">
          <div className="flex gap-1.5">
            <Input ref={amount} name="amount" inputMode="decimal" placeholder="0.00" required className="min-w-0 flex-1" />
            {home !== local ? (
              <div className="bg-surface-2 relative flex shrink-0 rounded-lg p-0.5" role="radiogroup" aria-label="Currency">
                {(["home", "local"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={currency === c}
                    onClick={() => setCurrency(c)}
                    className={cn("relative rounded-md px-3 text-xs font-medium", currency === c ? "text-fg" : "text-muted")}
                  >
                    {currency === c ? <motion.span layoutId={`cur-${tripId}`} className="bg-surface absolute inset-0 rounded-md shadow-sm" /> : null}
                    <span className="relative">{c === "home" ? home : local}</span>
                  </button>
                ))}
              </div>
            ) : null}
            <input type="hidden" name="in" value={currency} />
          </div>
        </Field>
        <Field label="Paid so far" hint="Blank if nothing yet, or a deposit">
          <div className="flex gap-1.5">
            <Input name="paid" inputMode="decimal" placeholder="0.00" value={paid} onChange={(e) => setPaid(e.target.value)} className="min-w-0 flex-1" />
            <button
              type="button"
              onClick={() => setPaid(amount.current?.value ?? "")}
              className="bg-surface-2 text-muted hover:text-fg shrink-0 rounded-lg px-3 text-xs font-medium transition-colors"
            >
              Full
            </button>
          </div>
        </Field>
        <div className="sm:col-span-2">
          <SubmitButton className="h-11 w-full">
            <Plus className="size-4" aria-hidden /> Add cost
          </SubmitButton>
        </div>
      </ActionForm>
    </div>
  )
}
