import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { AuthShell } from "@/components/auth-shell"
import { env } from "@/lib/env"
import { createSetupAdminClient } from "@/lib/supabase/server"
import { SetupForm } from "./setup-form"

export const metadata: Metadata = { title: "Set up" }

// One-time owner creation. It only exists while SETUP_TOKEN and SUPABASE_SECRET_KEY are set AND
// the instance has no users. Afterwards it 404s; remove both variables once you're in.
export default async function SetupPage() {
  const admin = createSetupAdminClient()
  if (!env.setupToken || !admin) notFound()
  const { data, error } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1,
  })
  if (error || data.users.length > 0) notFound()

  return (
    <AuthShell title="Create the owner account" description="This page works once. After this, nobody else can sign up.">
      <SetupForm />
    </AuthShell>
  )
}
