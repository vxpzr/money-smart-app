import "server-only"
import { createServerClient } from "@supabase/ssr"
import { createClient as createAdminClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"
import { env } from "@/lib/env"
import { authCookieOptions } from "@/lib/supabase/cookie-options"

export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Called from a Server Component; the proxy refreshes sessions instead.
        }
      },
    },
  })
}

/** Service-role client. Only /setup uses it, and only while SUPABASE_SECRET_KEY is set. */
export function createSetupAdminClient() {
  const key = env.supabaseSecretKey
  if (!key) return null
  return createAdminClient(env.supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } })
}
