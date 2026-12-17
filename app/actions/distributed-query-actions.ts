"use server"

import { type BranchCode } from "@/lib/branch-config"
import {
  getBranchPool,
  getTongPool,
  isSpUnavailableError,
  sql,
  withTimeout,
} from "@/lib/db"
import type {
  DoanhThuToanChuoiResult,
  DoanhThuToanChuoiRow,
  LichSuMuaHangCustomer,
  LichSuMuaHangItem,
  LichSuMuaHangResult,
  LichSuMuaHangSummary,
  LinkedServerStatus,
  TonKhoToanChuoiResult,
  TonKhoToanChuoiRow,
  TonKhoToanChuoiTotal,
} from "@/lib/types"

const ALL_BRANCHES: BranchCode[] = ["Q1", "Q7", "TD"]

function toIso(d: Date | string | null | undefined): string | null {
  if (!d) return null
  return d instanceof Date ? d.toISOString() : String(d)
}

/**
 * Quy ước Linked Server theo Bảng II.12 & II.13 trong báo cáo:
 * Q1 < Q7 < TD: LINK1 là chi nhánh có mã nhỏ hơn trong 2 chi nhánh còn lại.
 */
function getPeerMapping(branch: BranchCode): {
  code: BranchCode
  nguon: "MAY_NAY" | "LINK1" | "LINK2"
}[] {
  const others = ALL_BRANCHES.filter((b) => b !== branch)
  return [
    { code: branch, nguon: "MAY_NAY" },
    { code: others[0], nguon: "LINK1" },
    { code: others[1], nguon: "LINK2" },
  ]
}

