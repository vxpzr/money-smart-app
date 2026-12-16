"use client"

import { ErrorScreen } from "@/components/error-screen"

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined
  return <ErrorScreen kind="error" digest={digest} retry={retry} />
}
