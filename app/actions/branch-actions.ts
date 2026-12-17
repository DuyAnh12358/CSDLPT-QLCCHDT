"use server"

import { revalidatePath } from "next/cache"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import {
  formatSqlError,
  getBranchPool,
  getSqlErrorNumber,
  getTongPool,
  isSpUnavailableError,
  sql,
  withTimeout,
} from "@/lib/db"
import type { ActionResult } from "@/app/actions/tong-actions"

function revalidateBranchAll(branch: BranchCode) {
  const base = BRANCH_CONFIGS[branch].basePath
  revalidatePath(base)
  revalidatePath(`${base}/ban-hang`)
  revalidatePath(`${base}/kho-imei`)
  revalidatePath(`${base}/bao-hanh`)
  revalidatePath(`${base}/khach-hang-nhan-su`)
  revalidatePath(`${base}/dong-bo`)
  revalidatePath("/")
  revalidatePath("/ton-kho-imei")
  revalidatePath("/hoa-don-bao-hanh")
  revalidatePath("/khach-hang")
  revalidatePath("/chi-nhanh")
  revalidatePath("/phan-tan-dong-bo")
}

async function generateSequentialCode(
  tx: sql.Transaction,
  table: string,
  column: string,
  prefix: string,
  padLength: number,
  maxFilter = 999999
): Promise<string> {
  const res = await new sql.Request(tx)
    .input("Pattern", sql.VarChar(30), `${prefix}%`)
    .query<{ Code: string }>(`
      SELECT ${column} AS Code
      FROM dbo.${table} WITH (UPDLOCK, HOLDLOCK)
      WHERE ${column} LIKE @Pattern
    `)

  let maxNum = 0
  const regex = new RegExp(`^${prefix}(\\d+)$`)
  for (const row of res.recordset) {
    const match = regex.exec(row.Code.trim())
    if (match) {
      const n = parseInt(match[1], 10)
      if (!Number.isNaN(n) && n < maxFilter && n > maxNum) {
        maxNum = n
      }
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(padLength, "0")}`
}

function formatDelayLiteral(seconds: number): string {
  const clamped = Math.max(0, Math.min(30, Math.floor(seconds)))
  const s = String(clamped).padStart(2, "0")
  return `00:00:${s}`
}

function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime())
  d.setMonth(d.getMonth() + months)
  return d
}

// 1. Tạo Hóa đơn bán hàng (POS) tại chi nhánh (ưu tiên sp_BanMay cho 1 máy, fallback SERIALIZABLE + UPDLOCK, ROWLOCK)
export async function createBranchHoaDonAction(
  branch: BranchCode,
  payload: {
    MaKH: string
    MaNV: string
    imeis: string[]
    delayGiay?: number
  }
): Promise<ActionResult & { maHD?: string; usedSp?: boolean; code?: number }> {
  const cfg = BRANCH_CONFIGS[branch]
  const maKH = payload.MaKH.trim()
  const maNV = payload.MaNV.trim()
  const delayGiay = Math.max(0, Math.min(30, Math.floor(payload.delayGiay ?? 0)))
  const uniqueImeis = Array.from(
    new Set(payload.imeis.map((i) => i.trim()).filter(Boolean))
  )

  if (!maKH || !maNV) {
    return {
      ok: false,
      message: "Vui lòng chọn đầy đủ Khách hàng và Nhân viên bán hàng.",
    }
  }
  if (uniqueImeis.length === 0) {
    return {
      ok: false,
      message: "Vui lòng chọn ít nhất 1 máy (IMEI) để lập hóa đơn.",
    }
  }

  // Nếu bán 1 máy: thử gọi trực tiếp dbo.sp_BanMay (đúng kiến trúc báo cáo Mục 2.8 & 3.5.4)
  if (uniqueImeis.length === 1) {
    try {
      const pool = await getBranchPool(branch)
      const spRes = await pool
        .request()
        .input("IMEI", sql.Char(15), uniqueImeis[0])
        .input("MaKH", sql.VarChar(10), maKH)
        .input("MaNV", sql.VarChar(10), maNV)
        .input("DelayGiay", sql.Int, delayGiay)
        .output("MaHD", sql.VarChar(12))
        .execute("dbo.sp_BanMay")

      const maHD = String(spRes.output.MaHD || "").trim()
      revalidateBranchAll(branch)
      return {
        ok: true,
        maHD: maHD || undefined,
        usedSp: true,
        message: `Đã lập hóa đơn ${maHD || "(mới)"} cho thiết bị IMEI ${uniqueImeis[0]} tại ${cfg.shortName}.`,
      }
    } catch (err) {
      if (!isSpUnavailableError(err)) {
        const parsed = formatSqlError(err, branch)
        return {
          ok: false,
          code: parsed.code,
          message: parsed.message,
          isPermissionError: parsed.isPermissionError,
        }
      }
      // Fallback sang transaction SERIALIZABLE + UPDLOCK, ROWLOCK bên dưới nếu web_dev chưa có quyền EXECUTE SP
    }
  }

  let tx: sql.Transaction | null = null
  try {
    const pool = await getBranchPool(branch)
    tx = new sql.Transaction(pool)
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

    const maHD = await generateSequentialCode(
      tx,
      "HoaDon",
      "MaHD",
      cfg.prefixes.hd,
      6
    )

    const pickedItems: {
      IMEI: string
      MaSP: string
      GiaBan: number
      TenSP: string
    }[] = []
    for (const imei of uniqueImeis) {
      const checkRes = await new sql.Request(tx)
        .input("IMEI", sql.Char(15), imei)
        .query<{
          IMEI: string
          MaSP: string
          MaCN: string
          TrangThai: string
          GiaBan: number
          TenSP: string
        }>(`
          SELECT
            RTRIM(dt.IMEI) AS IMEI,
            RTRIM(dt.MaSP) AS MaSP,
            RTRIM(dt.MaCN) AS MaCN,
            RTRIM(dt.TrangThai) AS TrangThai,
            CAST(sp.GiaBan AS float) AS GiaBan,
            sp.TenSP
          FROM dbo.DienThoai dt WITH (UPDLOCK, ROWLOCK)
          JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
          WHERE dt.IMEI = @IMEI
        `)

      const row = checkRes.recordset[0]
      if (!row) {
        await tx.rollback()
        return {
          ok: false,
          message: `Không tìm thấy IMEI ${imei} tại kho ${cfg.shortName}.`,
        }
      }
      if (row.MaCN !== branch || row.TrangThai !== "TRONG_KHO") {
        await tx.rollback()
        return {
          ok: false,
          code: row.TrangThai === "DA_BAN" ? 50124 : undefined,
          message:
            row.TrangThai === "DA_BAN"
              ? `Thiết bị IMEI ${imei} (${row.TenSP}) đã được bán trước đó.`
              : `Thiết bị IMEI ${imei} (${row.TenSP}) hiện không còn sẵn trong kho ${cfg.shortName}.`,
        }
      }
      pickedItems.push({
        IMEI: row.IMEI,
        MaSP: row.MaSP,
        GiaBan: Number(row.GiaBan),
        TenSP: row.TenSP,
      })
    }

    // Hỗ trợ giữ khóa UPDLOCK, ROWLOCK theo @DelayGiay để demo tương tranh 2 phiên ngay cả ở chế độ fallback
    if (delayGiay > 0) {
      await new sql.Request(tx)
        .input("DelayStr", sql.VarChar(8), formatDelayLiteral(delayGiay))
        .query(`WAITFOR DELAY @DelayStr`)
    }

    await new sql.Request(tx)
      .input("MaHD", sql.VarChar(12), maHD)
      .input("MaCN", sql.Char(2), branch)
      .input("MaKH", sql.VarChar(10), maKH)
      .input("MaNV", sql.VarChar(10), maNV)
      .query(`
        INSERT INTO dbo.HoaDon (MaHD, MaCN, MaKH, MaNV, NgayLap)
        VALUES (@MaHD, @MaCN, @MaKH, @MaNV, SYSDATETIME())
      `)

    const qtyBySp = new Map<string, number>()
    for (const item of pickedItems) {
      await new sql.Request(tx)
        .input("MaHD", sql.VarChar(12), maHD)
        .input("IMEI", sql.Char(15), item.IMEI)
        .input("DonGia", sql.Decimal(12, 0), item.GiaBan)
        .query(`
          INSERT INTO dbo.ChiTietHoaDon (MaHD, IMEI, DonGia)
          VALUES (@MaHD, @IMEI, @DonGia)
        `)

      await new sql.Request(tx)
        .input("IMEI", sql.Char(15), item.IMEI)
        .query(`
          UPDATE dbo.DienThoai
          SET TrangThai = 'DA_BAN'
          WHERE IMEI = @IMEI
        `)

      qtyBySp.set(item.MaSP, (qtyBySp.get(item.MaSP) || 0) + 1)
    }

    for (const [maSP, qty] of qtyBySp.entries()) {
      const tkUpdate = await new sql.Request(tx)
        .input("MaCN", sql.Char(2), branch)
        .input("MaSP", sql.VarChar(10), maSP)
        .input("Qty", sql.Int, qty)
        .query(`
          UPDATE dbo.TonKho
          SET SoLuong = SoLuong - @Qty
          WHERE MaCN = @MaCN AND MaSP = @MaSP AND SoLuong >= @Qty
        `)
      if ((tkUpdate.rowsAffected[0] ?? 0) === 0) {
        await tx.rollback()
        return {
          ok: false,
          message: `Tồn kho sản phẩm ${maSP} tại ${cfg.shortName} không đủ để trừ ${qty} máy.`,
        }
      }
    }

    await tx.commit()
    revalidateBranchAll(branch)
    const total = pickedItems.reduce((sum, x) => sum + x.GiaBan, 0)
    return {
      ok: true,
      maHD,
      usedSp: false,
      message: `Đã lập hóa đơn ${maHD} (${pickedItems.length} máy • ${new Intl.NumberFormat("vi-VN").format(total)} ₫) tại ${cfg.shortName}.`,
    }
  } catch (err) {
    if (tx) {
      try {
        await tx.rollback()
      } catch {
        // ignore rollback error
      }
    }
    const parsed = formatSqlError(err, branch)
    return {
      ok: false,
      code: parsed.code,
      message: parsed.message,
      isPermissionError: parsed.isPermissionError,
    }
  }
}

// 2. Nhập thêm IMEI mới vào kho chi nhánh
export async function importBranchDienThoaiAction(
  branch: BranchCode,
  payload: {
    MaSP: string
    imeis: string[]
  }
): Promise<ActionResult> {
  const cfg = BRANCH_CONFIGS[branch]
  const maSP = payload.MaSP.trim()
  const cleanImeis = Array.from(
    new Set(payload.imeis.map((s) => s.trim()).filter(Boolean))
  )

  if (!maSP) {
    return { ok: false, message: "Vui lòng chọn sản phẩm cần nhập kho." }
  }
  if (cleanImeis.length === 0) {
    return { ok: false, message: "Vui lòng nhập ít nhất 1 mã IMEI." }
  }
  for (const imei of cleanImeis) {
    if (!/^\d{15}$/.test(imei)) {
      return {
        ok: false,
        message: `IMEI "${imei}" không hợp lệ (yêu cầu đúng 15 chữ số).`,
      }
    }
  }

  let tx: sql.Transaction | null = null
  try {
    const pool = await getBranchPool(branch)
    tx = new sql.Transaction(pool)
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

    for (const imei of cleanImeis) {
      await new sql.Request(tx)
        .input("IMEI", sql.Char(15), imei)
        .input("MaSP", sql.VarChar(10), maSP)
        .input("MaCN", sql.Char(2), branch)
        .query(`
          INSERT INTO dbo.DienThoai (IMEI, MaSP, MaCN, TrangThai, NgayNhap)
          VALUES (@IMEI, @MaSP, @MaCN, 'TRONG_KHO', CAST(GETDATE() AS DATE))
        `)
    }

    const existsTk = await new sql.Request(tx)
      .input("MaCN", sql.Char(2), branch)
      .input("MaSP", sql.VarChar(10), maSP)
      .query<{ cnt: number }>(`
        SELECT COUNT(*) AS cnt FROM dbo.TonKho WHERE MaCN = @MaCN AND MaSP = @MaSP
      `)

    if ((existsTk.recordset[0]?.cnt ?? 0) > 0) {
      await new sql.Request(tx)
        .input("MaCN", sql.Char(2), branch)
        .input("MaSP", sql.VarChar(10), maSP)
        .input("Qty", sql.Int, cleanImeis.length)
        .query(`
          UPDATE dbo.TonKho
          SET SoLuong = SoLuong + @Qty
          WHERE MaCN = @MaCN AND MaSP = @MaSP
        `)
    } else {
      await new sql.Request(tx)
        .input("MaCN", sql.Char(2), branch)
        .input("MaSP", sql.VarChar(10), maSP)
        .input("Qty", sql.Int, cleanImeis.length)
        .query(`
          INSERT INTO dbo.TonKho (MaCN, MaSP, SoLuong)
          VALUES (@MaCN, @MaSP, @Qty)
        `)
    }

    await tx.commit()
    revalidateBranchAll(branch)
    return {
      ok: true,
      message: `Đã nhập ${cleanImeis.length} IMEI (${maSP}) vào kho ${cfg.shortName} và cập nhật tồn kho.`,
    }
  } catch (err) {
    if (tx) {
      try {
        await tx.rollback()
      } catch {
        // ignore
      }
    }
    const parsed = formatSqlError(err, branch)
    return {
      ok: false,
      message: parsed.message,
      isPermissionError: parsed.isPermissionError,
    }
  }
}

// 3. Điều chỉnh số lượng tồn kho tại chi nhánh
export async function updateBranchTonKhoAction(
  branch: BranchCode,
  payload: {
    MaSP: string
    SoLuong: number
  }
): Promise<ActionResult> {
  const cfg = BRANCH_CONFIGS[branch]
  if (!payload.MaSP.trim()) {
    return { ok: false, message: "Thiếu mã sản phẩm." }
  }
  if (!Number.isInteger(payload.SoLuong) || payload.SoLuong < 0) {
    return { ok: false, message: "Số lượng tồn kho phải là số nguyên >= 0." }
  }

  try {
    const pool = await getBranchPool(branch)
    const maSP = payload.MaSP.trim()
    const check = await pool
      .request()
      .input("MaCN", sql.Char(2), branch)
      .input("MaSP", sql.VarChar(10), maSP)
      .query<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM dbo.TonKho WHERE MaCN = @MaCN AND MaSP = @MaSP`
      )

    if ((check.recordset[0]?.cnt ?? 0) > 0) {
      await pool
        .request()
        .input("MaCN", sql.Char(2), branch)
        .input("MaSP", sql.VarChar(10), maSP)
        .input("SoLuong", sql.Int, payload.SoLuong)
        .query(`
          UPDATE dbo.TonKho
          SET SoLuong = @SoLuong
          WHERE MaCN = @MaCN AND MaSP = @MaSP
        `)
    } else {
      await pool
        .request()
        .input("MaCN", sql.Char(2), branch)
        .input("MaSP", sql.VarChar(10), maSP)
        .input("SoLuong", sql.Int, payload.SoLuong)
        .query(`
          INSERT INTO dbo.TonKho (MaCN, MaSP, SoLuong)
          VALUES (@MaCN, @MaSP, @SoLuong)
        `)
    }

    revalidateBranchAll(branch)
    return {
      ok: true,
      message: `Đã cập nhật tồn kho ${maSP} tại ${cfg.shortName} thành ${payload.SoLuong} máy.`,
    }
  } catch (err) {
    const parsed = formatSqlError(err, branch)
    return {
      ok: false,
      message: parsed.message,
      isPermissionError: parsed.isPermissionError,
    }
  }
}

