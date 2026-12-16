import { payStats, type Pay } from "@/lib/pay"
import { grossFromNet } from "@/lib/tax"

/**
 * Yearly income before tax (dollars): what you entered in Settings, else worked back from the
 * take-home pays you've logged. Null if there's nothing to go on.
 */
export function incomeEstimate(opts: { annualIncomeCents: number | null; pays: Pay[]; hasHecs: boolean; minor?: number }) {
  const minor = opts.minor ?? 100
  if (opts.annualIncomeCents) return { gross: opts.annualIncomeCents / minor, source: "settings" as const, net: null }
  const stats = payStats(opts.pays)
  if (!stats.typicalMonthly) return null
  const net = (stats.typicalMonthly * 12) / minor
  return { gross: grossFromNet(net, opts.hasHecs), source: "pays" as const, net }
}
