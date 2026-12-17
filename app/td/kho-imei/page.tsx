import { getBranchKhoAndChuyenData } from "@/lib/branch-queries"
import { BranchKhoImeiManager } from "@/components/branch/branch-kho-imei-manager"

export const dynamic = "force-dynamic"

export default async function TdKhoImeiPage() {
  const data = await getBranchKhoAndChuyenData("TD")

  return (
    <BranchKhoImeiManager
      branch="TD"
      tonKhoList={data.tonKhoList}
      imeis={data.imeis}
      phieuChuyenList={data.phieuChuyenList}
      sanPhamList={data.sanPhamList}
      staff={data.staff}
      branches={data.branches}
      tongOnline={data.tongOnline}
      tonKhoKhacCN={data.tonKhoKhacCN}
      chainStock={data.chainStock}
    />
  )
}
