import { LogOut, ShieldCheck } from "lucide-react"
import { MobileTabBar, MobileTopBar } from "@/components/mobile-nav"
import { Nav } from "@/components/nav"
import { signOut } from "@/lib/actions/settings"
import { redirect } from "next/navigation"
import { DateLocaleProvider } from "@/components/date-picker"
import { getPrefs, getProfile, getRecurring, getSession } from "@/lib/data"
import { dueSoon } from "@/lib/reminders"

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { email } = await getSession()
  // First visit: collect the basics before showing the app.
  if (!(await getProfile()).onboarded_at) redirect("/onboarding")
  const prefs = await getPrefs()
  const [profile, recurring] = await Promise.all([getProfile(), getRecurring()])
  const badges = { "/recurring": dueSoon(recurring, prefs.today, profile.reminder_days).length }
  return (
    <div className="mx-auto flex min-h-dvh max-w-7xl">
      <aside className="border-border sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r p-4 md:flex">
        <div className="mb-6 flex items-center gap-2 px-2 pt-2 text-sm font-semibold">
          <span className="bg-accent text-accent-fg grid size-8 place-items-center rounded-lg">
            <ShieldCheck className="size-4" aria-hidden />
          </span>
          Money Smart
        </div>
        <Nav badges={badges} />
        <div className="border-border mt-auto grid gap-2 border-t pt-4">
          <p className="text-muted truncate px-3 text-xs" title={email}>
            {email}
          </p>
          <form action={signOut}>
            <button className="text-muted hover:bg-surface-2 hover:text-fg flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm">
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </form>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <MobileTopBar />
        <main className="p-4 pb-[calc(env(safe-area-inset-bottom)+6rem)] sm:p-6 sm:pb-[calc(env(safe-area-inset-bottom)+6rem)] md:pb-8 lg:p-8">
          <DateLocaleProvider locale={prefs.locale} timezone={prefs.timezone}>
            {children}
          </DateLocaleProvider>
        </main>
      </div>
      <MobileTabBar email={email} signOut={signOut} badges={badges} />
    </div>
  )
}
