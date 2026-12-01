import { getBranchKhachHangNhanSuData } from "@/lib/branch-queries"
import { BranchKhachHangNhanSuManager } from "@/components/branch/branch-khach-hang-nhan-su-manager"

export const dynamic = "force-dynamic"

export default async function TdKhachHangNhanSuPage() {
  const data = await getBranchKhachHangNhanSuData("TD")

  return (
    <BranchKhachHangNhanSuManager
      branch="TD"
      customers={data.customers}
      staff={data.staff}
      staffRefCount={data.staffRefCount}
    />
  )
}
