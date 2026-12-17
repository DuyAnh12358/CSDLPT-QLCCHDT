"use client"

import * as React from "react"
import type { BranchCode } from "@/lib/branch-config"
import type { ConnectionHealth } from "@/lib/queries"

export interface SiteHealthState {
  loaded: boolean
  tong: ConnectionHealth | null
  branches: Partial<Record<BranchCode, ConnectionHealth>>
}

interface SiteHealthContextValue {
  health: SiteHealthState
  setHealth: (
    tong: ConnectionHealth,
    branches: Record<BranchCode, ConnectionHealth>
  ) => void
}

const SiteHealthContext = React.createContext<SiteHealthContextValue>({
  health: { loaded: false, tong: null, branches: {} },
  setHealth: () => {},
})

export function SiteHealthProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [health, setHealthState] = React.useState<SiteHealthState>({
    loaded: false,
    tong: null,
    branches: {},
  })

  const setHealth = React.useCallback(
    (
      tong: ConnectionHealth,
      branches: Record<BranchCode, ConnectionHealth>
    ) => {
      setHealthState({ loaded: true, tong, branches })
    },
    []
  )

  const value = React.useMemo(
    () => ({ health, setHealth }),
    [health, setHealth]
  )

  return (
    <SiteHealthContext.Provider value={value}>
      {children}
    </SiteHealthContext.Provider>
  )
}

export function useSiteHealth(): SiteHealthContextValue {
  return React.useContext(SiteHealthContext)
}
