"use client"

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react"
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react"
import { FloatingPanel } from "@/components/popover"
import { AnimatePresence, EASE_OUT, motion } from "@/components/motion"
import { addDays, addMonths, daysInMonth, formatDate, fromParts, isISODate, parts, todayIn, type ISODate } from "@/lib/dates"
import { cn } from "@/lib/utils"

// Our own date picker: consistent across browsers, styled and animated like the rest of the app,
// and fast for far-away dates (month and year grids). Works in plain <form>s via a hidden input
// (name/defaultValue/required) or controlled (value/onChange).

const LocaleContext = createContext<{ locale: string; timezone: string }>({
  locale: "en-AU",
  timezone: "Australia/Sydney",
})

export function DateLocaleProvider({ locale, timezone, children }: { locale: string; timezone: string; children: ReactNode }) {
  return <LocaleContext.Provider value={{ locale, timezone }}>{children}</LocaleContext.Provider>
}

type View = "days" | "months" | "years"

type Props = {
  name?: string
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  min?: string
  max?: string
  required?: boolean
  disabled?: boolean
  placeholder?: string
  locale?: string
  /** Where the calendar opens when nothing is selected (e.g. 30 years ago for a birthday). */
  openTo?: string
  startView?: View
  className?: string
  "aria-label"?: string
  id?: string
}

function firstDayOfWeek(locale: string) {
  try {
    const info = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number }
      weekInfo?: { firstDay: number }
    }
    const fd = info.getWeekInfo?.().firstDay ?? info.weekInfo?.firstDay
    if (fd) return fd % 7 // Intl: 1 = Monday … 7 = Sunday -> JS: 0 = Sunday
  } catch {}
  return /-(US|CA|JP|BR|PH|IL)$/i.test(locale) ? 0 : 1
}

const clampDate = (d: ISODate, min?: string, max?: string) => (min && d < min ? min : max && d > max ? max : d)

export function DatePicker({
  name,
  value: controlled,
  defaultValue = "",
  onChange,
  min,
  max,
  required,
  disabled,
  placeholder = "Pick a date",
  locale: localeProp,
  openTo,
  startView = "days",
  className,
  id,
  "aria-label": ariaLabel,
}: Props) {
  const ctx = useContext(LocaleContext)
  const locale = localeProp ?? ctx.locale
  const [today, setToday] = useState(() => todayIn(ctx.timezone))
  const [internal, setInternal] = useState(defaultValue)
  const value = controlled ?? internal
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const hidden = useRef<HTMLInputElement>(null)
  const autoId = useId()

  const set = useCallback(
    (v: string) => {
      if (controlled === undefined) setInternal(v)
      onChange?.(v)
    },
    [controlled, onChange],
  )

  // Follow <form>.reset() (ActionForm resets after a successful save).
  useEffect(() => {
    const form = hidden.current?.form
    if (!form || controlled !== undefined) return
    const onReset = () => setInternal(defaultValue)
    form.addEventListener("reset", onReset)
    return () => form.removeEventListener("reset", onReset)
  }, [controlled, defaultValue])

  return (
    <>
      <button
        ref={trigger}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel ? `${ariaLabel}${value ? `: ${formatDate(value, locale)}` : ""}` : undefined}
        onClick={() => {
          setToday(todayIn(ctx.timezone))
          setOpen((o) => !o)
        }}
        className={cn(
          "border-border bg-surface flex h-10 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm transition-[border-color,box-shadow] duration-150",
          "hover:border-muted/40 focus:border-accent/60 focus:ring-accent/15 focus:ring-3 focus:outline-none disabled:opacity-60",
          open && "border-accent/60 ring-accent/15 ring-3",
          className,
        )}
      >
        <span className={cn("tabular truncate", !value && "text-muted/70")}>{value && isISODate(value) ? formatDate(value, locale) : placeholder}</span>
        <CalendarDays className={cn("text-muted size-4 shrink-0 transition-colors", open && "text-accent")} aria-hidden />
      </button>
      {/* Carries the value in plain forms. Not readOnly, so `required` still blocks submit. */}
      <input
        ref={hidden}
        name={name}
        value={value}
        required={required}
        onChange={() => {}}
        tabIndex={-1}
        aria-hidden
        className="pointer-events-none absolute h-0 w-0 opacity-0"
        id={`${autoId}-value`}
      />
      <AnimatePresence>
        {open ? (
          <FloatingPanel
            anchor={trigger}
            role="dialog"
            aria-label="Choose a date"
            width={296}
            className="p-3"
            onClose={(refocus) => {
              setOpen(false)
              if (refocus) trigger.current?.focus()
            }}
          >
            <Calendar
              value={value}
              today={today}
              locale={locale}
              min={min}
              max={max}
              required={required}
              openTo={openTo}
              startView={value ? "days" : startView}
              onPick={(v) => {
                set(v)
                setOpen(false)
                trigger.current?.focus()
              }}
              onClear={() => {
                set("")
                setOpen(false)
                trigger.current?.focus()
              }}
            />
          </FloatingPanel>
        ) : null}
      </AnimatePresence>
    </>
  )
}