// 1. Tra cứu tồn kho toàn chuỗi qua dbo.sp_TraTonKhoToanChuoi (Linked Server LINK1/LINK2)
export async function queryTonKhoToanChuoiAction(
  branch: BranchCode,
  maSP?: string
): Promise<TonKhoToanChuoiResult> {
  const filterSp = maSP?.trim() || null

  // Bước 1: Ưu tiên gọi SP phân tán trên SQL Server chi nhánh
  try {
    const pool = await withTimeout(getBranchPool(branch), 4500, branch)
    const req = pool.request()
    if (filterSp) {
      req.input("MaSP", sql.VarChar(10), filterSp)
    }
    const spRes = await withTimeout(
      req.execute("dbo.sp_TraTonKhoToanChuoi"),
      14000,
      "sp_TraTonKhoToanChuoi"
    )

    const sets = Array.isArray(spRes.recordsets) ? spRes.recordsets : []
    const rawRows = (sets[0] || []) as Record<string, unknown>[]
    const rawTotals = (sets[1] || []) as Record<string, unknown>[]

    const rows: TonKhoToanChuoiRow[] = rawRows.map((r) => ({
      Nguon: String(r.Nguon ?? "").trim(),
      MaCN: r.MaCN ? String(r.MaCN).trim() : null,
      MaSP: r.MaSP ? String(r.MaSP).trim() : null,
      TenSP: r.TenSP ? String(r.TenSP) : null,
      SoLuong:
        r.SoLuong !== null && r.SoLuong !== undefined ? Number(r.SoLuong) : null,
      GhiChu: r.GhiChu ? String(r.GhiChu) : null,
    }))

    const totals: TonKhoToanChuoiTotal[] = rawTotals.map((t) => ({
      MaSP: String(t.MaSP ?? "").trim(),
      TenSP: String(t.TenSP ?? ""),
      TongToanChuoi: Number(t.TongToanChuoi ?? 0),
    }))

    return {
      ok: true,
      source: "SP_LINKED_SERVER",
      note: `Thực thi trực tiếp EXEC dbo.sp_TraTonKhoToanChuoi tại site ${branch} (qua LINK1 / LINK2).`,
      rows,
      totals,
    }
  } catch (err) {
    if (!isSpUnavailableError(err)) {
      // Nếu lỗi timeout/mạng nội bộ SP, vẫn fallback để không treo giao diện demo
    }
  }

  // Bước 2: Fallback truy vấn song song 3 site chi nhánh (chịu lỗi từng site giống TRY...CATCH trong SP)
  const peers = getPeerMapping(branch)
  const results = await Promise.all(
    peers.map(async (peer): Promise<{ rows: TonKhoToanChuoiRow[] }> => {
      try {
        const pool = await withTimeout(getBranchPool(peer.code), 3500, peer.code)
        const req = pool.request().input("MaCN", sql.Char(2), peer.code)
        if (filterSp) req.input("MaSP", sql.VarChar(10), filterSp)
        const res = await req.query<{
          MaCN: string
          MaSP: string
          TenSP: string
          SoLuong: number
        }>(`
          SELECT
            RTRIM(tk.MaCN) AS MaCN,
            RTRIM(tk.MaSP) AS MaSP,
            sp.TenSP,
            tk.SoLuong
          FROM dbo.TonKho tk
          JOIN dbo.SanPham sp ON sp.MaSP = tk.MaSP
          WHERE tk.MaCN = @MaCN
            ${filterSp ? "AND tk.MaSP = @MaSP" : ""}
          ORDER BY tk.MaSP
        `)
        return {
          rows: res.recordset.map((r) => ({
            Nguon: peer.nguon,
            MaCN: r.MaCN,
            MaSP: r.MaSP,
            TenSP: r.TenSP,
            SoLuong: Number(r.SoLuong),
            GhiChu: null,
          })),
        }
      } catch {
        return {
          rows: [
            {
              Nguon: peer.nguon,
              MaCN: peer.code,
              MaSP: filterSp,
              TenSP: null,
              SoLuong: null,
              GhiChu: "Không kết nối được",
            },
          ],
        }
      }
    })
  )

  const rows: TonKhoToanChuoiRow[] = results.flatMap((r) => r.rows)
  const totalsMap = new Map<string, TonKhoToanChuoiTotal>()
  for (const row of rows) {
    if (!row.MaSP || row.SoLuong === null) continue
    const cur = totalsMap.get(row.MaSP)
    if (cur) {
      cur.TongToanChuoi += row.SoLuong
    } else {
      totalsMap.set(row.MaSP, {
        MaSP: row.MaSP,
        TenSP: row.TenSP || row.MaSP,
        TongToanChuoi: row.SoLuong,
      })
    }
  }

  return {
    ok: true,
    source: "DIRECT_MULTI_SITE",
    note: `Truy vấn song song trực tiếp 3 site chi nhánh (Q1, Q7, TD) theo mô hình ngang hàng, độc lập với Máy chủ Tổng.`,
    rows,
    totals: Array.from(totalsMap.values()).sort((a, b) =>
      a.MaSP.localeCompare(b.MaSP)
    ),
  }
}

