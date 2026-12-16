"use server"

import { cookies } from "next/headers"
import { SECURE_COOKIES } from "@/lib/supabase/cookie-options"
import { THEME_COOKIE, parseTheme, type Theme } from "@/lib/theme"

/** Appearance is a per-browser preference, so it lives in a cookie rather than the database. */
export async function setTheme(theme: Theme) {
  ;(await cookies()).set(THEME_COOKIE, parseTheme(theme), {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: SECURE_COOKIES,
  })
}
