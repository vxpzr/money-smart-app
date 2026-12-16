"use client"

import { Copy, Download } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui"

/** Shows freshly generated recovery codes once, with copy/download. */
export function RecoveryCodes({ codes }: { codes: string[] }) {
  const text = `Money Smart recovery codes\nEach code works once. Keep them somewhere safe (a password manager is ideal).\n\n${codes.join("\n")}\n`

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }))
    const a = Object.assign(document.createElement("a"), {
      href: url,
      download: "money-smart-recovery-codes.txt",
    })
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="grid gap-3">
      <ul className="bg-surface-2 grid grid-cols-2 gap-2 rounded-xl p-4 font-mono text-sm">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(codes.join("\n"))
            toast.success("Copied")
          }}
        >
          <Copy aria-hidden /> Copy
        </Button>
        <Button variant="secondary" size="sm" onClick={download}>
          <Download aria-hidden /> Download
        </Button>
      </div>
      <p className="text-muted text-xs">These won&apos;t be shown again. Each one gets you in once if you lose your passkey.</p>
    </div>
  )
}
