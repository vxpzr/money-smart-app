import { PresenceItem, PresenceList } from "@/components/presence-list"
import { TAX_TAG_LABEL, type TaxTag } from "@/lib/tax"
import { Pencil, Trash2, Upload } from "lucide-react"
import { DatePicker } from "@/components/date-picker"
import type { Metadata } from "next"
import { NotPaidButton } from "@/components/not-paid"
import Link from "next/link"
import { ActionForm, SubmitButton } from "@/components/action-form"
import { AccountOptions, CategoryOptions, RowAction, TransactionForm } from "@/components/forms"
import { Badge, Button, buttonVariants, Card, Disclosure, Empty, Field, Input, PageHeader, Select } from "@/components/ui"
import { createTransfer, deleteTransaction } from "@/lib/actions/transactions"
import { getAccounts, getCategories, getPrefs, getSession } from "@/lib/data"
import { formatDate, isISODate } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { accountLabels, type Transaction } from "@/lib/types"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Transactions" }

const PAGE_SIZE = 50
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function str(v: string | string[] | undefined) {
  return typeof v === "string" ? v : ""
}

export default async function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  const sp = await searchParams
  const q = str(sp.q).slice(0, 100)
  const account = UUID_RE.test(str(sp.account)) ? str(sp.account) : ""
  const category = str(sp.category) === "none" || UUID_RE.test(str(sp.category)) ? str(sp.category) : ""
  const from = isISODate(str(sp.from)) ? str(sp.from) : ""
  const to = isISODate(str(sp.to)) ? str(sp.to) : ""
  const page = Math.max(1, Math.min(10_000, Number.parseInt(str(sp.page)) || 1))
  const editId = UUID_RE.test(str(sp.edit)) ? str(sp.edit) : ""

  const [{ supabase }, prefs, accounts, categories] = await Promise.all([getSession(), getPrefs(), getAccounts(true), getCategories()])
  const activeAccounts = accounts.filter((a) => !a.archived)

  let query = supabase
    .from("transactions")
    .select("id, account_id, category_id, amount_cents, occurred_on, payee, note, transfer_id, recurring_item_id, auto_recorded, tax_tag", { count: "exact" })
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
  if (q) query = query.ilike("payee", `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`)
  if (account) query = query.eq("account_id", account)
  if (category === "none") query = query.is("category_id", null).is("transfer_id", null)
  else if (category) query = query.eq("category_id", category)
  if (from) query = query.gte("occurred_on", from)
  if (to) query = query.lte("occurred_on", to)
  const { data, count, error } = await query
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as Transaction[]

  const editing = editId ? ((await supabase.from("transactions").select("*").eq("id", editId).maybeSingle()).data as Transaction | null) : null

  const accountName = accountLabels(accounts)
  const categoryById = new Map(categories.map((c) => [c.id, c]))
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE))
  const params = new URLSearchParams(Object.entries({ q, account, category, from, to }).filter(([, v]) => v))
  const pageHref = (p: number) => `/transactions?${new URLSearchParams([...params, ["page", String(p)]])}`

  return (
    <>
      <PageHeader
        title="Transactions"
        description={`${count ?? 0} transaction${count === 1 ? "" : "s"}`}
        action={
          <Link href="/transactions/import" className={buttonVariants({ variant: "secondary" })}>
            <Upload aria-hidden /> Import CSV
          </Link>
        }
      />

      {activeAccounts.length === 0 ? (
        <Empty>
          Add an account first on the{" "}
          <Link href="/accounts" className="underline">
            Accounts
          </Link>{" "}
          page.
        </Empty>
      ) : editing ? (
        <Card className="mb-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Edit transaction</h2>
            <Link href={`/transactions?${params}`} className="text-muted text-sm hover:underline">
              Cancel
            </Link>
          </div>
          {editing.transfer_id ? (
            <p className="text-muted text-sm">Transfers can&apos;t be edited. Delete it and record it again.</p>
          ) : (
            <TransactionForm accounts={activeAccounts} categories={categories} today={prefs.today} currency={prefs.currency} tx={editing} />
          )}
        </Card>
      ) : (
        <div className="mb-6 grid gap-3">
          <Disclosure summary="Add transaction">
            <TransactionForm accounts={activeAccounts} categories={categories} today={prefs.today} currency={prefs.currency} />
          </Disclosure>
          {activeAccounts.length > 1 ? (
            <Disclosure summary="Transfer between accounts">
              <ActionForm action={createTransfer} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <Field label="From">
                  <Select name="from_account" required>
                    <AccountOptions accounts={activeAccounts} />
                  </Select>
                </Field>
                <Field label="To">
                  <Select name="to_account" required defaultValue={activeAccounts[1]?.id}>
                    <AccountOptions accounts={activeAccounts} />
                  </Select>
                </Field>
                <Field label="Amount">
                  <Input name="amount" inputMode="decimal" placeholder="0.00" required />
                </Field>
                <Field label="Date">
                  <DatePicker name="occurred_on" defaultValue={prefs.today} required />
                </Field>
                <Field label="Note">
                  <Input name="note" maxLength={1000} />
                </Field>
                <div className="sm:col-span-2 lg:col-span-5">
                  <SubmitButton>Record transfer</SubmitButton>
                </div>
              </ActionForm>
            </Disclosure>
          ) : null}
        </div>
      )}

      <form className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6" role="search">
        <Input name="q" placeholder="Search payee…" defaultValue={q} className="lg:col-span-2" aria-label="Search payee" />
        <Select name="account" defaultValue={account} aria-label="Account">
          <AccountOptions accounts={accounts} empty="All accounts" />
        </Select>
        <Select name="category" defaultValue={category} aria-label="Category">
          <option value="">All categories</option>
          <option value="none">Uncategorised only</option>
          <CategoryOptions categories={categories} />
        </Select>
        <DatePicker name="from" defaultValue={from} aria-label="From date" />
        <div className="flex gap-2">
          <DatePicker name="to" defaultValue={to} aria-label="To date" />
          <Button type="submit" variant="secondary">
            Filter
          </Button>
        </div>
      </form>

      {rows.length === 0 ? (
        <Empty>No transactions{params.size ? " match those filters" : " yet"}.</Empty>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="text-muted text-left text-xs uppercase">
              <tr className="border-border border-b">
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Payee</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">Category</th>
                <th className="hidden px-4 py-3 font-medium md:table-cell">Account</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
                <th className="w-20 px-2 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <PresenceList as="tbody" className="stagger-rows">
              {rows.map((t) => {
                const cat = t.category_id ? categoryById.get(t.category_id) : null
                return (
                  <PresenceItem as="tr" key={t.id} className="border-border hover:bg-surface-2/50 border-b last:border-0">
                    <td className="text-muted tabular px-4 py-2.5 whitespace-nowrap">{formatDate(t.occurred_on, prefs.locale)}</td>
                    <td className="max-w-64 px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{t.payee || "—"}</span>
                        {t.auto_recorded ? <Badge className="text-accent shrink-0">Auto</Badge> : null}
                        {t.tax_tag ? (
                          <Badge className="text-warn shrink-0" title={TAX_TAG_LABEL[t.tax_tag as TaxTag]}>
                            Tax
                          </Badge>
                        ) : null}
                      </div>
                      {t.note ? <div className="text-muted truncate text-xs">{t.note}</div> : null}
                    </td>
                    <td className="hidden px-4 py-2.5 sm:table-cell">
                      {t.transfer_id ? (
                        <Badge>Transfer</Badge>
                      ) : cat ? (
                        <Badge>
                          <span className="mr-1.5 size-2 rounded-full" style={{ background: cat.color }} aria-hidden />
                          {cat.name}
                        </Badge>
                      ) : (
                        <span className="text-muted text-xs">Uncategorised</span>
                      )}
                    </td>
                    <td className="text-muted hidden px-4 py-2.5 md:table-cell">{accountName.get(t.account_id)}</td>
                    <td className={cn("tabular px-4 py-2.5 text-right font-medium whitespace-nowrap", t.amount_cents > 0 && "text-ok")}>
                      {formatMoney(t.amount_cents, prefs, { signed: true })}
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="flex justify-end gap-1">
                        {t.auto_recorded ? <NotPaidButton compact txId={t.id} name={t.payee} amount={formatMoney(Math.abs(t.amount_cents), prefs)} /> : null}
                        {!t.transfer_id ? (
                          <Link
                            href={`/transactions?${new URLSearchParams([...params, ["edit", t.id]])}`}
                            className={buttonVariants({
                              variant: "ghost",
                              size: "icon",
                            })}
                            aria-label="Edit"
                          >
                            <Pencil aria-hidden />
                          </Link>
                        ) : null}
                        <RowAction action={deleteTransaction} id={t.id} label="Delete" confirm={t.transfer_id ? "Delete both sides of this transfer?" : "Delete this transaction?"}>
                          <Trash2 aria-hidden />
                        </RowAction>
                      </div>
                    </td>
                  </PresenceItem>
                )
              })}
            </PresenceList>
          </table>
        </Card>
      )}

      {pages > 1 ? (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={pageHref(page + 1)} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </>
  )
}
