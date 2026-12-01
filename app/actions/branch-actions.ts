"use server"

import { revalidatePath } from "next/cache"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import { formatSqlError, getBranchPool, sql } from "@/lib/db"
import type { ActionResult } from "@/app/actions/tong-actions"

function revalidateBranchAll(branch: BranchCode) {
  const base = BRANCH_CONFIGS[branch].basePath
  revalidatePath(base)
  revalidatePath(`${base}/ban-hang`)
  revalidatePath(`${base}/kho-imei`)
  revalidatePath(`${base}/bao-hanh`)
  revalidatePath(`${base}/khach-hang-nhan-su`)
  revalidatePath(`${base}/dong-bo`)
}

async function generateSequentialCode(
  tx: sql.Transaction,
  table: string,
  column: string,
  prefix: string,
  padLength: number,
  maxFilter = 900000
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

// 1. Tạo Hóa đơn bán hàng (POS) tại chi nhánh (Q1 / TD)
export async function createBranchHoaDonAction(
  branch: BranchCode,
  payload: {
    MaKH: string
    MaNV: string
    imeis: string[]
  }
): Promise<ActionResult & { maHD?: string }> {
  const cfg = BRANCH_CONFIGS[branch]
  const maKH = payload.MaKH.trim()
  const maNV = payload.MaNV.trim()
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
        .input("IMEI", sql.VarChar(20), imei)
        .query<{
          IMEI: string
          MaSP: string
          MaCN: string
          TrangThai: string
          GiaBan: number
          TenSP: string
        }>(`
          SELECT
            dt.IMEI,
            dt.MaSP,
            dt.MaCN,
            dt.TrangThai,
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
          message: `IMEI ${imei} (${row.TenSP}) hiện không ở trạng thái TRONG_KHO tại ${cfg.shortName} (${row.TrangThai}).`,
        }
      }
      pickedItems.push({
        IMEI: row.IMEI,
        MaSP: row.MaSP,
        GiaBan: Number(row.GiaBan),
        TenSP: row.TenSP,
      })
    }

    await new sql.Request(tx)
      .input("MaHD", sql.VarChar(15), maHD)
      .input("MaCN", sql.Char(2), branch)
      .input("MaKH", sql.VarChar(15), maKH)
      .input("MaNV", sql.VarChar(10), maNV)
      .query(`
        INSERT INTO dbo.HoaDon (MaHD, MaCN, MaKH, MaNV, NgayLap)
        VALUES (@MaHD, @MaCN, @MaKH, @MaNV, GETDATE())
      `)

    const qtyBySp = new Map<string, number>()
    for (const item of pickedItems) {
      await new sql.Request(tx)
        .input("MaHD", sql.VarChar(15), maHD)
        .input("IMEI", sql.VarChar(20), item.IMEI)
        .input("DonGia", sql.Decimal(18, 0), item.GiaBan)
        .query(`
          INSERT INTO dbo.ChiTietHoaDon (MaHD, IMEI, DonGia)
          VALUES (@MaHD, @IMEI, @DonGia)
        `)

      await new sql.Request(tx)
        .input("IMEI", sql.VarChar(20), item.IMEI)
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
      message: `Đã lập hóa đơn ${maHD} (${pickedItems.length} máy • ${new Intl.NumberFormat("vi-VN").format(total)} ₫) tại ${cfg.shortName}!`,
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
        .input("IMEI", sql.VarChar(20), imei)
        .input("MaSP", sql.VarChar(10), maSP)
        .input("MaCN", sql.Char(2), branch)
        .query(`
          INSERT INTO dbo.DienThoai (IMEI, MaSP, MaCN, TrangThai, NgayNhap)
          VALUES (@IMEI, @MaSP, @MaCN, 'TRONG_KHO', GETDATE())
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
      .input("IMEI", sql.VarChar(20), imei)
      .query<{ MaSP: string; MaCN: string; TrangThai: string }>(`
        SELECT MaSP, MaCN, TrangThai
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
      .input("IMEI", sql.VarChar(20), imei)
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

// 5. Lập Phiếu chuyển kho từ chi nhánh hiện tại đi chi nhánh khác
export async function createBranchPhieuChuyenAction(
  branch: BranchCode,
  payload: {
    MaCN_Den: string
    MaNV: string
    imeis: string[]
  }
): Promise<ActionResult & { maPC?: string }> {
  const cfg = BRANCH_CONFIGS[branch]
  const maCNDen = payload.MaCN_Den.trim().toUpperCase()
  const maNV = payload.MaNV.trim()
  const uniqueImeis = Array.from(
    new Set(payload.imeis.map((i) => i.trim()).filter(Boolean))
  )

  if (!maCNDen || maCNDen === branch) {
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

  let tx: sql.Transaction | null = null
  try {
    const pool = await getBranchPool(branch)
    tx = new sql.Transaction(pool)
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

    const maPC = await generateSequentialCode(
      tx,
      "PhieuChuyen",
      "MaPC",
      cfg.prefixes.pc,
      6
    )

    const qtyBySp = new Map<string, number>()
    for (const imei of uniqueImeis) {
      const res = await new sql.Request(tx)
        .input("IMEI", sql.VarChar(20), imei)
        .query<{ MaSP: string; MaCN: string; TrangThai: string }>(`
          SELECT MaSP, MaCN, TrangThai
          FROM dbo.DienThoai WITH (UPDLOCK, ROWLOCK)
          WHERE IMEI = @IMEI
        `)
      const r = res.recordset[0]
      if (!r || r.MaCN !== branch || r.TrangThai !== "TRONG_KHO") {
        await tx.rollback()
        return {
          ok: false,
          message: `IMEI ${imei} không còn khả dụng trong kho ${cfg.shortName} để điều chuyển.`,
        }
      }
      qtyBySp.set(r.MaSP, (qtyBySp.get(r.MaSP) || 0) + 1)
    }

    await new sql.Request(tx)
      .input("MaPC", sql.VarChar(15), maPC)
      .input("MaCN_Di", sql.Char(2), branch)
      .input("MaCN_Den", sql.Char(2), maCNDen)
      .input("MaNV", sql.VarChar(10), maNV)
      .query(`
        INSERT INTO dbo.PhieuChuyen (MaPC, MaCN_Di, MaCN_Den, MaNV, NgayChuyen)
        VALUES (@MaPC, @MaCN_Di, @MaCN_Den, @MaNV, GETDATE())
      `)

    for (const imei of uniqueImeis) {
      await new sql.Request(tx)
        .input("MaPC", sql.VarChar(15), maPC)
        .input("IMEI", sql.VarChar(20), imei)
        .query(`
          INSERT INTO dbo.ChiTietPhieuChuyen (MaPC, IMEI)
          VALUES (@MaPC, @IMEI)
        `)

      await new sql.Request(tx)
        .input("IMEI", sql.VarChar(20), imei)
        .input("MaCN_Den", sql.Char(2), maCNDen)
        .query(`
          UPDATE dbo.DienThoai
          SET MaCN = @MaCN_Den
          WHERE IMEI = @IMEI
        `)
    }

    for (const [maSP, qty] of qtyBySp.entries()) {
      await new sql.Request(tx)
        .input("MaCN", sql.Char(2), branch)
        .input("MaSP", sql.VarChar(10), maSP)
        .input("Qty", sql.Int, qty)
        .query(`
          UPDATE dbo.TonKho
          SET SoLuong = CASE WHEN SoLuong >= @Qty THEN SoLuong - @Qty ELSE 0 END
          WHERE MaCN = @MaCN AND MaSP = @MaSP
        `)
    }

    await tx.commit()
    revalidateBranchAll(branch)
    return {
      ok: true,
      maPC,
      message: `Đã lập phiếu chuyển kho ${maPC} chuyển ${uniqueImeis.length} máy từ ${cfg.shortName} sang ${maCNDen}.`,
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

// 6. Tiếp nhận bảo hành tại chi nhánh
export async function createBranchBaoHanhAction(
  branch: BranchCode,
  payload: {
    IMEI: string
    MaNV_TiepNhan: string
    MoTaLoi: string
  }
): Promise<ActionResult & { maPBH?: string }> {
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

  let tx: sql.Transaction | null = null
  try {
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
      .input("MaPBH", sql.VarChar(15), maPBH)
      .input("IMEI", sql.VarChar(20), imei)
      .input("MaCN", sql.Char(2), branch)
      .input("MaNV", sql.VarChar(10), maNV)
      .input("MoTaLoi", sql.NVarChar(300), moTaLoi)
      .query(`
        INSERT INTO dbo.PhieuBaoHanh
          (MaPBH, IMEI, MaCN_TiepNhan, MaNV_TiepNhan, NgayNhan, MoTaLoi, TrangThai, NgayTra)
        VALUES
          (@MaPBH, @IMEI, @MaCN, @MaNV, GETDATE(), @MoTaLoi, 'TIEP_NHAN', NULL)
      `)

    await tx.commit()
    revalidateBranchAll(branch)
    return {
      ok: true,
      maPBH,
      message: `Đã tạo phiếu bảo hành ${maPBH} cho IMEI ${imei} tại ${cfg.shortName}.`,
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
      .input("MaPBH", sql.VarChar(15), maPBH)
      .input("TrangThai", sql.VarChar(20), payload.TrangThai)
      .input("MoTaLoi", sql.NVarChar(300), payload.MoTaLoi?.trim() || null)
      .query(`
        UPDATE dbo.PhieuBaoHanh
        SET TrangThai = @TrangThai,
            MoTaLoi = COALESCE(@MoTaLoi, MoTaLoi),
            NgayTra = ${isDone ? "ISNULL(NgayTra, GETDATE())" : "NULL"}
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

// 8. Thêm / sửa Khách hàng (nhân bản toàn chuỗi)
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

  let tx: sql.Transaction | null = null
  try {
    const pool = await getBranchPool(branch)

    if (payload.mode === "edit") {
      const maKH = payload.MaKH?.trim() || ""
      if (!maKH) return { ok: false, message: "Thiếu mã khách hàng cần sửa." }

      const res = await pool
        .request()
        .input("MaKH", sql.VarChar(15), maKH)
        .input("HoTen", sql.NVarChar(100), hoTen)
        .input("SoDienThoai", sql.VarChar(15), sdt)
        .input("DiaChi", sql.NVarChar(200), diaChi || null)
        .query(`
          UPDATE dbo.KhachHang
          SET HoTen = @HoTen,
              SoDienThoai = @SoDienThoai,
              DiaChi = @DiaChi
          WHERE MaKH = @MaKH
        `)
      if ((res.rowsAffected[0] ?? 0) === 0) {
        return { ok: false, message: `Không tìm thấy khách hàng ${maKH}.` }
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

    const maKH = payload.MaKH?.trim()
      ? payload.MaKH.trim().toUpperCase()
      : await generateSequentialCode(tx, "KhachHang", "MaKH", cfg.prefixes.kh, 4, 90)

    await new sql.Request(tx)
      .input("MaKH", sql.VarChar(15), maKH)
      .input("HoTen", sql.NVarChar(100), hoTen)
      .input("SoDienThoai", sql.VarChar(15), sdt)
      .input("DiaChi", sql.NVarChar(200), diaChi || null)
      .input("MaCN", sql.Char(2), branch)
      .query(`
        INSERT INTO dbo.KhachHang (MaKH, HoTen, SoDienThoai, DiaChi, MaCN_Tao, NgayTao)
        VALUES (@MaKH, @HoTen, @SoDienThoai, @DiaChi, @MaCN, GETDATE())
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

// 9. Thêm / sửa Nhân viên chi nhánh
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
        .input("ChucVu", sql.NVarChar(50), chucVu)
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
      : await generateSequentialCode(tx, "NhanVien", "MaNV", cfg.prefixes.nv, 2, 90)

    await new sql.Request(tx)
      .input("MaNV", sql.VarChar(10), maNV)
      .input("HoTen", sql.NVarChar(100), hoTen)
      .input("ChucVu", sql.NVarChar(50), chucVu)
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
