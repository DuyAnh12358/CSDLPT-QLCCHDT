"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangleIcon,
  ArrowLeftRightIcon,
  BoxesIcon,
  CheckCircle2Icon,
  GlobeIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SmartphoneIcon,
  Trash2Icon,
} from "lucide-react"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import type {
  ChiNhanh,
  DienThoaiIMEI,
  NhanVien,
  PhieuChuyenItem,
  SanPham,
  TonKhoItem,
  TonKhoToanChuoiResult,
} from "@/lib/types"
import { formatDate, formatDateTime, formatVND } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  createBranchPhieuChuyenAction,
  deleteBranchDienThoaiAction,
  importBranchDienThoaiAction,
  transferBranchDistributedAction,
  updateBranchTonKhoAction,
} from "@/app/actions/branch-actions"
import { queryTonKhoToanChuoiAction } from "@/app/actions/distributed-query-actions"
import { useNotify } from "@/components/notify-provider"
import { useRole } from "@/components/role-provider"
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
  chainStock: initialChainStock,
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
  chainStock: TonKhoToanChuoiResult
}) {
  const cfg = BRANCH_CONFIGS[branch]
  const router = useRouter()
  const { notify } = useNotify()
  const { can, deniedReason } = useRole()
  const [isPending, startTransition] = React.useTransition()

  const canManageStock = can("manageStock")
  const canTransfer = can("transfer")

  const [imeiSearch, setImeiSearch] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState("ALL")

  const [chainStock, setChainStock] =
    React.useState<TonKhoToanChuoiResult>(initialChainStock)
  const [chainSpFilter, setChainSpFilter] = React.useState<string>("ALL")
  const [isQueryingChain, setIsQueryingChain] = React.useState(false)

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
  const [transferMode, setTransferMode] = React.useState<"qty" | "imei">("qty")
  const targetBranches = React.useMemo(
    () => branches.filter((b) => b.MaCN !== branch),
    [branches, branch]
  )

  const availableImeis = React.useMemo(
    () => imeis.filter((i) => i.TrangThai === "TRONG_KHO"),
    [imeis]
  )

  const availableCountBySp = React.useMemo(() => {
    const map = new Map<string, number>()
    for (const dt of availableImeis) {
      map.set(dt.MaSP, (map.get(dt.MaSP) || 0) + 1)
    }
    return map
  }, [availableImeis])

  const transferableProducts = React.useMemo(() => {
    return sanPhamList.filter((sp) => (availableCountBySp.get(sp.MaSP) || 0) > 0)
  }, [sanPhamList, availableCountBySp])

  const [qtyTransferForm, setQtyTransferForm] = React.useState({
    MaCN_Den: (targetBranches[0]?.MaCN ||
      (branch === "TD" ? "Q1" : "TD")) as BranchCode,
    MaNV: staff[0]?.MaNV || "",
    MaSP: transferableProducts[0]?.MaSP || sanPhamList[0]?.MaSP || "",
    SoLuong: 1,
  })

  const [imeiTransferForm, setImeiTransferForm] = React.useState({
    MaCN_Den: targetBranches[0]?.MaCN || (branch === "TD" ? "Q1" : "TD"),
    MaNV: staff[0]?.MaNV || "",
    selectedImeis: [] as string[],
  })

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

  function handleQueryChainStock(nextMaSP = chainSpFilter) {
    setIsQueryingChain(true)
    startTransition(async () => {
      try {
        const res = await queryTonKhoToanChuoiAction(
          branch,
          nextMaSP === "ALL" ? undefined : nextMaSP
        )
        setChainStock(res)
        notify({
          title: "Đã cập nhật tồn kho toàn chuỗi",
          variant: "success",
        })
      } finally {
        setIsQueryingChain(false)
      }
    })
  }

  function handleImportImeis(e: React.FormEvent) {
    e.preventDefault()
    if (!canManageStock) {
      notify({
        title: "Không có quyền nhập kho",
        description: deniedReason("manageStock"),
        variant: "error",
      })
      return
    }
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
    if (!canManageStock) {
      notify({
        title: "Không có quyền điều chỉnh tồn kho",
        description: deniedReason("manageStock"),
        variant: "error",
      })
      return
    }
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
    if (!canManageStock) {
      notify({
        title: "Không có quyền xóa IMEI",
        description: deniedReason("manageStock"),
        variant: "error",
      })
      return
    }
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

  function handleQtyTransfer(e: React.FormEvent) {
    e.preventDefault()
    if (!canTransfer) {
      notify({
        title: "Không có quyền điều chuyển kho",
        description: deniedReason("transfer"),
        variant: "error",
      })
      return
    }
    startTransition(async () => {
      const res = await transferBranchDistributedAction(branch, {
        MaCN_Den: qtyTransferForm.MaCN_Den,
        MaSP: qtyTransferForm.MaSP,
        SoLuong: qtyTransferForm.SoLuong,
        MaNV: qtyTransferForm.MaNV,
        GiaLapLoi: false,
      })
      if (res.ok) {
        setTransferOpen(false)
        notify({
          title: "Điều chuyển kho thành công",
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Không thể điều chuyển kho",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  function handleImeiTransfer(e: React.FormEvent) {
    e.preventDefault()
    if (!canTransfer) {
      notify({
        title: "Không có quyền điều chuyển kho",
        description: deniedReason("transfer"),
        variant: "error",
      })
      return
    }
    startTransition(async () => {
      const res = await createBranchPhieuChuyenAction(branch, {
        MaCN_Den: imeiTransferForm.MaCN_Den,
        MaNV: imeiTransferForm.MaNV,
        imeis: imeiTransferForm.selectedImeis,
      })
      if (res.ok) {
        setTransferOpen(false)
        setImeiTransferForm((p) => ({ ...p, selectedImeis: [] }))
        notify({
          title: "Lập phiếu điều chuyển thành công",
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Không thể điều chuyển kho",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  const chosenImportSp = sanPhamList.find((s) => s.MaSP === importForm.MaSP)
  const chosenStockSp = sanPhamList.find((s) => s.MaSP === stockForm.MaSP)
  const chosenQtyTransferBranch = targetBranches.find(
    (b) => b.MaCN === qtyTransferForm.MaCN_Den
  )
  const chosenQtyTransferStaff = staff.find(
    (s) => s.MaNV === qtyTransferForm.MaNV
  )
  const chosenQtyTransferProduct = sanPhamList.find(
    (s) => s.MaSP === qtyTransferForm.MaSP
  )
  const maxQtyTransfer = availableCountBySp.get(qtyTransferForm.MaSP) || 0

  const chosenImeiTransferBranch = targetBranches.find(
    (b) => b.MaCN === imeiTransferForm.MaCN_Den
  )
  const chosenImeiTransferStaff = staff.find(
    (s) => s.MaNV === imeiTransferForm.MaNV
  )

  return (
    <div className="space-y-6">
      {(!canManageStock || !canTransfer) && (
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <LockIcon className="text-amber-600" />
          <AlertTitle>Chế độ giới hạn quyền thao tác kho</AlertTitle>
          <AlertDescription>
            {!canTransfer
              ? deniedReason("transfer")
              : deniedReason("manageStock")}
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={!canManageStock}
            title={
              canManageStock ? "Nhập lô IMEI mới" : deniedReason("manageStock")
            }
            onClick={() => setImportOpen(true)}
            className={cfg.accent.solidButton}
          >
            <PlusIcon className="size-4" />
            Nhập IMEI mới
          </Button>
          <Button
            variant="outline"
            disabled={!canManageStock}
            title={
              canManageStock
                ? "Kiểm kê / điều chỉnh tồn kho"
                : deniedReason("manageStock")
            }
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
            Điều chỉnh tồn kho
          </Button>
          <Button
            variant="outline"
            onClick={() => setTransferOpen(true)}
            disabled={!canTransfer || availableImeis.length === 0}
            title={
              canTransfer
                ? "Điều chuyển hàng sang chi nhánh khác"
                : deniedReason("transfer")
            }
          >
            <ArrowLeftRightIcon className="size-4" />
            Điều chuyển sang {cfg.otherBranchesLabel}
          </Button>
        </div>
      </div>

      <Tabs defaultValue="imei" className="space-y-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="imei" className="gap-1.5">
            <SmartphoneIcon className="size-3.5" />
            Thiết bị IMEI ({imeis.length})
          </TabsTrigger>
          <TabsTrigger value="tonkho" className="gap-1.5">
            <BoxesIcon className="size-3.5" />
            Tồn kho {cfg.shortName} ({tonKhoList.length})
          </TabsTrigger>
          <TabsTrigger value="chuyen" className="gap-1.5">
            <ArrowLeftRightIcon className="size-3.5" />
            Phiếu điều chuyển ({phieuChuyenList.length})
          </TabsTrigger>
          <TabsTrigger value="other" className="gap-1.5">
            <GlobeIcon className="size-3.5" />
            Tồn kho toàn chuỗi
          </TabsTrigger>
        </TabsList>

        <TabsContent value="imei">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    Danh sách Thiết bị (IMEI) tại {cfg.shortName}
                  </CardTitle>
                  <CardDescription>
                    Quản lý nhập kho hoặc xóa thiết bị chưa bán tại cửa hàng.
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
                          : statusFilter === "TRONG_KHO"
                            ? "Trong kho"
                            : "Đã bán"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                      <SelectItem value="TRONG_KHO">Trong kho</SelectItem>
                      <SelectItem value="DA_BAN">Đã bán</SelectItem>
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
                            {dt.TrangThai === "TRONG_KHO"
                              ? "Trong kho"
                              : "Đã bán"}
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
                              disabled={!canManageStock || isPending}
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
                Tồn kho theo Sản phẩm tại {cfg.shortName}
              </CardTitle>
              <CardDescription>
                Đối chiếu số lượng tồn kho sổ sách với số thiết bị IMEI thực tế
                tại cửa hàng.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mã SP</TableHead>
                      <TableHead>Sản phẩm</TableHead>
                      <TableHead className="text-right">Giá niêm yết</TableHead>
                      <TableHead className="text-right">Tồn sổ sách</TableHead>
                      <TableHead className="text-right">IMEI thực tế</TableHead>
                      <TableHead className="text-right">Sửa</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tonKhoList.map((tk) => {
                      const imeiCnt = availableCountBySp.get(tk.MaSP) || 0
                      const matched = tk.SoLuong === imeiCnt
                      return (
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
                          <TableCell className="text-right font-mono text-xs">
                            <span className="mr-1.5 font-semibold">
                              {imeiCnt}
                            </span>
                            {matched ? (
                              <Badge className="bg-emerald-600/15 text-[10px] text-emerald-700 hover:bg-emerald-600/15 dark:text-emerald-400">
                                Khớp
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="border-amber-500/40 text-[10px] text-amber-600 dark:text-amber-400"
                              >
                                Chênh lệch
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="outline"
                              size="xs"
                              disabled={!canManageStock}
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
                      )
                    })}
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
                Lịch sử Phiếu điều chuyển từ {cfg.shortName}
              </CardTitle>
              <CardDescription>
                Danh sách các đợt chuyển thiết bị sang các chi nhánh khác trong
                hệ thống.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {phieuChuyenList.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Chưa có phiếu điều chuyển nào từ {cfg.shortName}.
                </p>
              ) : (
                <div className="rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Mã phiếu</TableHead>
                        <TableHead>Tuyến điều chuyển</TableHead>
                        <TableHead>Nhân viên</TableHead>
                        <TableHead>Ngày chuyển</TableHead>
                        <TableHead>Danh sách IMEI</TableHead>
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

        {/* TAB 4: CHAIN STOCK LOOKUP */}
        <TabsContent value="other" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                <div>
                  <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                    <GlobeIcon className={cn("size-4", cfg.accent.text)} />
                    Tra cứu Tồn kho Toàn chuỗi
                  </CardTitle>
                  <CardDescription>
                    Kiểm tra số lượng máy còn hàng tại Quận 1, Quận 7 và Thủ Đức
                    để tư vấn khách hoặc điều chuyển kho.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={chainSpFilter}
                    onValueChange={(v) => {
                      const next = v ?? "ALL"
                      setChainSpFilter(next)
                      handleQueryChainStock(next)
                    }}
                  >
                    <SelectTrigger className="w-56">
                      <SelectValue placeholder="Tất cả sản phẩm" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Tất cả sản phẩm</SelectItem>
                      {sanPhamList.map((sp) => (
                        <SelectItem key={sp.MaSP} value={sp.MaSP}>
                          {sp.MaSP} — {sp.TenSP}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isQueryingChain}
                    onClick={() => handleQueryChainStock()}
                  >
                    <RefreshCwIcon
                      className={
                        isQueryingChain
                          ? "size-3.5 animate-spin"
                          : "size-3.5"
                      }
                    />
                    Cập nhật
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Chi nhánh</TableHead>
                      <TableHead>Mã SP</TableHead>
                      <TableHead>Sản phẩm</TableHead>
                      <TableHead className="text-right">Số lượng</TableHead>
                      <TableHead className="text-right">Trạng thái</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {chainStock.rows.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="py-6 text-center text-sm text-muted-foreground"
                        >
                          Không có sản phẩm phù hợp.
                        </TableCell>
                      </TableRow>
                    ) : (
                      chainStock.rows.map((row, idx) => {
                        const code = row.MaCN as BranchCode | null
                        const bCfg =
                          code && code in BRANCH_CONFIGS
                            ? BRANCH_CONFIGS[code]
                            : null
                        return (
                          <TableRow
                            key={`${row.Nguon}-${row.MaCN ?? "x"}-${row.MaSP ?? idx}`}
                          >
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <Badge
                                  variant={
                                    row.MaCN === branch ? "default" : "outline"
                                  }
                                  className={cn(
                                    "font-mono text-[11px]",
                                    row.MaCN === branch
                                      ? cfg.accent.solidBadge
                                      : ""
                                  )}
                                >
                                  {row.MaCN || "—"}
                                </Badge>
                                <span className="text-xs text-muted-foreground">
                                  {bCfg ? bCfg.shortName : "Chi nhánh khác"}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="font-mono text-xs">
                              {row.MaSP || "—"}
                            </TableCell>
                            <TableCell className="text-sm font-medium">
                              {row.TenSP || "—"}
                            </TableCell>
                            <TableCell className="text-right font-mono font-semibold">
                              {row.SoLuong !== null ? `${row.SoLuong} máy` : "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              {row.GhiChu ? (
                                <Badge
                                  variant="outline"
                                  className="gap-1 border-amber-500/40 text-amber-600 dark:text-amber-400"
                                >
                                  <AlertTriangleIcon className="size-3" />
                                  Ngoại tuyến
                                </Badge>
                              ) : (
                                <Badge className="gap-1 bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/15 dark:text-emerald-400">
                                  <CheckCircle2Icon className="size-3" />
                                  Khả dụng
                                </Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {chainStock.totals.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Tổng hợp tồn kho toàn hệ thống
                  </p>
                  <div className="rounded-xl border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Mã SP</TableHead>
                          <TableHead>Tên sản phẩm</TableHead>
                          <TableHead className="text-right">
                            Tổng toàn chuỗi
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {chainStock.totals.map((t) => (
                          <TableRow key={t.MaSP}>
                            <TableCell className="font-mono text-xs font-semibold">
                              {t.MaSP}
                            </TableCell>
                            <TableCell className="text-sm font-medium">
                              {t.TenSP}
                            </TableCell>
                            <TableCell
                              className={cn(
                                "text-right font-mono text-sm font-bold",
                                cfg.accent.text
                              )}
                            >
                              {t.TongToanChuoi} máy
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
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
              <DialogTitle>Nhập thiết bị mới vào Kho {cfg.shortName}</DialogTitle>
              <DialogDescription>
                Nhập danh sách số IMEI (15 chữ số) để ghi nhận vào kho và tự
                động cộng tồn kho.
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
              <DialogTitle>Điều chỉnh Tồn kho {cfg.shortName}</DialogTitle>
              <DialogDescription>
                Cập nhật lại số lượng tồn kho sau khi kiểm kê tại cửa hàng.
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

                <FormField
                  label="Số lượng tồn (máy)"
                  hint={`Số IMEI hiện có trong kho: ${availableCountBySp.get(stockForm.MaSP) || 0} máy`}
                >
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
          <FormDialogHeader>
            <DialogTitle>
              Điều chuyển thiết bị từ {cfg.shortName}
            </DialogTitle>
            <DialogDescription>
              Lập phiếu chuyển hàng sang chi nhánh khác và cập nhật đồng thời
              tồn kho hai đầu.
            </DialogDescription>
          </FormDialogHeader>

          <Tabs
            value={transferMode}
            onValueChange={(v) => setTransferMode(v as "qty" | "imei")}
            className="w-full"
          >
            <div className="border-b bg-muted/20 px-6 py-2.5">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="qty" className="text-xs">
                  Chuyển theo số lượng
                </TabsTrigger>
                <TabsTrigger value="imei" className="text-xs">
                  Chọn IMEI cụ thể
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="qty" className="m-0">
              <form onSubmit={handleQtyTransfer}>
                <FormDialogBody>
                  <FormSection title="Thông tin điều chuyển" variant="muted">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField label="Chi nhánh nhận">
                        <Select
                          value={qtyTransferForm.MaCN_Den}
                          onValueChange={(v) => {
                            if (v !== null)
                              setQtyTransferForm((p) => ({
                                ...p,
                                MaCN_Den: v as BranchCode,
                              }))
                          }}
                        >
                          <SelectTrigger className="w-full bg-background">
                            <SelectValue>
                              {chosenQtyTransferBranch
                                ? `${chosenQtyTransferBranch.MaCN} — ${chosenQtyTransferBranch.TenCN}`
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

                      <FormField label="Nhân viên lập phiếu">
                        <Select
                          value={qtyTransferForm.MaNV}
                          onValueChange={(v) => {
                            if (v !== null)
                              setQtyTransferForm((p) => ({ ...p, MaNV: v }))
                          }}
                        >
                          <SelectTrigger className="w-full bg-background">
                            <SelectValue>
                              {chosenQtyTransferStaff
                                ? `${chosenQtyTransferStaff.MaNV} — ${chosenQtyTransferStaff.HoTen}`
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

                    <div className="grid gap-4 sm:grid-cols-3">
                      <FormField label="Sản phẩm" className="sm:col-span-2">
                        <Select
                          value={qtyTransferForm.MaSP}
                          onValueChange={(v) => {
                            if (v !== null)
                              setQtyTransferForm((p) => ({
                                ...p,
                                MaSP: v,
                                SoLuong: 1,
                              }))
                          }}
                        >
                          <SelectTrigger className="w-full bg-background">
                            <SelectValue>
                              {chosenQtyTransferProduct
                                ? `${chosenQtyTransferProduct.MaSP} — ${chosenQtyTransferProduct.TenSP}`
                                : "Chọn sản phẩm"}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {sanPhamList.map((sp) => {
                              const avail =
                                availableCountBySp.get(sp.MaSP) || 0
                              return (
                                <SelectItem
                                  key={sp.MaSP}
                                  value={sp.MaSP}
                                  disabled={avail === 0}
                                >
                                  {sp.MaSP} — {sp.TenSP} (còn {avail} máy)
                                </SelectItem>
                              )
                            })}
                          </SelectContent>
                        </Select>
                      </FormField>

                      <FormField
                        label="Số lượng"
                        hint={`Tối đa ${maxQtyTransfer} máy`}
                      >
                        <Input
                          type="number"
                          min={1}
                          max={Math.max(1, maxQtyTransfer)}
                          value={qtyTransferForm.SoLuong}
                          onChange={(e) =>
                            setQtyTransferForm((p) => ({
                              ...p,
                              SoLuong: Math.max(
                                1,
                                parseInt(e.target.value || "1", 10)
                              ),
                            }))
                          }
                          className="font-mono"
                          required
                        />
                      </FormField>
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
                    disabled={isPending || maxQtyTransfer === 0}
                  >
                    <ArrowLeftRightIcon className="size-4" />
                    {isPending
                      ? "Đang xử lý..."
                      : `Xác nhận chuyển (${qtyTransferForm.SoLuong} máy)`}
                  </Button>
                </FormDialogFooter>
              </form>
            </TabsContent>

            <TabsContent value="imei" className="m-0">
              <form onSubmit={handleImeiTransfer}>
                <FormDialogBody>
                  <FormSection title="Tuyến điều chuyển" variant="muted">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <FormField label="Chi nhánh nhận">
                        <Select
                          value={imeiTransferForm.MaCN_Den}
                          onValueChange={(v) => {
                            if (v !== null)
                              setImeiTransferForm((p) => ({
                                ...p,
                                MaCN_Den: v,
                              }))
                          }}
                        >
                          <SelectTrigger className="w-full bg-background">
                            <SelectValue>
                              {chosenImeiTransferBranch
                                ? `${chosenImeiTransferBranch.MaCN} — ${chosenImeiTransferBranch.TenCN}`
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
                          value={imeiTransferForm.MaNV}
                          onValueChange={(v) => {
                            if (v !== null)
                              setImeiTransferForm((p) => ({ ...p, MaNV: v }))
                          }}
                        >
                          <SelectTrigger className="w-full bg-background">
                            <SelectValue>
                              {chosenImeiTransferStaff
                                ? `${chosenImeiTransferStaff.MaNV} — ${chosenImeiTransferStaff.HoTen}`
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
                    title={`Chọn IMEI cần chuyển (${imeiTransferForm.selectedImeis.length} đã chọn)`}
                    variant="accent"
                  >
                    <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                      {availableImeis.map((item) => {
                        const checked =
                          imeiTransferForm.selectedImeis.includes(item.IMEI)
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
                                  setImeiTransferForm((p) => ({
                                    ...p,
                                    selectedImeis: checked
                                      ? p.selectedImeis.filter(
                                          (x) => x !== item.IMEI
                                        )
                                      : [...p.selectedImeis, item.IMEI],
                                  }))
                                }
                                className={cn("size-4", cfg.accent.checkbox)}
                              />
                              <div>
                                <p className="font-mono font-medium">
                                  {item.IMEI}
                                </p>
                                <p className="text-muted-foreground">
                                  {item.TenSP}
                                </p>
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
                    disabled={
                      isPending || imeiTransferForm.selectedImeis.length === 0
                    }
                  >
                    <ArrowLeftRightIcon className="size-4" />
                    Xác nhận Điều chuyển
                  </Button>
                </FormDialogFooter>
              </form>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
    </div>
  )
}
