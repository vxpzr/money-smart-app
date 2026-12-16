import type { Metadata } from "next"
import Link from "next/link"
import { Empty, PageHeader } from "@/components/ui"
import { getAccounts, getCategories, getPrefs, getSession } from "@/lib/data"
import type { CsvMapping } from "@/lib/csv"
import { ImportWizard } from "./import-wizard"

export const metadata: Metadata = { title: "Import CSV" }

export default async function ImportPage() {
  const [{ supabase }, prefs, accounts, categories] = await Promise.all([getSession(), getPrefs(), getAccounts(), getCategories()])
  const [{ data: profiles }, { data: recent }] = await Promise.all([
    supabase.from("csv_import_profiles").select("name, mapping").order("name"),
    supabase.from("transactions").select("payee, category_id").not("category_id", "is", null).order("occurred_on", { ascending: false }).limit(2000),
  ])

  // Remember how each payee was categorised last time so imports arrive pre-sorted.
  const payeeCategory: Record<string, string> = {}
  for (const r of recent ?? []) {
    const key = r.payee.trim().toLowerCase()
    if (key && !(key in payeeCategory)) payeeCategory[key] = r.category_id as string
  }

  return (
    <>
      <PageHeader
        title="Import from your bank"
        description="Download a CSV from your bank's website, then map its columns once. Re-importing the same file never creates duplicates."
      />
      {accounts.length === 0 ? (
        <Empty>
          Add an account first on the{" "}
          <Link href="/accounts" className="underline">
            Accounts
          </Link>{" "}
          page.
        </Empty>
      ) : (
        <ImportWizard
          accounts={accounts}
          categories={categories.filter((c) => !c.archived)}
          profiles={(profiles ?? []) as { name: string; mapping: CsvMapping }[]}
          payeeCategory={payeeCategory}
          prefs={{
            currency: prefs.currency,
            locale: prefs.locale,
            dateFormat: prefs.dateFormat,
          }}
        />
      )}
    </>
  )
}
