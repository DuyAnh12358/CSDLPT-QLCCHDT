import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import { getBranchPool, getTongDbInfo, getTongPool, withTimeout } from "@/lib/db"
import type {
  ChiNhanh,
  ChiTietHoaDonItem,
  DienThoaiIMEI,
  DoanhThuChiNhanh,
  FragmentationIntegrityStats,
  HoaDonSummary,
  KhachHang,
  LinkedServerStatus,
  MergePublicationInfo,
  NhanVien,
  PhieuBaoHanhItem,
  PhieuChuyenItem,
  SanPham,
  TonKhoItem,
} from "@/lib/types"

export interface ConnectionHealth {
  connected: boolean
  latencyMs: number
  serverEndpoint: string
  serverInstance: string
  database: string
  user: string
  canWrite: boolean
  error?: string
}

export async function getConnectionHealth(): Promise<ConnectionHealth> {
  const info = getTongDbInfo()
  const start = Date.now()
  try {
    const pool = await withTimeout(getTongPool(), 3500, info.database)
    const metaRes = await pool
      .request()
      .query<{ srv: string; db: string }>(
        `SELECT CAST(@@SERVERNAME AS nvarchar(128)) AS srv, DB_NAME() AS db`
      )
    const permRes = await pool
      .request()
      .query<{ permission_name: string }>(
        `SELECT permission_name FROM fn_my_permissions('dbo.SanPham', 'OBJECT')`
      )
    const perms = new Set(
      permRes.recordset.map((r) => r.permission_name.toUpperCase())
    )
    const canWrite = perms.has("UPDATE")

    return {
      connected: true,
      latencyMs: Date.now() - start,
      serverEndpoint: info.server,
      serverInstance: metaRes.recordset[0]?.srv || info.server,
      database: metaRes.recordset[0]?.db || info.database,
      user: info.user,
      canWrite,
    }
  } catch (err) {
    return {
      connected: false,
      latencyMs: Date.now() - start,
      serverEndpoint: info.server,
      serverInstance: info.server,
      database: info.database,
      user: info.user,
      canWrite: false,
      error: err instanceof Error ? err.message : "Không thể kết nối CSDL Tổng",
    }
  }
}

export async function getDashboardData() {
  const pool = await getTongPool()

  const [
    branchStatsRes,
    tonKhoMatrixRes,
    imeiStatsRes,
    countsRes,
    recentInvoicesRes,
    warrantyCrossRes,
  ] = await Promise.all([
    pool.request().query<DoanhThuChiNhanh>(`
      SELECT 
        cn.MaCN,
        cn.TenCN,
        cn.DiaChi,
        ISNULL(dt.SoHoaDon, 0) AS SoHoaDon,
        ISNULL(dt.SoMayBan, 0) AS SoMayBan,
        ISNULL(dt.DoanhThu, 0) AS DoanhThu,
        ISNULL((SELECT SUM(tk.SoLuong) FROM dbo.TonKho tk WHERE tk.MaCN = cn.MaCN), 0) AS TongTonKho,
        ISNULL((SELECT COUNT(*) FROM dbo.NhanVien nv WHERE nv.MaCN = cn.MaCN), 0) AS SoNhanVien
      FROM dbo.ChiNhanh cn
      LEFT JOIN dbo.v_DoanhThuChiNhanh dt ON dt.MaCN = cn.MaCN
      ORDER BY cn.MaCN
    `),
    pool.request().query<{
      MaSP: string
      TenSP: string
      HangSX: string
      GiaBan: number
      MaCN: string
      SoLuong: number
    }>(`
      SELECT 
        sp.MaSP,
        sp.TenSP,
        sp.HangSX,
        sp.GiaBan,
        cn.MaCN,
        ISNULL(tk.SoLuong, 0) AS SoLuong
      FROM dbo.SanPham sp
      CROSS JOIN dbo.ChiNhanh cn
      LEFT JOIN dbo.TonKho tk ON tk.MaSP = sp.MaSP AND tk.MaCN = cn.MaCN
      ORDER BY sp.HangSX, sp.MaSP, cn.MaCN
    `),
    pool.request().query<{ TrangThai: string; SoLuong: number }>(`
      SELECT RTRIM(TrangThai) AS TrangThai, COUNT(*) AS SoLuong
      FROM dbo.DienThoai
      GROUP BY RTRIM(TrangThai)
    `),
    pool.request().query<{
      SoSanPham: number
      SoKhachHang: number
      SoNhanVien: number
      SoPhieuBH: number
      SoPhieuChuyen: number
    }>(`
      SELECT
        (SELECT COUNT(*) FROM dbo.SanPham) AS SoSanPham,
        (SELECT COUNT(*) FROM dbo.KhachHang) AS SoKhachHang,
        (SELECT COUNT(*) FROM dbo.NhanVien) AS SoNhanVien,
        (SELECT COUNT(*) FROM dbo.PhieuBaoHanh) AS SoPhieuBH,
        (SELECT COUNT(*) FROM dbo.PhieuChuyen) AS SoPhieuChuyen
    `),
    pool.request().query<{
      MaHD: string
      MaCN: string
      TenCN: string
      TenKH: string
      TenNV: string
      NgayLap: Date
      SoMay: number
      TongTien: number
    }>(`
      SELECT TOP 6
        hd.MaHD,
        RTRIM(hd.MaCN) AS MaCN,
        cn.TenCN,
        kh.HoTen AS TenKH,
        nv.HoTen AS TenNV,
        hd.NgayLap,
        COUNT(ct.IMEI) AS SoMay,
        ISNULL(SUM(ct.DonGia), 0) AS TongTien
      FROM dbo.HoaDon hd
      JOIN dbo.ChiNhanh cn ON cn.MaCN = hd.MaCN
      JOIN dbo.KhachHang kh ON kh.MaKH = hd.MaKH
      JOIN dbo.NhanVien nv ON nv.MaNV = hd.MaNV
      LEFT JOIN dbo.ChiTietHoaDon ct ON ct.MaHD = hd.MaHD
      GROUP BY hd.MaHD, hd.MaCN, cn.TenCN, kh.HoTen, nv.HoTen, hd.NgayLap
      ORDER BY hd.NgayLap DESC
    `),
    pool.request().query<{
      MaPBH: string
      IMEI: string
      TenSP: string
      MaCN_TiepNhan: string
      TenCN_TiepNhan: string
      MaCN_Mua: string | null
      TenCN_Mua: string | null
      TrangThai: string
      MoTaLoi: string
      NgayNhan: Date
    }>(`
      SELECT TOP 5
        bh.MaPBH,
        RTRIM(bh.IMEI) AS IMEI,
        sp.TenSP,
        RTRIM(bh.MaCN_TiepNhan) AS MaCN_TiepNhan,
        cnNhan.TenCN AS TenCN_TiepNhan,
        RTRIM(hd.MaCN) AS MaCN_Mua,
        cnMua.TenCN AS TenCN_Mua,
        RTRIM(bh.TrangThai) AS TrangThai,
        bh.MoTaLoi,
        bh.NgayNhan
      FROM dbo.PhieuBaoHanh bh
      JOIN dbo.DienThoai dt ON dt.IMEI = bh.IMEI
      JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
      JOIN dbo.ChiNhanh cnNhan ON cnNhan.MaCN = bh.MaCN_TiepNhan
      LEFT JOIN dbo.ChiTietHoaDon ct ON ct.IMEI = bh.IMEI
      LEFT JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
      LEFT JOIN dbo.ChiNhanh cnMua ON cnMua.MaCN = hd.MaCN
      ORDER BY bh.NgayNhan DESC
    `),
  ])

  const branches = branchStatsRes.recordset.map((b) => ({
    ...b,
    MaCN: b.MaCN.trim(),
    DoanhThu: Number(b.DoanhThu),
    SoHoaDon: Number(b.SoHoaDon),
    SoMayBan: Number(b.SoMayBan),
    TongTonKho: Number(b.TongTonKho),
    SoNhanVien: Number(b.SoNhanVien),
  }))

  // Build pivot matrix by MaSP
  const matrixMap = new Map<
    string,
    {
      MaSP: string
      TenSP: string
      HangSX: string
      GiaBan: number
      byBranch: Record<string, number>
      total: number
    }
  >()

  for (const r of tonKhoMatrixRes.recordset) {
    const maSP = r.MaSP.trim()
    const maCN = r.MaCN.trim()
    const qty = Number(r.SoLuong)
    if (!matrixMap.has(maSP)) {
      matrixMap.set(maSP, {
        MaSP: maSP,
        TenSP: r.TenSP,
        HangSX: r.HangSX,
        GiaBan: Number(r.GiaBan),
        byBranch: {},
        total: 0,
      })
    }
    const item = matrixMap.get(maSP)!
    item.byBranch[maCN] = qty
    item.total += qty
  }

  const imeiMap: Record<string, number> = {}
  let totalIMEI = 0
  for (const r of imeiStatsRes.recordset) {
    imeiMap[r.TrangThai] = Number(r.SoLuong)
    totalIMEI += Number(r.SoLuong)
  }

  const counts = countsRes.recordset[0] || {
    SoSanPham: 0,
    SoKhachHang: 0,
    SoNhanVien: 0,
    SoPhieuBH: 0,
    SoPhieuChuyen: 0,
  }

  const totalRevenue = branches.reduce((acc, b) => acc + b.DoanhThu, 0)
  const totalInvoices = branches.reduce((acc, b) => acc + b.SoHoaDon, 0)
  const totalSold = branches.reduce((acc, b) => acc + b.SoMayBan, 0)
  const totalStock = branches.reduce((acc, b) => acc + b.TongTonKho, 0)

  return {
    kpis: {
      totalRevenue,
      totalInvoices,
      totalSold,
      totalStock,
      totalIMEI,
      imeiTrongKho: imeiMap["TRONG_KHO"] || 0,
      imeiDaBan: imeiMap["DA_BAN"] || 0,
      soSanPham: Number(counts.SoSanPham),
      soKhachHang: Number(counts.SoKhachHang),
      soNhanVien: Number(counts.SoNhanVien),
      soPhieuBH: Number(counts.SoPhieuBH),
      soPhieuChuyen: Number(counts.SoPhieuChuyen),
    },
    branches,
    stockMatrix: Array.from(matrixMap.values()),
    recentInvoices: recentInvoicesRes.recordset.map((r) => ({
      ...r,
      NgayLap: r.NgayLap.toISOString(),
      TongTien: Number(r.TongTien),
      SoMay: Number(r.SoMay),
    })),
    recentWarranties: warrantyCrossRes.recordset.map((w) => ({
      ...w,
      NgayNhan: w.NgayNhan.toISOString(),
    })),
  }
}

