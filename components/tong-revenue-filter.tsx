"use client"

import * as React from "react"
import { CalendarIcon, RefreshCwIcon } from "lucide-react"
import { formatVND } from "@/lib/format"
import { queryTongRevenueByRangeAction } from "@/app/actions/distributed-query-actions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export function TongRevenueFilterCard() {
  const [tuNgay, setTuNgay] = React.useState("2026-01-01")
  const [denNgay, setDenNgay] = React.useState("2026-12-31")
  const [isPending, startTransition] = React.useTransition()
  const [data, setData] = React.useState<{
    tuNgay: string
    denNgay: string
    rows: {
      MaCN: string
      TenCN: string
      SoHoaDon: number
      SoMayBan: number
      DoanhThu: number
    }[]
    tongHoaDon: number
    tongMayBan: number
    tongDoanhThu: number
    error?: string
  } | null>(null)

  function handleRun(from = tuNgay, to = denNgay) {
    startTransition(async () => {
      const res = await queryTongRevenueByRangeAction(from, to)
      setData(res)
    })
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarIcon className="size-4 text-primary" />
              Thống kê Doanh thu theo Kỳ
            </CardTitle>
            <CardDescription>
              Lọc doanh thu và sản lượng bán ra của các chi nhánh theo khoảng
              thời gian.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={tuNgay}
              onChange={(e) => setTuNgay(e.target.value)}
              className="h-8 w-36 font-mono text-xs"
            />
            <span className="text-xs text-muted-foreground">→</span>
            <Input
              type="date"
              value={denNgay}
              onChange={(e) => setDenNgay(e.target.value)}
              className="h-8 w-36 font-mono text-xs"
            />
            <Button
              size="sm"
              variant="outline"
              disabled={isPending}
              onClick={() => handleRun()}
            >
              <RefreshCwIcon
                className={isPending ? "size-3.5 animate-spin" : "size-3.5"}
              />
              Thống kê kỳ
            </Button>
          </div>
        </div>
      </CardHeader>
      {data && (
        <CardContent>
          {data.error ? (
            <p className="text-xs text-destructive">{data.error}</p>
          ) : (
            <div className="rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Chi nhánh</TableHead>
                    <TableHead className="text-right">Số hóa đơn</TableHead>
                    <TableHead className="text-right">Số máy bán</TableHead>
                    <TableHead className="text-right">Doanh thu</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rows.map((r) => (
                    <TableRow key={r.MaCN}>
                      <TableCell>
                        <Badge variant="outline" className="mr-2 font-mono">
                          {r.MaCN}
                        </Badge>
                        <span className="text-sm font-medium">{r.TenCN}</span>
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {r.SoHoaDon}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {r.SoMayBan}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold">
                        {formatVND(r.DoanhThu)}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-muted/40 font-semibold">
                    <TableCell>
                      Tổng chuỗi ({data.tuNgay} → {data.denNgay})
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {data.tongHoaDon}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {data.tongMayBan}
                    </TableCell>
                    <TableCell className="text-right font-mono text-base text-primary">
                      {formatVND(data.tongDoanhThu)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}
