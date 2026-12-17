import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import {
  getBranchDbInfo,
  getBranchPool,
  getTongPool,
  sql,
  withTimeout,
} from "@/lib/db"
import type { ConnectionHealth } from "@/lib/queries"
import type {
  ChiNhanh,
  ChiTietHoaDonItem,
  DienThoaiIMEI,
  HoaDonSummary,
  KhachHang,
  LinkedServerStatus,
  NhanVien,
  PhieuBaoHanhItem,
  PhieuChuyenItem,
  SanPham,
  TonKhoItem,
  TonKhoToanChuoiResult,
} from "@/lib/types"
import { queryTonKhoToanChuoiAction } from "@/app/actions/distributed-query-actions"

export interface BranchSyncRow {
  tableName: string
  mode: "Nhân bản toàn phần" | "Phân mảnh ngang" | "Dẫn xuất (JOIN)"
  branchCount: number
  tongCount: number | null
  diff: number | null
}

export interface BranchSyncComparison {
  branch: BranchCode
  branchOnline: boolean
  tongOnline: boolean
  branchServer: string
  branchDatabase: string
  tongServer: string | null
  tongDatabase: string | null
  checkedAt: string
  rows: BranchSyncRow[]
  subscription: {
    status: number
    lastSyncDate: string | null
    lastSyncStatus: number | null
    lastSyncSummary: string | null
  } | null
  linkedServers: LinkedServerStatus[]
  tongError?: string
}

export interface GlobalSoldImeiLookup {
  IMEI: string
  MaSP: string
  TenSP: string
  HangSX: string
  ThoiHanBH: number
  MaHD: string | null
  MaCN_Mua: string
  TenCN_Mua: string
  NgayBan: string | null
  HetHanBaoHanh: string | null
  ConHanBH: boolean | null
  TenKH: string | null
  SoDienThoaiKH: string | null
}

function toIso(d: Date | string | null | undefined): string {
  if (!d) return ""
  return d instanceof Date ? d.toISOString() : String(d)
}

async function tryGetTongPoolQuick(timeoutMs = 3000) {
  return withTimeout(getTongPool(), timeoutMs, "QLCHDT_TONG")
}

export async function getBranchConnectionHealth(
  branch: BranchCode
): Promise<ConnectionHealth> {
  const cfg = BRANCH_CONFIGS[branch]
  const info = getBranchDbInfo(branch)
  const start = Date.now()
  try {
    const pool = await withTimeout(getBranchPool(branch), 4500, cfg.shortName)
    const [metaRes, permRes] = await Promise.all([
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
    ])

    const perms = new Set(
      permRes.recordset.map((r) => r.permission_name.toUpperCase())
    )
    const canWrite = perms.has("INSERT") && perms.has("UPDATE")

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
      error:
        err instanceof Error
          ? err.message
          : `Không thể kết nối CSDL Chi nhánh ${cfg.shortName}`,
    }
  }
}

