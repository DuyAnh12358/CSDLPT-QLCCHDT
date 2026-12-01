import { getBranchSyncComparison } from "@/lib/branch-queries"
import { BranchDongBoView } from "@/components/branch/branch-dong-bo-view"

export const dynamic = "force-dynamic"

export default async function Q1DongBoPage() {
  const data = await getBranchSyncComparison("Q1")
  return <BranchDongBoView data={data} />
}
