"use client"

import * as React from "react"
import {
  SearchIcon,
  CopyCheckIcon,
  EyeIcon,
} from "lucide-react"
import type { ChiNhanh, KhachHang } from "@/lib/types"
import { formatDateTime, formatVND } from "@/lib/format"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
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

export function KhachHangManager({
  khachHangList,
  chiNhanhList,
}: {
  khachHangList: KhachHang[]
  chiNhanhList: Pick<ChiNhanh, "MaCN" | "TenCN">[]
}) {
  const [search, setSearch] = React.useState("")
  const [cnFilter, setCnFilter] = React.useState("ALL")

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return khachHangList.filter((k) => {
      if (cnFilter !== "ALL" && k.MaCN_Tao !== cnFilter) return false
      if (!q) return true
      return (
        k.MaKH.toLowerCase().includes(q) ||
        k.HoTen.toLowerCase().includes(q) ||
        k.SoDienThoai.includes(q) ||
        (k.DiaChi || "").toLowerCase().includes(q)
      )
    })
  }, [khachHangList, search, cnFilter])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">
          Khách hàng Toàn chuỗi (KhachHang)
        </h2>
        <Badge variant="secondary" className="gap-1">
          <CopyCheckIcon className="size-3" />
          Nhân bản giữa các Site
        </Badge>
        <Badge variant="outline" className="gap-1">
          <EyeIcon className="size-3" />
          Chỉ xem trên Máy chủ tổng
        </Badge>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-xs">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Tìm mã KH, họ tên, SĐT..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Nơi đăng ký:</span>
              <Select
                value={cnFilter}
                onValueChange={(v) => setCnFilter(v ?? "ALL")}
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Tất cả chi nhánh</SelectItem>
                  {chiNhanhList.map((c) => (
                    <SelectItem key={c.MaCN} value={c.MaCN}>
                      {c.MaCN} — {c.TenCN}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mã KH</TableHead>
                <TableHead>Họ và tên</TableHead>
                <TableHead>Số điện thoại</TableHead>
                <TableHead>Địa chỉ</TableHead>
                <TableHead>Site tạo</TableHead>
                <TableHead>Ngày tạo</TableHead>
                <TableHead className="text-center">Đơn mua</TableHead>
                <TableHead className="text-right">Tổng chi tiêu</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((kh) => (
                <TableRow key={kh.MaKH}>
                  <TableCell className="font-mono font-semibold">
                    {kh.MaKH}
                  </TableCell>
                  <TableCell className="font-medium">{kh.HoTen}</TableCell>
                  <TableCell className="font-mono">{kh.SoDienThoai}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {kh.DiaChi || "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-mono">
                      {kh.MaCN_Tao}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(kh.NgayTao)}
                  </TableCell>
                  <TableCell className="text-center font-mono">
                    {kh.SoHoaDon}
                  </TableCell>
                  <TableCell className="text-right font-mono font-medium text-primary">
                    {formatVND(kh.TongChiTieu)}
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