// 2. Tra cứu lịch sử mua hàng toàn chuỗi theo MaKH — ưu tiên dbo.sp_LichSuMuaHang
export async function queryLichSuMuaHangAction(
  branch: BranchCode,
  maKH: string
): Promise<LichSuMuaHangResult> {
  const cleanMaKH = maKH.trim()
  if (!cleanMaKH) {
    return {
      ok: false,
      source: "DIRECT_MULTI_SITE",
      note: "Thiếu mã khách hàng cần tra cứu.",
      customer: null,
      items: [],
      summary: null,
    }
  }

  // Bước 1: Thử gọi dbo.sp_LichSuMuaHang (tham số vị trí để tương thích tên biến)
  try {
    const pool = await withTimeout(getBranchPool(branch), 4500, branch)
    const spRes = await withTimeout(
      pool
        .request()
        .input("p0", sql.VarChar(10), cleanMaKH)
        .query(`EXEC dbo.sp_LichSuMuaHang @p0`),
      14000,
      "sp_LichSuMuaHang"
    )

    const sets = Array.isArray(spRes.recordsets) ? spRes.recordsets : []
    const custRow = (sets[0]?.[0] || null) as Record<string, unknown> | null
    const rawItems = (sets[1] || []) as Record<string, unknown>[]
    const sumRow = (sets[2]?.[0] || null) as Record<string, unknown> | null

    const customer: LichSuMuaHangCustomer | null = custRow
      ? {
          MaKH: String(custRow.MaKH ?? cleanMaKH).trim(),
          HoTen: String(custRow.HoTen ?? ""),
          SoDienThoai: String(custRow.SoDienThoai ?? "").trim(),
          CuaHangTao: String(
            custRow.CuaHangTao ?? custRow.MaCN_Tao ?? ""
          ).trim(),
          NgayTao: toIso(custRow.NgayTao as Date | string | null),
        }
      : null

    const items: LichSuMuaHangItem[] = rawItems.map((r) => ({
      Nguon: String(r.Nguon ?? "").trim(),
      MaKH: r.MaKH ? String(r.MaKH).trim() : null,
      HoTen: r.HoTen ? String(r.HoTen) : null,
      CuaHangBan: r.CuaHangBan
        ? String(r.CuaHangBan).trim()
        : r.MaCN
          ? String(r.MaCN).trim()
          : null,
      MaHD: r.MaHD ? String(r.MaHD).trim() : null,
      NgayLap: toIso(r.NgayLap as Date | string | null),
      IMEI: r.IMEI ? String(r.IMEI).trim() : null,
      TenSP: r.TenSP ? String(r.TenSP) : null,
      DonGia:
        r.DonGia !== null && r.DonGia !== undefined ? Number(r.DonGia) : null,
      GhiChu: r.GhiChu ? String(r.GhiChu) : null,
    }))

    const summary: LichSuMuaHangSummary | null = sumRow
      ? {
          MaKH: String(sumRow.MaKH ?? cleanMaKH).trim(),
          HoTen: String(sumRow.HoTen ?? customer?.HoTen ?? ""),
          SoMayDaMua: Number(sumRow.SoMayDaMua ?? 0),
          SoCuaHangDaMua: Number(sumRow.SoCuaHangDaMua ?? 0),
          TongTien: Number(sumRow.TongTien ?? 0),
        }
      : null

    return {
      ok: true,
      source: "SP_LINKED_SERVER",
      note: `Thực thi trực tiếp EXEC dbo.sp_LichSuMuaHang '${cleanMaKH}' tại site ${branch} qua LINK1 / LINK2.`,
      customer,
      items,
      summary,
    }
  } catch (err) {
    if (!isSpUnavailableError(err)) {
      // fallback nếu SP lỗi quyền/timeout
    }
  }

  // Bước 2: Fallback truy vấn song song 3 site chi nhánh (Q1, Q7, TD)
  const peers = getPeerMapping(branch)
  let customer: LichSuMuaHangCustomer | null = null

  const siteResults = await Promise.all(
    peers.map(async (peer) => {
      try {
        const pool = await withTimeout(getBranchPool(peer.code), 3500, peer.code)
        const [custRes, itemsRes] = await Promise.all([
          peer.nguon === "MAY_NAY"
            ? pool
                .request()
                .input("MaKH", sql.VarChar(10), cleanMaKH)
                .query<{
                  MaKH: string
                  HoTen: string
                  SoDienThoai: string
                  CuaHangTao: string
                  NgayTao: Date
                }>(`
                  SELECT TOP 1
                    RTRIM(MaKH) AS MaKH,
                    HoTen,
                    RTRIM(SoDienThoai) AS SoDienThoai,
                    RTRIM(MaCN_Tao) AS CuaHangTao,
                    NgayTao
                  FROM dbo.KhachHang
                  WHERE MaKH = @MaKH
                `)
            : Promise.resolve(null),
          pool
            .request()
            .input("MaKH", sql.VarChar(10), cleanMaKH)
            .input("MaCN", sql.Char(2), peer.code)
            .query<{
              MaKH: string
              HoTen: string
              CuaHangBan: string
              MaHD: string
              NgayLap: Date
              IMEI: string
              TenSP: string
              DonGia: number
            }>(`
              SELECT
                RTRIM(hd.MaKH) AS MaKH,
                kh.HoTen,
                RTRIM(hd.MaCN) AS CuaHangBan,
                RTRIM(hd.MaHD) AS MaHD,
                hd.NgayLap,
                RTRIM(ct.IMEI) AS IMEI,
                ISNULL(sp.TenSP, N'Thiết bị') AS TenSP,
                CAST(ct.DonGia AS float) AS DonGia
              FROM dbo.HoaDon hd
              JOIN dbo.KhachHang kh ON kh.MaKH = hd.MaKH
              JOIN dbo.ChiTietHoaDon ct ON ct.MaHD = hd.MaHD
              LEFT JOIN dbo.DienThoai dt ON dt.IMEI = ct.IMEI
              LEFT JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
              WHERE hd.MaKH = @MaKH AND hd.MaCN = @MaCN
              ORDER BY hd.NgayLap DESC
            `),
        ])

        if (custRes?.recordset[0]) {
          const c = custRes.recordset[0]
          customer = {
            MaKH: c.MaKH,
            HoTen: c.HoTen,
            SoDienThoai: c.SoDienThoai,
            CuaHangTao: c.CuaHangTao,
            NgayTao: toIso(c.NgayTao),
          }
        }

        return itemsRes.recordset.map<LichSuMuaHangItem>((r) => ({
          Nguon: peer.nguon,
          MaKH: r.MaKH,
          HoTen: r.HoTen,
          CuaHangBan: r.CuaHangBan,
          MaHD: r.MaHD,
          NgayLap: toIso(r.NgayLap),
          IMEI: r.IMEI,
          TenSP: r.TenSP,
          DonGia: Number(r.DonGia),
          GhiChu: null,
        }))
      } catch {
        return [
          {
            Nguon: peer.nguon,
            MaKH: cleanMaKH,
            HoTen: null,
            CuaHangBan: peer.code,
            MaHD: null,
            NgayLap: null,
            IMEI: null,
            TenSP: null,
            DonGia: null,
            GhiChu: "Không kết nối được",
          },
        ]
      }
    })
  )

  const items = siteResults.flat()
  const validItems = items.filter((i) => i.MaHD !== null)
  const storesBought = new Set(
    validItems.map((i) => i.CuaHangBan).filter(Boolean)
  )
  const totalMoney = validItems.reduce((s, i) => s + Number(i.DonGia ?? 0), 0)

  const resolvedCustomer = customer as LichSuMuaHangCustomer | null

  return {
    ok: true,
    source: "DIRECT_MULTI_SITE",
    note: `Gom lịch sử mua hàng trực tiếp từ 3 site chi nhánh (Q1, Q7, TD).`,
    customer: resolvedCustomer,
    items,
    summary: {
      MaKH: cleanMaKH,
      HoTen: resolvedCustomer?.HoTen || validItems[0]?.HoTen || cleanMaKH,
      SoMayDaMua: validItems.length,
      SoCuaHangDaMua: storesBought.size,
      TongTien: totalMoney,
    },
  }
}

