"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangleIcon,
  HistoryIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  UserCheckIcon,
  UsersIcon,
} from "lucide-react"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import type { KhachHang, LichSuMuaHangResult, NhanVien } from "@/lib/types"
import { formatDateTime, formatVND } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  deleteBranchNhanVienAction,
  upsertBranchKhachHangAction,
  upsertBranchNhanVienAction,
} from "@/app/actions/branch-actions"
import { queryLichSuMuaHangAction } from "@/app/actions/distributed-query-actions"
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
  const { can, deniedReason } = useRole()
  const [isPending, startTransition] = React.useTransition()

  const canCreateCust = can("createCustomer")
  const canEditCust = can("editCustomer")
  const canManageStaff = can("manageStaff")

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

  // Distributed purchase history modal (sp_LichSuMuaHang)
  const [historyOpen, setHistoryOpen] = React.useState(false)
  const [historyTarget, setHistoryTarget] = React.useState<KhachHang | null>(
    null
  )
  const [historyData, setHistoryData] =
    React.useState<LichSuMuaHangResult | null>(null)
  const [historyLoading, setHistoryLoading] = React.useState(false)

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

  function handleOpenHistory(kh: KhachHang) {
    setHistoryTarget(kh)
    setHistoryData(null)
    setHistoryOpen(true)
    setHistoryLoading(true)
    startTransition(async () => {
      try {
        const res = await queryLichSuMuaHangAction(branch, kh.MaKH)
        setHistoryData(res)
      } finally {
        setHistoryLoading(false)
      }
    })
  }

  function handleSaveCustomer(e: React.FormEvent) {
    e.preventDefault()
    if (custMode === "create" && !canCreateCust) {
      notify({
        title: "Không có quyền thêm khách hàng",
        description: deniedReason("createCustomer"),
        variant: "error",
      })
      return
    }
    if (custMode === "edit" && !canEditCust) {
      notify({
        title: "Không có quyền chỉnh sửa khách hàng",
        description: deniedReason("editCustomer"),
        variant: "error",
      })
      return
    }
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
    if (!canManageStaff) {
      notify({
        title: "Không có quyền quản lý nhân viên",
        description: deniedReason("manageStaff"),
        variant: "error",
      })
      return
    }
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
    if (!canManageStaff) {
      notify({
        title: "Không có quyền xóa nhân viên",
        description: deniedReason("manageStaff"),
        variant: "error",
      })
      return
    }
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
                    Danh bạ Khách hàng
                  </CardTitle>
                  <CardDescription>
                    Tra cứu khách hàng toàn chuỗi và quản lý hồ sơ khách đăng ký
                    tại {cfg.shortName}.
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
                    disabled={!canCreateCust}
                    title={
                      canCreateCust
                        ? "Thêm khách hàng mới"
                        : deniedReason("createCustomer")
                    }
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
                      <TableHead className="text-right">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCust.map((kh) => {
                      const isOwnerBranch = kh.MaCN_Tao.trim() === branch
                      const editAllowed = isOwnerBranch && canEditCust
                      const editTooltip = !isOwnerBranch
                        ? `Chỉ chi nhánh tạo hồ sơ (${kh.MaCN_Tao}) mới được chỉnh sửa thông tin khách hàng này`
                        : !canEditCust
                          ? deniedReason("editCustomer")
                          : "Sửa hồ sơ khách hàng"

                      return (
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
                              variant={isOwnerBranch ? "default" : "secondary"}
                              className={
                                isOwnerBranch ? cfg.accent.solidBadge : ""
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
                            <div className="flex justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() => handleOpenHistory(kh)}
                                title="Xem lịch sử mua hàng trên toàn hệ thống"
                              >
                                <HistoryIcon className="size-3.5" />
                                Lịch sử mua
                              </Button>
                              <Button
                                variant="outline"
                                size="xs"
                                disabled={!editAllowed}
                                title={editTooltip}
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
                                {isOwnerBranch ? (
                                  <PencilIcon className="size-3.5" />
                                ) : (
                                  <LockIcon className="size-3.5" />
                                )}
                                Sửa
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

        <TabsContent value="staff" className="space-y-4">
          {!canManageStaff && (
            <Alert className="border-amber-500/40 bg-amber-500/5">
              <LockIcon className="text-amber-600" />
              <AlertTitle>Chế độ chỉ xem danh sách nhân sự</AlertTitle>
              <AlertDescription>{deniedReason("manageStaff")}</AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    Đội ngũ Nhân sự {cfg.shortName}
                  </CardTitle>
                  <CardDescription>
                    Nhân viên đã phát sinh hóa đơn hoặc phiếu nghiệp vụ sẽ không
                    thể xóa để bảo toàn lịch sử.
                  </CardDescription>
                </div>
                <Button
                  disabled={!canManageStaff}
                  title={
                    canManageStaff
                      ? "Thêm nhân viên mới"
                      : deniedReason("manageStaff")
                  }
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
                                disabled={!canManageStaff}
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
                                disabled={!canManageStaff || isPending || refs > 0}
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

      {/* Dialog: Distributed Customer Purchase History (sp_LichSuMuaHang) */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-3xl">
          <FormDialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <HistoryIcon className={cn("size-4", cfg.accent.text)} />
              Lịch sử mua hàng toàn chuỗi — {historyTarget?.HoTen} (
              <span className="font-mono">{historyTarget?.MaKH}</span>)
            </DialogTitle>
            <DialogDescription>
              Toàn bộ thiết bị khách hàng đã mua trên hệ thống CellphoneX.
            </DialogDescription>
          </FormDialogHeader>
          <FormDialogBody>
            {historyLoading ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Đang tải lịch sử mua hàng...
              </p>
            ) : !historyData ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Chưa có dữ liệu trả về.
              </p>
            ) : (
              <div className="space-y-4">
                {historyData.customer && (
                  <p className="text-xs text-muted-foreground">
                    SĐT:{" "}
                    <strong className="font-mono text-foreground">
                      {historyData.customer.SoDienThoai}
                    </strong>{" "}
                    • Đăng ký tại:{" "}
                    <strong className="text-foreground">
                      {historyData.customer.CuaHangTao}
                    </strong>
                  </p>
                )}

                {historyData.summary && (
                  <div className="grid grid-cols-3 gap-3 rounded-xl border bg-muted/30 p-3 text-center">
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Tổng máy đã mua
                      </p>
                      <p className="font-mono text-lg font-bold">
                        {historyData.summary.SoMayDaMua}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Số chi nhánh đã mua
                      </p>
                      <p className="font-mono text-lg font-bold">
                        {historyData.summary.SoCuaHangDaMua}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Tổng chi tiêu
                      </p>
                      <p
                        className={cn(
                          "font-mono text-lg font-bold",
                          cfg.accent.text
                        )}
                      >
                        {formatVND(historyData.summary.TongTien)}
                      </p>
                    </div>
                  </div>
                )}

                <div className="rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Chi nhánh</TableHead>
                        <TableHead>Mã HĐ / Ngày lập</TableHead>
                        <TableHead>Thiết bị & IMEI</TableHead>
                        <TableHead className="text-right">Đơn giá</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {historyData.items.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={4}
                            className="py-6 text-center text-sm text-muted-foreground"
                          >
                            Khách hàng chưa có giao dịch mua hàng nào.
                          </TableCell>
                        </TableRow>
                      ) : (
                        historyData.items.map((item, idx) => (
                          <TableRow
                            key={`${item.Nguon}-${item.MaHD ?? "off"}-${item.IMEI ?? idx}`}
                          >
                            <TableCell className="font-mono font-semibold">
                              <Badge variant="outline">
                                {item.CuaHangBan || "—"}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {item.GhiChu ? (
                                <Badge
                                  variant="outline"
                                  className="gap-1 border-amber-500/40 text-amber-600 dark:text-amber-400"
                                >
                                  <AlertTriangleIcon className="size-3" />
                                  Chi nhánh ngoại tuyến
                                </Badge>
                              ) : (
                                <>
                                  <p className="font-mono text-xs font-semibold">
                                    {item.MaHD}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {formatDateTime(item.NgayLap)}
                                  </p>
                                </>
                              )}
                            </TableCell>
                            <TableCell>
                              {item.IMEI ? (
                                <>
                                  <p className="text-sm font-medium">
                                    {item.TenSP}
                                  </p>
                                  <p className="font-mono text-xs text-muted-foreground">
                                    {item.IMEI}
                                  </p>
                                </>
                              ) : (
                                "—"
                              )}
                            </TableCell>
                            <TableCell className="text-right font-mono font-semibold">
                              {item.DonGia !== null
                                ? formatVND(item.DonGia)
                                : "—"}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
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

      {/* Dialog: Customer */}
      <Dialog open={custOpen} onOpenChange={setCustOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
          <form onSubmit={handleSaveCustomer}>
            <FormDialogHeader>
              <DialogTitle>
                {custMode === "create"
                  ? "Thêm Khách hàng mới"
                  : `Cập nhật Khách hàng ${custForm.MaKH}`}
              </DialogTitle>
              <DialogDescription>
                {custMode === "create"
                  ? `Tạo mới hồ sơ khách hàng tại Chi nhánh ${cfg.shortName}.`
                  : "Cập nhật thông tin liên hệ của khách hàng."}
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
                    maxLength={100}
                    required
                  />
                </FormField>
                <FormField label="Số điện thoại">
                  <Input
                    value={custForm.SoDienThoai}
                    onChange={(e) =>
                      setCustForm((p) => ({ ...p, SoDienThoai: e.target.value }))
                    }
                    maxLength={15}
                    required
                  />
                </FormField>
                <FormField label="Địa chỉ">
                  <Input
                    value={custForm.DiaChi}
                    onChange={(e) =>
                      setCustForm((p) => ({ ...p, DiaChi: e.target.value }))
                    }
                    maxLength={200}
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
                  ? `Thêm Nhân viên ${cfg.shortName}`
                  : `Cập nhật Nhân viên ${staffForm.MaNV}`}
              </DialogTitle>
              <DialogDescription>
                Quản lý thông tin nhân sự làm việc tại Chi nhánh {cfg.shortName}.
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
                    maxLength={100}
                    required
                  />
                </FormField>
                <FormField label="Chức vụ" hint="Tối đa 30 ký tự.">
                  <Input
                    value={staffForm.ChucVu}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, ChucVu: e.target.value }))
                    }
                    maxLength={30}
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
