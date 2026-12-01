import { getBranchBanHangData } from "@/lib/branch-queries"
import { BranchBanHangManager } from "@/components/branch/branch-ban-hang-manager"

export const dynamic = "force-dynamic"

export default async function Q1BanHangPage() {
  const data = await getBranchBanHangData("Q1")

  return (
    <BranchBanHangManager
      branch="Q1"
      availableImeis={data.availableImeis}
      customers={data.customers}
      staff={data.staff}
      invoices={data.invoices}
    />
  )
}
