import "server-only"
import { createClient } from "@supabase/supabase-js"
import { env } from "@/lib/env"

/**
 * Secret-key client: bypasses RLS. Used ONLY by lib/passkeys.ts (passkeys, challenges, verified
 * sessions, recovery codes) and /setup. Never import it anywhere data is read for the UI.
 */
export function createAdminClient() {
  const key = env.supabaseSecretKey
  if (!key) throw new Error("Missing environment variable SUPABASE_SECRET_KEY. See .env.example.")
  return createClient(env.supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } })
}
