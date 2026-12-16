import { z } from "zod"
import { isISODate } from "@/lib/dates"
import { parseMoney } from "@/lib/money"
import { FREQUENCIES } from "@/lib/recurrence"

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string }

export const ok = (message?: string): ActionResult => ({ ok: true, message })
export const fail = (error: string): ActionResult => ({ ok: false, error })

/** Turns a zod error into the first readable message. */
export function firstIssue(error: z.ZodError) {
  const issue = error.issues[0]
  return issue ? (issue.path.length ? `${issue.path.join(".")}: ${issue.message}` : issue.message) : "Invalid input"
}

export const uuid = z.uuid()
export const optionalUuid = z.preprocess((v) => (v === "" || v == null ? null : v), z.uuid().nullable())
export const isoDate = z.string().refine(isISODate, "Enter a valid date")
export const optionalIsoDate = z.preprocess((v) => (v === "" || v == null ? null : v), isoDate.nullable())
export const text = (max: number) => z.string().trim().max(max)
export const name = (max = 80) => z.string().trim().min(1, "Required").max(max)
export const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour")
export const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean())

/** Money field parsed in the owner's currency. `sign` restricts the result. */
export function money(currency: string, sign: "positive" | "nonzero" | "any" = "positive") {
  return z.string().transform((v, ctx) => {
    const cents = parseMoney(v, currency)
    if (cents === null) {
      ctx.addIssue({ code: "custom", message: "Enter a valid amount" })
      return z.NEVER
    }
    if (sign === "positive" && cents <= 0) {
      ctx.addIssue({ code: "custom", message: "Amount must be more than zero" })
      return z.NEVER
    }
    if (sign === "nonzero" && cents === 0) {
      ctx.addIssue({ code: "custom", message: "Amount can't be zero" })
      return z.NEVER
    }
    if (Math.abs(cents) > 1e13) {
      ctx.addIssue({ code: "custom", message: "That amount is too large" })
      return z.NEVER
    }
    return cents
  })
}

export const frequency = z.enum(FREQUENCIES)
export const accountType = z.enum(["everyday", "savings", "credit", "cash", "investment", "loan", "super", "bnpl", "hecs"])

export function formObject(form: FormData) {
  const out: Record<string, string> = {}
  for (const [k, v] of form.entries()) if (typeof v === "string") out[k] = v
  return out
}
