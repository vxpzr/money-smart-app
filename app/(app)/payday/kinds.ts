import { CalendarClock, GraduationCap, LifeBuoy, PiggyBank, Plane, Receipt, Wallet } from "lucide-react"
import type { PayPlanLine } from "@/lib/payday"

/** Colours and icons for each part of a pay day plan. */
export const KIND_STYLE: Record<PayPlanLine["kind"] | "free", { label: string; color: string; icon: typeof Wallet }> = {
  bill: { label: "Bills due", color: "oklch(0.68 0.16 25)", icon: Receipt },
  sinking: { label: "Big bills fund", color: "oklch(0.75 0.14 70)", icon: CalendarClock },
  trip: { label: "Trips", color: "oklch(0.7 0.13 235)", icon: Plane },
  goal: { label: "Goals", color: "oklch(0.68 0.15 295)", icon: PiggyBank },
  debt: { label: "Debt", color: "oklch(0.65 0.05 260)", icon: GraduationCap },
  emergency: { label: "Emergency fund", color: "oklch(0.78 0.15 85)", icon: LifeBuoy },
  free: { label: "Yours to spend", color: "var(--accent)", icon: Wallet },
}
