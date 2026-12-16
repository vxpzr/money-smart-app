import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AuthShell } from "@/components/auth-shell"
import { listPasskeys, passwordSession } from "@/lib/passkeys"
import { EnrollFlow } from "./enroll-flow"

export const metadata: Metadata = { title: "Secure your account" }

// First sign-in only: password done, no passkey exists yet. Once one exists, sessions go to
// /login/verify instead, so a stolen password can't be used here to add the thief's passkey.
export default async function EnrollPage() {
  const session = await passwordSession()
  if (!session) redirect("/login")
  if ((await listPasskeys(session.userId)).length > 0) redirect("/login/verify")

  return (
    <AuthShell
      title="Secure your account"
      description="Create a passkey (Face ID, Touch ID, Windows Hello, your phone or a security key). Every sign-in will need it, so nobody gets in with just your password."
    >
      <EnrollFlow />
    </AuthShell>
  )
}