export async function getBranchDashboardData(branch: BranchCode) {
  const cfg = BRANCH_CONFIGS[branch]
  const pool = await getBranchPool(branch)

  const [
    branchRes,
    summaryRes,
    tonKhoRes,
    recentInvoicesRes,
    recentWarrantiesRes,
  ] = await Promise.all([
    pool
      .request()
      .input("MaCN", sql.Char(2), branch)
      .query<ChiNhanh>(`
        SELECT MaCN, TenCN, DiaChi, SoDienThoai
        FROM dbo.ChiNhanh
        WHERE MaCN = @MaCN
      `),
    pool
      .request()
      .input("MaCN", sql.Char(2), branch)
      .query<{
        DoanhThu: number
        SoHoaDon: number
        SoMayBan: number
        TongTonKho: number
        ImeiTrongKho: number
        ImeiDaBan: number
        SoNhanVien: number
        SoKhachHangCN: number
        SoKhachHangToanChuoi: number
        SoSanPham: number
        BaoHanhDangXuLy: number
        SoPhieuChuyen: number
      }>(`
        SELECT
          ISNULL((
            SELECT SUM(ct.DonGia)
            FROM dbo.ChiTietHoaDon ct
            JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
            WHERE hd.MaCN = @MaCN
          ), 0) AS DoanhThu,
          (SELECT COUNT(*) FROM dbo.HoaDon WHERE MaCN = @MaCN) AS SoHoaDon,
          (
            SELECT COUNT(*)
            FROM dbo.ChiTietHoaDon ct
            JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
            WHERE hd.MaCN = @MaCN
          ) AS SoMayBan,
          ISNULL((SELECT SUM(SoLuong) FROM dbo.TonKho WHERE MaCN = @MaCN), 0) AS TongTonKho,
          (SELECT COUNT(*) FROM dbo.DienThoai WHERE MaCN = @MaCN AND TrangThai = 'TRONG_KHO') AS ImeiTrongKho,
          (SELECT COUNT(*) FROM dbo.DienThoai WHERE MaCN = @MaCN AND TrangThai = 'DA_BAN') AS ImeiDaBan,
          (SELECT COUNT(*) FROM dbo.NhanVien WHERE MaCN = @MaCN) AS SoNhanVien,
          (SELECT COUNT(*) FROM dbo.KhachHang WHERE MaCN_Tao = @MaCN) AS SoKhachHangCN,
          (SELECT COUNT(*) FROM dbo.KhachHang) AS SoKhachHangToanChuoi,
          (SELECT COUNT(*) FROM dbo.SanPham) AS SoSanPham,
          (SELECT COUNT(*) FROM dbo.PhieuBaoHanh WHERE TrangThai <> 'DA_TRA') AS BaoHanhDangXuLy,
          (SELECT COUNT(*) FROM dbo.PhieuChuyen) AS SoPhieuChuyen
      `),
    pool
      .request()
      .input("MaCN", sql.Char(2), branch)
      .query<TonKhoItem>(`
        SELECT
          tk.MaCN,
          cn.TenCN,
          tk.MaSP,
          sp.TenSP,
          sp.HangSX,
          sp.DungLuong,
          sp.MauSac,
          CAST(sp.GiaBan AS float) AS GiaBan,
          tk.SoLuong
        FROM dbo.TonKho tk
        JOIN dbo.SanPham sp ON sp.MaSP = tk.MaSP
        JOIN dbo.ChiNhanh cn ON cn.MaCN = tk.MaCN
        WHERE tk.MaCN = @MaCN
        ORDER BY tk.SoLuong ASC, sp.TenSP
      `),
    pool.request().query<
      Omit<HoaDonSummary, "NgayLap"> & { NgayLap: Date }
    >(`
      SELECT TOP 8
        hd.MaHD,
        hd.MaCN,
        cn.TenCN,
        hd.MaKH,
        kh.HoTen AS TenKH,
        kh.SoDienThoai AS SoDienThoaiKH,
        hd.MaNV,
        nv.HoTen AS TenNV,
        hd.NgayLap,
        COUNT(ct.IMEI) AS SoLuongMay,
        ISNULL(SUM(CAST(ct.DonGia AS float)), 0) AS TongTien
      FROM dbo.HoaDon hd
      JOIN dbo.ChiNhanh cn ON cn.MaCN = hd.MaCN
      JOIN dbo.KhachHang kh ON kh.MaKH = hd.MaKH
      JOIN dbo.NhanVien nv ON nv.MaNV = hd.MaNV
      LEFT JOIN dbo.ChiTietHoaDon ct ON ct.MaHD = hd.MaHD
      GROUP BY hd.MaHD, hd.MaCN, cn.TenCN, hd.MaKH, kh.HoTen, kh.SoDienThoai, hd.MaNV, nv.HoTen, hd.NgayLap
      ORDER BY hd.NgayLap DESC, hd.MaHD DESC
    `),
    pool.request().query<
      Omit<PhieuBaoHanhItem, "NgayNhan" | "NgayTra" | "NgayMuaGoc"> & {
        NgayNhan: Date
        NgayTra: Date | null
      }
    >(`
      SELECT TOP 8
        bh.MaPBH,
        bh.IMEI,
        ISNULL(dt.MaSP, N'') AS MaSP,
        ISNULL(sp.TenSP, N'Máy ngoài site chi nhánh') AS TenSP,
        bh.MaCN_TiepNhan,
        cn.TenCN AS TenCN_TiepNhan,
        bh.MaNV_TiepNhan,
        nv.HoTen AS TenNV_TiepNhan,
        bh.NgayNhan,
        bh.MoTaLoi,
        bh.TrangThai,
        bh.NgayTra,
        NULL AS MaHD_Goc,
        NULL AS MaCN_MuaGoc,
        NULL AS TenCN_MuaGoc,
        NULL AS TenKH
      FROM dbo.PhieuBaoHanh bh
      JOIN dbo.ChiNhanh cn ON cn.MaCN = bh.MaCN_TiepNhan
      JOIN dbo.NhanVien nv ON nv.MaNV = bh.MaNV_TiepNhan
      LEFT JOIN dbo.DienThoai dt ON dt.IMEI = bh.IMEI
      LEFT JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
      ORDER BY bh.NgayNhan DESC, bh.MaPBH DESC
    `),
  ])

  const s = summaryRes.recordset[0]
  return {
    branch: branchRes.recordset[0] || {
      MaCN: cfg.code,
      TenCN: cfg.title,
      DiaChi: "TP.HCM",
      SoDienThoai: null,
    },
    stats: {
      doanhThu: Number(s?.DoanhThu ?? 0),
      soHoaDon: Number(s?.SoHoaDon ?? 0),
      soMayBan: Number(s?.SoMayBan ?? 0),
      tongTonKho: Number(s?.TongTonKho ?? 0),
      imeiTrongKho: Number(s?.ImeiTrongKho ?? 0),
      imeiDaBan: Number(s?.ImeiDaBan ?? 0),
      soNhanVien: Number(s?.SoNhanVien ?? 0),
      soKhachHangCN: Number(s?.SoKhachHangCN ?? 0),
      soKhachHangToanChuoi: Number(s?.SoKhachHangToanChuoi ?? 0),
      soSanPham: Number(s?.SoSanPham ?? 0),
      baoHanhDangXuLy: Number(s?.BaoHanhDangXuLy ?? 0),
      soPhieuChuyen: Number(s?.SoPhieuChuyen ?? 0),
    },
    tonKhoList: tonKhoRes.recordset,
    recentInvoices: recentInvoicesRes.recordset.map((r) => ({
      ...r,
      NgayLap: toIso(r.NgayLap),
    })),
    recentWarranties: recentWarrantiesRes.recordset.map((w) => ({
      ...w,
      NgayNhan: toIso(w.NgayNhan),
      NgayTra: w.NgayTra ? toIso(w.NgayTra) : null,
      NgayMuaGoc: null,
    })),
  }
}

