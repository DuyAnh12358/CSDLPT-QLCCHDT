"use server"

import { revalidatePath } from "next/cache"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"
import { getTongPool, sql, withTimeout } from "@/lib/db"
import {
  getBranchConnectionHealth,
  getBranchSyncComparison,
} from "@/lib/branch-queries"

export async function verifyBranchSyncAction(branch: BranchCode): Promise<{
  ok: boolean
  title: string
  description: string
}> {
  const cfg = BRANCH_CONFIGS[branch]
  const comparison = await getBranchSyncComparison(branch)
  revalidatePath("/phan-tan-dong-bo")
  revalidatePath(`${cfg.basePath}/dong-bo`)

  if (!comparison.branchOnline) {
    return {
      ok: false,
      title: `Site ${cfg.code} (${cfg.shortName}) đang ngoại tuyến`,
      description: `Không thể kết nối tới ${comparison.branchServer} (${comparison.branchDatabase}).`,
    }
  }

  if (!comparison.tongOnline) {
    const localRows = comparison.rows.reduce((s, r) => s + r.branchCount, 0)
    return {
      ok: true,
      title: `Site ${cfg.code} Online • Máy chủ Tổng Offline`,
      description: `${comparison.branchServer} đang hoạt động (${localRows} bản ghi cục bộ). Không thể đối chiếu với QLCHDT_TONG vì Tổng chưa kết nối.`,
    }
  }

  const diffs = comparison.rows.filter((r) => r.diff !== null && r.diff !== 0)
  if (diffs.length === 0) {
    return {
      ok: true,
      title: `Site ${cfg.code} khớp 100% với QLCHDT_TONG`,
      description: `Cả 11 bảng nhân bản & phân mảnh tại ${comparison.branchServer} đều khớp số dòng với máy chủ Tổng.`,
    }
  }

  const summary = diffs
    .map((d) => `${d.tableName} (${d.diff! > 0 ? `+${d.diff}` : d.diff})`)
    .join(", ")
  return {
    ok: true,
    title: `Site ${cfg.code} có ${diffs.length} bảng đang chờ đồng bộ Merge`,
    description: `Chênh lệch: ${summary}.`,
  }
}

export async function triggerChainReconcileAction(): Promise<{
  ok: boolean
  title: string
  description: string
}> {
  const codes: BranchCode[] = ["Q1", "Q7", "TD"]
  const [tongRes, ...branchHealths] = await Promise.all([
    withTimeout(getTongPool(), 3500, "QLCHDT_TONG")
      .then(() => ({ online: true }))
      .catch(() => ({ online: false })),
    ...codes.map((c) => getBranchConnectionHealth(c)),
  ])

  const onlineSites = branchHealths
    .map((h, i) => (h.connected ? codes[i] : null))
    .filter(Boolean)

  revalidatePath("/phan-tan-dong-bo")
  codes.forEach((c) => revalidatePath(`${BRANCH_CONFIGS[c].basePath}/dong-bo`))

  if (!tongRes.online) {
    return {
      ok: onlineSites.length > 0,
      title: `Đã kiểm tra 4 Site (${onlineSites.length}/3 chi nhánh Online • Tổng Offline)`,
      description: `Các chi nhánh đang hoạt động: ${onlineSites.join(", ") || "Không có"}. Máy chủ Tổng (QLCHDT_TONG) hiện chưa kết nối để đối chiếu chéo.`,
    }
  }

  const comparisons = await Promise.all(
    codes.map((c) => getBranchSyncComparison(c))
  )
  const pendingBranches = comparisons
    .filter((cmp) => cmp.rows.some((r) => r.diff !== null && r.diff !== 0))
    .map((cmp) => cmp.branch)

  if (pendingBranches.length === 0) {
    return {
      ok: true,
      title: "Toàn chuỗi 4 Site khớp hoàn toàn",
      description:
        "Tất cả 11 bảng trên Q1, Q7, TD đều khớp dữ liệu với Máy chủ Tổng (QLCHDT_TONG).",
    }
  }

  return {
    ok: true,
    title: `Đã đối chiếu xong • Phát hiện lệch ở: ${pendingBranches.join(", ")}`,
    description:
      "Xem chi tiết từng bảng ở Tab 4 bên dưới hoặc mở trang Đối chiếu của từng chi nhánh.",
  }
}

export async function triggerMergeAgentJobAction(branch?: BranchCode): Promise<{
  ok: boolean
  title: string
  description: string
}> {
  try {
    const pool = await withTimeout(getTongPool(), 3500, "QLCHDT_TONG")
    const jobRes = await pool.request().query<{ name: string }>(`
      SELECT name FROM msdb.dbo.sysjobs WHERE category_id IN (14, 15, 19)
    `)
    const targetName = branch ? `QLCHDT_${branch}` : "QLCHDT_"
    const matched = jobRes.recordset.filter((j) =>
      j.name.toUpperCase().includes(targetName)
    )
    if (matched.length === 0) {
      return {
        ok: false,
        title: "Không tìm thấy Merge Agent Job trên msdb",
        description:
          "Tài khoản SQL hoặc cấu hình Pull Subscription đặt job tại các máy Subscriber (Q1, Q7, TD).",
      }
    }

    for (const job of matched) {
      await pool
        .request()
        .input("job_name", sql.NVarChar(128), job.name)
        .execute("msdb.dbo.sp_start_job")
    }

    revalidatePath("/phan-tan-dong-bo")
    return {
      ok: true,
      title: `Đã kích hoạt ${matched.length} SQL Agent Merge Job`,
      description: matched.map((j) => j.name).join(", "),
    }
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Không thể gọi sp_start_job trên QLCHDT_TONG"
    return {
      ok: false,
      title: "Chưa thể kích hoạt SQL Agent từ tài khoản web",
      description: `${msg} — Bạn vẫn có thể theo dõi đối chiếu trực tiếp 4 site ở bên dưới.`,
    }
  }
}