// 4. Xóa IMEI chưa bán tại kho chi nhánh
export async function deleteBranchDienThoaiAction(
  branch: BranchCode,
  payload: { IMEI: string }
): Promise<ActionResult> {
  const cfg = BRANCH_CONFIGS[branch]
  const imei = payload.IMEI.trim()
  if (!imei) return { ok: false, message: "Thiếu IMEI cần xóa." }

  let tx: sql.Transaction | null = null
  try {
    const pool = await getBranchPool(branch)
    tx = new sql.Transaction(pool)
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

    const rowRes = await new sql.Request(tx)
      .input("IMEI", sql.Char(15), imei)
      .query<{ MaSP: string; MaCN: string; TrangThai: string }>(`
        SELECT RTRIM(MaSP) AS MaSP, RTRIM(MaCN) AS MaCN, RTRIM(TrangThai) AS TrangThai
        FROM dbo.DienThoai WITH (UPDLOCK, ROWLOCK)
        WHERE IMEI = @IMEI
      `)

    const row = rowRes.recordset[0]
    if (!row) {
      await tx.rollback()
      return { ok: false, message: `Không tìm thấy IMEI ${imei}.` }
    }
    if (row.MaCN !== branch || row.TrangThai !== "TRONG_KHO") {
      await tx.rollback()
      return {
        ok: false,
        message: `Không thể xóa IMEI ${imei} vì trạng thái hiện tại là ${row.TrangThai}.`,
      }
    }

    await new sql.Request(tx)
      .input("IMEI", sql.Char(15), imei)
      .query(`DELETE FROM dbo.DienThoai WHERE IMEI = @IMEI`)

    await new sql.Request(tx)
      .input("MaCN", sql.Char(2), branch)
      .input("MaSP", sql.VarChar(10), row.MaSP)
      .query(`
        UPDATE dbo.TonKho
        SET SoLuong = CASE WHEN SoLuong > 0 THEN SoLuong - 1 ELSE 0 END
        WHERE MaCN = @MaCN AND MaSP = @MaSP
      `)

    await tx.commit()
    revalidateBranchAll(branch)
    return {
      ok: true,
      message: `Đã xóa IMEI ${imei} khỏi kho ${cfg.shortName} và giảm tồn kho tương ứng.`,
    }
  } catch (err) {
    if (tx) {
      try {
        await tx.rollback()
      } catch {
        // ignore
      }
    }
    const parsed = formatSqlError(err, branch)
    return {
      ok: false,
      message: parsed.message,
      isPermissionError: parsed.isPermissionError,
    }
  }
}

