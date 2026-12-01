import { getReplicationAndFragmentationData } from "@/lib/queries"
import { PhanTanDongBoView } from "@/components/phan-tan-dong-bo-view"

export const dynamic = "force-dynamic"

export default async function PhanTanDongBoPage() {
  const data = await getReplicationAndFragmentationData()
  return <PhanTanDongBoView {...data} />
}
