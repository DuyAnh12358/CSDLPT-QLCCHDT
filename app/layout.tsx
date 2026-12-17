import type { Metadata } from "next"
import { Suspense } from "react"
import { Geist_Mono, Inter } from "next/font/google"

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { NotifyProvider } from "@/components/notify-provider"
import { RoleProvider } from "@/components/role-provider"
import { SiteHealthProvider } from "@/components/site-health-provider"
import { AppShell } from "@/components/app-shell"
import { DbStatusBadge } from "@/components/db-status-badge"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

const inter = Inter({ subsets: ["latin", "vietnamese"], variable: "--font-sans" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export const metadata: Metadata = {
  title: "CellphoneX — Hệ thống Quản trị Nội bộ",
  description:
    "Hệ thống quản lý bán hàng, kho thiết bị, bảo hành và vận hành chuỗi cửa hàng CellphoneX",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={cn("antialiased", fontMono.variable, "font-sans", inter.variable)}
    >
      <body>
        <ThemeProvider>
          <TooltipProvider>
            <NotifyProvider>
              <RoleProvider>
                <SiteHealthProvider>
                  <AppShell
                    statusSlot={
                      <Suspense
                        fallback={<Skeleton className="h-7 w-40 rounded-lg" />}
                      >
                        <DbStatusBadge />
                      </Suspense>
                    }
                  >
                    {children}
                  </AppShell>
                </SiteHealthProvider>
              </RoleProvider>
            </NotifyProvider>
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
