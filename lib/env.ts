import "server-only"

function required(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`)
  return value
}

export const env = {
  get supabaseUrl() {
    return required("NEXT_PUBLIC_SUPABASE_URL")
  },
  get supabasePublishableKey() {
    return required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")
  },
  /** The only email allowed to use this instance. */
  get ownerEmail() {
    return required("OWNER_EMAIL").trim().toLowerCase()
  },
  /** Set only while creating the owner account; remove afterwards. */
  get setupToken() {
    return process.env.SETUP_TOKEN || null
  },
  /** Secret key (server only): stores passkeys, records verified sessions, and powers /setup. */
  get supabaseSecretKey() {
    return process.env.SUPABASE_SECRET_KEY || null
  },
}
