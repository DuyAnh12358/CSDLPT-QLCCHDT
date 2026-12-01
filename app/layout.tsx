import type { Metadata } from "next"
import { Suspense } from "react"
import { Geist_Mono, Inter } from "next/font/google"

import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { NotifyProvider } from "@/components/notify-provider"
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
  title: "CellphoneX — Quản Trị Máy Chủ Tổng (QLCHDT_TONG)",
  description:
    "Hệ thống quản lý cơ sở dữ liệu phân tán chuỗi cửa hàng điện thoại CellphoneX — Máy chủ tổng (Publisher & Distributor)",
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
              <AppShell
                statusSlot={
                  <Suspense fallback={<Skeleton className="h-7 w-40 rounded-lg" />}>
                    <DbStatusBadge />
                  </Suspense>
                }
              >
                {children}
              </AppShell>
            </NotifyProvider>
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
