"use server"

import { revalidatePath } from "next/cache"
import { formatSqlError, getTongPool, sql } from "@/lib/db"

export interface ActionResult {
  ok: boolean
  message: string
  isPermissionError?: boolean
}

function revalidateAll() {
  revalidatePath("/")
  revalidatePath("/san-pham")
  revalidatePath("/chi-nhanh")
  revalidatePath("/khach-hang")
  revalidatePath("/ton-kho-imei")
  revalidatePath("/hoa-don-bao-hanh")
  revalidatePath("/phan-tan-dong-bo")
}

// 1a. Thêm mới sản phẩm tại Máy chủ Tổng (Download-only xuống 3 chi nhánh)
export async function createSanPhamAction(payload: {
  MaSP: string
  TenSP: string
  HangSX: string
  DungLuong: string
  MauSac: string
  GiaBan: number
  ThoiHanBH: number
}): Promise<ActionResult> {
  try {
    const maSP = payload.MaSP.trim().toUpperCase()
    const tenSP = payload.TenSP.trim()
    const hangSX = payload.HangSX.trim()
    const dungLuong = payload.DungLuong.trim()
    const mauSac = payload.MauSac.trim()
    const giaBan = Number(payload.GiaBan || 0)
    const thoiHanBH = Math.floor(Number(payload.ThoiHanBH || 12))

    if (!maSP || maSP.length > 10 || !/^[A-Z0-9_-]+$/.test(maSP)) {
      return {
        ok: false,
        message:
          "Mã sản phẩm phải từ 1–10 ký tự không dấu (chữ hoa, số, - hoặc _).",
      }
    }
    if (!tenSP || !hangSX) {
      return {
        ok: false,
        message: "Tên sản phẩm và Hãng sản xuất không được để trống.",
      }
    }
    if (!Number.isFinite(giaBan) || giaBan <= 0) {
      return { ok: false, message: "Giá bán niêm yết phải lớn hơn 0." }
    }
    if (!Number.isInteger(thoiHanBH) || thoiHanBH < 1 || thoiHanBH > 60) {
      return {
        ok: false,
        message: "Thời hạn bảo hành phải từ 1 đến 60 tháng.",
      }
    }

    const pool = await getTongPool()
    await pool
      .request()
      .input("MaSP", sql.VarChar(10), maSP)
      .input("TenSP", sql.NVarChar(100), tenSP)
      .input("HangSX", sql.NVarChar(50), hangSX)
      .input("DungLuong", sql.NVarChar(20), dungLuong || null)
      .input("MauSac", sql.NVarChar(30), mauSac || null)
      .input("GiaBan", sql.Decimal(12, 0), giaBan)
      .input("ThoiHanBH", sql.TinyInt, thoiHanBH)
      .query(`
        INSERT INTO dbo.SanPham (MaSP, TenSP, HangSX, DungLuong, MauSac, GiaBan, ThoiHanBH)
        VALUES (@MaSP, @TenSP, @HangSX, @DungLuong, @MauSac, @GiaBan, @ThoiHanBH)
      `)

    revalidateAll()
    return {
      ok: true,
      message: `Đã thêm sản phẩm ${maSP} (${tenSP}) vào danh mục toàn hệ thống.`,
    }
  } catch (err) {
    const parsed = formatSqlError(err)
    return {
      ok: false,
      message: parsed.message,
      isPermissionError: parsed.isPermissionError,
    }
  }
}

