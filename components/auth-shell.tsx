import type { ReactNode } from "react"
import { ShieldCheck } from "lucide-react"

export function AuthShell({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="animate-fade-up w-full max-w-sm">
        <div className="mb-8 flex items-center gap-2 text-sm font-semibold">
          <span className="bg-accent text-accent-fg grid size-8 place-items-center rounded-lg">
            <ShieldCheck className="size-4" aria-hidden />
          </span>
          Money Smart
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="text-muted mt-2 text-sm">{description}</p> : null}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  )
}
