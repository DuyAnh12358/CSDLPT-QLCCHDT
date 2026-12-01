"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Separator } from "@/components/ui/separator"
import { Label } from "@/components/ui/label"
import { DialogFooter, DialogHeader } from "@/components/ui/dialog"

export function FormDialogHeader({
  className,
  ...props
}: React.ComponentProps<typeof DialogHeader>) {
  return (
    <DialogHeader
      className={cn(
        "border-b bg-muted/25 px-6 py-4 pr-12",
        className
      )}
      {...props}
    />
  )
}

export function FormDialogBody({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "max-h-[72vh] space-y-5 overflow-y-auto px-6 py-5",
        className
      )}
      {...props}
    />
  )
}

export function FormDialogFooter({
  className,
  ...props
}: React.ComponentProps<typeof DialogFooter>) {
  return (
    <DialogFooter
      className={cn(
        "mx-0 mb-0 gap-2.5 border-t bg-muted/25 px-6 py-4",
        className
      )}
      {...props}
    />
  )
}

export function FormSection({
  title,
  description,
  badge,
  variant = "default",
  children,
  className,
}: {
  title: string
  description?: string
  badge?: React.ReactNode
  variant?: "default" | "muted" | "accent"
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        "space-y-4 rounded-xl border p-4 sm:p-5",
        variant === "muted" && "bg-muted/30",
        variant === "accent" && "border-primary/25 bg-primary/[0.03]",
        variant === "default" && "bg-card",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h4 className="text-xs font-semibold tracking-wider text-foreground uppercase">
            {title}
          </h4>
          {description && (
            <p className="text-xs text-muted-foreground">{description}</p>
          )}
        </div>
        {badge}
      </div>
      <Separator />
      <div className="space-y-4">{children}</div>
    </section>
  )
}

export function FormField({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: React.ReactNode
  htmlFor?: string
  hint?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}