export async function getBranchBanHangData(branch: BranchCode) {
  const pool = await getBranchPool(branch)

  const [imeiRes, customersRes, staffRes, invoicesRes, detailsRes, sanPhamRes] =
    await Promise.all([
      pool
        .request()
        .input("MaCN", sql.Char(2), branch)
        .query<
          Omit<DienThoaiIMEI, "NgayNhap" | "NgayBan"> & { NgayNhap: Date }
        >(`
          SELECT
            dt.IMEI,
            dt.MaSP,
            sp.TenSP,
            sp.HangSX,
            sp.DungLuong,
            sp.MauSac,
            CAST(sp.GiaBan AS float) AS GiaBan,
            sp.ThoiHanBH,
            dt.MaCN,
            cn.TenCN,
            dt.TrangThai,
            dt.NgayNhap
          FROM dbo.DienThoai dt
          JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
          JOIN dbo.ChiNhanh cn ON cn.MaCN = dt.MaCN
          WHERE dt.MaCN = @MaCN AND dt.TrangThai = 'TRONG_KHO'
          ORDER BY sp.TenSP, dt.NgayNhap, dt.IMEI
        `),
      pool
        .request()
        .input("MaCN", sql.Char(2), branch)
        .query<Omit<KhachHang, "NgayTao"> & { NgayTao: Date }>(`
          SELECT
            kh.MaKH,
            kh.HoTen,
            kh.SoDienThoai,
            kh.DiaChi,
            kh.MaCN_Tao,
            cn.TenCN AS TenCN_Tao,
            kh.NgayTao
          FROM dbo.KhachHang kh
          LEFT JOIN dbo.ChiNhanh cn ON cn.MaCN = kh.MaCN_Tao
          ORDER BY CASE WHEN kh.MaCN_Tao = @MaCN THEN 0 ELSE 1 END, kh.NgayTao DESC, kh.MaKH
        `),
      pool
        .request()
        .input("MaCN", sql.Char(2), branch)
        .query<NhanVien>(`
          SELECT nv.MaNV, nv.HoTen, nv.ChucVu, nv.MaCN, cn.TenCN
          FROM dbo.NhanVien nv
          JOIN dbo.ChiNhanh cn ON cn.MaCN = nv.MaCN
          WHERE nv.MaCN = @MaCN
          ORDER BY nv.MaNV
        `),
      pool.request().query<
        Omit<HoaDonSummary, "NgayLap"> & { NgayLap: Date }
      >(`
        SELECT
          hd.MaHD,
          hd.MaCN,
          cn.TenCN,
          hd.MaKH,
          kh.HoTen AS TenKH,
          kh.SoDienThoai AS SoDienThoaiKH,
          hd.MaNV,
          nv.HoTen AS TenNV,
          hd.NgayLap,
          COUNT(ct.IMEI) AS SoLuongMay,
          ISNULL(SUM(CAST(ct.DonGia AS float)), 0) AS TongTien
        FROM dbo.HoaDon hd
        JOIN dbo.ChiNhanh cn ON cn.MaCN = hd.MaCN
        JOIN dbo.KhachHang kh ON kh.MaKH = hd.MaKH
        JOIN dbo.NhanVien nv ON nv.MaNV = hd.MaNV
        LEFT JOIN dbo.ChiTietHoaDon ct ON ct.MaHD = hd.MaHD
        GROUP BY hd.MaHD, hd.MaCN, cn.TenCN, hd.MaKH, kh.HoTen, kh.SoDienThoai, hd.MaNV, nv.HoTen, hd.NgayLap
        ORDER BY hd.NgayLap DESC, hd.MaHD DESC
      `),
      pool.request().query<ChiTietHoaDonItem>(`
        SELECT
          ct.MaHD,
          ct.IMEI,
          ISNULL(dt.MaSP, '') AS MaSP,
          ISNULL(sp.TenSP, N'Sản phẩm') AS TenSP,
          ISNULL(sp.HangSX, '') AS HangSX,
          sp.MauSac,
          sp.DungLuong,
          CAST(ct.DonGia AS float) AS DonGia
        FROM dbo.ChiTietHoaDon ct
        LEFT JOIN dbo.DienThoai dt ON dt.IMEI = ct.IMEI
        LEFT JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
        ORDER BY ct.MaHD DESC, ct.IMEI
      `),
      pool.request().query<SanPham>(`
        SELECT
          MaSP, TenSP, HangSX, DungLuong, MauSac,
          CAST(GiaBan AS float) AS GiaBan,
          ThoiHanBH
        FROM dbo.SanPham
        ORDER BY TenSP
      `),
    ])

  const detailMap = new Map<string, ChiTietHoaDonItem[]>()
  for (const d of detailsRes.recordset) {
    const arr = detailMap.get(d.MaHD) || []
    arr.push(d)
    detailMap.set(d.MaHD, arr)
  }

  return {
    availableImeis: imeiRes.recordset.map((r) => ({
      ...r,
      NgayNhap: toIso(r.NgayNhap),
    })),
    customers: customersRes.recordset.map((c) => ({
      ...c,
      NgayTao: toIso(c.NgayTao),
    })),
    staff: staffRes.recordset,
    invoices: invoicesRes.recordset.map((hd) => ({
      ...hd,
      NgayLap: toIso(hd.NgayLap),
      ChiTiet: detailMap.get(hd.MaHD) || [],
    })),
    sanPhamList: sanPhamRes.recordset,
  }
}

