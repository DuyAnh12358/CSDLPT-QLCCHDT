"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertTriangleIcon,
  ArrowLeftRightIcon,
  ArrowUpRightIcon,
  Building2Icon,
  CheckCircle2Icon,
  Link2Icon,
  PlayIcon,
  RefreshCwIcon,
  ServerIcon,
  ShieldCheckIcon,
  StoreIcon,
  WifiOffIcon,
} from "lucide-react"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import type { ReplicationAndFragmentationPayload } from "@/lib/queries"
import type { LinkedServerStatus } from "@/lib/types"
import { formatDateTime, formatVND } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  triggerChainReconcileAction,
  triggerMergeAgentJobAction,
  verifyBranchSyncAction,
} from "@/app/actions/sync-actions"
import { testBranchLinkedServersAction } from "@/app/actions/distributed-query-actions"
import { useNotify } from "@/components/notify-provider"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Card,
  CardAction,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

const SYNC_MODULES: Array<{
  name: string
  label: string
  scope: "Dùng chung" | "Theo chi nhánh"
}> = [
  { name: "ChiNhanh", label: "Danh mục chi nhánh", scope: "Dùng chung" },
  { name: "SanPham", label: "Danh mục sản phẩm", scope: "Dùng chung" },
  { name: "KhachHang", label: "Hồ sơ khách hàng", scope: "Dùng chung" },
  { name: "NhanVien", label: "Nhân sự", scope: "Theo chi nhánh" },
  { name: "TonKho", label: "Tồn kho", scope: "Theo chi nhánh" },
  { name: "DienThoai", label: "Thiết bị IMEI", scope: "Theo chi nhánh" },
  { name: "HoaDon", label: "Hóa đơn bán hàng", scope: "Theo chi nhánh" },
  {
    name: "ChiTietHoaDon",
    label: "Chi tiết hóa đơn",
    scope: "Theo chi nhánh",
  },
  { name: "PhieuBaoHanh", label: "Phiếu bảo hành", scope: "Theo chi nhánh" },
  { name: "PhieuChuyen", label: "Phiếu điều chuyển", scope: "Theo chi nhánh" },
  {
    name: "ChiTietPhieuChuyen",
    label: "Chi tiết điều chuyển",
    scope: "Theo chi nhánh",
  },
]

