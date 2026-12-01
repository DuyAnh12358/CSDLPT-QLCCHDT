import { getConnectionHealth } from "@/lib/queries"
import { getBranchConnectionHealth } from "@/lib/branch-queries"
import { DbStatusBadgeClient } from "@/components/db-status-badge-client"

export async function DbStatusBadge() {
  const [tongHealth, q1Health, q7Health, tdHealth] = await Promise.all([
    getConnectionHealth(),
    getBranchConnectionHealth("Q1"),
    getBranchConnectionHealth("Q7"),
    getBranchConnectionHealth("TD"),
  ])

  return (
    <DbStatusBadgeClient
      tongHealth={tongHealth}
      branchHealths={{
        Q1: q1Health,
        Q7: q7Health,
        TD: tdHealth,
      }}
    />
  )
}