// 2b. Tra cứu lịch sử mua hàng 1 khách trên Máy chủ Tổng (cho trang /khach-hang)
export async function queryTongCustomerHistoryAction(
  maKH: string
): Promise<LichSuMuaHangResult> {
  const cleanMaKH = maKH.trim()
  if (!cleanMaKH) {
    return {
      ok: false,
      source: "TONG_FALLBACK",
      note: "Thiếu mã khách hàng.",
      customer: null,
      items: [],
      summary: null,
    }
  }

  try {
    const pool = await withTimeout(getTongPool(), 4000, "QLCHDT_TONG")
    const [custRes, itemsRes] = await Promise.all([
      pool
        .request()
        .input("MaKH", sql.VarChar(10), cleanMaKH)
        .query<{
          MaKH: string
          HoTen: string
          SoDienThoai: string
          CuaHangTao: string
          NgayTao: Date
        }>(`
          SELECT TOP 1
            RTRIM(MaKH) AS MaKH,
            HoTen,
            RTRIM(SoDienThoai) AS SoDienThoai,
            RTRIM(MaCN_Tao) AS CuaHangTao,
            NgayTao
          FROM dbo.KhachHang
          WHERE MaKH = @MaKH
        `),
      pool
        .request()
        .input("MaKH", sql.VarChar(10), cleanMaKH)
        .query<{
          MaKH: string
          HoTen: string
          CuaHangBan: string
          MaHD: string
          NgayLap: Date
          IMEI: string
          TenSP: string
          DonGia: number
        }>(`
          SELECT
            RTRIM(hd.MaKH) AS MaKH,
            kh.HoTen,
            RTRIM(hd.MaCN) AS CuaHangBan,
            RTRIM(hd.MaHD) AS MaHD,
            hd.NgayLap,
            RTRIM(ct.IMEI) AS IMEI,
            ISNULL(sp.TenSP, N'Thiết bị') AS TenSP,
            CAST(ct.DonGia AS float) AS DonGia
          FROM dbo.HoaDon hd
          JOIN dbo.KhachHang kh ON kh.MaKH = hd.MaKH
          JOIN dbo.ChiTietHoaDon ct ON ct.MaHD = hd.MaHD
          LEFT JOIN dbo.DienThoai dt ON dt.IMEI = ct.IMEI
          LEFT JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
          WHERE hd.MaKH = @MaKH
          ORDER BY hd.NgayLap DESC
        `),
    ])

    const c = custRes.recordset[0]
    const customer: LichSuMuaHangCustomer | null = c
      ? {
          MaKH: c.MaKH,
          HoTen: c.HoTen,
          SoDienThoai: c.SoDienThoai,
          CuaHangTao: c.CuaHangTao,
          NgayTao: toIso(c.NgayTao),
        }
      : null

    const items: LichSuMuaHangItem[] = itemsRes.recordset.map((r) => ({
      Nguon: "QLCHDT_TONG",
      MaKH: r.MaKH,
      HoTen: r.HoTen,
      CuaHangBan: r.CuaHangBan,
      MaHD: r.MaHD,
      NgayLap: toIso(r.NgayLap),
      IMEI: r.IMEI,
      TenSP: r.TenSP,
      DonGia: Number(r.DonGia),
      GhiChu: null,
    }))

    const storesBought = new Set(items.map((i) => i.CuaHangBan).filter(Boolean))
    const totalMoney = items.reduce((s, i) => s + Number(i.DonGia ?? 0), 0)

    return {
      ok: true,
      source: "TONG_FALLBACK",
      note: "Đọc từ bản sao tổng hợp QLCHDT_TONG.",
      customer,
      items,
      summary: {
        MaKH: cleanMaKH,
        HoTen: customer?.HoTen || cleanMaKH,
        SoMayDaMua: items.length,
        SoCuaHangDaMua: storesBought.size,
        TongTien: totalMoney,
      },
    }
  } catch (err) {
    return {
      ok: false,
      source: "TONG_FALLBACK",
      note: err instanceof Error ? err.message : "Không thể đọc lịch sử mua hàng.",
      customer: null,
      items: [],
      summary: null,
    }
  }
}

