import { ArrowLeft, Banknote, CreditCard, ShoppingBag, Ticket, TrainFront, Trash2, Utensils, Wallet } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Collapsible } from "@/components/collapsible"
import { RowAction } from "@/components/forms"
import { PresenceItem, PresenceList } from "@/components/presence-list"
import { Card, CardTitle } from "@/components/ui"
import { deleteTripSpend } from "@/lib/actions/trips"
import { getTrips, getTripSpends } from "@/lib/data"
import { formatDate } from "@/lib/dates"
import { formatMoney, minorUnits } from "@/lib/money"
import { awayStats, DESTINATIONS, type DailyKey } from "@/lib/trips"
import type { TripSpend } from "@/lib/types"
import { cn } from "@/lib/utils"
import { planTrips } from "../../plan-context"
import { SpendForm } from "./spend-form"

export const metadata: Metadata = { title: "Trip mode" }

const CAT: Record<DailyKey, { label: string; icon: typeof Utensils; color: string }> = {
  food: { label: "Food", icon: Utensils, color: "var(--accent)" },
  transport: { label: "Transport", icon: TrainFront, color: "oklch(0.7 0.13 240)" },
  activities: { label: "Activities", icon: Ticket, color: "oklch(0.75 0.14 80)" },
  extras: { label: "Shopping", icon: ShoppingBag, color: "oklch(0.7 0.15 330)" },
}

