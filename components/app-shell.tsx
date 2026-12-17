"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import {
  LayoutDashboardIcon,
  SmartphoneIcon,
  Building2Icon,
  UsersIcon,
  PackageCheckIcon,
  ReceiptTextIcon,
  NetworkIcon,
  ServerIcon,
  ChevronDownIcon,
  MenuIcon,
  RefreshCwIcon,
  SunIcon,
  MoonIcon,
  StoreIcon,
  ShoppingCartIcon,
  WrenchIcon,
  ArrowLeftRightIcon,
  CheckCircle2Icon,
  ShieldIcon,
  WifiOffIcon,
} from "lucide-react"
import {
  BRANCH_CONFIGS,
  detectBranchFromPath,
  type BranchCode,
} from "@/lib/branch-config"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useNotify } from "@/components/notify-provider"
import { ROLE_CONFIGS, useRole } from "@/components/role-provider"
import { useSiteHealth } from "@/components/site-health-provider"
import type { AppRoleId } from "@/lib/types"

interface NavItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  badge?: string
}

interface NavGroup {
  title: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Tổng quan",
    items: [
      {
        href: "/",
        label: "Tổng quan toàn chuỗi",
        icon: LayoutDashboardIcon,
      },
    ],
  },
  {
    title: "Danh mục & Khách hàng",
    items: [
      {
        href: "/san-pham",
        label: "Sản phẩm & Bảo hành",
        icon: SmartphoneIcon,
      },
      {
        href: "/chi-nhanh",
        label: "Chi nhánh & Nhân sự",
        icon: Building2Icon,
      },
      {
        href: "/khach-hang",
        label: "Khách hàng",
        icon: UsersIcon,
      },
    ],
  },
  {
    title: "Kho & Giao dịch",
    items: [
      {
        href: "/ton-kho-imei",
        label: "Tồn kho, IMEI & Điều chuyển",
        icon: PackageCheckIcon,
      },
      {
        href: "/hoa-don-bao-hanh",
        label: "Hóa đơn & Bảo hành",
        icon: ReceiptTextIcon,
      },
    ],
  },
  {
    title: "Hệ thống",
    items: [
      {
        href: "/phan-tan-dong-bo",
        label: "Trạng thái & Đồng bộ",
        icon: NetworkIcon,
      },
    ],
  },
]

function getBranchNavGroups(branch: BranchCode): NavGroup[] {
  const cfg = BRANCH_CONFIGS[branch]
  const base = cfg.basePath
  return [
    {
      title: `Chi nhánh ${cfg.shortName}`,
      items: [
        {
          href: base,
          label: "Tổng quan chi nhánh",
          icon: LayoutDashboardIcon,
        },
      ],
    },
    {
      title: "Nghiệp vụ cửa hàng",
      items: [
        {
          href: `${base}/ban-hang`,
          label: "Bán hàng (POS) & Hóa đơn",
          icon: ShoppingCartIcon,
        },
        {
          href: `${base}/kho-imei`,
          label: "Kho, IMEI & Điều chuyển",
          icon: PackageCheckIcon,
        },
        {
          href: `${base}/bao-hanh`,
          label: "Bảo hành & Tra cứu",
          icon: WrenchIcon,
        },
        {
          href: `${base}/khach-hang-nhan-su`,
          label: "Khách hàng & Nhân sự",
          icon: UsersIcon,
        },
      ],
    },
    {
      title: "Hệ thống",
      items: [
        {
          href: `${base}/dong-bo`,
          label: "Đồng bộ dữ liệu",
          icon: ArrowLeftRightIcon,
        },
      ],
    },
  ]
}

const CHILD_SITES = [
  {
    code: "Q1" as const,
    name: "Chi nhánh Quận 1",
    subtitle: "Cửa hàng Quận 1",
    href: "/q1",
  },
  {
    code: "Q7" as const,
    name: "Chi nhánh Quận 7",
    subtitle: "Cửa hàng Quận 7",
    href: "/q7",
  },
  {
    code: "TD" as const,
    name: "Chi nhánh Thủ Đức",
    subtitle: "Cửa hàng Thủ Đức",
    href: "/td",
  },
]

