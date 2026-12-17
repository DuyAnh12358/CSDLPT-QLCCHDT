import { getBranchBaoHanhData } from "@/lib/branch-queries"
import { BranchBaoHanhManager } from "@/components/branch/branch-bao-hanh-manager"

export const dynamic = "force-dynamic"

export default async function Q1BaoHanhPage() {
  const data = await getBranchBaoHanhData("Q1")

  return (
    <BranchBaoHanhManager
      branch="Q1"
      warranties={data.warranties}
      soldImeis={data.soldImeis}
      staff={data.staff}
      tongOnline={data.tongOnline}
      peerOnlineBranches={data.peerOnlineBranches}
    />
  )
}
