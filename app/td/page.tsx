import {
  getBranchConnectionHealth,
  getBranchDashboardData,
} from "@/lib/branch-queries"
import { BranchDashboardView } from "@/components/branch/branch-dashboard-view"

export const dynamic = "force-dynamic"

export default async function TdOverviewPage() {
  const [data, health] = await Promise.all([
    getBranchDashboardData("TD"),
    getBranchConnectionHealth("TD"),
  ])

  return (
    <BranchDashboardView
      branch="TD"
      health={health}
      branchInfo={data.branch}
      stats={data.stats}
      tonKhoList={data.tonKhoList}
      recentInvoices={data.recentInvoices}
    />
  )
}
