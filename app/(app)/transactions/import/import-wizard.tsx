"use client"

import { Collapsible } from "@/components/collapsible"
import Papa from "papaparse"
import { useRouter } from "next/navigation"
import { useMemo, useState, useTransition } from "react"
import { toast } from "sonner"
import { Button, Card, CardTitle, Field, Input, Select } from "@/components/ui"
import { importTransactions } from "@/lib/actions/transactions"
import { DATE_FORMATS, guessMapping, mapRows, type CsvMapping } from "@/lib/csv"
import { formatDate } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { accountLabels, type AccountBalance, type Category } from "@/lib/types"
import { cn } from "@/lib/utils"

const MAX_BYTES = 5 * 1024 * 1024

type Props = {
  accounts: AccountBalance[]
  categories: Category[]
  profiles: { name: string; mapping: CsvMapping }[]
  payeeCategory: Record<string, string>
  prefs: {
    currency: string
    locale: string
    dateFormat: CsvMapping["dateFormat"]
  }
}

export function ImportWizard({ accounts, categories, profiles, payeeCategory, prefs }: Props) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [fileName, setFileName] = useState("")
  const [rows, setRows] = useState<string[][]>([])
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "")
  const [mapping, setMapping] = useState<CsvMapping>({
    date: 0,
    description: 1,
    amount: 2,
    dateFormat: prefs.dateFormat,
    invertAmounts: false,
    hasHeader: true,
  })
  const [profileName, setProfileName] = useState("")
  const [categoryOverrides, setCategoryOverrides] = useState<Record<number, string>>({})

  const columns = rows[0]?.length ?? 0
  const header = mapping.hasHeader ? (rows[0] ?? []) : []
  const colLabel = (i: number) => (header[i]?.trim() ? `${header[i]} (col ${i + 1})` : `Column ${i + 1}`)

  const { parsed, errors } = useMemo(() => (rows.length ? mapRows(rows, mapping, prefs.currency) : { parsed: [], errors: [] }), [rows, mapping, prefs.currency])
  const withCategories = useMemo(
    () =>
      parsed.map((r, i) => ({
        ...r,
        category_id: categoryOverrides[i] ?? payeeCategory[r.payee.toLowerCase()] ?? "",
      })),
    [parsed, categoryOverrides, payeeCategory],
  )

  function onFile(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_BYTES) return toast.error("That file is over 5 MB. Export a shorter date range.")
    setFileName(file.name)
    Papa.parse<string[]>(file, {
      skipEmptyLines: true,
      complete: (res) => {
        const data = res.data.filter((r) => Array.isArray(r)).map((r) => r.map((c) => String(c ?? "")))
        if (data.length === 0) return toast.error("That file has no rows.")
        setRows(data)
        setCategoryOverrides({})
        const looksLikeHeader = data[0]!.some((c) => /date|amount|desc|debit|credit/i.test(c))
        const guess = looksLikeHeader ? guessMapping(data[0]!) : {}
        setMapping((m) => ({
          ...m,
          hasHeader: looksLikeHeader,
          ...guess,
          date: guess.date ?? 0,
          description: guess.description ?? 1,
        }))
      },
      error: () => toast.error("Couldn't read that file. Is it a CSV?"),
    })
  }

  function applyProfile(name: string) {
    const p = profiles.find((x) => x.name === name)
    if (p) {
      setMapping({ ...p.mapping })
      setProfileName(p.name)
    }
  }

  function submit() {
    if (!withCategories.length) return toast.error("Nothing to import.")
    start(async () => {
      const res = await importTransactions({
        account_id: accountId,
        rows: withCategories.map((r) => ({
          occurred_on: r.occurred_on,
          amount_cents: r.amount_cents,
          payee: r.payee,
          category_id: r.category_id || null,
        })),
        profile: profileName.trim() ? { name: profileName.trim(), mapping } : null,
      })
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      toast.success(res.message)
      router.push("/transactions")
    })
  }

  const labels = Array.from({ length: columns }, (_, i) => colLabel(i))
  const split = mapping.amount == null

  return (
    <div className="grid gap-6">
      <Card>
        <CardTitle>1 · Choose file</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="CSV file" hint={fileName || "Max 5 MB"}>
            <Input type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} className="py-1.5" />
          </Field>
          <Field label="Import into account">
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {accountLabels(accounts).get(a.id)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>

      {rows.length > 0 ? (
        <Card>
          <CardTitle>2 · Map columns</CardTitle>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {profiles.length ? (
              <Field label="Saved bank format">
                <Select defaultValue="" onChange={(e) => applyProfile(e.target.value)}>
                  <option value="">—</option>
                  {profiles.map((p) => (
                    <option key={p.name}>{p.name}</option>
                  ))}
                </Select>
              </Field>
            ) : null}
            <Field label="Date column">
              <ColumnSelect labels={labels} value={mapping.date} onChange={(v) => setMapping({ ...mapping, date: v ?? 0 })} />
            </Field>
            <Field label="Date format">
              <Select
                value={mapping.dateFormat}
                onChange={(e) =>
                  setMapping({
                    ...mapping,
                    dateFormat: e.target.value as CsvMapping["dateFormat"],
                  })
                }
              >
                {DATE_FORMATS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </Select>
            </Field>
            <Field label="Description column">
              <ColumnSelect labels={labels} value={mapping.description} onChange={(v) => setMapping({ ...mapping, description: v ?? 0 })} />
            </Field>
            <Field label="Amount layout">
              <Select
                value={split ? "split" : "single"}
                onChange={(e) =>
                  setMapping(
                    e.target.value === "split"
                      ? {
                          ...mapping,
                          amount: null,
                          debit: mapping.debit ?? 2,
                          credit: mapping.credit ?? 3,
                        }
                      : { ...mapping, amount: mapping.amount ?? 2 },
                  )
                }
              >
                <option value="single">One amount column (+/−)</option>
                <option value="split">Separate debit & credit</option>
              </Select>
            </Field>
            {split ? (
              <>
                <Field label="Debit (money out)">
                  <ColumnSelect labels={labels} value={mapping.debit} optional onChange={(v) => setMapping({ ...mapping, debit: v })} />
                </Field>
                <Field label="Credit (money in)">
                  <ColumnSelect labels={labels} value={mapping.credit} optional onChange={(v) => setMapping({ ...mapping, credit: v })} />
                </Field>
              </>
            ) : (
              <Field label="Amount column">
                <ColumnSelect labels={labels} value={mapping.amount} onChange={(v) => setMapping({ ...mapping, amount: v })} />
              </Field>
            )}
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={mapping.hasHeader} onChange={(e) => setMapping({ ...mapping, hasHeader: e.target.checked })} />
              First row is a header
            </label>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={mapping.invertAmounts} onChange={(e) => setMapping({ ...mapping, invertAmounts: e.target.checked })} />
              Spending shows as positive
            </label>
          </div>
        </Card>
      ) : null}

      {rows.length > 0 ? (
        <Card className="p-0">
          <div className="p-5 pb-0">
            <CardTitle>
              3 · Check & import — {parsed.length} row
              {parsed.length === 1 ? "" : "s"}
              {errors.length ? `, ${errors.length} skipped` : ""}
            </CardTitle>
          </div>
          {errors.length ? (
            <Collapsible className="text-warn mx-5 mb-4 text-sm" triggerClassName="w-auto" trigger={`${errors.length} rows couldn't be read`}>
              <ul className="text-muted mt-2 list-disc pl-5">
                {errors.slice(0, 20).map((e) => (
                  <li key={e.line}>
                    Line {e.line}: {e.reason}
                  </li>
                ))}
              </ul>
            </Collapsible>
          ) : null}
          <div className="max-h-[28rem] overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface text-muted sticky top-0 text-left text-xs uppercase">
                <tr className="border-border border-b">
                  <th className="px-4 py-2 font-medium">Date</th>
                  <th className="px-4 py-2 font-medium">Description</th>
                  <th className="px-4 py-2 font-medium">Category</th>
                  <th className="px-4 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {withCategories.slice(0, 300).map((r, i) => (
                  <tr key={i} className="border-border border-b last:border-0">
                    <td className="tabular px-4 py-1.5 whitespace-nowrap">{formatDate(r.occurred_on, prefs.locale)}</td>
                    <td className="max-w-72 truncate px-4 py-1.5">{r.payee}</td>
                    <td className="px-4 py-1.5">
                      <Select
                        className="h-8 text-xs"
                        value={r.category_id}
                        onChange={(e) =>
                          setCategoryOverrides({
                            ...categoryOverrides,
                            [i]: e.target.value,
                          })
                        }
                        aria-label="Category"
                      >
                        <option value="">Uncategorised</option>
                        {categories
                          .filter((c) => c.kind === (r.amount_cents < 0 ? "expense" : "income"))
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </Select>
                    </td>
                    <td className={cn("tabular px-4 py-1.5 text-right whitespace-nowrap", r.amount_cents > 0 && "text-ok")}>
                      {formatMoney(r.amount_cents, prefs, { signed: true })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {withCategories.length > 300 ? <p className="text-muted p-4 text-center text-xs">Showing the first 300. All {withCategories.length} will be imported.</p> : null}
          </div>
          <div className="border-border flex flex-wrap items-end gap-4 border-t p-5">
            <Field label="Save this format as (optional)" className="w-64">
              <Input value={profileName} onChange={(e) => setProfileName(e.target.value)} placeholder="e.g. CommBank" maxLength={60} />
            </Field>
            <Button onClick={submit} disabled={pending || !parsed.length}>
              {pending ? "Importing…" : `Import ${parsed.length} transactions`}
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  )
}

function ColumnSelect({ labels, value, onChange, optional }: { labels: string[]; value: number | null | undefined; onChange: (v: number | null) => void; optional?: boolean }) {
  return (
    <Select value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}>
      {optional ? <option value="">—</option> : null}
      {labels.map((label, i) => (
        <option key={i} value={i}>
          {label}
        </option>
      ))}
    </Select>
  )
}
