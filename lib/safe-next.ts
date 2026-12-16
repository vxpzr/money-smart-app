/** Only same-site, absolute-path redirects ("/x"), never "//evil.com" or "https://...". */
export function safeNext(next: string | null | undefined, fallback = "/dashboard") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback
  if (next.startsWith("/login") || next.startsWith("/setup") || next.startsWith("/enroll")) return fallback
  return next
}