// 3. Thống kê doanh thu toàn chuỗi tại site cửa hàng — ưu tiên dbo.sp_DoanhThuToanChuoi + đối chiếu QLCHDT_TONG
export async function queryDoanhThuToanChuoiAction(
  branch: BranchCode,
  tuNgay: string,
  denNgay: string
): Promise<DoanhThuToanChuoiResult> {
  const startDate = tuNgay.trim() || "2026-01-01"
  const endDate = denNgay.trim() || "2026-12-31"

  // Chạy song song đối chiếu trên Máy chủ Tổng (để minh chứng Hình III.20 b vs c)
  const tongPromise = (async () => {
    try {
      const tongPool = await withTimeout(getTongPool(), 3500, "QLCHDT_TONG")
      const res = await tongPool
        .request()
        .input("TuNgay", sql.Date, startDate)
        .input("DenNgay", sql.Date, endDate)
        .query<{
          MaCN: string
          SoHoaDon: number
          SoMayBan: number
          DoanhThu: number
        }>(`
          SELECT
            RTRIM(cn.MaCN) AS MaCN,
            COUNT(DISTINCT hd.MaHD) AS SoHoaDon,
            COUNT(ct.IMEI) AS SoMayBan,
            ISNULL(SUM(CAST(ct.DonGia AS float)), 0) AS DoanhThu
          FROM dbo.ChiNhanh cn
          LEFT JOIN dbo.HoaDon hd
            ON hd.MaCN = cn.MaCN
           AND CAST(hd.NgayLap AS DATE) BETWEEN @TuNgay AND @DenNgay
          LEFT JOIN dbo.ChiTietHoaDon ct ON ct.MaHD = hd.MaHD
          GROUP BY cn.MaCN
          ORDER BY cn.MaCN
        `)
      const rows = res.recordset.map((r) => ({
        MaCN: r.MaCN,
        SoHoaDon: Number(r.SoHoaDon),
        SoMayBan: Number(r.SoMayBan),
        DoanhThu: Number(r.DoanhThu),
      }))
      return {
        online: true as const,
        rows,
        tongHoaDon: rows.reduce((s, r) => s + r.SoHoaDon, 0),
        tongMayBan: rows.reduce((s, r) => s + r.SoMayBan, 0),
        tongDoanhThu: rows.reduce((s, r) => s + r.DoanhThu, 0),
      }
    } catch (err) {
      return {
        online: false as const,
        rows: [],
        tongHoaDon: 0,
        tongMayBan: 0,
        tongDoanhThu: 0,
        error: err instanceof Error ? err.message : "Máy Tổng ngoại tuyến",
      }
    }
  })()

  // Bước 1: Ưu tiên gọi dbo.sp_DoanhThuToanChuoi tại site cửa hàng
  let source: DoanhThuToanChuoiResult["source"] = "SP_LINKED_SERVER"
  let note = ""
  let rows: DoanhThuToanChuoiRow[] = []
  let tongHoaDon = 0
  let tongMayBan = 0
  let tongDoanhThu = 0
  let spOk = false

  try {
    const pool = await withTimeout(getBranchPool(branch), 4500, branch)
    const spRes = await withTimeout(
      pool
        .request()
        .input("TuNgay", sql.Date, startDate)
        .input("DenNgay", sql.Date, endDate)
        .execute("dbo.sp_DoanhThuToanChuoi"),
      14000,
      "sp_DoanhThuToanChuoi"
    )
    const sets = Array.isArray(spRes.recordsets) ? spRes.recordsets : []
    const rawRows = (sets[0] || []) as Record<string, unknown>[]
    const sumRow = (sets[1]?.[0] || null) as Record<string, unknown> | null

    rows = rawRows.map((r) => ({
      Nguon: String(r.Nguon ?? "").trim(),
      MaCN: r.MaCN ? String(r.MaCN).trim() : null,
      SoHoaDon:
        r.SoHoaDon !== null && r.SoHoaDon !== undefined
          ? Number(r.SoHoaDon)
          : null,
      SoMayBan:
        r.SoMayBan !== null && r.SoMayBan !== undefined
          ? Number(r.SoMayBan)
          : null,
      DoanhThu:
        r.DoanhThu !== null && r.DoanhThu !== undefined
          ? Number(r.DoanhThu)
          : null,
      GhiChu: r.GhiChu ? String(r.GhiChu) : null,
    }))
    tongHoaDon = Number(
      sumRow?.TongHoaDon ?? rows.reduce((s, r) => s + Number(r.SoHoaDon ?? 0), 0)
    )
    tongMayBan = Number(
      sumRow?.TongMayBan ?? rows.reduce((s, r) => s + Number(r.SoMayBan ?? 0), 0)
    )
    tongDoanhThu = Number(
      sumRow?.TongDoanhThu ??
        rows.reduce((s, r) => s + Number(r.DoanhThu ?? 0), 0)
    )
    source = "SP_LINKED_SERVER"
    note = `Thực thi trực tiếp EXEC dbo.sp_DoanhThuToanChuoi @TuNgay='${startDate}', @DenNgay='${endDate}' tại ${branch} qua LINK1 / LINK2.`
    spOk = true
  } catch {
    spOk = false
  }

  // Bước 2: Fallback song song 3 site chi nhánh
  if (!spOk) {
    const peers = getPeerMapping(branch)
    rows = await Promise.all(
      peers.map(async (peer): Promise<DoanhThuToanChuoiRow> => {
        try {
          const pool = await withTimeout(getBranchPool(peer.code), 3500, peer.code)
          const res = await pool
            .request()
            .input("MaCN", sql.Char(2), peer.code)
            .input("TuNgay", sql.Date, startDate)
            .input("DenNgay", sql.Date, endDate)
            .query<{ SoHoaDon: number; SoMayBan: number; DoanhThu: number }>(`
              SELECT
                COUNT(DISTINCT hd.MaHD) AS SoHoaDon,
                COUNT(ct.IMEI) AS SoMayBan,
                ISNULL(SUM(CAST(ct.DonGia AS float)), 0) AS DoanhThu
              FROM dbo.HoaDon hd
              LEFT JOIN dbo.ChiTietHoaDon ct ON ct.MaHD = hd.MaHD
              WHERE hd.MaCN = @MaCN
                AND CAST(hd.NgayLap AS DATE) BETWEEN @TuNgay AND @DenNgay
            `)
          const r = res.recordset[0]
          return {
            Nguon: peer.nguon,
            MaCN: peer.code,
            SoHoaDon: Number(r?.SoHoaDon ?? 0),
            SoMayBan: Number(r?.SoMayBan ?? 0),
            DoanhThu: Number(r?.DoanhThu ?? 0),
            GhiChu: null,
          }
        } catch {
          return {
            Nguon: peer.nguon,
            MaCN: peer.code,
            SoHoaDon: null,
            SoMayBan: null,
            DoanhThu: null,
            GhiChu: "Không kết nối được",
          }
        }
      })
    )
    tongHoaDon = rows.reduce((s, r) => s + Number(r.SoHoaDon ?? 0), 0)
    tongMayBan = rows.reduce((s, r) => s + Number(r.SoMayBan ?? 0), 0)
    tongDoanhThu = rows.reduce((s, r) => s + Number(r.DoanhThu ?? 0), 0)
    source = "DIRECT_MULTI_SITE"
    note = `Tổng hợp trực tiếp từ 3 site chi nhánh (Q1, Q7, TD) giai đoạn ${startDate} → ${endDate}.`
  }

  const tongRes = await tongPromise
  const allSitesResponded = rows.every((r) => !r.GhiChu)
  const matched =
    tongRes.online &&
    allSitesResponded &&
    tongRes.tongHoaDon === tongHoaDon &&
    tongRes.tongMayBan === tongMayBan &&
    Math.round(tongRes.tongDoanhThu) === Math.round(tongDoanhThu)

  return {
    ok: true,
    source,
    note,
    tuNgay: startDate,
    denNgay: endDate,
    rows,
    tongHoaDon,
    tongMayBan,
    tongDoanhThu,
    tongCompare: {
      ...tongRes,
      matched,
    },
  }
}

