import { getBranchBaoHanhData } from "@/lib/branch-queries"
import { BranchBaoHanhManager } from "@/components/branch/branch-bao-hanh-manager"

export const dynamic = "force-dynamic"

export default async function TdBaoHanhPage() {
  const data = await getBranchBaoHanhData("TD")

  return (
    <BranchBaoHanhManager
      branch="TD"
      warranties={data.warranties}
      soldImeis={data.soldImeis}
      staff={data.staff}
      tongOnline={data.tongOnline}
      peerOnlineBranches={data.peerOnlineBranches}
    />
  )
}
