import * as XLSX from 'xlsx';
import {
  ChiBoData,
  DiffPreviewItem,
  INFO_FIELDS,
  ImportMode,
  ParsedExcelRow,
  PartyMember,
} from '../types/chibo';
import {
  cleanSpaces,
  createId,
  formatDateVi,
  normalizeText,
  triggerBlobDownload,
} from './format';

export interface ExcelParseResult {
  sheetNames: string[];
  activeSheet: string;
  headerRowIndex: number; // 0-based index in sheet
  detectedColumns: {
    name?: string;
    role?: string;
    joinDate?: string;
    officialDate?: string;
    cardNo?: string;
    note?: string;
  };
  rows: ParsedExcelRow[];
  error?: string;
}

const COLUMN_ALIASES = {
  name: [
    'ho va ten',
    'ho ten',
    'ten dang vien',
    'ho ten dang vien',
    'dang vien',
    'full name',
    'name',
  ],
  role: ['chuc vu', 'chuc danh', 'vai tro', 'nhiem vu', 'chuc vu dang', 'role'],
  joinDate: [
    'ngay vao dang',
    'ngay ket nap',
    'vao dang',
    'ngay vao',
    'ket nap dang',
    'join date',
  ],
  officialDate: [
    'ngay chinh thuc',
    'chinh thuc',
    'ngay cong nhan chinh thuc',
    'official date',
  ],
  cardNo: [
    'so the dang',
    'so the',
    'ma the',
    'the dang',
    'so ly lich',
    'card number',
  ],
  note: ['ghi chu', 'chu thich', 'note', 'notes', 'mo ta'],
};

function matchColumnField(headerText: string): keyof typeof COLUMN_ALIASES | null {
  const norm = normalizeText(headerText).replace(/[:*()[\].,/-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!norm) return null;

  for (const [field, aliases] of Object.entries(COLUMN_ALIASES) as Array<
    [keyof typeof COLUMN_ALIASES, string[]]
  >) {
    if (aliases.some((alias) => norm === alias)) {
      return field;
    }
  }
  for (const [field, aliases] of Object.entries(COLUMN_ALIASES) as Array<
    [keyof typeof COLUMN_ALIASES, string[]]
  >) {
    if (aliases.some((alias) => norm.includes(alias))) {
      return field;
    }
  }
  return null;
}

/**
 * Parses Excel date serial, Date object, DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, or YYYY-MM-DD into YYYY-MM-DD.
 */
export function parseExcelDate(raw: unknown): { value: string; warning?: string } {
  if (raw === null || raw === undefined || raw === '') {
    return { value: '' };
  }

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return { value: `${y}-${m}-${d}` };
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 1000 && raw < 100000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return {
        value: `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`,
      };
    }
  }

  const str = cleanSpaces(raw);
  if (!str) return { value: '' };

  // ISO format: YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const month = Number(m);
    const day = Number(d);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { value: `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` };
    }
  }

  // Vietnamese format: DD/MM/YYYY or D/M/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const viMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (viMatch) {
    let [, d, m, y] = viMatch;
    if (y.length === 2) {
      const yy = Number(y);
      y = yy >= 40 ? `19${y}` : `20${y}`;
    }
    const month = Number(m);
    const day = Number(d);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { value: `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` };
    }
  }

  return {
    value: '',
    warning: `Không nhận diện được ngày "${str}" (hãy dùng định dạng DD/MM/YYYY)`,
  };
}

/**
 * Generates and downloads the standard Excel template (.xlsx) for updating Party members.
 */