export async function getSanPhamList(): Promise<SanPham[]> {
  const pool = await getTongPool()
  const res = await pool.request().query<SanPham>(`
    SELECT
      RTRIM(sp.MaSP) AS MaSP,
      sp.TenSP,
      sp.HangSX,
      sp.DungLuong,
      sp.MauSac,
      sp.GiaBan,
      sp.ThoiHanBH,
      ISNULL((SELECT SUM(tk.SoLuong) FROM dbo.TonKho tk WHERE tk.MaSP = sp.MaSP), 0) AS TongTonKho,
      ISNULL((SELECT COUNT(*) FROM dbo.DienThoai dt WHERE dt.MaSP = sp.MaSP AND RTRIM(dt.TrangThai) = 'TRONG_KHO'), 0) AS SoIMEITrongKho,
      ISNULL((SELECT COUNT(*) FROM dbo.DienThoai dt WHERE dt.MaSP = sp.MaSP AND RTRIM(dt.TrangThai) = 'DA_BAN'), 0) AS SoIMEIDaBan
    FROM dbo.SanPham sp
    ORDER BY sp.HangSX, sp.GiaBan DESC
  `)
  return res.recordset.map((r) => ({
    ...r,
    GiaBan: Number(r.GiaBan),
    ThoiHanBH: Number(r.ThoiHanBH),
    TongTonKho: Number(r.TongTonKho ?? 0),
    SoIMEITrongKho: Number(r.SoIMEITrongKho ?? 0),
    SoIMEIDaBan: Number(r.SoIMEIDaBan ?? 0),
  }))
}

export async function getChiNhanhAndNhanVien(): Promise<{
  chiNhanhList: ChiNhanh[]
  nhanVienList: NhanVien[]
}> {
  const pool = await getTongPool()
  const [cnRes, nvRes] = await Promise.all([
    pool.request().query<ChiNhanh>(`
      SELECT
        RTRIM(cn.MaCN) AS MaCN,
        cn.TenCN,
        cn.DiaChi,
        cn.SoDienThoai,
        ISNULL((SELECT COUNT(*) FROM dbo.NhanVien nv WHERE nv.MaCN = cn.MaCN), 0) AS SoNhanVien,
        ISNULL((SELECT SUM(tk.SoLuong) FROM dbo.TonKho tk WHERE tk.MaCN = cn.MaCN), 0) AS TongTonKho,
        ISNULL(dt.SoHoaDon, 0) AS SoHoaDon,
        ISNULL(dt.DoanhThu, 0) AS DoanhThu
      FROM dbo.ChiNhanh cn
      LEFT JOIN dbo.v_DoanhThuChiNhanh dt ON dt.MaCN = cn.MaCN
      ORDER BY cn.MaCN
    `),
    pool.request().query<NhanVien>(`
      SELECT
        RTRIM(nv.MaNV) AS MaNV,
        nv.HoTen,
        nv.ChucVu,
        RTRIM(nv.MaCN) AS MaCN,
        cn.TenCN
      FROM dbo.NhanVien nv
      JOIN dbo.ChiNhanh cn ON cn.MaCN = nv.MaCN
      ORDER BY nv.MaCN, nv.MaNV
    `),
  ])

  return {
    chiNhanhList: cnRes.recordset.map((c) => ({
      ...c,
      SoNhanVien: Number(c.SoNhanVien ?? 0),
      TongTonKho: Number(c.TongTonKho ?? 0),
      SoHoaDon: Number(c.SoHoaDon ?? 0),
      DoanhThu: Number(c.DoanhThu ?? 0),
    })),
    nhanVienList: nvRes.recordset,
  }
}

