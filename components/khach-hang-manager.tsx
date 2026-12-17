"use client"

import * as React from "react"
import { HistoryIcon, SearchIcon } from "lucide-react"
import type { ChiNhanh, KhachHang, LichSuMuaHangResult } from "@/lib/types"
import { formatDateTime, formatVND } from "@/lib/format"
import { queryTongCustomerHistoryAction } from "@/app/actions/distributed-query-actions"
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogHeader,
} from "@/components/form-section"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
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
  const [historyOpen, setHistoryOpen] = React.useState(false)
  const [historyTarget, setHistoryTarget] = React.useState<KhachHang | null>(
    null
  )
  const [historyData, setHistoryData] =
    React.useState<LichSuMuaHangResult | null>(null)
  const [isPending, startTransition] = React.useTransition()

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

  function handleViewHistory(kh: KhachHang) {
    setHistoryTarget(kh)
    setHistoryData(null)
    setHistoryOpen(true)
    startTransition(async () => {
      const res = await queryTongCustomerHistoryAction(kh.MaKH)
      setHistoryData(res)
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">Danh bạ Khách hàng Toàn chuỗi</h2>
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
                <TableHead>Chi nhánh đăng ký</TableHead>
                <TableHead>Ngày tạo</TableHead>
                <TableHead className="text-center">Đơn mua</TableHead>
                <TableHead className="text-right">Tổng chi tiêu</TableHead>
                <TableHead className="text-right">Lịch sử</TableHead>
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
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => handleViewHistory(kh)}
                    >
                      <HistoryIcon className="size-3.5" />
                      Chi tiết
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <FormDialogHeader>
            <DialogTitle>
              Lịch sử mua hàng — {historyTarget?.HoTen} (
              <span className="font-mono">{historyTarget?.MaKH}</span>)
            </DialogTitle>
            <DialogDescription>
              Tổng hợp toàn bộ thiết bị khách đã mua tại các chi nhánh trên hệ
              thống.
            </DialogDescription>
          </FormDialogHeader>
          <FormDialogBody>
            {isPending && !historyData ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Đang tải lịch sử mua hàng...
              </p>
            ) : !historyData?.items.length ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Khách hàng này chưa phát sinh hóa đơn mua hàng nào.
              </p>
            ) : (
              <div className="space-y-4">
                {historyData.summary && (
                  <div className="grid grid-cols-3 gap-3 rounded-xl border bg-muted/30 p-3 text-center">
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Số máy đã mua
                      </p>
                      <p className="font-mono text-lg font-bold">
                        {historyData.summary.SoMayDaMua}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Số chi nhánh
                      </p>
                      <p className="font-mono text-lg font-bold">
                        {historyData.summary.SoCuaHangDaMua}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Tổng chi tiêu
                      </p>
                      <p className="font-mono text-lg font-bold text-primary">
                        {formatVND(historyData.summary.TongTien)}
                      </p>
                    </div>
                  </div>
                )}

                <div className="rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>CN Bán</TableHead>
                        <TableHead>Mã HĐ / Ngày lập</TableHead>
                        <TableHead>Thiết bị & IMEI</TableHead>
                        <TableHead className="text-right">Đơn giá</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {historyData.items.map((item, idx) => (
                        <TableRow key={`${item.MaHD}-${item.IMEI ?? idx}`}>
                          <TableCell>
                            <Badge variant="outline" className="font-mono">
                              {item.CuaHangBan}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <p className="font-mono text-xs font-semibold">
                              {item.MaHD}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatDateTime(item.NgayLap)}
                            </p>
                          </TableCell>
                          <TableCell>
                            <p className="text-sm font-medium">{item.TenSP}</p>
                            <p className="font-mono text-xs text-muted-foreground">
                              {item.IMEI}
                            </p>
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-primary">
                            {formatVND(item.DonGia)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </FormDialogBody>
          <FormDialogFooter>
            <Button variant="outline" onClick={() => setHistoryOpen(false)}>
              Đóng
            </Button>
          </FormDialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
