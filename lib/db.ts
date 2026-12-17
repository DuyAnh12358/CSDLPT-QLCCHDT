import sql from "mssql"
import { BRANCH_CONFIGS, type BranchCode } from "@/lib/branch-config"

declare global {
  var __mssqlPoolTong: Promise<sql.ConnectionPool> | undefined
  var __mssqlBranchPools:
    | Partial<Record<BranchCode, Promise<sql.ConnectionPool>>>
    | undefined
}

export interface ParsedDbInfo {
  server: string
  port: number
  database: string
  user: string
}

function parseAdoConnectionString(raw: string): {
  config: sql.config
  info: ParsedDbInfo
} {
  const parts = Object.fromEntries(
    raw
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((kv) => {
        const idx = kv.indexOf("=")
        const key = kv.slice(0, idx).trim().toLowerCase()
        const val = kv
          .slice(idx + 1)
          .trim()
          .replace(/^"|"$/g, "")
        return [key, val]
      })
  )

  const serverRaw = (parts["server"] || parts["data source"] || "localhost").replace(
    /^tcp:/i,
    ""
  )
  const [host, portStr] = serverRaw.split(",")
  const port = portStr ? parseInt(portStr, 10) : 1433
  const database = parts["database"] || parts["initial catalog"] || "QLCHDT_TONG"
  const user = parts["user id"] || parts["uid"] || ""
  const password = parts["password"] || parts["pwd"] || ""
  const timeoutSec = parts["connect timeout"]
    ? parseInt(parts["connect timeout"], 10)
    : 15

  const config: sql.config = {
    user,
    password,
    server: host,
    port,
    database,
    connectionTimeout: timeoutSec * 1000,
    requestTimeout: 45000,
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30000,
    },
    options: {
      encrypt: parts["encrypt"]?.toLowerCase() !== "false",
      // SQL Server over LAN/Tailscale typically uses a self-signed certificate
      trustServerCertificate: true,
    },
  }

  return {
    config,
    info: {
      server: `${host}:${port}`,
      port,
      database,
      user,
    },
  }
}

export function getTongDbInfo(): ParsedDbInfo {
  const raw = process.env.ConnectionStrings__Tong || ""
  if (!raw) {
    return {
      server: "Chưa cấu hình",
      port: 1433,
      database: "QLCHDT_TONG",
      user: "N/A",
    }
  }
  return parseAdoConnectionString(raw).info
}

export function getBranchDbInfo(branch: BranchCode): ParsedDbInfo {
  const envKey = BRANCH_CONFIGS[branch].envKey
  const raw = process.env[envKey] || ""
  if (!raw) {
    return {
      server: "Chưa cấu hình",
      port: 1433,
      database: BRANCH_CONFIGS[branch].databaseLabel,
      user: "N/A",
    }
  }
  return parseAdoConnectionString(raw).info
}

export function getTdDbInfo(): ParsedDbInfo {
  return getBranchDbInfo("TD")
}

export async function getTongPool(): Promise<sql.ConnectionPool> {
  const raw = process.env.ConnectionStrings__Tong
  if (!raw) {
    throw new Error(
      "Thiếu biến môi trường ConnectionStrings__Tong trong file .env"
    )
  }

  if (global.__mssqlPoolTong) {
    try {
      const existing = await global.__mssqlPoolTong
      if (existing.connected) {
        return existing
      }
      global.__mssqlPoolTong = undefined
    } catch {
      global.__mssqlPoolTong = undefined
    }
  }

  const { config } = parseAdoConnectionString(raw)
  const connecting = new sql.ConnectionPool(config).connect().catch((err) => {
    global.__mssqlPoolTong = undefined
    throw err
  })
  global.__mssqlPoolTong = connecting
  return connecting
}

