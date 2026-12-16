import { Download } from "lucide-react"
import { centsToInput } from "@/lib/money"
import { DatePicker } from "@/components/date-picker"
import type { Metadata } from "next"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { buttonVariants, Card, CardTitle, Field, Input, PageHeader, Select } from "@/components/ui"
import { deleteAllData, saveProfile, signOutEverywhere } from "@/lib/actions/settings"
import { getPrefs, getProfile, getSession } from "@/lib/data"
import { listPasskeys, remainingRecoveryCodes } from "@/lib/passkeys"
import { EMPLOYMENT, HOUSING, RELATIONSHIP } from "@/lib/onboarding"
import type { AuditEntry } from "@/lib/types"
import { cookies } from "next/headers"
import { THEME_COOKIE, parseTheme } from "@/lib/theme"
import { Appearance } from "./appearance"
import { SecurityPanel } from "./security-panel"

export const metadata: Metadata = { title: "Settings" }

const CURRENCIES = ["AUD", "NZD", "USD", "CAD", "GBP", "EUR", "JPY", "SGD", "HKD", "INR", "ZAR"]
const EVENT_LABELS: Record<string, string> = {
  sign_in: "Signed in",
  sign_out: "Signed out",
  passkey_added: "Passkey added",
  passkey_removed: "Passkey removed",
  recovery_code_used: "Recovery code used",
  recovery_codes_generated: "New recovery codes",
  export: "Data exported",
  delete_all: "All data deleted",
  settings_changed: "Settings changed",
}

export default async function SettingsPage() {
  const [{ supabase, userId }, profile] = await Promise.all([getSession(), getProfile()])
  const [passkeys, codesLeft] = await Promise.all([listPasskeys(userId), remainingRecoveryCodes(userId)])
  const { data } = await supabase.from("audit_log").select("id, event, ip, user_agent, created_at").order("created_at", { ascending: false }).limit(30)
  const log = (data ?? []) as AuditEntry[]
  const prefs = await getPrefs()
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value)
  const timeFmt = new Intl.DateTimeFormat(profile.locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: profile.timezone,
  })

  return (
    <>
      <PageHeader title="Settings" />
      <div className="stagger grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle>Preferences</CardTitle>
          <ActionForm action={saveProfile} resetOnSuccess={false} className="grid gap-4 sm:grid-cols-2">
            <Field label="Your name">
              <Input name="display_name" maxLength={80} defaultValue={profile.display_name ?? ""} />
            </Field>
            <Field label="Currency" hint="Changing it doesn't convert existing amounts.">
              <Input name="currency" list="currencies" defaultValue={profile.currency} maxLength={3} required />
              <datalist id="currencies">
                {CURRENCIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
            <Field label="Number & date locale" hint="e.g. en-AU, en-US, de-DE">
              <Input name="locale" defaultValue={profile.locale} required maxLength={35} />
            </Field>
            <Field label="Timezone" hint="Decides what “today” is.">
              <Input name="timezone" defaultValue={profile.timezone} required maxLength={64} />
            </Field>
            <Field label="Default CSV date format">
              <Select name="date_format" defaultValue={profile.date_format}>
                <option value="dd/MM/yyyy">dd/MM/yyyy</option>
                <option value="MM/dd/yyyy">MM/dd/yyyy</option>
                <option value="yyyy-MM-dd">yyyy-MM-dd</option>
              </Select>
            </Field>
            <Field label="Date of birth">
              <DatePicker
                name="date_of_birth"
                defaultValue={profile.date_of_birth ?? ""}
                max={prefs.today}
                startView="years"
                openTo={`${Number(prefs.today.slice(0, 4)) - 30}${prefs.today.slice(4)}`}
              />
            </Field>
            <Field label="Relationship">
              <Select name="relationship" defaultValue={profile.relationship ?? ""}>
                <option value="">—</option>
                {RELATIONSHIP.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Dependants">
              <Input name="dependants" type="number" min={0} max={20} defaultValue={profile.dependants ?? 0} />
            </Field>
            <Field label="Work">
              <Select name="employment" defaultValue={profile.employment ?? ""}>
                <option value="">—</option>
                {EMPLOYMENT.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Housing">
              <Select name="housing" defaultValue={profile.housing ?? ""}>
                <option value="">—</option>
                {HOUSING.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Income per year, before tax" hint="For HECS and tax estimates. Blank: we estimate it from your pays.">
              <Input
                name="annual_income_cents"
                inputMode="decimal"
                placeholder="Estimate from pays"
                defaultValue={profile.annual_income_cents ? centsToInput(Number(profile.annual_income_cents), profile.currency) : ""}
              />
            </Field>
            <Field label="Bill reminders" hint="Flag bills this many days before they're due.">
              <Select name="reminder_days" defaultValue={String(profile.reminder_days)}>
                {[0, 1, 2, 3, 5, 7, 14].map((d) => (
                  <option key={d} value={d}>
                    {d === 0 ? "On the day" : `${d} day${d === 1 ? "" : "s"} before`}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="self-end sm:col-span-2">
              <SubmitButton>Save</SubmitButton>
            </div>
          </ActionForm>
        </Card>

        <Appearance current={theme} />

        <SecurityPanel
          passkeys={passkeys.map(({ id, name, created_at, last_used_at, backed_up }) => ({
            id,
            name,
            created_at,
            last_used_at,
            backed_up,
          }))}
          codesLeft={codesLeft}
          locale={profile.locale}
        />

        <Card>
          <CardTitle>Recent security activity</CardTitle>
          <ul className="grid gap-2 text-sm">
            {log.length === 0 ? <li className="text-muted">Nothing yet.</li> : null}
            {log.map((e) => (
              <li key={e.id} className="flex justify-between gap-3">
                <span>
                  {EVENT_LABELS[e.event] ?? e.event}
                  <span className="text-muted block truncate text-xs" title={e.user_agent ?? ""}>
                    {e.ip ?? "unknown IP"}
                  </span>
                </span>
                <span className="text-muted shrink-0 text-xs">{timeFmt.format(new Date(e.created_at))}</span>
              </li>
            ))}
          </ul>
          <form action={signOutEverywhere} className="border-border mt-4 border-t pt-4">
            <button className={buttonVariants({ variant: "secondary", size: "sm" })}>Sign out on every device</button>
          </form>
        </Card>

        <Card>
          <CardTitle>Your data</CardTitle>
          <p className="text-muted mb-3 text-sm">Download everything as JSON, or transactions as CSV for a spreadsheet.</p>
          <div className="mb-6 flex flex-wrap gap-2">
            <a href="/api/export?format=json" className={buttonVariants({ variant: "secondary" })} download>
              <Download aria-hidden /> Export JSON
            </a>
            <a href="/api/export?format=csv" className={buttonVariants({ variant: "secondary" })} download>
              <Download aria-hidden /> Transactions CSV
            </a>
          </div>
          <div className="border-danger/40 rounded-xl border p-4">
            <h3 className="text-danger font-semibold">Delete all data</h3>
            <p className="text-muted mb-3 text-sm">Removes every account, transaction, bill, budget and goal. Export first. This can&apos;t be undone.</p>
            <ActionForm action={deleteAllData} confirm="Really delete everything?" className="flex gap-2">
              <Input name="confirm" placeholder="Type DELETE" autoComplete="off" aria-label="Type DELETE to confirm" required />
              <SubmitButton variant="danger">Delete</SubmitButton>
            </ActionForm>
          </div>
        </Card>
      </div>
    </>
  )
}