// ---- Calendar -------------------------------------------------------------------------------

function Calendar({
  value,
  today,
  locale,
  min,
  max,
  required,
  openTo,
  startView,
  onPick,
  onClear,
}: {
  value: string
  today: ISODate
  locale: string
  min?: string
  max?: string
  required?: boolean
  openTo?: string
  startView: View
  onPick: (v: ISODate) => void
  onClear: () => void
}) {
  const initial = clampDate(isISODate(value) ? value : openTo && isISODate(openTo) ? openTo : today, min, max)
  const [view, setView] = useState<View>(startView)
  const [cursor, setCursor] = useState<ISODate>(initial) // focused day; its month is the one shown
  const [dir, setDir] = useState(0)
  const [keyNav, setKeyNav] = useState(false)
  const grid = useRef<HTMLDivElement>(null)
  const { y, m } = parts(cursor)
  const yearPageStart = y - (y % 12)

  const weekStart = firstDayOfWeek(locale)
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, {
      weekday: "short",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(2024, 0, 7 + ((weekStart + i) % 7)))),
  )
  const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const lead = (firstWeekday - weekStart + 7) % 7
  const start = addDays(fromParts(y, m, 1), -lead)
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const disabled = (d: ISODate) => (min ? d < min : false) || (max ? d > max : false)

  const move = (next: ISODate, nav = true) => {
    const n = clampDate(next, min, max)
    const np = parts(n)
    if (np.y !== y || np.m !== m) setDir(n > cursor ? 1 : -1)
    setCursor(n)
    setKeyNav(nav)
  }

  // Keep keyboard focus on the cursor day as it moves.
  useEffect(() => {
    if (view !== "days") return
    const el = grid.current?.querySelector<HTMLButtonElement>(`[data-date="${cursor}"]`)
    if (keyNav) el?.focus()
  }, [cursor, keyNav, view])

  // Focus something sensible when opening.
  useEffect(() => {
    const t = setTimeout(() => {
      const el = grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')
      el?.focus({ preventScroll: true })
    }, 30)
    return () => clearTimeout(t)
  }, [view])

  function onDayKey(e: React.KeyboardEvent) {
    const step: Record<string, () => ISODate> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      PageUp: () => addMonths(cursor, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(cursor, e.shiftKey ? 12 : 1),
      Home: () => addDays(cursor, -((new Date(cursor + "T00:00:00Z").getUTCDay() - weekStart + 7) % 7)),
      End: () => addDays(cursor, 6 - ((new Date(cursor + "T00:00:00Z").getUTCDay() - weekStart + 7) % 7)),
    }
    const fn = step[e.key]
    if (fn) {
      e.preventDefault()
      move(fn())
    }
  }

  const header =
    view === "days"
      ? new Intl.DateTimeFormat(locale, {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        }).format(new Date(Date.UTC(y, m - 1, 1)))
      : view === "months"
        ? String(y)
        : `${yearPageStart} – ${yearPageStart + 11}`

  function shift(delta: number) {
    setDir(delta)
    setKeyNav(false)
    if (view === "days") setCursor((c) => clampDate(addMonths(c, delta), min, max))
    else if (view === "months") setCursor((c) => clampDate(addMonths(c, delta * 12), min, max))
    else setCursor((c) => clampDate(addMonths(c, delta * 144), min, max))
  }

  const slide = {
    enter: (d: number) => ({ opacity: 0, x: d * 24 }),
    center: { opacity: 1, x: 0 },
    exit: (d: number) => ({ opacity: 0, x: d * -24 }),
  }
  const pageKey = view === "days" ? `${y}-${m}` : view === "months" ? `${y}` : `${yearPageStart}`

  return (
    <div className="select-none">
      <div className="mb-2 flex items-center justify-between gap-1">
        <NavButton label={view === "days" ? "Previous month" : view === "months" ? "Previous year" : "Previous years"} onClick={() => shift(-1)}>
          <ChevronLeft />
        </NavButton>
        <button
          type="button"
          onClick={() => {
            setDir(0)
            setView(view === "days" ? "months" : view === "months" ? "years" : "days")
          }}
          className="hover:bg-surface-2 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors"
          aria-live="polite"
        >
          {header}
        </button>
        <NavButton label={view === "days" ? "Next month" : view === "months" ? "Next year" : "Next years"} onClick={() => shift(1)}>
          <ChevronRight />
        </NavButton>
      </div>

      <div className="relative h-[264px] overflow-hidden" ref={grid}>
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={`${view}-${pageKey}`}
            custom={dir}
            variants={
              dir === 0
                ? {
                    enter: { opacity: 0, scale: 0.97 },
                    center: { opacity: 1, scale: 1 },
                    exit: { opacity: 0, scale: 1.02 },
                  }
                : slide
            }
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.22, ease: EASE_OUT }}
            className="absolute inset-0"
          >
            {view === "days" ? (
              <div role="grid" aria-label={header} onKeyDown={onDayKey}>
                <div role="row" className="mb-1 grid grid-cols-7">
                  {weekdays.map((w) => (
                    <span key={w} role="columnheader" className="text-muted py-1 text-center text-[11px] font-medium uppercase">
                      {w}
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-y-0.5">
                  {cells.map((d) => {
                    const inMonth = parts(d).m === m
                    const selected = d === value
                    const isToday = d === today
                    const off = disabled(d)
                    return (
                      <button
                        key={d}
                        type="button"
                        role="gridcell"
                        data-date={d}
                        tabIndex={d === cursor ? 0 : -1}
                        aria-selected={selected}
                        aria-current={isToday ? "date" : undefined}
                        aria-label={formatDate(d, locale, {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                        disabled={off}
                        onClick={() => onPick(d)}
                        onFocus={() => d !== cursor && setCursor(d)}
                        className={cn(
                          "tabular relative mx-auto grid size-9 place-items-center rounded-full text-sm transition-[background-color,color,transform] duration-150 active:scale-90",
                          !inMonth && "text-muted/45",
                          inMonth && !selected && "hover:bg-surface-2",
                          isToday && !selected && "text-accent ring-accent/60 font-semibold ring-1",
                          selected && "text-accent-fg font-semibold",
                          off && "pointer-events-none opacity-30",
                        )}
                      >
                        {selected ? (
                          <motion.span
                            layoutId="date-picker-selected"
                            className="bg-accent shadow-accent/25 absolute inset-0 rounded-full shadow-md"
                            transition={{
                              type: "spring",
                              stiffness: 500,
                              damping: 35,
                            }}
                          />
                        ) : null}
                        <span className="relative">{parts(d).d}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : view === "months" ? (
              <div className="grid h-full grid-cols-3 gap-2 pt-2">
                {Array.from({ length: 12 }, (_, i) => {
                  const label = new Intl.DateTimeFormat(locale, {
                    month: "short",
                    timeZone: "UTC",
                  }).format(new Date(Date.UTC(y, i, 1)))
                  const current = i + 1 === m
                  const selected = isISODate(value) && parts(value).y === y && parts(value).m === i + 1
                  return (
                    <GridChoice
                      key={i}
                      tabIndex={current ? 0 : -1}
                      selected={selected}
                      current={current}
                      onClick={() => {
                        setDir(0)
                        setCursor(clampDate(fromParts(y, i + 1, Math.min(parts(cursor).d, daysInMonth(y, i + 1))), min, max))
                        setView("days")
                      }}
                    >
                      {label}
                    </GridChoice>
                  )
                })}
              </div>
            ) : (
              <div className="grid h-full grid-cols-3 gap-2 pt-2">
                {Array.from({ length: 12 }, (_, i) => {
                  const year = yearPageStart + i
                  const outOfRange = (min && year < parts(min).y) || (max && year > parts(max).y)
                  return (
                    <GridChoice
                      key={year}
                      tabIndex={year === y ? 0 : -1}
                      selected={isISODate(value) && parts(value).y === year}
                      current={year === y}
                      disabled={!!outOfRange}
                      onClick={() => {
                        setDir(0)
                        setCursor(clampDate(fromParts(year, m, Math.min(parts(cursor).d, daysInMonth(year, m))), min, max))
                        setView("months")
                      }}
                    >
                      {year}
                    </GridChoice>
                  )
                })}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="border-border mt-2 flex items-center justify-between border-t pt-2">
        <button
          type="button"
          disabled={disabled(today)}
          onClick={() => onPick(today)}
          className="text-accent hover:bg-accent/10 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-40"
        >
          Today
        </button>
        {!required && value ? (
          <button type="button" onClick={onClear} className="text-muted hover:bg-surface-2 hover:text-fg rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors">
            Clear
          </button>
        ) : null}
      </div>
    </div>
  )
}

function NavButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="text-muted hover:bg-surface-2 hover:text-fg grid size-8 place-items-center rounded-lg transition-[background-color,color,transform] active:scale-90 [&_svg]:size-4"
    >
      {children}
    </button>
  )
}

function GridChoice({
  children,
  selected,
  current,
  disabled,
  tabIndex,
  onClick,
}: {
  children: ReactNode
  selected: boolean
  current: boolean
  disabled?: boolean
  tabIndex: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      tabIndex={tabIndex}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-xl text-sm font-medium transition-[background-color,color,transform] duration-150 active:scale-95",
        selected ? "bg-accent text-accent-fg" : current ? "bg-surface-2 ring-accent/50 ring-1" : "hover:bg-surface-2",
        disabled && "pointer-events-none opacity-30",
      )}
    >
      {children}
    </button>
  )
}