export function PhanTanDongBoView({
  checkedAt,
  tongOnline,
  chiNhanhList,
  tonKhoAll,
  dienThoaiAll,
  nhanVienAll,
  hoaDonAll,
  chiTietHDAll,
  phieuChuyenAll,
  chiTietPCAll,
  phieuBaoHanhAll,
  integrity,
  tongBranchCounts,
  branchSnapshots,
}: ReplicationAndFragmentationPayload) {
  const router = useRouter()
  const { notify } = useNotify()
  const [selectedTable, setSelectedTable] = React.useState("TonKho")
  const [busyKey, setBusyKey] = React.useState<string | null>(null)
  const [peerStatusMap, setPeerStatusMap] = React.useState<
    Partial<Record<BranchCode, LinkedServerStatus[]>>
  >({})
  const [, startTransition] = React.useTransition()

  const onlineBranchCount = branchSnapshots.filter((b) => b.online).length

  const systemAlerts = React.useMemo(() => {
    const alerts: string[] = []
    const refTime = new Date(checkedAt).getTime()
    for (const snap of branchSnapshots) {
      const cfg = BRANCH_CONFIGS[snap.branch]
      if (!snap.online) {
        alerts.push(`Chi nhánh ${cfg.shortName} (${cfg.code}) hiện đang ngoại tuyến.`)
        continue
      }
      const status = snap.subscription?.lastSyncStatus
      if (status !== null && status !== undefined && status !== 2 && status !== 6) {
        alerts.push(
          `Đồng bộ dữ liệu Chi nhánh ${cfg.shortName} đang có cảnh báo (mã trạng thái ${status}).`
        )
      }
      if (snap.subscription?.lastSyncDate) {
        const diffMin = Math.round(
          (refTime - new Date(snap.subscription.lastSyncDate).getTime()) / 60000
        )
        if (diffMin > 60) {
          alerts.push(
            `Chi nhánh ${cfg.shortName} lần đồng bộ gần nhất cách đây ${diffMin} phút (${formatDateTime(snap.subscription.lastSyncDate)}).`
          )
        }
      }
    }
    return alerts
  }, [branchSnapshots, checkedAt])

  function handleReconcileAll() {
    setBusyKey("ALL")
    startTransition(async () => {
      try {
        const res = await triggerChainReconcileAction()
        notify({
          title: res.title,
          description: res.description,
          variant: res.ok ? "success" : "info",
        })
        router.refresh()
      } finally {
        setBusyKey(null)
      }
    })
  }

  function handleVerifyBranch(branch: BranchCode) {
    setBusyKey(`VERIFY_${branch}`)
    startTransition(async () => {
      try {
        const res = await verifyBranchSyncAction(branch)
        notify({
          title: res.title,
          description: res.description,
          variant: res.ok ? "success" : "error",
        })
        router.refresh()
      } finally {
        setBusyKey(null)
      }
    })
  }

  function handleTriggerSync(branch?: BranchCode) {
    const key = branch ? `JOB_${branch}` : "JOB_ALL"
    setBusyKey(key)
    startTransition(async () => {
      try {
        const res = await triggerMergeAgentJobAction(branch)
        notify({
          title: res.title,
          description: res.description,
          variant: res.ok ? "success" : "info",
        })
        router.refresh()
      } finally {
        setBusyKey(null)
      }
    })
  }

  function handleTestPeerLinks(branch: BranchCode) {
    const cfg = BRANCH_CONFIGS[branch]
    setBusyKey(`LINK_${branch}`)
    startTransition(async () => {
      try {
        const res = await testBranchLinkedServersAction(branch)
        if (res.ok) {
          setPeerStatusMap((prev) => ({ ...prev, [branch]: res.servers }))
          const okCount = res.servers.filter((s) => s.reachable).length
          notify({
            title: `Kết nối liên chi nhánh từ ${cfg.shortName}: ${okCount}/${res.servers.length} khả dụng`,
            description: res.servers
              .map(
                (s) =>
                  `${s.remoteBranch || s.name}: ${s.reachable ? `Kết nối tốt (${s.latencyMs}ms)` : "Không kết nối được"}`
              )
              .join(" • "),
            variant: okCount === res.servers.length ? "success" : "info",
          })
        } else {
          notify({
            title: `Không thể kiểm tra kết nối từ ${cfg.shortName}`,
            description: res.error || "Chi nhánh đang ngoại tuyến",
            variant: "error",
          })
        }
      } finally {
        setBusyKey(null)
      }
    })
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">
              Trạng thái Hệ thống & Đồng bộ Chi nhánh
            </h2>
            <Badge variant="default">
              {onlineBranchCount}/3 Chi nhánh đang hoạt động
            </Badge>
            <Badge variant={tongOnline ? "secondary" : "outline"}>
              Trụ sở: {tongOnline ? "Online" : "Offline"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Theo dõi kết nối và đối chiếu dữ liệu giữa Trụ sở chính với các chi
            nhánh (cập nhật lúc {formatDateTime(checkedAt)}).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={handleReconcileAll} disabled={busyKey !== null}>
            <RefreshCwIcon
              className={busyKey === "ALL" ? "size-4 animate-spin" : "size-4"}
            />
            Đối chiếu toàn hệ thống
          </Button>
          {tongOnline && (
            <Button
              variant="outline"
              onClick={() => handleTriggerSync()}
              disabled={busyKey !== null}
            >
              <PlayIcon className="size-4" />
              Kích hoạt đồng bộ
            </Button>
          )}
        </div>
      </div>

      {/* Live Status Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card size="sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ServerIcon className="size-4 text-primary" />
                <CardTitle className="text-sm">Trụ sở chính</CardTitle>
              </div>
              <Badge variant={tongOnline ? "default" : "destructive"}>
                {tongOnline ? "Online" : "Offline"}
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Trung tâm tổng hợp & quản trị danh mục
            </CardDescription>
          </CardHeader>
        </Card>

        {branchSnapshots.map((snap) => {
          const cfg = BRANCH_CONFIGS[snap.branch]
          return (
            <Card key={snap.branch} size="sm" className={cfg.accent.heroBorder}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StoreIcon className={cn("size-4", cfg.accent.text)} />
                    <CardTitle className="text-sm">
                      Chi nhánh {cfg.shortName}
                    </CardTitle>
                  </div>
                  <Badge
                    variant={snap.online ? "default" : "destructive"}
                    className={snap.online ? cfg.accent.solidBadge : ""}
                  >
                    {snap.online ? `${snap.latencyMs}ms` : "Offline"}
                  </Badge>
                </div>
                <CardDescription className="text-xs">
                  {cfg.title}
                </CardDescription>
              </CardHeader>
            </Card>
          )
        })}
      </div>

      {!tongOnline && (
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <WifiOffIcon className="text-amber-600" />
          <AlertTitle>Máy chủ Trụ sở chính tạm thời không kết nối được</AlertTitle>
          <AlertDescription>
            Các chi nhánh đang hoạt động vẫn hiển thị dữ liệu trực tiếp và tiếp
            tục bán hàng bình thường.
          </AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="sync">
        <TabsList className="flex-wrap">
          <TabsTrigger value="sync">
            <ArrowLeftRightIcon className="size-3.5" />
            Trạng thái & Đối chiếu dữ liệu
          </TabsTrigger>
          <TabsTrigger value="branches">
            <Building2Icon className="size-3.5" />
            Dữ liệu theo từng chi nhánh
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: LIVE SYNC & RECONCILIATION */}
        <TabsContent value="sync" className="mt-4 space-y-4">
          {systemAlerts.length > 0 && (
            <Alert className="border-amber-500/40 bg-amber-500/5">
              <AlertTriangleIcon className="text-amber-600" />
              <AlertTitle>Cảnh báo hệ thống ({systemAlerts.length})</AlertTitle>
              <AlertDescription>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                  {systemAlerts.map((msg) => (
                    <li key={msg}>{msg}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            {branchSnapshots.map((snap) => {
              const cfg = BRANCH_CONFIGS[snap.branch]
              const tongCounts = tongBranchCounts?.[snap.branch] ?? null
              const diffTables = tongCounts
                ? SYNC_MODULES.filter(
                    (t) =>
                      Number(snap.counts[t.name] ?? 0) !==
                      Number(tongCounts[t.name] ?? 0)
                  )
                : []
              const totalLocalRows = SYNC_MODULES.reduce(
                (s, t) => s + Number(snap.counts[t.name] ?? 0),
                0
              )
              const peerResults = peerStatusMap[snap.branch]

              return (
                <Card
                  key={snap.branch}
                  size="sm"
                  className={cfg.accent.heroBorder}
                >
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <Badge className={cn("font-mono", cfg.accent.solidBadge)}>
                        {cfg.code}
                      </Badge>
                      {!snap.online ? (
                        <Badge variant="destructive">Offline</Badge>
                      ) : tongCounts ? (
                        diffTables.length === 0 ? (
                          <Badge
                            variant="outline"
                            className="gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
                          >
                            <CheckCircle2Icon className="size-3" />
                            Đã đồng bộ
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="gap-1 border-amber-500/40 text-amber-600 dark:text-amber-400"
                          >
                            <AlertTriangleIcon className="size-3" />
                            Chờ đồng bộ ({diffTables.length})
                          </Badge>
                        )
                      ) : (
                        <Badge variant="outline" className={cfg.accent.softBadge}>
                          Online ({snap.latencyMs}ms)
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="mt-1">{cfg.title}</CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-3 text-xs">
                    <div className="space-y-1 rounded-lg border bg-background/80 p-2.5">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          Tổng bản ghi:
                        </span>
                        <span className="font-mono font-semibold">
                          {totalLocalRows} bản ghi
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          Đồng bộ gần nhất:
                        </span>
                        <span className="font-mono">
                          {snap.subscription?.lastSyncDate
                            ? formatDateTime(snap.subscription.lastSyncDate)
                            : tongOnline
                              ? "Chưa ghi nhận"
                              : "—"}
                        </span>
                      </div>
                      {peerResults && peerResults.length > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            Kết nối chéo:
                          </span>
                          <span className="font-mono">
                            {peerResults
                              .map(
                                (p) =>
                                  `${p.remoteBranch || p.name}:${p.reachable ? "OK" : "OFF"}`
                              )
                              .join(" • ")}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        className={cn("flex-1", cfg.accent.solidButton)}
                        disabled={busyKey !== null}
                        onClick={() => handleVerifyBranch(snap.branch)}
                      >
                        <RefreshCwIcon
                          className={
                            busyKey === `VERIFY_${snap.branch}`
                              ? "size-3.5 animate-spin"
                              : "size-3.5"
                          }
                        />
                        Đối chiếu
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!snap.online || busyKey !== null}
                        title={`Kiểm tra kết nối từ ${cfg.shortName} tới các chi nhánh khác`}
                        onClick={() => handleTestPeerLinks(snap.branch)}
                      >
                        <Link2Icon
                          className={
                            busyKey === `LINK_${snap.branch}`
                              ? "size-3.5 animate-spin"
                              : "size-3.5"
                          }
                        />
                        Kết nối
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        render={<Link href={`${cfg.basePath}/dong-bo`} />}
                        nativeButton={false}
                      >
                        Chi tiết
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        title={`Mở Chi nhánh ${cfg.shortName}`}
                        render={<Link href={cfg.basePath} />}
                        nativeButton={false}
                      >
                        <ArrowUpRightIcon className="size-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>

          {/* 11-module Reconciliation Table */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Đối chiếu Dữ liệu giữa Trụ sở và Chi nhánh</CardTitle>
                  <CardDescription>
                    So sánh số lượng bản ghi hiện có tại Quận 1, Quận 7 và Thủ
                    Đức với dữ liệu tổng hợp tại Trụ sở chính.
                  </CardDescription>
                </div>
                {integrity && (
                  <CardAction>
                    <Badge
                      className={
                        integrity.tongMatchesSum &&
                        integrity.cthdThieuCha === 0 &&
                        integrity.ctpcThieuCha === 0
                          ? "gap-1 bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/15 dark:text-emerald-400"
                          : "gap-1 bg-amber-500/15 text-amber-700"
                      }
                    >
                      <ShieldCheckIcon className="size-3.5" />
                      {integrity.tongMatchesSum &&
                      integrity.cthdThieuCha === 0 &&
                      integrity.ctpcThieuCha === 0
                        ? "Dữ liệu toàn vẹn"
                        : "Cần kiểm tra đồng bộ"}
                    </Badge>
                  </CardAction>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Hạng mục dữ liệu</TableHead>
                      <TableHead>Phạm vi</TableHead>
                      {branchSnapshots.map((snap) => {
                        const cfg = BRANCH_CONFIGS[snap.branch]
                        return (
                          <TableHead
                            key={snap.branch}
                            className={cn(
                              "text-right font-semibold",
                              cfg.accent.text
                            )}
                          >
                            {cfg.shortName}
                          </TableHead>
                        )
                      })}
                      <TableHead className="text-right">Trạng thái</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {SYNC_MODULES.map((tbl) => {
                      const hasAnyDiff = branchSnapshots.some((snap) => {
                        const tongCnt = tongBranchCounts?.[snap.branch]?.[tbl.name]
                        if (tongCnt === undefined || !snap.online) return false
                        return (
                          Number(snap.counts[tbl.name] ?? 0) !== Number(tongCnt)
                        )
                      })

                      return (
                        <TableRow key={tbl.name}>
                          <TableCell className="text-xs font-medium">
                            {tbl.label}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[11px]">
                              {tbl.scope}
                            </Badge>
                          </TableCell>
                          {branchSnapshots.map((snap) => {
                            const localCnt = snap.online
                              ? Number(snap.counts[tbl.name] ?? 0)
                              : null
                            const tongCnt =
                              tongBranchCounts?.[snap.branch]?.[tbl.name]
                            const diff =
                              localCnt !== null && tongCnt !== undefined
                                ? localCnt - Number(tongCnt)
                                : null

                            return (
                              <TableCell
                                key={snap.branch}
                                className="text-right font-mono text-xs"
                              >
                                {localCnt === null ? (
                                  <span className="text-muted-foreground">
                                    Offline
                                  </span>
                                ) : (
                                  <div className="inline-flex items-center gap-1.5">
                                    <span className="font-semibold">
                                      {localCnt}
                                    </span>
                                    {diff !== null && diff !== 0 && (
                                      <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                        ({diff > 0 ? `+${diff}` : diff})
                                      </span>
                                    )}
                                  </div>
                                )}
                              </TableCell>
                            )
                          })}
                          <TableCell className="text-right">
                            {!tongOnline ? (
                              <Badge variant="outline">Trụ sở Offline</Badge>
                            ) : hasAnyDiff ? (
                              <Badge
                                variant="outline"
                                className="border-amber-500/40 text-amber-600 dark:text-amber-400"
                              >
                                Chờ đồng bộ
                              </Badge>
                            ) : (
                              <Badge className="bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/15 dark:text-emerald-400">
                                Khớp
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
        </TabsContent>

        {/* TAB 2: PER-BRANCH DATA VIEW */}
        <TabsContent value="branches" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <CardTitle>Dữ liệu Hoạt động theo Chi nhánh</CardTitle>
                  <CardDescription>
                    Xem nhanh số liệu chi tiết của từng nhóm nghiệp vụ tại 3
                    cửa hàng.
                  </CardDescription>
                </div>
                <Select
                  value={selectedTable}
                  onValueChange={(v) => setSelectedTable(v ?? "TonKho")}
                >
                  <SelectTrigger className="w-60">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TonKho">Tồn kho</SelectItem>
                    <SelectItem value="DienThoai">Thiết bị (IMEI)</SelectItem>
                    <SelectItem value="NhanVien">Nhân sự</SelectItem>
                    <SelectItem value="HoaDon">Hóa đơn bán hàng</SelectItem>
                    <SelectItem value="ChiTietHoaDon">
                      Chi tiết hóa đơn
                    </SelectItem>
                    <SelectItem value="PhieuChuyen">
                      Phiếu điều chuyển
                    </SelectItem>
                    <SelectItem value="ChiTietPhieuChuyen">
                      Chi tiết điều chuyển
                    </SelectItem>
                    <SelectItem value="PhieuBaoHanh">Phiếu bảo hành</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 lg:grid-cols-3">
                {chiNhanhList.map((cn) => {
                  const code = cn.MaCN as BranchCode
                  const cfg = BRANCH_CONFIGS[code]
                  const snap = branchSnapshots.find((s) => s.branch === code)

                  return (
                    <Card
                      key={cn.MaCN}
                      size="sm"
                      className={
                        cfg ? cfg.accent.heroBorder : "border-primary/20"
                      }
                    >
                      <CardHeader className="border-b bg-muted/20">
                        <div className="flex items-center justify-between gap-2">
                          <CardTitle className="text-sm">{cn.TenCN}</CardTitle>
                          <Badge
                            className={
                              cfg ? cfg.accent.solidBadge : ""
                            }
                          >
                            {cn.MaCN}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <CardDescription className="text-xs">
                            {snap?.online ? "Đang hoạt động" : "Ngoại tuyến"}
                          </CardDescription>
                          {cfg && (
                            <Button
                              variant="ghost"
                              size="xs"
                              render={<Link href={cfg.basePath} />}
                              nativeButton={false}
                            >
                              Mở chi nhánh
                              <ArrowUpRightIcon className="size-3" />
                            </Button>
                          )}
                        </div>
                      </CardHeader>
                      <CardContent className="pt-2">
                        {selectedTable === "TonKho" && (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Mã SP</TableHead>
                                <TableHead>Sản phẩm</TableHead>
                                <TableHead className="text-right">SL</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {tonKhoAll
                                .filter((r) => r.MaCN === cn.MaCN)
                                .map((r) => (
                                  <TableRow key={r.MaSP}>
                                    <TableCell className="font-mono text-xs font-semibold">
                                      {r.MaSP}
                                    </TableCell>
                                    <TableCell className="text-xs">
                                      {r.TenSP}
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-xs font-bold">
                                      {r.SoLuong}
                                    </TableCell>
                                  </TableRow>
                                ))}
                            </TableBody>
                          </Table>
                        )}

                        {selectedTable === "NhanVien" && (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Mã NV</TableHead>
                                <TableHead>Họ tên</TableHead>
                                <TableHead>Chức vụ</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {nhanVienAll
                                .filter((r) => r.MaCN === cn.MaCN)
                                .map((r) => (
                                  <TableRow key={r.MaNV}>
                                    <TableCell className="font-mono text-xs font-semibold">
                                      {r.MaNV}
                                    </TableCell>
                                    <TableCell className="text-xs">
                                      {r.HoTen}
                                    </TableCell>
                                    <TableCell className="text-xs text-muted-foreground">
                                      {r.ChucVu}
                                    </TableCell>
                                  </TableRow>
                                ))}
                            </TableBody>
                          </Table>
                        )}

                        {selectedTable === "HoaDon" && (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Mã HĐ</TableHead>
                                <TableHead>Khách hàng</TableHead>
                                <TableHead>Nhân viên</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {hoaDonAll
                                .filter((r) => r.MaCN === cn.MaCN)
                                .map((r) => (
                                  <TableRow key={r.MaHD}>
                                    <TableCell className="font-mono text-xs font-semibold">
                                      {r.MaHD}
                                    </TableCell>
                                    <TableCell className="font-mono text-xs">
                                      {r.MaKH}
                                    </TableCell>
                                    <TableCell className="font-mono text-xs">
                                      {r.MaNV}
                                    </TableCell>
                                  </TableRow>
                                ))}
                            </TableBody>
                          </Table>
                        )}

                        {selectedTable === "ChiTietHoaDon" && (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Mã HĐ</TableHead>
                                <TableHead>IMEI</TableHead>
                                <TableHead className="text-right">
                                  Đơn giá
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {chiTietHDAll
                                .filter((r) => r.MaCN_HD === cn.MaCN)
                                .map((r) => (
                                  <TableRow key={r.IMEI}>
                                    <TableCell className="font-mono text-xs font-semibold">
                                      {r.MaHD}
                                    </TableCell>
                                    <TableCell className="font-mono text-xs">
                                      {r.IMEI}
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-xs">
                                      {formatVND(r.DonGia)}
                                    </TableCell>
                                  </TableRow>
                                ))}
                            </TableBody>
                          </Table>
                        )}

                        {selectedTable === "DienThoai" && (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>IMEI</TableHead>
                                <TableHead>Mã SP</TableHead>
                                <TableHead className="text-right">
                                  Trạng thái
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {dienThoaiAll
                                .filter((r) => r.MaCN === cn.MaCN)
                                .slice(0, 12)
                                .map((r) => (
                                  <TableRow key={r.IMEI}>
                                    <TableCell className="font-mono text-[11px] font-semibold">
                                      {r.IMEI}
                                    </TableCell>
                                    <TableCell className="font-mono text-xs">
                                      {r.MaSP}
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <Badge
                                        variant={
                                          r.TrangThai === "TRONG_KHO"
                                            ? "secondary"
                                            : "outline"
                                        }
                                        className="text-[10px]"
                                      >
                                        {r.TrangThai === "TRONG_KHO"
                                          ? "Trong kho"
                                          : "Đã bán"}
                                      </Badge>
                                    </TableCell>
                                  </TableRow>
                                ))}
                            </TableBody>
                          </Table>
                        )}

                        {selectedTable === "PhieuChuyen" && (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Mã phiếu</TableHead>
                                <TableHead>Tuyến</TableHead>
                                <TableHead className="text-right">NV</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {phieuChuyenAll
                                .filter((r) => r.MaCN_Di === cn.MaCN)
                                .map((r) => (
                                  <TableRow key={r.MaPC}>
                                    <TableCell className="font-mono text-xs font-semibold">
                                      {r.MaPC}
                                    </TableCell>
                                    <TableCell className="font-mono text-xs">
                                      {r.MaCN_Di} → {r.MaCN_Den}
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-xs">
                                      {r.MaNV}
                                    </TableCell>
                                  </TableRow>
                                ))}
                            </TableBody>
                          </Table>
                        )}

                        {selectedTable === "ChiTietPhieuChuyen" && (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Mã phiếu</TableHead>
                                <TableHead>IMEI</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {chiTietPCAll
                                .filter((r) => r.MaCN_Di === cn.MaCN)
                                .map((r) => (
                                  <TableRow key={`${r.MaPC}-${r.IMEI}`}>
                                    <TableCell className="font-mono text-xs font-semibold">
                                      {r.MaPC}
                                    </TableCell>
                                    <TableCell className="font-mono text-xs">
                                      {r.IMEI}
                                    </TableCell>
                                  </TableRow>
                                ))}
                            </TableBody>
                          </Table>
                        )}

                        {selectedTable === "PhieuBaoHanh" && (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Mã PBH</TableHead>
                                <TableHead>IMEI</TableHead>
                                <TableHead className="text-right">
                                  Trạng thái
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {phieuBaoHanhAll
                                .filter((r) => r.MaCN_TiepNhan === cn.MaCN)
                                .map((r) => (
                                  <TableRow key={r.MaPBH}>
                                    <TableCell className="font-mono text-xs font-semibold">
                                      {r.MaPBH}
                                    </TableCell>
                                    <TableCell className="font-mono text-[11px]">
                                      {r.IMEI}
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <Badge
                                        variant="outline"
                                        className="text-[10px]"
                                      >
                                        {r.TrangThai}
                                      </Badge>
                                    </TableCell>
                                  </TableRow>
                                ))}
                            </TableBody>
                          </Table>
                        )}
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
