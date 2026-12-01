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

// 1. Sửa bảng SanPham — Chỉ cập nhật GiaBan (không ảnh hưởng khóa liên kết bảng khác)
export async function updateSanPhamAction(payload: {
  MaSP: string
  GiaBan: number
}): Promise<ActionResult> {
  try {
    const maSP = payload.MaSP.trim().toUpperCase()
    if (!maSP) {
      return {
        ok: false,
        message: "Mã sản phẩm không hợp lệ.",
      }
    }
    if (payload.GiaBan <= 0) {
      return { ok: false, message: "Giá bán niêm yết phải lớn hơn 0." }
    }

    const pool = await getTongPool()
    const result = await pool
      .request()
      .input("MaSP", sql.VarChar(10), maSP)
      .input("GiaBan", sql.Decimal(18, 0), payload.GiaBan)
      .query(`
        UPDATE dbo.SanPham
        SET GiaBan = @GiaBan
        WHERE MaSP = @MaSP
      `)

    if ((result.rowsAffected[0] ?? 0) === 0) {
      return { ok: false, message: `Không tìm thấy sản phẩm ${maSP}.` }
    }

    revalidateAll()
    return {
      ok: true,
      message: `Đã cập nhật giá bán niêm yết của mã ${maSP} thành ${new Intl.NumberFormat("vi-VN").format(payload.GiaBan)} ₫.`,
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

// 2. Sửa bảng ChiNhanh — Chỉ cập nhật TenCN, DiaChi, SoDienThoai (khóa cứng MaCN để không ảnh hưởng bảng khác)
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
