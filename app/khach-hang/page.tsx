import { getKhachHangData } from "@/lib/queries"
import { KhachHangManager } from "@/components/khach-hang-manager"

export const dynamic = "force-dynamic"

export default async function KhachHangPage() {
  const { khachHangList, chiNhanhList } = await getKhachHangData()
  return (
    <KhachHangManager
      khachHangList={khachHangList}
      chiNhanhList={chiNhanhList}
    />
  )
}
