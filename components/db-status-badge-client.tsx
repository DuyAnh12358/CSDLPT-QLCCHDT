"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { ShieldAlertIcon, WifiOffIcon } from "lucide-react"
import {
  BRANCH_CONFIGS,
  detectBranchFromPath,
  type BranchCode,
} from "@/lib/branch-config"
import type { ConnectionHealth } from "@/lib/queries"
import { useSiteHealth } from "@/components/site-health-provider"
import { Badge } from "@/components/ui/badge"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export function DbStatusBadgeClient({
  tongHealth,
  branchHealths,
}: {
  tongHealth: ConnectionHealth
  branchHealths: Record<BranchCode, ConnectionHealth>
}) {
  const pathname = usePathname()
  const { setHealth } = useSiteHealth()
  const activeBranch = detectBranchFromPath(pathname)
  const branchCfg = activeBranch ? BRANCH_CONFIGS[activeBranch] : null
  const health = activeBranch ? branchHealths[activeBranch] : tongHealth

  React.useEffect(() => {
    setHealth(tongHealth, branchHealths)
  }, [setHealth, tongHealth, branchHealths])

  if (!health.connected) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive" />
          }
        >
          <WifiOffIcon className="size-3.5" />
          <span>
            Mất kết nối {branchCfg ? branchCfg.shortName : "Trụ sở chính"}
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          Không thể kết nối đến máy chủ{" "}
          {branchCfg ? `Chi nhánh ${branchCfg.shortName}` : "Trụ sở chính"}.
        </TooltipContent>
      </Tooltip>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Tooltip>
        <TooltipTrigger
          render={
            <div className="inline-flex items-center gap-1.5 rounded-lg border bg-muted/50 px-2.5 py-1 text-xs font-medium" />
          }
        >
          <span
            className={
              branchCfg
                ? `size-2 rounded-full ${branchCfg.accent.dotColor}`
                : "size-2 rounded-full bg-emerald-500"
            }
          />
          <span>{branchCfg ? `CN ${branchCfg.shortName}` : "Trụ sở chính"}</span>
          <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
            {health.latencyMs}ms
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          Kết nối ổn định ({health.latencyMs}ms) tới{" "}
          {branchCfg ? `Chi nhánh ${branchCfg.shortName}` : "hệ thống trung tâm"}.
        </TooltipContent>
      </Tooltip>

      {!health.canWrite && (
        <Badge
          variant="outline"
          className="gap-1 border-amber-500/40 text-amber-600 dark:text-amber-400"
        >
          <ShieldAlertIcon className="size-3" />
          Chỉ xem
        </Badge>
      )}
    </div>
  )
}
