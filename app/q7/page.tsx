import {
  getBranchConnectionHealth,
  getBranchDashboardData,
} from "@/lib/branch-queries"
import { BranchDashboardView } from "@/components/branch/branch-dashboard-view"

export const dynamic = "force-dynamic"

export default async function Q7OverviewPage() {
  const [data, health] = await Promise.all([
    getBranchDashboardData("Q7"),
    getBranchConnectionHealth("Q7"),
  ])

  return (
    <BranchDashboardView
      branch="Q7"
      health={health}
      branchInfo={data.branch}
      stats={data.stats}
      tonKhoList={data.tonKhoList}
      recentInvoices={data.recentInvoices}
    />
  )
}