export function downloadMemberTemplate(): void {
  const wb = XLSX.utils.book_new();

  const templateRows: Array<Array<string | number>> = [
    ['STT', 'Họ và tên', 'Chức vụ', 'Ngày vào Đảng', 'Ngày chính thức', 'Số thẻ Đảng', 'Ghi chú'],
    [1, 'Nguyễn Văn An', 'Bí thư', '19/05/2015', '19/05/2016', '21045891', 'Chi ủy khóa 2025-2027'],
    [2, 'Trần Thị Bình', 'Phó Bí thư', '03/02/2017', '03/02/2018', '21056732', 'Phụ trách công tác kiểm tra'],
    [3, 'Lê Minh Cường', 'Đảng viên', '02/09/2020', '02/09/2021', '21088914', ''],
  ];

  const ws = XLSX.utils.aoa_to_sheet(templateRows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 20 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Danh sách đảng viên');

  const guideRows = [
    ['HƯỚNG DẪN NHẬP DANH SÁCH ĐẢNG VIÊN TỪ FILE EXCEL MẪU'],
    [''],
    ['Cột', 'Bắt buộc', 'Định dạng / Quy ước', 'Ví dụ'],
    ['STT', 'Không', 'Số thứ tự (phần mềm tự bỏ qua khi nhập)', '1, 2, 3'],
    ['Họ và tên', 'Bắt buộc', 'Ghi đầy đủ họ và tên có dấu', 'Nguyễn Văn An'],
    ['Chức vụ', 'Không', 'Bí thư, Phó Bí thư, Chi ủy viên, Đảng viên, Đảng viên dự bị...', 'Bí thư'],
    ['Ngày vào Đảng', 'Không', 'DD/MM/YYYY hoặc YYYY-MM-DD hoặc ô kiểu Ngày của Excel', '19/05/2015'],
    ['Ngày chính thức', 'Không', 'DD/MM/YYYY hoặc để trống nếu là Đảng viên dự bị', '19/05/2016'],
    ['Số thẻ Đảng', 'Không', 'Dùng để đối chiếu chính xác khi cập nhật lại danh sách', '21045891'],
    ['Ghi chú', 'Không', 'Thông tin bổ sung tùy ý', 'Tổ Đảng 1'],
    [''],
    ['LƯU Ý KHI CẬP NHẬT:'],
    ['1. Bạn có thể xóa 3 dòng ví dụ ở sheet "Danh sách đảng viên" và dán danh sách thực tế vào.'],
    ['2. Chế độ "Cập nhật & thêm mới" sẽ tự đối chiếu theo Số thẻ Đảng (nếu có) hoặc Họ và tên để cập nhật thông tin mới và giữ nguyên đảng viên không có trong file.'],
    ['3. Chế độ "Thay thế toàn bộ" sẽ thay danh sách hiện tại bằng toàn bộ danh sách trong file Excel.'],
  ];

  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 20 }, { wch: 12 }, { wch: 52 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Hướng dẫn');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, 'mau-danh-sach-dang-vien.xlsx');
}

/**
 * Exports current members list in the exact Excel template format for easy offline editing & re-importing.
 */
export function exportMembersExcel(members: PartyMember[], branchName?: string): void {
  const wb = XLSX.utils.book_new();
  const rows: Array<Array<string | number>> = [
    ['STT', 'Họ và tên', 'Chức vụ', 'Ngày vào Đảng', 'Ngày chính thức', 'Số thẻ Đảng', 'Ghi chú'],
    ...members.map((m, i) => [
      i + 1,
      m.n || '',
      m.c || '',
      formatDateVi(m.d),
      formatDateVi(m.ct),
      m.st || '',
      m.gc || '',
    ]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 20 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Danh sách đảng viên');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const slug = branchName
    ? normalizeText(branchName).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    : 'chi-bo';
  triggerBlobDownload(blob, `danh-sach-dang-vien-${slug || 'chi-bo'}.xlsx`);
}

/**
 * Reads an Excel / CSV workbook from an ArrayBuffer and parses Party members.
 */
export function parseMembersWorkbook(
  buffer: ArrayBuffer,
  preferredSheet?: string
): ExcelParseResult {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetNames = wb.SheetNames || [];

  if (sheetNames.length === 0) {
    return {
      sheetNames: [],
      activeSheet: '',
      headerRowIndex: -1,
      detectedColumns: {},
      rows: [],
      error: 'File Excel không có trang tính (sheet) nào.',
    };
  }

  let activeSheet = preferredSheet && sheetNames.includes(preferredSheet) ? preferredSheet : '';
  if (!activeSheet) {
    const preferred = sheetNames.find((name) => {
      const n = normalizeText(name);
      return n.includes('dang vien') || n.includes('danh sach');
    });
    activeSheet = preferred || sheetNames[0];
  }

  const sheet = wb.Sheets[activeSheet];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (matrix.length === 0) {
    return {
      sheetNames,
      activeSheet,
      headerRowIndex: -1,
      detectedColumns: {},
      rows: [],
      error: `Trang tính "${activeSheet}" đang trống.`,
    };
  }

  // Scan the first 12 rows to locate the table header row
  let headerRowIndex = -1;
  let colMap: Partial<Record<keyof typeof COLUMN_ALIASES, number>> = {};
  let detectedColumns: ExcelParseResult['detectedColumns'] = {};

  const maxScan = Math.min(matrix.length, 12);
  for (let r = 0; r < maxScan; r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;

    const currentMap: Partial<Record<keyof typeof COLUMN_ALIASES, number>> = {};
    const currentHeaders: ExcelParseResult['detectedColumns'] = {};

    row.forEach((cell, idx) => {
      const text = cleanSpaces(cell);
      if (!text) return;
      const field = matchColumnField(text);
      if (field && currentMap[field] === undefined) {
        currentMap[field] = idx;
        currentHeaders[field] = text;
      }
    });

    if (currentMap.name !== undefined) {
      headerRowIndex = r;
      colMap = currentMap;
      detectedColumns = currentHeaders;
      break;
    }
  }

  if (headerRowIndex === -1 || colMap.name === undefined) {
    return {
      sheetNames,
      activeSheet,
      headerRowIndex: -1,
      detectedColumns: {},
      rows: [],
      error:
        'Không tìm thấy cột "Họ và tên" hoặc "Họ tên" trong 12 dòng đầu của trang tính. Hãy kiểm tra lại đúng sheet hoặc tải file Excel mẫu.',
    };
  }

  const parsedRows: ParsedExcelRow[] = [];

  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;

    // Check if the entire row is empty
    const hasAnyValue = row.some((cell) => cleanSpaces(cell) !== '');
    if (!hasAnyValue) continue;

    const rawName = colMap.name !== undefined ? cleanSpaces(row[colMap.name]) : '';
    const rawRole = colMap.role !== undefined ? cleanSpaces(row[colMap.role]) : '';
    const rawJoinDate = colMap.joinDate !== undefined ? row[colMap.joinDate] : '';
    const rawOfficialDate = colMap.officialDate !== undefined ? row[colMap.officialDate] : '';
    const rawCardNo = colMap.cardNo !== undefined ? cleanSpaces(row[colMap.cardNo]) : '';
    const rawNote = colMap.note !== undefined ? cleanSpaces(row[colMap.note]) : '';

    // Skip footer/total rows that have no actual member info
    const normName = normalizeText(rawName);
    if (
      !rawName &&
      !rawRole &&
      !cleanSpaces(rawJoinDate) &&
      !rawCardNo
    ) {
      continue;
    }
    if (
      (normName.startsWith('tong cong') ||
        normName.startsWith('tong so') ||
        normName.startsWith('nguoi lap')) &&
      !rawCardNo &&
      !cleanSpaces(rawJoinDate)
    ) {
      continue;
    }

    const errors: string[] = [];
    const warnings: string[] = [];

    if (!rawName) {
      errors.push('Thiếu Họ và tên');
    }

    const joinParsed = parseExcelDate(rawJoinDate);
    if (joinParsed.warning) {
      warnings.push(`Ngày vào Đảng: ${joinParsed.warning}`);
    }

    const officialParsed = parseExcelDate(rawOfficialDate);
    if (officialParsed.warning) {
      warnings.push(`Ngày chính thức: ${officialParsed.warning}`);
    }

    const fileOrderIdx = parsedRows.length;
    parsedRows.push({
      rowIndex: r + 1, // 1-based Excel row number
      member: {
        id: createId(),
        ord: fileOrderIdx,
        origOrd: fileOrderIdx,
        n: rawName,
        c: rawRole || 'Đảng viên',
        d: joinParsed.value,
        ct: officialParsed.value,
        st: rawCardNo,
        gc: rawNote,
      },
      errors,
      warnings,
    });
  }

  return {
    sheetNames,
    activeSheet,
    headerRowIndex,
    detectedColumns,
    rows: parsedRows,
  };
}

function findMatchingExistingIndex(
  existing: PartyMember[],
  incoming: PartyMember
): number {
  const incomingCard = normalizeText(incoming.st);
  if (incomingCard) {
    const byCard = existing.findIndex(
      (m) => m.st && normalizeText(m.st) === incomingCard
    );
    if (byCard !== -1) return byCard;
  }

  const incomingName = normalizeText(incoming.n);
  if (!incomingName) return -1;

  // Prefer match with same name & same join date when duplicates exist
  if (incoming.d) {
    const exactMatch = existing.findIndex(
      (m) => normalizeText(m.n) === incomingName && m.d === incoming.d
    );
    if (exactMatch !== -1) return exactMatch;
  }

  return existing.findIndex((m) => normalizeText(m.n) === incomingName);
}

/**
 * Computes a row-by-row diff preview for the chosen import mode.
 */
export function buildDiffPreview(
  existing: PartyMember[],
  parsedRows: ParsedExcelRow[],
  mode: ImportMode
): DiffPreviewItem[] {
  return parsedRows.map((parsed, idx) => {
    const key = `${parsed.rowIndex}_${idx}`;

    if (parsed.errors.length > 0) {
      return {
        key,
        rowIndex: parsed.rowIndex,
        status: 'invalid',
        incoming: parsed.member,
        changes: [],
        errors: parsed.errors,
        warnings: parsed.warnings,
        selected: false,
      };
    }

    if (mode === 'replace') {
      return {
        key,
        rowIndex: parsed.rowIndex,
        status: 'add',
        incoming: parsed.member,
        changes: [],
        errors: [],
        warnings: parsed.warnings,
        selected: true,
      };
    }

    const matchIdx = findMatchingExistingIndex(existing, parsed.member);
    if (matchIdx === -1) {
      return {
        key,
        rowIndex: parsed.rowIndex,
        status: 'add',
        incoming: parsed.member,
        changes: [],
        errors: [],
        warnings: parsed.warnings,
        selected: true,
      };
    }

    const current = existing[matchIdx];

    if (mode === 'append') {
      return {
        key,
        rowIndex: parsed.rowIndex,
        status: 'skip_existing',
        incoming: parsed.member,
        existing: current,
        existingIndex: matchIdx,
        changes: [],
        errors: [],
        warnings: parsed.warnings,
        selected: false,
      };
    }

    // Mode === 'merge': compare fields (only overwrite when Excel provides a non-empty value)
    const changes: DiffPreviewItem['changes'] = [];
    const compareFields: Array<{
      field: keyof PartyMember;
      label: string;
      isDate?: boolean;
    }> = [
      { field: 'n', label: 'Họ tên' },
      { field: 'c', label: 'Chức vụ' },
      { field: 'd', label: 'Ngày vào Đảng', isDate: true },
      { field: 'ct', label: 'Ngày chính thức', isDate: true },
      { field: 'st', label: 'Số thẻ Đảng' },
      { field: 'gc', label: 'Ghi chú' },
    ];

    compareFields.forEach(({ field, label, isDate }) => {
      const nextVal = String(parsed.member[field] ?? '').trim();
      const prevVal = String(current[field] ?? '').trim();
      if (nextVal && nextVal !== prevVal) {
        changes.push({
          field,
          label,
          from: isDate ? formatDateVi(prevVal) || '—' : prevVal || '—',
          to: isDate ? formatDateVi(nextVal) : nextVal,
        });
      }
    });

    return {
      key,
      rowIndex: parsed.rowIndex,
      status: changes.length > 0 ? 'update' : 'unchanged',
      incoming: parsed.member,
      existing: current,
      existingIndex: matchIdx,
      changes,
      errors: [],
      warnings: parsed.warnings,
      selected: changes.length > 0,
    };
  });
}

/**
 * Applies the confirmed diff items to the existing members array while strictly preserving Excel file order.
 */
export function applyMemberImport(
  existing: PartyMember[],
  items: DiffPreviewItem[],
  mode: ImportMode
): {
  nextMembers: PartyMember[];
  addedCount: number;
  updatedCount: number;
} {
  const selectedItems = items.filter((item) => item.selected && item.status !== 'invalid');

  if (mode === 'replace') {
    const nextMembers = selectedItems.map((item, idx) => ({
      ...item.incoming,
      id: item.incoming.id || createId(),
      ord: idx,
      origOrd: idx,
    }));
    return {
      nextMembers,
      addedCount: nextMembers.length,
      updatedCount: 0,
    };
  }

  // When existing list is empty, preserve exact file order directly
  if (existing.length === 0) {
    const nextMembers = selectedItems
      .filter((item) => item.status === 'add')
      .map((item, idx) => ({
        ...item.incoming,
        id: item.incoming.id || createId(),
        ord: idx,
        origOrd: idx,
      }));
    return {
      nextMembers,
      addedCount: nextMembers.length,
      updatedCount: 0,
    };
  }

  const working = existing.map((m) => ({ ...m }));
  let addedCount = 0;
  let updatedCount = 0;

  if (mode === 'merge') {
    // Update matched members in place and follow the imported file's exact order for all rows present in the file,
    // keeping any members outside the file in their existing relative order afterward.
    const usedExisting = new Set<number>();
    const orderedFromFile: PartyMember[] = [];

    items.forEach((item) => {
      if (item.status === 'invalid') return;

      if (item.existingIndex !== undefined && working[item.existingIndex] && !usedExisting.has(item.existingIndex)) {
        usedExisting.add(item.existingIndex);
        const target = working[item.existingIndex];
        if (item.status === 'update' && item.selected) {
          orderedFromFile.push({
            ...target,
            n: item.incoming.n || target.n,
            c: item.incoming.c || target.c,
            d: item.incoming.d || target.d,
            ct: item.incoming.ct || target.ct || '',
            st: item.incoming.st || target.st || '',
            gc: item.incoming.gc || target.gc || '',
          });
          updatedCount += 1;
        } else {
          orderedFromFile.push(target);
        }
      } else if (item.status === 'add' && item.selected) {
        orderedFromFile.push({
          ...item.incoming,
          id: item.incoming.id || createId(),
        });
        addedCount += 1;
      }
    });

    const remainingExisting = working.filter((_, idx) => !usedExisting.has(idx));
    const nextMembers = [...orderedFromFile, ...remainingExisting].map((m, idx) => ({
      ...m,
      ord: idx,
      origOrd: idx,
    }));

    return { nextMembers, addedCount, updatedCount };
  }

  // Mode === 'append': keep existing order intact, append new rows in exact Excel file order
  selectedItems.forEach((item) => {
    if (item.status === 'add') {
      working.push({
        ...item.incoming,
        id: item.incoming.id || createId(),
      });
      addedCount += 1;
    }
  });

  const nextMembers = working.map((m, idx) => ({
    ...m,
    ord: idx,
    origOrd: m.origOrd ?? idx,
  }));

  return { nextMembers, addedCount, updatedCount };
}

/**
 * Returns formal Vietnamese Party Branch role hierarchy rank (lower = higher precedence).
 */
export function getPartyRoleRank(role?: string): number {
  const norm = normalizeText(role || '');
  if (!norm) return 6;
  // Phó Bí thư (check BEFORE Bí thư since "pho bi thu" contains "bi thu")
  if (
    norm.includes('pho bi thu') ||
    norm.startsWith('p.bi thu') ||
    norm.startsWith('p. bi thu') ||
    norm.startsWith('p bi thu') ||
    norm === 'pbt' ||
    norm === 'p.bt'
  ) {
    return 2;
  }
  if (norm.includes('bi thu') || norm === 'bt') {
    return 1;
  }
  if (
    norm.includes('chi uy') ||
    norm.includes('uy vien') ||
    norm.includes('cap uy') ||
    norm.startsWith('uv') ||
    norm === 'cuv'
  ) {
    return 3;
  }
  if (norm.includes('to truong')) return 4;
  if (norm.includes('to pho')) return 5;
  if (norm.includes('du bi')) return 7;
  if (norm.includes('dang vien') || norm === 'dv') return 6;
  return 8;
}

/**
 * Stable sort by Party role hierarchy, preserving each member's original file order (origOrd) within the same role.
 */
export function sortMembersByRole(members: PartyMember[]): PartyMember[] {
  return members
    .map((member, idx) => ({
      member: {
        ...member,
        origOrd: member.origOrd ?? member.ord ?? idx,
      },
      currentIdx: idx,
      rank: getPartyRoleRank(member.c),
    }))
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      const origA = a.member.origOrd ?? a.currentIdx;
      const origB = b.member.origOrd ?? b.currentIdx;
      if (origA !== origB) return origA - origB;
      return a.currentIdx - b.currentIdx;
    })
    .map((entry, idx) => ({
      ...entry.member,
      ord: idx,
    }));
}

