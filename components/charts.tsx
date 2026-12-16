"use client"

import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { formatMoney, type MoneyPrefs } from "@/lib/money"

export function CashflowChart({ data, prefs }: { data: { label: string; income: number; spend: number }[]; prefs: MoneyPrefs }) {
  return (
    <div className="h-64" role="img" aria-label="Income and spending for the last six months">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barGap={4} margin={{ left: 0, right: 0, top: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} stroke="var(--muted)" />
          <YAxis tickLine={false} axisLine={false} fontSize={12} stroke="var(--muted)" width={56} tickFormatter={(v: number) => formatMoney(v, prefs, { compact: true })} />
          <Tooltip
            cursor={{ fill: "var(--surface-2)" }}
            contentStyle={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: 12,
              fontSize: 12,
            }}
            formatter={(v, name) => [formatMoney(Number(v), prefs), name === "income" ? "Income" : "Spending"]}
          />
          <Bar dataKey="income" fill="var(--ok)" radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar dataKey="spend" fill="var(--danger)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function CategoryDonut({ data, prefs }: { data: { name: string; value: number; color: string }[]; prefs: MoneyPrefs }) {
  return (
    <div className="h-48" role="img" aria-label="Spending by category this month">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="60%" outerRadius="95%" paddingAngle={1} stroke="none">
            {data.map((d) => (
              <Cell key={d.name} fill={d.color} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: 12,
              fontSize: 12,
            }}
            formatter={(v, name) => [formatMoney(Number(v), prefs), name]}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}