// 5a. Điều chuyển phân tán 2PC / MSDTC — gọi trực tiếp dbo.sp_ChuyenMay (Mục 2.8, 3.5.3, 4.2)
export async function transferBranchDistributedAction(
  branch: BranchCode,
  payload: {
    MaCN_Den: BranchCode
    MaSP: string
    SoLuong: number
    MaNV: string
    GiaLapLoi?: boolean
  }
): Promise<
  ActionResult & {
    maPC?: string
    code?: number
    isSimulatedRollback?: boolean
    usedSp?: boolean
  }
> {
  const cfg = BRANCH_CONFIGS[branch]
  const maCNDen = payload.MaCN_Den.trim().toUpperCase() as BranchCode
  const maSP = payload.MaSP.trim()
  const maNV = payload.MaNV.trim()
  const soLuong = Math.floor(Number(payload.SoLuong || 0))
  const giaLapLoi = Boolean(payload.GiaLapLoi)

  if (!maCNDen || !BRANCH_CONFIGS[maCNDen] || maCNDen === branch) {
    return {
      ok: false,
      message: `Chi nhánh nhận phải khác ${cfg.shortName} (${cfg.otherBranchesLabel}).`,
    }
  }
  if (!maSP) {
    return { ok: false, message: "Vui lòng chọn sản phẩm cần điều chuyển." }
  }
  if (!Number.isInteger(soLuong) || soLuong <= 0) {
    return { ok: false, message: "Số lượng điều chuyển phải là số nguyên dương." }
  }
  if (!maNV) {
    return { ok: false, message: "Vui lòng chọn nhân viên lập phiếu chuyển." }
  }

  try {
    const pool = await getBranchPool(branch)
    const res = await pool
      .request()
      .input("MaCN_Den", sql.Char(2), maCNDen)
      .input("MaSP", sql.VarChar(10), maSP)
      .input("SoLuong", sql.Int, soLuong)
      .input("MaNV", sql.VarChar(10), maNV)
      .input("GiaLapLoi", sql.Bit, giaLapLoi ? 1 : 0)
      .output("MaPC", sql.VarChar(12))
      .execute("dbo.sp_ChuyenMay")

    const maPC = String(res.output.MaPC || "").trim()
    revalidateBranchAll(branch)
    revalidateBranchAll(maCNDen)
    return {
      ok: true,
      maPC: maPC || undefined,
      usedSp: true,
      message: `Đã lập phiếu điều chuyển ${maPC || "(mới)"}: chuyển ${soLuong} máy ${maSP} từ ${cfg.shortName} sang ${BRANCH_CONFIGS[maCNDen].shortName}.`,
    }
  } catch (err) {
    const errNum = getSqlErrorNumber(err)
    const parsed = formatSqlError(err, branch)
    if (errNum === 50217) {
      revalidateBranchAll(branch)
      revalidateBranchAll(maCNDen)
      return {
        ok: false,
        code: 50217,
        isSimulatedRollback: true,
        usedSp: true,
        message: `Giao dịch điều chuyển đã được hoàn tác an toàn, tồn kho hai chi nhánh không thay đổi.`,
      }
    }
    return {
      ok: false,
      code: parsed.code,
      isPermissionError: parsed.isPermissionError,
      message: isSpUnavailableError(err)
        ? `Không thể chuyển theo số lượng lúc này. Vui lòng thử chuyển sang tab "Chọn IMEI cụ thể" hoặc liên hệ quản trị hệ thống.`
        : parsed.message,
    }
  }
}

