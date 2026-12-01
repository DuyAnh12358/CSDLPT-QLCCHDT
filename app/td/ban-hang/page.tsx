import { getBranchBanHangData } from "@/lib/branch-queries"
import { BranchBanHangManager } from "@/components/branch/branch-ban-hang-manager"

export const dynamic = "force-dynamic"

export default async function TdBanHangPage() {
  const data = await getBranchBanHangData("TD")

  return (
    <BranchBanHangManager
      branch="TD"
      availableImeis={data.availableImeis}
      customers={data.customers}
      staff={data.staff}
      invoices={data.invoices}
    />
  )
}
