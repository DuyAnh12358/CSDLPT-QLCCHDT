"use client"

import * as React from "react"
import {
  Building2Icon,
  PencilIcon,
  PhoneIcon,
  MapPinIcon,
  SplitIcon,
  SearchIcon,
  CopyCheckIcon,
  LockIcon,
  EyeIcon,
} from "lucide-react"
import type { ChiNhanh, NhanVien } from "@/lib/types"
import { formatVND } from "@/lib/format"
import { updateChiNhanhAction } from "@/app/actions/tong-actions"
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
  CardAction,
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

export function ChiNhanhManager({
  chiNhanhList,
  nhanVienList,
}: {
  chiNhanhList: ChiNhanh[]
  nhanVienList: NhanVien[]
}) {
  const { notify } = useNotify()
  const [branchFilter, setBranchFilter] = React.useState("ALL")
  const [searchNV, setSearchNV] = React.useState("")
  const [isPending, startTransition] = React.useTransition()

  // Branch safe edit dialog (MaCN locked, only TenCN / DiaChi / SoDienThoai editable)
  const [cnDialog, setCnDialog] = React.useState(false)
  const [cnForm, setCnForm] = React.useState({
    MaCN: "",
    TenCN: "",
    DiaChi: "",
    SoDienThoai: "",
    SoNhanVien: 0,
    TongTonKho: 0,
    DoanhThu: 0,
  })

  const filteredNV = React.useMemo(() => {
    const q = searchNV.trim().toLowerCase()
    return nhanVienList.filter((nv) => {
      if (branchFilter !== "ALL" && nv.MaCN !== branchFilter) return false
      if (!q) return true
      return (
        nv.MaNV.toLowerCase().includes(q) ||
        nv.HoTen.toLowerCase().includes(q) ||
        nv.ChucVu.toLowerCase().includes(q)
      )
    })
  }, [nhanVienList, branchFilter, searchNV])

  function openEditChiNhanh(cn: ChiNhanh) {
    setCnForm({
      MaCN: cn.MaCN,
      TenCN: cn.TenCN,
      DiaChi: cn.DiaChi,
      SoDienThoai: cn.SoDienThoai || "",
      SoNhanVien: cn.SoNhanVien ?? 0,
      TongTonKho: cn.TongTonKho ?? 0,
      DoanhThu: cn.DoanhThu ?? 0,
    })
    setCnDialog(true)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">
          Quản lý Chi nhánh & Danh sách Nhân sự
        </h2>
        <Badge variant="secondary" className="gap-1">
          <CopyCheckIcon className="size-3" />
          ChiNhanh: Nhân bản 3 Site
        </Badge>
        <Badge variant="outline" className="gap-1">
          <LockIcon className="size-3" />
          Chỉ sửa thông tin Chi nhánh (Khóa MaCN)
        </Badge>
      </div>

      {/* 3 Branch Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {chiNhanhList.map((cn) => (
          <Card key={cn.MaCN} size="sm">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Badge variant="default" className="font-mono">
                  {cn.MaCN}
                </Badge>
                <CardTitle>{cn.TenCN}</CardTitle>
              </div>
              <CardAction>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => openEditChiNhanh(cn)}
                >
                  <PencilIcon className="size-3" />
                  Sửa thông tin
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="space-y-1 text-muted-foreground">
                <p className="flex items-center gap-1.5">
                  <MapPinIcon className="size-3.5 shrink-0" />
                  <span>{cn.DiaChi}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <PhoneIcon className="size-3.5 shrink-0" />
                  <span className="font-mono">{cn.SoDienThoai || "—"}</span>
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-lg border bg-muted/40 p-2 text-center">
                <div>
                  <p className="text-[11px] text-muted-foreground">Nhân sự</p>
                  <p className="font-semibold">{cn.SoNhanVien}</p>
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground">Tồn kho</p>
                  <p className="font-semibold">{cn.TongTonKho}</p>
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground">Doanh thu</p>
                  <p className="truncate font-semibold text-primary">
                    {formatVND(cn.DoanhThu)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* NhanVien Read-Only Fragmented Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <CardTitle className="flex flex-wrap items-center gap-2">
                <Building2Icon className="size-4 text-primary" />
                Danh sách Nhân viên (NhanVien)
                <Badge variant="outline" className="gap-1">
                  <SplitIcon className="size-3" />
                  Phân mảnh ngang theo MaCN
                </Badge>
                <Badge variant="secondary" className="gap-1">
                  <EyeIcon className="size-3" />
                  Chỉ xem
                </Badge>
              </CardTitle>
              <CardDescription className="mt-1 font-mono text-xs">
                {branchFilter === "ALL"
                  ? "SELECT * FROM dbo.NhanVien"
                  : `SELECT * FROM dbo.NhanVien WHERE MaCN = '${branchFilter}'`}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-52">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Tìm mã NV, họ tên..."
                  value={searchNV}
                  onChange={(e) => setSearchNV(e.target.value)}
                  className="pl-8"
                />
              </div>
              <Select
                value={branchFilter}
                onValueChange={(v) => setBranchFilter(v ?? "ALL")}
              >
                <SelectTrigger className="w-44">
                  <SelectValue placeholder="Tất cả chi nhánh" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">
                    Tất cả 3 Site ({nhanVienList.length})
                  </SelectItem>
                  {chiNhanhList.map((c) => (
                    <SelectItem key={c.MaCN} value={c.MaCN}>
                      Site {c.MaCN} — {c.TenCN}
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
                <TableHead>Mã NV</TableHead>
                <TableHead>Họ và tên</TableHead>
                <TableHead>Chức vụ</TableHead>
                <TableHead>Chi nhánh (MaCN)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredNV.map((nv) => (
                <TableRow key={nv.MaNV}>
                  <TableCell className="font-mono font-semibold">
                    {nv.MaNV}
                  </TableCell>
                  <TableCell className="font-medium">{nv.HoTen}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        nv.ChucVu.includes("trưởng") ? "default" : "secondary"
                      }
                    >
                      {nv.ChucVu}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono font-medium">{nv.MaCN}</span>{" "}
                    <span className="text-muted-foreground">• {nv.TenCN}</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Safe Branch Edit Dialog (matching SanPham pattern) */}
      <Dialog open={cnDialog} onOpenChange={setCnDialog}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              startTransition(async () => {
                const res = await updateChiNhanhAction({
                  MaCN: cnForm.MaCN,
                  TenCN: cnForm.TenCN,
                  DiaChi: cnForm.DiaChi,
                  SoDienThoai: cnForm.SoDienThoai,
                })
                if (res.ok) {
                  notify({
                    title: "Cập nhật chi nhánh thành công",
                    description: res.message,
                    variant: "success",
                  })
                  setCnDialog(false)
                } else {
                  notify({
                    title: "Không thể cập nhật chi nhánh",
                    description: res.message,
                    variant: "error",
                  })
                }
              })
            }}
          >
            <FormDialogHeader>
              <DialogTitle>
                Cập nhật thông tin — Chi nhánh {cnForm.MaCN}
              </DialogTitle>
              <DialogDescription>
                Chỉ cập nhật tên hiển thị, địa chỉ và số điện thoại; khóa phân mảnh MaCN được cố định.
              </DialogDescription>
            </FormDialogHeader>

            <FormDialogBody>
              <FormSection
                variant="muted"
                title="Định danh & Chỉ số hiện tại (Cố định)"
                badge={
                  <Badge variant="outline" className="font-mono">
                    MaCN: {cnForm.MaCN}
                  </Badge>
                }
              >
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <p className="text-muted-foreground">Nhân sự</p>
                    <p className="mt-0.5 font-semibold text-foreground">
                      {cnForm.SoNhanVien} NV
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Tồn kho</p>
                    <p className="mt-0.5 font-semibold text-foreground">
                      {cnForm.TongTonKho} máy
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Doanh thu</p>
                    <p className="mt-0.5 font-mono font-semibold text-primary">
                      {formatVND(cnForm.DoanhThu)}
                    </p>
                  </div>
                </div>
              </FormSection>

              <FormSection
                variant="accent"
                title="Thông tin hành chính được phép sửa"
                badge={<Badge variant="secondary">Nhân bản 3 Site</Badge>}
              >
                <FormField label="Tên chi nhánh *">
                  <Input
                    className="h-9"
                    value={cnForm.TenCN}
                    onChange={(e) =>
                      setCnForm((f) => ({ ...f, TenCN: e.target.value }))
                    }
                    autoFocus
                    required
                  />
                </FormField>

                <FormField label="Địa chỉ cửa hàng *">
                  <Input
                    className="h-9"
                    value={cnForm.DiaChi}
                    onChange={(e) =>
                      setCnForm((f) => ({ ...f, DiaChi: e.target.value }))
                    }
                    required
                  />
                </FormField>

                <FormField label="Số điện thoại liên hệ">
                  <Input
                    className="h-9 font-mono"
                    value={cnForm.SoDienThoai}
                    placeholder="028..."
                    onChange={(e) =>
                      setCnForm((f) => ({
                        ...f,
                        SoDienThoai: e.target.value,
                      }))
                    }
                  />
                </FormField>
              </FormSection>
            </FormDialogBody>

            <FormDialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCnDialog(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Đang cập nhật..." : "Lưu thông tin"}
              </Button>
            </FormDialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