// 5b. Lập Phiếu chuyển kho theo danh sách IMEI cụ thể — đồng bộ TonKho cả 2 site (nguồn & đích)
export async function createBranchPhieuChuyenAction(
  branch: BranchCode,
  payload: {
    MaCN_Den: string
    MaNV: string
    imeis: string[]
  }
): Promise<ActionResult & { maPC?: string }> {
  const cfg = BRANCH_CONFIGS[branch]
  const maCNDen = payload.MaCN_Den.trim().toUpperCase() as BranchCode
  const maNV = payload.MaNV.trim()
  const uniqueImeis = Array.from(
    new Set(payload.imeis.map((i) => i.trim()).filter(Boolean))
  )

  if (!maCNDen || !BRANCH_CONFIGS[maCNDen] || maCNDen === branch) {
    return {
      ok: false,
      message: `Chi nhánh nhận phải khác ${cfg.shortName} (${cfg.otherBranchesLabel}).`,
    }
  }
  if (!maNV) {
    return { ok: false, message: "Vui lòng chọn nhân viên thực hiện chuyển kho." }
  }
  if (uniqueImeis.length === 0) {
    return { ok: false, message: "Vui lòng chọn ít nhất 1 IMEI để chuyển kho." }
  }

  let srcTx: sql.Transaction | null = null
  let dstTx: sql.Transaction | null = null
  try {
    const [srcPool, dstPool] = await Promise.all([
      getBranchPool(branch),
      withTimeout(
        getBranchPool(maCNDen),
        5000,
        `Chi nhánh nhận ${BRANCH_CONFIGS[maCNDen].shortName}`
      ),
    ])

    srcTx = new sql.Transaction(srcPool)
    dstTx = new sql.Transaction(dstPool)
    await srcTx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
    await dstTx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

    const maPC = await generateSequentialCode(
      srcTx,
      "PhieuChuyen",
      "MaPC",
      cfg.prefixes.pc,
      6
    )

    const qtyBySp = new Map<string, number>()
    for (const imei of uniqueImeis) {
      const res = await new sql.Request(srcTx)
        .input("IMEI", sql.Char(15), imei)
        .query<{ MaSP: string; MaCN: string; TrangThai: string }>(`
          SELECT RTRIM(MaSP) AS MaSP, RTRIM(MaCN) AS MaCN, RTRIM(TrangThai) AS TrangThai
          FROM dbo.DienThoai WITH (UPDLOCK, ROWLOCK)
          WHERE IMEI = @IMEI
        `)
      const r = res.recordset[0]
      if (!r || r.MaCN !== branch || r.TrangThai !== "TRONG_KHO") {
        await dstTx.rollback()
        await srcTx.rollback()
        return {
          ok: false,
          message: `IMEI ${imei} không còn khả dụng trong kho ${cfg.shortName} để điều chuyển.`,
        }
      }
      qtyBySp.set(r.MaSP, (qtyBySp.get(r.MaSP) || 0) + 1)
    }

    await new sql.Request(srcTx)
      .input("MaPC", sql.VarChar(12), maPC)
      .input("MaCN_Di", sql.Char(2), branch)
      .input("MaCN_Den", sql.Char(2), maCNDen)
      .input("MaNV", sql.VarChar(10), maNV)
      .query(`
        INSERT INTO dbo.PhieuChuyen (MaPC, MaCN_Di, MaCN_Den, MaNV, NgayChuyen)
        VALUES (@MaPC, @MaCN_Di, @MaCN_Den, @MaNV, SYSDATETIME())
      `)

    for (const imei of uniqueImeis) {
      await new sql.Request(srcTx)
        .input("MaPC", sql.VarChar(12), maPC)
        .input("IMEI", sql.Char(15), imei)
        .query(`
          INSERT INTO dbo.ChiTietPhieuChuyen (MaPC, IMEI)
          VALUES (@MaPC, @IMEI)
        `)

      await new sql.Request(srcTx)
        .input("IMEI", sql.Char(15), imei)
        .input("MaCN_Den", sql.Char(2), maCNDen)
        .query(`
          UPDATE dbo.DienThoai
          SET MaCN = @MaCN_Den
          WHERE IMEI = @IMEI
        `)
    }

    for (const [maSP, qty] of qtyBySp.entries()) {
      // Trừ tồn kho nguồn (bắt buộc đủ tồn, không ép âm thầm về 0)
      const decRes = await new sql.Request(srcTx)
        .input("MaCN", sql.Char(2), branch)
        .input("MaSP", sql.VarChar(10), maSP)
        .input("Qty", sql.Int, qty)
        .query(`
          UPDATE dbo.TonKho
          SET SoLuong = SoLuong - @Qty
          WHERE MaCN = @MaCN AND MaSP = @MaSP AND SoLuong >= @Qty
        `)
      if ((decRes.rowsAffected[0] ?? 0) === 0) {
        await dstTx.rollback()
        await srcTx.rollback()
        return {
          ok: false,
          message: `Tồn kho sản phẩm ${maSP} tại ${cfg.shortName} không đủ để trừ ${qty} máy.`,
        }
      }

      // Cộng tồn kho tại chi nhánh nhận
      const dstExists = await new sql.Request(dstTx)
        .input("MaCN", sql.Char(2), maCNDen)
        .input("MaSP", sql.VarChar(10), maSP)
        .query<{ cnt: number }>(`
          SELECT COUNT(*) AS cnt FROM dbo.TonKho WHERE MaCN = @MaCN AND MaSP = @MaSP
        `)
      if ((dstExists.recordset[0]?.cnt ?? 0) > 0) {
        await new sql.Request(dstTx)
          .input("MaCN", sql.Char(2), maCNDen)
          .input("MaSP", sql.VarChar(10), maSP)
          .input("Qty", sql.Int, qty)
          .query(`
            UPDATE dbo.TonKho
            SET SoLuong = SoLuong + @Qty
            WHERE MaCN = @MaCN AND MaSP = @MaSP
          `)
      } else {
        await new sql.Request(dstTx)
          .input("MaCN", sql.Char(2), maCNDen)
          .input("MaSP", sql.VarChar(10), maSP)
          .input("Qty", sql.Int, qty)
          .query(`
            INSERT INTO dbo.TonKho (MaCN, MaSP, SoLuong)
            VALUES (@MaCN, @MaSP, @Qty)
          `)
      }
    }

    await dstTx.commit()
    dstTx = null
    await srcTx.commit()
    srcTx = null

    revalidateBranchAll(branch)
    revalidateBranchAll(maCNDen)
    return {
      ok: true,
      maPC,
      message: `Đã lập phiếu điều chuyển ${maPC}: chuyển ${uniqueImeis.length} thiết bị từ ${cfg.shortName} sang ${BRANCH_CONFIGS[maCNDen].shortName}.`,
    }
  } catch (err) {
    if (dstTx) {
      try {
        await dstTx.rollback()
      } catch {
        // ignore
      }
    }
    if (srcTx) {
      try {
        await srcTx.rollback()
      } catch {
        // ignore
      }
    }
    const parsed = formatSqlError(err, branch)
    return {
      ok: false,
      message: `Không thể hoàn tất điều chuyển (${cfg.shortName} → ${BRANCH_CONFIGS[maCNDen].shortName}): ${parsed.message}`,
      isPermissionError: parsed.isPermissionError,
    }
  }
}

