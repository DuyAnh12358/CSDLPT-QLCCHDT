import {
  getBranchConnectionHealth,
  getBranchDashboardData,
} from "@/lib/branch-queries"
import { BranchDashboardView } from "@/components/branch/branch-dashboard-view"

export const dynamic = "force-dynamic"

export default async function Q1OverviewPage() {
  const [data, health] = await Promise.all([
    getBranchDashboardData("Q1"),
    getBranchConnectionHealth("Q1"),
  ])

  return (
    <BranchDashboardView
      branch="Q1"
      health={health}
      branchInfo={data.branch}
      stats={data.stats}
      tonKhoList={data.tonKhoList}
      recentInvoices={data.recentInvoices}
    />
  )
}
