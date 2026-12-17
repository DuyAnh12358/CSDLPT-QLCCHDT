"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  CheckCircle2Icon,
  EyeIcon,
  LockIcon,
  PlusIcon,
  ReceiptTextIcon,
  SearchIcon,
  ShoppingCartIcon,
  SmartphoneIcon,
  UserPlusIcon,
} from "lucide-react"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import type {
  DienThoaiIMEI,
  HoaDonSummary,
  KhachHang,
  NhanVien,
} from "@/lib/types"
import { formatDateTime, formatVND } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  createBranchHoaDonAction,
  upsertBranchKhachHangAction,
} from "@/app/actions/branch-actions"
import { useNotify } from "@/components/notify-provider"
import { useRole } from "@/components/role-provider"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogHeader,
  FormField,
  FormSection,
} from "@/components/form-section"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export function BranchBanHangManager({
  branch,
  availableImeis,
  customers,
  staff,
  invoices,
}: {
  branch: BranchCode
  availableImeis: DienThoaiIMEI[]
  customers: KhachHang[]
  staff: NhanVien[]
  invoices: HoaDonSummary[]
}) {
  const cfg = BRANCH_CONFIGS[branch]
  const router = useRouter()
  const { notify } = useNotify()
  const { can, deniedReason } = useRole()
  const [isPending, startTransition] = React.useTransition()

  const canSell = can("sell")
  const canCreateCust = can("createCustomer")

  const [selectedStaff, setSelectedStaff] = React.useState(staff[0]?.MaNV || "")
  const [selectedCustomer, setSelectedCustomer] = React.useState(
    customers[0]?.MaKH || ""
  )
  const [selectedImeis, setSelectedImeis] = React.useState<string[]>([])
  const [imeiSearch, setImeiSearch] = React.useState("")
  const [invoiceSearch, setInvoiceSearch] = React.useState("")
  const [detailInvoice, setDetailInvoice] =
    React.useState<HoaDonSummary | null>(null)

  const [newCustOpen, setNewCustOpen] = React.useState(false)
  const [custForm, setCustForm] = React.useState({
    HoTen: "",
    SoDienThoai: "",
    DiaChi: "",
  })

  const filteredImeis = React.useMemo(() => {
    const q = imeiSearch.trim().toLowerCase()
    if (!q) return availableImeis
    return availableImeis.filter(
      (i) =>
        i.IMEI.toLowerCase().includes(q) ||
        i.TenSP.toLowerCase().includes(q) ||
        i.MaSP.toLowerCase().includes(q) ||
        i.HangSX.toLowerCase().includes(q)
    )
  }, [availableImeis, imeiSearch])

  const selectedDevices = React.useMemo(
    () => availableImeis.filter((i) => selectedImeis.includes(i.IMEI)),
    [availableImeis, selectedImeis]
  )

  const totalAmount = React.useMemo(
    () => selectedDevices.reduce((sum, item) => sum + item.GiaBan, 0),
    [selectedDevices]
  )

  const filteredInvoices = React.useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase()
    if (!q) return invoices
    return invoices.filter(
      (hd) =>
        hd.MaHD.toLowerCase().includes(q) ||
        hd.TenKH.toLowerCase().includes(q) ||
        hd.SoDienThoaiKH.toLowerCase().includes(q) ||
        hd.TenNV.toLowerCase().includes(q)
    )
  }, [invoices, invoiceSearch])

  function toggleImei(imei: string) {
    setSelectedImeis((prev) =>
      prev.includes(imei) ? prev.filter((x) => x !== imei) : [...prev, imei]
    )
  }

  function handleCheckout() {
    if (!canSell) {
      notify({
        title: "Không có quyền lập hóa đơn",
        description: deniedReason("sell"),
        variant: "error",
      })
      return
    }
    if (!selectedCustomer || !selectedStaff || selectedImeis.length === 0) {
      notify({
        title: "Thiếu thông tin bán hàng",
        description:
          "Vui lòng chọn Khách hàng, Nhân viên và ít nhất 1 IMEI trong kho.",
        variant: "info",
      })
      return
    }

    startTransition(async () => {
      const res = await createBranchHoaDonAction(branch, {
        MaKH: selectedCustomer,
        MaNV: selectedStaff,
        imeis: selectedImeis,
      })
      if (res.ok) {
        setSelectedImeis([])
        notify({
          title: "Xuất hóa đơn thành công",
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Không thể lập hóa đơn",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  function handleCreateCustomer(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const res = await upsertBranchKhachHangAction(branch, {
        mode: "create",
        HoTen: custForm.HoTen,
        SoDienThoai: custForm.SoDienThoai,
        DiaChi: custForm.DiaChi,
      })
      if (res.ok) {
        if (res.maKH) setSelectedCustomer(res.maKH)
        setNewCustOpen(false)
        setCustForm({ HoTen: "", SoDienThoai: "", DiaChi: "" })
        notify({
          title: "Đã tạo khách hàng mới",
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Lỗi thêm khách hàng",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  const chosenCust = customers.find((c) => c.MaKH === selectedCustomer)
  const chosenStaff = staff.find((s) => s.MaNV === selectedStaff)

  return (
    <div className="space-y-6">
      <Tabs defaultValue="pos" className="space-y-4">
        <TabsList>
          <TabsTrigger value="pos" className="gap-1.5">
            <ShoppingCartIcon className="size-3.5" />
            Bán hàng tại quầy (POS)
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-1.5">
            <ReceiptTextIcon className="size-3.5" />
            Hóa đơn {cfg.shortName} ({invoices.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pos" className="space-y-4">
          {!canSell && (
            <Alert className="border-amber-500/40 bg-amber-500/5">
              <LockIcon className="text-amber-600" />
              <AlertTitle>Chế độ chỉ xem tại quầy bán hàng</AlertTitle>
              <AlertDescription>{deniedReason("sell")}</AlertDescription>
            </Alert>
          )}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Pick IMEIs */}
            <Card className="lg:col-span-7">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">
                      1. Chọn thiết bị tại Kho {cfg.shortName}
                    </CardTitle>
                    <CardDescription>
                      Danh sách các máy hiện có sẵn để bán tại cửa hàng.
                    </CardDescription>
                  </div>
                  <Badge variant="secondary">
                    {availableImeis.length} máy khả dụng
                  </Badge>
                </div>
                <div className="relative pt-2">
                  <SearchIcon className="absolute top-1/2 left-3 size-4 -translate-y-0.5 text-muted-foreground" />
                  <Input
                    value={imeiSearch}
                    onChange={(e) => setImeiSearch(e.target.value)}
                    placeholder="Tìm theo IMEI, Tên sản phẩm, Hãng..."
                    className="pl-9"
                  />
                </div>
              </CardHeader>
              <CardContent>
                <div className="rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">Chọn</TableHead>
                        <TableHead>IMEI</TableHead>
                        <TableHead>Sản phẩm</TableHead>
                        <TableHead className="text-right">Đơn giá</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredImeis.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={4}
                            className="py-8 text-center text-sm text-muted-foreground"
                          >
                            Không có IMEI phù hợp đang sẵn sàng trong kho{" "}
                            {cfg.code}.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredImeis.map((item) => {
                          const checked = selectedImeis.includes(item.IMEI)
                          return (
                            <TableRow
                              key={item.IMEI}
                              className="cursor-pointer"
                              onClick={() => toggleImei(item.IMEI)}
                            >
                              <TableCell>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleImei(item.IMEI)}
                                  onClick={(e) => e.stopPropagation()}
                                  className={cn("size-4", cfg.accent.checkbox)}
                                />
                              </TableCell>
                              <TableCell className="font-mono text-xs font-medium">
                                {item.IMEI}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <SmartphoneIcon className="size-3.5 text-muted-foreground" />
                                  <div>
                                    <p className="text-sm font-medium">
                                      {item.TenSP}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      {item.HangSX}
                                      {item.DungLuong
                                        ? ` • ${item.DungLuong}`
                                        : ""}
                                      {item.MauSac ? ` • ${item.MauSac}` : ""}
                                    </p>
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell className="text-right font-mono text-sm font-semibold">
                                {formatVND(item.GiaBan)}
                              </TableCell>
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            {/* Checkout Panel */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="text-base">
                  2. Thông tin Hóa đơn & Thanh toán
                </CardTitle>
                <CardDescription>
                  Chọn nhân viên, khách hàng và kiểm tra thiết bị trước khi xuất
                  hóa đơn.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormSection
                  title="Thông tin giao dịch"
                  variant="muted"
                  className="p-4"
                >
                  <FormField label={`Nhân viên lập hóa đơn (${cfg.code})`}>
                    <Select
                      value={selectedStaff}
                      onValueChange={(v) => {
                        if (v !== null) setSelectedStaff(v)
                      }}
                    >
                      <SelectTrigger className="w-full bg-background">
                        <SelectValue placeholder="Chọn nhân viên">
                          {chosenStaff
                            ? `${chosenStaff.MaNV} — ${chosenStaff.HoTen}`
                            : "Chọn nhân viên"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {staff.map((nv) => (
                          <SelectItem key={nv.MaNV} value={nv.MaNV}>
                            {nv.MaNV} — {nv.HoTen} ({nv.ChucVu})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>

                  <FormField label="Khách hàng mua máy">
                    <div className="flex gap-2">
                      <Select
                        value={selectedCustomer}
                        onValueChange={(v) => {
                          if (v !== null) setSelectedCustomer(v)
                        }}
                      >
                        <SelectTrigger className="flex-1 bg-background">
                          <SelectValue placeholder="Chọn khách hàng">
                            {chosenCust
                              ? `${chosenCust.MaKH} — ${chosenCust.HoTen}`
                              : "Chọn khách hàng"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {customers.map((kh) => (
                            <SelectItem key={kh.MaKH} value={kh.MaKH}>
                              {kh.MaKH} — {kh.HoTen} ({kh.SoDienThoai})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={!canCreateCust}
                        title={
                          canCreateCust
                            ? "Thêm nhanh khách hàng mới"
                            : deniedReason("createCustomer")
                        }
                        onClick={() => setNewCustOpen(true)}
                      >
                        <UserPlusIcon className="size-4" />
                      </Button>
                    </div>
                  </FormField>
                </FormSection>

                <FormSection
                  title={`Giỏ hàng (${selectedDevices.length} máy)`}
                  variant="accent"
                  className="p-4"
                >
                  {selectedDevices.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Chưa chọn máy nào. Tích chọn IMEI ở danh sách bên trái.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedDevices.map((d) => (
                        <div
                          key={d.IMEI}
                          className="flex items-center justify-between rounded-lg border bg-background px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium">{d.TenSP}</p>
                            <p className="font-mono text-[11px] text-muted-foreground">
                              {d.IMEI}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold">
                              {formatVND(d.GiaBan)}
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => toggleImei(d.IMEI)}
                            >
                              Bỏ
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <Separator />

                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-muted-foreground">
                      Tổng thanh toán
                    </span>
                    <span
                      className={cn(
                        "font-mono text-xl font-bold",
                        cfg.accent.text
                      )}
                    >
                      {formatVND(totalAmount)}
                    </span>
                  </div>

                  <Button
                    type="button"
                    className={cn("w-full", cfg.accent.solidButton)}
                    disabled={!canSell || isPending || selectedDevices.length === 0}
                    onClick={handleCheckout}
                  >
                    <CheckCircle2Icon className="size-4" />
                    {isPending
                      ? "Đang xử lý giao dịch..."
                      : `Xuất Hóa đơn (${selectedDevices.length} máy)`}
                  </Button>
                </FormSection>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    Danh sách Hóa đơn đã phát hành tại {cfg.shortName}
                  </CardTitle>
                  <CardDescription>
                    Tra cứu toàn bộ hóa đơn bán hàng đã xuất tại chi nhánh.
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-72">
                  <SearchIcon className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={invoiceSearch}
                    onChange={(e) => setInvoiceSearch(e.target.value)}
                    placeholder="Tìm mã HD, khách hàng, SĐT..."
                    className="pl-9"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mã HĐ</TableHead>
                      <TableHead>Khách hàng</TableHead>
                      <TableHead>Nhân viên</TableHead>
                      <TableHead>Ngày lập</TableHead>
                      <TableHead className="text-right">Số máy</TableHead>
                      <TableHead className="text-right">Tổng tiền</TableHead>
                      <TableHead className="text-right">Chi tiết</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredInvoices.map((hd) => (
                      <TableRow key={hd.MaHD}>
                        <TableCell className="font-mono text-xs font-semibold">
                          {hd.MaHD}
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium">{hd.TenKH}</p>
                          <p className="font-mono text-xs text-muted-foreground">
                            {hd.MaKH} • {hd.SoDienThoaiKH}
                          </p>
                        </TableCell>
                        <TableCell className="text-sm">
                          {hd.TenNV}{" "}
                          <span className="font-mono text-xs text-muted-foreground">
                            ({hd.MaNV})
                          </span>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(hd.NgayLap)}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {hd.SoLuongMay}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold">
                          {formatVND(hd.TongTien)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => setDetailInvoice(hd)}
                          >
                            <EyeIcon className="size-3.5" />
                            Xem
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Quick Create Customer Dialog */}
      <Dialog open={newCustOpen} onOpenChange={setNewCustOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
          <form onSubmit={handleCreateCustomer}>
            <FormDialogHeader>
              <DialogTitle>Thêm nhanh Khách hàng mới</DialogTitle>
              <DialogDescription>
                Nhập thông tin khách hàng để áp dụng ngay cho hóa đơn hiện tại.
              </DialogDescription>
            </FormDialogHeader>
            <FormDialogBody>
              <FormSection title="Thông tin khách hàng" variant="muted">
                <FormField label="Họ và tên">
                  <Input
                    value={custForm.HoTen}
                    onChange={(e) =>
                      setCustForm((p) => ({ ...p, HoTen: e.target.value }))
                    }
                    placeholder="VD: Nguyễn Văn An"
                    required
                  />
                </FormField>
                <FormField label="Số điện thoại">
                  <Input
                    value={custForm.SoDienThoai}
                    onChange={(e) =>
                      setCustForm((p) => ({ ...p, SoDienThoai: e.target.value }))
                    }
                    placeholder="VD: 0909123456"
                    required
                  />
                </FormField>
                <FormField label="Địa chỉ">
                  <Input
                    value={custForm.DiaChi}
                    onChange={(e) =>
                      setCustForm((p) => ({ ...p, DiaChi: e.target.value }))
                    }
                    placeholder={`VD: ${cfg.shortName}, TP.HCM`}
                  />
                </FormField>
              </FormSection>
            </FormDialogBody>
            <FormDialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setNewCustOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className={cfg.accent.solidButton}
                disabled={isPending}
              >
                <PlusIcon className="size-4" />
                Lưu Khách hàng
              </Button>
            </FormDialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Invoice Details Dialog */}
      <Dialog
        open={!!detailInvoice}
        onOpenChange={(open) => {
          if (!open) setDetailInvoice(null)
        }}
      >
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-xl">
          <FormDialogHeader>
            <DialogTitle className="font-mono">
              Chi tiết Hóa đơn {detailInvoice?.MaHD}
            </DialogTitle>
            <DialogDescription>
              Khách hàng: {detailInvoice?.TenKH} • Nhân viên:{" "}
              {detailInvoice?.TenNV}
            </DialogDescription>
          </FormDialogHeader>
          <FormDialogBody>
            <div className="rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>IMEI</TableHead>
                    <TableHead>Sản phẩm</TableHead>
                    <TableHead className="text-right">Đơn giá</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(detailInvoice?.ChiTiet || []).map((ct) => (
                    <TableRow key={ct.IMEI}>
                      <TableCell className="font-mono text-xs">
                        {ct.IMEI}
                      </TableCell>
                      <TableCell>
                        <p className="text-sm font-medium">{ct.TenSP}</p>
                        <p className="text-xs text-muted-foreground">
                          {ct.HangSX}
                          {ct.DungLuong ? ` • ${ct.DungLuong}` : ""}
                          {ct.MauSac ? ` • ${ct.MauSac}` : ""}
                        </p>
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold">
                        {formatVND(ct.DonGia)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center justify-between rounded-xl border bg-muted/30 px-4 py-3">
              <span className="text-sm font-medium">Tổng cộng hóa đơn</span>
              <span className="font-mono text-lg font-bold">
                {formatVND(detailInvoice?.TongTien)}
              </span>
            </div>
          </FormDialogBody>
          <FormDialogFooter>
            <Button variant="outline" onClick={() => setDetailInvoice(null)}>
              Đóng
            </Button>
          </FormDialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
