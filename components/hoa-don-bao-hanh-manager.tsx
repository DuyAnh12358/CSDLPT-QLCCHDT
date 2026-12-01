"use client"

import * as React from "react"
import {
  ReceiptTextIcon,
  ShieldCheckIcon,
  EyeIcon,
  SearchIcon,
  ArrowLeftRightIcon,
} from "lucide-react"
import type {
  ChiNhanh,
  HoaDonSummary,
  PhieuBaoHanhItem,
} from "@/lib/types"
import { formatDateTime, formatVND } from "@/lib/format"
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogHeader,
} from "@/components/form-section"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export function HoaDonBaoHanhManager({
  hoaDonList,
  baoHanhList,
  chiNhanhList,
}: {
  hoaDonList: HoaDonSummary[]
  baoHanhList: PhieuBaoHanhItem[]
  chiNhanhList: Pick<ChiNhanh, "MaCN" | "TenCN">[]
}) {
  const [branchFilter, setBranchFilter] = React.useState("ALL")
  const [search, setSearch] = React.useState("")
  const [selectedHD, setSelectedHD] = React.useState<HoaDonSummary | null>(null)

  const filteredHD = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return hoaDonList.filter((hd) => {
      if (branchFilter !== "ALL" && hd.MaCN !== branchFilter) return false
      if (!q) return true
      return (
        hd.MaHD.toLowerCase().includes(q) ||
        hd.TenKH.toLowerCase().includes(q) ||
        hd.SoDienThoaiKH.includes(q) ||
        (hd.ChiTiet || []).some((ct) => ct.IMEI.includes(q))
      )
    })
  }, [hoaDonList, branchFilter, search])

  const filteredBH = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return baoHanhList.filter((bh) => {
      if (branchFilter !== "ALL" && bh.MaCN_TiepNhan !== branchFilter)
        return false
      if (!q) return true
      return (
        bh.MaPBH.toLowerCase().includes(q) ||
        bh.IMEI.includes(q) ||
        bh.TenSP.toLowerCase().includes(q) ||
        (bh.TenKH || "").toLowerCase().includes(q)
      )
    })
  }, [baoHanhList, branchFilter, search])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">
          Hóa đơn Bán hàng & Bảo hành Liên chi nhánh
        </h2>
        <Badge variant="secondary" className="gap-1">
          <EyeIcon className="size-3" />
          Chỉ xem trên Máy chủ tổng
        </Badge>
      </div>

      {/* Filter bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border bg-card p-3.5 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-xs">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Tìm mã HĐ, mã BH, số IMEI, tên KH..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Chi nhánh:</span>
          <Select
            value={branchFilter}
            onValueChange={(v) => setBranchFilter(v ?? "ALL")}
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Tất cả 3 Site (Q1 + Q7 + TD)</SelectItem>
              {chiNhanhList.map((c) => (
                <SelectItem key={c.MaCN} value={c.MaCN}>
                  Site {c.MaCN} — {c.TenCN}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Tabs defaultValue="hoadon">
        <TabsList>
          <TabsTrigger value="hoadon">
            <ReceiptTextIcon className="size-3.5" />
            Hóa đơn bán hàng ({filteredHD.length})
          </TabsTrigger>
          <TabsTrigger value="baohanh">
            <ShieldCheckIcon className="size-3.5" />
            Phiếu bảo hành liên trạm ({filteredBH.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: HOA DON */}
        <TabsContent value="hoadon" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>
                Danh sách Hóa đơn trên CSDL Tổng (HoaDon & ChiTietHoaDon)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã HĐ</TableHead>
                    <TableHead>Site</TableHead>
                    <TableHead>Khách hàng</TableHead>
                    <TableHead>Nhân viên lập</TableHead>
                    <TableHead>Ngày lập</TableHead>
                    <TableHead className="text-center">Số máy</TableHead>
                    <TableHead className="text-right">Tổng tiền</TableHead>
                    <TableHead className="text-right">Chi tiết</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredHD.map((hd) => (
                    <TableRow key={hd.MaHD}>
                      <TableCell className="font-mono font-semibold">
                        {hd.MaHD}
                      </TableCell>
                      <TableCell>
                        <Badge variant="default" className="font-mono">
                          {hd.MaCN}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{hd.TenKH}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {hd.MaKH} • {hd.SoDienThoaiKH}
                        </p>
                      </TableCell>
                      <TableCell>
                        {hd.TenNV}{" "}
                        <span className="font-mono text-xs text-muted-foreground">
                          ({hd.MaNV})
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(hd.NgayLap)}
                      </TableCell>
                      <TableCell className="text-center font-mono">
                        {hd.SoLuongMay}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-primary">
                        {formatVND(hd.TongTien)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => setSelectedHD(hd)}
                        >
                          <EyeIcon className="size-3.5" />
                          Xem IMEI
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: BAO HANH LIEN CHI NHANH */}
        <TabsContent value="baohanh" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ArrowLeftRightIcon className="size-4 text-primary" />
                Theo dõi Bảo hành Liên chi nhánh (PhieuBaoHanh)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã PBH</TableHead>
                    <TableHead>Thiết bị & IMEI</TableHead>
                    <TableHead>Khách hàng</TableHead>
                    <TableHead>Luồng Bảo hành (Mua → Tiếp nhận)</TableHead>
                    <TableHead>Nhân viên tiếp nhận</TableHead>
                    <TableHead>Mô tả lỗi</TableHead>
                    <TableHead>Trạng thái</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBH.map((bh) => {
                    const isCross =
                      bh.MaCN_MuaGoc && bh.MaCN_MuaGoc !== bh.MaCN_TiepNhan
                    return (
                      <TableRow key={bh.MaPBH}>
                        <TableCell className="font-mono font-semibold">
                          {bh.MaPBH}
                        </TableCell>
                        <TableCell>
                          <p className="font-medium">{bh.TenSP}</p>
                          <p className="font-mono text-xs text-muted-foreground">
                            IMEI: {bh.IMEI}
                          </p>
                        </TableCell>
                        <TableCell>{bh.TenKH || "—"}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <Badge variant="outline" className="font-mono">
                              Mua: {bh.MaCN_MuaGoc || "?"}
                            </Badge>
                            <span>→</span>
                            <Badge variant="default" className="font-mono">
                              BH: {bh.MaCN_TiepNhan}
                            </Badge>
                            {isCross && (
                              <Badge variant="secondary">Chéo chi nhánh</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          {bh.TenNV_TiepNhan}{" "}
                          <span className="font-mono text-muted-foreground">
                            ({bh.MaNV_TiepNhan})
                          </span>
                        </TableCell>
                        <TableCell className="max-w-56">{bh.MoTaLoi}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{bh.TrangThai}</Badge>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Read-Only Invoice Detail Dialog */}
      <Dialog
        open={Boolean(selectedHD)}
        onOpenChange={(o) => !o && setSelectedHD(null)}
      >
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-xl">
          <FormDialogHeader>
            <DialogTitle>
              Chi tiết Hóa đơn {selectedHD?.MaHD} ({selectedHD?.TenCN})
            </DialogTitle>
            <DialogDescription>
              Khách hàng: {selectedHD?.TenKH} ({selectedHD?.SoDienThoaiKH}) • Nhân viên:{" "}
              {selectedHD?.TenNV}
            </DialogDescription>
          </FormDialogHeader>
          <FormDialogBody>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>IMEI</TableHead>
                  <TableHead>Sản phẩm</TableHead>
                  <TableHead>Phiên bản</TableHead>
                  <TableHead className="text-right">Đơn giá</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {selectedHD?.ChiTiet?.map((ct) => (
                  <TableRow key={ct.IMEI}>
                    <TableCell className="font-mono font-medium">
                      {ct.IMEI}
                    </TableCell>
                    <TableCell>{ct.TenSP}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {[ct.DungLuong, ct.MauSac].filter(Boolean).join(" • ")}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold">
                      {formatVND(ct.DonGia)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </FormDialogBody>
          <FormDialogFooter showCloseButton />
        </DialogContent>
      </Dialog>
    </div>
  )
}
