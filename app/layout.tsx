import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { cookies, headers } from "next/headers"
import { Toaster } from "sonner"
import { MotionProvider } from "@/components/motion"
import { THEME_COOKIE, parseTheme } from "@/lib/theme"
import "./globals.css"

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] })
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: { default: "Money Smart", template: "%s · Money Smart" },
  description: "Private, self-hosted tracker for spending, savings, subscriptions and bills.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f8" },
    { media: "(prefers-color-scheme: dark)", color: "#111214" },
  ],
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Reading the request headers opts every page into dynamic rendering, so Next stamps its
  // scripts with the per-request CSP nonce set in proxy.ts.
  await headers()
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value)
  return (
    <html lang="en" data-theme={theme} className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <MotionProvider>{children}</MotionProvider>
        <Toaster richColors position="bottom-right" theme={theme} mobileOffset={{ bottom: "calc(env(safe-area-inset-bottom) + 5rem)" }} />
      </body>
    </html>
  )
}
