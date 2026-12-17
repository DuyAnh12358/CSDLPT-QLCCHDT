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
      title: `Chi nhánh ${cfg.shortName} đang ngoại tuyến`,
      description: `Không thể kết nối tới máy chủ Chi nhánh ${cfg.shortName}.`,
    }
  }

  if (!comparison.tongOnline) {
    const localRows = comparison.rows.reduce((s, r) => s + r.branchCount, 0)
    return {
      ok: true,
      title: `Chi nhánh ${cfg.shortName} hoạt động • Trụ sở chính ngoại tuyến`,
      description: `Chi nhánh đang vận hành bình thường (${localRows} bản ghi). Chưa thể đối chiếu do Trụ sở chính tạm mất kết nối.`,
    }
  }

  const diffs = comparison.rows.filter((r) => r.diff !== null && r.diff !== 0)
  if (diffs.length === 0) {
    return {
      ok: true,
      title: `Chi nhánh ${cfg.shortName} đã đồng bộ hoàn toàn`,
      description:
        "Toàn bộ dữ liệu giữa chi nhánh và Trụ sở chính đều khớp 100%.",
    }
  }

  return {
    ok: true,
    title: `Chi nhánh ${cfg.shortName} có ${diffs.length} hạng mục đang chờ đồng bộ`,
    description:
      "Dữ liệu mới phát sinh sẽ tự động đồng bộ về hệ thống trung tâm trong ít phút.",
  }
}

export async function triggerChainReconcileAction(): Promise<{
  ok: boolean
  title: string
  description: string
}> {
  const codes: BranchCode[] = ["Q1", "Q7", "TD"]
  const [tongRes, ...branchHealths] = await Promise.all([
    withTimeout(getTongPool(), 3500, "Trụ sở chính")
      .then(() => ({ online: true }))
      .catch(() => ({ online: false })),
    ...codes.map((c) => getBranchConnectionHealth(c)),
  ])

  const onlineSites = branchHealths
    .map((h, i) => (h.connected ? BRANCH_CONFIGS[codes[i]].shortName : null))
    .filter(Boolean)

  revalidatePath("/phan-tan-dong-bo")
  codes.forEach((c) => revalidatePath(`${BRANCH_CONFIGS[c].basePath}/dong-bo`))

  if (!tongRes.online) {
    return {
      ok: onlineSites.length > 0,
      title: `Đã kiểm tra kết nối (${onlineSites.length}/3 chi nhánh Online)`,
      description: `Đang hoạt động: ${onlineSites.join(", ") || "Không có"}. Máy chủ Trụ sở chính hiện chưa kết nối.`,
    }
  }

  const comparisons = await Promise.all(
    codes.map((c) => getBranchSyncComparison(c))
  )
  const pendingBranches = comparisons
    .filter((cmp) => cmp.rows.some((r) => r.diff !== null && r.diff !== 0))
    .map((cmp) => BRANCH_CONFIGS[cmp.branch].shortName)

  if (pendingBranches.length === 0) {
    return {
      ok: true,
      title: "Toàn hệ thống đã đồng bộ hoàn toàn",
      description:
        "Dữ liệu tại Quận 1, Quận 7 và Thủ Đức đều khớp với Trụ sở chính.",
    }
  }

  return {
    ok: true,
    title: `Có dữ liệu đang chờ đồng bộ tại: ${pendingBranches.join(", ")}`,
    description:
      "Kiểm tra chi tiết từng hạng mục trong bảng đối chiếu bên dưới.",
  }
}

export async function triggerMergeAgentJobAction(branch?: BranchCode): Promise<{
  ok: boolean
  title: string
  description: string
}> {
  try {
    const pool = await withTimeout(getTongPool(), 3500, "Trụ sở chính")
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
        title: "Không thể kích hoạt đồng bộ thủ công",
        description:
          "Hệ thống vẫn đang chạy đồng bộ tự động định kỳ theo cấu hình máy chủ.",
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
      title: `Đã gửi lệnh đồng bộ cho ${matched.length} tiến trình`,
      description: "Dữ liệu giữa các chi nhánh đang được cập nhật.",
    }
  } catch {
    return {
      ok: false,
      title: "Chưa được cấp quyền kích hoạt đồng bộ thủ công",
      description:
        "Hệ thống vẫn tự động đồng bộ định kỳ. Bạn có thể bấm Đối chiếu toàn hệ thống để kiểm tra trạng thái mới nhất.",
    }
  }
}