// 4. Lọc doanh thu toàn chuỗi theo khoảng thời gian trên Máy chủ Tổng
export async function queryTongRevenueByRangeAction(
  tuNgay: string,
  denNgay: string
): Promise<{
  ok: boolean
  tuNgay: string
  denNgay: string
  rows: {
    MaCN: string
    TenCN: string
    SoHoaDon: number
    SoMayBan: number
    DoanhThu: number
  }[]
  tongHoaDon: number
  tongMayBan: number
  tongDoanhThu: number
  error?: string
}> {
  const startDate = tuNgay.trim() || "2026-01-01"
  const endDate = denNgay.trim() || "2026-12-31"
  try {
    const pool = await withTimeout(getTongPool(), 4000, "QLCHDT_TONG")
    const res = await pool
      .request()
      .input("TuNgay", sql.Date, startDate)
      .input("DenNgay", sql.Date, endDate)
      .query<{
        MaCN: string
        TenCN: string
        SoHoaDon: number
        SoMayBan: number
        DoanhThu: number
      }>(`
        SELECT
          RTRIM(cn.MaCN) AS MaCN,
          cn.TenCN,
          COUNT(DISTINCT hd.MaHD) AS SoHoaDon,
          COUNT(ct.IMEI) AS SoMayBan,
          ISNULL(SUM(CAST(ct.DonGia AS float)), 0) AS DoanhThu
        FROM dbo.ChiNhanh cn
        LEFT JOIN dbo.HoaDon hd
          ON hd.MaCN = cn.MaCN
         AND CAST(hd.NgayLap AS DATE) BETWEEN @TuNgay AND @DenNgay
        LEFT JOIN dbo.ChiTietHoaDon ct ON ct.MaHD = hd.MaHD
        GROUP BY cn.MaCN, cn.TenCN
        ORDER BY cn.MaCN
      `)
    const rows = res.recordset.map((r) => ({
      MaCN: r.MaCN,
      TenCN: r.TenCN,
      SoHoaDon: Number(r.SoHoaDon),
      SoMayBan: Number(r.SoMayBan),
      DoanhThu: Number(r.DoanhThu),
    }))
    return {
      ok: true,
      tuNgay: startDate,
      denNgay: endDate,
      rows,
      tongHoaDon: rows.reduce((s, r) => s + r.SoHoaDon, 0),
      tongMayBan: rows.reduce((s, r) => s + r.SoMayBan, 0),
      tongDoanhThu: rows.reduce((s, r) => s + r.DoanhThu, 0),
    }
  } catch (err) {
    return {
      ok: false,
      tuNgay: startDate,
      denNgay: endDate,
      rows: [],
      tongHoaDon: 0,
      tongMayBan: 0,
      tongDoanhThu: 0,
      error: err instanceof Error ? err.message : "Không thể thống kê doanh thu.",
    }
  }
}

