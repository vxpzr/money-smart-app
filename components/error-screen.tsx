"use client"

import { Compass, Home, RotateCw, TriangleAlert } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { EASE_OUT, motion } from "@/components/motion"
import { buttonVariants } from "@/components/ui"
import { cn } from "@/lib/utils"

/** Shared look for "something broke" and "page not found". */
export function ErrorScreen({ kind, digest, retry }: { kind: "error" | "not-found"; digest?: string; retry?: () => void }) {
  const [retrying, setRetrying] = useState(false)
  const lost = kind === "not-found"
  const Icon = lost ? Compass : TriangleAlert
  return (
    <div className="grid min-h-[70dvh] place-items-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: EASE_OUT }}
        className="border-border bg-surface w-full max-w-md rounded-3xl border p-8 text-center shadow-xl shadow-black/10"
      >
        <motion.span
          initial={{ scale: 0.5, rotate: lost ? -90 : -12 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ delay: 0.1, type: "spring", stiffness: 300, damping: 16 }}
          className={cn("mx-auto mb-5 grid size-14 place-items-center rounded-2xl", lost ? "bg-accent/15 text-accent" : "bg-danger/15 text-danger")}
        >
          <Icon className="size-7" aria-hidden />
        </motion.span>
        <h1 className="text-xl font-semibold tracking-tight">{lost ? "This page doesn't exist" : "Something went wrong"}</h1>
        <p className="text-muted mt-2 text-sm">
          {lost
            ? "The link might be old, or the thing it pointed to was deleted."
            : "That didn't load properly. Your data is safe. Try again, and if it keeps happening, head back to the dashboard."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {retry ? (
            <button
              type="button"
              className={buttonVariants()}
              onClick={() => {
                setRetrying(true)
                retry()
                setTimeout(() => setRetrying(false), 1500)
              }}
            >
              <RotateCw className={cn("size-4", retrying && "animate-spin")} aria-hidden /> Try again
            </button>
          ) : null}
          <Link href="/dashboard" className={buttonVariants({ variant: retry ? "secondary" : "primary" })}>
            <Home className="size-4" aria-hidden /> Dashboard
          </Link>
        </div>
        {digest ? <p className="text-muted/70 mt-6 font-mono text-[11px]">Error ref: {digest}</p> : null}
      </motion.div>
    </div>
  )
}
