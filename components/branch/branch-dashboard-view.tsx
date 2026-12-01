import Link from "next/link"
import {
  ArrowLeftRightIcon,
  BoxesIcon,
  PackageCheckIcon,
  ReceiptTextIcon,
  ShoppingCartIcon,
  StoreIcon,
  TrendingUpIcon,
  UsersIcon,
  WrenchIcon,
} from "lucide-react"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import type { ConnectionHealth } from "@/lib/queries"
import type { ChiNhanh, HoaDonSummary, TonKhoItem } from "@/lib/types"
import { formatDateTime, formatNumber, formatVND } from "@/lib/format"
import { cn } from "@/lib/utils"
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

export function BranchDashboardView({
  branch,
  health,
  branchInfo,
  stats,
  tonKhoList,
  recentInvoices,
}: {
  branch: BranchCode
  health: ConnectionHealth
  branchInfo: ChiNhanh
  stats: {
    doanhThu: number
    soHoaDon: number
    soMayBan: number
    tongTonKho: number
    imeiTrongKho: number
    imeiDaBan: number
    soNhanVien: number
    soKhachHangCN: number
    soKhachHangToanChuoi: number
    baoHanhDangXuLy: number
    soPhieuChuyen: number
  }
  tonKhoList: TonKhoItem[]
  recentInvoices: HoaDonSummary[]
}) {
  const cfg = BRANCH_CONFIGS[branch]

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div
        className={cn(
          "flex flex-col justify-between gap-4 rounded-2xl border p-5 ring-1 ring-foreground/5 sm:flex-row sm:items-center",
          cfg.accent.heroBorder
        )}
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={cfg.accent.solidBadge}>
              <StoreIcon className="mr-1 size-3" />
              Chi nhánh {cfg.shortName} ({cfg.code}) • Subscriber
            </Badge>
            <Badge variant="outline" className="font-mono">
              {health.serverInstance} / {health.database}
            </Badge>
          </div>
          <h2 className="text-xl font-semibold tracking-tight">
            {branchInfo.TenCN}
          </h2>
          <p className="text-xs text-muted-foreground">
            {branchInfo.DiaChi}
            {branchInfo.SoDienThoai ? ` • SĐT: ${branchInfo.SoDienThoai}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            className={cfg.accent.solidButton}
            render={<Link href={`${cfg.basePath}/ban-hang`} />}
            nativeButton={false}
          >
            <ShoppingCartIcon className="size-4" />
            Bán hàng (POS)
          </Button>
          <Button
            variant="outline"
            render={<Link href={`${cfg.basePath}/kho-imei`} />}
            nativeButton={false}
          >
            <PackageCheckIcon className="size-4" />
            Kho & Chuyển kho
          </Button>
          <Button
            variant="outline"
            render={<Link href={`${cfg.basePath}/dong-bo`} />}
            nativeButton={false}
          >
            <ArrowLeftRightIcon className="size-4" />
            Đối chiếu Tổng
          </Button>
        </div>
      </div>

      {!health.connected && (
        <Alert variant="destructive">
          <AlertTitle>Mất kết nối SQL Server {cfg.shortName}</AlertTitle>
          <AlertDescription>{health.error}</AlertDescription>
        </Alert>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Doanh thu Chi nhánh {cfg.code}</span>
              <TrendingUpIcon className={cn("size-4", cfg.accent.text)} />
            </CardDescription>
            <CardTitle className={cn("font-mono text-2xl", cfg.accent.text)}>
              {formatVND(stats.doanhThu)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {formatNumber(stats.soHoaDon)} hóa đơn •{" "}
            {formatNumber(stats.soMayBan)} máy đã bán
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Tồn kho & IMEI khả dụng</span>
              <BoxesIcon className={cn("size-4", cfg.accent.text)} />
            </CardDescription>
            <CardTitle className="font-mono text-2xl">
              {formatNumber(stats.imeiTrongKho)} máy
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            TonKho: {formatNumber(stats.tongTonKho)} • Đã bán:{" "}
            {formatNumber(stats.imeiDaBan)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Phiếu Bảo hành & Chuyển kho</span>
              <WrenchIcon className="size-4 text-amber-600" />
            </CardDescription>
            <CardTitle className="font-mono text-2xl">
              {formatNumber(stats.baoHanhDangXuLy)} đang xử lý
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {formatNumber(stats.soPhieuChuyen)} phiếu chuyển kho đi{" "}
            {cfg.otherBranchesLabel}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Nhân sự {cfg.code} & Khách hàng</span>
              <UsersIcon className={cn("size-4", cfg.accent.text)} />
            </CardDescription>
            <CardTitle className="font-mono text-2xl">
              {formatNumber(stats.soNhanVien)} nhân viên
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {formatNumber(stats.soKhachHangCN)} KH tạo tại {cfg.code} (
            {formatNumber(stats.soKhachHangToanChuoi)} toàn chuỗi)
          </CardContent>
        </Card>
      </div>

      {/* Stock + Recent Transactions */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">
                Tồn kho tại {cfg.shortName}
              </CardTitle>
              <CardDescription>
                Dữ liệu thực từ{" "}
                <code className="font-mono">
                  {cfg.databaseLabel}.dbo.TonKho
                </code>
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              render={<Link href={`${cfg.basePath}/kho-imei`} />}
              nativeButton={false}
            >
              Chi tiết kho
            </Button>
          </CardHeader>
          <CardContent>
            <div className="rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sản phẩm</TableHead>
                    <TableHead className="text-right">Giá bán</TableHead>
                    <TableHead className="text-right">Tồn kho</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tonKhoList.map((item) => (
                    <TableRow key={item.MaSP}>
                      <TableCell>
                        <p className="text-sm font-medium">{item.TenSP}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {item.MaSP}
                        </p>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {formatVND(item.GiaBan)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge
                          variant={item.SoLuong <= 1 ? "outline" : "secondary"}
                          className="font-mono"
                        >
                          {item.SoLuong}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ReceiptTextIcon className={cn("size-4", cfg.accent.text)} />
                Hóa đơn gần nhất tại {cfg.shortName}
              </CardTitle>
              <CardDescription>
                Mới nhất từ <code className="font-mono">HoaDon</code> tại{" "}
                {cfg.code}
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              render={<Link href={`${cfg.basePath}/ban-hang`} />}
              nativeButton={false}
            >
              Mở quầy POS
            </Button>
          </CardHeader>
          <CardContent>
            <div className="rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã HĐ</TableHead>
                    <TableHead>Khách hàng</TableHead>
                    <TableHead>Ngày lập</TableHead>
                    <TableHead className="text-right">Tổng tiền</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentInvoices.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="py-6 text-center text-sm text-muted-foreground"
                      >
                        Chưa có hóa đơn nào.
                      </TableCell>
                    </TableRow>
                  ) : (
                    recentInvoices.map((hd) => (
                      <TableRow key={hd.MaHD}>
                        <TableCell className="font-mono text-xs font-semibold">
                          {hd.MaHD}
                        </TableCell>
                        <TableCell className="text-sm">{hd.TenKH}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(hd.NgayLap)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold">
                          {formatVND(hd.TongTien)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
