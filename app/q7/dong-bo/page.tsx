import { getBranchSyncComparison } from "@/lib/branch-queries"
import { BranchDongBoView } from "@/components/branch/branch-dong-bo-view"

export const dynamic = "force-dynamic"

export default async function Q7DongBoPage() {
  const data = await getBranchSyncComparison("Q7")
  return <BranchDongBoView data={data} />
}