export async function getKhachHangData(): Promise<{
  khachHangList: KhachHang[]
  chiNhanhList: Pick<ChiNhanh, "MaCN" | "TenCN">[]
}> {
  const pool = await getTongPool()
  const [khRes, cnRes] = await Promise.all([
    pool.request().query<{
      MaKH: string
      HoTen: string
      SoDienThoai: string
      DiaChi: string | null
      MaCN_Tao: string
      TenCN_Tao: string
      NgayTao: Date
      SoHoaDon: number
      TongChiTieu: number
    }>(`
      SELECT
        RTRIM(kh.MaKH) AS MaKH,
        kh.HoTen,
        RTRIM(kh.SoDienThoai) AS SoDienThoai,
        kh.DiaChi,
        RTRIM(kh.MaCN_Tao) AS MaCN_Tao,
        cn.TenCN AS TenCN_Tao,
        kh.NgayTao,
        COUNT(DISTINCT hd.MaHD) AS SoHoaDon,
        ISNULL(SUM(ct.DonGia), 0) AS TongChiTieu
      FROM dbo.KhachHang kh
      JOIN dbo.ChiNhanh cn ON cn.MaCN = kh.MaCN_Tao
      LEFT JOIN dbo.HoaDon hd ON hd.MaKH = kh.MaKH
      LEFT JOIN dbo.ChiTietHoaDon ct ON ct.MaHD = hd.MaHD
      GROUP BY kh.MaKH, kh.HoTen, kh.SoDienThoai, kh.DiaChi, kh.MaCN_Tao, cn.TenCN, kh.NgayTao
      ORDER BY kh.NgayTao DESC, kh.MaKH
    `),
    pool
      .request()
      .query<Pick<ChiNhanh, "MaCN" | "TenCN">>(
        `SELECT RTRIM(MaCN) AS MaCN, TenCN FROM dbo.ChiNhanh ORDER BY MaCN`
      ),
  ])

  return {
    khachHangList: khRes.recordset.map((k) => ({
      ...k,
      NgayTao: k.NgayTao.toISOString(),
      SoHoaDon: Number(k.SoHoaDon),
      TongChiTieu: Number(k.TongChiTieu),
    })),
    chiNhanhList: cnRes.recordset,
  }
}

export async function getTonKhoIMEIData(): Promise<{
  tonKhoList: TonKhoItem[]
  imeiList: DienThoaiIMEI[]
  phieuChuyenList: PhieuChuyenItem[]
  chiNhanhList: Pick<ChiNhanh, "MaCN" | "TenCN">[]
  sanPhamList: Pick<SanPham, "MaSP" | "TenSP" | "HangSX" | "GiaBan">[]
  nhanVienList: Pick<NhanVien, "MaNV" | "HoTen" | "MaCN">[]
}> {
  const pool = await getTongPool()
  const [tkRes, imeiRes, pcRes, ctpcRes, cnRes, spRes, nvRes] = await Promise.all([
    pool.request().query<TonKhoItem>(`
      SELECT
        RTRIM(tk.MaCN) AS MaCN,
        cn.TenCN,
        RTRIM(tk.MaSP) AS MaSP,
        sp.TenSP,
        sp.HangSX,
        sp.DungLuong,
        sp.MauSac,
        sp.GiaBan,
        tk.SoLuong
      FROM dbo.TonKho tk
      JOIN dbo.ChiNhanh cn ON cn.MaCN = tk.MaCN
      JOIN dbo.SanPham sp ON sp.MaSP = tk.MaSP
      ORDER BY tk.MaCN, sp.HangSX, tk.MaSP
    `),
    pool.request().query<{
      IMEI: string
      MaSP: string
      TenSP: string
      HangSX: string
      DungLuong: string | null
      MauSac: string | null
      GiaBan: number
      ThoiHanBH: number
      MaCN: string
      TenCN: string
      TrangThai: string
      NgayNhap: Date
      MaHD: string | null
      MaCN_Ban: string | null
      NgayBan: Date | null
      SoLanBaoHanh: number
    }>(`
      SELECT
        RTRIM(dt.IMEI) AS IMEI,
        RTRIM(dt.MaSP) AS MaSP,
        sp.TenSP,
        sp.HangSX,
        sp.DungLuong,
        sp.MauSac,
        sp.GiaBan,
        sp.ThoiHanBH,
        RTRIM(dt.MaCN) AS MaCN,
        cn.TenCN,
        RTRIM(dt.TrangThai) AS TrangThai,
        dt.NgayNhap,
        RTRIM(ct.MaHD) AS MaHD,
        RTRIM(hd.MaCN) AS MaCN_Ban,
        hd.NgayLap AS NgayBan,
        ISNULL((SELECT COUNT(*) FROM dbo.PhieuBaoHanh bh WHERE bh.IMEI = dt.IMEI), 0) AS SoLanBaoHanh
      FROM dbo.DienThoai dt
      JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
      JOIN dbo.ChiNhanh cn ON cn.MaCN = dt.MaCN
      LEFT JOIN dbo.ChiTietHoaDon ct ON ct.IMEI = dt.IMEI
      LEFT JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
      ORDER BY dt.MaCN, dt.TrangThai, dt.IMEI
    `),
    pool.request().query<{
      MaPC: string
      MaCN_Di: string
      TenCN_Di: string
      MaCN_Den: string
      TenCN_Den: string
      MaNV: string
      TenNV: string
      NgayChuyen: Date
    }>(`
      SELECT
        RTRIM(pc.MaPC) AS MaPC,
        RTRIM(pc.MaCN_Di) AS MaCN_Di,
        cnDi.TenCN AS TenCN_Di,
        RTRIM(pc.MaCN_Den) AS MaCN_Den,
        cnDen.TenCN AS TenCN_Den,
        RTRIM(pc.MaNV) AS MaNV,
        nv.HoTen AS TenNV,
        pc.NgayChuyen
      FROM dbo.PhieuChuyen pc
      JOIN dbo.ChiNhanh cnDi ON cnDi.MaCN = pc.MaCN_Di
      JOIN dbo.ChiNhanh cnDen ON cnDen.MaCN = pc.MaCN_Den
      JOIN dbo.NhanVien nv ON nv.MaNV = pc.MaNV
      ORDER BY pc.NgayChuyen DESC
    `),
    pool.request().query<{
      MaPC: string
      IMEI: string
      MaSP: string
      TenSP: string
    }>(`
      SELECT
        RTRIM(ct.MaPC) AS MaPC,
        RTRIM(ct.IMEI) AS IMEI,
        RTRIM(dt.MaSP) AS MaSP,
        sp.TenSP
      FROM dbo.ChiTietPhieuChuyen ct
      LEFT JOIN dbo.DienThoai dt ON dt.IMEI = ct.IMEI
      LEFT JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
    `),
    pool
      .request()
      .query<Pick<ChiNhanh, "MaCN" | "TenCN">>(
        `SELECT RTRIM(MaCN) AS MaCN, TenCN FROM dbo.ChiNhanh ORDER BY MaCN`
      ),
    pool
      .request()
      .query<Pick<SanPham, "MaSP" | "TenSP" | "HangSX" | "GiaBan">>(
        `SELECT RTRIM(MaSP) AS MaSP, TenSP, HangSX, GiaBan FROM dbo.SanPham ORDER BY HangSX, TenSP`
      ),
    pool
      .request()
      .query<Pick<NhanVien, "MaNV" | "HoTen" | "MaCN">>(
        `SELECT RTRIM(MaNV) AS MaNV, HoTen, RTRIM(MaCN) AS MaCN FROM dbo.NhanVien ORDER BY MaCN, MaNV`
      ),
  ])

  const ctByPC = new Map<string, { IMEI: string; MaSP: string; TenSP: string }[]>()
  for (const row of ctpcRes.recordset) {
    if (!ctByPC.has(row.MaPC)) ctByPC.set(row.MaPC, [])
    ctByPC.get(row.MaPC)!.push({
      IMEI: row.IMEI,
      MaSP: row.MaSP || "—",
      TenSP: row.TenSP || "—",
    })
  }

  return {
    tonKhoList: tkRes.recordset.map((t) => ({
      ...t,
      GiaBan: Number(t.GiaBan),
      SoLuong: Number(t.SoLuong),
    })),
    imeiList: imeiRes.recordset.map((i) => ({
      ...i,
      GiaBan: Number(i.GiaBan),
      ThoiHanBH: Number(i.ThoiHanBH),
      NgayNhap: i.NgayNhap.toISOString(),
      NgayBan: i.NgayBan ? i.NgayBan.toISOString() : null,
      SoLanBaoHanh: Number(i.SoLanBaoHanh),
    })),
    phieuChuyenList: pcRes.recordset.map((p) => {
      const items = ctByPC.get(p.MaPC) || []
      return {
        ...p,
        NgayChuyen: p.NgayChuyen.toISOString(),
        SoLuongIMEI: items.length,
        DanhSachIMEI: items,
      }
    }),
    chiNhanhList: cnRes.recordset,
    sanPhamList: spRes.recordset.map((s) => ({
      ...s,
      GiaBan: Number(s.GiaBan),
    })),
    nhanVienList: nvRes.recordset,
  }
}