// 6. Tiếp nhận bảo hành liên chi nhánh (ưu tiên gọi dbo.sp_TiepNhanBaoHanh; fallback kiểm tra chéo đa site đủ 3 điều kiện)
export async function createBranchBaoHanhAction(
  branch: BranchCode,
  payload: {
    IMEI: string
    MaNV_TiepNhan: string
    MoTaLoi: string
  }
): Promise<
  ActionResult & {
    maPBH?: string
    noiBan?: string | null
    ngayMua?: string | null
    hetHanBaoHanh?: string | null
    usedSp?: boolean
    code?: number
  }
> {
  const cfg = BRANCH_CONFIGS[branch]
  const imei = payload.IMEI.trim()
  const maNV = payload.MaNV_TiepNhan.trim()
  const moTaLoi = payload.MoTaLoi.trim()

  if (!/^\d{15}$/.test(imei)) {
    return { ok: false, message: "IMEI bảo hành phải gồm đúng 15 chữ số." }
  }
  if (!maNV) {
    return { ok: false, message: "Vui lòng chọn nhân viên tiếp nhận." }
  }
  if (!moTaLoi) {
    return { ok: false, message: "Vui lòng nhập mô tả lỗi của thiết bị." }
  }

  // Bước 1: Ưu tiên gọi trực tiếp dbo.sp_TiepNhanBaoHanh qua Linked Server (Mục 2.8 & 3.5.5)
  try {
    const pool = await getBranchPool(branch)
    const spRes = await pool
      .request()
      .input("IMEI", sql.Char(15), imei)
      .input("MaNV", sql.VarChar(10), maNV)
      .input("MoTaLoi", sql.NVarChar(300), moTaLoi)
      .output("MaPBH", sql.VarChar(12))
      .execute("dbo.sp_TiepNhanBaoHanh")

    const firstRow = spRes.recordset?.[0] as
      | {
          MaPhieu?: string
          NoiBan?: string
          NgayMua?: Date | string
          HetHanBaoHanh?: Date | string
        }
      | undefined
    const maPBH = String(spRes.output.MaPBH || firstRow?.MaPhieu || "").trim()
    const noiBan = firstRow?.NoiBan ? String(firstRow.NoiBan).trim() : null
    const ngayMua =
      firstRow?.NgayMua instanceof Date
        ? firstRow.NgayMua.toISOString()
        : firstRow?.NgayMua
          ? String(firstRow.NgayMua)
          : null
    const hetHanBaoHanh =
      firstRow?.HetHanBaoHanh instanceof Date
        ? firstRow.HetHanBaoHanh.toISOString()
        : firstRow?.HetHanBaoHanh
          ? String(firstRow.HetHanBaoHanh)
          : null

    revalidateBranchAll(branch)
    const originNote = noiBan
      ? ` • Mua tại ${noiBan}${hetHanBaoHanh ? ` • Hạn BH đến ${hetHanBaoHanh.slice(0, 10)}` : ""}`
      : ""
    return {
      ok: true,
      maPBH,
      noiBan,
      ngayMua,
      hetHanBaoHanh,
      usedSp: true,
      message: `Đã lập phiếu bảo hành ${maPBH} cho IMEI ${imei} tại ${cfg.shortName}${originNote}.`,
    }
  } catch (err) {
    if (!isSpUnavailableError(err)) {
      const parsed = formatSqlError(err, branch)
      return {
        ok: false,
        code: parsed.code,
        message: parsed.message,
        isPermissionError: parsed.isPermissionError,
      }
    }
    // Fallback bên dưới nếu tài khoản web_dev chưa được cấp quyền EXECUTE sp_TiepNhanBaoHanh
  }

  // Bước 2 (Fallback khi thiếu quyền EXECUTE SP): Tự kiểm tra chéo đa site đủ 3 quy tắc nghiệp vụ
  // (1) IMEI đã bán (DA_BAN), (2) Còn trong ThoiHanBH, (3) Không có phiếu bảo hành đang mở (Msg 50224)
  let tx: sql.Transaction | null = null
  try {
    const branchCodes: BranchCode[] = ["Q1", "Q7", "TD"]
    const siteChecks = await Promise.all(
      branchCodes.map(async (code) => {
        try {
          const p = await withTimeout(getBranchPool(code), 3500, code)
          const [saleRes, openRes] = await Promise.all([
            p
              .request()
              .input("IMEI", sql.Char(15), imei)
              .query<{
                TrangThai: string
                MaCN_Ban: string
                NgayLap: Date | null
                ThoiHanBH: number
                TenSP: string
              }>(`
                SELECT TOP 1
                  RTRIM(dt.TrangThai) AS TrangThai,
                  ISNULL(RTRIM(hd.MaCN), RTRIM(dt.MaCN)) AS MaCN_Ban,
                  hd.NgayLap,
                  sp.ThoiHanBH,
                  sp.TenSP
                FROM dbo.DienThoai dt
                JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
                LEFT JOIN dbo.ChiTietHoaDon ct ON ct.IMEI = dt.IMEI
                LEFT JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
                WHERE dt.IMEI = @IMEI
              `),
            p
              .request()
              .input("IMEI", sql.Char(15), imei)
              .query<{ MaPBH: string; MaCN_TiepNhan: string; TrangThai: string }>(`
                SELECT TOP 1
                  RTRIM(MaPBH) AS MaPBH,
                  RTRIM(MaCN_TiepNhan) AS MaCN_TiepNhan,
                  RTRIM(TrangThai) AS TrangThai
                FROM dbo.PhieuBaoHanh
                WHERE IMEI = @IMEI AND RTRIM(TrangThai) <> 'DA_TRA'
              `),
          ])
          return {
            code,
            online: true,
            sale: saleRes.recordset[0] || null,
            openTicket: openRes.recordset[0] || null,
          }
        } catch {
          return { code, online: false, sale: null, openTicket: null }
        }
      })
    )

    let foundSale = siteChecks.find((s) => s.sale !== null)?.sale || null
    let foundOpenTicket =
      siteChecks.find((s) => s.openTicket !== null)?.openTicket || null

    // Nếu chưa tìm thấy trên các branch đang online, kiểm tra thêm trên QLCHDT_TONG (bản sao)
    if (!foundSale || !foundOpenTicket) {
      try {
        const tongPool = await withTimeout(getTongPool(), 3000, "QLCHDT_TONG")
        if (!foundSale) {
          const sRes = await tongPool
            .request()
            .input("IMEI", sql.Char(15), imei)
            .query<{
              TrangThai: string
              MaCN_Ban: string
              NgayLap: Date | null
              ThoiHanBH: number
              TenSP: string
            }>(`
              SELECT TOP 1
                RTRIM(dt.TrangThai) AS TrangThai,
                ISNULL(RTRIM(hd.MaCN), RTRIM(dt.MaCN)) AS MaCN_Ban,
                hd.NgayLap,
                sp.ThoiHanBH,
                sp.TenSP
              FROM dbo.DienThoai dt
              JOIN dbo.SanPham sp ON sp.MaSP = dt.MaSP
              LEFT JOIN dbo.ChiTietHoaDon ct ON ct.IMEI = dt.IMEI
              LEFT JOIN dbo.HoaDon hd ON hd.MaHD = ct.MaHD
              WHERE dt.IMEI = @IMEI
            `)
          foundSale = sRes.recordset[0] || null
        }
        if (!foundOpenTicket) {
          const oRes = await tongPool
            .request()
            .input("IMEI", sql.Char(15), imei)
            .query<{ MaPBH: string; MaCN_TiepNhan: string; TrangThai: string }>(`
              SELECT TOP 1
                RTRIM(MaPBH) AS MaPBH,
                RTRIM(MaCN_TiepNhan) AS MaCN_TiepNhan,
                RTRIM(TrangThai) AS TrangThai
              FROM dbo.PhieuBaoHanh
              WHERE IMEI = @IMEI AND RTRIM(TrangThai) <> 'DA_TRA'
            `)
          foundOpenTicket = oRes.recordset[0] || null
        }
      } catch {
        // TONG offline
      }
    }

    if (!foundSale) {
      return {
        ok: false,
        message: `Không tìm thấy IMEI ${imei} trên các site đang hoạt động.`,
      }
    }
    if (foundSale.TrangThai !== "DA_BAN") {
      return {
        ok: false,
        message: `IMEI ${imei} (${foundSale.TenSP}) đang ở trạng thái ${foundSale.TrangThai}, chưa được bán nên không đủ điều kiện bảo hành.`,
      }
    }
    if (foundOpenTicket) {
      return {
        ok: false,
        code: 50224,
        message: `Thiết bị IMEI ${imei} hiện đang có phiếu bảo hành chưa hoàn tất (${foundOpenTicket.MaPBH} tại Chi nhánh ${foundOpenTicket.MaCN_TiepNhan}).`,
      }
    }

    let hetHanIso: string | null = null
    let ngayMuaIso: string | null = null
    if (foundSale.NgayLap) {
      const buyDate = new Date(foundSale.NgayLap)
      ngayMuaIso = buyDate.toISOString()
      const expireDate = addMonths(buyDate, Number(foundSale.ThoiHanBH || 12))
      hetHanIso = expireDate.toISOString()
      if (expireDate.getTime() < Date.now()) {
        return {
          ok: false,
          message: `IMEI ${imei} (${foundSale.TenSP}) đã hết hạn bảo hành (${foundSale.ThoiHanBH} tháng, hết hạn ngày ${hetHanIso.slice(0, 10)}).`,
        }
      }
    }

    const pool = await getBranchPool(branch)
    tx = new sql.Transaction(pool)
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

    const maPBH = await generateSequentialCode(
      tx,
      "PhieuBaoHanh",
      "MaPBH",
      cfg.prefixes.bh,
      6
    )

    await new sql.Request(tx)
      .input("MaPBH", sql.VarChar(12), maPBH)
      .input("IMEI", sql.Char(15), imei)
      .input("MaCN", sql.Char(2), branch)
      .input("MaNV", sql.VarChar(10), maNV)
      .input("MoTaLoi", sql.NVarChar(300), moTaLoi)
      .query(`
        INSERT INTO dbo.PhieuBaoHanh
          (MaPBH, IMEI, MaCN_TiepNhan, MaNV_TiepNhan, NgayNhan, MoTaLoi, TrangThai, NgayTra)
        VALUES
          (@MaPBH, @IMEI, @MaCN, @MaNV, SYSDATETIME(), @MoTaLoi, 'TIEP_NHAN', NULL)
      `)

    await tx.commit()
    revalidateBranchAll(branch)
    return {
      ok: true,
      maPBH,
      noiBan: foundSale.MaCN_Ban,
      ngayMua: ngayMuaIso,
      hetHanBaoHanh: hetHanIso,
      usedSp: false,
      message: `Đã tạo phiếu bảo hành ${maPBH} cho IMEI ${imei} tại ${cfg.shortName} (Mua tại ${foundSale.MaCN_Ban}${hetHanIso ? ` • Hạn BH đến ${hetHanIso.slice(0, 10)}` : ""}).`,
    }
  } catch (err) {
    if (tx) {
      try {
        await tx.rollback()
      } catch {
        // ignore
      }
    }
    const parsed = formatSqlError(err, branch)
    return {
      ok: false,
      code: parsed.code,
      message: parsed.message,
      isPermissionError: parsed.isPermissionError,
    }
  }
}

