"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  PencilIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  UserCheckIcon,
  UsersIcon,
} from "lucide-react"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import type { KhachHang, NhanVien } from "@/lib/types"
import { formatDateTime, formatVND } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  deleteBranchNhanVienAction,
  upsertBranchKhachHangAction,
  upsertBranchNhanVienAction,
} from "@/app/actions/branch-actions"
import { useNotify } from "@/components/notify-provider"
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export function BranchKhachHangNhanSuManager({
  branch,
  customers,
  staff,
  staffRefCount,
}: {
  branch: BranchCode
  customers: KhachHang[]
  staff: NhanVien[]
  staffRefCount: Record<string, number>
}) {
  const cfg = BRANCH_CONFIGS[branch]
  const router = useRouter()
  const { notify } = useNotify()
  const [isPending, startTransition] = React.useTransition()

  const [custSearch, setCustSearch] = React.useState("")
  const [onlyLocalCust, setOnlyLocalCust] = React.useState(false)

  const [custOpen, setCustOpen] = React.useState(false)
  const [custMode, setCustMode] = React.useState<"create" | "edit">("create")
  const [custForm, setCustForm] = React.useState({
    MaKH: "",
    HoTen: "",
    SoDienThoai: "",
    DiaChi: "",
  })

  const [staffOpen, setStaffOpen] = React.useState(false)
  const [staffMode, setStaffMode] = React.useState<"create" | "edit">("create")
  const [staffForm, setStaffForm] = React.useState({
    MaNV: "",
    HoTen: "",
    ChucVu: "Bán hàng",
  })

  const filteredCust = React.useMemo(() => {
    const q = custSearch.trim().toLowerCase()
    return customers.filter((c) => {
      if (onlyLocalCust && c.MaCN_Tao !== branch) return false
      if (!q) return true
      return (
        c.MaKH.toLowerCase().includes(q) ||
        c.HoTen.toLowerCase().includes(q) ||
        c.SoDienThoai.toLowerCase().includes(q)
      )
    })
  }, [customers, custSearch, onlyLocalCust, branch])

  function handleSaveCustomer(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const res = await upsertBranchKhachHangAction(branch, {
        mode: custMode,
        MaKH: custMode === "edit" ? custForm.MaKH : undefined,
        HoTen: custForm.HoTen,
        SoDienThoai: custForm.SoDienThoai,
        DiaChi: custForm.DiaChi,
      })
      if (res.ok) {
        setCustOpen(false)
        notify({
          title:
            custMode === "create"
              ? "Đã thêm khách hàng"
              : "Đã cập nhật khách hàng",
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Lỗi lưu khách hàng",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  function handleSaveStaff(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const res = await upsertBranchNhanVienAction(branch, {
        mode: staffMode,
        MaNV: staffMode === "edit" ? staffForm.MaNV : undefined,
        HoTen: staffForm.HoTen,
        ChucVu: staffForm.ChucVu,
      })
      if (res.ok) {
        setStaffOpen(false)
        notify({
          title:
            staffMode === "create"
              ? `Đã thêm nhân viên ${cfg.code}`
              : `Đã cập nhật nhân viên ${cfg.code}`,
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Lỗi lưu nhân viên",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  function handleDeleteStaff(maNV: string) {
    startTransition(async () => {
      const res = await deleteBranchNhanVienAction(branch, { MaNV: maNV })
      if (res.ok) {
        notify({
          title: "Đã xóa nhân viên",
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Không thể xóa nhân viên",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  return (
    <div className="space-y-6">
      <Tabs defaultValue="customers" className="space-y-4">
        <TabsList>
          <TabsTrigger value="customers" className="gap-1.5">
            <UsersIcon className="size-3.5" />
            Khách hàng ({customers.length})
          </TabsTrigger>
          <TabsTrigger value="staff" className="gap-1.5">
            <UserCheckIcon className="size-3.5" />
            Nhân sự {cfg.shortName} ({staff.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="customers">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    Danh bạ Khách hàng (Nhân bản toàn chuỗi)
                  </CardTitle>
                  <CardDescription>
                    Khách mới tạo tại {cfg.shortName} nhận mã{" "}
                    <code className="font-mono">{cfg.prefixes.kh}xxxx</code> với{" "}
                    <code className="font-mono">
                      MaCN_Tao = &apos;{cfg.code}&apos;
                    </code>
                    .
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-56">
                    <SearchIcon className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={custSearch}
                      onChange={(e) => setCustSearch(e.target.value)}
                      placeholder="Tìm tên, SĐT, mã KH..."
                      className="pl-9"
                    />
                  </div>
                  <Button
                    variant={onlyLocalCust ? "default" : "outline"}
                    size="sm"
                    className={onlyLocalCust ? cfg.accent.solidButton : ""}
                    onClick={() => setOnlyLocalCust((v) => !v)}
                  >
                    {onlyLocalCust
                      ? `Đang lọc: Tạo tại ${cfg.code}`
                      : `Chỉ hiện tạo tại ${cfg.code}`}
                  </Button>
                  <Button
                    onClick={() => {
                      setCustMode("create")
                      setCustForm({
                        MaKH: "",
                        HoTen: "",
                        SoDienThoai: "",
                        DiaChi: "",
                      })
                      setCustOpen(true)
                    }}
                    className={cfg.accent.solidButton}
                  >
                    <PlusIcon className="size-4" />
                    Thêm Khách hàng
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mã KH</TableHead>
                      <TableHead>Khách hàng</TableHead>
                      <TableHead>Nơi tạo</TableHead>
                      <TableHead className="text-right">
                        HĐ tại {cfg.code}
                      </TableHead>
                      <TableHead className="text-right">
                        Chi tiêu tại {cfg.code}
                      </TableHead>
                      <TableHead className="text-right">Sửa</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCust.map((kh) => (
                      <TableRow key={kh.MaKH}>
                        <TableCell className="font-mono text-xs font-semibold">
                          {kh.MaKH}
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium">{kh.HoTen}</p>
                          <p className="text-xs text-muted-foreground">
                            {kh.SoDienThoai}
                            {kh.DiaChi ? ` • ${kh.DiaChi}` : ""}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              kh.MaCN_Tao === branch ? "default" : "secondary"
                            }
                            className={
                              kh.MaCN_Tao === branch
                                ? cfg.accent.solidBadge
                                : ""
                            }
                          >
                            {kh.MaCN_Tao}
                          </Badge>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {formatDateTime(kh.NgayTao)}
                          </p>
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {kh.SoHoaDon ?? 0}
                        </TableCell>
                        <TableCell className="text-right font-mono font-medium">
                          {formatVND(kh.TongChiTieu ?? 0)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => {
                              setCustMode("edit")
                              setCustForm({
                                MaKH: kh.MaKH,
                                HoTen: kh.HoTen,
                                SoDienThoai: kh.SoDienThoai,
                                DiaChi: kh.DiaChi || "",
                              })
                              setCustOpen(true)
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

        <TabsContent value="staff">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    Đội ngũ Nhân viên Chi nhánh {cfg.shortName} (Phân mảnh{" "}
                    <code className="font-mono">MaCN = &apos;{cfg.code}&apos;</code>)
                  </CardTitle>
                  <CardDescription>
                    Nhân viên đã phát sinh hóa đơn/phiếu bảo hành/phiếu chuyển sẽ
                    được bảo vệ không thể xóa.
                  </CardDescription>
                </div>
                <Button
                  onClick={() => {
                    setStaffMode("create")
                    setStaffForm({ MaNV: "", HoTen: "", ChucVu: "Bán hàng" })
                    setStaffOpen(true)
                  }}
                  className={cfg.accent.solidButton}
                >
                  <PlusIcon className="size-4" />
                  Thêm Nhân viên {cfg.code}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mã NV</TableHead>
                      <TableHead>Họ và tên</TableHead>
                      <TableHead>Chức vụ</TableHead>
                      <TableHead className="text-right">
                        Chứng từ đã lập
                      </TableHead>
                      <TableHead className="text-right">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {staff.map((nv) => {
                      const refs = staffRefCount[nv.MaNV] ?? 0
                      return (
                        <TableRow key={nv.MaNV}>
                          <TableCell className="font-mono text-xs font-semibold">
                            {nv.MaNV}
                          </TableCell>
                          <TableCell className="text-sm font-medium">
                            {nv.HoTen}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{nv.ChucVu}</Badge>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            {refs}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() => {
                                  setStaffMode("edit")
                                  setStaffForm({
                                    MaNV: nv.MaNV,
                                    HoTen: nv.HoTen,
                                    ChucVu: nv.ChucVu,
                                  })
                                  setStaffOpen(true)
                                }}
                              >
                                <PencilIcon className="size-3.5" />
                                Sửa
                              </Button>
                              <Button
                                variant="ghost"
                                size="xs"
                                className="text-destructive hover:text-destructive"
                                disabled={isPending || refs > 0}
                                title={
                                  refs > 0
                                    ? "Không thể xóa nhân viên đã lập chứng từ"
                                    : "Xóa nhân viên"
                                }
                                onClick={() => handleDeleteStaff(nv.MaNV)}
                              >
                                <Trash2Icon className="size-3.5" />
                              </Button>
                            </div>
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
      </Tabs>

      {/* Dialog: Customer */}
      <Dialog open={custOpen} onOpenChange={setCustOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
          <form onSubmit={handleSaveCustomer}>
            <FormDialogHeader>
              <DialogTitle>
                {custMode === "create"
                  ? `Thêm Khách hàng mới (${cfg.prefixes.kh})`
                  : `Cập nhật Khách hàng ${custForm.MaKH}`}
              </DialogTitle>
              <DialogDescription>
                {custMode === "create"
                  ? `Tự động cấp mã ${cfg.prefixes.kh}xxxx và gán MaCN_Tao = '${cfg.code}'.`
                  : "Mã khách hàng được giữ cố định để đảm bảo toàn vẹn khóa ngoại."}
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
                    required
                  />
                </FormField>
                <FormField label="Số điện thoại">
                  <Input
                    value={custForm.SoDienThoai}
                    onChange={(e) =>
                      setCustForm((p) => ({ ...p, SoDienThoai: e.target.value }))
                    }
                    required
                  />
                </FormField>
                <FormField label="Địa chỉ">
                  <Input
                    value={custForm.DiaChi}
                    onChange={(e) =>
                      setCustForm((p) => ({ ...p, DiaChi: e.target.value }))
                    }
                  />
                </FormField>
              </FormSection>
            </FormDialogBody>
            <FormDialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCustOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className={cfg.accent.solidButton}
                disabled={isPending}
              >
                Lưu Khách hàng
              </Button>
            </FormDialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Staff */}
      <Dialog open={staffOpen} onOpenChange={setStaffOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
          <form onSubmit={handleSaveStaff}>
            <FormDialogHeader>
              <DialogTitle>
                {staffMode === "create"
                  ? `Thêm Nhân viên ${cfg.shortName} (${cfg.prefixes.nv})`
                  : `Cập nhật Nhân viên ${staffForm.MaNV}`}
              </DialogTitle>
              <DialogDescription>
                Nhân sự thuộc phân mảnh{" "}
                <code className="font-mono">MaCN = &apos;{cfg.code}&apos;</code>.
              </DialogDescription>
            </FormDialogHeader>
            <FormDialogBody>
              <FormSection title="Hồ sơ nhân viên" variant="muted">
                <FormField label="Họ và tên">
                  <Input
                    value={staffForm.HoTen}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, HoTen: e.target.value }))
                    }
                    required
                  />
                </FormField>
                <FormField label="Chức vụ">
                  <Input
                    value={staffForm.ChucVu}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, ChucVu: e.target.value }))
                    }
                    placeholder="Bán hàng / Kỹ thuật / Cửa hàng trưởng"
                    required
                  />
                </FormField>
              </FormSection>
            </FormDialogBody>
            <FormDialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setStaffOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className={cn(cfg.accent.solidButton)}
                disabled={isPending}
              >
                Lưu Nhân viên
              </Button>
            </FormDialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
