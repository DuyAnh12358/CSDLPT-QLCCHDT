"use client"

import * as React from "react"
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  GlobeIcon,
  LockIcon,
  RefreshCwIcon,
} from "lucide-react"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import type { DoanhThuToanChuoiResult } from "@/lib/types"
import { formatVND } from "@/lib/format"
import { cn } from "@/lib/utils"
import { queryDoanhThuToanChuoiAction } from "@/app/actions/distributed-query-actions"
import { useRole } from "@/components/role-provider"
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
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export function BranchChainRevenueCard({ branch }: { branch: BranchCode }) {
  const cfg = BRANCH_CONFIGS[branch]
  const { can, deniedReason } = useRole()
  const { notify } = useNotify()
  const [tuNgay, setTuNgay] = React.useState("2026-01-01")
  const [denNgay, setDenNgay] = React.useState("2026-12-31")
  const [result, setResult] = React.useState<DoanhThuToanChuoiResult | null>(
    null
  )
  const [isPending, startTransition] = React.useTransition()

  const allowed = can("chainRevenue")

  function runQuery(from = tuNgay, to = denNgay) {
    startTransition(async () => {
      const res = await queryDoanhThuToanChuoiAction(branch, from, to)
      setResult(res)
      notify({
        title: "Đã cập nhật báo cáo doanh thu toàn chuỗi",
        description: `Tổng doanh thu: ${formatVND(res.tongDoanhThu)} (${res.tongHoaDon} hóa đơn • ${res.tongMayBan} máy).`,
        variant: "success",
      })
    })
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              <GlobeIcon className={cn("size-4", cfg.accent.text)} />
              Báo cáo Doanh thu Toàn hệ thống
            </CardTitle>
            <CardDescription>
              Xem nhanh tổng hợp doanh thu và sản lượng bán ra trên tất cả chi
              nhánh theo kỳ.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={tuNgay}
              onChange={(e) => setTuNgay(e.target.value)}
              className="h-8 w-36 font-mono text-xs"
              disabled={!allowed || isPending}
            />
            <span className="text-xs text-muted-foreground">→</span>
            <Input
              type="date"
              value={denNgay}
              onChange={(e) => setDenNgay(e.target.value)}
              className="h-8 w-36 font-mono text-xs"
              disabled={!allowed || isPending}
            />
            <Button
              size="sm"
              className={cfg.accent.solidButton}
              disabled={!allowed || isPending}
              onClick={() => runQuery()}
            >
              <RefreshCwIcon
                className={isPending ? "size-3.5 animate-spin" : "size-3.5"}
              />
              {isPending ? "Đang tải..." : "Xem báo cáo"}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {!allowed ? (
          <Alert className="border-amber-500/40 bg-amber-500/5">
            <LockIcon className="text-amber-600" />
            <AlertTitle>Không có quyền xem báo cáo toàn chuỗi</AlertTitle>
            <AlertDescription>{deniedReason("chainRevenue")}</AlertDescription>
          </Alert>
        ) : !result ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed bg-muted/20 p-4 text-xs text-muted-foreground">
            <p>
              Chọn khoảng thời gian và nhấn{" "}
              <strong className="text-foreground">Xem báo cáo</strong> để tải
              doanh thu tổng hợp các chi nhánh.
            </p>
            <div className="flex gap-1.5">
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  setTuNgay("2026-01-01")
                  setDenNgay("2026-12-31")
                  runQuery("2026-01-01", "2026-12-31")
                }}
              >
                Năm 2026
              </Button>
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  setTuNgay("2020-01-01")
                  setDenNgay("2030-12-31")
                  runQuery("2020-01-01", "2030-12-31")
                }}
              >
                Toàn thời gian
              </Button>
            </div>
          </div>
        ) : (
          <>
            {result.tongCompare?.online && (
              <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
                {result.tongCompare.matched ? (
                  <Badge className="gap-1 bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/15 dark:text-emerald-400">
                    <CheckCircle2Icon className="size-3" />
                    Đã khớp số liệu Trụ sở chính
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="gap-1 border-amber-500/40 text-amber-600 dark:text-amber-400"
                  >
                    <AlertTriangleIcon className="size-3" />
                    Trụ sở chính đang ghi nhận{" "}
                    {formatVND(result.tongCompare.tongDoanhThu)}
                  </Badge>
                )}
              </div>
            )}

            <div className="rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Chi nhánh</TableHead>
                    <TableHead className="text-right">Số HĐ</TableHead>
                    <TableHead className="text-right">Số máy bán</TableHead>
                    <TableHead className="text-right">Doanh thu</TableHead>
                    <TableHead className="text-right">Trạng thái</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.rows.map((r, idx) => {
                    const code = r.MaCN as BranchCode | null
                    const bCfg =
                      code && code in BRANCH_CONFIGS
                        ? BRANCH_CONFIGS[code]
                        : null
                    return (
                      <TableRow key={`${r.Nguon}-${r.MaCN ?? idx}`}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant={r.MaCN === branch ? "default" : "outline"}
                              className={cn(
                                "font-mono text-[11px]",
                                r.MaCN === branch ? cfg.accent.solidBadge : ""
                              )}
                            >
                              {r.MaCN || "—"}
                            </Badge>
                            <span className="text-sm font-medium">
                              {bCfg ? bCfg.shortName : "Chi nhánh khác"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {r.SoHoaDon ?? "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {r.SoMayBan ?? "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold">
                          {r.DoanhThu !== null ? formatVND(r.DoanhThu) : "—"}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {r.GhiChu ? (
                            <Badge
                              variant="outline"
                              className="border-amber-500/40 text-amber-600 dark:text-amber-400"
                            >
                              Ngoại tuyến
                            </Badge>
                          ) : (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Hoạt động
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                  <TableRow className="bg-muted/40 font-semibold">
                    <TableCell>Tổng toàn chuỗi</TableCell>
                    <TableCell className="text-right font-mono">
                      {result.tongHoaDon}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {result.tongMayBan}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-mono text-base",
                        cfg.accent.text
                      )}
                    >
                      {formatVND(result.tongDoanhThu)}
                    </TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground">
                      {result.tuNgay} → {result.denNgay}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
