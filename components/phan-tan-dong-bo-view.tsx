"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  SplitIcon,
  CopyCheckIcon,
  FolderGit2Icon,
  RefreshCwIcon,
  ServerIcon,
  PlayIcon,
  AlertTriangleIcon,
  CheckCircle2Icon,
  StoreIcon,
  WifiOffIcon,
  ArrowUpRightIcon,
  ArrowLeftRightIcon,
} from "lucide-react"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import type { ReplicationAndFragmentationPayload } from "@/lib/queries"
import { formatDateTime, formatVND } from "@/lib/format"
import { cn, cn as classNames } from "@/lib/utils"
import {
  triggerChainReconcileAction,
  triggerMergeAgentJobAction,
  verifyBranchSyncAction,
} from "@/app/actions/sync-actions"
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

const REPLICATION_MATRIX = [
  {
    table: "ChiNhanh",
    master: "Toàn bộ",
    sites: "Toàn bộ (Q1, Q7, TD)",
    method: "Nhân bản toàn bộ",
    note: "Danh sách 3 chi nhánh cửa hàng dùng chung toàn chuỗi",
  },
  {
    table: "SanPham",
    master: "Toàn bộ",
    sites: "Toàn bộ (Q1, Q7, TD)",
    method: "Nhân bản toàn bộ",
    note: "Danh mục điện thoại, hãng SX, giá bán niêm yết & thời hạn bảo hành",
  },
  {
    table: "KhachHang",
    master: "Toàn bộ",
    sites: "Toàn bộ (Q1, Q7, TD)",
    method: "Nhân bản toàn bộ",
    note: "Hỗ trợ khách mua hàng và bảo hành tại bất kỳ chi nhánh nào",
  },
  {
    table: "TonKho",
    master: "Toàn bộ",
    sites: "Theo chi nhánh ([MaCN] = '...')",
    method: "Phân mảnh ngang nguyên thủy",
    note: "Mỗi cửa hàng nhận và cập nhật số lượng tồn kho của riêng mình",
  },
  {
    table: "DienThoai (IMEI)",
    master: "Toàn bộ",
    sites: "Theo chi nhánh ([MaCN] = '...')",
    method: "Phân mảnh ngang nguyên thủy",
    note: "Quản lý từng thiết bị vật lý (IMEI 15 số) đang đặt tại site đó",
  },
  {
    table: "NhanVien",
    master: "Toàn bộ",
    sites: "Theo chi nhánh ([MaCN] = '...')",
    method: "Phân mảnh ngang nguyên thủy",
    note: "Nhân sự thuộc biên chế chi nhánh nào phân bổ về chi nhánh đó",
  },
  {
    table: "HoaDon",
    master: "Toàn bộ",
    sites: "Theo chi nhánh ([MaCN] = '...')",
    method: "Phân mảnh ngang nguyên thủy",
    note: "Hóa đơn bán hàng phát sinh tại cửa hàng nào lưu tại cửa hàng đó",
  },
  {
    table: "ChiTietHoaDon",
    master: "Toàn bộ",
    sites: "Theo hóa đơn ([HoaDon].[MaHD])",
    method: "Phân mảnh ngang dẫn xuất",
    note: "Join Filter: [HoaDon].[MaHD] = [ChiTietHoaDon].[MaHD]",
  },
  {
    table: "PhieuChuyen",
    master: "Toàn bộ",
    sites: "Theo chi nhánh xuất ([MaCN_Di])",
    method: "Phân mảnh ngang nguyên thủy",
    note: "Phiếu xuất điều chuyển máy giữa các cửa hàng trong chuỗi",
  },
  {
    table: "ChiTietPhieuChuyen",
    master: "Toàn bộ",
    sites: "Theo phiếu chuyển ([PhieuChuyen].[MaPC])",
    method: "Phân mảnh ngang dẫn xuất",
    note: "Join Filter: [PhieuChuyen].[MaPC] = [ChiTietPhieuChuyen].[MaPC]",
  },
  {
    table: "PhieuBaoHanh",
    master: "Toàn bộ",
    sites: "Theo nơi tiếp nhận ([MaCN_TiepNhan])",
    method: "Phân mảnh ngang nguyên thủy",
    note: "Tiếp nhận bảo hành tại bất kỳ chi nhánh nào trong hệ thống",
  },
]

