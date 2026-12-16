import { ActionForm, SubmitButton } from "@/components/action-form"
import { TAX_TAGS } from "@/lib/tax"
import { DatePicker } from "@/components/date-picker"
import { DimRowWhilePending } from "@/components/presence-list"
import { Field, Input, Select } from "@/components/ui"
import { saveTransaction } from "@/lib/actions/transactions"
import { centsToInput } from "@/lib/money"
import { accountLabels, type AccountBalance, type Category, type Transaction } from "@/lib/types"
import type { ActionResult } from "@/lib/validation"

export function CategoryOptions({ categories, kind }: { categories: Category[]; kind?: "expense" | "income" }) {
  const list = categories.filter((c) => !c.archived && (!kind || c.kind === kind))
  const groups = (["expense", "income"] as const).filter((k) => !kind || k === kind)
  return (
    <>
      <option value="">Uncategorised</option>
      {groups.map((k) => (
        <optgroup key={k} label={k === "expense" ? "Spending" : "Income"}>
          {list
            .filter((c) => c.kind === k)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </optgroup>
      ))}
    </>
  )
}

export function AccountOptions({ accounts, empty }: { accounts: AccountBalance[]; empty?: string }) {
  const labels = accountLabels(accounts)
  return (
    <>
      {empty !== undefined ? <option value="">{empty}</option> : null}
      {accounts.map((a) => (
        <option key={a.id} value={a.id}>
          {labels.get(a.id)}
        </option>
      ))}
    </>
  )
}

export function TransactionForm({
  accounts,
  categories,
  today,
  currency,
  tx,
}: {
  accounts: AccountBalance[]
  categories: Category[]
  today: string
  currency: string
  tx?: Transaction
}) {
  return (
    <ActionForm action={saveTransaction} resetOnSuccess={!tx} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {tx ? <input type="hidden" name="id" value={tx.id} /> : null}
      <Field label="Type">
        <Select name="direction" defaultValue={tx && tx.amount_cents > 0 ? "in" : "out"}>
          <option value="out">Money out</option>
          <option value="in">Money in</option>
        </Select>
      </Field>
      <Field label="Amount">
        <Input name="amount" inputMode="decimal" placeholder="0.00" required defaultValue={tx ? centsToInput(Math.abs(tx.amount_cents), currency) : undefined} />
      </Field>
      <Field label="Date">
        <DatePicker name="occurred_on" required defaultValue={tx?.occurred_on ?? today} />
      </Field>
      <Field label="Account">
        <Select name="account_id" required defaultValue={tx?.account_id}>
          <AccountOptions accounts={accounts} />
        </Select>
      </Field>
      <Field label="Payee / description" className="sm:col-span-2">
        <Input name="payee" maxLength={200} defaultValue={tx?.payee} placeholder="e.g. Woolworths" />
      </Field>
      <Field label="Category">
        <Select name="category_id" defaultValue={tx?.category_id ?? ""}>
          <CategoryOptions categories={categories} />
        </Select>
      </Field>
      <Field label="Note">
        <Input name="note" maxLength={1000} defaultValue={tx?.note} />
      </Field>
      <Field label="Tax deductible?" hint="Work expenses and donations, for tax time" className="sm:col-span-2">
        <Select name="tax_tag" defaultValue={tx?.tax_tag ?? ""}>
          <option value="">No</option>
          {TAX_TAGS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
      </Field>
      <div className="sm:col-span-2 lg:col-span-4">
        <SubmitButton>{tx ? "Save changes" : "Add transaction"}</SubmitButton>
      </div>
    </ActionForm>
  )
}

/** Small inline form that posts {id} to a delete-style action, with a confirm prompt. */
export function RowAction({
  action,
  id,
  label,
  confirm,
  variant = "ghost",
  children,
}: {
  action: (prev: ActionResult | null, form: FormData) => Promise<ActionResult>
  id: string
  label: string
  confirm?: string
  variant?: "ghost" | "secondary" | "danger" | "primary"
  children: React.ReactNode
}) {
  return (
    <ActionForm action={action} confirm={confirm} resetOnSuccess={false}>
      <input type="hidden" name="id" value={id} />
      {/^(delete|remove)\b/i.test(label) ? <DimRowWhilePending /> : null}
      <SubmitButton variant={variant} size="sm" className="px-2" aria-label={label}>
        {children}
      </SubmitButton>
    </ActionForm>
  )
}