// 1b. Sửa thông tin sản phẩm tại Máy chủ Tổng (khóa cứng PK MaSP, cho phép sửa tên/hãng/cấu hình/giá/bảo hành)
export async function updateSanPhamAction(payload: {
  MaSP: string
  TenSP?: string
  HangSX?: string
  DungLuong?: string
  MauSac?: string
  GiaBan: number
  ThoiHanBH?: number
}): Promise<ActionResult> {
  try {
    const maSP = payload.MaSP.trim().toUpperCase()
    if (!maSP) {
      return {
        ok: false,
        message: "Mã sản phẩm không hợp lệ.",
      }
    }
    if (!Number.isFinite(payload.GiaBan) || payload.GiaBan <= 0) {
      return { ok: false, message: "Giá bán niêm yết phải lớn hơn 0." }
    }
    if (
      payload.ThoiHanBH !== undefined &&
      (!Number.isInteger(payload.ThoiHanBH) ||
        payload.ThoiHanBH < 1 ||
        payload.ThoiHanBH > 60)
    ) {
      return {
        ok: false,
        message: "Thời hạn bảo hành phải là số nguyên từ 1 đến 60 tháng.",
      }
    }

    const pool = await getTongPool()
    const req = pool
      .request()
      .input("MaSP", sql.VarChar(10), maSP)
      .input("GiaBan", sql.Decimal(12, 0), payload.GiaBan)

    let result: sql.IResult<unknown>
    if (payload.TenSP !== undefined && payload.HangSX !== undefined) {
      const tenSP = payload.TenSP.trim()
      const hangSX = payload.HangSX.trim()
      if (!tenSP || !hangSX) {
        return {
          ok: false,
          message: "Tên sản phẩm và Hãng sản xuất không được để trống.",
        }
      }
      result = await req
        .input("TenSP", sql.NVarChar(100), tenSP)
        .input("HangSX", sql.NVarChar(50), hangSX)
        .input("DungLuong", sql.NVarChar(20), payload.DungLuong?.trim() || null)
        .input("MauSac", sql.NVarChar(30), payload.MauSac?.trim() || null)
        .input("ThoiHanBH", sql.TinyInt, payload.ThoiHanBH ?? 12)
        .query(`
          UPDATE dbo.SanPham
          SET TenSP = @TenSP,
              HangSX = @HangSX,
              DungLuong = @DungLuong,
              MauSac = @MauSac,
              GiaBan = @GiaBan,
              ThoiHanBH = @ThoiHanBH
          WHERE MaSP = @MaSP
        `)
    } else {
      result = await req.query(`
        UPDATE dbo.SanPham
        SET GiaBan = @GiaBan
        WHERE MaSP = @MaSP
      `)
    }

    if ((result.rowsAffected[0] ?? 0) === 0) {
      return { ok: false, message: `Không tìm thấy sản phẩm ${maSP}.` }
    }

    revalidateAll()
    return {
      ok: true,
      message: `Đã cập nhật sản phẩm ${maSP} (giá niêm yết ${new Intl.NumberFormat("vi-VN").format(payload.GiaBan)} ₫).`,
    }
  } catch (err) {
    const parsed = formatSqlError(err)
    return {
      ok: false,
      message: parsed.message,
      isPermissionError: parsed.isPermissionError,
    }
  }
}

// 1c. Xóa sản phẩm chưa phát sinh tồn kho / IMEI tại Máy chủ Tổng
export async function deleteSanPhamAction(payload: {
  MaSP: string
}): Promise<ActionResult> {
  try {
    const maSP = payload.MaSP.trim().toUpperCase()
    if (!maSP) return { ok: false, message: "Thiếu mã sản phẩm cần xóa." }

    const pool = await getTongPool()
    const result = await pool
      .request()
      .input("MaSP", sql.VarChar(10), maSP)
      .query(`DELETE FROM dbo.SanPham WHERE MaSP = @MaSP`)

    if ((result.rowsAffected[0] ?? 0) === 0) {
      return { ok: false, message: `Không tìm thấy sản phẩm ${maSP}.` }
    }

    revalidateAll()
    return {
      ok: true,
      message: `Đã xóa sản phẩm ${maSP} khỏi danh mục hệ thống.`,
    }
  } catch (err) {
    const parsed = formatSqlError(err)
    return {
      ok: false,
      message: parsed.message,
      isPermissionError: parsed.isPermissionError,
    }
  }
}

// 2. Sửa bảng ChiNhanh — Cập nhật TenCN, DiaChi, SoDienThoai (khóa cứng MaCN để không phá vỡ điều kiện phân mảnh)
export async function updateChiNhanhAction(payload: {
  MaCN: string
  TenCN: string
  DiaChi: string
  SoDienThoai: string
}): Promise<ActionResult> {
  try {
    const maCN = payload.MaCN.trim().toUpperCase()
    if (!maCN) {
      return { ok: false, message: "Mã chi nhánh không hợp lệ." }
    }
    if (!payload.TenCN.trim() || !payload.DiaChi.trim()) {
      return {
        ok: false,
        message: "Tên chi nhánh và Địa chỉ không được để trống.",
      }
    }

    const pool = await getTongPool()
    const result = await pool
      .request()
      .input("MaCN", sql.Char(2), maCN)
      .input("TenCN", sql.NVarChar(50), payload.TenCN.trim())
      .input("DiaChi", sql.NVarChar(200), payload.DiaChi.trim())
      .input("SoDienThoai", sql.VarChar(15), payload.SoDienThoai.trim() || null)
      .query(`
        UPDATE dbo.ChiNhanh
        SET TenCN = @TenCN,
            DiaChi = @DiaChi,
            SoDienThoai = @SoDienThoai
        WHERE MaCN = @MaCN
      `)

    if ((result.rowsAffected[0] ?? 0) === 0) {
      return { ok: false, message: `Không tìm thấy chi nhánh ${maCN}.` }
    }

    revalidateAll()
    return {
      ok: true,
      message: `Đã cập nhật thông tin chi nhánh ${maCN} (${payload.TenCN.trim()}).`,
    }
  } catch (err) {
    const parsed = formatSqlError(err)
    return {
      ok: false,
      message: parsed.message,
      isPermissionError: parsed.isPermissionError,
    }
  }
}
