"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  CheckCircle2Icon,
  GlobeIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  ShieldCheckIcon,
  WifiOffIcon,
  WrenchIcon,
} from "lucide-react"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import type { NhanVien, PhieuBaoHanhItem } from "@/lib/types"
import type { GlobalSoldImeiLookup } from "@/lib/branch-queries"
import { formatDate, formatDateTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  createBranchBaoHanhAction,
  updateBranchBaoHanhAction,
} from "@/app/actions/branch-actions"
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
import { Textarea } from "@/components/ui/textarea"

export function BranchBaoHanhManager({
  branch,
  warranties,
  soldImeis,
  staff,
  tongOnline,
  peerOnlineBranches = [],
}: {
  branch: BranchCode
  warranties: PhieuBaoHanhItem[]
  soldImeis: GlobalSoldImeiLookup[]
  staff: NhanVien[]
  tongOnline: boolean
  peerOnlineBranches?: BranchCode[]
}) {
  const cfg = BRANCH_CONFIGS[branch]
  const router = useRouter()
  const { notify } = useNotify()
  const { can, deniedReason } = useRole()
  const [isPending, startTransition] = React.useTransition()
  const canWarranty = can("warranty")

  const [lookupQuery, setLookupQuery] = React.useState("")
  const [createOpen, setCreateOpen] = React.useState(false)
  const [createForm, setCreateForm] = React.useState({
    IMEI: soldImeis[0]?.IMEI || "",
    MaNV_TiepNhan: staff[0]?.MaNV || "",
    MoTaLoi: "",
  })

  const [editItem, setEditItem] = React.useState<PhieuBaoHanhItem | null>(null)
  const [editStatus, setEditStatus] = React.useState<
    "TIEP_NHAN" | "DANG_SUA" | "DA_TRA"
  >("DANG_SUA")
  const [editNote, setEditNote] = React.useState("")

  const matchedLookup = React.useMemo(() => {
    const q = lookupQuery.trim().toLowerCase()
    if (!q) return []
    return soldImeis.filter(
      (s) =>
        s.IMEI.toLowerCase().includes(q) ||
        s.TenSP.toLowerCase().includes(q) ||
        (s.TenKH && s.TenKH.toLowerCase().includes(q)) ||
        (s.SoDienThoaiKH && s.SoDienThoaiKH.includes(q))
    )
  }, [soldImeis, lookupQuery])

  function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!canWarranty) {
      notify({
        title: "Không có quyền tiếp nhận bảo hành",
        description: deniedReason("warranty"),
        variant: "error",
      })
      return
    }
    startTransition(async () => {
      const res = await createBranchBaoHanhAction(branch, createForm)
      if (res.ok) {
        setCreateOpen(false)
        setCreateForm((p) => ({ ...p, MoTaLoi: "" }))
        notify({
          title: "Tiếp nhận bảo hành thành công",
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Không thể tạo phiếu bảo hành",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  function handleUpdateStatus(e: React.FormEvent) {
    e.preventDefault()
    if (!editItem) return
    startTransition(async () => {
      const res = await updateBranchBaoHanhAction(branch, {
        MaPBH: editItem.MaPBH,
        TrangThai: editStatus,
        MoTaLoi: editNote,
      })
      if (res.ok) {
        setEditItem(null)
        notify({
          title: "Đã cập nhật phiếu bảo hành",
          description: res.message,
          variant: "success",
        })
        router.refresh()
      } else {
        notify({
          title: "Lỗi cập nhật bảo hành",
          description: res.message,
          variant: "error",
        })
      }
    })
  }

  const chosenStaff = staff.find((s) => s.MaNV === createForm.MaNV_TiepNhan)

  return (
    <div className="space-y-6">
      {!canWarranty && (
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <LockIcon className="text-amber-600" />
          <AlertTitle>Chế độ chỉ tra cứu bảo hành</AlertTitle>
          <AlertDescription>{deniedReason("warranty")}</AlertDescription>
        </Alert>
      )}

      {!tongOnline && peerOnlineBranches.length === 0 && (
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <WifiOffIcon className="text-amber-600" />
          <AlertTitle>Tạm mất kết nối tới các chi nhánh khác</AlertTitle>
          <AlertDescription>
            Hiện chỉ tra cứu được máy bán tại {cfg.shortName}. Nhân viên vẫn có
            thể nhập trực tiếp IMEI 15 số để tiếp nhận bảo hành.
          </AlertDescription>
        </Alert>
      )}

      {/* Cross-branch IMEI Lookup */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                <GlobeIcon className={cn("size-4", cfg.accent.text)} />
                Tra cứu IMEI & Tiếp nhận Bảo hành
              </CardTitle>
              <CardDescription>
                Kiểm tra thông tin mua hàng và thời hạn bảo hành của thiết bị
                trên toàn hệ thống chi nhánh.
              </CardDescription>
            </div>
            <Button
              disabled={!canWarranty}
              title={
                canWarranty
                  ? "Tiếp nhận bảo hành mới"
                  : deniedReason("warranty")
              }
              onClick={() => setCreateOpen(true)}
              className={cfg.accent.solidButton}
            >
              <PlusIcon className="size-4" />
              Tiếp nhận Bảo hành mới
            </Button>
          </div>
          <div className="relative pt-2">
            <SearchIcon className="absolute top-1/2 left-3 size-4 -translate-y-0.5 text-muted-foreground" />
            <Input
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Nhập IMEI, Tên khách hàng, SĐT hoặc Tên máy để kiểm tra nguồn gốc mua hàng..."
              className="pl-9"
            />
          </div>
        </CardHeader>
        {lookupQuery.trim() && (
          <CardContent>
            <div className="rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>IMEI</TableHead>
                    <TableHead>Sản phẩm / BH</TableHead>
                    <TableHead>Nơi mua gốc</TableHead>
                    <TableHead>Khách hàng</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matchedLookup.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="py-6 text-center text-sm text-muted-foreground"
                      >
                        Không tìm thấy IMEI khớp trong danh sách máy đã bán.
                      </TableCell>
                    </TableRow>
                  ) : (
                    matchedLookup.slice(0, 8).map((item) => (
                      <TableRow key={item.IMEI}>
                        <TableCell className="font-mono text-xs font-medium">
                          {item.IMEI}
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium">{item.TenSP}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span>BH {item.ThoiHanBH} tháng</span>
                            {item.HetHanBaoHanh && (
                              <Badge
                                variant={
                                  item.ConHanBH === false
                                    ? "destructive"
                                    : "secondary"
                                }
                                className="text-[10px]"
                              >
                                {item.ConHanBH === false
                                  ? `Hết hạn (${formatDate(item.HetHanBaoHanh)})`
                                  : `Còn hạn đến ${formatDate(item.HetHanBaoHanh)}`}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              item.MaCN_Mua === branch ? "secondary" : "outline"
                            }
                          >
                            {item.MaCN_Mua} • {item.TenCN_Mua}
                          </Badge>
                          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                            {item.MaHD || "—"} • {formatDate(item.NgayBan)}
                          </p>
                        </TableCell>
                        <TableCell className="text-sm">
                          {item.TenKH || "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={!canWarranty}
                            onClick={() => {
                              setCreateForm((p) => ({ ...p, IMEI: item.IMEI }))
                              setCreateOpen(true)
                            }}
                          >
                            <WrenchIcon className="size-3.5" />
                            Nhận BH
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Warranty Tickets List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Danh sách Phiếu Bảo hành tiếp nhận tại {cfg.shortName} (
            {warranties.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {warranties.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-10 text-center">
              <ShieldCheckIcon className="mb-2 size-8 text-muted-foreground/60" />
              <p className="text-sm font-medium">
                Chưa có phiếu bảo hành nào tại {cfg.shortName}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Bấm &quot;Tiếp nhận Bảo hành mới&quot; để lập phiếu bảo hành cho
                khách hàng.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã PBH</TableHead>
                    <TableHead>IMEI & Thiết bị</TableHead>
                    <TableHead>Nơi mua gốc</TableHead>
                    <TableHead>Mô tả lỗi</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead>Ngày nhận / trả</TableHead>
                    <TableHead className="text-right">Cập nhật</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {warranties.map((w) => (
                    <TableRow key={w.MaPBH}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {w.MaPBH}
                      </TableCell>
                      <TableCell>
                        <p className="font-mono text-xs font-medium">{w.IMEI}</p>
                        <p className="text-xs text-muted-foreground">
                          {w.TenSP}
                        </p>
                      </TableCell>
                      <TableCell>
                        {w.MaCN_MuaGoc ? (
                          <div>
                            <Badge
                              variant={
                                w.MaCN_MuaGoc === branch
                                  ? "secondary"
                                  : "outline"
                              }
                            >
                              {w.MaCN_MuaGoc === branch
                                ? `Mua tại ${cfg.shortName}`
                                : `Mua tại ${w.MaCN_MuaGoc}`}
                            </Badge>
                            {w.TenKH && (
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {w.TenKH}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            —
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-xs text-sm">
                        {w.MoTaLoi}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            w.TrangThai === "DA_TRA"
                              ? "secondary"
                              : w.TrangThai === "DANG_SUA"
                                ? "outline"
                                : "default"
                          }
                          className={
                            w.TrangThai === "TIEP_NHAN"
                              ? cfg.accent.solidBadge
                              : ""
                          }
                        >
                          {w.TrangThai}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <p>Nhận: {formatDateTime(w.NgayNhan)}</p>
                        {w.NgayTra && <p>Trả: {formatDateTime(w.NgayTra)}</p>}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={!canWarranty}
                          onClick={() => {
                            setEditItem(w)
                            setEditStatus(
                              (w.TrangThai as
                                | "TIEP_NHAN"
                                | "DANG_SUA"
                                | "DA_TRA") || "DANG_SUA"
                            )
                            setEditNote(w.MoTaLoi)
                          }}
                        >
                          <PencilIcon className="size-3.5" />
                          Trạng thái
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog: Create Warranty */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
          <form onSubmit={handleCreate}>
            <FormDialogHeader>
              <DialogTitle>Tiếp nhận Bảo hành tại {cfg.shortName}</DialogTitle>
              <DialogDescription>
                Nhập IMEI và tình trạng lỗi để lập phiếu tiếp nhận bảo hành.
              </DialogDescription>
            </FormDialogHeader>
            <FormDialogBody>
              <FormSection title="Thông tin thiết bị & nhân viên" variant="muted">
                <FormField label="Chọn nhanh IMEI đã bán trên toàn chuỗi">
                  <Select
                    value={
                      soldImeis.some((s) => s.IMEI === createForm.IMEI)
                        ? createForm.IMEI
                        : ""
                    }
                    onValueChange={(v) => {
                      if (v !== null) setCreateForm((p) => ({ ...p, IMEI: v }))
                    }}
                  >
                    <SelectTrigger className="w-full bg-background">
                      <SelectValue placeholder="Hoặc nhập IMEI thủ công bên dưới">
                        {createForm.IMEI || "Chọn IMEI đã bán"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {soldImeis.map((s) => (
                        <SelectItem key={s.IMEI} value={s.IMEI}>
                          {s.IMEI} — {s.TenSP} ({s.MaCN_Mua})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField label="Mã IMEI (15 chữ số)">
                  <Input
                    value={createForm.IMEI}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, IMEI: e.target.value }))
                    }
                    placeholder="356100000000011"
                    className="font-mono"
                    required
                  />
                </FormField>

                <FormField label={`Nhân viên tiếp nhận (${cfg.code})`}>
                  <Select
                    value={createForm.MaNV_TiepNhan}
                    onValueChange={(v) => {
                      if (v !== null)
                        setCreateForm((p) => ({ ...p, MaNV_TiepNhan: v }))
                    }}
                  >
                    <SelectTrigger className="w-full bg-background">
                      <SelectValue>
                        {chosenStaff
                          ? `${chosenStaff.MaNV} — ${chosenStaff.HoTen}`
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

                <FormField label="Mô tả tình trạng lỗi">
                  <Textarea
                    rows={3}
                    value={createForm.MoTaLoi}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, MoTaLoi: e.target.value }))
                    }
                    placeholder="VD: Loa rè khi gọi điện, bảo hành thay loa..."
                    required
                  />
                </FormField>
              </FormSection>
            </FormDialogBody>
            <FormDialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className={cfg.accent.solidButton}
                disabled={isPending}
              >
                <CheckCircle2Icon className="size-4" />
                Tạo Phiếu Bảo hành
              </Button>
            </FormDialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Update Warranty Status */}
      <Dialog
        open={!!editItem}
        onOpenChange={(open) => {
          if (!open) setEditItem(null)
        }}
      >
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
          <form onSubmit={handleUpdateStatus}>
            <FormDialogHeader>
              <DialogTitle className="font-mono">
                Cập nhật Phiếu {editItem?.MaPBH}
              </DialogTitle>
              <DialogDescription>
                IMEI: <code className="font-mono">{editItem?.IMEI}</code>. Khi
                chuyển sang Đã trả khách, hệ thống tự động ghi nhận ngày trả máy.
              </DialogDescription>
            </FormDialogHeader>
            <FormDialogBody>
              <FormSection title="Tiến độ xử lý" variant="muted">
                <FormField label="Trạng thái mới">
                  <Select
                    value={editStatus}
                    onValueChange={(v) => {
                      if (v !== null)
                        setEditStatus(
                          v as "TIEP_NHAN" | "DANG_SUA" | "DA_TRA"
                        )
                    }}
                  >
                    <SelectTrigger className="w-full bg-background">
                      <SelectValue>{editStatus}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TIEP_NHAN">TIEP_NHAN (Mới nhận)</SelectItem>
                      <SelectItem value="DANG_SUA">DANG_SUA (Đang sửa chữa)</SelectItem>
                      <SelectItem value="DA_TRA">DA_TRA (Đã trả khách)</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField label="Ghi chú tình trạng / kết quả xử lý">
                  <Textarea
                    rows={3}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                  />
                </FormField>
              </FormSection>
            </FormDialogBody>
            <FormDialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditItem(null)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className={cfg.accent.solidButton}
                disabled={isPending}
              >
                Lưu Trạng thái
              </Button>
            </FormDialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