export async function getBranchKhoAndChuyenData(branch: BranchCode) {
  const pool = await getBranchPool(branch)

  const [tonKhoRes, imeisRes, pcRes, pcDetailRes, sanPhamRes, staffRes, branchesRes] =
    await Promise.all([
      pool
        .request()
        .input("MaCN", sql.Char(2), branch)
        .query<TonKhoItem>(`
          SELECT
            tk.MaCN,
            cn.TenCN,
            tk.MaSP,
            sp.TenSP,
            sp.HangSX,
            sp.DungLuong,
            sp.MauSac,
            CAST(sp.GiaBan AS float) AS GiaBan,
            tk.SoLuong
          FROM dbo.TonKho tk
          JOIN dbo.SanPham sp ON sp.MaSP = tk.MaSP
          JOIN dbo.ChiNhanh cn ON cn.MaCN = tk.MaCN
          WHERE tk.MaCN = @MaCN
          ORDER BY sp.TenSP
        `),
      pool
        .request()
        .input("MaCN", sql.Char(2), branch)
        .query<
          Omit<DienThoaiIMEI, "NgayNhap" | "NgayBan"> & {
            NgayNhap: Date
            NgayBan: Date | null
          }
        >(`
          SELECT
            dt.IMEI,
            dt.MaSP,
            sp.TenSP,
            sp.HangSX,
            sp.DungLuong,
            sp.MauSac,
            CAST(sp.GiaBan AS float) AS GiaBan,
            sp.ThoiHanBH,
            dt.MaCN,
            cn.TenCN,
            dt.TrangThai,
            dt.NgayNhap,
            ct.MaHD,
            hd.MaCN AS MaCN_Ban,
            hd.NgayLap AS NgayBan,
            (SELECT COUNT(*) FROM dbo.PhieuBaoHanh pb WHERE pb.IMEI = dt.IMEI) AS SoLanBaoHanh
          FROM dbo.DienThoai dt
          JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
          JOIN dbo.ChiNhanh cn ON cn.MaCN = dt.MaCN
          LEFT JOIN dbo.ChiTietHoaDon ct ON ct.IMEI = dt.IMEI
          LEFT JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
          WHERE dt.MaCN = @MaCN
          ORDER BY dt.TrangThai DESC, dt.NgayNhap DESC, dt.IMEI
        `),
      pool.request().query<
        Omit<PhieuChuyenItem, "NgayChuyen"> & { NgayChuyen: Date }
      >(`
        SELECT
          pc.MaPC,
          pc.MaCN_Di,
          cn1.TenCN AS TenCN_Di,
          pc.MaCN_Den,
          cn2.TenCN AS TenCN_Den,
          pc.MaNV,
          nv.HoTen AS TenNV,
          pc.NgayChuyen,
          COUNT(ct.IMEI) AS SoLuongIMEI
        FROM dbo.PhieuChuyen pc
        JOIN dbo.ChiNhanh cn1 ON cn1.MaCN = pc.MaCN_Di
        JOIN dbo.ChiNhanh cn2 ON cn2.MaCN = pc.MaCN_Den
        JOIN dbo.NhanVien nv ON nv.MaNV = pc.MaNV
        LEFT JOIN dbo.ChiTietPhieuChuyen ct ON ct.MaPC = pc.MaPC
        GROUP BY pc.MaPC, pc.MaCN_Di, cn1.TenCN, pc.MaCN_Den, cn2.TenCN, pc.MaNV, nv.HoTen, pc.NgayChuyen
        ORDER BY pc.NgayChuyen DESC, pc.MaPC DESC
      `),
      pool.request().query<{
        MaPC: string
        IMEI: string
        MaSP: string
        TenSP: string
      }>(`
        SELECT
          ct.MaPC,
          ct.IMEI,
          ISNULL(dt.MaSP, '') AS MaSP,
          ISNULL(sp.TenSP, N'Đã chuyển ra khỏi chi nhánh') AS TenSP
        FROM dbo.ChiTietPhieuChuyen ct
        LEFT JOIN dbo.DienThoai dt ON dt.IMEI = ct.IMEI
        LEFT JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
      `),
      pool.request().query<SanPham>(`
        SELECT MaSP, TenSP, HangSX, DungLuong, MauSac, CAST(GiaBan AS float) AS GiaBan, ThoiHanBH
        FROM dbo.SanPham
        ORDER BY TenSP
      `),
      pool
        .request()
        .input("MaCN", sql.Char(2), branch)
        .query<NhanVien>(`
          SELECT nv.MaNV, nv.HoTen, nv.ChucVu, nv.MaCN, cn.TenCN
          FROM dbo.NhanVien nv
          JOIN dbo.ChiNhanh cn ON cn.MaCN = nv.MaCN
          WHERE nv.MaCN = @MaCN
          ORDER BY nv.MaNV
        `),
      pool.request().query<ChiNhanh>(`
        SELECT MaCN, TenCN, DiaChi, SoDienThoai
        FROM dbo.ChiNhanh
        ORDER BY MaCN
      `),
    ])

  const pcDetailMap = new Map<
    string,
    { IMEI: string; MaSP: string; TenSP: string }[]
  >()
  for (const d of pcDetailRes.recordset) {
    const arr = pcDetailMap.get(d.MaPC) || []
    arr.push({ IMEI: d.IMEI, MaSP: d.MaSP, TenSP: d.TenSP })
    pcDetailMap.set(d.MaPC, arr)
  }

  const chainStock: TonKhoToanChuoiResult = await queryTonKhoToanChuoiAction(branch)

  let tongOnline = false
  let tonKhoKhacCN: TonKhoItem[] = []
  try {
    const tongPool = await tryGetTongPoolQuick()
    const otherRes = await tongPool
      .request()
      .input("MaCN", sql.Char(2), branch)
      .query<TonKhoItem>(`
        SELECT
          RTRIM(tk.MaCN) AS MaCN,
          cn.TenCN,
          RTRIM(tk.MaSP) AS MaSP,
          sp.TenSP,
          sp.HangSX,
          sp.DungLuong,
          sp.MauSac,
          CAST(sp.GiaBan AS float) AS GiaBan,
          tk.SoLuong
        FROM dbo.TonKho tk
        JOIN dbo.SanPham sp ON sp.MaSP = tk.MaSP
        JOIN dbo.ChiNhanh cn ON cn.MaCN = tk.MaCN
        WHERE tk.MaCN <> @MaCN
        ORDER BY tk.MaCN, sp.TenSP
      `)
    tonKhoKhacCN = otherRes.recordset
    tongOnline = true
  } catch {
    tongOnline = false
  }

  return {
    tonKhoList: tonKhoRes.recordset,
    imeis: imeisRes.recordset.map((r) => ({
      ...r,
      NgayNhap: toIso(r.NgayNhap),
      NgayBan: r.NgayBan ? toIso(r.NgayBan) : null,
    })),
    phieuChuyenList: pcRes.recordset.map((pc) => ({
      ...pc,
      NgayChuyen: toIso(pc.NgayChuyen),
      DanhSachIMEI: pcDetailMap.get(pc.MaPC) || [],
    })),
    sanPhamList: sanPhamRes.recordset,
    staff: staffRes.recordset,
    branches: branchesRes.recordset,
    tongOnline,
    tonKhoKhacCN,
    chainStock,
  }
}