/**
 * Restores members back to their original imported file order (origOrd).
 */
export function restoreMembersOriginalOrder(members: PartyMember[]): PartyMember[] {
  return members
    .map((member, idx) => ({
      member,
      currentIdx: idx,
      orig: member.origOrd ?? idx,
    }))
    .sort((a, b) => (a.orig !== b.orig ? a.orig - b.orig : a.currentIdx - b.currentIdx))
    .map((entry, idx) => ({
      ...entry.member,
      ord: idx,
    }));
}

/**
 * Full 6-sheet Annual Excel Report export (preserves and upgrades the original HTML export).
 */
export function exportAnnualExcel(data: ChiBoData, year: number): void {
  const wb = XLSX.utils.book_new();

  const addSheet = (
    name: string,
    rows: Array<Array<string | number>>,
    widths: number[]
  ) => {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = widths.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };

  // 1. Thông tin Chi bộ
  addSheet(
    'Thông tin',
    [
      ['Mục', 'Nội dung'],
      ...INFO_FIELDS.map((f) => [
        f.label,
        f.key === 'ngay' ? formatDateVi(data.info[f.key]) : data.info[f.key] || '',
      ]),
    ],
    [24, 50]
  );

  // 2. Danh sách đảng viên
  addSheet(
    'Đảng viên',
    [
      ['STT', 'Họ và tên', 'Chức vụ', 'Ngày vào Đảng', 'Ngày chính thức', 'Số thẻ Đảng', 'Ghi chú'],
      ...data.mem.map((m, i) => [
        i + 1,
        m.n,
        m.c,
        formatDateVi(m.d),
        formatDateVi(m.ct),
        m.st || '',
        m.gc || '',
      ]),
    ],
    [6, 28, 22, 16, 16, 16, 26]
  );

  // 3. Thu - Chi năm
  const yearTx = data.tx
    .filter((x) => x.y === year)
    .sort((a, b) => a.m - b.m || (a.d || '').localeCompare(b.d || ''));

  const totalIncome = yearTx
    .filter((x) => x.t === 'Thu')
    .reduce((sum, x) => sum + x.a, 0);
  const totalExpense = yearTx
    .filter((x) => x.t === 'Chi')
    .reduce((sum, x) => sum + x.a, 0);

  addSheet(
    `Thu-Chi ${year}`,
    [
      ['Tháng', 'Ngày', 'Loại', 'Danh mục', 'Nội dung', 'Số tiền (đ)'],
      ...yearTx.map((x) => [
        `T${x.m}`,
        formatDateVi(x.d),
        x.t,
        x.c,
        x.n,
        x.a,
      ]),
      [],
      ['', '', '', '', 'Tổng thu', totalIncome],
      ['', '', '', '', 'Tổng chi', totalExpense],
      ['', '', '', '', 'Chênh lệch', totalIncome - totalExpense],
    ],
    [8, 12, 8, 16, 36, 16]
  );

  // 4. Tổng hợp 12 tháng
  let running = Number(data.open[String(year)] || 0);
  const openingYear = running;
  const summaryRows: Array<Array<string | number>> = [
    ['Tháng', 'Thu (đ)', 'Chi (đ)', 'Chênh lệch (đ)', 'Tồn cuối tháng (đ)'],
    ['Tồn đầu năm', '', '', '', running],
  ];
  const monthlyStats: Array<{ month: number; inc: number; exp: number; closing: number }> = [];
  for (let i = 1; i <= 12; i++) {
    const monthTx = yearTx.filter((x) => x.m === i);
    const inc = monthTx
      .filter((x) => x.t === 'Thu')
      .reduce((sum, x) => sum + x.a, 0);
    const exp = monthTx
      .filter((x) => x.t === 'Chi')
      .reduce((sum, x) => sum + x.a, 0);
    running += inc - exp;
    monthlyStats.push({ month: i, inc, exp, closing: running });
    summaryRows.push([`T${i}`, inc, exp, inc - exp, running]);
  }
  summaryRows.push(['Cả năm', totalIncome, totalExpense, totalIncome - totalExpense, running]);
  addSheet(`Tổng hợp ${year}`, summaryRows, [14, 16, 16, 16, 20]);

  // 5. Tổng hợp theo Quý
  const quarterRows: Array<Array<string | number>> = [
    ['Quý', 'Các tháng', 'Tồn đầu quý (đ)', 'Tổng thu (đ)', 'Tổng chi (đ)', 'Chênh lệch (đ)', 'Tồn cuối quý (đ)'],
  ];
  let qOpen = openingYear;
  for (let q = 1; q <= 4; q++) {
    const startM = (q - 1) * 3 + 1;
    const endM = q * 3;
    const qSlice = monthlyStats.filter((m) => m.month >= startM && m.month <= endM);
    const qInc = qSlice.reduce((s, m) => s + m.inc, 0);
    const qExp = qSlice.reduce((s, m) => s + m.exp, 0);
    const qClose = qOpen + qInc - qExp;
    quarterRows.push([`Quý ${q}`, `T${startM} – T${endM}`, qOpen, qInc, qExp, qInc - qExp, qClose]);
    qOpen = qClose;
  }
  quarterRows.push(['Cả năm', 'T1 – T12', openingYear, totalIncome, totalExpense, totalIncome - totalExpense, running]);
  addSheet(`Theo Quý ${year}`, quarterRows, [12, 12, 18, 16, 16, 16, 18]);

  // 6. Theo danh mục
  const catKeys = [...new Set(yearTx.map((x) => `${x.t} - ${x.c}`))].sort();
  addSheet(
    'Theo danh mục',
    [
      ['Danh mục', 'Tổng (đ)'],
      ...catKeys.map((k) => [
        k,
        yearTx
          .filter((x) => `${x.t} - ${x.c}` === k)
          .reduce((sum, x) => sum + x.a, 0),
      ]),
    ],
    [30, 16]
  );

  // 7. Công văn
  addSheet(
    'Công văn',
    [
      ['Loại', 'Số hiệu', 'Ngày', 'Nơi gửi/nhận', 'Trích yếu', 'Ghi chú'],
      ...data.cv.map((x) => [x.k, x.s, formatDateVi(x.d), x.p, x.q, x.n]),
    ],
    [8, 16, 12, 24, 50, 24]
  );

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `chi-bo-${year}.xlsx`);
}

