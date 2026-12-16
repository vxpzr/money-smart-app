"use client"

import "./globals.css"

// Last resort if the root layout itself fails: no app chrome, no motion, just a way back.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined
  return (
    <html lang="en" data-theme="dark">
      <body className="bg-bg text-fg grid min-h-dvh place-items-center p-6 font-sans">
        <div className="border-border bg-surface animate-fade-up w-full max-w-md rounded-3xl border p-8 text-center">
          <h1 className="text-xl font-semibold">Money Smart couldn&apos;t load</h1>
          <p className="text-muted mt-2 text-sm">Your data is safe. Try again in a moment.</p>
          <button type="button" onClick={() => retry()} className="bg-accent text-accent-fg mt-6 rounded-lg px-4 py-2 text-sm font-medium">
            Try again
          </button>
          {digest ? <p className="text-muted mt-6 font-mono text-[11px]">Error ref: {digest}</p> : null}
        </div>
      </body>
    </html>
  )
}
