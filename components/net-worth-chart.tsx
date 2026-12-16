"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion, SlidingPill } from "@/components/motion"
import { formatDate } from "@/lib/dates"
import { formatMoney, type MoneyPrefs } from "@/lib/money"
import type { NetWorthPoint } from "@/lib/networth"
import { cn } from "@/lib/utils"

const RANGES = [
  { key: "1M", days: 31 },
  { key: "3M", days: 92 },
  { key: "6M", days: 183 },
  { key: "1Y", days: 366 },
] as const

const RANGE_LABEL = { "1M": "the last month", "3M": "the last 3 months", "6M": "the last 6 months", "1Y": "the last year" } as const

const H = 200
const PAD_Y = 14

/** Net worth line with range switcher and a hover/touch readout. */
export function NetWorthChart({ points, prefs }: { points: NetWorthPoint[]; prefs: MoneyPrefs }) {
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("3M")
  const [hover, setHover] = useState<number | null>(null)
  const [width, setWidth] = useState(0)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e!.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const shown = useMemo(() => points.slice(-RANGES.find((r) => r.key === range)!.days), [points, range])
  const fmt = (c: number) => formatMoney(c, prefs)

  const geo = useMemo(() => {
    if (shown.length < 2 || width === 0) return null
    const values = shown.map((p) => p.cents)
    let lo = Math.min(...values)
    let hi = Math.max(...values)
    if (hi - lo < 100) {
      lo -= 5000
      hi += 5000
    }
    const x = (i: number) => (i / (shown.length - 1)) * width
    const y = (v: number) => PAD_Y + (1 - (v - lo) / (hi - lo)) * (H - PAD_Y * 2)
    const line = (from: number, to: number) =>
      shown
        .slice(from, to + 1)
        .map((p, k) => `${k ? "L" : "M"}${x(from + k).toFixed(1)},${y(p.cents).toFixed(1)}`)
        .join("")
    // The estimated stretch (before daily totals were saved) is drawn dashed.
    const lastEstimated = shown.findLastIndex((p) => p.estimated)
    const realFrom = Math.max(0, lastEstimated)
    const real = line(realFrom, shown.length - 1)
    const area = `${real}L${width},${H}L${x(realFrom)},${H}Z`
    return { x, y, real, area, estimated: lastEstimated > 0 ? line(0, lastEstimated) : null, zero: lo < 0 && hi > 0 ? y(0) : null }
  }, [shown, width])

  const first = shown[0]
  const last = shown.at(-1)
  const focus = hover !== null ? shown[hover] : last
  const change = first && last ? last.cents - first.cents : 0

  function pick(e: React.PointerEvent<HTMLDivElement>) {
    if (!geo || shown.length < 2) return
    const rect = e.currentTarget.getBoundingClientRect()
    const i = Math.round(((e.clientX - rect.left) / rect.width) * (shown.length - 1))
    setHover(Math.max(0, Math.min(shown.length - 1, i)))
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className={cn("tabular text-3xl font-semibold transition-colors", focus && focus.cents < 0 && "text-danger")}>{focus ? fmt(focus.cents) : "-"}</p>
          <p className="text-muted text-sm">
            {hover !== null && focus ? (
              <>
                {formatDate(focus.date, prefs.locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
                {focus.estimated ? " · estimated" : ""}
              </>
            ) : (
              <>
                <span className={cn("font-medium", change > 0 ? "text-ok" : change < 0 ? "text-danger" : "")}>
                  {change > 0 ? "+" : change < 0 ? "−" : ""}
                  {fmt(Math.abs(change))}
                </span>{" "}
                over {RANGE_LABEL[range]}
              </>
            )}
          </p>
        </div>
        <div className="bg-surface-2 relative flex rounded-lg p-1" role="tablist" aria-label="Time range">
          {RANGES.map((r) => (
            <button
              key={r.key}
              role="tab"
              aria-selected={range === r.key}
              onClick={() => setRange(r.key)}
              className={cn("relative rounded-md px-3 py-1 text-xs font-medium transition-colors", range === r.key ? "text-fg" : "text-muted hover:text-fg")}
            >
              {range === r.key ? <SlidingPill id="net-worth-range" className="bg-surface absolute inset-0 rounded-md shadow-sm" /> : null}
              <span className="relative">{r.key}</span>
            </button>
          ))}
        </div>
      </div>

      <div ref={box} className="relative touch-pan-y select-none" style={{ height: H }} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)}>
        {geo ? (
          <svg
            key={`${range}-${width}`}
            width={width}
            height={H}
            className="overflow-visible"
            role="img"
            aria-label={`Net worth over ${range}, from ${fmt(first!.cents)} to ${fmt(last!.cents)}`}
          >
            <defs>
              <linearGradient id="nw-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.25" />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75].map((f) => (
              <line key={f} x1="0" x2={width} y1={H * f} y2={H * f} stroke="var(--border)" strokeDasharray="2 4" />
            ))}
            {geo.zero !== null ? <line x1="0" x2={width} y1={geo.zero} y2={geo.zero} stroke="var(--muted)" strokeOpacity="0.5" /> : null}
            <motion.path d={geo.area} fill="url(#nw-fill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.4 }} />
            {geo.estimated ? <path d={geo.estimated} fill="none" stroke="var(--muted)" strokeOpacity="0.7" strokeWidth="2" strokeDasharray="4 5" /> : null}
            <path d={geo.real} pathLength={1} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="animate-draw" />
            <AnimatePresence>
              {hover !== null ? (
                <motion.g key="hover" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                  <line x1={geo.x(hover)} x2={geo.x(hover)} y1="0" y2={H} stroke="var(--muted)" strokeOpacity="0.6" />
                  <circle cx={geo.x(hover)} cy={geo.y(shown[hover]!.cents)} r="5" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
                </motion.g>
              ) : null}
            </AnimatePresence>
          </svg>
        ) : null}
      </div>
      <div className="text-muted mt-1 flex justify-between text-[11px]">
        <span>{first ? formatDate(first.date, prefs.locale, { day: "numeric", month: "short" }) : ""}</span>
        <span>Today</span>
      </div>
      {shown.some((p) => p.estimated) ? (
        <p className="text-muted mt-3 text-xs">
          The dashed part is worked out backwards from your transactions. From now on a real total is saved each day you open Money Smart, so the line gets more exact over time.
        </p>
      ) : null}
    </div>
  )
}
