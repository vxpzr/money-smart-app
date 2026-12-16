"use client"

import { Check, ChevronDown, Search } from "lucide-react"
import { Children, Fragment, isValidElement, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "@/components/motion"
import { FloatingPanel } from "@/components/popover"
import { cn } from "@/lib/utils"

// Styled, animated replacement for <select>. Takes the same <option>/<optgroup> children, so it's
// a drop-in: uncontrolled (name/defaultValue, works in plain forms via a hidden input) or
// controlled (value/onChange(e) with e.target.value, like a native select).

type Opt = { value: string; label: string; disabled?: boolean; group?: string }

function text(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return ""
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(text).join("")
  if (isValidElement<{ children?: ReactNode }>(node)) return text(node.props.children)
  return ""
}

function collect(children: ReactNode, group?: string, out: Opt[] = []): Opt[] {
  Children.forEach(children, (child) => {
    if (
      !isValidElement<{
        children?: ReactNode
        value?: string | number
        label?: string
        disabled?: boolean
      }>(child)
    )
      return
    if (child.type === Fragment) collect(child.props.children, group, out)
    else if (child.type === "optgroup") collect(child.props.children, child.props.label, out)
    else if (child.type === "option") {
      const label = text(child.props.children)
      out.push({
        value: child.props.value != null ? String(child.props.value) : label,
        label,
        disabled: child.props.disabled,
        group,
      })
    }
  })
  return out
}

type ChangeEvent = {
  target: { value: string; name: string }
  currentTarget: { value: string; name: string }
}

export type SelectProps = {
  name?: string
  value?: string | number
  defaultValue?: string | number
  onChange?: (e: ChangeEvent) => void
  required?: boolean
  disabled?: boolean
  className?: string
  id?: string
  children?: ReactNode
  placeholder?: string
  "aria-label"?: string
}

export function Select({
  name,
  value: controlled,
  defaultValue,
  onChange,
  required,
  disabled,
  className,
  id,
  children,
  placeholder = "Select…",
  "aria-label": ariaLabel,
}: SelectProps) {
  const options = useMemo(() => collect(children), [children])
  const initial = defaultValue != null ? String(defaultValue) : (options.find((o) => !o.disabled)?.value ?? "")
  const [internal, setInternal] = useState(initial)
  const value = controlled != null ? String(controlled) : internal
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const hidden = useRef<HTMLInputElement>(null)
  const listId = useId()
  const selected = options.find((o) => o.value === value)

  function pick(v: string) {
    if (controlled == null) setInternal(v)
    const t = { value: v, name: name ?? "" }
    onChange?.({ target: t, currentTarget: t })
  }

  // Follow <form>.reset().
  useEffect(() => {
    const form = hidden.current?.form
    if (!form || controlled != null) return
    const onReset = () => setInternal(initial)
    form.addEventListener("reset", onReset)
    return () => form.removeEventListener("reset", onReset)
  }, [controlled, initial])

  function onTriggerKey(e: React.KeyboardEvent) {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
      e.preventDefault()
      setOpen(true)
    }
  }

  return (
    <>
      <button
        ref={trigger}
        id={id}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onTriggerKey}
        className={cn(
          "border-border bg-surface flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm transition-[border-color,box-shadow] duration-150",
          "hover:border-muted/40 focus:border-accent/60 focus:ring-accent/15 focus:ring-3 focus:outline-none disabled:opacity-60",
          open && "border-accent/60 ring-accent/15 ring-3",
          className,
        )}
      >
        <span className={cn("truncate", !selected?.label && "text-muted/70")}>{selected?.label || placeholder}</span>
        <ChevronDown className={cn("text-muted size-4 shrink-0 transition-transform duration-200", open && "text-accent rotate-180")} aria-hidden />
      </button>
      <input ref={hidden} name={name} value={value} required={required} onChange={() => {}} tabIndex={-1} aria-hidden className="pointer-events-none absolute h-0 w-0 opacity-0" />
      <AnimatePresence>
        {open ? (
          <FloatingPanel
            anchor={trigger}
            matchWidth
            width={200}
            className="flex flex-col overflow-hidden p-1"
            onClose={(refocus) => {
              setOpen(false)
              if (refocus) trigger.current?.focus()
            }}
          >
            <Listbox
              id={listId}
              options={options}
              value={value}
              onPick={(v) => {
                pick(v)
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

function Listbox({ id, options, value, onPick }: { id: string; options: Opt[]; value: string; onPick: (v: string) => void }) {
  const searchable = options.length > 8
  const [query, setQuery] = useState("")
  const shown = query ? options.filter((o) => o.label.toLowerCase().includes(query.toLowerCase())) : options
  const enabled = shown.filter((o) => !o.disabled)
  const [active, setActive] = useState(() =>
    Math.max(
      0,
      enabled.findIndex((o) => o.value === value),
    ),
  )
  const list = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const typed = useRef({ text: "", at: 0 })
  const activeValue = enabled[Math.min(active, enabled.length - 1)]?.value

  useEffect(() => {
    ;(searchable ? search.current : list.current)?.focus({
      preventScroll: true,
    })
  }, [searchable])

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-active="true"]`)?.scrollIntoView({ block: "nearest" })
  }, [activeValue])

  function onKey(e: React.KeyboardEvent) {
    const last = enabled.length - 1
    if (e.key === "ArrowDown") setActive((a) => Math.min(last, a + 1))
    else if (e.key === "ArrowUp") setActive((a) => Math.max(0, a - 1))
    else if (e.key === "Home") setActive(0)
    else if (e.key === "End") setActive(last)
    else if (e.key === "PageDown") setActive((a) => Math.min(last, a + 8))
    else if (e.key === "PageUp") setActive((a) => Math.max(0, a - 8))
    else if (e.key === "Enter" || (e.key === " " && !searchable)) {
      if (activeValue != null) onPick(activeValue)
    } else if (!searchable && e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
      // Type-ahead: jump to the first option starting with what was typed.
      const now = Date.now()
      typed.current = {
        text: (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase(),
        at: now,
      }
      const i = enabled.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text))
      if (i >= 0) setActive(i)
      return
    } else return
    e.preventDefault()
  }
  return (
    <div onKeyDown={onKey} className="flex min-h-0 flex-col">
      {searchable ? (
        <div className="relative mb-1 shrink-0">
          <Search className="text-muted pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" aria-hidden />
          <input
            ref={search}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            placeholder="Search…"
            aria-label="Search options"
            aria-controls={id}
            aria-activedescendant={activeValue != null ? `${id}-${activeValue}` : undefined}
            className="bg-surface-2 placeholder:text-muted/70 h-8 w-full rounded-lg pr-2 pl-8 text-sm outline-none"
          />
        </div>
      ) : null}
      <div
        ref={list}
        id={id}
        role="listbox"
        tabIndex={searchable ? -1 : 0}
        aria-activedescendant={activeValue != null ? `${id}-${activeValue}` : undefined}
        className="max-h-72 min-h-0 overflow-y-auto overscroll-contain outline-none"
      >
        {shown.length === 0 ? <p className="text-muted px-3 py-6 text-center text-sm">No matches</p> : null}
        {shown.map((o, i) => {
          const header = o.group && (i === 0 || shown[i - 1]!.group !== o.group) ? o.group : null
          const isActive = o.value === activeValue
          const isSelected = o.value === value
          return (
            <Fragment key={`${o.group ?? ""}-${o.value}`}>
              {header ? <div className="text-muted px-3 pt-2.5 pb-1 text-[11px] font-semibold tracking-wide uppercase">{header}</div> : null}
              <motion.div
                id={`${id}-${o.value}`}
                role="option"
                aria-selected={isSelected}
                aria-disabled={o.disabled}
                data-active={isActive}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, delay: Math.min(i, 10) * 0.015 }}
                onPointerMove={() => !o.disabled && setActive(enabled.indexOf(o))}
                onClick={() => !o.disabled && onPick(o.value)}
                className={cn(
                  "relative flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm",
                  o.disabled && "cursor-default opacity-40",
                  isSelected && "font-medium",
                )}
              >
                {isActive ? (
                  <motion.span layoutId={`${id}-hl`} className="bg-surface-2 absolute inset-0 rounded-lg" transition={{ type: "spring", stiffness: 600, damping: 40 }} />
                ) : null}
                <span className={cn("relative truncate", !o.label && "text-muted")}>{o.label || "—"}</span>
                {isSelected ? <Check className="animate-pop text-accent relative size-4 shrink-0" aria-hidden /> : null}
              </motion.div>
            </Fragment>
          )
        })}
      </div>
    </div>
  )
}