function enrichWarrantyDates(
  raw: Omit<GlobalSoldImeiLookup, "NgayBan" | "HetHanBaoHanh" | "ConHanBH"> & {
    NgayBan: Date | string | null
  }
): GlobalSoldImeiLookup {
  const ngayBanIso = raw.NgayBan ? toIso(raw.NgayBan) : null
  let hetHanIso: string | null = null
  let conHan: boolean | null = null
  if (ngayBanIso) {
    const d = new Date(ngayBanIso)
    if (!Number.isNaN(d.getTime())) {
      const exp = new Date(d.getTime())
      exp.setMonth(exp.getMonth() + Number(raw.ThoiHanBH || 12))
      hetHanIso = exp.toISOString()
      conHan = exp.getTime() >= Date.now()
    }
  }
  return {
    ...raw,
    IMEI: raw.IMEI.trim(),
    MaSP: raw.MaSP.trim(),
    MaCN_Mua: raw.MaCN_Mua.trim(),
    MaHD: raw.MaHD ? raw.MaHD.trim() : null,
    NgayBan: ngayBanIso,
    HetHanBaoHanh: hetHanIso,
    ConHanBH: conHan,
  }
}

export async function getBranchBaoHanhData(branch: BranchCode) {
  const cfg = BRANCH_CONFIGS[branch]
  const pool = await getBranchPool(branch)

  const [warrantiesRes, localSoldRes, staffRes] = await Promise.all([
    pool.request().query<
      Omit<PhieuBaoHanhItem, "NgayNhan" | "NgayTra" | "NgayMuaGoc"> & {
        NgayNhan: Date
        NgayTra: Date | null
        NgayMuaGoc: Date | null
      }
    >(`
      SELECT
        RTRIM(bh.MaPBH) AS MaPBH,
        RTRIM(bh.IMEI) AS IMEI,
        ISNULL(RTRIM(dt.MaSP), '') AS MaSP,
        ISNULL(sp.TenSP, N'Chưa rõ (IMEI từ CN khác)') AS TenSP,
        RTRIM(bh.MaCN_TiepNhan) AS MaCN_TiepNhan,
        cn.TenCN AS TenCN_TiepNhan,
        RTRIM(bh.MaNV_TiepNhan) AS MaNV_TiepNhan,
        nv.HoTen AS TenNV_TiepNhan,
        bh.NgayNhan,
        bh.MoTaLoi,
        RTRIM(bh.TrangThai) AS TrangThai,
        bh.NgayTra,
        RTRIM(ct.MaHD) AS MaHD_Goc,
        RTRIM(hd.MaCN) AS MaCN_MuaGoc,
        cn_mua.TenCN AS TenCN_MuaGoc,
        hd.NgayLap AS NgayMuaGoc,
        kh.HoTen AS TenKH
      FROM dbo.PhieuBaoHanh bh
      JOIN dbo.ChiNhanh cn ON cn.MaCN = bh.MaCN_TiepNhan
      JOIN dbo.NhanVien nv ON nv.MaNV = bh.MaNV_TiepNhan
      LEFT JOIN dbo.DienThoai dt ON dt.IMEI = bh.IMEI
      LEFT JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
      LEFT JOIN dbo.ChiTietHoaDon ct ON ct.IMEI = bh.IMEI
      LEFT JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
      LEFT JOIN dbo.ChiNhanh cn_mua ON cn_mua.MaCN = hd.MaCN
      LEFT JOIN dbo.KhachHang kh ON kh.MaKH = hd.MaKH
      ORDER BY
        CASE bh.TrangThai WHEN 'TIEP_NHAN' THEN 0 WHEN 'DANG_SUA' THEN 1 ELSE 2 END,
        bh.NgayNhan DESC,
        bh.MaPBH DESC
    `),
    pool
      .request()
      .input("DefaultTenCN", sql.NVarChar(50), cfg.shortName)
      .query<
        Omit<GlobalSoldImeiLookup, "NgayBan" | "HetHanBaoHanh" | "ConHanBH"> & {
          NgayBan: Date | null
        }
      >(`
        SELECT
          RTRIM(dt.IMEI) AS IMEI,
          RTRIM(dt.MaSP) AS MaSP,
          sp.TenSP,
          sp.HangSX,
          sp.ThoiHanBH,
          RTRIM(ct.MaHD) AS MaHD,
          ISNULL(RTRIM(hd.MaCN), RTRIM(dt.MaCN)) AS MaCN_Mua,
          ISNULL(cn.TenCN, @DefaultTenCN) AS TenCN_Mua,
          hd.NgayLap AS NgayBan,
          kh.HoTen AS TenKH,
          RTRIM(kh.SoDienThoai) AS SoDienThoaiKH
        FROM dbo.DienThoai dt
        JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
        LEFT JOIN dbo.ChiTietHoaDon ct ON ct.IMEI = dt.IMEI
        LEFT JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
        LEFT JOIN dbo.ChiNhanh cn ON cn.MaCN = hd.MaCN
        LEFT JOIN dbo.KhachHang kh ON kh.MaKH = hd.MaKH
        WHERE dt.TrangThai = 'DA_BAN'
        ORDER BY hd.NgayLap DESC, dt.IMEI
      `),
    pool
      .request()
      .input("MaCN", sql.Char(2), branch)
      .query<NhanVien>(`
        SELECT RTRIM(nv.MaNV) AS MaNV, nv.HoTen, nv.ChucVu, RTRIM(nv.MaCN) AS MaCN, cn.TenCN
        FROM dbo.NhanVien nv
        JOIN dbo.ChiNhanh cn ON cn.MaCN = nv.MaCN
        WHERE nv.MaCN = @MaCN
        ORDER BY nv.MaNV
      `),
  ])

  const globalMap = new Map<string, GlobalSoldImeiLookup>()
  for (const item of localSoldRes.recordset) {
    const enriched = enrichWarrantyDates(item)
    globalMap.set(enriched.IMEI, enriched)
  }

  // Truy vấn song song 2 chi nhánh còn lại (mô hình ngang hàng, hoạt động ngay cả khi Máy Tổng offline)
  const peerBranches = (["Q1", "Q7", "TD"] as BranchCode[]).filter(
    (b) => b !== branch
  )
  const peerOnlineBranches: BranchCode[] = []
  await Promise.all(
    peerBranches.map(async (peerCode) => {
      try {
        const peerPool = await withTimeout(
          getBranchPool(peerCode),
          3500,
          peerCode
        )
        const peerRes = await peerPool
          .request()
          .input("DefaultTenCN", sql.NVarChar(50), BRANCH_CONFIGS[peerCode].shortName)
          .query<
            Omit<
              GlobalSoldImeiLookup,
              "NgayBan" | "HetHanBaoHanh" | "ConHanBH"
            > & { NgayBan: Date | null }
          >(`
            SELECT
              RTRIM(dt.IMEI) AS IMEI,
              RTRIM(dt.MaSP) AS MaSP,
              sp.TenSP,
              sp.HangSX,
              sp.ThoiHanBH,
              RTRIM(ct.MaHD) AS MaHD,
              ISNULL(RTRIM(hd.MaCN), RTRIM(dt.MaCN)) AS MaCN_Mua,
              ISNULL(cn.TenCN, @DefaultTenCN) AS TenCN_Mua,
              hd.NgayLap AS NgayBan,
              kh.HoTen AS TenKH,
              RTRIM(kh.SoDienThoai) AS SoDienThoaiKH
            FROM dbo.DienThoai dt
            JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
            LEFT JOIN dbo.ChiTietHoaDon ct ON ct.IMEI = dt.IMEI
            LEFT JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
            LEFT JOIN dbo.ChiNhanh cn ON cn.MaCN = hd.MaCN
            LEFT JOIN dbo.KhachHang kh ON kh.MaKH = hd.MaKH
            WHERE dt.TrangThai = 'DA_BAN'
          `)
        peerOnlineBranches.push(peerCode)
        for (const row of peerRes.recordset) {
          const enriched = enrichWarrantyDates(row)
          globalMap.set(enriched.IMEI, enriched)
        }
      } catch {
        // peer branch offline
      }
    })
  )

  // Bổ sung thêm dữ liệu từ QLCHDT_TONG (nếu online) để phủ trường hợp 1 chi nhánh ngang hàng đang tắt
  let tongOnline = false
  try {
    const tongPool = await tryGetTongPoolQuick()
    const tongSoldRes = await tongPool.request().query<
      Omit<GlobalSoldImeiLookup, "NgayBan" | "HetHanBaoHanh" | "ConHanBH"> & {
        NgayBan: Date | null
      }
    >(`
      SELECT
        RTRIM(dt.IMEI) AS IMEI,
        RTRIM(dt.MaSP) AS MaSP,
        sp.TenSP,
        sp.HangSX,
        sp.ThoiHanBH,
        RTRIM(ct.MaHD) AS MaHD,
        ISNULL(RTRIM(hd.MaCN), RTRIM(dt.MaCN)) AS MaCN_Mua,
        cn.TenCN AS TenCN_Mua,
        hd.NgayLap AS NgayBan,
        kh.HoTen AS TenKH,
        RTRIM(kh.SoDienThoai) AS SoDienThoaiKH
      FROM dbo.DienThoai dt
      JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
      LEFT JOIN dbo.ChiTietHoaDon ct ON ct.IMEI = dt.IMEI
      LEFT JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
      LEFT JOIN dbo.ChiNhanh cn ON cn.MaCN = ISNULL(hd.MaCN, dt.MaCN)
      LEFT JOIN dbo.KhachHang kh ON kh.MaKH = hd.MaKH
      WHERE dt.TrangThai = 'DA_BAN'
      ORDER BY ISNULL(hd.MaCN, dt.MaCN), hd.NgayLap DESC, dt.IMEI
    `)
    tongOnline = true
    for (const item of tongSoldRes.recordset) {
      const enriched = enrichWarrantyDates(item)
      if (!globalMap.has(enriched.IMEI)) {
        globalMap.set(enriched.IMEI, enriched)
      }
    }
  } catch {
    tongOnline = false
  }

  const globalSoldImeis = Array.from(globalMap.values()).sort((a, b) => {
    const tA = a.NgayBan ? new Date(a.NgayBan).getTime() : 0
    const tB = b.NgayBan ? new Date(b.NgayBan).getTime() : 0
    return tB - tA
  })

  const warranties: PhieuBaoHanhItem[] = warrantiesRes.recordset.map((w) => {
    const origin = globalMap.get(w.IMEI.trim())
    return {
      ...w,
      MaSP: w.MaSP || origin?.MaSP || "",
      TenSP: w.MaSP ? w.TenSP : origin?.TenSP || w.TenSP,
      MaHD_Goc: w.MaHD_Goc || origin?.MaHD || null,
      MaCN_MuaGoc: w.MaCN_MuaGoc || origin?.MaCN_Mua || null,
      TenCN_MuaGoc: w.TenCN_MuaGoc || origin?.TenCN_Mua || null,
      NgayMuaGoc: w.NgayMuaGoc
        ? toIso(w.NgayMuaGoc)
        : origin?.NgayBan || null,
      TenKH: w.TenKH || origin?.TenKH || null,
      NgayNhan: toIso(w.NgayNhan),
      NgayTra: w.NgayTra ? toIso(w.NgayTra) : null,
    }
  })

  return {
    warranties,
    soldImeis: globalSoldImeis,
    staff: staffRes.recordset,
    tongOnline,
    peerOnlineBranches,
  }
}

