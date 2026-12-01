"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangleIcon,
  ArrowLeftRightIcon,
  CheckCircle2Icon,
  RefreshCwIcon,
  ServerIcon,
  StoreIcon,
} from "lucide-react"
import { BRANCH_CONFIGS } from "@/lib/branch-config"
import type { BranchSyncComparison } from "@/lib/branch-queries"
import { formatDateTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useNotify } from "@/components/notify-provider"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export function BranchDongBoView({ data }: { data: BranchSyncComparison }) {
  const cfg = BRANCH_CONFIGS[data.branch]
  const router = useRouter()
  const { notify } = useNotify()
  const [isPending, startTransition] = React.useTransition()

  const hasDiff = data.rows.some((r) => r.diff !== null && r.diff !== 0)

  function handleRefresh() {
    startTransition(() => {
      router.refresh()
      notify({
        title: "Đã kiểm tra lại số liệu 2 site",
        description: `Vừa truy vấn đối chiếu số dòng giữa ${data.branchServer} (${data.branchDatabase}) và QLCHDT_TONG.`,
        variant: "info",
      })
    })
  }

  return (
    <div className="space-y-6">
      {/* Node Status Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <StoreIcon className={cn("size-4", cfg.accent.text)} />
                <CardTitle className="text-base">
                  Subscriber {cfg.shortName} ({cfg.code})
                </CardTitle>
              </div>
              <Badge
                variant={data.branchOnline ? "default" : "destructive"}
                className={data.branchOnline ? cfg.accent.solidBadge : ""}
              >
                {data.branchOnline ? "Online" : "Offline"}
              </Badge>
            </div>
            <CardDescription className="font-mono text-xs">
              {data.branchServer} • {data.branchDatabase}
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ServerIcon className="size-4 text-primary" />
                <CardTitle className="text-base">
                  Publisher & Distributor (Máy chủ Tổng)
                </CardTitle>
              </div>
              <Badge variant={data.tongOnline ? "secondary" : "destructive"}>
                {data.tongOnline ? "Online" : "Offline"}
              </Badge>
            </div>
            <CardDescription className="font-mono text-xs">
              {data.tongServer
                ? `${data.tongServer} • ${data.tongDatabase}`
                : data.tongError || "Không kết nối được"}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>

      {/* Sync State Banner */}
      {data.tongOnline && (
        <Alert
          className={
            hasDiff
              ? "border-amber-500/40 bg-amber-500/5"
              : "border-emerald-500/40 bg-emerald-500/5"
          }
        >
          {hasDiff ? (
            <AlertTriangleIcon className="text-amber-600" />
          ) : (
            <CheckCircle2Icon className="text-emerald-600" />
          )}
          <AlertTitle>
            {hasDiff
              ? "Phát hiện chênh lệch dữ liệu chưa đồng bộ Merge"
              : `Dữ liệu ${cfg.shortName} đang khớp hoàn toàn với Máy chủ Tổng`}
          </AlertTitle>
          <AlertDescription className="space-y-1">
            <p>
              {hasDiff
                ? `Các thay đổi vừa thực hiện tại ${cfg.shortName} hoặc Tổng đang chờ Merge Agent đồng bộ 2 chiều.`
                : `Mọi bảng nhân bản và phân mảnh của ${cfg.shortName} (${cfg.code}) đều khớp số bản ghi ở cả 2 máy.`}
            </p>
            {data.subscription && (
              <p className="font-mono text-xs opacity-80">
                Lần đồng bộ Merge gần nhất:{" "}
                {formatDateTime(data.subscription.lastSyncDate)} •{" "}
                {data.subscription.lastSyncSummary || "Hoàn tất"}
              </p>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Comparison Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ArrowLeftRightIcon className={cn("size-4", cfg.accent.text)} />
                Đối chiếu số dòng 11 bảng ({cfg.databaseLabel} ↔ QLCHDT_TONG [
                {cfg.code}])
              </CardTitle>
              <CardDescription>
                Cập nhật lúc {formatDateTime(data.checkedAt)}
              </CardDescription>
            </div>
            <Button variant="outline" onClick={handleRefresh} disabled={isPending}>
              <RefreshCwIcon
                className={isPending ? "size-4 animate-spin" : "size-4"}
              />
              Kiểm tra lại
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tên bảng</TableHead>
                  <TableHead>Cơ chế phân tán</TableHead>
                  <TableHead className="text-right">
                    {cfg.shortName} ({cfg.databaseLabel})
                  </TableHead>
                  <TableHead className="text-right">
                    Tổng (Mảnh {cfg.code} / Toàn phần)
                  </TableHead>
                  <TableHead className="text-right">Trạng thái</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((r) => (
                  <TableRow key={r.tableName}>
                    <TableCell className="font-mono text-xs font-semibold">
                      {r.tableName}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{r.mode}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono font-medium">
                      {r.branchCount}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {r.tongCount ?? "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      {r.diff === null ? (
                        <Badge variant="outline">Offline</Badge>
                      ) : r.diff === 0 ? (
                        <Badge className="bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/15 dark:text-emerald-400">
                          Khớp (0)
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-amber-500/40 text-amber-600 dark:text-amber-400"
                        >
                          Lệch {r.diff > 0 ? `+${r.diff}` : r.diff}
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
