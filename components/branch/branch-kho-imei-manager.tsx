"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeftRightIcon,
  BoxesIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SmartphoneIcon,
  Trash2Icon,
  WifiOffIcon,
} from "lucide-react"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import type {
  ChiNhanh,
  DienThoaiIMEI,
  NhanVien,
  PhieuChuyenItem,
  SanPham,
  TonKhoItem,
} from "@/lib/types"
import { formatDate, formatDateTime, formatVND } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  createBranchPhieuChuyenAction,
  deleteBranchDienThoaiAction,
  importBranchDienThoaiAction,
  updateBranchTonKhoAction,
} from "@/app/actions/branch-actions"
import { useNotify } from "@/components/notify-provider"
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogHeader,
  FormField,
  FormSection,
} from "@/components/form-section"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"

export function BranchKhoImeiManager({
  branch,
  tonKhoList,
  imeis,
  phieuChuyenList,
  sanPhamList,
  staff,
  branches,
  tongOnline,
  tonKhoKhacCN,
}: {
  branch: BranchCode
  tonKhoList: TonKhoItem[]
  imeis: DienThoaiIMEI[]
  phieuChuyenList: PhieuChuyenItem[]
  sanPhamList: SanPham[]
  staff: NhanVien[]
  branches: ChiNhanh[]
  tongOnline: boolean
  tonKhoKhacCN: TonKhoItem[]
}) {
  const cfg = BRANCH_CONFIGS[branch]
  const router = useRouter()
  const { notify } = useNotify()
  const [isPending, startTransition] = React.useTransition()

  const [imeiSearch, setImeiSearch] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState("ALL")

  const [importOpen, setImportOpen] = React.useState(false)
  const [importForm, setImportForm] = React.useState({
    MaSP: sanPhamList[0]?.MaSP || "",
    imeiText: "",
  })

  const [stockOpen, setStockOpen] = React.useState(false)
  const [stockForm, setStockForm] = React.useState({
    MaSP: sanPhamList[0]?.MaSP || "",
    SoLuong: 0,
  })

  const [transferOpen, setTransferOpen] = React.useState(false)
  const targetBranches = React.useMemo(
    () => branches.filter((b) => b.MaCN !== branch),
    [branches, branch]
  )
  const [transferForm, setTransferForm] = React.useState({
    MaCN_Den: targetBranches[0]?.MaCN || (branch === "TD" ? "Q1" : "TD"),
    MaNV: staff[0]?.MaNV || "",
    selectedImeis: [] as string[],
  })

  const availableImeis = React.useMemo(
    () => imeis.filter((i) => i.TrangThai === "TRONG_KHO"),
    [imeis]
  )

  const filteredImeis = React.useMemo(() => {
    const q = imeiSearch.trim().toLowerCase()
    return imeis.filter((i) => {
      if (statusFilter !== "ALL" && i.TrangThai !== statusFilter) return false
      if (!q) return true
      return (
        i.IMEI.toLowerCase().includes(q) ||
        i.TenSP.toLowerCase().includes(q) ||
        i.MaSP.toLowerCase().includes(q)
      )
    })
  }, [imeis, imeiSearch, statusFilter])

  function handleImportImeis(e: React.FormEvent) {
    e.preventDefault()
    const list = importForm.imeiText
      .split(/[\n,; ]+/)
      .map((s) => s.trim())
      .filter(Boolean)

    startTransition(async () => {
      const res = await importBranchDienThoaiAction(branch, {
        MaSP: importForm.MaSP,
        imeis: list,
      })
      if (res.ok) {
        setImportOpen(false)
        setImportForm((p) => ({ ...p, imeiText: "" }))
        notify({
          title: "Nhập kho thành công",
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Lỗi nhập IMEI",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  function handleUpdateStock(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const res = await updateBranchTonKhoAction(branch, stockForm)
      if (res.ok) {
        setStockOpen(false)
        notify({
          title: "Đã cập nhật tồn kho",
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Lỗi cập nhật tồn kho",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  function handleDeleteImei(imei: string) {
    startTransition(async () => {
      const res = await deleteBranchDienThoaiAction(branch, { IMEI: imei })
      if (res.ok) {
        notify({
          title: "Đã xóa IMEI",
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Không thể xóa IMEI",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  function handleTransfer(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const res = await createBranchPhieuChuyenAction(branch, {
        MaCN_Den: transferForm.MaCN_Den,
        MaNV: transferForm.MaNV,
        imeis: transferForm.selectedImeis,
      })
      if (res.ok) {
        setTransferOpen(false)
        setTransferForm((p) => ({ ...p, selectedImeis: [] }))
        notify({
          title: "Lập phiếu chuyển kho thành công",
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Lỗi chuyển kho",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  const chosenImportSp = sanPhamList.find((s) => s.MaSP === importForm.MaSP)
  const chosenStockSp = sanPhamList.find((s) => s.MaSP === stockForm.MaSP)
  const chosenTransferBranch = targetBranches.find(
    (b) => b.MaCN === transferForm.MaCN_Den
  )
  const chosenTransferStaff = staff.find((s) => s.MaNV === transferForm.MaNV)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => setImportOpen(true)}
            className={cfg.accent.solidButton}
          >
            <PlusIcon className="size-4" />
            Nhập IMEI mới vào kho {cfg.code}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              const firstSp = tonKhoList[0] || sanPhamList[0]
              setStockForm({
                MaSP: firstSp?.MaSP || "",
                SoLuong:
                  tonKhoList.find((t) => t.MaSP === firstSp?.MaSP)?.SoLuong ?? 0,
              })
              setStockOpen(true)
            }}
          >
            <PencilIcon className="size-4" />
            Điều chỉnh Tồn kho {cfg.code}
          </Button>
          <Button
            variant="outline"
            onClick={() => setTransferOpen(true)}
            disabled={availableImeis.length === 0}
          >
            <ArrowLeftRightIcon className="size-4" />
            Điều chuyển đi {cfg.otherBranchesLabel}
          </Button>
        </div>
      </div>

      <Tabs defaultValue="imei" className="space-y-4">
        <TabsList>
          <TabsTrigger value="imei" className="gap-1.5">
            <SmartphoneIcon className="size-3.5" />
            Danh sách IMEI ({imeis.length})
          </TabsTrigger>
          <TabsTrigger value="tonkho" className="gap-1.5">
            <BoxesIcon className="size-3.5" />
            Tồn kho {cfg.shortName} ({tonKhoList.length})
          </TabsTrigger>
          <TabsTrigger value="chuyen" className="gap-1.5">
            <ArrowLeftRightIcon className="size-3.5" />
            Phiếu chuyển kho ({phieuChuyenList.length})
          </TabsTrigger>
          <TabsTrigger value="other" className="gap-1.5">
            Tra cứu kho {cfg.otherBranchesLabel}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="imei">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    Quản lý từng số IMEI tại Kho {cfg.shortName}
                  </CardTitle>
                  <CardDescription>
                    Hỗ trợ nhập lô IMEI mới hoặc xóa IMEI nhập nhầm (chỉ xóa khi{" "}
                    <code className="font-mono">TRONG_KHO</code>).
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <div className="relative w-60">
                    <SearchIcon className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={imeiSearch}
                      onChange={(e) => setImeiSearch(e.target.value)}
                      placeholder="Tìm IMEI, sản phẩm..."
                      className="pl-9"
                    />
                  </div>
                  <Select
                    value={statusFilter}
                    onValueChange={(v) => {
                      if (v !== null) setStatusFilter(v)
                    }}
                  >
                    <SelectTrigger className="w-40">
                      <SelectValue>
                        {statusFilter === "ALL"
                          ? "Tất cả trạng thái"
                          : statusFilter}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                      <SelectItem value="TRONG_KHO">TRONG_KHO</SelectItem>
                      <SelectItem value="DA_BAN">DA_BAN</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>IMEI</TableHead>
                      <TableHead>Sản phẩm</TableHead>
                      <TableHead>Ngày nhập</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead>Hóa đơn</TableHead>
                      <TableHead className="text-right">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredImeis.map((dt) => (
                      <TableRow key={dt.IMEI}>
                        <TableCell className="font-mono text-xs font-medium">
                          {dt.IMEI}
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium">{dt.TenSP}</p>
                          <p className="text-xs text-muted-foreground">
                            {dt.MaSP} • {formatVND(dt.GiaBan)}
                          </p>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDate(dt.NgayNhap)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              dt.TrangThai === "TRONG_KHO"
                                ? "default"
                                : "secondary"
                            }
                            className={
                              dt.TrangThai === "TRONG_KHO"
                                ? cfg.accent.solidBadge
                                : ""
                            }
                          >
                            {dt.TrangThai}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {dt.MaHD || "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          {dt.TrangThai === "TRONG_KHO" ? (
                            <Button
                              variant="ghost"
                              size="xs"
                              className="text-destructive hover:text-destructive"
                              disabled={isPending}
                              onClick={() => handleDeleteImei(dt.IMEI)}
                            >
                              <Trash2Icon className="size-3.5" />
                              Xóa
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Đã bán
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tonkho">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Số lượng Tồn kho theo Sản phẩm (MaCN = &apos;{cfg.code}&apos;)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mã SP</TableHead>
                      <TableHead>Sản phẩm</TableHead>
                      <TableHead className="text-right">Giá niêm yết</TableHead>
                      <TableHead className="text-right">
                        Tồn kho {cfg.code}
                      </TableHead>
                      <TableHead className="text-right">Sửa</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tonKhoList.map((tk) => (
                      <TableRow key={tk.MaSP}>
                        <TableCell className="font-mono text-xs font-medium">
                          {tk.MaSP}
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium">{tk.TenSP}</p>
                          <p className="text-xs text-muted-foreground">
                            {tk.HangSX}
                            {tk.DungLuong ? ` • ${tk.DungLuong}` : ""}
                            {tk.MauSac ? ` • ${tk.MauSac}` : ""}
                          </p>
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {formatVND(tk.GiaBan)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge
                            variant={tk.SoLuong <= 1 ? "outline" : "secondary"}
                            className="font-mono"
                          >
                            {tk.SoLuong} máy
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => {
                              setStockForm({
                                MaSP: tk.MaSP,
                                SoLuong: tk.SoLuong,
                              })
                              setStockOpen(true)
                            }}
                          >
                            <PencilIcon className="size-3.5" />
                            Sửa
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

        <TabsContent value="chuyen">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Lịch sử Phiếu chuyển kho xuất từ {cfg.shortName}
              </CardTitle>
              <CardDescription>
                Khi chuyển máy sang {cfg.otherBranchesLabel}, hệ thống ghi{" "}
                <code className="font-mono">
                  PhieuChuyen ({cfg.prefixes.pc}xxxxxx)
                </code>
                , cập nhật <code className="font-mono">DienThoai.MaCN</code> sang
                chi nhánh nhận và giảm tồn kho {cfg.code}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {phieuChuyenList.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Chưa có phiếu chuyển kho nào từ {cfg.shortName}.
                </p>
              ) : (
                <div className="rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Mã Phiếu</TableHead>
                        <TableHead>Tuyến điều chuyển</TableHead>
                        <TableHead>Nhân viên</TableHead>
                        <TableHead>Ngày chuyển</TableHead>
                        <TableHead>IMEI đã chuyển</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {phieuChuyenList.map((pc) => (
                        <TableRow key={pc.MaPC}>
                          <TableCell className="font-mono text-xs font-semibold">
                            {pc.MaPC}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="font-mono">
                              {pc.MaCN_Di} → {pc.MaCN_Den}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">
                            {pc.TenNV} ({pc.MaNV})
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatDateTime(pc.NgayChuyen)}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {(pc.DanhSachIMEI || []).map((x) => (
                                <Badge
                                  key={x.IMEI}
                                  variant="secondary"
                                  className="font-mono text-[11px]"
                                >
                                  {x.IMEI}
                                </Badge>
                              ))}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="other">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Tra cứu Tồn kho Chi nhánh {cfg.otherBranchesLabel} (từ Máy chủ
                Tổng)
              </CardTitle>
              <CardDescription>
                Dữ liệu kho chi nhánh khác không nằm trên mảnh cục bộ{" "}
                {cfg.shortName} mà được truy vấn trực tiếp từ{" "}
                <code className="font-mono">QLCHDT_TONG</code>.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!tongOnline ? (
                <Alert variant="destructive">
                  <WifiOffIcon />
                  <AlertTitle>Không kết nối được Máy chủ Tổng</AlertTitle>
                  <AlertDescription>
                    Chế độ offline tại {cfg.shortName} vẫn bán hàng và quản lý
                    kho cục bộ bình thường, nhưng không thể tra cứu tồn kho chi
                    nhánh khác lúc này.
                  </AlertDescription>
                </Alert>
              ) : (
                <div className="rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Chi nhánh</TableHead>
                        <TableHead>Mã SP</TableHead>
                        <TableHead>Sản phẩm</TableHead>
                        <TableHead className="text-right">Tồn kho</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {tonKhoKhacCN.map((row) => (
                        <TableRow key={`${row.MaCN}-${row.MaSP}`}>
                          <TableCell>
                            <Badge variant="outline">
                              {row.MaCN} • {row.TenCN}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {row.MaSP}
                          </TableCell>
                          <TableCell className="text-sm font-medium">
                            {row.TenSP}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold">
                            {row.SoLuong} máy
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog: Import IMEI */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
          <form onSubmit={handleImportImeis}>
            <FormDialogHeader>
              <DialogTitle>
                Nhập IMEI mới vào Kho {cfg.shortName}
              </DialogTitle>
              <DialogDescription>
                Mỗi IMEI gồm đúng 15 chữ số. Hệ thống sẽ thêm vào{" "}
                <code className="font-mono">DienThoai</code> và cộng dồn{" "}
                <code className="font-mono">TonKho</code>.
              </DialogDescription>
            </FormDialogHeader>
            <FormDialogBody>
              <FormSection title="Thông tin lô nhập" variant="muted">
                <FormField label="Sản phẩm">
                  <Select
                    value={importForm.MaSP}
                    onValueChange={(v) => {
                      if (v !== null) setImportForm((p) => ({ ...p, MaSP: v }))
                    }}
                  >
                    <SelectTrigger className="w-full bg-background">
                      <SelectValue>
                        {chosenImportSp
                          ? `${chosenImportSp.MaSP} — ${chosenImportSp.TenSP}`
                          : "Chọn sản phẩm"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {sanPhamList.map((sp) => (
                        <SelectItem key={sp.MaSP} value={sp.MaSP}>
                          {sp.MaSP} — {sp.TenSP} ({formatVND(sp.GiaBan)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField label="Danh sách IMEI (mỗi dòng 1 IMEI, 15 số)">
                  <Textarea
                    rows={4}
                    value={importForm.imeiText}
                    onChange={(e) =>
                      setImportForm((p) => ({ ...p, imeiText: e.target.value }))
                    }
                    placeholder={"356100000000901\n356100000000902"}
                    className="font-mono text-xs"
                    required
                  />
                </FormField>
              </FormSection>
            </FormDialogBody>
            <FormDialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setImportOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className={cfg.accent.solidButton}
                disabled={isPending}
              >
                <PlusIcon className="size-4" />
                Xác nhận Nhập kho
              </Button>
            </FormDialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Adjust Stock */}
      <Dialog open={stockOpen} onOpenChange={setStockOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
          <form onSubmit={handleUpdateStock}>
            <FormDialogHeader>
              <DialogTitle>Điều chỉnh Số lượng Tồn kho {cfg.code}</DialogTitle>
              <DialogDescription>
                Cập nhật bảng <code className="font-mono">TonKho</code> với{" "}
                <code className="font-mono">MaCN = &apos;{cfg.code}&apos;</code>.
              </DialogDescription>
            </FormDialogHeader>
            <FormDialogBody>
              <FormSection title="Số lượng tồn mới" variant="muted">
                <FormField label="Sản phẩm">
                  <Select
                    value={stockForm.MaSP}
                    onValueChange={(v) => {
                      if (v !== null) {
                        const existing = tonKhoList.find((t) => t.MaSP === v)
                        setStockForm({
                          MaSP: v,
                          SoLuong: existing?.SoLuong ?? 0,
                        })
                      }
                    }}
                  >
                    <SelectTrigger className="w-full bg-background">
                      <SelectValue>
                        {chosenStockSp
                          ? `${chosenStockSp.MaSP} — ${chosenStockSp.TenSP}`
                          : "Chọn sản phẩm"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {sanPhamList.map((sp) => (
                        <SelectItem key={sp.MaSP} value={sp.MaSP}>
                          {sp.MaSP} — {sp.TenSP}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField label="Số lượng tồn (máy)">
                  <Input
                    type="number"
                    min={0}
                    value={stockForm.SoLuong}
                    onChange={(e) =>
                      setStockForm((p) => ({
                        ...p,
                        SoLuong: parseInt(e.target.value || "0", 10),
                      }))
                    }
                    className="font-mono"
                    required
                  />
                </FormField>
              </FormSection>
            </FormDialogBody>
            <FormDialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setStockOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className={cfg.accent.solidButton}
                disabled={isPending}
              >
                Lưu Tồn kho
              </Button>
            </FormDialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Transfer Stock */}
      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-xl">
          <form onSubmit={handleTransfer}>
            <FormDialogHeader>
              <DialogTitle>
                Điều chuyển IMEI từ {cfg.shortName} đi Chi nhánh khác
              </DialogTitle>
              <DialogDescription>
                Tạo phiếu{" "}
                <code className="font-mono">{cfg.prefixes.pc}xxxxxx</code> và
                chuyển quyền sở hữu IMEI sang chi nhánh nhận.
              </DialogDescription>
            </FormDialogHeader>
            <FormDialogBody>
              <FormSection title="Tuyến điều chuyển" variant="muted">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Chi nhánh nhận">
                    <Select
                      value={transferForm.MaCN_Den}
                      onValueChange={(v) => {
                        if (v !== null)
                          setTransferForm((p) => ({ ...p, MaCN_Den: v }))
                      }}
                    >
                      <SelectTrigger className="w-full bg-background">
                        <SelectValue>
                          {chosenTransferBranch
                            ? `${chosenTransferBranch.MaCN} — ${chosenTransferBranch.TenCN}`
                            : "Chọn chi nhánh"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {targetBranches.map((b) => (
                          <SelectItem key={b.MaCN} value={b.MaCN}>
                            {b.MaCN} — {b.TenCN}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>

                  <FormField label="Nhân viên thực hiện">
                    <Select
                      value={transferForm.MaNV}
                      onValueChange={(v) => {
                        if (v !== null)
                          setTransferForm((p) => ({ ...p, MaNV: v }))
                      }}
                    >
                      <SelectTrigger className="w-full bg-background">
                        <SelectValue>
                          {chosenTransferStaff
                            ? `${chosenTransferStaff.MaNV} — ${chosenTransferStaff.HoTen}`
                            : "Chọn nhân viên"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {staff.map((nv) => (
                          <SelectItem key={nv.MaNV} value={nv.MaNV}>
                            {nv.MaNV} — {nv.HoTen}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>
              </FormSection>

              <FormSection
                title={`Chọn IMEI cần chuyển (${transferForm.selectedImeis.length} đã chọn)`}
                variant="accent"
              >
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {availableImeis.map((item) => {
                    const checked = transferForm.selectedImeis.includes(item.IMEI)
                    return (
                      <label
                        key={item.IMEI}
                        className="flex cursor-pointer items-center justify-between rounded-lg border bg-background px-3 py-2 text-xs hover:bg-muted/40"
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setTransferForm((p) => ({
                                ...p,
                                selectedImeis: checked
                                  ? p.selectedImeis.filter((x) => x !== item.IMEI)
                                  : [...p.selectedImeis, item.IMEI],
                              }))
                            }
                            className={cn("size-4", cfg.accent.checkbox)}
                          />
                          <div>
                            <p className="font-mono font-medium">{item.IMEI}</p>
                            <p className="text-muted-foreground">{item.TenSP}</p>
                          </div>
                        </div>
                        <Badge variant="outline">{item.MaSP}</Badge>
                      </label>
                    )
                  })}
                </div>
              </FormSection>
            </FormDialogBody>
            <FormDialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTransferOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className={cfg.accent.solidButton}
                disabled={isPending || transferForm.selectedImeis.length === 0}
              >
                <ArrowLeftRightIcon className="size-4" />
                Xác nhận Điều chuyển
              </Button>
            </FormDialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