export default async function TripModePage({ params }: PageProps<"/trips/[id]/away">) {
  const { id } = await params
  const { prefs, planned } = await planTrips(await getTrips())
  const found = planned.find((p) => p.trip.id === id)
  if (!found) notFound()
  const { trip, plan, rate } = found
  const spends = await getTripSpends(trip.id)
  const s = awayStats(trip, plan, spends, prefs.today)

  const dest = trip.destination ? DESTINATIONS[trip.destination] : undefined
  const local = { currency: trip.currency, locale: prefs.locale }
  const fmtLocal = (major: number) => formatMoney(Math.round(major * 10 ** minorUnits(trip.currency)), local, { narrow: true })
  const toHome = (major: number) => (rate ? formatMoney(Math.round((major / rate) * 10 ** minorUnits(prefs.currency)), prefs) : null)
  const foreign = trip.currency !== prefs.currency

  const over = s.leftToday < 0
  const usedToday = s.perDay > 0 ? Math.min(1, s.spentToday / s.perDay) : s.spentToday > 0 ? 1 : 0
  const R = 54
  const C = 2 * Math.PI * R

  const today = spends.filter((x) => x.spent_on === prefs.today)
  const earlier = new Map<string, TripSpend[]>()
  for (const x of spends.filter((x) => x.spent_on !== prefs.today)) earlier.set(x.spent_on, [...(earlier.get(x.spent_on) ?? []), x])
  const maxCat = Math.max(1, ...Object.values(s.byCategory))

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/trips/${trip.id}`} className="text-muted hover:text-fg mb-3 inline-flex items-center gap-1 text-sm transition-colors">
        <ArrowLeft className="size-3.5" aria-hidden /> {trip.name}
      </Link>
      <div className="mb-5 flex items-end justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <span aria-hidden>{dest?.flag ?? "✈️"}</span> Trip mode
        </h1>
        <span className="bg-accent/15 text-accent rounded-full px-3 py-1 text-sm font-semibold">
          {s.before ? `Starts in ${plan.daysLeft} day${plan.daysLeft === 1 ? "" : "s"}` : s.after ? "Trip finished" : `Day ${s.dayNumber} of ${plan.days}`}
        </span>
      </div>

      {/* ---- Today ---- */}
      <Card className="mb-4 overflow-hidden">
        <div className="flex items-center gap-5">
          <div className="relative size-32 shrink-0">
            <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
              <circle cx="60" cy="60" r={R} fill="none" stroke="var(--surface-2)" strokeWidth="10" />
              <circle
                cx="60"
                cy="60"
                r={R}
                fill="none"
                stroke={over ? "var(--warn)" : "var(--accent)"}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - usedToday)}
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <span className="text-muted text-[11px] leading-tight">
                {Math.round(usedToday * 100)}%<br />
                used
              </span>
            </div>
          </div>
          <div className="min-w-0">
            <p className="text-muted text-sm">{s.before ? "Your daily allowance" : over ? "Over today's allowance by" : "Left to spend today"}</p>
            <p className={cn("tabular text-4xl font-semibold tracking-tight", over && "text-warn")}>{fmtLocal(Math.floor(Math.abs(s.before ? s.perDay : s.leftToday)))}</p>
            {foreign ? <p className="text-muted text-sm">≈ {toHome(Math.abs(s.before ? s.perDay : s.leftToday))}</p> : null}
            <p className="text-muted mt-2 text-xs">
              {fmtLocal(Math.floor(s.perDay))} a day for the {s.daysLeft} day{s.daysLeft === 1 ? "" : "s"} left. Spend less today and tomorrow gets more.
            </p>
          </div>
        </div>
      </Card>

      <div className="stagger mb-4 grid grid-cols-3 gap-2">
        <MiniStat icon={Wallet} label="Budget left" value={fmtLocal(Math.floor(s.left))} sub={`of ${fmtLocal(Math.round(s.total))}`} tone={s.left < 0 ? "warn" : undefined} />
        <MiniStat icon={Banknote} label="Cash on you" value={fmtLocal(Math.max(0, s.cashInPocket))} sub={s.cashInPocket < 0 ? "Check your wallet" : "by our count"} />
        <MiniStat
          icon={CreditCard}
          label="Pace"
          value={
            s.before
              ? "Not started"
              : Math.abs(s.pace) < s.perDay * 0.25
                ? "On track"
                : s.pace > 0
                  ? `${fmtLocal(Math.round(s.pace))} over`
                  : `${fmtLocal(Math.round(-s.pace))} under`
          }
          sub={s.before ? "" : "vs. spending evenly"}
          tone={!s.before && s.pace > s.perDay * 0.25 ? "warn" : !s.before && s.pace < 0 ? "ok" : undefined}
        />
      </div>

      {/* ---- Quick add ---- */}
      <Card className="mb-4">
        <SpendForm
          tripId={trip.id}
          currency={trip.currency}
          locale={prefs.locale}
          today={prefs.today}
          min={trip.start_date}
          max={trip.end_date}
          leftToday={s.before ? s.perDay : s.leftToday}
        />
      </Card>

      {/* ---- Today's list ---- */}
      <Card className="mb-4">
        <CardTitle action={<span className="text-muted tabular text-sm">{fmtLocal(s.spentToday)}</span>}>Today</CardTitle>
        {today.length ? <SpendList items={today} fmtLocal={fmtLocal} /> : <p className="text-muted text-sm">Nothing logged today yet.</p>}
      </Card>

      {/* ---- Where it's going ---- */}
      {s.spent > 0 ? (
        <Card className="mb-4">
          <CardTitle action={<span className="text-muted tabular text-sm">{fmtLocal(s.spent)} spent</span>}>Where it&apos;s going</CardTitle>
          <ul className="grid gap-3">
            {(Object.keys(CAT) as DailyKey[]).map((k) => {
              const { label, icon: Icon, color } = CAT[k]
              return (
                <li key={k} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 text-sm">
                  <Icon className="text-muted size-4" aria-hidden />
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span>{label}</span>
                    </div>
                    <div className="bg-surface-2 h-1.5 overflow-hidden rounded-full">
                      <div className="animate-grow-x h-full rounded-full" style={{ width: `${(s.byCategory[k] / maxCat) * 100}%`, background: color }} />
                    </div>
                  </div>
                  <span className="tabular w-24 text-right">{fmtLocal(s.byCategory[k])}</span>
                </li>
              )
            })}
          </ul>
          <p className="text-muted mt-3 text-xs">
            {fmtLocal(s.cardSpent)} on card · {fmtLocal(s.cashSpent)} in cash
          </p>
        </Card>
      ) : null}

      {/* ---- Earlier days ---- */}
      {earlier.size ? (
        <Card>
          <CardTitle>Earlier</CardTitle>
          <div className="grid gap-1">
            {[...earlier.entries()].map(([day, items]) => {
              const total = items.filter((x) => x.kind === "spend").reduce((sum, x) => sum + x.amount_local, 0)
              return (
                <Collapsible
                  key={day}
                  triggerClassName="hover:bg-surface-2/60 -mx-2 w-[calc(100%+1rem)] rounded-lg px-2 py-2 text-sm transition-colors"
                  trigger={
                    <span className="flex justify-between gap-3">
                      <span>{formatDate(day, prefs.locale, { weekday: "short", day: "numeric", month: "short" })}</span>
                      <span className={cn("tabular", total > s.perDay * 1.25 ? "text-warn" : "text-muted")}>{fmtLocal(total)}</span>
                    </span>
                  }
                  contentClassName="pb-2"
                >
                  <SpendList items={items} fmtLocal={fmtLocal} />
                </Collapsible>
              )
            })}
          </div>
        </Card>
      ) : null}
    </div>
  )
}

function SpendList({ items, fmtLocal }: { items: TripSpend[]; fmtLocal: (n: number) => string }) {
  return (
    <PresenceList as="ul" className="grid gap-1">
      {items.map((x) => {
        const c = x.category ? CAT[x.category] : null
        const Icon = c?.icon ?? Banknote
        return (
          <PresenceItem key={x.id} as="li" className="hover:bg-surface-2/50 -mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5">
            <span className="bg-surface-2 grid size-8 shrink-0 place-items-center rounded-lg">
              <Icon className="size-4" style={{ color: c?.color }} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{x.kind === "withdrawal" ? "Cash withdrawal" : x.note || c?.label}</p>
              <p className="text-muted text-xs">{x.kind === "withdrawal" ? "Added to cash on you" : `${x.method === "cash" ? "Cash" : "Card"}${x.note ? ` · ${c?.label}` : ""}`}</p>
            </div>
            <span className={cn("tabular text-sm font-medium", x.kind === "withdrawal" && "text-accent")}>
              {x.kind === "withdrawal" ? "+" : ""}
              {fmtLocal(x.amount_local)}
            </span>
            <RowAction action={deleteTripSpend} id={x.id} label="Remove entry">
              <Trash2 aria-hidden />
            </RowAction>
          </PresenceItem>
        )
      })}
    </PresenceList>
  )
}

function MiniStat({ icon: Icon, label, value, sub, tone }: { icon: typeof Wallet; label: string; value: string; sub?: string; tone?: "ok" | "warn" }) {
  return (
    <div className="border-border bg-surface rounded-2xl border p-3">
      <p className="text-muted flex items-center gap-1.5 text-xs">
        <Icon className="size-3.5" aria-hidden /> {label}
      </p>
      <p className={cn("tabular mt-1 truncate text-base font-semibold sm:text-lg", tone === "warn" && "text-warn", tone === "ok" && "text-ok")}>{value}</p>
      {sub ? <p className="text-muted truncate text-[11px]">{sub}</p> : null}
    </div>
  )
}
