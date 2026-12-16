import { NextResponse } from "next/server"
import { ownerOrError } from "@/lib/auth"
import { formatMoney } from "@/lib/money"
import { billsCalendar, type ReminderItem } from "@/lib/reminders"

// A calendar file of your bills: each repeats on its schedule with an alert before it's due.
// Downloaded (signed in), then opened once on your phone or computer. Nothing is public.
export async function GET() {
  const auth = await ownerOrError()
  if ("error" in auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const [{ data: profile }, { data: items, error }] = await Promise.all([
    auth.supabase.from("profiles").select("currency, locale, reminder_days").single(),
    auth.supabase.from("recurring_items").select("id, name, kind, amount_cents, next_due, frequency, interval_months, anchor_day, active, auto_pay").eq("active", true),
  ])
  if (error) return NextResponse.json({ error: "Couldn't load bills" }, { status: 500 })
  const prefs = { currency: profile?.currency ?? "AUD", locale: profile?.locale ?? "en-AU" }
  const ics = billsCalendar((items ?? []) as ReminderItem[], {
    remindDays: profile?.reminder_days ?? 3,
    fmt: (c) => formatMoney(c, prefs),
    stamp: new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""),
  })
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="money-smart-bills.ics"',
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
