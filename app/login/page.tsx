import type { Metadata } from "next"
import { AuthShell } from "@/components/auth-shell"
import { LoginForm } from "./login-form"

export const metadata: Metadata = { title: "Sign in" }

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, next } = await searchParams
  return (
    <AuthShell title="Sign in" description="Password first, then your passkey.">
      {error === "denied" ? (
        <p role="alert" className="border-danger/40 bg-danger/10 mb-4 rounded-lg border p-3 text-sm">
          That account isn&apos;t allowed to use this Money Smart.
        </p>
      ) : null}
      <LoginForm next={typeof next === "string" ? next : "/dashboard"} />
    </AuthShell>
  )
}
