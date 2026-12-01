export interface ChiNhanh {
  MaCN: string
  TenCN: string
  DiaChi: string
  SoDienThoai: string | null
  SoNhanVien?: number
  TongTonKho?: number
  SoHoaDon?: number
  DoanhThu?: number
}

export interface SanPham {
  MaSP: string
  TenSP: string
  HangSX: string
  DungLuong: string | null
  MauSac: string | null
  GiaBan: number
  ThoiHanBH: number
  TongTonKho?: number
  SoIMEITrongKho?: number
  SoIMEIDaBan?: number
}

export interface NhanVien {
  MaNV: string
  HoTen: string
  ChucVu: string
  MaCN: string
  TenCN?: string
}

export interface KhachHang {
  MaKH: string
  HoTen: string
  SoDienThoai: string
  DiaChi: string | null
  MaCN_Tao: string
  TenCN_Tao?: string
  NgayTao: string
  SoHoaDon?: number
  TongChiTieu?: number
}

export interface TonKhoItem {
  MaCN: string
  TenCN: string
  MaSP: string
  TenSP: string
  HangSX: string
  DungLuong: string | null
  MauSac: string | null
  GiaBan: number
  SoLuong: number
}

export interface DienThoaiIMEI {
  IMEI: string
  MaSP: string
  TenSP: string
  HangSX: string
  DungLuong: string | null
  MauSac: string | null
  GiaBan: number
  ThoiHanBH: number
  MaCN: string
  TenCN: string
  TrangThai: string
  NgayNhap: string
  MaHD?: string | null
  MaCN_Ban?: string | null
  NgayBan?: string | null
  SoLanBaoHanh?: number
}

export interface HoaDonSummary {
  MaHD: string
  MaCN: string
  TenCN: string
  MaKH: string
  TenKH: string
  SoDienThoaiKH: string
  MaNV: string
  TenNV: string
  NgayLap: string
  SoLuongMay: number
  TongTien: number
  ChiTiet?: ChiTietHoaDonItem[]
}

export interface ChiTietHoaDonItem {
  MaHD: string
  IMEI: string
  MaSP: string
  TenSP: string
  HangSX: string
  MauSac: string | null
  DungLuong: string | null
  DonGia: number
}

export interface PhieuBaoHanhItem {
  MaPBH: string
  IMEI: string
  MaSP: string
  TenSP: string
  MaCN_TiepNhan: string
  TenCN_TiepNhan: string
  MaNV_TiepNhan: string
  TenNV_TiepNhan: string
  NgayNhan: string
  MoTaLoi: string
  TrangThai: string
  NgayTra: string | null
  // Cross-branch origin lookup
  MaHD_Goc: string | null
  MaCN_MuaGoc: string | null
  TenCN_MuaGoc: string | null
  NgayMuaGoc: string | null
  TenKH: string | null
}

export interface PhieuChuyenItem {
  MaPC: string
  MaCN_Di: string
  TenCN_Di: string
  MaCN_Den: string
  TenCN_Den: string
  MaNV: string
  TenNV: string
  NgayChuyen: string
  SoLuongIMEI: number
  DanhSachIMEI?: {
    IMEI: string
    MaSP: string
    TenSP: string
  }[]
}

export interface DoanhThuChiNhanh {
  MaCN: string
  TenCN: string
  DiaChi: string
  SoHoaDon: number
  SoMayBan: number
  DoanhThu: number
  TongTonKho: number
  SoNhanVien: number
}

export interface MergePublicationInfo {
  pubName: string
  pubId: string
  publisher: string
  publisherDb: string
  distributor: string
  description: string | null
  status: number
  snapshotReady: number
  retention: number
  conflictRetention: number
  articles: {
    articleName: string
    filterClause: string | null
  }[]
  joinFilters: {
    filterName: string
    articleName: string
    joinArticleName: string
    joinFilterClause: string
  }[]
  subscriptions: {
    subscriberServer: string
    subscriberDb: string
    status: number
    lastSyncDate: string | null
    lastSyncStatus: number | null
    lastSyncSummary: string | null
  }[]
}
