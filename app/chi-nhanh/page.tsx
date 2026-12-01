import { getChiNhanhAndNhanVien } from "@/lib/queries"
import { ChiNhanhManager } from "@/components/chi-nhanh-manager"

export const dynamic = "force-dynamic"

export default async function ChiNhanhPage() {
  const { chiNhanhList, nhanVienList } = await getChiNhanhAndNhanVien()
  return (
    <ChiNhanhManager
      chiNhanhList={chiNhanhList}
      nhanVienList={nhanVienList}
    />
  )
}
