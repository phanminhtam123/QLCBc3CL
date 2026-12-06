export interface ChiBoInfo {
  name?: string;
  dang?: string;
  bt?: string;
  pbt?: string;
  cu?: string;
  ngay?: string;
  dc?: string;
  sdt?: string;
  gc?: string;
  [key: string]: string | undefined;
}

export interface PartyMember {
  id?: string;
  /** Thứ tự vị trí hiện tại trong danh sách (giữ nguyên thứ tự file gốc) */
  ord?: number;
  /** Thứ tự vị trí gốc khi nạp từ file Excel (dùng để khôi phục sau khi sắp xếp) */
  origOrd?: number;
  /** Họ và tên */
  n: string;
  /** Chức vụ */
  c: string;
  /** Ngày vào Đảng (YYYY-MM-DD) */
  d: string;
  /** Ngày chính thức (YYYY-MM-DD, tùy chọn) */
  ct?: string;
  /** Số thẻ Đảng (tùy chọn) */
  st?: string;
  /** Ghi chú (tùy chọn) */
  gc?: string;
}

export type TransactionType = 'Thu' | 'Chi';

export interface Transaction {
  id: number;
  docId?: string;
  y: number;
  m: number;
  t: TransactionType;
  c: string;
  a: number;
  d: string;
  n: string;
}

export type DispatchKind = 'Đến' | 'Đi';

export interface Dispatch {
  id: number;
  docId?: string;
  k: DispatchKind;
  s: string;
  d: string;
  p: string;
  q: string;
  n: string;
}

export type VoucherTemplateId =
  | 'nuoc_uong_thang'
  | 'hop_cuoi_nam'
  | 'tien_an'
  | 'danh_sach_tham_hoi'
  | 'phieu_tham_hoi'
  | 'chi_ho_tro'
  | 'danh_sach_thu';

export interface VoucherRowItem {
  name: string;
  role: string;
  visitorName?: string;
  reason?: string;
  amount: number;
  note?: string;
}

export interface VoucherRecord {
  id: string;
  txId: number;
  txType: TransactionType;
  txCategory: string;
  templateId: VoucherTemplateId;
  fileName: string;
  folderPath: string;
  branchName: string;
  title: string;
  location: string;
  voucherDate: string;
  leftSignerTitle: string;
  leftSignerName: string;
  rightSignerTitle: string;
  rightSignerName: string;
  amountColLabel: string;
  detailColLabel: string;
  totalAmount: number;
  rows: VoucherRowItem[];
  createdAtMs: number;
}

export interface ChiBoData {
  info: ChiBoInfo;
  mem: PartyMember[];
  tx: Transaction[];
  cv: Dispatch[];
  open: Record<string, number>;
  vouchers?: VoucherRecord[];
  t?: number;
}

export type TabKey = 'members' | 'info' | 'finance' | 'reports' | 'dispatch' | 'backup';

export type ReportPeriodType = 'month' | 'quarter' | 'year';

export type ImportMode = 'merge' | 'replace' | 'append';

export type ImportRowStatus = 'add' | 'update' | 'unchanged' | 'skip_existing' | 'invalid';

export interface ParsedExcelRow {
  rowIndex: number;
  member: PartyMember;
  errors: string[];
  warnings: string[];
}

export interface DiffPreviewItem {
  key: string;
  rowIndex: number;
  status: ImportRowStatus;
  incoming: PartyMember;
  existing?: PartyMember;
  existingIndex?: number;
  changes: Array<{ field: string; label: string; from: string; to: string }>;
  errors: string[];
  warnings: string[];
  selected: boolean;
}

export const STORAGE_KEY = 'chibo_v1';

export const TX_CATEGORIES: Record<TransactionType, string[]> = {
  Thu: ['Đảng phí', 'Quỹ / Hỗ trợ', 'Khác'],
  Chi: ['Hành chính', 'Nước', 'Ăn', 'Thăm hỏi', 'Khen thưởng', 'Photo', 'Khác'],
};

export const INFO_FIELDS: Array<{ key: keyof ChiBoInfo; label: string; type?: 'date' | 'text'; placeholder?: string }> = [
  { key: 'name', label: 'Tên Chi bộ', placeholder: 'VD: Chi bộ Trường THPT Chi Lăng' },
  { key: 'dang', label: 'Trực thuộc Đảng bộ', placeholder: 'VD: Đảng bộ xã / phường / huyện...' },
  { key: 'bt', label: 'Bí thư', placeholder: 'Họ và tên Bí thư' },
  { key: 'pbt', label: 'Phó Bí thư', placeholder: 'Họ và tên Phó Bí thư' },
  { key: 'cu', label: 'Chi ủy viên', placeholder: 'Danh sách Chi ủy viên' },
  { key: 'ngay', label: 'Ngày thành lập', type: 'date' },
  { key: 'dc', label: 'Địa chỉ / Đơn vị', placeholder: 'Địa chỉ trụ sở hoặc đơn vị công tác' },
  { key: 'sdt', label: 'Điện thoại', placeholder: 'Số điện thoại liên hệ' },
  { key: 'gc', label: 'Ghi chú', placeholder: 'Thông tin bổ sung về Chi bộ' },
];

export const ROLE_SUGGESTIONS = [
  'Bí thư',
  'Phó Bí thư',
  'Chi ủy viên',
  'Đảng viên',
  'Đảng viên dự bị',
];