function SidebarNavigation({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const router = useRouter()
  const { health: liveHealth } = useSiteHealth()
  const activeBranch = detectBranchFromPath(pathname)
  const branchCfg = activeBranch ? BRANCH_CONFIGS[activeBranch] : null
  const groups = activeBranch ? getBranchNavGroups(activeBranch) : NAV_GROUPS

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Brand + Branch Selector */}
      <div className="border-b border-sidebar-border p-3">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                className="flex w-full items-center gap-2.5 rounded-xl border border-sidebar-border bg-background/80 p-2.5 text-left transition-colors hover:bg-sidebar-accent"
              />
            }
          >
            <div
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-lg shadow-xs",
                branchCfg
                  ? branchCfg.accent.solidBg
                  : "bg-primary text-primary-foreground"
              )}
            >
              {branchCfg ? (
                <StoreIcon className="size-4" />
              ) : (
                <ServerIcon className="size-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-semibold">
                  {branchCfg
                    ? `CellphoneX • ${branchCfg.shortName}`
                    : "CellphoneX"}
                </span>
              </div>
              <p className="truncate text-[11px] text-muted-foreground">
                {branchCfg ? `Chi nhánh ${branchCfg.code}` : "Trụ sở chính"}
              </p>
            </div>
            <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-72" align="start">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Quản trị trung tâm</DropdownMenuLabel>
              <DropdownMenuItem
                className="gap-2 py-2"
                onClick={() => {
                  onNavigate?.()
                  router.push("/")
                }}
              >
                <ServerIcon className="size-4 text-primary" />
                <div className="flex-1">
                  <p className="text-xs font-medium">Trụ sở chính</p>
                  <p className="text-[11px] text-muted-foreground">
                    Báo cáo tổng hợp & quản trị danh mục
                  </p>
                </div>
                {!activeBranch ? (
                  <Badge variant="default">Đang mở</Badge>
                ) : liveHealth.loaded ? (
                  liveHealth.tong?.connected ? (
                    <Badge
                      variant="outline"
                      className="gap-1 border-emerald-500/40 text-[10px] text-emerald-700 dark:text-emerald-400"
                    >
                      <CheckCircle2Icon className="size-2.5" />
                      Online
                    </Badge>
                  ) : (
                    <Badge variant="destructive" className="gap-1 text-[10px]">
                      <WifiOffIcon className="size-2.5" />
                      Offline
                    </Badge>
                  )
                ) : (
                  <Badge variant="outline" className="text-[10px]">
                    Chuyển
                  </Badge>
                )}
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Chi nhánh cửa hàng</DropdownMenuLabel>
              {CHILD_SITES.map((site) => {
                const isCurrent = activeBranch === site.code
                const siteTheme = BRANCH_CONFIGS[site.code].accent
                const siteHealth = liveHealth.branches[site.code]

                return (
                  <DropdownMenuItem
                    key={site.code}
                    className="gap-2 py-2"
                    onClick={() => {
                      onNavigate?.()
                      router.push(site.href)
                    }}
                  >
                    <StoreIcon className={cn("size-4", siteTheme.text)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{site.name}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {site.subtitle}
                      </p>
                    </div>
                    {isCurrent ? (
                      <Badge className={siteTheme.solidBadge}>Đang mở</Badge>
                    ) : !liveHealth.loaded || !siteHealth ? (
                      <Badge variant="outline" className="text-[10px]">
                        ...
                      </Badge>
                    ) : siteHealth.connected ? (
                      <Badge
                        variant="outline"
                        className={cn("gap-1 text-[10px]", siteTheme.softBadge)}
                      >
                        <CheckCircle2Icon className="size-2.5" />
                        Online
                      </Badge>
                    ) : (
                      <Badge variant="destructive" className="gap-1 text-[10px]">
                        <WifiOffIcon className="size-2.5" />
                        Offline
                      </Badge>
                    )}
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="px-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isRoot =
                  item.href === "/" ||
                  item.href === "/td" ||
                  item.href === "/q1" ||
                  item.href === "/q7"
                const isActive = isRoot
                  ? pathname === item.href
                  : pathname.startsWith(item.href)
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? branchCfg
                          ? `${branchCfg.accent.solidBg} shadow-xs`
                          : "bg-primary text-primary-foreground shadow-xs"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge && (
                      <span
                        className={cn(
                          "rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                          isActive
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Quick branch switcher */}
      <div className="space-y-2 border-t border-sidebar-border p-3">
        <div className="grid grid-cols-4 gap-1">
          <Button
            variant={!activeBranch ? "default" : "outline"}
            size="xs"
            className="px-1 text-[11px]"
            render={<Link href="/" onClick={onNavigate} />}
            nativeButton={false}
          >
            Trụ sở
          </Button>
          <Button
            variant={activeBranch === "Q1" ? "default" : "outline"}
            size="xs"
            className={cn(
              "px-1 text-[11px]",
              activeBranch === "Q1"
                ? BRANCH_CONFIGS.Q1.accent.solidButton
                : "border-red-500/30 text-red-600 hover:bg-red-500/10 dark:text-red-400"
            )}
            render={<Link href="/q1" onClick={onNavigate} />}
            nativeButton={false}
          >
            Q1
          </Button>
          <Button
            variant={activeBranch === "Q7" ? "default" : "outline"}
            size="xs"
            className={cn(
              "px-1 text-[11px]",
              activeBranch === "Q7"
                ? BRANCH_CONFIGS.Q7.accent.solidButton
                : "border-blue-500/30 text-blue-600 hover:bg-blue-500/10 dark:text-blue-400"
            )}
            render={<Link href="/q7" onClick={onNavigate} />}
            nativeButton={false}
          >
            Q7
          </Button>
          <Button
            variant={activeBranch === "TD" ? "default" : "outline"}
            size="xs"
            className={cn(
              "px-1 text-[11px]",
              activeBranch === "TD"
                ? BRANCH_CONFIGS.TD.accent.solidButton
                : "border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
            )}
            render={<Link href="/td" onClick={onNavigate} />}
            nativeButton={false}
          >
            TD
          </Button>
        </div>

        <div className="rounded-xl border bg-muted/40 p-2.5 text-xs">
          <div className="flex items-center justify-between font-medium">
            <span>CellphoneX Internal</span>
            <Badge
              variant={branchCfg ? "outline" : "secondary"}
              className={branchCfg ? branchCfg.accent.softBadge : ""}
            >
              {branchCfg ? branchCfg.code : "HQ"}
            </Badge>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            {branchCfg
              ? `Đang làm việc tại Chi nhánh ${branchCfg.shortName}.`
              : "Hệ thống quản trị vận hành chuỗi cửa hàng CellphoneX."}
          </p>
        </div>
      </div>
    </div>
  )
}

export function AppShell({
  children,
  statusSlot,
}: {
  children: React.ReactNode
  statusSlot: React.ReactNode
}) {
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [isRefreshing, startTransition] = React.useTransition()
  const router = useRouter()
  const pathname = usePathname()
  const { resolvedTheme, setTheme } = useTheme()
  const { notify } = useNotify()
  const { role, meta: roleMeta, setRole } = useRole()

  const activeBranch = detectBranchFromPath(pathname)
  const branchCfg = activeBranch ? BRANCH_CONFIGS[activeBranch] : null
  const navGroups = activeBranch ? getBranchNavGroups(activeBranch) : NAV_GROUPS
  const activeItem =
    navGroups.flatMap((g) => g.items).find((i) => {
      const isRoot =
        i.href === "/" ||
        i.href === "/td" ||
        i.href === "/q1" ||
        i.href === "/q7"
      return isRoot ? pathname === i.href : pathname.startsWith(i.href)
    }) || navGroups[0].items[0]

  return (
    <div className="flex min-h-svh w-full bg-muted/20">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-svh w-68 shrink-0 border-r bg-sidebar lg:block">
        <SidebarNavigation />
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-background/85 px-4 backdrop-blur-md lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    className="lg:hidden"
                  />
                }
              >
                <MenuIcon className="size-4" />
                <span className="sr-only">Mở menu</span>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-72 p-0"
                showCloseButton={false}
              >
                <SheetHeader className="sr-only">
                  <SheetTitle>Menu điều hướng CellphoneX</SheetTitle>
                </SheetHeader>
                <SidebarNavigation onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "hidden text-xs sm:inline",
                    branchCfg ? branchCfg.accent.text : "text-muted-foreground"
                  )}
                >
                  {branchCfg ? branchCfg.breadcrumb : "Trụ sở chính /"}
                </span>
                <h1 className="truncate text-sm font-semibold">
                  {activeItem.label}
                </h1>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Role Switcher */}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1.5 px-2.5 text-xs"
                    title="Chuyển vai trò làm việc"
                  />
                }
              >
                <ShieldIcon className="size-3.5 text-primary" />
                <span className="hidden md:inline">{roleMeta.shortLabel}</span>
                <ChevronDownIcon className="size-3 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-72" align="end">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Vai trò làm việc</DropdownMenuLabel>
                  {(Object.keys(ROLE_CONFIGS) as AppRoleId[]).map((id) => {
                    const cfg = ROLE_CONFIGS[id]
                    const isCurrent = role === id
                    return (
                      <DropdownMenuItem
                        key={id}
                        className="flex-col items-start gap-0.5 py-2"
                        onClick={() => {
                          setRole(id)
                          notify({
                            title: `Đã chuyển vai trò: ${cfg.label}`,
                            description: cfg.description,
                            variant: "info",
                          })
                        }}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-xs font-semibold">
                            {cfg.label}
                          </span>
                          {isCurrent ? (
                            <Badge variant="default" className="text-[10px]">
                              Đang dùng
                            </Badge>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">
                              {cfg.scope}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] leading-snug text-muted-foreground">
                          {cfg.description}
                        </span>
                      </DropdownMenuItem>
                    )
                  })}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            {statusSlot}
            <Button
              variant="outline"
              size="icon-sm"
              title="Làm mới dữ liệu"
              disabled={isRefreshing}
              onClick={() => {
                startTransition(() => {
                  router.refresh()
                })
                notify({
                  title: "Đã làm mới dữ liệu",
                  description: branchCfg
                    ? `Đã cập nhật dữ liệu mới nhất tại Chi nhánh ${branchCfg.shortName}.`
                    : "Đã cập nhật dữ liệu mới nhất toàn hệ thống.",
                  variant: "success",
                })
              }}
            >
              <RefreshCwIcon
                className={cn("size-3.5", isRefreshing && "animate-spin")}
              />
              <span className="sr-only">Làm mới</span>
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              title="Đổi giao diện Sáng / Tối"
              onClick={() => {
                const nextTheme = resolvedTheme === "dark" ? "light" : "dark"
                setTheme(nextTheme)
                notify({
                  title:
                    nextTheme === "dark"
                      ? "Đã bật giao diện Tối"
                      : "Đã bật giao diện Sáng",
                  variant: "info",
                })
              }}
            >
              <SunIcon className="size-3.5 scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
              <MoonIcon className="absolute size-3.5 scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
              <span className="sr-only">Đổi theme</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  )
}
