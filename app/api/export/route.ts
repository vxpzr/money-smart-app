import { NextResponse, type NextRequest } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { ownerOrError, requestMeta } from "@/lib/auth"
import { centsToInput } from "@/lib/money"

const TABLES = ["profiles", "accounts", "categories", "transactions", "recurring_items", "budgets", "savings_goals", "goal_contributions", "csv_import_profiles", "trips", "trip_costs", "trip_spends", "net_worth_snapshots"] as const

function csvCell(v: unknown) {
  let s = v == null ? "" : String(v)
  // Neutralise spreadsheet formula injection (=, +, -, @ at the start of a cell).
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

async function fetchAll(client: SupabaseClient, table: string) {
  const out: Record<string, unknown>[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client.from(table).select("*").range(from, from + 999)
    if (error) throw new Error(error.message)
    out.push(...(data ?? []))
    if (!data || data.length < 1000) return out
  }
}

export async function GET(request: NextRequest) {
  const auth = await ownerOrError()
  if ("error" in auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const format = request.nextUrl.searchParams.get("format") === "csv" ? "csv" : "json"
  const date = new Date().toISOString().slice(0, 10)

  try {
    await auth.supabase.from("audit_log").insert({ event: "export", ...(await requestMeta()) })
    const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }

    if (format === "csv") {
      const [txs, accounts, categories, profiles] = await Promise.all([
        fetchAll(auth.supabase, "transactions"),
        fetchAll(auth.supabase, "accounts"),
        fetchAll(auth.supabase, "categories"),
        fetchAll(auth.supabase, "profiles"),
      ])
      const currency = String(profiles[0]?.currency ?? "AUD")
      const acc = new Map(accounts.map((a) => [a.id, a.name]))
      const cat = new Map(categories.map((c) => [c.id, c.name]))
      const lines = [["date", "amount", "payee", "category", "account", "note", "transfer"].join(",")]
      txs.sort((a, b) => String(b.occurred_on).localeCompare(String(a.occurred_on)))
      for (const t of txs) {
        lines.push(
          [t.occurred_on, centsToInput(Number(t.amount_cents), currency), t.payee, cat.get(t.category_id) ?? "", acc.get(t.account_id) ?? "", t.note, t.transfer_id ? "yes" : ""]
            .map(csvCell)
            .join(",")
        )
      }
      return new NextResponse(lines.join("\n"), {
        headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="money-smart-transactions-${date}.csv"` },
      })
    }

    const entries = await Promise.all(TABLES.map(async (t) => [t, await fetchAll(auth.supabase, t)] as const))
    const body = JSON.stringify({ exported_at: new Date().toISOString(), version: 1, ...Object.fromEntries(entries) }, null, 2)
    return new NextResponse(body, {
      headers: { ...headers, "Content-Type": "application/json", "Content-Disposition": `attachment; filename="money-smart-${date}.json"` },
    })
  } catch (e) {
    console.error("[export]", e)
    return NextResponse.json({ error: "Export failed" }, { status: 500 })
  }
}