export async function getBranchKhachHangNhanSuData(branch: BranchCode) {
  const pool = await getBranchPool(branch)

  const [customersRes, staffRes, usageRes] = await Promise.all([
    pool
      .request()
      .input("MaCN", sql.Char(2), branch)
      .query<Omit<KhachHang, "NgayTao"> & { NgayTao: Date }>(`
        SELECT
          kh.MaKH,
          kh.HoTen,
          kh.SoDienThoai,
          kh.DiaChi,
          kh.MaCN_Tao,
          cn.TenCN AS TenCN_Tao,
          kh.NgayTao,
          COUNT(DISTINCT hd.MaHD) AS SoHoaDon,
          ISNULL(SUM(CAST(ct.DonGia AS float)), 0) AS TongChiTieu
        FROM dbo.KhachHang kh
        LEFT JOIN dbo.ChiNhanh cn ON cn.MaCN = kh.MaCN_Tao
        LEFT JOIN dbo.HoaDon hd ON hd.MaKH = kh.MaKH
        LEFT JOIN dbo.ChiTietHoaDon ct ON ct.MaHD = hd.MaHD
        GROUP BY kh.MaKH, kh.HoTen, kh.SoDienThoai, kh.DiaChi, kh.MaCN_Tao, cn.TenCN, kh.NgayTao
        ORDER BY CASE WHEN kh.MaCN_Tao = @MaCN THEN 0 ELSE 1 END, kh.NgayTao DESC, kh.MaKH
      `),
    pool
      .request()
      .input("MaCN", sql.Char(2), branch)
      .query<NhanVien>(`
        SELECT nv.MaNV, nv.HoTen, nv.ChucVu, nv.MaCN, cn.TenCN
        FROM dbo.NhanVien nv
        JOIN dbo.ChiNhanh cn ON cn.MaCN = nv.MaCN
        WHERE nv.MaCN = @MaCN
        ORDER BY nv.MaNV
      `),
    pool
      .request()
      .input("MaCN", sql.Char(2), branch)
      .query<{ MaNV: string; RefCount: number }>(`
        SELECT
          nv.MaNV,
          (
            (SELECT COUNT(*) FROM dbo.HoaDon h WHERE h.MaNV = nv.MaNV) +
            (SELECT COUNT(*) FROM dbo.PhieuBaoHanh p WHERE p.MaNV_TiepNhan = nv.MaNV) +
            (SELECT COUNT(*) FROM dbo.PhieuChuyen c WHERE c.MaNV = nv.MaNV)
          ) AS RefCount
        FROM dbo.NhanVien nv
        WHERE nv.MaCN = @MaCN
      `),
  ])

  const staffRefCount: Record<string, number> = {}
  for (const u of usageRes.recordset) {
    staffRefCount[u.MaNV] = u.RefCount
  }

  return {
    customers: customersRes.recordset.map((c) => ({
      ...c,
      NgayTao: toIso(c.NgayTao),
    })),
    staff: staffRes.recordset,
    staffRefCount,
  }
}

