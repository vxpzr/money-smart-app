import { PresenceItem, PresenceList } from "@/components/presence-list"
import { Plane } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { AnimatedMoney } from "@/components/motion"
import { Card, Disclosure, Empty, PageHeader, Progress } from "@/components/ui"
import { getTrips } from "@/lib/data"
import { formatDate } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { DESTINATIONS } from "@/lib/trips"
import { cn } from "@/lib/utils"
import { NewTripForm } from "./new-trip-form"
import { planTrips } from "./plan-context"

export const metadata: Metadata = { title: "Trips" }

export default async function TripsPage() {
  const trips = await getTrips()
  const { prefs, planned } = await planTrips(trips)
  const fmt = (c: number) => formatMoney(c, prefs)
  const upcoming = planned.filter((p) => p.trip.end_date >= prefs.today)
  const past = planned.filter((p) => p.trip.end_date < prefs.today).reverse()

  return (
    <>
      <PageHeader title="Trips" description="Plan what a trip really costs, save for it on time, and know how much cash to take." />

      <Disclosure summary="Plan a new trip" defaultOpen={trips.length === 0}>
        <NewTripForm today={prefs.today} />
      </Disclosure>

      <div className="stagger relative mt-6 grid gap-4 md:grid-cols-2">
        {trips.length === 0 ? <Empty>No trips yet. Where are you off to?</Empty> : null}
        <PresenceList as="fragment">
          {[...upcoming, ...past].map(({ trip, plan }) => {
            const dest = trip.destination ? DESTINATIONS[trip.destination] : undefined
            const done = trip.end_date < prefs.today
            const away = !done && plan.daysLeft <= 0
            const covered = plan.stillToPay > 0 ? Math.min(100, (plan.saved / plan.stillToPay) * 100) : 100
            return (
              <PresenceItem as="div" key={trip.id}>
                <Link href={`/trips/${trip.id}`} className="group block h-full">
                  <Card className={cn("hover:border-accent/50 h-full transition-[border-color,transform] duration-200 group-hover:-translate-y-0.5", done && "opacity-60")}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-2xl" aria-hidden>
                            {dest?.flag ?? <Plane className="text-accent size-6" />}
                          </span>
                          <h2 className="truncate text-lg font-semibold">{trip.name}</h2>
                        </div>
                        <p className="text-muted mt-1 text-sm">
                          {formatDate(trip.start_date, prefs.locale)} → {formatDate(trip.end_date, prefs.locale)} · {plan.days} days
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
                          done ? "bg-surface-2 text-muted" : away ? "bg-accent text-accent-fg" : "bg-accent/15 text-accent",
                        )}
                      >
                        {done ? "Done" : away ? "Away now" : plan.daysLeft === 1 ? "Tomorrow" : `${plan.daysLeft} days to go`}
                      </span>
                    </div>
                    <div className="mt-5 flex items-end justify-between gap-3">
                      <div>
                        <p className="text-muted text-xs">Total trip cost</p>
                        <p className="text-2xl font-semibold">
                          <AnimatedMoney cents={plan.total} prefs={prefs} />
                        </p>
                      </div>
                      {!done && plan.toSave > 0 && plan.daysLeft > 0 ? (
                        <p className="text-right text-sm">
                          <span className="text-accent font-semibold">{fmt(plan.perPay ?? plan.perWeek)}</span>
                          <span className="text-muted"> / {plan.perPay ? "pay" : "week"} to go</span>
                        </p>
                      ) : !done ? (
                        <p className="text-ok text-sm font-medium">Fully covered ✓</p>
                      ) : null}
                    </div>
                    {!done ? (
                      <div className="mt-3">
                        <Progress value={covered} />
                        <p className="text-muted mt-1.5 text-xs">
                          {fmt(plan.saved)} saved · {fmt(plan.paid)} already paid · {fmt(plan.toSave)} still to save
                        </p>
                      </div>
                    ) : null}
                  </Card>
                </Link>
              </PresenceItem>
            )
          })}
        </PresenceList>
      </div>
    </>
  )
}