// 7. Cập nhật trạng thái phiếu bảo hành
export async function updateBranchBaoHanhAction(
  branch: BranchCode,
  payload: {
    MaPBH: string
    TrangThai: "TIEP_NHAN" | "DANG_SUA" | "DA_TRA"
    MoTaLoi?: string
  }
): Promise<ActionResult> {
  const maPBH = payload.MaPBH.trim()
  if (!maPBH) return { ok: false, message: "Thiếu mã phiếu bảo hành." }

  try {
    const pool = await getBranchPool(branch)
    const isDone = payload.TrangThai === "DA_TRA"
    const res = await pool
      .request()
      .input("MaPBH", sql.VarChar(12), maPBH)
      .input("TrangThai", sql.VarChar(12), payload.TrangThai)
      .input("MoTaLoi", sql.NVarChar(300), payload.MoTaLoi?.trim() || null)
      .query(`
        UPDATE dbo.PhieuBaoHanh
        SET TrangThai = @TrangThai,
            MoTaLoi = COALESCE(@MoTaLoi, MoTaLoi),
            NgayTra = ${isDone ? "ISNULL(NgayTra, SYSDATETIME())" : "NULL"}
        WHERE MaPBH = @MaPBH
      `)

    if ((res.rowsAffected[0] ?? 0) === 0) {
      return { ok: false, message: `Không tìm thấy phiếu ${maPBH}.` }
    }

    revalidateBranchAll(branch)
    return {
      ok: true,
      message: `Đã cập nhật phiếu ${maPBH} sang trạng thái ${payload.TrangThai}.`,
    }
  } catch (err) {
    const parsed = formatSqlError(err, branch)
    return {
      ok: false,
      message: parsed.message,
      isPermissionError: parsed.isPermissionError,
    }
  }
}

