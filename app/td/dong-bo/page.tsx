import { getBranchSyncComparison } from "@/lib/branch-queries"
import { BranchDongBoView } from "@/components/branch/branch-dong-bo-view"

export const dynamic = "force-dynamic"

export default async function TdDongBoPage() {
  const data = await getBranchSyncComparison("TD")
  return <BranchDongBoView data={data} />
}