export async function getHoaDonBaoHanhData(): Promise<{
  hoaDonList: HoaDonSummary[]
  baoHanhList: PhieuBaoHanhItem[]
  chiNhanhList: Pick<ChiNhanh, "MaCN" | "TenCN">[]
  nhanVienList: Pick<NhanVien, "MaNV" | "HoTen" | "MaCN" | "ChucVu">[]
  khachHangList: Pick<KhachHang, "MaKH" | "HoTen">[]
  soldIMEIList: { IMEI: string; TenSP: string; MaCN_Ban: string }[]
}> {
  const pool = await getTongPool()

  const [hdRes, cthdRes, bhRes, cnRes, nvRes, khRes, soldRes] = await Promise.all([
    pool.request().query<{
      MaHD: string
      MaCN: string
      TenCN: string
      MaKH: string
      TenKH: string
      SoDienThoaiKH: string
      MaNV: string
      TenNV: string
      NgayLap: Date
    }>(`
      SELECT
        RTRIM(hd.MaHD) AS MaHD,
        RTRIM(hd.MaCN) AS MaCN,
        cn.TenCN,
        RTRIM(hd.MaKH) AS MaKH,
        kh.HoTen AS TenKH,
        RTRIM(kh.SoDienThoai) AS SoDienThoaiKH,
        RTRIM(hd.MaNV) AS MaNV,
        nv.HoTen AS TenNV,
        hd.NgayLap
      FROM dbo.HoaDon hd
      JOIN dbo.ChiNhanh cn ON cn.MaCN = hd.MaCN
      JOIN dbo.KhachHang kh ON kh.MaKH = hd.MaKH
      JOIN dbo.NhanVien nv ON nv.MaNV = hd.MaNV
      ORDER BY hd.NgayLap DESC
    `),
    pool.request().query<ChiTietHoaDonItem>(`
      SELECT
        RTRIM(ct.MaHD) AS MaHD,
        RTRIM(ct.IMEI) AS IMEI,
        RTRIM(dt.MaSP) AS MaSP,
        sp.TenSP,
        sp.HangSX,
        sp.MauSac,
        sp.DungLuong,
        ct.DonGia
      FROM dbo.ChiTietHoaDon ct
      JOIN dbo.DienThoai dt ON dt.IMEI = ct.IMEI
      JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
    `),
    pool.request().query<{
      MaPBH: string
      IMEI: string
      MaSP: string
      TenSP: string
      MaCN_TiepNhan: string
      TenCN_TiepNhan: string
      MaNV_TiepNhan: string
      TenNV_TiepNhan: string
      NgayNhan: Date
      MoTaLoi: string
      TrangThai: string
      NgayTra: Date | null
      MaHD_Goc: string | null
      MaCN_MuaGoc: string | null
      TenCN_MuaGoc: string | null
      NgayMuaGoc: Date | null
      TenKH: string | null
    }>(`
      SELECT
        RTRIM(bh.MaPBH) AS MaPBH,
        RTRIM(bh.IMEI) AS IMEI,
        RTRIM(dt.MaSP) AS MaSP,
        sp.TenSP,
        RTRIM(bh.MaCN_TiepNhan) AS MaCN_TiepNhan,
        cnNhan.TenCN AS TenCN_TiepNhan,
        RTRIM(bh.MaNV_TiepNhan) AS MaNV_TiepNhan,
        nv.HoTen AS TenNV_TiepNhan,
        bh.NgayNhan,
        bh.MoTaLoi,
        RTRIM(bh.TrangThai) AS TrangThai,
        bh.NgayTra,
        RTRIM(hd.MaHD) AS MaHD_Goc,
        RTRIM(hd.MaCN) AS MaCN_MuaGoc,
        cnMua.TenCN AS TenCN_MuaGoc,
        hd.NgayLap AS NgayMuaGoc,
        kh.HoTen AS TenKH
      FROM dbo.PhieuBaoHanh bh
      JOIN dbo.DienThoai dt ON dt.IMEI = bh.IMEI
      JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
      JOIN dbo.ChiNhanh cnNhan ON cnNhan.MaCN = bh.MaCN_TiepNhan
      JOIN dbo.NhanVien nv ON nv.MaNV = bh.MaNV_TiepNhan
      LEFT JOIN dbo.ChiTietHoaDon ct ON ct.IMEI = bh.IMEI
      LEFT JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
      LEFT JOIN dbo.ChiNhanh cnMua ON cnMua.MaCN = hd.MaCN
      LEFT JOIN dbo.KhachHang kh ON kh.MaKH = hd.MaKH
      ORDER BY bh.NgayNhan DESC
    `),
    pool
      .request()
      .query<Pick<ChiNhanh, "MaCN" | "TenCN">>(
        `SELECT RTRIM(MaCN) AS MaCN, TenCN FROM dbo.ChiNhanh ORDER BY MaCN`
      ),
    pool
      .request()
      .query<Pick<NhanVien, "MaNV" | "HoTen" | "MaCN" | "ChucVu">>(
        `SELECT RTRIM(MaNV) AS MaNV, HoTen, RTRIM(MaCN) AS MaCN, ChucVu FROM dbo.NhanVien ORDER BY MaCN, MaNV`
      ),
    pool
      .request()
      .query<Pick<KhachHang, "MaKH" | "HoTen">>(
        `SELECT RTRIM(MaKH) AS MaKH, HoTen FROM dbo.KhachHang ORDER BY MaKH`
      ),
    pool.request().query<{ IMEI: string; TenSP: string; MaCN_Ban: string }>(`
      SELECT
        RTRIM(dt.IMEI) AS IMEI,
        sp.TenSP,
        ISNULL(RTRIM(hd.MaCN), RTRIM(dt.MaCN)) AS MaCN_Ban
      FROM dbo.DienThoai dt
      JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
      LEFT JOIN dbo.ChiTietHoaDon ct ON ct.IMEI = dt.IMEI
      LEFT JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
      WHERE RTRIM(dt.TrangThai) = 'DA_BAN'
      ORDER BY dt.IMEI
    `),
  ])

  const detailsByHD = new Map<string, ChiTietHoaDonItem[]>()
  for (const ct of cthdRes.recordset) {
    const item = { ...ct, DonGia: Number(ct.DonGia) }
    if (!detailsByHD.has(ct.MaHD)) detailsByHD.set(ct.MaHD, [])
    detailsByHD.get(ct.MaHD)!.push(item)
  }

  return {
    hoaDonList: hdRes.recordset.map((hd) => {
      const items = detailsByHD.get(hd.MaHD) || []
      return {
        ...hd,
        NgayLap: hd.NgayLap.toISOString(),
        SoLuongMay: items.length,
        TongTien: items.reduce((s, x) => s + x.DonGia, 0),
        ChiTiet: items,
      }
    }),
    baoHanhList: bhRes.recordset.map((b) => ({
      ...b,
      NgayNhan: b.NgayNhan.toISOString(),
      NgayTra: b.NgayTra ? b.NgayTra.toISOString() : null,
      NgayMuaGoc: b.NgayMuaGoc ? b.NgayMuaGoc.toISOString() : null,
    })),
    chiNhanhList: cnRes.recordset,
    nhanVienList: nvRes.recordset,
    khachHangList: khRes.recordset,
    soldIMEIList: soldRes.recordset,
  }
}

