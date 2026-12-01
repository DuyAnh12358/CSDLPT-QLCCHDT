export type BranchCode = "Q1" | "Q7" | "TD"

export interface BranchAccentTheme {
  solidBg: string
  solidButton: string
  solidBadge: string
  softBadge: string
  text: string
  heroBorder: string
  checkbox: string
  chartBar: string
  dotColor: string
}

export interface BranchSiteConfig {
  code: BranchCode
  slug: "q1" | "q7" | "td"
  basePath: "/q1" | "/q7" | "/td"
  shortName: string
  title: string
  sidebarTitle: string
  breadcrumb: string
  subscriberServer: string
  subscriberLikePatterns: string[]
  databaseLabel: string
  envKey: "ConnectionStrings__Q1" | "ConnectionStrings__Q7" | "ConnectionStrings__TD"
  otherBranchesLabel: string
  prefixes: {
    hd: string
    pc: string
    bh: string
    kh: string
    nv: string
  }
  accent: BranchAccentTheme
}

export const BRANCH_CONFIGS: Record<BranchCode, BranchSiteConfig> = {
  Q1: {
    code: "Q1",
    slug: "q1",
    basePath: "/q1",
    shortName: "Quận 1",
    title: "Store A - Quận 1",
    sidebarTitle: "CellphoneX • Quận 1 (Q1)",
    breadcrumb: "Chi nhánh Quận 1 /",
    subscriberServer: "DESKTOP-5OTNM97\\N_DEV",
    subscriberLikePatterns: ["%5OTNM97%", "%N_DEV%"],
    databaseLabel: "QLCHDT",
    envKey: "ConnectionStrings__Q1",
    otherBranchesLabel: "Q7 / TD",
    prefixes: {
      hd: "Q1HD",
      pc: "Q1PC",
      bh: "Q1BH",
      kh: "Q1KH",
      nv: "Q1NV",
    },
    accent: {
      solidBg: "bg-red-600 text-white",
      solidButton: "bg-red-600 text-white hover:bg-red-700",
      solidBadge: "bg-red-600 text-white hover:bg-red-600",
      softBadge:
        "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400",
      text: "text-red-600 dark:text-red-400",
      heroBorder: "border-red-500/25 bg-gradient-to-r from-red-500/[0.04] to-card",
      checkbox: "accent-red-600",
      chartBar: "bg-red-600",
      dotColor: "bg-red-500",
    },
  },
  Q7: {
    code: "Q7",
    slug: "q7",
    basePath: "/q7",
    shortName: "Quận 7",
    title: "Store B - Quận 7",
    sidebarTitle: "CellphoneX • Quận 7 (Q7)",
    breadcrumb: "Chi nhánh Quận 7 /",
    subscriberServer: "DESKTOP-ART0RQC",
    subscriberLikePatterns: ["%ART0RQC%"],
    databaseLabel: "QLCHDT",
    envKey: "ConnectionStrings__Q7",
    otherBranchesLabel: "Q1 / TD",
    prefixes: {
      hd: "Q7HD",
      pc: "Q7PC",
      bh: "Q7BH",
      kh: "Q7KH",
      nv: "Q7NV",
    },
    accent: {
      solidBg: "bg-blue-600 text-white",
      solidButton: "bg-blue-600 text-white hover:bg-blue-700",
      solidBadge: "bg-blue-600 text-white hover:bg-blue-600",
      softBadge:
        "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-400",
      text: "text-blue-600 dark:text-blue-400",
      heroBorder:
        "border-blue-500/25 bg-gradient-to-r from-blue-500/[0.04] to-card",
      checkbox: "accent-blue-600",
      chartBar: "bg-blue-600",
      dotColor: "bg-blue-500",
    },
  },
  TD: {
    code: "TD",
    slug: "td",
    basePath: "/td",
    shortName: "Thủ Đức",
    title: "Store C - Thủ Đức",
    sidebarTitle: "CellphoneX • Thủ Đức (TD)",
    breadcrumb: "Chi nhánh Thủ Đức /",
    subscriberServer: "DAILOI",
    subscriberLikePatterns: ["%DAILOI%"],
    databaseLabel: "QLCHDT",
    envKey: "ConnectionStrings__TD",
    otherBranchesLabel: "Q1 / Q7",
    prefixes: {
      hd: "TDHD",
      pc: "TDPC",
      bh: "TDBH",
      kh: "TDKH",
      nv: "TDNV",
    },
    accent: {
      solidBg: "bg-emerald-600 text-white",
      solidButton: "bg-emerald-600 text-white hover:bg-emerald-700",
      solidBadge: "bg-emerald-600 text-white hover:bg-emerald-600",
      softBadge:
        "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
      text: "text-emerald-600 dark:text-emerald-400",
      heroBorder:
        "border-emerald-500/25 bg-gradient-to-r from-emerald-500/[0.04] to-card",
      checkbox: "accent-emerald-600",
      chartBar: "bg-emerald-600",
      dotColor: "bg-emerald-500",
    },
  },
}

export function getBranchConfig(branch: BranchCode): BranchSiteConfig {
  return BRANCH_CONFIGS[branch]
}

export function detectBranchFromPath(pathname: string): BranchCode | null {
  if (pathname.startsWith("/q1")) return "Q1"
  if (pathname.startsWith("/q7")) return "Q7"
  if (pathname.startsWith("/td")) return "TD"
  return null
}