// 5. Kiểm tra trực tiếp Linked Server (LINK1, LINK2) trên 1 site chi nhánh (Mục 3.3, Hình III.7)
export async function testBranchLinkedServersAction(branch: BranchCode): Promise<{
  ok: boolean
  branch: BranchCode
  servers: LinkedServerStatus[]
  error?: string
}> {
  try {
    const pool = await withTimeout(getBranchPool(branch), 4500, branch)
    const listRes = await pool.request().query<{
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

    const expectedPeers = getPeerMapping(branch).filter(
      (p) => p.nguon !== "MAY_NAY"
    )
    const serversToTest =
      listRes.recordset.length > 0
        ? listRes.recordset
        : expectedPeers.map((p) => ({
            name: p.nguon,
            data_source: `Chưa đọc được sys.servers (${p.code})`,
            is_rpc_out_enabled: false,
            is_data_access_enabled: false,
          }))

    const tested = await Promise.all(
      serversToTest.map(async (srv): Promise<LinkedServerStatus> => {
        const start = Date.now()
        const safeName = srv.name === "LINK1" ? "LINK1" : "LINK2"
        try {
          const probeRes = await withTimeout(
            pool.request().query<{ MaCN: string }>(`
              SELECT TOP 1 RTRIM(MaCN) AS MaCN
              FROM ${safeName}.QLCHDT.dbo.NhanVien
            `),
            6500,
            `${branch} -> ${safeName}`
          )
          return {
            name: safeName,
            dataSource: srv.data_source,
            rpcOut: Boolean(srv.is_rpc_out_enabled),
            dataAccess: Boolean(srv.is_data_access_enabled),
            reachable: true,
            remoteBranch: probeRes.recordset[0]?.MaCN || null,
            latencyMs: Date.now() - start,
          }
        } catch (err) {
          return {
            name: safeName,
            dataSource: srv.data_source,
            rpcOut: Boolean(srv.is_rpc_out_enabled),
            dataAccess: Boolean(srv.is_data_access_enabled),
            reachable: false,
            remoteBranch: null,
            latencyMs: Date.now() - start,
            error: err instanceof Error ? err.message : "Không kết nối được",
          }
        }
      })
    )

    return {
      ok: true,
      branch,
      servers: tested,
    }
  } catch (err) {
    return {
      ok: false,
      branch,
      servers: [],
      error:
        err instanceof Error
          ? err.message
          : `Site ${branch} hiện đang ngoại tuyến.`,
    }
  }
}
