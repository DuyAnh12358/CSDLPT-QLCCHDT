import Link from "next/link"
import {
  TrendingUpIcon,
  BoxesIcon,
  SmartphoneIcon,
  ShieldCheckIcon,
  ArrowRightIcon,
  Building2Icon,
  NetworkIcon,
  InfoIcon,
  ArrowLeftRightIcon,
} from "lucide-react"
import { getConnectionHealth, getDashboardData } from "@/lib/queries"
import { formatDateTime, formatNumber, formatVND } from "@/lib/format"
import { TongRevenueFilterCard } from "@/components/tong-revenue-filter"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export const dynamic = "force-dynamic"

export default async function OverviewPage() {
  const [data, health] = await Promise.all([
    getDashboardData(),
    getConnectionHealth(),
  ])

  const maxBranchRev = Math.max(
    1,
    ...data.branches.map((b) => b.DoanhThu)
  )

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border bg-card p-5 ring-1 ring-foreground/5 sm:flex-row sm:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">Trụ sở chính • Quản trị toàn chuỗi</Badge>
          </div>
          <h2 className="text-xl font-semibold tracking-tight">
            Tổng quan Hệ thống CellphoneX
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" render={<Link href="/san-pham" />} nativeButton={false}>
            <SmartphoneIcon className="size-4" />
            Danh mục sản phẩm
          </Button>
          <Button render={<Link href="/phan-tan-dong-bo" />} nativeButton={false}>
            <NetworkIcon className="size-4" />
            Trạng thái & Đồng bộ
          </Button>
        </div>
      </div>

      {/* Read-only warning */}
      {health.connected && !health.canWrite && (
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <InfoIcon className="text-amber-600 dark:text-amber-400" />
          <AlertTitle>Tài khoản hiện đang ở chế độ chỉ xem</AlertTitle>
          <AlertDescription>
            Vui lòng liên hệ bộ phận quản trị hệ thống để được cấp quyền chỉnh
            sửa dữ liệu.
          </AlertDescription>
        </Alert>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card size="sm">
          <CardHeader>
            <CardDescription>Tổng doanh thu chuỗi</CardDescription>
            <CardTitle className="text-2xl font-bold tracking-tight text-primary">
              {formatVND(data.kpis.totalRevenue)}
            </CardTitle>
            <CardAction>
              <div className="rounded-lg bg-primary/10 p-2 text-primary">
                <TrendingUpIcon className="size-4" />
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            <strong className="text-foreground">{data.kpis.totalInvoices}</strong> hóa đơn •{" "}
            <strong className="text-foreground">{data.kpis.totalSold}</strong> máy đã bán
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription>Tổng tồn kho hệ thống</CardDescription>
            <CardTitle className="text-2xl font-bold tracking-tight">
              {formatNumber(data.kpis.totalStock)} máy
            </CardTitle>
            <CardAction>
              <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
                <BoxesIcon className="size-4" />
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            <strong className="text-foreground">{data.branches.length}</strong> chi nhánh •{" "}
            <strong className="text-foreground">{data.kpis.soSanPham}</strong> sản phẩm
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription>Thiết bị IMEI</CardDescription>
            <CardTitle className="text-2xl font-bold tracking-tight">
              {formatNumber(data.kpis.totalIMEI)} IMEI
            </CardTitle>
            <CardAction>
              <div className="rounded-lg bg-blue-500/10 p-2 text-blue-600 dark:text-blue-400">
                <SmartphoneIcon className="size-4" />
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Trong kho:{" "}
            <strong className="text-emerald-600 dark:text-emerald-400">
              {data.kpis.imeiTrongKho}
            </strong>{" "}
            • Đã bán:{" "}
            <strong className="text-foreground">{data.kpis.imeiDaBan}</strong>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription>Bảo hành & Điều chuyển</CardDescription>
            <CardTitle className="text-2xl font-bold tracking-tight">
              {data.kpis.soPhieuBH} BH • {data.kpis.soPhieuChuyen} PC
            </CardTitle>
            <CardAction>
              <div className="rounded-lg bg-amber-500/10 p-2 text-amber-600 dark:text-amber-400">
                <ShieldCheckIcon className="size-4" />
              </div>
            </CardAction>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            <strong className="text-foreground">{data.kpis.soKhachHang}</strong> khách hàng •{" "}
            <strong className="text-foreground">{data.kpis.soNhanVien}</strong> nhân sự
          </CardContent>
        </Card>
      </div>

      {/* Chức năng 6: So sánh doanh thu & chỉ số giữa 3 chi nhánh */}
      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2Icon className="size-4 text-primary" />
              So sánh Doanh thu & Hoạt động 3 Chi nhánh
            </CardTitle>
            <CardAction>
              <Button variant="ghost" size="xs" render={<Link href="/chi-nhanh" />} nativeButton={false}>
                Chi tiết
                <ArrowRightIcon className="size-3" />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.branches.map((b) => {
              const pct =
                data.kpis.totalRevenue > 0
                  ? Math.round((b.DoanhThu / data.kpis.totalRevenue) * 100)
                  : 0
              const widthPct = Math.max(6, Math.round((b.DoanhThu / maxBranchRev) * 100))
              return (
                <div
                  key={b.MaCN}
                  className="space-y-2 rounded-xl border bg-muted/25 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="default" className="font-mono">
                        {b.MaCN}
                      </Badge>
                      <span className="font-medium">{b.TenCN}</span>
                      <span className="text-xs text-muted-foreground">
                        • {b.DiaChi}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-semibold text-primary">
                        {formatVND(b.DoanhThu)}
                      </span>
                      <span className="ml-1.5 text-xs text-muted-foreground">
                        ({pct}%)
                      </span>
                    </div>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                    <span>
                      Hóa đơn: <strong className="text-foreground">{b.SoHoaDon}</strong>
                    </span>
                    <span>
                      Máy đã bán: <strong className="text-foreground">{b.SoMayBan}</strong>
                    </span>
                    <span>
                      Tồn kho hiện tại:{" "}
                      <strong className="text-foreground">{b.TongTonKho} máy</strong>
                    </span>
                    <span>
                      Nhân sự: <strong className="text-foreground">{b.SoNhanVien} NV</strong>
                    </span>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>

        {/* Bảo hành liên chi nhánh & Hóa đơn gần nhất */}
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ArrowLeftRightIcon className="size-4 text-primary" />
              Bảo hành Liên chi nhánh
            </CardTitle>
            <CardAction>
              <Button
                variant="ghost"
                size="xs"
                render={<Link href="/hoa-don-bao-hanh" />}
                nativeButton={false}
              >
                Xem tất cả
                <ArrowRightIcon className="size-3" />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.recentWarranties.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Chưa có phiếu bảo hành nào trên hệ thống.
              </p>
            ) : (
              data.recentWarranties.map((w) => {
                const isCrossSite =
                  w.MaCN_Mua && w.MaCN_Mua !== w.MaCN_TiepNhan
                return (
                  <div
                    key={w.MaPBH}
                    className="space-y-2 rounded-xl border bg-muted/20 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold">
                          {w.MaPBH}
                        </span>
                        {isCrossSite && (
                          <Badge variant="secondary">Liên chi nhánh</Badge>
                        )}
                      </div>
                      <Badge variant="outline">{w.TrangThai}</Badge>
                    </div>
                    <p className="text-sm font-medium">
                      {w.TenSP}{" "}
                      <span className="font-mono text-xs text-muted-foreground">
                        (IMEI: {w.IMEI})
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Lỗi: <span className="text-foreground">{w.MoTaLoi}</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-background px-2.5 py-1.5 text-xs">
                      <span>
                        Mua tại:{" "}
                        <strong className="font-mono text-primary">
                          {w.MaCN_Mua || "—"}
                        </strong>{" "}
                        ({w.TenCN_Mua || "Chưa rõ"})
                      </span>
                      <span>→</span>
                      <span>
                        Bảo hành tại:{" "}
                        <strong className="font-mono text-amber-600 dark:text-amber-400">
                          {w.MaCN_TiepNhan}
                        </strong>{" "}
                        ({w.TenCN_TiepNhan})
                      </span>
                    </div>
                  </div>
                )
              })
            )}

            <div className="pt-2">
              <p className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                Hóa đơn gần nhất
              </p>
              <div className="space-y-1.5">
                {data.recentInvoices.slice(0, 3).map((inv) => (
                  <div
                    key={inv.MaHD}
                    className="flex items-center justify-between rounded-lg border bg-background px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-medium">{inv.MaHD}</span>
                      <span className="ml-1.5 text-muted-foreground">
                        • {inv.TenKH} ({inv.MaCN})
                      </span>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDateTime(inv.NgayLap)}
                      </p>
                    </div>
                    <span className="font-semibold text-primary">
                      {formatVND(inv.TongTien)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Đối chiếu doanh thu theo kỳ (lọc ngày/năm trên QLCHDT_TONG) */}
      <TongRevenueFilterCard />

      {/* Bảng tổng hợp tồn kho toàn hệ thống */}
      <Card>
        <CardHeader>
          <CardTitle>Tồn kho Toàn hệ thống theo Chi nhánh</CardTitle>
          <CardAction>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/ton-kho-imei" />}
              nativeButton={false}
            >
              Quản lý Tồn kho & IMEI
              <ArrowRightIcon className="size-3" />
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mã SP</TableHead>
                <TableHead>Tên sản phẩm</TableHead>
                <TableHead>Hãng</TableHead>
                <TableHead className="text-right">Giá niêm yết</TableHead>
                {data.branches.map((b) => (
                  <TableHead key={b.MaCN} className="text-center">
                    CN {b.MaCN}
                  </TableHead>
                ))}
                <TableHead className="text-right">Tổng chuỗi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.stockMatrix.map((item) => (
                <TableRow key={item.MaSP}>
                  <TableCell className="font-mono font-medium">
                    {item.MaSP}
                  </TableCell>
                  <TableCell className="font-medium">{item.TenSP}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{item.HangSX}</Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {formatVND(item.GiaBan)}
                  </TableCell>
                  {data.branches.map((b) => {
                    const qty = item.byBranch[b.MaCN] ?? 0
                    return (
                      <TableCell key={b.MaCN} className="text-center font-mono">
                        <Badge
                          variant={
                            qty === 0
                              ? "destructive"
                              : qty <= 2
                                ? "outline"
                                : "secondary"
                          }
                        >
                          {qty}
                        </Badge>
                      </TableCell>
                    )
                  })}
                  <TableCell className="text-right font-mono font-semibold">
                    {item.total}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
