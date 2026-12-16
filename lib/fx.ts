import "server-only"

// Live exchange rates from Frankfurter (European Central Bank reference rates, free, no key).
// Only currency codes are sent. Cached for 6 hours. Returns null for currencies the ECB doesn't
// publish (e.g. VND, FJD); the trip then asks for a rate.

export type Rate = { rate: number; date: string }

export async function liveRate(from: string, to: string): Promise<Rate | null> {
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) return null
  if (from === to) return { rate: 1, date: "" }
  try {
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=${to}`, {
      next: { revalidate: 6 * 60 * 60 },
      signal: AbortSignal.timeout(4000),
    })
    if (!res.ok) return null
    const body = (await res.json()) as { date?: string; rates?: Record<string, number> }
    const rate = body.rates?.[to]
    return typeof rate === "number" && rate > 0 ? { rate, date: body.date ?? "" } : null
  } catch {
    return null
  }
}
