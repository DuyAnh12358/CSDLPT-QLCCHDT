"use client"

import { usePathname } from "next/navigation"
import {
  CheckCircle2Icon,
  DatabaseIcon,
  ShieldAlertIcon,
  WifiOffIcon,
} from "lucide-react"
import {
  BRANCH_CONFIGS,
  detectBranchFromPath,
  type BranchCode,
} from "@/lib/branch-config"
import type { ConnectionHealth } from "@/lib/queries"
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
  const activeBranch = detectBranchFromPath(pathname)
  const branchCfg = activeBranch ? BRANCH_CONFIGS[activeBranch] : null
  const health = activeBranch ? branchHealths[activeBranch] : tongHealth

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
            Mất kết nối{" "}
            {branchCfg ? `${branchCfg.code} • ${health.database}` : health.database}
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          Không thể kết nối tới {health.serverEndpoint}: {health.error}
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
          <DatabaseIcon
            className={
              branchCfg ? `size-3.5 ${branchCfg.accent.text}` : "size-3.5 text-primary"
            }
          />
          <span>
            {branchCfg ? `${branchCfg.code} • ${health.database}` : health.database}
          </span>
          <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
            ({health.latencyMs}ms)
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs space-y-1">
          <p className="font-medium">
            {branchCfg
              ? `Subscriber Chi nhánh ${branchCfg.shortName}: ${health.serverInstance}`
              : `Publisher / Distributor: ${health.serverInstance}`}
          </p>
          <p className="opacity-80">
            Endpoint: {health.serverEndpoint} • User: {health.user}
          </p>
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger render={<span className="inline-flex" />}>
          {health.canWrite ? (
            <Badge
              variant={branchCfg ? "outline" : "secondary"}
              className={branchCfg ? `gap-1 ${branchCfg.accent.softBadge}` : "gap-1"}
            >
              <CheckCircle2Icon
                className={
                  branchCfg
                    ? `size-3 ${branchCfg.accent.text}`
                    : "size-3 text-emerald-500"
                }
              />
              {branchCfg ? "Toàn quyền Nghiệp vụ (CRUD)" : "Cho phép Sửa (An toàn)"}
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="gap-1 border-amber-500/40 text-amber-600 dark:text-amber-400"
            >
              <ShieldAlertIcon className="size-3" />
              User {health.user}: Chỉ đọc
            </Badge>
          )}
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          {health.canWrite
            ? branchCfg
              ? `Tài khoản ${health.user} có đủ quyền SELECT/INSERT/UPDATE/DELETE trên ${health.database} cho nghiệp vụ POS, Kho, Bảo hành & Nhân sự ${branchCfg.shortName}.`
              : `Đã bật chế độ cập nhật an toàn (UPDATE) trên ${health.database}, khóa thêm/xóa và các cột điều kiện phân mảnh.`
            : `Tài khoản ${health.user} hiện mới có quyền SELECT.`}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}
