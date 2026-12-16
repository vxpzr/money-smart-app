/**
 * Auth cookies last 7 days from the last visit. Supabase refreshes the access token (1 hour) on
 * every request through the proxy; refresh tokens rotate and are single-use.
 * httpOnly is not possible here: the browser client needs the session for passkey/MFA calls.
 * The strict CSP (no inline/third-party scripts) is what keeps them away from injected code.
 */
/**
 * Cookies are https-only in production, except when running your own copy over plain
 * http://localhost (no APP_ORIGIN, not on Vercel), where some browsers would refuse them.
 * Anywhere reachable from other machines has APP_ORIGIN set to its https address.
 */
export const SECURE_COOKIES = process.env.NODE_ENV === "production" && (Boolean(process.env.VERCEL) || Boolean(process.env.APP_ORIGIN?.startsWith("https://")))

export const authCookieOptions = {
  maxAge: 60 * 60 * 24 * 7,
  sameSite: "lax" as const,
  path: "/",
  secure: SECURE_COOKIES,
}
