import { getSanPhamList } from "@/lib/queries"
import { SanPhamManager } from "@/components/san-pham-manager"

export const dynamic = "force-dynamic"

export default async function SanPhamPage() {
  const items = await getSanPhamList()
  return <SanPhamManager initialItems={items} />
}
