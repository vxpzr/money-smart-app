"use client"

import { ActionForm, SubmitButton } from "@/components/action-form"
import { Field, Input } from "@/components/ui"
import { createOwner } from "./actions"

export function SetupForm() {
  return (
    <ActionForm action={createOwner} resetOnSuccess={false} className="grid gap-4">
      <Field label="Setup token" hint="The SETUP_TOKEN value from your environment variables.">
        <Input name="token" type="password" autoComplete="off" required />
      </Field>
      <Field label="Email" hint="Must match OWNER_EMAIL.">
        <Input name="email" type="email" autoComplete="username" required />
      </Field>
      <Field label="Password" hint="12+ characters with upper case, lower case and numbers. A password manager is ideal.">
        <Input name="password" type="password" autoComplete="new-password" minLength={12} required />
      </Field>
      <Field label="Confirm password">
        <Input name="confirm" type="password" autoComplete="new-password" minLength={12} required />
      </Field>
      <SubmitButton>Create account</SubmitButton>
    </ActionForm>
  )
}