// 8. Thêm / sửa Khách hàng (nhân bản toàn chuỗi, chỉ sửa hồ sơ do chi nhánh tạo — trigger trg_KhachHang_ChiCuaHangTao)
export async function upsertBranchKhachHangAction(
  branch: BranchCode,
  payload: {
    mode: "create" | "edit"
    MaKH?: string
    HoTen: string
    SoDienThoai: string
    DiaChi: string
  }
): Promise<ActionResult & { maKH?: string }> {
  const cfg = BRANCH_CONFIGS[branch]
  const hoTen = payload.HoTen.trim()
  const sdt = payload.SoDienThoai.trim()
  const diaChi = payload.DiaChi.trim()

  if (!hoTen || !sdt) {
    return {
      ok: false,
      message: "Họ tên và Số điện thoại khách hàng không được để trống.",
    }
  }
  if (sdt.length > 15) {
    return {
      ok: false,
      message: "Số điện thoại không được vượt quá 15 ký tự.",
    }
  }

  let tx: sql.Transaction | null = null
  try {
    const pool = await getBranchPool(branch)

    if (payload.mode === "edit") {
      const maKH = payload.MaKH?.trim() || ""
      if (!maKH) return { ok: false, message: "Thiếu mã khách hàng cần sửa." }

      const ownerCheck = await pool
        .request()
        .input("MaKH", sql.VarChar(10), maKH)
        .query<{ MaCN_Tao: string }>(`
          SELECT RTRIM(MaCN_Tao) AS MaCN_Tao
          FROM dbo.KhachHang
          WHERE MaKH = @MaKH
        `)

      const existing = ownerCheck.recordset[0]
      if (!existing) {
        return { ok: false, message: `Không tìm thấy khách hàng ${maKH}.` }
      }
      if (existing.MaCN_Tao !== branch) {
        return {
          ok: false,
          message: `Chỉ chi nhánh khởi tạo hồ sơ (${existing.MaCN_Tao}) mới được chỉnh sửa thông tin khách hàng ${maKH}.`,
        }
      }

      const res = await pool
        .request()
        .input("MaKH", sql.VarChar(10), maKH)
        .input("MaCN", sql.Char(2), branch)
        .input("HoTen", sql.NVarChar(100), hoTen)
        .input("SoDienThoai", sql.VarChar(15), sdt)
        .input("DiaChi", sql.NVarChar(200), diaChi || null)
        .query(`
          UPDATE dbo.KhachHang
          SET HoTen = @HoTen,
              SoDienThoai = @SoDienThoai,
              DiaChi = @DiaChi
          WHERE MaKH = @MaKH AND MaCN_Tao = @MaCN
        `)
      if ((res.rowsAffected[0] ?? 0) === 0) {
        return { ok: false, message: `Không tìm thấy khách hàng ${maKH} thuộc ${cfg.shortName}.` }
      }
      revalidateBranchAll(branch)
      return {
        ok: true,
        maKH,
        message: `Đã cập nhật khách hàng ${maKH} (${hoTen}).`,
      }
    }

    tx = new sql.Transaction(pool)
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

    // Fix maxFilter từ 90 -> 9999 để tránh trùng PK khi đã có mã >= 0090 (như Q7KH0099, Q7KH0100, Q7KH0101)
    const maKH = payload.MaKH?.trim()
      ? payload.MaKH.trim().toUpperCase()
      : await generateSequentialCode(tx, "KhachHang", "MaKH", cfg.prefixes.kh, 4, 9999)

    await new sql.Request(tx)
      .input("MaKH", sql.VarChar(10), maKH)
      .input("HoTen", sql.NVarChar(100), hoTen)
      .input("SoDienThoai", sql.VarChar(15), sdt)
      .input("DiaChi", sql.NVarChar(200), diaChi || null)
      .input("MaCN", sql.Char(2), branch)
      .query(`
        INSERT INTO dbo.KhachHang (MaKH, HoTen, SoDienThoai, DiaChi, MaCN_Tao, NgayTao)
        VALUES (@MaKH, @HoTen, @SoDienThoai, @DiaChi, @MaCN, SYSDATETIME())
      `)

    await tx.commit()
    revalidateBranchAll(branch)
    return {
      ok: true,
      maKH,
      message: `Đã thêm khách hàng mới ${maKH} (${hoTen}) tại ${cfg.shortName}.`,
    }
  } catch (err) {
    if (tx) {
      try {
        await tx.rollback()
      } catch {
        // ignore
      }
    }
    const parsed = formatSqlError(err, branch)
    return {
      ok: false,
      message: parsed.message,
      isPermissionError: parsed.isPermissionError,
    }
  }
}

