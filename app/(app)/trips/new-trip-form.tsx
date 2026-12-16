"use client"

import { useState } from "react"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { DatePicker } from "@/components/date-picker"
import { AnimatePresence, EASE_OUT, motion } from "@/components/motion"
import { Field, Input, Select } from "@/components/ui"
import { createTrip } from "@/lib/actions/trips"
import { addDays } from "@/lib/dates"
import { DESTINATIONS, STYLE_LABELS, STYLES } from "@/lib/trips"

export function NewTripForm({ today }: { today: string }) {
  const [destination, setDestination] = useState("JP")
  const [name, setName] = useState(`${DESTINATIONS.JP!.name} trip`)
  const [touchedName, setTouchedName] = useState(false)
  const [start, setStart] = useState(addDays(today, 60))
  const [end, setEnd] = useState(addDays(today, 73))

  function pickDestination(v: string) {
    setDestination(v)
    if (!touchedName) setName(v === "other" ? "" : `${DESTINATIONS[v]?.name ?? ""} trip`)
  }

  return (
    <ActionForm action={createTrip} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="Where to?">
        <Select name="destination" value={destination} onChange={(e) => pickDestination(e.target.value)}>
          {Object.entries(DESTINATIONS).map(([k, d]) => (
            <option key={k} value={k}>
              {`${d.flag}  ${d.name}`}
            </option>
          ))}
          <option value="other">Somewhere else</option>
        </Select>
      </Field>
      <AnimatePresence initial={false}>
        {destination === "other" ? (
          <motion.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease: EASE_OUT }}>
            <Field label="Local currency" hint="3-letter code, e.g. MXN">
              <Input name="currency" required maxLength={3} placeholder="MXN" className="uppercase" />
            </Field>
          </motion.div>
        ) : (
          <input type="hidden" name="currency" value="" />
        )}
      </AnimatePresence>
      <Field label="Trip name">
        <Input
          name="name"
          required
          maxLength={80}
          value={name}
          onChange={(e) => {
            setTouchedName(true)
            setName(e.target.value)
          }}
        />
      </Field>
      <Field label="Leaving">
        <DatePicker
          name="start_date"
          required
          value={start}
          min={today}
          onChange={(v) => {
            setStart(v)
            if (v && end < v) setEnd(addDays(v, 7))
          }}
        />
      </Field>
      <Field label="Coming home">
        <DatePicker name="end_date" required value={end} min={start || today} onChange={setEnd} />
      </Field>
      <Field label="Travellers" hint="Daily spending is per person">
        <Input name="travellers" type="number" min={1} max={20} defaultValue={1} required />
      </Field>
      <Field label="Travel style" className="sm:col-span-2 lg:col-span-1">
        <Select name="style" defaultValue="mid">
          {STYLES.map((s) => (
            <option key={s} value={s}>
              {`${STYLE_LABELS[s].label}: ${STYLE_LABELS[s].hint}`}
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex items-end sm:col-span-2">
        <SubmitButton>Plan this trip</SubmitButton>
      </div>
    </ActionForm>
  )
}