export interface ChainBranchSyncSnapshot {
  branch: BranchCode
  online: boolean
  latencyMs: number
  serverInstance: string
  database: string
  canWrite: boolean
  error?: string
  counts: Record<string, number>
  linkedServers: LinkedServerStatus[]
  subscription: {
    status: number
    lastSyncDate: string | null
    lastSyncStatus: number | null
    lastSyncSummary: string | null
  } | null
}

export interface ReplicationAndFragmentationPayload {
  checkedAt: string
  tongOnline: boolean
  tongServer: string
  tongDatabase: string
  tongError?: string
  publications: MergePublicationInfo[]
  chiNhanhList: ChiNhanh[]
  tonKhoAll: { MaCN: string; MaSP: string; TenSP: string; SoLuong: number }[]
  dienThoaiAll: {
    MaCN: string
    IMEI: string
    MaSP: string
    TenSP: string
    TrangThai: string
  }[]
  nhanVienAll: { MaCN: string; MaNV: string; HoTen: string; ChucVu: string }[]
  hoaDonAll: {
    MaCN: string
    MaHD: string
    MaKH: string
    MaNV: string
    NgayLap: string
  }[]
  chiTietHDAll: { MaHD: string; MaCN_HD: string; IMEI: string; DonGia: number }[]
  phieuChuyenAll: {
    MaPC: string
    MaCN_Di: string
    MaCN_Den: string
    MaNV: string
    NgayChuyen: string
  }[]
  chiTietPCAll: { MaPC: string; MaCN_Di: string; IMEI: string }[]
  phieuBaoHanhAll: {
    MaPBH: string
    MaCN_TiepNhan: string
    IMEI: string
    TrangThai: string
    NgayNhan: string
  }[]
  integrity: FragmentationIntegrityStats | null
  tongBranchCounts: Record<BranchCode, Record<string, number>> | null
  branchSnapshots: ChainBranchSyncSnapshot[]
}

const SYNC_TABLE_SELECT = `
  SELECT
    (SELECT COUNT(*) FROM dbo.ChiNhanh) AS ChiNhanh,
    (SELECT COUNT(*) FROM dbo.SanPham) AS SanPham,
    (SELECT COUNT(*) FROM dbo.KhachHang) AS KhachHang,
    (SELECT COUNT(*) FROM dbo.NhanVien) AS NhanVien,
    (SELECT COUNT(*) FROM dbo.TonKho) AS TonKho,
    (SELECT COUNT(*) FROM dbo.DienThoai) AS DienThoai,
    (SELECT COUNT(*) FROM dbo.HoaDon) AS HoaDon,
    (SELECT COUNT(*) FROM dbo.ChiTietHoaDon) AS ChiTietHoaDon,
    (SELECT COUNT(*) FROM dbo.PhieuBaoHanh) AS PhieuBaoHanh,
    (SELECT COUNT(*) FROM dbo.PhieuChuyen) AS PhieuChuyen,
    (SELECT COUNT(*) FROM dbo.ChiTietPhieuChuyen) AS ChiTietPhieuChuyen
`

