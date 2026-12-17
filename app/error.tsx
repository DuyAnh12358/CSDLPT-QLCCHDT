"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { AlertTriangleIcon, RefreshCwIcon } from "lucide-react"
import { BRANCH_CONFIGS, detectBranchFromPath } from "@/lib/branch-config"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const pathname = usePathname()
  const activeBranch = detectBranchFromPath(pathname)
  const branchCfg = activeBranch ? BRANCH_CONFIGS[activeBranch] : null

  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="flex items-center gap-2.5 text-destructive">
            <AlertTriangleIcon className="size-5" />
            <CardTitle>
              {branchCfg
                ? `Không thể kết nối dữ liệu Chi nhánh ${branchCfg.shortName}`
                : "Không thể kết nối hệ thống Trụ sở chính"}
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Hệ thống tạm thời không thể tải dữ liệu. Vui lòng kiểm tra kết nối
            mạng nội bộ hoặc liên hệ bộ phận kỹ thuật, sau đó thử lại.
          </p>
          <div className="rounded-lg border bg-muted/60 p-3 text-xs break-all text-muted-foreground">
            {error.message}
          </div>
          <Button onClick={reset}>
            <RefreshCwIcon className="size-4" />
            Thử kết nối lại
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
