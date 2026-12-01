import { getBranchKhachHangNhanSuData } from "@/lib/branch-queries"
import { BranchKhachHangNhanSuManager } from "@/components/branch/branch-khach-hang-nhan-su-manager"

export const dynamic = "force-dynamic"

export default async function Q1KhachHangNhanSuPage() {
  const data = await getBranchKhachHangNhanSuData("Q1")

  return (
    <BranchKhachHangNhanSuManager
      branch="Q1"
      customers={data.customers}
      staff={data.staff}
      staffRefCount={data.staffRefCount}
    />
  )
}