const SYNC_TABLE_META: Array<{
  name: string
  mode: "Nhân bản toàn phần" | "Phân mảnh ngang" | "Dẫn xuất (JOIN)"
}> = [
  { name: "ChiNhanh", mode: "Nhân bản toàn phần" },
  { name: "SanPham", mode: "Nhân bản toàn phần" },
  { name: "KhachHang", mode: "Nhân bản toàn phần" },
  { name: "NhanVien", mode: "Phân mảnh ngang" },
  { name: "TonKho", mode: "Phân mảnh ngang" },
  { name: "DienThoai", mode: "Phân mảnh ngang" },
  { name: "HoaDon", mode: "Phân mảnh ngang" },
  { name: "ChiTietHoaDon", mode: "Dẫn xuất (JOIN)" },
  { name: "PhieuBaoHanh", mode: "Phân mảnh ngang" },
  { name: "PhieuChuyen", mode: "Phân mảnh ngang" },
  { name: "ChiTietPhieuChuyen", mode: "Dẫn xuất (JOIN)" },
]

export function PhanTanDongBoView({
  checkedAt,
  tongOnline,
  tongServer,
  tongDatabase,
  tongError,
  publications,
  chiNhanhList,
  tonKhoAll,
  nhanVienAll,
  hoaDonAll,
  chiTietHDAll,
  tongBranchCounts,
  branchSnapshots,
}: ReplicationAndFragmentationPayload) {
  const router = useRouter()
  const { notify } = useNotify()
  const [fragTable, setFragTable] = React.useState("TonKho")
  const [busyKey, setBusyKey] = React.useState<string | null>(null)
  const [, startTransition] = React.useTransition()

  const onlineBranchCount = branchSnapshots.filter((b) => b.online).length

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

  function handleTriggerMergeJob(branch?: BranchCode) {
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">
              Cấu hình Phân mảnh, Nhân bản & Đồng bộ 4 Site
            </h2>
            <Badge variant="default">
              {onlineBranchCount}/3 Site con Online
            </Badge>
            <Badge variant={tongOnline ? "secondary" : "outline"}>
              Tổng: {tongOnline ? "Online" : "Offline"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Điều phối và đối chiếu trực tiếp giữa{" "}
            <code className="font-mono">QLCHDT_TONG</code> và 3 chi nhánh Q1,
            Q7, TD ({formatDateTime(checkedAt)}).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            onClick={handleReconcileAll}
            disabled={busyKey !== null}
          >
            <RefreshCwIcon
              className={busyKey === "ALL" ? "size-4 animate-spin" : "size-4"}
            />
            Đối chiếu 4 Site ngay
          </Button>
          {tongOnline && (
            <Button
              variant="outline"
              onClick={() => handleTriggerMergeJob()}
              disabled={busyKey !== null}
            >
              <PlayIcon className="size-4" />
              Kích hoạt Merge Job
            </Button>
          )}
        </div>
      </div>

      {/* Live Topology Banner */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card size="sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ServerIcon className="size-4 text-primary" />
                <CardTitle className="text-sm">Máy Chủ Tổng</CardTitle>
              </div>
              <Badge variant={tongOnline ? "default" : "destructive"}>
                {tongOnline ? "Online" : "Offline"}
              </Badge>
            </div>
            <CardDescription className="truncate font-mono text-[11px]">
              {tongServer} / {tongDatabase}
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
                      Site {cfg.code} ({cfg.shortName})
                    </CardTitle>
                  </div>
                  <Badge
                    variant={snap.online ? "default" : "destructive"}
                    className={snap.online ? cfg.accent.solidBadge : ""}
                  >
                    {snap.online ? `${snap.latencyMs}ms` : "Offline"}
                  </Badge>
                </div>
                <CardDescription className="truncate font-mono text-[11px]">
                  {snap.serverInstance} / {snap.database}
                </CardDescription>
              </CardHeader>
            </Card>
          )
        })}
      </div>

      {!tongOnline && (
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <WifiOffIcon className="text-amber-600" />
          <AlertTitle>
            Máy chủ Tổng ({tongServer}) hiện không kết nối được — đang hiển thị dữ
            liệu trực tiếp từ 3 Site con
          </AlertTitle>
          <AlertDescription>
            {tongError || "ETIMEOUT"}. Dữ liệu phân mảnh của Q1, Q7 và TD bên
            dưới vẫn đang được truy vấn trực tiếp từ từng SQL Server chi nhánh.
          </AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="two-way-sync">
        <TabsList className="flex-wrap">
          <TabsTrigger value="two-way-sync">
            <ArrowLeftRightIcon className="size-3.5" />
            1. Trạng thái & Đối chiếu 4 Site
          </TabsTrigger>
          <TabsTrigger value="fragmentation">
            <SplitIcon className="size-3.5" />
            2. Kết quả Phân mảnh theo Chi nhánh
          </TabsTrigger>
          <TabsTrigger value="replication">
            <CopyCheckIcon className="size-3.5" />
            3. Ma trận Nhân bản & Phân mảnh
          </TabsTrigger>
          <TabsTrigger value="publications">
            <FolderGit2Icon className="size-3.5" />
            4. Publication & Subscription ({publications.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1 (DEFAULT): LIVE 4-SITE SYNC & RECONCILIATION */}
        <TabsContent value="two-way-sync" className="mt-4 space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            {branchSnapshots.map((snap) => {
              const cfg = BRANCH_CONFIGS[snap.branch]
              const tongCounts = tongBranchCounts?.[snap.branch] ?? null
              const diffTables = tongCounts
                ? SYNC_TABLE_META.filter(
                    (t) =>
                      Number(snap.counts[t.name] ?? 0) !==
                      Number(tongCounts[t.name] ?? 0)
                  )
                : []
              const totalLocalRows = SYNC_TABLE_META.reduce(
                (s, t) => s + Number(snap.counts[t.name] ?? 0),
                0
              )

              return (
                <Card
                  key={snap.branch}
                  size="sm"
                  className={cfg.accent.heroBorder}
                >
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <Badge className={cn("font-mono", cfg.accent.solidBadge)}>
                        QLCHDT_{cfg.code}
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
                            Khớp Tổng
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="gap-1 border-amber-500/40 text-amber-600 dark:text-amber-400"
                          >
                            <AlertTriangleIcon className="size-3" />
                            Lệch {diffTables.length} bảng
                          </Badge>
                        )
                      ) : (
                        <Badge variant="outline" className={cfg.accent.softBadge}>
                          Online ({snap.latencyMs}ms)
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="mt-1">{cfg.title}</CardTitle>
                    <CardDescription className="font-mono text-xs">
                      {snap.serverInstance} • {snap.database}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-3 text-xs">
                    <div className="space-y-1 rounded-lg border bg-background/80 p-2.5">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Quyền SQL:</span>
                        <span className="font-medium">
                          {snap.canWrite
                            ? "CRUD đầy đủ"
                            : snap.online
                              ? "Chỉ đọc"
                              : "Ngoại tuyến"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          Tổng bản ghi cục bộ:
                        </span>
                        <span className="font-mono font-semibold">
                          {totalLocalRows} dòng
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          Lần đồng bộ Merge:
                        </span>
                        <span className="font-mono">
                          {snap.subscription?.lastSyncDate
                            ? formatDateTime(snap.subscription.lastSyncDate)
                            : tongOnline
                              ? "Chưa ghi nhận"
                              : "Tổng Offline"}
                        </span>
                      </div>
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
                        Đối chiếu {cfg.code}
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
                        title={`Mở trang quản trị ${cfg.shortName}`}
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

          {/* 4-Site 11-Table Matrix */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>
                    Bảng Đối chiếu Trực tiếp 11 Bảng qua 3 Site Con
                  </CardTitle>
                  <CardDescription>
                    So sánh số bản ghi thực tế đang có tại{" "}
                    <code className="font-mono">Q1</code>,{" "}
                    <code className="font-mono">Q7</code>,{" "}
                    <code className="font-mono">TD</code>
                    {tongOnline
                      ? " với từng phân mảnh tương ứng trên QLCHDT_TONG."
                      : " (chế độ đọc trực tiếp từ 3 site con khi Tổng offline)."}
                  </CardDescription>
                </div>
                <CardAction>
                  <Badge variant="secondary">
                    {tongOnline ? "4 Nodes Live" : "3 Branch Nodes Live"}
                  </Badge>
                </CardAction>
              </div>
            </CardHeader>
            <CardContent>
              <div className="rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tên bảng</TableHead>
                      <TableHead>Phân loại</TableHead>
                      {branchSnapshots.map((snap) => {
                        const cfg = BRANCH_CONFIGS[snap.branch]
                        return (
                          <TableHead
                            key={snap.branch}
                            className={cn("text-right font-semibold", cfg.accent.text)}
                          >
                            Site {cfg.code}
                            {tongOnline ? " (vs Tổng)" : ""}
                          </TableHead>
                        )
                      })}
                      <TableHead className="text-right">Trạng thái</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {SYNC_TABLE_META.map((tbl) => {
                      const hasAnyDiff = branchSnapshots.some((snap) => {
                        const tongCnt = tongBranchCounts?.[snap.branch]?.[tbl.name]
                        if (tongCnt === undefined || !snap.online) return false
                        return Number(snap.counts[tbl.name] ?? 0) !== Number(tongCnt)
                      })

                      return (
                        <TableRow key={tbl.name}>
                          <TableCell className="font-mono text-xs font-semibold">
                            {tbl.name}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{tbl.mode}</Badge>
                          </TableCell>
                          {branchSnapshots.map((snap) => {
                            const localCnt = snap.online
                              ? Number(snap.counts[tbl.name] ?? 0)
                              : null
                            const tongCnt = tongBranchCounts?.[snap.branch]?.[tbl.name]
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
                                    {diff !== null && (
                                      <span
                                        className={
                                          diff === 0
                                            ? "text-[11px] text-emerald-600 dark:text-emerald-400"
                                            : "text-[11px] font-semibold text-amber-600 dark:text-amber-400"
                                        }
                                      >
                                        ({diff === 0 ? "khớp" : diff > 0 ? `+${diff}` : diff})
                                      </span>
                                    )}
                                  </div>
                                )}
                              </TableCell>
                            )
                          })}
                          <TableCell className="text-right">
                            {!tongOnline ? (
                              <Badge variant="outline">Chờ Tổng Online</Badge>
                            ) : hasAnyDiff ? (
                              <Badge
                                variant="outline"
                                className="border-amber-500/40 text-amber-600 dark:text-amber-400"
                              >
                                Chênh lệch
                              </Badge>
                            ) : (
                              <Badge className="bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/15 dark:text-emerald-400">
                                Khớp 100%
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

        {/* TAB 2: FRAGMENTATION VIEW BY BRANCH */}
        <TabsContent value="fragmentation" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <CardTitle>
                    Dữ liệu Phân mảnh Thực tế trên 3 Site Chi nhánh (Q1 • Q7 • TD)
                  </CardTitle>
                  <CardDescription>
                    Chọn bảng để xem điều kiện lọc{" "}
                    <code className="font-mono">Add Filter</code> /{" "}
                    <code className="font-mono">Add Join Filter</code> và bản ghi
                    tương ứng tại mỗi cửa hàng
                  </CardDescription>
                </div>
                <Select
                  value={fragTable}
                  onValueChange={(v) => setFragTable(v ?? "TonKho")}
                >
                  <SelectTrigger className="w-60">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TonKho">
                      TonKho (Phân mảnh ngang)
                    </SelectItem>
                    <SelectItem value="NhanVien">
                      NhanVien (Phân mảnh ngang)
                    </SelectItem>
                    <SelectItem value="HoaDon">
                      HoaDon (Phân mảnh ngang)
                    </SelectItem>
                    <SelectItem value="ChiTietHoaDon">
                      ChiTietHoaDon (Dẫn xuất Join)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border bg-muted/50 p-3.5 font-mono text-xs leading-relaxed">
                {fragTable !== "ChiTietHoaDon" ? (
                  <>
                    <p className="text-muted-foreground">
                      -- Điều kiện phân mảnh ngang nguyên thủy bảng {fragTable} theo
                      MaCN:
                    </p>
                    {chiNhanhList.map((cn) => (
                      <p key={cn.MaCN}>
                        SELECT * FROM dbo.{fragTable} WHERE MaCN = &apos;{cn.MaCN}
                        &apos;;{" "}
                        <span className="text-muted-foreground">
                          -- Phân mảnh cho {cn.TenCN}
                        </span>
                      </p>
                    ))}
                  </>
                ) : (
                  <>
                    <p className="text-muted-foreground">
                      -- Phân mảnh ngang dẫn xuất (Add Join to Extend Selected
                      Filter từ HoaDon):
                    </p>
                    {chiNhanhList.map((cn) => (
                      <p key={cn.MaCN}>
                        SELECT ct.* FROM dbo.ChiTietHoaDon ct INNER JOIN dbo.HoaDon
                        hd ON hd.MaHD = ct.MaHD WHERE hd.MaCN = &apos;{cn.MaCN}
                        &apos;;
                      </p>
                    ))}
                  </>
                )}
              </div>

              <div className="grid gap-4 lg:grid-cols-3">
                {chiNhanhList.map((cn) => {
                  const code = cn.MaCN as BranchCode
                  const cfg = BRANCH_CONFIGS[code]
                  const snap = branchSnapshots.find((s) => s.branch === code)

                  return (
                    <Card
                      key={cn.MaCN}
                      size="sm"
                      className={cfg ? cfg.accent.heroBorder : "border-primary/20"}
                    >
                      <CardHeader className="border-b bg-muted/20">
                        <div className="flex items-center justify-between gap-2">
                          <CardTitle className="text-sm">{cn.TenCN}</CardTitle>
                          <Badge
                            className={classNames(
                              "font-mono",
                              cfg ? cfg.accent.solidBadge : ""
                            )}
                          >
                            MaCN = &apos;{cn.MaCN}&apos;
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <CardDescription className="font-mono text-[11px]">
                            Publication: QLCHDT_{cn.MaCN} •{" "}
                            {snap?.online ? "Online" : "Offline"}
                          </CardDescription>
                          {cfg && (
                            <Button
                              variant="ghost"
                              size="xs"
                              render={<Link href={cfg.basePath} />}
                              nativeButton={false}
                            >
                              Mở site
                              <ArrowUpRightIcon className="size-3" />
                            </Button>
                          )}
                        </div>
                      </CardHeader>
                      <CardContent className="pt-2">
                        {fragTable === "TonKho" && (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>MaSP</TableHead>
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

                        {fragTable === "NhanVien" && (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>MaNV</TableHead>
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

                        {fragTable === "HoaDon" && (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>MaHD</TableHead>
                                <TableHead>MaKH</TableHead>
                                <TableHead>MaNV</TableHead>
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

                        {fragTable === "ChiTietHoaDon" && (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>MaHD</TableHead>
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
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: REPLICATION MATRIX */}
        <TabsContent value="replication" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>
                Ma trận Phân loại Nhân bản & Phân mảnh trên CSDL QLCHDT_TONG
              </CardTitle>
              <CardDescription>
                Quy định bảng nào được nhân bản đầy đủ xuống cả 3 chi nhánh và
                bảng nào phân mảnh theo điều kiện
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Bảng vật lý</TableHead>
                    <TableHead>Máy chủ tổng</TableHead>
                    <TableHead>3 Site chi nhánh</TableHead>
                    <TableHead>Phương pháp phân phối</TableHead>
                    <TableHead>Ghi chú nghiệp vụ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {REPLICATION_MATRIX.map((row) => (
                    <TableRow key={row.table}>
                      <TableCell className="font-mono font-semibold">
                        {row.table}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{row.master}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {row.sites}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            row.method.includes("Nhân bản")
                              ? "default"
                              : row.method.includes("dẫn xuất")
                                ? "secondary"
                                : "outline"
                          }
                        >
                          {row.method}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {row.note}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: PUBLICATION & SUBSCRIPTION */}
        <TabsContent value="publications" className="mt-4 space-y-4">
          {publications.length === 0 ? (
            <Alert>
              <AlertTriangleIcon />
              <AlertTitle>
                {tongOnline
                  ? "Chưa đọc được metadata sysmergepublications"
                  : "Máy chủ Tổng (QLCHDT_TONG) đang ngoại tuyến"}
              </AlertTitle>
              <AlertDescription>
                Metadata của các Merge Publication (`QLCHDT_Q1`, `QLCHDT_Q7`,
                `QLCHDT_TD`) được đọc trực tiếp từ <code className="font-mono">QLCHDT_TONG</code>. Hãy bật lại kết nối Máy chủ Tổng rồi bấm &quot;Đối chiếu 4 Site ngay&quot;.
              </AlertDescription>
            </Alert>
          ) : (
            <div className="grid gap-4 lg:grid-cols-3">
              {publications.map((pub) => {
                const expectedCode = pub.pubName.replace(
                  "QLCHDT_",
                  ""
                ) as BranchCode
                const cfg = BRANCH_CONFIGS[expectedCode]
                return (
                  <Card
                    key={pub.pubId}
                    size="sm"
                    className={cfg ? cfg.accent.heroBorder : ""}
                  >
                    <CardHeader className="border-b bg-muted/25">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ServerIcon
                            className={cn(
                              "size-4",
                              cfg ? cfg.accent.text : "text-primary"
                            )}
                          />
                          <CardTitle className="font-mono">
                            {pub.pubName}
                          </CardTitle>
                        </div>
                        <Badge className={cfg ? cfg.accent.solidBadge : ""}>
                          Merge Pub
                        </Badge>
                      </div>
                      <CardDescription className="truncate font-mono text-[11px]">
                        Publisher: {pub.publisher} ({pub.publisherDb})
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-3 text-xs">
                      <div>
                        <p className="mb-1.5 font-semibold text-muted-foreground uppercase">
                          Subscribers đã đăng ký
                        </p>
                        {pub.subscriptions.length === 0 ? (
                          <p className="text-muted-foreground">
                            Chưa có Subscriber ngoài máy chủ tổng.
                          </p>
                        ) : (
                          pub.subscriptions.map((s) => (
                            <div
                              key={s.subscriberServer}
                              className="rounded-lg border bg-muted/30 p-2"
                            >
                              <div className="flex items-center justify-between font-mono font-medium">
                                <span>{s.subscriberServer}</span>
                                <Badge variant="secondary">
                                  {s.subscriberDb}
                                </Badge>
                              </div>
                              <p className="mt-1 text-[11px] text-muted-foreground">
                                Đồng bộ gần nhất:{" "}
                                <strong className="text-foreground">
                                  {formatDateTime(s.lastSyncDate)}
                                </strong>
                              </p>
                            </div>
                          ))
                        )}
                      </div>

                      <div>
                        <p className="mb-1.5 font-semibold text-muted-foreground uppercase">
                          Articles & Row Filters ({pub.articles.length})
                        </p>
                        <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
                          {pub.articles.map((art) => {
                            const hasFilterMismatch =
                              art.filterClause &&
                              art.articleName === "NhanVien" &&
                              art.filterClause.includes("[MaNV]") &&
                              expectedCode.length === 2
                            return (
                              <div
                                key={art.articleName}
                                className="flex items-center justify-between gap-2 rounded-md border bg-background px-2 py-1"
                              >
                                <span className="font-mono font-medium">
                                  {art.articleName}
                                </span>
                                {art.filterClause ? (
                                  <span
                                    className={
                                      hasFilterMismatch
                                        ? "inline-flex items-center gap-1 font-mono text-[11px] text-amber-600 dark:text-amber-400"
                                        : "font-mono text-[11px] text-primary"
                                    }
                                    title={
                                      hasFilterMismatch
                                        ? "Lưu ý: Filter đang lọc theo [MaNV] thay vì [MaCN] trên SQL Server!"
                                        : undefined
                                    }
                                  >
                                    {hasFilterMismatch && (
                                      <AlertTriangleIcon className="size-3" />
                                    )}
                                    {art.filterClause}
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-muted-foreground">
                                    Nhân bản toàn bộ
                                  </span>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      </div>

                      {pub.joinFilters.length > 0 && (
                        <div>
                          <p className="mb-1 font-semibold text-muted-foreground uppercase">
                            Join Filters (Dẫn xuất)
                          </p>
                          {pub.joinFilters.map((jf) => (
                            <div
                              key={jf.filterName}
                              className="rounded-md border bg-muted/40 px-2 py-1 font-mono text-[11px]"
                            >
                              {jf.joinFilterClause}
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