/**
 * Exports a focused Monthly, Quarterly, or Annual Income/Expense Summary Report to Excel.
 */
export function exportPeriodFinanceReportExcel(
  data: ChiBoData,
  params: {
    periodType: 'month' | 'quarter' | 'year';
    year: number;
    month: number;
    quarter: number;
  }
): void {
  const { periodType, year, month, quarter } = params;
  const wb = XLSX.utils.book_new();
  const addSheet = (
    name: string,
    rows: Array<Array<string | number>>,
    widths: number[]
  ) => {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = widths.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };

  const yearTx = data.tx
    .filter((x) => x.y === year)
    .sort((a, b) => a.m - b.m || (a.d || '').localeCompare(b.d || ''));

  const startMonth =
    periodType === 'month' ? month : periodType === 'quarter' ? (quarter - 1) * 3 + 1 : 1;
  const endMonth =
    periodType === 'month' ? month : periodType === 'quarter' ? quarter * 3 : 12;

  const yearOpening = Number(data.open[String(year)] || 0);
  const priorTx = yearTx.filter((x) => x.m < startMonth);
  const priorDelta = priorTx.reduce((s, x) => s + (x.t === 'Thu' ? x.a : -x.a), 0);
  const periodOpening = yearOpening + priorDelta;

  const periodTx = yearTx.filter((x) => x.m >= startMonth && x.m <= endMonth);
  const totalThu = periodTx.filter((x) => x.t === 'Thu').reduce((s, x) => s + x.a, 0);
  const totalChi = periodTx.filter((x) => x.t === 'Chi').reduce((s, x) => s + x.a, 0);
  const netDelta = totalThu - totalChi;
  const periodClosing = periodOpening + netDelta;

  const periodLabel =
    periodType === 'month'
      ? `Tháng ${month}/${year}`
      : periodType === 'quarter'
        ? `Quý ${quarter}/${year} (T${startMonth}–T${endMonth})`
        : `Năm ${year}`;

  const overviewRows: Array<Array<string | number>> = [
    ['BÁO CÁO TỔNG HỢP THU – CHI QUỸ CHI BỘ'],
    ['Đơn vị', data.info.name || 'Chi bộ'],
    ['Trực thuộc', data.info.dang || ''],
    ['Kỳ báo cáo', periodLabel],
    [''],
    ['Chỉ tiêu', 'Số tiền (đ)'],
    ['Quỹ tồn đầu kỳ', periodOpening],
    ['Tổng thu trong kỳ', totalThu],
    ['Tổng chi trong kỳ', totalChi],
    ['Chênh lệch thu – chi', netDelta],
    ['Quỹ tồn cuối kỳ', periodClosing],
  ];

  // Breakdown rows by month inside the selected period
  overviewRows.push(['']);
  overviewRows.push(['CHI TIẾT THEO THÁNG TRONG KỲ']);
  overviewRows.push(['Tháng', 'Tồn đầu tháng (đ)', 'Thu (đ)', 'Chi (đ)', 'Chênh lệch (đ)', 'Tồn cuối tháng (đ)']);
  let cursor = periodOpening;
  for (let m = startMonth; m <= endMonth; m++) {
    const mTx = periodTx.filter((x) => x.m === m);
    const inc = mTx.filter((x) => x.t === 'Thu').reduce((s, x) => s + x.a, 0);
    const exp = mTx.filter((x) => x.t === 'Chi').reduce((s, x) => s + x.a, 0);
    const close = cursor + inc - exp;
    overviewRows.push([`Tháng ${m}`, cursor, inc, exp, inc - exp, close]);
    cursor = close;
  }

  addSheet('Tổng hợp', overviewRows, [24, 20, 16, 16, 16, 20]);

  // If annual report, include Quarterly comparison sheet
  if (periodType === 'year') {
    const qRows: Array<Array<string | number>> = [
      ['Quý', 'Giai đoạn', 'Tồn đầu quý (đ)', 'Tổng thu (đ)', 'Tổng chi (đ)', 'Chênh lệch (đ)', 'Tồn cuối quý (đ)'],
    ];
    let qRun = yearOpening;
    for (let q = 1; q <= 4; q++) {
      const sM = (q - 1) * 3 + 1;
      const eM = q * 3;
      const qList = yearTx.filter((x) => x.m >= sM && x.m <= eM);
      const qThu = qList.filter((x) => x.t === 'Thu').reduce((s, x) => s + x.a, 0);
      const qChi = qList.filter((x) => x.t === 'Chi').reduce((s, x) => s + x.a, 0);
      const qEnd = qRun + qThu - qChi;
      qRows.push([`Quý ${q}`, `Tháng ${sM} – ${eM}`, qRun, qThu, qChi, qThu - qChi, qEnd]);
      qRun = qEnd;
    }
    qRows.push(['Cả năm', 'Tháng 1 – 12', yearOpening, totalThu, totalChi, netDelta, periodClosing]);
    addSheet('Theo Quý', qRows, [12, 16, 18, 16, 16, 16, 18]);
  }

  // Category breakdown sheet
  const catMap = new Map<string, { type: string; cat: string; count: number; total: number }>();
  periodTx.forEach((x) => {
    const key = `${x.t}__${x.c}`;
    const existing = catMap.get(key) || { type: x.t, cat: x.c, count: 0, total: 0 };
    existing.count += 1;
    existing.total += x.a;
    catMap.set(key, existing);
  });
  const catList = Array.from(catMap.values()).sort((a, b) =>
    a.type === b.type ? b.total - a.total : a.type === 'Thu' ? -1 : 1
  );
  addSheet(
    'Theo danh mục',
    [
      ['Loại', 'Danh mục', 'Số khoản', 'Tổng tiền (đ)', 'Tỷ trọng (%)'],
      ...catList.map((item) => {
        const base = item.type === 'Thu' ? totalThu : totalChi;
        const pct = base > 0 ? Number(((item.total / base) * 100).toFixed(1)) : 0;
        return [item.type, item.cat, item.count, item.total, pct];
      }),
    ],
    [10, 26, 12, 18, 14]
  );

  // Detailed transactions sheet
  addSheet(
    'Chi tiết giao dịch',
    [
      ['STT', 'Tháng', 'Ngày', 'Loại', 'Danh mục', 'Nội dung', 'Số tiền (đ)'],
      ...periodTx.map((x, idx) => [
        idx + 1,
        `T${x.m}`,
        formatDateVi(x.d),
        x.t,
        x.c,
        x.n,
        x.a,
      ]),
    ],
    [6, 8, 12, 8, 18, 40, 16]
  );

  const suffix =
    periodType === 'month'
      ? `thang-${String(month).padStart(2, '0')}-${year}`
      : periodType === 'quarter'
        ? `quy-${quarter}-${year}`
        : `nam-${year}`;

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `bao-cao-thu-chi-${suffix}.xlsx`);
}

