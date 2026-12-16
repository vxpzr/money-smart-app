import { addDays, diffDays, type ISODate } from "@/lib/dates"
import { monthStep, occurrencesBetween, type Schedule } from "@/lib/recurrence"

export type ReminderItem = Schedule & { id: string; name: string; kind: string; amount_cents: number; next_due: ISODate; active: boolean; auto_pay: boolean }

/** Bills due within `days` (and anything overdue), soonest first. */
export function dueSoon(items: ReminderItem[], today: ISODate, days: number) {
  const end = addDays(today, days)
  return items
    .filter((i) => i.active && i.kind !== "income")
    .flatMap((i) =>
      (i.next_due < today ? [i.next_due] : occurrencesBetween(i.next_due, i, today, end).slice(0, 1)).map((date) => ({ item: i, date, inDays: diffDays(date, today) })),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
}

// ---- Calendar file (.ics) ----------------------------------------------------------------------
// Repeating all-day events with an alert before each, so a phone's calendar does the reminding.

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n")
const ymd = (d: ISODate) => d.replace(/-/g, "")

/** Lines over 75 octets must be folded (RFC 5545). */
function fold(line: string) {
  const out: string[] = []
  let rest = line
  while (new TextEncoder().encode(rest).length > 75) {
    let cut = 75
    while (new TextEncoder().encode(rest.slice(0, cut)).length > 75) cut--
    out.push(rest.slice(0, cut))
    rest = " " + rest.slice(cut)
  }
  out.push(rest)
  return out.join("\r\n")
}

export function rrule(s: Schedule & { next_due: ISODate }) {
  if (s.frequency === "weekly") return "FREQ=WEEKLY"
  if (s.frequency === "fortnightly") return "FREQ=WEEKLY;INTERVAL=2"
  const months = monthStep(s) ?? 1
  // 31st-of-the-month bills fall on the last day of shorter months.
  const day = s.anchor_day >= 31 ? "-1" : String(s.anchor_day || Number(s.next_due.slice(8)))
  if (months % 12 === 0) return `FREQ=YEARLY;INTERVAL=${months / 12}`
  return `FREQ=MONTHLY;INTERVAL=${months};BYMONTHDAY=${day}`
}

export function billsCalendar(items: ReminderItem[], opts: { remindDays: number; fmt: (cents: number) => string; stamp: string; appName?: string }) {
  const name = opts.appName ?? "Money Smart"
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${name}//Bills//EN`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(`${name} bills`)}`]
  for (const i of items.filter((i) => i.active && i.kind !== "income")) {
    const summary = `${i.name} ${opts.fmt(Number(i.amount_cents))}${i.auto_pay ? " (auto-pay)" : ""}`
    lines.push(
      "BEGIN:VEVENT",
      `UID:${i.id}@money-smart`,
      `DTSTAMP:${opts.stamp}`,
      `DTSTART;VALUE=DATE:${ymd(i.next_due)}`,
      `DTEND;VALUE=DATE:${ymd(addDays(i.next_due, 1))}`,
      `RRULE:${rrule(i)}`,
      `SUMMARY:${esc(summary)}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(`${i.name} is due${opts.remindDays ? ` in ${opts.remindDays} day${opts.remindDays === 1 ? "" : "s"}` : " today"}`)}`,
      // All-day events start at midnight: 9am on the day (or N days before) is a kinder alert.
      `TRIGGER:${opts.remindDays ? `-P${opts.remindDays - 1}DT15H` : "PT9H"}`,
      "END:VALARM",
      "END:VEVENT",
    )
  }
  lines.push("END:VCALENDAR")
  return lines.map(fold).join("\r\n") + "\r\n"
}
