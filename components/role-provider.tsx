"use client"

import * as React from "react"
import type { AppRoleId } from "@/lib/types"

export type RolePermission =
  | "tongManageCatalog"
  | "sell"
  | "createCustomer"
  | "editCustomer"
  | "manageStaff"
  | "manageStock"
  | "transfer"
  | "warranty"
  | "chainStock"
  | "purchaseHistory"
  | "chainRevenue"

export interface RoleMeta {
  id: AppRoleId
  label: string
  shortLabel: string
  scope: string
  description: string
  permissions: Record<RolePermission, boolean>
}

export const ROLE_CONFIGS: Record<AppRoleId, RoleMeta> = {
  admin: {
    id: "admin",
    label: "Quản trị viên",
    shortLabel: "Quản trị viên",
    scope: "Toàn hệ thống",
    description: "Toàn quyền quản lý danh mục, chi nhánh và vận hành hệ thống.",
    permissions: {
      tongManageCatalog: true,
      sell: true,
      createCustomer: true,
      editCustomer: true,
      manageStaff: true,
      manageStock: true,
      transfer: true,
      warranty: true,
      chainStock: true,
      purchaseHistory: true,
      chainRevenue: true,
    },
  },
  manager: {
    id: "manager",
    label: "Cửa hàng trưởng",
    shortLabel: "CH Trưởng",
    scope: "Chi nhánh",
    description:
      "Quản lý bán hàng, kho, điều chuyển hàng, bảo hành, nhân sự và doanh thu.",
    permissions: {
      tongManageCatalog: false,
      sell: true,
      createCustomer: true,
      editCustomer: true,
      manageStaff: true,
      manageStock: true,
      transfer: true,
      warranty: true,
      chainStock: true,
      purchaseHistory: true,
      chainRevenue: true,
    },
  },
  sales: {
    id: "sales",
    label: "Nhân viên bán hàng",
    shortLabel: "Bán hàng",
    scope: "Quầy bán hàng",
    description:
      "Bán hàng tại quầy, tạo mới khách hàng, tra cứu tồn kho và lịch sử mua hàng.",
    permissions: {
      tongManageCatalog: false,
      sell: true,
      createCustomer: true,
      editCustomer: false,
      manageStaff: false,
      manageStock: false,
      transfer: false,
      warranty: false,
      chainStock: true,
      purchaseHistory: true,
      chainRevenue: false,
    },
  },
  tech: {
    id: "tech",
    label: "Nhân viên kỹ thuật",
    shortLabel: "Kỹ thuật BH",
    scope: "Quầy bảo hành",
    description:
      "Tiếp nhận, xử lý phiếu bảo hành, tra cứu tồn kho và lịch sử mua hàng.",
    permissions: {
      tongManageCatalog: false,
      sell: false,
      createCustomer: false,
      editCustomer: false,
      manageStaff: false,
      manageStock: false,
      transfer: false,
      warranty: true,
      chainStock: true,
      purchaseHistory: true,
      chainRevenue: false,
    },
  },
}

interface RoleContextValue {
  role: AppRoleId
  meta: RoleMeta
  setRole: (role: AppRoleId) => void
  can: (perm: RolePermission) => boolean
  deniedReason: (perm: RolePermission) => string
}

const RoleContext = React.createContext<RoleContextValue | null>(null)
const STORAGE_KEY = "cellphonex_active_role"
const roleListeners = new Set<() => void>()

function subscribeRole(callback: () => void) {
  roleListeners.add(callback)
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback()
  }
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage)
  }
  return () => {
    roleListeners.delete(callback)
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage)
    }
  }
}

function getRoleSnapshot(): AppRoleId {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY) as AppRoleId | null
    if (saved && saved in ROLE_CONFIGS) {
      return saved
    }
  } catch {
    // ignore storage errors
  }
  return "admin"
}

function getRoleServerSnapshot(): AppRoleId {
  return "admin"
}

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const role = React.useSyncExternalStore(
    subscribeRole,
    getRoleSnapshot,
    getRoleServerSnapshot
  )

  const setRole = React.useCallback((next: AppRoleId) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // ignore
    }
    roleListeners.forEach((fn) => fn())
  }, [])

  const meta = ROLE_CONFIGS[role]

  const can = React.useCallback(
    (perm: RolePermission) => Boolean(meta.permissions[perm]),
    [meta]
  )

  const deniedReason = React.useCallback(
    (perm: RolePermission) => {
      if (meta.permissions[perm]) return ""
      return `Vai trò ${meta.label} không có quyền thực hiện thao tác này.`
    },
    [meta]
  )

  const value = React.useMemo(
    () => ({ role, meta, setRole, can, deniedReason }),
    [role, meta, setRole, can, deniedReason]
  )

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>
}

export function useRole(): RoleContextValue {
  const ctx = React.useContext(RoleContext)
  if (!ctx) {
    throw new Error("useRole must be used within RoleProvider")
  }
  return ctx
}
