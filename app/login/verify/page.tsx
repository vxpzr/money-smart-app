import type { Metadata } from "next"
import { AuthShell } from "@/components/auth-shell"
import { safeNext } from "@/lib/safe-next"
import { VerifyForm } from "./verify-form"

export const metadata: Metadata = { title: "Verify it's you" }

export default async function VerifyPage({ searchParams }: PageProps<"/login/verify">) {
  const { next } = await searchParams
  return (
    <AuthShell title="Verify it's you" description="Use your passkey to finish signing in.">
      <VerifyForm next={safeNext(typeof next === "string" ? next : null)} />
    </AuthShell>
  )
}
