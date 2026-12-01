import { getBranchKhachHangNhanSuData } from "@/lib/branch-queries"
import { BranchKhachHangNhanSuManager } from "@/components/branch/branch-khach-hang-nhan-su-manager"

export const dynamic = "force-dynamic"

export default async function Q7KhachHangNhanSuPage() {
  const data = await getBranchKhachHangNhanSuData("Q7")

  return (
    <BranchKhachHangNhanSuManager
      branch="Q7"
      customers={data.customers}
      staff={data.staff}
      staffRefCount={data.staffRefCount}
    />
  )
}
