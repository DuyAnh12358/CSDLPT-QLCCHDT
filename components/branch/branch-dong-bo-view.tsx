"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangleIcon,
  ArrowLeftRightIcon,
  CheckCircle2Icon,
  Link2Icon,
  RefreshCwIcon,
  ServerIcon,
  StoreIcon,
} from "lucide-react"
import { BRANCH_CONFIGS } from "@/lib/branch-config"
import type { BranchSyncComparison } from "@/lib/branch-queries"
import type { LinkedServerStatus } from "@/lib/types"
import { formatDateTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import { testBranchLinkedServersAction } from "@/app/actions/distributed-query-actions"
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

const TABLE_LABELS: Record<string, { label: string; scope: string }> = {
  ChiNhanh: { label: "Danh mục chi nhánh", scope: "Dùng chung" },
  SanPham: { label: "Danh mục sản phẩm", scope: "Dùng chung" },
  KhachHang: { label: "Hồ sơ khách hàng", scope: "Dùng chung" },
  NhanVien: { label: "Nhân sự", scope: "Chi nhánh" },
  TonKho: { label: "Tồn kho", scope: "Chi nhánh" },
  DienThoai: { label: "Thiết bị IMEI", scope: "Chi nhánh" },
  HoaDon: { label: "Hóa đơn bán hàng", scope: "Chi nhánh" },
  ChiTietHoaDon: { label: "Chi tiết hóa đơn", scope: "Chi nhánh" },
  PhieuBaoHanh: { label: "Phiếu bảo hành", scope: "Chi nhánh" },
  PhieuChuyen: { label: "Phiếu điều chuyển", scope: "Chi nhánh" },
  ChiTietPhieuChuyen: { label: "Chi tiết điều chuyển", scope: "Chi nhánh" },
}

export function BranchDongBoView({ data }: { data: BranchSyncComparison }) {
  const cfg = BRANCH_CONFIGS[data.branch]
  const router = useRouter()
  const { notify } = useNotify()
  const [isPending, startTransition] = React.useTransition()
  const [linkedResults, setLinkedResults] = React.useState<
    LinkedServerStatus[]
  >(data.linkedServers || [])
  const [testingLinks, setTestingLinks] = React.useState(false)

  const hasDiff = data.rows.some((r) => r.diff !== null && r.diff !== 0)

  function handleTestLinks() {
    setTestingLinks(true)
    startTransition(async () => {
      try {
        const res = await testBranchLinkedServersAction(data.branch)
        if (res.ok) {
          setLinkedResults(res.servers)
          const okCnt = res.servers.filter((s) => s.reachable).length
          notify({
            title: `Kết nối liên chi nhánh: ${okCnt}/${res.servers.length} hoạt động`,
            description: res.servers
              .map(
                (s) =>
                  `${s.remoteBranch || s.name}: ${s.reachable ? `Ổn định (${s.latencyMs}ms)` : "Ngoại tuyến"}`
              )
              .join(" • "),
            variant: okCnt === res.servers.length ? "success" : "info",
          })
        } else {
          notify({
            title: "Không thể kiểm tra kết nối",
            description: res.error || "Chi nhánh đang ngoại tuyến",
            variant: "error",
          })
        }
      } finally {
        setTestingLinks(false)
      }
    })
  }

  function handleRefresh() {
    startTransition(() => {
      router.refresh()
      notify({
        title: "Đã cập nhật trạng thái đồng bộ",
        description: `Đã đối chiếu dữ liệu Chi nhánh ${cfg.shortName} với Trụ sở chính.`,
        variant: "info",
      })
    })
  }

  return (
    <div className="space-y-6">
      {/* Status Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <StoreIcon className={cn("size-4", cfg.accent.text)} />
                <CardTitle className="text-base">
                  Chi nhánh {cfg.shortName} ({cfg.code})
                </CardTitle>
              </div>
              <Badge
                variant={data.branchOnline ? "default" : "destructive"}
                className={data.branchOnline ? cfg.accent.solidBadge : ""}
              >
                {data.branchOnline ? "Online" : "Offline"}
              </Badge>
            </div>
            <CardDescription className="text-xs">{cfg.title}</CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ServerIcon className="size-4 text-primary" />
                <CardTitle className="text-base">Trụ sở chính</CardTitle>
              </div>
              <Badge variant={data.tongOnline ? "secondary" : "destructive"}>
                {data.tongOnline ? "Online" : "Offline"}
              </Badge>
            </div>
            <CardDescription className="text-xs">
              {data.tongOnline
                ? "Hệ thống quản trị trung tâm"
                : "Tạm thời không kết nối được"}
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
              ? "Có dữ liệu mới đang chờ đồng bộ về Trụ sở chính"
              : `Dữ liệu Chi nhánh ${cfg.shortName} đã đồng bộ hoàn toàn`}
          </AlertTitle>
          <AlertDescription className="space-y-1">
            <p>
              {hasDiff
                ? `Các phát sinh gần đây tại ${cfg.shortName} hoặc Trụ sở chính sẽ tự động đồng bộ trong giây lát.`
                : "Toàn bộ danh mục và chứng từ đều khớp giữa chi nhánh và hệ thống trung tâm."}
            </p>
            {data.subscription?.lastSyncDate && (
              <p className="text-xs opacity-80">
                Đồng bộ gần nhất:{" "}
                {formatDateTime(data.subscription.lastSyncDate)}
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
                Đối chiếu Dữ liệu Chi nhánh {cfg.shortName} & Trụ sở chính
              </CardTitle>
              <CardDescription>
                Cập nhật lúc {formatDateTime(data.checkedAt)}
              </CardDescription>
            </div>
            <Button
              variant="outline"
              onClick={handleRefresh}
              disabled={isPending}
            >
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
                  <TableHead>Hạng mục dữ liệu</TableHead>
                  <TableHead>Phạm vi</TableHead>
                  <TableHead className="text-right">
                    Chi nhánh {cfg.shortName}
                  </TableHead>
                  <TableHead className="text-right">Trụ sở chính</TableHead>
                  <TableHead className="text-right">Trạng thái</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((r) => {
                  const meta = TABLE_LABELS[r.tableName] || {
                    label: r.tableName,
                    scope: "Hệ thống",
                  }
                  return (
                    <TableRow key={r.tableName}>
                      <TableCell className="text-xs font-medium">
                        {meta.label}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[11px]">
                          {meta.scope}
                        </Badge>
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
                            Khớp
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
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Peer Branch Connectivity Check */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Link2Icon className={cn("size-4", cfg.accent.text)} />
                Kết nối Liên chi nhánh ({cfg.otherBranchesLabel})
              </CardTitle>
              <CardDescription>
                Kiểm tra đường truyền trực tiếp tới các chi nhánh khác phục vụ
                điều chuyển kho, bảo hành và tra cứu tồn kho.
              </CardDescription>
            </div>
            <Button
              variant="outline"
              disabled={!data.branchOnline || testingLinks}
              onClick={handleTestLinks}
            >
              <Link2Icon
                className={testingLinks ? "size-4 animate-spin" : "size-4"}
              />
              {testingLinks ? "Đang kiểm tra..." : "Kiểm tra kết nối"}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {linkedResults.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Nhấn <strong>Kiểm tra kết nối</strong> để kiểm tra trạng thái
              liên thông với các chi nhánh khác.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {linkedResults.map((srv) => (
                <div
                  key={srv.name}
                  className="flex items-center justify-between gap-2 rounded-xl border bg-muted/20 p-3.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold">
                      {srv.remoteBranch
                        ? `Chi nhánh ${srv.remoteBranch}`
                        : `Tuyến kết nối ${srv.name}`}
                    </p>
                    {srv.error && (
                      <p className="text-[11px] text-destructive">
                        Không thể kết nối tới chi nhánh này
                      </p>
                    )}
                  </div>
                  {srv.reachable === undefined ? (
                    <Badge variant="secondary">Sẵn sàng</Badge>
                  ) : srv.reachable ? (
                    <Badge className="bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/15 dark:text-emerald-400">
                      Online ({srv.latencyMs}ms)
                    </Badge>
                  ) : (
                    <Badge variant="destructive">Offline</Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
