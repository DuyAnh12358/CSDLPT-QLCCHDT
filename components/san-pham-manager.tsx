"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  LockIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  Trash2Icon,
} from "lucide-react"
import type { SanPham } from "@/lib/types"
import { formatVND } from "@/lib/format"
import {
  createSanPhamAction,
  deleteSanPhamAction,
  updateSanPhamAction,
} from "@/app/actions/tong-actions"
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
import { Button } from "@/components/ui/button"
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

export function SanPhamManager({
  initialItems,
}: {
  initialItems: SanPham[]
}) {
  const router = useRouter()
  const { notify } = useNotify()
  const { can, deniedReason } = useRole()
  const canManage = can("tongManageCatalog")

  const [search, setSearch] = React.useState("")
  const [brandFilter, setBrandFilter] = React.useState("ALL")
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [dialogMode, setDialogMode] = React.useState<"create" | "edit">("edit")
  const [isPending, startTransition] = React.useTransition()

  const [form, setForm] = React.useState({
    MaSP: "",
    TenSP: "",
    HangSX: "",
    DungLuong: "",
    MauSac: "",
    GiaBan: 10000000,
    ThoiHanBH: 12,
  })

  const brands = React.useMemo(() => {
    return Array.from(new Set(initialItems.map((i) => i.HangSX))).sort()
  }, [initialItems])

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return initialItems.filter((item) => {
      if (brandFilter !== "ALL" && item.HangSX !== brandFilter) return false
      if (!q) return true
      return (
        item.MaSP.toLowerCase().includes(q) ||
        item.TenSP.toLowerCase().includes(q) ||
        item.HangSX.toLowerCase().includes(q) ||
        (item.MauSac || "").toLowerCase().includes(q)
      )
    })
  }, [initialItems, search, brandFilter])

  function openCreate() {
    setDialogMode("create")
    setForm({
      MaSP: "",
      TenSP: "",
      HangSX: "Apple",
      DungLuong: "256GB",
      MauSac: "Đen",
      GiaBan: 19990000,
      ThoiHanBH: 12,
    })
    setDialogOpen(true)
  }

  function openEdit(item: SanPham) {
    setDialogMode("edit")
    setForm({
      MaSP: item.MaSP,
      TenSP: item.TenSP,
      HangSX: item.HangSX,
      DungLuong: item.DungLuong || "",
      MauSac: item.MauSac || "",
      GiaBan: item.GiaBan,
      ThoiHanBH: item.ThoiHanBH,
    })
    setDialogOpen(true)
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!canManage) {
      notify({
        title: "Chỉ Quản trị chuỗi mới được sửa danh mục",
        description: deniedReason("tongManageCatalog"),
        variant: "error",
      })
      return
    }
    startTransition(async () => {
      const res =
        dialogMode === "create"
          ? await createSanPhamAction(form)
          : await updateSanPhamAction(form)

      if (res.ok) {
        notify({
          title:
            dialogMode === "create"
              ? "Thêm sản phẩm thành công"
              : "Cập nhật sản phẩm thành công",
          description: res.message,
          variant: "success",
        })
        setDialogOpen(false)
        router.refresh()
      } else {
        notify({
          title: "Không thể lưu sản phẩm",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  function handleDelete(item: SanPham) {
    if (!canManage) return
    startTransition(async () => {
      const res = await deleteSanPhamAction({ MaSP: item.MaSP })
      if (res.ok) {
        notify({
          title: "Đã xóa sản phẩm",
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Không thể xóa sản phẩm",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">
            Danh mục Sản phẩm & Chính sách Bảo hành
          </h2>
        </div>

        <Button
          disabled={!canManage}
          title={
            canManage ? "Thêm sản phẩm mới" : deniedReason("tongManageCatalog")
          }
          onClick={openCreate}
        >
          <PlusIcon className="size-4" />
          Thêm Sản phẩm mới
        </Button>
      </div>

      {!canManage && (
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <LockIcon className="text-amber-600" />
          <AlertTitle>Chế độ chỉ xem danh mục</AlertTitle>
          <AlertDescription>
            {deniedReason("tongManageCatalog")}
          </AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="catalog">
        <TabsList>
          <TabsTrigger value="catalog">
            <SmartphoneIcon className="size-3.5" />
            Danh mục & Giá bán ({initialItems.length})
          </TabsTrigger>
          <TabsTrigger value="warranty-policy">
            <ShieldCheckIcon className="size-3.5" />
            Chính sách bảo hành chung
          </TabsTrigger>
        </TabsList>

        <TabsContent value="catalog" className="mt-4 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="relative w-full sm:max-w-xs">
                  <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Tìm mã SP, tên máy, hãng, màu..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-8"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Hãng SX:</span>
                  <Select
                    value={brandFilter}
                    onValueChange={(v) => setBrandFilter(v ?? "ALL")}
                  >
                    <SelectTrigger className="w-40">
                      <SelectValue placeholder="Tất cả hãng" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Tất cả hãng</SelectItem>
                      {brands.map((b) => (
                        <SelectItem key={b} value={b}>
                          {b}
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
                    <TableHead>Mã SP</TableHead>
                    <TableHead>Tên điện thoại</TableHead>
                    <TableHead>Hãng SX</TableHead>
                    <TableHead>Cấu hình / Màu</TableHead>
                    <TableHead className="text-right">Giá niêm yết</TableHead>
                    <TableHead className="text-center">Bảo hành</TableHead>
                    <TableHead className="text-center">Tổng tồn kho</TableHead>
                    <TableHead className="text-center">IMEI (Kho/Bán)</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={9}
                        className="py-8 text-center text-muted-foreground"
                      >
                        Không tìm thấy sản phẩm phù hợp.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filtered.map((item) => {
                      const hasRefs =
                        (item.TongTonKho ?? 0) > 0 ||
                        (item.SoIMEITrongKho ?? 0) > 0 ||
                        (item.SoIMEIDaBan ?? 0) > 0
                      return (
                        <TableRow key={item.MaSP}>
                          <TableCell className="font-mono font-semibold">
                            {item.MaSP}
                          </TableCell>
                          <TableCell className="font-medium">
                            {item.TenSP}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{item.HangSX}</Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {[item.DungLuong, item.MauSac]
                              .filter(Boolean)
                              .join(" • ") || "—"}
                          </TableCell>
                          <TableCell className="text-right font-mono font-medium text-primary">
                            {formatVND(item.GiaBan)}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant="secondary">
                              {item.ThoiHanBH} tháng
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center font-mono">
                            {item.TongTonKho}
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs">
                            <span className="text-emerald-600 dark:text-emerald-400">
                              {item.SoIMEITrongKho}
                            </span>{" "}
                            / <span>{item.SoIMEIDaBan}</span>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="outline"
                                size="xs"
                                disabled={!canManage}
                                title="Sửa thông tin, giá bán & thời hạn bảo hành"
                                onClick={() => openEdit(item)}
                              >
                                <PencilIcon className="size-3" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="xs"
                                className="text-destructive hover:text-destructive"
                                disabled={!canManage || isPending || hasRefs}
                                title={
                                  hasRefs
                                    ? "Không thể xóa sản phẩm đã có tồn kho hoặc IMEI"
                                    : "Xóa sản phẩm"
                                }
                                onClick={() => handleDelete(item)}
                              >
                                <Trash2Icon className="size-3" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="warranty-policy" className="mt-4 space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            {brands.map((brand) => {
              const items = initialItems.filter((i) => i.HangSX === brand)
              const months = Array.from(new Set(items.map((i) => i.ThoiHanBH)))
              return (
                <Card key={brand} size="sm">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <span>Hãng {brand}</span>
                      <Badge variant="default">
                        {months.join(" - ")} tháng
                      </Badge>
                    </CardTitle>
                    <CardDescription>
                      Áp dụng thống nhất cho {items.length} dòng máy tại toàn bộ
                      chi nhánh
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs text-muted-foreground">
                    <p>
                      • Hỗ trợ tiếp nhận bảo hành tại mọi chi nhánh bằng số{" "}
                      <strong className="text-foreground">IMEI 15 chữ số</strong>.
                    </p>
                    <p>
                      • Thời hạn bảo hành được tính tự động từ ngày xuất hóa đơn
                      bán hàng.
                    </p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </TabsContent>
      </Tabs>

      {/* Create / Edit SanPham Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
          <form onSubmit={handleSave}>
            <FormDialogHeader>
              <DialogTitle>
                {dialogMode === "create"
                  ? "Thêm Sản phẩm mới"
                  : `Cập nhật Sản phẩm — ${form.MaSP}`}
              </DialogTitle>
              <DialogDescription>
                {dialogMode === "create"
                  ? "Sản phẩm mới sẽ áp dụng đồng bộ trên toàn hệ thống chi nhánh."
                  : "Cập nhật thông tin hiển thị, giá niêm yết và thời hạn bảo hành."}
              </DialogDescription>
            </FormDialogHeader>

            <FormDialogBody>
              <FormSection variant="muted" title="Thông tin sản phẩm">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    htmlFor="MaSP"
                    label="Mã sản phẩm *"
                    hint="Tối đa 10 ký tự (VD: IP17AIR256)"
                  >
                    <Input
                      id="MaSP"
                      className="h-9 font-mono uppercase"
                      value={form.MaSP}
                      maxLength={10}
                      disabled={dialogMode === "edit"}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          MaSP: e.target.value.toUpperCase(),
                        }))
                      }
                      placeholder="VD: IP17AIR256"
                      required
                    />
                  </FormField>

                  <FormField htmlFor="HangSX" label="Hãng sản xuất *">
                    <Input
                      id="HangSX"
                      className="h-9"
                      value={form.HangSX}
                      maxLength={50}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, HangSX: e.target.value }))
                      }
                      placeholder="Apple / Samsung / Xiaomi / OPPO"
                      required
                    />
                  </FormField>
                </div>

                <FormField htmlFor="TenSP" label="Tên sản phẩm *">
                  <Input
                    id="TenSP"
                    className="h-9"
                    value={form.TenSP}
                    maxLength={100}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, TenSP: e.target.value }))
                    }
                    placeholder="VD: iPhone 17 Air"
                    required
                  />
                </FormField>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField htmlFor="DungLuong" label="Dung lượng">
                    <Input
                      id="DungLuong"
                      className="h-9"
                      value={form.DungLuong}
                      maxLength={20}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, DungLuong: e.target.value }))
                      }
                      placeholder="128GB / 256GB / 512GB"
                    />
                  </FormField>

                  <FormField htmlFor="MauSac" label="Màu sắc">
                    <Input
                      id="MauSac"
                      className="h-9"
                      value={form.MauSac}
                      maxLength={30}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, MauSac: e.target.value }))
                      }
                      placeholder="Đen / Bạc / Xanh / Cam"
                    />
                  </FormField>
                </div>
              </FormSection>

              <FormSection
                variant="accent"
                title="Giá bán & Chính sách bảo hành"
              >
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField
                    htmlFor="GiaBan"
                    className="sm:col-span-2"
                    label={
                      <span className="font-semibold text-primary">
                        Giá bán niêm yết (VNĐ) *
                      </span>
                    }
                    hint={`Hiển thị: ${formatVND(form.GiaBan)}`}
                  >
                    <Input
                      id="GiaBan"
                      type="number"
                      className="h-9 font-mono"
                      min={100000}
                      step={10000}
                      value={form.GiaBan}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          GiaBan: Number(e.target.value || 0),
                        }))
                      }
                      required
                    />
                  </FormField>

                  <FormField
                    htmlFor="ThoiHanBH"
                    label="Bảo hành (tháng) *"
                    hint="1 – 60 tháng"
                  >
                    <Input
                      id="ThoiHanBH"
                      type="number"
                      className="h-9 font-mono"
                      min={1}
                      max={60}
                      value={form.ThoiHanBH}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          ThoiHanBH: parseInt(e.target.value || "12", 10),
                        }))
                      }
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
                onClick={() => setDialogOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? "Đang lưu..."
                  : dialogMode === "create"
                    ? "Thêm sản phẩm"
                    : "Lưu thay đổi"}
              </Button>
            </FormDialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
