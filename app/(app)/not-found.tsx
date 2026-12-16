import type { Metadata } from "next"
import { ErrorScreen } from "@/components/error-screen"

export const metadata: Metadata = { title: "Not found" }

export default function NotFound() {
  return <ErrorScreen kind="not-found" />
}
