import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { authCookieOptions, SECURE_COOKIES } from "@/lib/supabase/cookie-options"

// Runs before every page. It:
//   1. sets a per-request nonce Content-Security-Policy (no inline or third-party scripts),
//   2. refreshes the Supabase session,
//   3. gates the app: signed out -> /login, not the owner -> signed out, no second factor yet ->
//      /login/verify (or /enroll on first run). Pages and the database check all of this again.

const PUBLIC = new Set(["/login", "/setup"])
const NEEDS_SESSION_ONLY = new Set(["/login/verify", "/enroll"])
const AUTO_PAY_COOKIE = "ms_autopay"

function csp(nonce: string, supabaseUrl: string, https: boolean) {
  const dev = process.env.NODE_ENV !== "production"
  const supabase = new URL(supabaseUrl).origin
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // Charts and Next set inline style attributes; styles cannot run code.
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:`,
    `font-src 'self'`,
    `connect-src 'self' ${supabase} ${supabase.replace("https://", "wss://")}${dev ? " ws:" : ""}`,
    `frame-ancestors 'none'`,
    `form-action 'self'`,
    `base-uri 'none'`,
    `object-src 'none'`,
    `manifest-src 'self'`,
    `worker-src 'self' blob:`,
    // Only when served over https: running it yourself on http://localhost must keep working.
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ")
}

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase()
  if (!url || !key || !owner) {
    return new NextResponse("Money Smart is not configured. Set the variables in .env.example.", { status: 503 })
  }

  const nonce = btoa(crypto.randomUUID())
  const policy = csp(nonce, url, request.nextUrl.protocol === "https:")
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("x-nonce", nonce)
  requestHeaders.set("content-security-policy", policy)

  const next = () => {
    requestHeaders.set("cookie", request.cookies.toString())
    return NextResponse.next({ request: { headers: requestHeaders } })
  }
  let response = next()

  const supabase = createServerClient(url, key, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = next()
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })

  const finish = (res: NextResponse) => {
    res.headers.set("content-security-policy", policy)
    // Carry refreshed session cookies across redirects too.
    if (res !== response) response.cookies.getAll().forEach((c) => res.cookies.set(c))
    return res
  }
  const go = (pathname: string, params?: Record<string, string>) => {
    const to = request.nextUrl.clone()
    to.pathname = pathname
    to.search = ""
    to.hash = ""
    for (const [k, v] of Object.entries(params ?? {})) to.searchParams.set(k, v)
    return finish(NextResponse.redirect(to))
  }

  const path = request.nextUrl.pathname
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims as { email?: string } | undefined

  if (!claims) {
    if (PUBLIC.has(path)) return finish(response)
    return go("/login", path === "/" ? {} : { next: path })
  }

  if (claims.email?.trim().toLowerCase() !== owner) {
    await supabase.auth.signOut()
    return go("/login", { error: "denied" })
  }

  // Password done; has this session passed the passkey yet? (Database-backed, see lib/passkeys.ts.)
  const { data: status } = await supabase.rpc("auth_status")
  const { verified, has_passkey } = (status ?? {}) as { verified?: boolean; has_passkey?: boolean }
  if (!verified) {
    const target = has_passkey ? "/login/verify" : "/enroll"
    if (path === target) return finish(response)
    const nextPath = PUBLIC.has(path) || NEEDS_SESSION_ONLY.has(path) || path === "/" ? "/dashboard" : path
    return go(target, { next: nextPath })
  }

  // Fully signed in.
  if (PUBLIC.has(path) || NEEDS_SESSION_ONLY.has(path) || path === "/") return go("/dashboard")

  // Record auto-pay bills that have come due, at most every 30 minutes, before the page loads.
  if (request.method === "GET" && !request.cookies.get(AUTO_PAY_COOKIE)) {
    const { error } = await supabase.rpc("run_auto_pay")
    if (error) console.error("[auto-pay]", error.code, error.message)
    response.cookies.set(AUTO_PAY_COOKIE, "1", { path: "/", maxAge: 30 * 60, httpOnly: true, sameSite: "lax", secure: SECURE_COOKIES })
  }
  return finish(response)
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon|manifest.webmanifest|robots.txt).*)",
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
}
