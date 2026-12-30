import type { Metadata } from "next"
import { GeistSans } from "geist/font/sans"
import { GeistMono } from "geist/font/mono"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner"
import { NavigationProgress } from "@/components/navigation-progress"
import { Suspense } from "react"
import { headers } from "next/headers"
import { SITE, siteUrl } from "@/lib/site"
import "./globals.css"

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  applicationName: SITE.name,
  title: {
    default: "LeadHub CRM — Every lead, one place",
    template: "%s · LeadHub CRM",
  },
  description: SITE.description,
}

/**
 * Reading the request headers makes every page render per request, so Next.js can put this request's nonce on its scripts.
 * Without it, the Content-Security-Policy would block them.
 */
export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${GeistSans.variable} ${GeistMono.variable} font-sans antialiased`}
      >
        <ThemeProvider nonce={nonce}
          attribute="class"
          defaultTheme="light"
          forcedTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          <Suspense fallback={null}>
            <NavigationProgress />
          </Suspense>
          {children}
          <Toaster richColors position="top-right" />
        </ThemeProvider>
      </body>
    </html>
  )
}