export async function getReplicationAndFragmentationData(): Promise<ReplicationAndFragmentationPayload> {
  const checkedAt = new Date().toISOString()
  const tongInfo = getTongDbInfo()
  const branchCodes: BranchCode[] = ["Q1", "Q7", "TD"]

  // 1. Fetch all 3 child sites in parallel (fast local fragment inspection + health)
  const branchResults = await Promise.all(
    branchCodes.map(async (code) => {
      const cfg = BRANCH_CONFIGS[code]
      const start = Date.now()
      try {
        const pool = await withTimeout(getBranchPool(code), 4000, cfg.shortName)
        const [
          metaRes,
          permRes,
          countRes,
          cnRes,
          tkRes,
          dtRes,
          nvRes,
          hdRes,
          cthdRes,
          pcRes,
          ctpcRes,
          bhRes,
          lsRes,
        ] = await Promise.all([
            pool
              .request()
              .query<{ srv: string; db: string }>(
                `SELECT CAST(@@SERVERNAME AS nvarchar(128)) AS srv, DB_NAME() AS db`
              ),
            pool
              .request()
              .query<{ permission_name: string }>(
                `SELECT permission_name FROM fn_my_permissions(NULL, 'DATABASE')`
              ),
            pool.request().query<Record<string, number>>(SYNC_TABLE_SELECT),
            pool
              .request()
              .query<ChiNhanh>(
                `SELECT RTRIM(MaCN) AS MaCN, TenCN, DiaChi, SoDienThoai FROM dbo.ChiNhanh ORDER BY MaCN`
              ),
            pool.request().query<{
              MaCN: string
              MaSP: string
              TenSP: string
              SoLuong: number
            }>(`
              SELECT RTRIM(tk.MaCN) AS MaCN, RTRIM(tk.MaSP) AS MaSP, sp.TenSP, tk.SoLuong
              FROM dbo.TonKho tk
              JOIN dbo.SanPham sp ON sp.MaSP = tk.MaSP
              WHERE tk.MaCN = '${code}'
              ORDER BY tk.MaSP
            `),
            pool.request().query<{
              MaCN: string
              IMEI: string
              MaSP: string
              TenSP: string
              TrangThai: string
            }>(`
              SELECT RTRIM(dt.MaCN) AS MaCN, RTRIM(dt.IMEI) AS IMEI, RTRIM(dt.MaSP) AS MaSP, sp.TenSP, RTRIM(dt.TrangThai) AS TrangThai
              FROM dbo.DienThoai dt
              JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
              WHERE dt.MaCN = '${code}'
              ORDER BY dt.TrangThai DESC, dt.IMEI
            `),
            pool.request().query<{
              MaCN: string
              MaNV: string
              HoTen: string
              ChucVu: string
            }>(`
              SELECT RTRIM(MaCN) AS MaCN, RTRIM(MaNV) AS MaNV, HoTen, ChucVu
              FROM dbo.NhanVien
              WHERE MaCN = '${code}'
              ORDER BY MaNV
            `),
            pool.request().query<{
              MaCN: string
              MaHD: string
              MaKH: string
              MaNV: string
              NgayLap: Date
            }>(`
              SELECT RTRIM(MaCN) AS MaCN, RTRIM(MaHD) AS MaHD, RTRIM(MaKH) AS MaKH, RTRIM(MaNV) AS MaNV, NgayLap
              FROM dbo.HoaDon
              WHERE MaCN = '${code}'
              ORDER BY MaHD
            `),
            pool.request().query<{
              MaHD: string
              MaCN_HD: string
              IMEI: string
              DonGia: number
            }>(`
              SELECT RTRIM(ct.MaHD) AS MaHD, RTRIM(hd.MaCN) AS MaCN_HD, RTRIM(ct.IMEI) AS IMEI, ct.DonGia
              FROM dbo.ChiTietHoaDon ct
              JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
              WHERE hd.MaCN = '${code}'
              ORDER BY ct.MaHD
            `),
            pool.request().query<{
              MaPC: string
              MaCN_Di: string
              MaCN_Den: string
              MaNV: string
              NgayChuyen: Date
            }>(`
              SELECT RTRIM(MaPC) AS MaPC, RTRIM(MaCN_Di) AS MaCN_Di, RTRIM(MaCN_Den) AS MaCN_Den, RTRIM(MaNV) AS MaNV, NgayChuyen
              FROM dbo.PhieuChuyen
              WHERE MaCN_Di = '${code}'
              ORDER BY MaPC
            `),
            pool.request().query<{
              MaPC: string
              MaCN_Di: string
              IMEI: string
            }>(`
              SELECT RTRIM(ct.MaPC) AS MaPC, RTRIM(pc.MaCN_Di) AS MaCN_Di, RTRIM(ct.IMEI) AS IMEI
              FROM dbo.ChiTietPhieuChuyen ct
              JOIN dbo.PhieuChuyen pc ON pc.MaPC = ct.MaPC
              WHERE pc.MaCN_Di = '${code}'
              ORDER BY ct.MaPC, ct.IMEI
            `),
            pool.request().query<{
              MaPBH: string
              MaCN_TiepNhan: string
              IMEI: string
              TrangThai: string
              NgayNhan: Date
            }>(`
              SELECT RTRIM(MaPBH) AS MaPBH, RTRIM(MaCN_TiepNhan) AS MaCN_TiepNhan, RTRIM(IMEI) AS IMEI, RTRIM(TrangThai) AS TrangThai, NgayNhan
              FROM dbo.PhieuBaoHanh
              WHERE MaCN_TiepNhan = '${code}'
              ORDER BY MaPBH
            `),
            pool
              .request()
              .query<{
                name: string
                data_source: string
                is_rpc_out_enabled: boolean
                is_data_access_enabled: boolean
              }>(`
                SELECT name, data_source, is_rpc_out_enabled, is_data_access_enabled
                FROM sys.servers
                WHERE is_linked = 1 AND name IN ('LINK1', 'LINK2')
                ORDER BY name
              `)
              .catch(() => ({ recordset: [] })),
          ])

        const perms = new Set(
          permRes.recordset.map((r) => r.permission_name.toUpperCase())
        )
        return {
          code,
          online: true,
          latencyMs: Date.now() - start,
          serverInstance: metaRes.recordset[0]?.srv || cfg.subscriberServer,
          database: metaRes.recordset[0]?.db || cfg.databaseLabel,
          canWrite: perms.has("INSERT") && perms.has("UPDATE"),
          counts: countRes.recordset[0] || {},
          linkedServers: lsRes.recordset.map<LinkedServerStatus>((s) => ({
            name: s.name,
            dataSource: s.data_source,
            rpcOut: Boolean(s.is_rpc_out_enabled),
            dataAccess: Boolean(s.is_data_access_enabled),
          })),
          chiNhanhList: cnRes.recordset,
          tonKho: tkRes.recordset.map((t) => ({
            ...t,
            SoLuong: Number(t.SoLuong),
          })),
          dienThoai: dtRes.recordset,
          nhanVien: nvRes.recordset,
          hoaDon: hdRes.recordset.map((h) => ({
            ...h,
            NgayLap: h.NgayLap.toISOString(),
          })),
          chiTietHD: cthdRes.recordset.map((c) => ({
            ...c,
            DonGia: Number(c.DonGia),
          })),
          phieuChuyen: pcRes.recordset.map((p) => ({
            ...p,
            NgayChuyen: p.NgayChuyen.toISOString(),
          })),
          chiTietPC: ctpcRes.recordset,
          phieuBaoHanh: bhRes.recordset.map((b) => ({
            ...b,
            NgayNhan: b.NgayNhan.toISOString(),
          })),
        }
      } catch (err) {
        return {
          code,
          online: false,
          latencyMs: Date.now() - start,
          serverInstance: cfg.subscriberServer,
          database: cfg.databaseLabel,
          canWrite: false,
          error:
            err instanceof Error
              ? err.message
              : `Không thể kết nối ${cfg.shortName}`,
          counts: {} as Record<string, number>,
          linkedServers: [] as LinkedServerStatus[],
          chiNhanhList: [] as ChiNhanh[],
          tonKho: [],
          dienThoai: [],
          nhanVien: [],
          hoaDon: [],
          chiTietHD: [],
          phieuChuyen: [],
          chiTietPC: [],
          phieuBaoHanh: [],
        }
      }
    })
  )

  // 2. Fetch Central Server (Tong) with quick timeout so page never stalls if offline
  let tongOnline = false
  let tongServer = tongInfo.server
  let tongDatabase = tongInfo.database
  let tongError: string | undefined
  let publications: MergePublicationInfo[] = []
  let chiNhanhList: ChiNhanh[] = []
  let tonKhoAll: ReplicationAndFragmentationPayload["tonKhoAll"] = []
  let dienThoaiAll: ReplicationAndFragmentationPayload["dienThoaiAll"] = []
  let nhanVienAll: ReplicationAndFragmentationPayload["nhanVienAll"] = []
  let hoaDonAll: ReplicationAndFragmentationPayload["hoaDonAll"] = []
  let chiTietHDAll: ReplicationAndFragmentationPayload["chiTietHDAll"] = []
  let phieuChuyenAll: ReplicationAndFragmentationPayload["phieuChuyenAll"] = []
  let chiTietPCAll: ReplicationAndFragmentationPayload["chiTietPCAll"] = []
  let phieuBaoHanhAll: ReplicationAndFragmentationPayload["phieuBaoHanhAll"] = []
  let integrity: FragmentationIntegrityStats | null = null
  let tongBranchCounts: Record<BranchCode, Record<string, number>> | null = null

  try {
    const pool = await withTimeout(getTongPool(), 3500, tongInfo.database)

    const [
      metaRes,
      cnRes,
      tkRes,
      dtRes,
      nvRes,
      hdRes,
      cthdRes,
      pcRes,
      ctpcRes,
      bhRes,
      integrityRes,
      ...branchCountRes
    ] = await Promise.all([
        pool
          .request()
          .query<{ srv: string; db: string }>(
            `SELECT CAST(@@SERVERNAME AS nvarchar(128)) AS srv, DB_NAME() AS db`
          ),
        pool
          .request()
          .query<ChiNhanh>(
            `SELECT RTRIM(MaCN) AS MaCN, TenCN, DiaChi, SoDienThoai FROM dbo.ChiNhanh ORDER BY MaCN`
          ),
        pool.request().query<{
          MaCN: string
          MaSP: string
          TenSP: string
          SoLuong: number
        }>(`
          SELECT RTRIM(tk.MaCN) AS MaCN, RTRIM(tk.MaSP) AS MaSP, sp.TenSP, tk.SoLuong
          FROM dbo.TonKho tk
          JOIN dbo.SanPham sp ON sp.MaSP = tk.MaSP
          ORDER BY tk.MaCN, tk.MaSP
        `),
        pool.request().query<{
          MaCN: string
          IMEI: string
          MaSP: string
          TenSP: string
          TrangThai: string
        }>(`
          SELECT RTRIM(dt.MaCN) AS MaCN, RTRIM(dt.IMEI) AS IMEI, RTRIM(dt.MaSP) AS MaSP, sp.TenSP, RTRIM(dt.TrangThai) AS TrangThai
          FROM dbo.DienThoai dt
          JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
          ORDER BY dt.MaCN, dt.TrangThai DESC, dt.IMEI
        `),
        pool.request().query<{
          MaCN: string
          MaNV: string
          HoTen: string
          ChucVu: string
        }>(`
          SELECT RTRIM(MaCN) AS MaCN, RTRIM(MaNV) AS MaNV, HoTen, ChucVu
          FROM dbo.NhanVien
          ORDER BY MaCN, MaNV
        `),
        pool.request().query<{
          MaCN: string
          MaHD: string
          MaKH: string
          MaNV: string
          NgayLap: Date
        }>(`
          SELECT RTRIM(MaCN) AS MaCN, RTRIM(MaHD) AS MaHD, RTRIM(MaKH) AS MaKH, RTRIM(MaNV) AS MaNV, NgayLap
          FROM dbo.HoaDon
          ORDER BY MaCN, MaHD
        `),
        pool.request().query<{
          MaHD: string
          MaCN_HD: string
          IMEI: string
          DonGia: number
        }>(`
          SELECT RTRIM(ct.MaHD) AS MaHD, RTRIM(hd.MaCN) AS MaCN_HD, RTRIM(ct.IMEI) AS IMEI, ct.DonGia
          FROM dbo.ChiTietHoaDon ct
          JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
          ORDER BY hd.MaCN, ct.MaHD
        `),
        pool.request().query<{
          MaPC: string
          MaCN_Di: string
          MaCN_Den: string
          MaNV: string
          NgayChuyen: Date
        }>(`
          SELECT RTRIM(MaPC) AS MaPC, RTRIM(MaCN_Di) AS MaCN_Di, RTRIM(MaCN_Den) AS MaCN_Den, RTRIM(MaNV) AS MaNV, NgayChuyen
          FROM dbo.PhieuChuyen
          ORDER BY MaCN_Di, MaPC
        `),
        pool.request().query<{
          MaPC: string
          MaCN_Di: string
          IMEI: string
        }>(`
          SELECT RTRIM(ct.MaPC) AS MaPC, RTRIM(pc.MaCN_Di) AS MaCN_Di, RTRIM(ct.IMEI) AS IMEI
          FROM dbo.ChiTietPhieuChuyen ct
          JOIN dbo.PhieuChuyen pc ON pc.MaPC = ct.MaPC
          ORDER BY pc.MaCN_Di, ct.MaPC, ct.IMEI
        `),
        pool.request().query<{
          MaPBH: string
          MaCN_TiepNhan: string
          IMEI: string
          TrangThai: string
          NgayNhan: Date
        }>(`
          SELECT RTRIM(MaPBH) AS MaPBH, RTRIM(MaCN_TiepNhan) AS MaCN_TiepNhan, RTRIM(IMEI) AS IMEI, RTRIM(TrangThai) AS TrangThai, NgayNhan
          FROM dbo.PhieuBaoHanh
          ORDER BY MaCN_TiepNhan, MaPBH
        `),
        pool.request().query<{
          CTHD_ThieuCha: number
          CTPC_ThieuCha: number
          NhanVien: number
          TonKho: number
          DienThoai: number
          HoaDon: number
          ChiTietHoaDon: number
          PhieuBaoHanh: number
          PhieuChuyen: number
          ChiTietPhieuChuyen: number
        }>(`
          SELECT
            (SELECT COUNT(*) FROM dbo.ChiTietHoaDon ct LEFT JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD WHERE hd.MaHD IS NULL) AS CTHD_ThieuCha,
            (SELECT COUNT(*) FROM dbo.ChiTietPhieuChuyen ct LEFT JOIN dbo.PhieuChuyen pc ON pc.MaPC = ct.MaPC WHERE pc.MaPC IS NULL) AS CTPC_ThieuCha,
            (SELECT COUNT(*) FROM dbo.NhanVien) AS NhanVien,
            (SELECT COUNT(*) FROM dbo.TonKho) AS TonKho,
            (SELECT COUNT(*) FROM dbo.DienThoai) AS DienThoai,
            (SELECT COUNT(*) FROM dbo.HoaDon) AS HoaDon,
            (SELECT COUNT(*) FROM dbo.ChiTietHoaDon) AS ChiTietHoaDon,
            (SELECT COUNT(*) FROM dbo.PhieuBaoHanh) AS PhieuBaoHanh,
            (SELECT COUNT(*) FROM dbo.PhieuChuyen) AS PhieuChuyen,
            (SELECT COUNT(*) FROM dbo.ChiTietPhieuChuyen) AS ChiTietPhieuChuyen
        `),
        ...branchCodes.map((code) =>
          pool.request().query<Record<string, number>>(`
            SELECT
              (SELECT COUNT(*) FROM dbo.ChiNhanh) AS ChiNhanh,
              (SELECT COUNT(*) FROM dbo.SanPham) AS SanPham,
              (SELECT COUNT(*) FROM dbo.KhachHang) AS KhachHang,
              (SELECT COUNT(*) FROM dbo.NhanVien WHERE MaCN = '${code}') AS NhanVien,
              (SELECT COUNT(*) FROM dbo.TonKho WHERE MaCN = '${code}') AS TonKho,
              (SELECT COUNT(*) FROM dbo.DienThoai WHERE MaCN = '${code}') AS DienThoai,
              (SELECT COUNT(*) FROM dbo.HoaDon WHERE MaCN = '${code}') AS HoaDon,
              (SELECT COUNT(*) FROM dbo.ChiTietHoaDon ct JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD WHERE hd.MaCN = '${code}') AS ChiTietHoaDon,
              (SELECT COUNT(*) FROM dbo.PhieuBaoHanh WHERE MaCN_TiepNhan = '${code}') AS PhieuBaoHanh,
              (SELECT COUNT(*) FROM dbo.PhieuChuyen WHERE MaCN_Di = '${code}') AS PhieuChuyen,
              (SELECT COUNT(*) FROM dbo.ChiTietPhieuChuyen ct JOIN dbo.PhieuChuyen pc ON pc.MaPC = ct.MaPC WHERE pc.MaCN_Di = '${code}') AS ChiTietPhieuChuyen
          `)
        ),
      ])

    tongOnline = true
    tongServer = metaRes.recordset[0]?.srv || tongServer
    tongDatabase = metaRes.recordset[0]?.db || tongDatabase
    chiNhanhList = cnRes.recordset
    tonKhoAll = tkRes.recordset.map((t) => ({
      ...t,
      SoLuong: Number(t.SoLuong),
    }))
    dienThoaiAll = dtRes.recordset
    nhanVienAll = nvRes.recordset
    hoaDonAll = hdRes.recordset.map((h) => ({
      ...h,
      NgayLap: h.NgayLap.toISOString(),
    }))
    chiTietHDAll = cthdRes.recordset.map((c) => ({
      ...c,
      DonGia: Number(c.DonGia),
    }))
    phieuChuyenAll = pcRes.recordset.map((p) => ({
      ...p,
      NgayChuyen: p.NgayChuyen.toISOString(),
    }))
    chiTietPCAll = ctpcRes.recordset
    phieuBaoHanhAll = bhRes.recordset.map((b) => ({
      ...b,
      NgayNhan: b.NgayNhan.toISOString(),
    }))
    tongBranchCounts = {
      Q1: branchCountRes[0].recordset[0] || {},
      Q7: branchCountRes[1].recordset[0] || {},
      TD: branchCountRes[2].recordset[0] || {},
    }

    const intRow = integrityRes.recordset[0]
    if (intRow && tongBranchCounts) {
      const fragTables = [
        "NhanVien",
        "TonKho",
        "DienThoai",
        "HoaDon",
        "ChiTietHoaDon",
        "PhieuChuyen",
        "ChiTietPhieuChuyen",
        "PhieuBaoHanh",
      ] as const
      const details = fragTables.map((tbl) => {
        const tongTotal = Number(intRow[tbl] ?? 0)
        const sumBranches =
          Number(tongBranchCounts!.Q1[tbl] ?? 0) +
          Number(tongBranchCounts!.Q7[tbl] ?? 0) +
          Number(tongBranchCounts!.TD[tbl] ?? 0)
        return {
          table: tbl,
          tongTotal,
          sumBranches,
          matched: tongTotal === sumBranches,
        }
      })
      integrity = {
        cthdThieuCha: Number(intRow.CTHD_ThieuCha ?? 0),
        ctpcThieuCha: Number(intRow.CTPC_ThieuCha ?? 0),
        tongMatchesSum: details.every((d) => d.matched),
        details,
      }
    }

    try {
      const [pubRes, artRes, joinRes, subRes] = await Promise.all([
        pool.request().query<{
          name: string
          pubid: string
          publisher: string
          publisher_db: string
          distributor: string
          description: string | null
          status: number
          snapshot_ready: number
          retention: number
          conflict_retention: number
        }>(`
          SELECT name, CAST(pubid AS varchar(40)) AS pubid, publisher, publisher_db, distributor, description, status, snapshot_ready, retention, conflict_retention
          FROM dbo.sysmergepublications
          ORDER BY name
        `),
        pool.request().query<{
          pubid: string
          name: string
          subset_filterclause: string | null
        }>(`
          SELECT CAST(pubid AS varchar(40)) AS pubid, name, subset_filterclause
          FROM dbo.sysmergearticles
          ORDER BY name
        `),
        pool.request().query<{
          pubid: string
          filtername: string
          articleName: string
          join_articlename: string
          join_filterclause: string
        }>(`
          SELECT
            CAST(sf.pubid AS varchar(40)) AS pubid,
            sf.filtername,
            a.name AS articleName,
            sf.join_articlename,
            sf.join_filterclause
          FROM dbo.sysmergesubsetfilters sf
          JOIN dbo.sysmergearticles a ON a.pubid = sf.pubid AND a.artid = sf.artid
        `),
        pool.request().query<{
          pubid: string
          subscriber_server: string
          db_name: string
          status: number
          subscriber_type: number
          last_sync_date: Date | null
          last_sync_status: number | null
          last_sync_summary: string | null
        }>(`
          SELECT
            CAST(pubid AS varchar(40)) AS pubid,
            subscriber_server,
            db_name,
            status,
            subscriber_type,
            last_sync_date,
            last_sync_status,
            last_sync_summary
          FROM dbo.sysmergesubscriptions
          WHERE subscriber_type <> 1
        `),
      ])

      publications = pubRes.recordset.map((p) => ({
        pubName: p.name,
        pubId: p.pubid,
        publisher: p.publisher,
        publisherDb: p.publisher_db,
        distributor: p.distributor,
        description: p.description,
        status: Number(p.status),
        snapshotReady: Number(p.snapshot_ready ?? 0),
        retention: Number(p.retention ?? 14),
        conflictRetention: Number(p.conflict_retention ?? 14),
        articles: artRes.recordset
          .filter((a) => a.pubid === p.pubid)
          .map((a) => ({
            articleName: a.name,
            filterClause: a.subset_filterclause?.trim() || null,
          })),
        joinFilters: joinRes.recordset
          .filter((j) => j.pubid === p.pubid)
          .map((j) => ({
            filterName: j.filtername,
            articleName: j.articleName,
            joinArticleName: j.join_articlename,
            joinFilterClause: j.join_filterclause,
          })),
        subscriptions: subRes.recordset
          .filter((s) => s.pubid === p.pubid)
          .map((s) => ({
            subscriberServer: s.subscriber_server,
            subscriberDb: s.db_name,
            status: Number(s.status),
            lastSyncDate: s.last_sync_date ? s.last_sync_date.toISOString() : null,
            lastSyncStatus:
              s.last_sync_status !== null ? Number(s.last_sync_status) : null,
            lastSyncSummary: s.last_sync_summary,
          })),
      }))
    } catch {
      publications = []
    }
  } catch (err) {
    tongOnline = false
    tongError =
      err instanceof Error ? err.message : "Không thể kết nối CSDL Tổng"

    // Fallback: assemble fragment data directly from the live child branches
    const firstWithBranches = branchResults.find((b) => b.chiNhanhList.length > 0)
    chiNhanhList =
      firstWithBranches?.chiNhanhList ||
      branchCodes.map((code) => ({
        MaCN: code,
        TenCN: BRANCH_CONFIGS[code].title,
        DiaChi: "TP.HCM",
        SoDienThoai: null,
      }))
    tonKhoAll = branchResults.flatMap((b) => b.tonKho)
    dienThoaiAll = branchResults.flatMap((b) => b.dienThoai)
    nhanVienAll = branchResults.flatMap((b) => b.nhanVien)
    hoaDonAll = branchResults.flatMap((b) => b.hoaDon)
    chiTietHDAll = branchResults.flatMap((b) => b.chiTietHD)
    phieuChuyenAll = branchResults.flatMap((b) => b.phieuChuyen)
    chiTietPCAll = branchResults.flatMap((b) => b.chiTietPC)
    phieuBaoHanhAll = branchResults.flatMap((b) => b.phieuBaoHanh)
  }

  const branchSnapshots: ChainBranchSyncSnapshot[] = branchResults.map((b) => {
    const pub = publications.find((p) => p.pubName === `QLCHDT_${b.code}`)
    const sub = pub?.subscriptions[0]
    return {
      branch: b.code,
      online: b.online,
      latencyMs: b.latencyMs,
      serverInstance: b.serverInstance,
      database: b.database,
      canWrite: b.canWrite,
      error: b.error,
      counts: b.counts,
      linkedServers: b.linkedServers,
      subscription: sub
        ? {
            status: sub.status,
            lastSyncDate: sub.lastSyncDate,
            lastSyncStatus: sub.lastSyncStatus,
            lastSyncSummary: sub.lastSyncSummary,
          }
        : null,
    }
  })

  return {
    checkedAt,
    tongOnline,
    tongServer,
    tongDatabase,
    tongError,
    publications,
    chiNhanhList,
    tonKhoAll,
    dienThoaiAll,
    nhanVienAll,
    hoaDonAll,
    chiTietHDAll,
    phieuChuyenAll,
    chiTietPCAll,
    phieuBaoHanhAll,
    integrity,
    tongBranchCounts,
    branchSnapshots,
  }
}
