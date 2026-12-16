import { NextResponse, type NextRequest } from "next/server"
import { ownerOrError, requestMeta } from "@/lib/auth"
import { centsToInput } from "@/lib/money"
import { TAX_TAG_LABEL, type TaxTag } from "@/lib/tax"

function csvCell(v: unknown) {
  let s = v == null ? "" : String(v)
  // Neutralise spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Tagged deductions for one financial year, as a CSV to hand to a tax agent. */
export async function GET(request: NextRequest) {
  const auth = await ownerOrError()
  if ("error" in auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const fy = request.nextUrl.searchParams.get("fy") ?? ""
  const m = /^(\d{4})-(\d{2})$/.exec(fy)
  if (!m || (Number(m[1]) + 1) % 100 !== Number(m[2])) return NextResponse.json({ error: "Bad financial year" }, { status: 400 })
  const start = `${m[1]}-07-01`
  const end = `${Number(m[1]) + 1}-06-30`

  const [{ data: profile }, { data: rows, error }] = await Promise.all([
    auth.supabase.from("profiles").select("currency").single(),
    auth.supabase
      .from("transactions")
      .select("occurred_on, amount_cents, payee, note, tax_tag")
      .not("tax_tag", "is", null)
      .lt("amount_cents", 0)
      .gte("occurred_on", start)
      .lte("occurred_on", end)
      .order("tax_tag")
      .order("occurred_on")
      .limit(5000),
  ])
  if (error) return NextResponse.json({ error: "Couldn't load deductions" }, { status: 500 })
  await auth.supabase.from("audit_log").insert({ event: "export", ...(await requestMeta()) })

  const currency = profile?.currency ?? "AUD"
  const lines = [["type", "date", "amount", "description", "note"].join(",")]
  for (const r of rows ?? [])
    lines.push([TAX_TAG_LABEL[r.tax_tag as TaxTag] ?? r.tax_tag, r.occurred_on, centsToInput(-Number(r.amount_cents), currency), r.payee, r.note].map(csvCell).join(","))
  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="deductions-${fy}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
