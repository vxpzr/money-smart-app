import { ActionForm, SubmitButton } from "@/components/action-form"
import { DatePicker } from "@/components/date-picker"
import { AccountOptions, CategoryOptions } from "@/components/forms"
import { Field, Input, Select } from "@/components/ui"
import { saveRecurring } from "@/lib/actions/recurring"
import { centsToInput } from "@/lib/money"
import { FREQUENCIES, FREQUENCY_LABELS } from "@/lib/recurrence"
import type { AccountBalance, Category, RecurringItem } from "@/lib/types"

export function RecurringForm({
  accounts,
  categories,
  today,
  currency,
  item,
}: {
  accounts: AccountBalance[]
  categories: Category[]
  today: string
  currency: string
  item?: RecurringItem
}) {
  return (
    <ActionForm action={saveRecurring} resetOnSuccess={!item} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <Field label="Name">
        <Input name="name" required maxLength={80} defaultValue={item?.name} placeholder="e.g. Netflix, Car rego" />
      </Field>
      <Field label="Type">
        <Select name="kind" defaultValue={item?.kind ?? "subscription"}>
          <option value="subscription">Subscription</option>
          <option value="bill">Bill</option>
          <option value="income">Regular income</option>
        </Select>
      </Field>
      <Field label="Amount">
        <Input name="amount" inputMode="decimal" required placeholder="0.00" defaultValue={item ? centsToInput(item.amount_cents, currency) : undefined} />
      </Field>
      <Field label="Usually (income only)" hint="Optional: typical pay with extra hours">
        <Input name="typical" inputMode="decimal" placeholder="Same as amount" defaultValue={item?.typical_cents ? centsToInput(item.typical_cents, currency) : undefined} />
      </Field>
      <Field label="Next due">
        <DatePicker name="next_due" required defaultValue={item?.next_due ?? today} />
      </Field>
      <Field label="Repeats">
        <Select name="frequency" defaultValue={item?.frequency ?? "monthly"}>
          {FREQUENCIES.map((f) => (
            <option key={f} value={f}>
              {FREQUENCY_LABELS[f]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="N months (custom only)">
        <Input name="interval_months" type="number" min={1} max={120} defaultValue={item?.interval_months ?? 1} />
      </Field>
      <Field label="Category">
        <Select name="category_id" defaultValue={item?.category_id ?? ""}>
          <CategoryOptions categories={categories} />
        </Select>
      </Field>
      <Field label="Paid from / into">
        <Select name="account_id" defaultValue={item?.account_id ?? ""}>
          <AccountOptions accounts={accounts} empty="—" />
        </Select>
      </Field>
      <Field label="Link (manage/cancel page)" className="sm:col-span-2">
        <Input name="url" type="url" maxLength={300} placeholder="https://" defaultValue={item?.url ?? ""} />
      </Field>
      <Field label="Notes" className="sm:col-span-2">
        <Input name="notes" maxLength={1000} defaultValue={item?.notes ?? ""} />
      </Field>
      <label className="flex items-start gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="auto_pay" defaultChecked={item?.auto_pay} className="mt-0.5" />
        <span>
          Auto-pay: record it automatically on the due date
          <span className="text-muted block text-xs">For direct debits and subscriptions that charge the same each time.</span>
        </span>
      </label>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="sinking_fund" defaultChecked={item?.sinking_fund} />
        Save towards this monthly (sinking fund) — good for big yearly bills
      </label>
      {item ? (
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="hidden" name="active" value="false" />
          <input type="checkbox" name="active" defaultChecked={item.active} />
          Active (untick if cancelled)
        </label>
      ) : null}
      <div className="sm:col-span-2 lg:col-span-4">
        <SubmitButton>{item ? "Save changes" : "Add"}</SubmitButton>
      </div>
    </ActionForm>
  )
}