export async function getBranchSyncComparison(
  branch: BranchCode
): Promise<BranchSyncComparison> {
  const cfg = BRANCH_CONFIGS[branch]
  const checkedAt = new Date().toISOString()
  let branchOnline = false
  let branchServer = cfg.subscriberServer
  let branchDatabase = cfg.databaseLabel
  let branchCounts: Record<string, number> = {}
  let linkedServers: LinkedServerStatus[] = []

  try {
    const branchPool = await getBranchPool(branch)
    const [metaRes, countRes] = await Promise.all([
      branchPool
        .request()
        .query<{ srv: string; db: string }>(
          `SELECT CAST(@@SERVERNAME AS nvarchar(128)) AS srv, DB_NAME() AS db`
        ),
      branchPool.request().query<Record<string, number>>(`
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
      `),
    ])
    branchOnline = true
    branchServer = metaRes.recordset[0]?.srv || branchServer
    branchDatabase = metaRes.recordset[0]?.db || branchDatabase
    branchCounts = countRes.recordset[0] || {}

    try {
      const lsRes = await branchPool.request().query<{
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
      linkedServers = lsRes.recordset.map((r) => ({
        name: r.name,
        dataSource: r.data_source,
        rpcOut: Boolean(r.is_rpc_out_enabled),
        dataAccess: Boolean(r.is_data_access_enabled),
      }))
    } catch {
      linkedServers = []
    }
  } catch {
    branchOnline = false
  }

  let tongOnline = false
  let tongServer: string | null = null
  let tongDatabase: string | null = null
  let tongCounts: Record<string, number> | null = null
  let subscription: BranchSyncComparison["subscription"] = null
  let tongError: string | undefined

  try {
    const tongPool = await tryGetTongPoolQuick()
    const [metaRes, countRes] = await Promise.all([
      tongPool
        .request()
        .query<{ srv: string; db: string }>(
          `SELECT CAST(@@SERVERNAME AS nvarchar(128)) AS srv, DB_NAME() AS db`
        ),
      tongPool
        .request()
        .input("MaCN", sql.Char(2), branch)
        .query<Record<string, number>>(`
          SELECT
            (SELECT COUNT(*) FROM dbo.ChiNhanh) AS ChiNhanh,
            (SELECT COUNT(*) FROM dbo.SanPham) AS SanPham,
            (SELECT COUNT(*) FROM dbo.KhachHang) AS KhachHang,
            (SELECT COUNT(*) FROM dbo.NhanVien WHERE MaCN = @MaCN) AS NhanVien,
            (SELECT COUNT(*) FROM dbo.TonKho WHERE MaCN = @MaCN) AS TonKho,
            (SELECT COUNT(*) FROM dbo.DienThoai WHERE MaCN = @MaCN) AS DienThoai,
            (SELECT COUNT(*) FROM dbo.HoaDon WHERE MaCN = @MaCN) AS HoaDon,
            (
              SELECT COUNT(*)
              FROM dbo.ChiTietHoaDon ct
              JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
              WHERE hd.MaCN = @MaCN
            ) AS ChiTietHoaDon,
            (SELECT COUNT(*) FROM dbo.PhieuBaoHanh WHERE MaCN_TiepNhan = @MaCN) AS PhieuBaoHanh,
            (SELECT COUNT(*) FROM dbo.PhieuChuyen WHERE MaCN_Di = @MaCN) AS PhieuChuyen,
            (
              SELECT COUNT(*)
              FROM dbo.ChiTietPhieuChuyen ct
              JOIN dbo.PhieuChuyen pc ON pc.MaPC = ct.MaPC
              WHERE pc.MaCN_Di = @MaCN
            ) AS ChiTietPhieuChuyen
        `),
    ])
    tongOnline = true
    tongServer = metaRes.recordset[0]?.srv || null
    tongDatabase = metaRes.recordset[0]?.db || null
    tongCounts = countRes.recordset[0] || null

    try {
      const subReq = tongPool.request()
      cfg.subscriberLikePatterns.forEach((pat, idx) => {
        subReq.input(`Pat${idx}`, sql.NVarChar(128), pat)
      })
      const likeOr = cfg.subscriberLikePatterns
        .map((_, idx) => `UPPER(subscriber_server) LIKE @Pat${idx}`)
        .join(" OR ")
      const subRes = await subReq.query<{
        status: number
        last_sync_date: Date | null
        last_sync_status: number | null
        last_sync_summary: string | null
      }>(`
        SELECT TOP 1 status, last_sync_date, last_sync_status, last_sync_summary
        FROM dbo.sysmergesubscriptions
        WHERE ${likeOr}
           OR UPPER(db_name) = 'QLCHDT_${branch}'
        ORDER BY last_sync_date DESC
      `)
      if (subRes.recordset[0]) {
        const s = subRes.recordset[0]
        subscription = {
          status: s.status,
          lastSyncDate: s.last_sync_date ? toIso(s.last_sync_date) : null,
          lastSyncStatus: s.last_sync_status,
          lastSyncSummary: s.last_sync_summary,
        }
      }
    } catch {
      // Metadata views optional for web_dev
    }
  } catch (err) {
    tongOnline = false
    tongError =
      err instanceof Error ? err.message : "Không thể kết nối CSDL Tổng"
  }

  const schema: Array<{
    tableName: string
    mode: BranchSyncRow["mode"]
  }> = [
    { tableName: "ChiNhanh", mode: "Nhân bản toàn phần" },
    { tableName: "SanPham", mode: "Nhân bản toàn phần" },
    { tableName: "KhachHang", mode: "Nhân bản toàn phần" },
    { tableName: "NhanVien", mode: "Phân mảnh ngang" },
    { tableName: "TonKho", mode: "Phân mảnh ngang" },
    { tableName: "DienThoai", mode: "Phân mảnh ngang" },
    { tableName: "HoaDon", mode: "Phân mảnh ngang" },
    { tableName: "ChiTietHoaDon", mode: "Dẫn xuất (JOIN)" },
    { tableName: "PhieuBaoHanh", mode: "Phân mảnh ngang" },
    { tableName: "PhieuChuyen", mode: "Phân mảnh ngang" },
    { tableName: "ChiTietPhieuChuyen", mode: "Dẫn xuất (JOIN)" },
  ]

  const rows: BranchSyncRow[] = schema.map((item) => {
    const branchVal = Number(branchCounts[item.tableName] ?? 0)
    const tongVal =
      tongCounts !== null ? Number(tongCounts[item.tableName] ?? 0) : null
    return {
      tableName: item.tableName,
      mode: item.mode,
      branchCount: branchVal,
      tongCount: tongVal,
      diff: tongVal !== null ? branchVal - tongVal : null,
    }
  })

  return {
    branch,
    branchOnline,
    tongOnline,
    branchServer,
    branchDatabase,
    tongServer,
    tongDatabase,
    checkedAt,
    rows,
    subscription,
    linkedServers,
    tongError,
  }
}
