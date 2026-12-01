import { getTonKhoIMEIData } from "@/lib/queries"
import { TonKhoIMEIManager } from "@/components/ton-kho-imei-manager"

export const dynamic = "force-dynamic"

export default async function TonKhoIMEIPage() {
  const data = await getTonKhoIMEIData()
  return (
    <TonKhoIMEIManager
      tonKhoList={data.tonKhoList}
      imeiList={data.imeiList}
      phieuChuyenList={data.phieuChuyenList}
      chiNhanhList={data.chiNhanhList}
    />
  )
}