export async function getBranchPool(
  branch: BranchCode
): Promise<sql.ConnectionPool> {
  const envKey = BRANCH_CONFIGS[branch].envKey
  const raw = process.env[envKey]
  if (!raw) {
    throw new Error(`Thiếu biến môi trường ${envKey} trong file .env`)
  }

  if (!global.__mssqlBranchPools) {
    global.__mssqlBranchPools = {}
  }

  const existingPromise = global.__mssqlBranchPools[branch]
  if (existingPromise) {
    try {
      const existing = await existingPromise
      if (existing.connected) {
        return existing
      }
      delete global.__mssqlBranchPools[branch]
    } catch {
      delete global.__mssqlBranchPools[branch]
    }
  }

  const { config } = parseAdoConnectionString(raw)
  const connecting = new sql.ConnectionPool(config).connect().catch((err) => {
    if (global.__mssqlBranchPools) {
      delete global.__mssqlBranchPools[branch]
    }
    throw err
  })
  global.__mssqlBranchPools[branch] = connecting
  return connecting
}

export async function getTdPool(): Promise<sql.ConnectionPool> {
  return getBranchPool("TD")
}

export function getSqlErrorNumber(err: unknown): number | undefined {
  const anyErr = err as {
    number?: number
    originalError?: { info?: { number?: number } }
  }
  return anyErr?.number ?? anyErr?.originalError?.info?.number
}

export function isSpUnavailableError(err: unknown): boolean {
  const num = getSqlErrorNumber(err)
  if (num === 229 || num === 230 || num === 2812) return true
  const msg = err instanceof Error ? err.message : String(err ?? "")
  return (
    /EXECUTE permission was denied/i.test(msg) ||
    /Could not find stored procedure/i.test(msg)
  )
}

export function formatSqlError(
  err: unknown,
  _site: "TONG" | BranchCode = "TONG"
): {
  message: string
  code?: number
  isPermissionError: boolean
} {
  void _site
  const anyErr = err as {
    number?: number
    message?: string
    originalError?: { info?: { number?: number; message?: string } }
  }
  const sqlNumber = anyErr?.number ?? anyErr?.originalError?.info?.number
  const rawMsg =
    anyErr?.originalError?.info?.message ||
    anyErr?.message ||
    "Không thể xử lý yêu cầu lúc này. Vui lòng thử lại."

  if (sqlNumber === 229 || sqlNumber === 230) {
    return {
      code: sqlNumber,
      isPermissionError: true,
      message: `Tài khoản hệ thống chưa được cấp quyền thực hiện thao tác này. Vui lòng liên hệ quản trị viên.`,
    }
  }

  if (sqlNumber === 20063 || sqlNumber === 3609) {
    return {
      code: sqlNumber,
      isPermissionError: false,
      message: `Danh mục sản phẩm và chi nhánh chỉ được phép cập nhật tại Trụ sở chính.`,
    }
  }

  if (
    sqlNumber &&
    [50012, 50013, 50015, 50124, 50211, 50214, 50217, 50224].includes(sqlNumber)
  ) {
    return {
      code: sqlNumber,
      isPermissionError: false,
      message: rawMsg,
    }
  }

  if (sqlNumber === 2627 || sqlNumber === 2601) {
    return {
      code: sqlNumber,
      isPermissionError: false,
      message: `Mã định danh hoặc dữ liệu này đã tồn tại trong hệ thống.`,
    }
  }

  if (sqlNumber === 547) {
    return {
      code: sqlNumber,
      isPermissionError: false,
      message: `Không thể thực hiện do dữ liệu đang được liên kết với chứng từ khác.`,
    }
  }

  return {
    code: sqlNumber,
    isPermissionError: false,
    message: rawMsg,
  }
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs = 3500,
  label = "SQL Server"
): Promise<T> {
  // Prevent unhandled rejection if timeout triggers before the pool promise settles
  promise.catch(() => {})
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error(`Quá thời gian kết nối tới ${label} (${timeoutMs}ms)`)),
        timeoutMs
      )
    ),
  ])
}

export { sql }
