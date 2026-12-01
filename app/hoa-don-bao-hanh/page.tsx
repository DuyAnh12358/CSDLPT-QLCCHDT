import { getHoaDonBaoHanhData } from "@/lib/queries"
import { HoaDonBaoHanhManager } from "@/components/hoa-don-bao-hanh-manager"

export const dynamic = "force-dynamic"

export default async function HoaDonBaoHanhPage() {
  const data = await getHoaDonBaoHanhData()
  return (
    <HoaDonBaoHanhManager
      hoaDonList={data.hoaDonList}
      baoHanhList={data.baoHanhList}
      chiNhanhList={data.chiNhanhList}
    />
  )
}
