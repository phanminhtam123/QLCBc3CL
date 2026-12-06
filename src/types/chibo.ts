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
  k: DispatchKind;
  s: string;
  d: string;
  p: string;
  q: string;
  n: string;
}

export interface ChiBoData {
  info: ChiBoInfo;
  mem: PartyMember[];
  tx: Transaction[];
  cv: Dispatch[];
  open: Record<string, number>;
  t?: number;
}

export type TabKey = 'members' | 'info' | 'finance' | 'dispatch' | 'backup';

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
