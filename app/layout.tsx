import type { Metadata, Viewport } from "next"
import { Geist_Mono, Inter } from "next/font/google"
import Link from "next/link"
import { SerwistProvider } from "@serwist/turbopack/react"

import "./globals.css"
import { SiteNav } from "@/components/app/site-nav"
import { ThemeProvider } from "@/components/theme-provider"
import { t } from "@/lib/strings"
import { cn } from "@/lib/utils"

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-sans" })
const fontMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" })

export const metadata: Metadata = {
  title: { default: t.appTitle, template: `%s · ${t.appName}` },
  description: t.motto,
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: t.appName },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="de"
      suppressHydrationWarning
      className={cn("antialiased", fontMono.variable, "font-sans", inter.variable)}
    >
      <body>
        <SerwistProvider
          swUrl="/serwist/sw.js"
          disable={process.env.NODE_ENV === "development"}
          reloadOnOnline={false}
        >
          <ThemeProvider>
            <div className="mx-auto flex min-h-svh max-w-3xl flex-col gap-8 px-4 py-4">
              <div className="flex items-center justify-between gap-2">
                <Link href="/" className="font-semibold" lang="is">{t.appName}</Link>
                <SiteNav />
              </div>
              <main className="flex-1 pb-12">{children}</main>
            </div>
          </ThemeProvider>
        </SerwistProvider>
      </body>
    </html>
  )
}
