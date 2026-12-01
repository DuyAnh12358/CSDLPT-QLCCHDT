"use client"

import * as React from "react"
import {
  PencilIcon,
  SearchIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  CopyCheckIcon,
  LockIcon,
} from "lucide-react"
import type { SanPham } from "@/lib/types"
import { formatVND } from "@/lib/format"
import { updateSanPhamAction } from "@/app/actions/tong-actions"
import { useNotify } from "@/components/notify-provider"
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogHeader,
  FormField,
  FormSection,
} from "@/components/form-section"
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
  const { notify } = useNotify()
  const [search, setSearch] = React.useState("")
  const [brandFilter, setBrandFilter] = React.useState("ALL")
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [isPending, startTransition] = React.useTransition()

  const [form, setForm] = React.useState({
    MaSP: "",
    TenSP: "",
    HangSX: "",
    DungLuong: "",
    MauSac: "",
    GiaBan: 0,
    CurrentGiaBan: 0,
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

  function openEdit(item: SanPham) {
    setForm({
      MaSP: item.MaSP,
      TenSP: item.TenSP,
      HangSX: item.HangSX,
      DungLuong: item.DungLuong || "",
      MauSac: item.MauSac || "",
      GiaBan: item.GiaBan,
      CurrentGiaBan: item.GiaBan,
      ThoiHanBH: item.ThoiHanBH,
    })
    setDialogOpen(true)
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const res = await updateSanPhamAction({
        MaSP: form.MaSP,
        GiaBan: form.GiaBan,
      })
      if (res.ok) {
        notify({
          title: "Cập nhật giá bán thành công",
          description: res.message,
          variant: "success",
        })
        setDialogOpen(false)
      } else {
        notify({
          title: "Không thể cập nhật giá bán",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">
          Danh mục Sản phẩm & Chính sách Bảo hành
        </h2>
        <Badge variant="secondary" className="gap-1">
          <CopyCheckIcon className="size-3" />
          Nhân bản toàn bộ (3 Sites)
        </Badge>
        <Badge variant="outline" className="gap-1">
          <LockIcon className="size-3" />
          Chỉ cho phép sửa Giá bán
        </Badge>
      </div>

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
                    <TableHead className="text-center">Tồn kho 3 Site</TableHead>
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
                    filtered.map((item) => (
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
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => openEdit(item)}
                          >
                            <PencilIcon className="size-3" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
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
                      Áp dụng cố định cho {items.length} dòng máy tại cả 3 chi nhánh
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs text-muted-foreground">
                    <p>
                      • Tiếp nhận bảo hành liên chi nhánh bằng số{" "}
                      <strong className="text-foreground">IMEI 15 số</strong>.
                    </p>
                    <p>
                      • Các thuộc tính cấu hình và thời hạn bảo hành được khóa cố định trên hệ thống.
                    </p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </TabsContent>
      </Tabs>

      {/* Price-Only Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
          <form onSubmit={handleSave}>
            <FormDialogHeader>
              <DialogTitle>Cập nhật giá bán — {form.TenSP}</DialogTitle>
              <DialogDescription>
                Chỉ cập nhật giá bán niêm yết trên danh mục sản phẩm chung.
              </DialogDescription>
            </FormDialogHeader>

            <FormDialogBody>
              <FormSection
                variant="muted"
                title="Thông tin sản phẩm (Cố định)"
                badge={
                  <Badge variant="outline" className="font-mono">
                    {form.MaSP}
                  </Badge>
                }
              >
                <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                  <div>
                    <p className="text-muted-foreground">Hãng sản xuất</p>
                    <p className="mt-0.5 font-medium text-foreground">
                      {form.HangSX}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Phiên bản / Màu</p>
                    <p className="mt-0.5 font-medium text-foreground">
                      {[form.DungLuong, form.MauSac]
                        .filter(Boolean)
                        .join(" • ") || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Thời hạn bảo hành</p>
                    <p className="mt-0.5 font-medium text-foreground">
                      {form.ThoiHanBH} tháng
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Giá hiện tại</p>
                    <p className="mt-0.5 font-mono font-semibold text-foreground">
                      {formatVND(form.CurrentGiaBan)}
                    </p>
                  </div>
                </div>
              </FormSection>

              <FormSection
                variant="accent"
                title="Điều chỉnh giá bán mới"
                badge={<Badge variant="secondary">Nhân bản 3 Site</Badge>}
              >
                <FormField
                  htmlFor="GiaBan"
                  label={
                    <span className="font-semibold text-primary">
                      Giá bán niêm yết (VNĐ) *
                    </span>
                  }
                  hint={`Hiển thị xem trước: ${formatVND(form.GiaBan)}`}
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
                    autoFocus
                    required
                  />
                </FormField>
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
                {isPending ? "Đang cập nhật..." : "Lưu giá bán mới"}
              </Button>
            </FormDialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
