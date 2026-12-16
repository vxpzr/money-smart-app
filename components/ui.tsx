import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps, ReactNode } from "react"
import { cn } from "@/lib/utils"

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-[color,background-color,border-color,opacity,transform] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-accent text-accent-fg hover:opacity-90",
        secondary: "border border-border bg-surface hover:bg-surface-2",
        ghost: "hover:bg-surface-2",
        danger: "bg-danger text-white hover:opacity-90",
      },
      size: { sm: "h-8 px-3", md: "h-10 px-4", icon: "size-8" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
)

export function Button({ className, variant, size, ...props }: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />
}

const field =
  "h-10 w-full rounded-lg border border-border bg-surface px-3 text-base sm:text-sm transition-[border-color,box-shadow] duration-150 placeholder:text-muted/70 focus:border-accent/60 focus:ring-3 focus:ring-accent/15 focus:outline-none disabled:opacity-60"

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(field, className)} {...props} />
}

export { Select } from "@/components/select"

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(field, "h-auto min-h-20 py-2", className)} {...props} />
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("grid gap-1.5 text-sm", className)}>
      <span className="font-medium">{label}</span>
      {children}
      {hint ? <span className="text-muted text-xs">{hint}</span> : null}
    </label>
  )
}

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("border-border bg-surface rounded-2xl border p-5", className)} {...props} />
}

export function CardTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-muted text-sm font-semibold tracking-tight uppercase">{children}</h2>
      {action}
    </div>
  )
}

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="text-muted mt-1 text-sm">{description}</p> : null}
      </div>
      {action}
    </header>
  )
}

export function Badge({ className, ...props }: ComponentProps<"span">) {
  return <span className={cn("bg-surface-2 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", className)} {...props} />
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="animate-fade-in border-border text-muted rounded-xl border border-dashed p-6 text-center text-sm">{children}</p>
}

export function Progress({ value, color, danger }: { value: number; color?: string; danger?: boolean }) {
  const pct = Math.max(0, Math.min(100, value))
  return (
    <div className="bg-surface-2 h-2 overflow-hidden rounded-full" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div
        className={cn("animate-grow-x h-full rounded-full transition-[width] duration-700", danger ? "bg-danger" : !color && "bg-accent")}
        style={{
          width: `${pct}%`,
          ...(color && !danger ? { background: color } : {}),
        }}
      />
    </div>
  )
}

/** Collapsible inline panel used for "Add ..." forms, no JS needed. */
export { Disclosure } from "@/components/collapsible"