// 9. Thêm / sửa Nhân viên chi nhánh (khớp DDL NhanVien.ChucVu NVARCHAR(30))
export async function upsertBranchNhanVienAction(
  branch: BranchCode,
  payload: {
    mode: "create" | "edit"
    MaNV?: string
    HoTen: string
    ChucVu: string
  }
): Promise<ActionResult & { maNV?: string }> {
  const cfg = BRANCH_CONFIGS[branch]
  const hoTen = payload.HoTen.trim()
  const chucVu = payload.ChucVu.trim()

  if (!hoTen || !chucVu) {
    return {
      ok: false,
      message: "Họ tên và Chức vụ nhân viên không được để trống.",
    }
  }
  if (chucVu.length > 30) {
    return {
      ok: false,
      message: "Chức vụ không được vượt quá 30 ký tự.",
    }
  }

  let tx: sql.Transaction | null = null
  try {
    const pool = await getBranchPool(branch)

    if (payload.mode === "edit") {
      const maNV = payload.MaNV?.trim() || ""
      if (!maNV) return { ok: false, message: "Thiếu mã nhân viên cần sửa." }

      const res = await pool
        .request()
        .input("MaNV", sql.VarChar(10), maNV)
        .input("MaCN", sql.Char(2), branch)
        .input("HoTen", sql.NVarChar(100), hoTen)
        .input("ChucVu", sql.NVarChar(30), chucVu)
        .query(`
          UPDATE dbo.NhanVien
          SET HoTen = @HoTen,
              ChucVu = @ChucVu
          WHERE MaNV = @MaNV AND MaCN = @MaCN
        `)
      if ((res.rowsAffected[0] ?? 0) === 0) {
        return {
          ok: false,
          message: `Không tìm thấy nhân viên ${maNV} tại ${cfg.shortName}.`,
        }
      }
      revalidateBranchAll(branch)
      return {
        ok: true,
        maNV,
        message: `Đã cập nhật nhân viên ${maNV} (${hoTen}).`,
      }
    }

    tx = new sql.Transaction(pool)
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

    const maNV = payload.MaNV?.trim()
      ? payload.MaNV.trim().toUpperCase()
      : await generateSequentialCode(tx, "NhanVien", "MaNV", cfg.prefixes.nv, 2, 9999)

    await new sql.Request(tx)
      .input("MaNV", sql.VarChar(10), maNV)
      .input("HoTen", sql.NVarChar(100), hoTen)
      .input("ChucVu", sql.NVarChar(30), chucVu)
      .input("MaCN", sql.Char(2), branch)
      .query(`
        INSERT INTO dbo.NhanVien (MaNV, HoTen, ChucVu, MaCN)
        VALUES (@MaNV, @HoTen, @ChucVu, @MaCN)
      `)

    await tx.commit()
    revalidateBranchAll(branch)
    return {
      ok: true,
      maNV,
      message: `Đã thêm nhân viên mới ${maNV} (${hoTen}) cho ${cfg.shortName}.`,
    }
  } catch (err) {
    if (tx) {
      try {
        await tx.rollback()
      } catch {
        // ignore
      }
    }
    const parsed = formatSqlError(err, branch)
    return {
      ok: false,
      message: parsed.message,
      isPermissionError: parsed.isPermissionError,
    }
  }
}

// 10. Xóa Nhân viên chi nhánh (chỉ khi chưa phát sinh chứng từ)
export async function deleteBranchNhanVienAction(
  branch: BranchCode,
  payload: { MaNV: string }
): Promise<ActionResult> {
  const cfg = BRANCH_CONFIGS[branch]
  const maNV = payload.MaNV.trim()
  if (!maNV) return { ok: false, message: "Thiếu mã nhân viên." }

  try {
    const pool = await getBranchPool(branch)
    const res = await pool
      .request()
      .input("MaNV", sql.VarChar(10), maNV)
      .input("MaCN", sql.Char(2), branch)
      .query(`DELETE FROM dbo.NhanVien WHERE MaNV = @MaNV AND MaCN = @MaCN`)

    if ((res.rowsAffected[0] ?? 0) === 0) {
      return { ok: false, message: `Không tìm thấy nhân viên ${maNV}.` }
    }

    revalidateBranchAll(branch)
    return {
      ok: true,
      message: `Đã xóa nhân viên ${maNV} khỏi chi nhánh ${cfg.shortName}.`,
    }
  } catch (err) {
    const parsed = formatSqlError(err, branch)
    return {
      ok: false,
      message: parsed.message,
      isPermissionError: parsed.isPermissionError,
    }
  }
}
