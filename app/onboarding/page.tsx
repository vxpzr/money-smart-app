import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getPrefs, getProfile, getSession } from "@/lib/data"
import { Wizard } from "./wizard"

export const metadata: Metadata = { title: "Welcome" }

export default async function OnboardingPage() {
  await getSession()
  const profile = await getProfile()
  if (profile.onboarded_at) redirect("/dashboard")
  const prefs = await getPrefs()
  return <Wizard today={prefs.today} />
}
