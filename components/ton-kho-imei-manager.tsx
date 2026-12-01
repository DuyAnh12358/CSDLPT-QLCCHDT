"use client"

import * as React from "react"
import {
  BoxesIcon,
  BarcodeIcon,
  ArrowRightLeftIcon,
  SearchIcon,
  SplitIcon,
  EyeIcon,
} from "lucide-react"
import type {
  ChiNhanh,
  DienThoaiIMEI,
  PhieuChuyenItem,
  TonKhoItem,
} from "@/lib/types"
import { formatDate, formatDateTime, formatVND } from "@/lib/format"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export function TonKhoIMEIManager({
  tonKhoList,
  imeiList,
  phieuChuyenList,
  chiNhanhList,
}: {
  tonKhoList: TonKhoItem[]
  imeiList: DienThoaiIMEI[]
  phieuChuyenList: PhieuChuyenItem[]
  chiNhanhList: Pick<ChiNhanh, "MaCN" | "TenCN">[]
}) {
  const [branchFilter, setBranchFilter] = React.useState("ALL")
  const [statusFilter, setStatusFilter] = React.useState("ALL")
  const [search, setSearch] = React.useState("")

  const filteredTonKho = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return tonKhoList.filter((t) => {
      if (branchFilter !== "ALL" && t.MaCN !== branchFilter) return false
      if (!q) return true
      return (
        t.MaSP.toLowerCase().includes(q) ||
        t.TenSP.toLowerCase().includes(q) ||
        t.HangSX.toLowerCase().includes(q)
      )
    })
  }, [tonKhoList, branchFilter, search])

  const filteredIMEI = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return imeiList.filter((i) => {
      if (branchFilter !== "ALL" && i.MaCN !== branchFilter) return false
      if (statusFilter !== "ALL" && i.TrangThai !== statusFilter) return false
      if (!q) return true
      return (
        i.IMEI.toLowerCase().includes(q) ||
        i.MaSP.toLowerCase().includes(q) ||
        i.TenSP.toLowerCase().includes(q) ||
        (i.MaHD || "").toLowerCase().includes(q)
      )
    })
  }, [imeiList, branchFilter, statusFilter, search])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">
          Tồn kho, Thiết bị IMEI & Điều chuyển
        </h2>
        <Badge variant="outline" className="gap-1">
          <SplitIcon className="size-3" />
          Phân mảnh ngang theo MaCN
        </Badge>
        <Badge variant="secondary" className="gap-1">
          <EyeIcon className="size-3" />
          Chỉ xem trên Máy chủ tổng
        </Badge>
      </div>

      {/* Global filter bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border bg-card p-3.5 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-xs">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Tìm IMEI (15 số), mã SP, tên máy..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Phân mảnh Site:</span>
          <Select
            value={branchFilter}
            onValueChange={(v) => setBranchFilter(v ?? "ALL")}
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Toàn hệ thống (Q1 + Q7 + TD)</SelectItem>
              {chiNhanhList.map((c) => (
                <SelectItem key={c.MaCN} value={c.MaCN}>
                  Site {c.MaCN} — {c.TenCN}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Tabs defaultValue="tonkho">
        <TabsList>
          <TabsTrigger value="tonkho">
            <BoxesIcon className="size-3.5" />
            Tồn kho theo Chi nhánh ({filteredTonKho.length})
          </TabsTrigger>
          <TabsTrigger value="imei">
            <BarcodeIcon className="size-3.5" />
            Tra cứu IMEI ({filteredIMEI.length})
          </TabsTrigger>
          <TabsTrigger value="chuyenkho">
            <ArrowRightLeftIcon className="size-3.5" />
            Điều chuyển liên trạm ({phieuChuyenList.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: TON KHO */}
        <TabsContent value="tonkho" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Bảng TonKho trên Máy chủ tổng</CardTitle>
              <CardDescription className="font-mono text-xs">
                {branchFilter === "ALL"
                  ? "SELECT * FROM dbo.TonKho ORDER BY MaCN, MaSP;"
                  : `SELECT * FROM dbo.TonKho WHERE MaCN = '${branchFilter}';`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Chi nhánh</TableHead>
                    <TableHead>Mã SP</TableHead>
                    <TableHead>Tên sản phẩm</TableHead>
                    <TableHead>Hãng / Phiên bản</TableHead>
                    <TableHead className="text-right">Giá niêm yết</TableHead>
                    <TableHead className="text-center">Số lượng tồn</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTonKho.map((tk) => (
                    <TableRow key={`${tk.MaCN}-${tk.MaSP}`}>
                      <TableCell>
                        <Badge variant="default" className="font-mono">
                          {tk.MaCN}
                        </Badge>{" "}
                        <span className="ml-1 text-xs text-muted-foreground">
                          {tk.TenCN}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono font-semibold">
                        {tk.MaSP}
                      </TableCell>
                      <TableCell className="font-medium">{tk.TenSP}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {[tk.HangSX, tk.DungLuong, tk.MauSac]
                          .filter(Boolean)
                          .join(" • ")}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {formatVND(tk.GiaBan)}
                      </TableCell>
                      <TableCell className="text-center font-mono">
                        <Badge
                          variant={
                            tk.SoLuong === 0
                              ? "destructive"
                              : tk.SoLuong <= 2
                                ? "outline"
                                : "secondary"
                          }
                        >
                          {tk.SoLuong} máy
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: DIEN THOAI / IMEI */}
        <TabsContent value="imei" className="mt-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <CardTitle>
                  Tra cứu Thiết bị IMEI Toàn hệ thống (DienThoai)
                </CardTitle>
                <Select
                  value={statusFilter}
                  onValueChange={(v) => setStatusFilter(v ?? "ALL")}
                >
                  <SelectTrigger className="w-44">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Mọi trạng thái</SelectItem>
                    <SelectItem value="TRONG_KHO">TRONG_KHO</SelectItem>
                    <SelectItem value="DA_BAN">DA_BAN</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Số IMEI (PK)</TableHead>
                    <TableHead>Sản phẩm</TableHead>
                    <TableHead>Site hiện tại</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead>Ngày nhập</TableHead>
                    <TableHead>Hóa đơn / Bảo hành</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredIMEI.map((item) => (
                    <TableRow key={item.IMEI}>
                      <TableCell className="font-mono font-semibold">
                        {item.IMEI}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{item.TenSP}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.MaSP} • {item.DungLuong} • {item.MauSac}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono">
                          {item.MaCN}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            item.TrangThai === "TRONG_KHO"
                              ? "secondary"
                              : "default"
                          }
                        >
                          {item.TrangThai}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDate(item.NgayNhap)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {item.MaHD ? (
                          <span className="font-mono">
                            HĐ: {item.MaHD} ({item.MaCN_Ban})
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Chưa bán</span>
                        )}
                        {item.SoLanBaoHanh ? (
                          <Badge variant="destructive" className="ml-1.5">
                            {item.SoLanBaoHanh} lần BH
                          </Badge>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: PHIEU CHUYEN */}
        <TabsContent value="chuyenkho" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>
                Phiếu chuyển hàng giữa Chi nhánh (PhieuChuyen)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã phiếu</TableHead>
                    <TableHead>Chi nhánh xuất</TableHead>
                    <TableHead>Chi nhánh nhận</TableHead>
                    <TableHead>Nhân viên lập</TableHead>
                    <TableHead>Thời gian chuyển</TableHead>
                    <TableHead>Danh sách IMEI điều chuyển</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {phieuChuyenList.map((pc) => (
                    <TableRow key={pc.MaPC}>
                      <TableCell className="font-mono font-semibold">
                        {pc.MaPC}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono">
                          {pc.MaCN_Di}
                        </Badge>{" "}
                        <span className="text-xs">{pc.TenCN_Di}</span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="default" className="font-mono">
                          {pc.MaCN_Den}
                        </Badge>{" "}
                        <span className="text-xs">{pc.TenCN_Den}</span>
                      </TableCell>
                      <TableCell>
                        {pc.TenNV}{" "}
                        <span className="font-mono text-xs text-muted-foreground">
                          ({pc.MaNV})
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(pc.NgayChuyen)}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {pc.DanhSachIMEI?.map((d) => (
                            <Badge
                              key={d.IMEI}
                              variant="secondary"
                              className="font-mono"
                            >
                              {d.IMEI} ({d.TenSP})
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
