"use client"

import * as React from "react"
import { toast } from "sonner"
import { Toaster } from "@/components/ui/sonner"

type ToastVariant = "success" | "error" | "info"

interface NotifyContextValue {
  notify: (opts: {
    title: string
    description?: string
    variant?: ToastVariant
    sqlHint?: string
  }) => void
}

const NotifyContext = React.createContext<NotifyContextValue | null>(null)

export function useNotify() {
  const ctx = React.useContext(NotifyContext)
  if (!ctx) {
    throw new Error("useNotify must be used within NotifyProvider")
  }
  return ctx
}

export function NotifyProvider({ children }: { children: React.ReactNode }) {
  const notify = React.useCallback(
    ({
      title,
      description,
      variant = "info",
      sqlHint,
    }: {
      title: string
      description?: string
      variant?: ToastVariant
      sqlHint?: string
    }) => {
      const fullDescription = sqlHint
        ? `${description ? description + " — " : ""}${sqlHint}`
        : description

      if (variant === "success") {
        toast.success(title, {
          description: fullDescription,
          duration: 4000,
        })
      } else if (variant === "error") {
        toast.error(title, {
          description: fullDescription,
          duration: 6500,
          action: sqlHint
            ? {
                label: "Chép SQL",
                onClick: () => navigator.clipboard.writeText(sqlHint),
              }
            : undefined,
        })
      } else {
        toast.info(title, {
          description: fullDescription,
          duration: 4000,
        })
      }
    },
    []
  )

  return (
    <NotifyContext.Provider value={{ notify }}>
      {children}
      <Toaster richColors position="top-right" closeButton />
    </NotifyContext.Provider>
  )
}
