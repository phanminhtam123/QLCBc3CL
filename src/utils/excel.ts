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

    parsedRows.push({
      rowIndex: r + 1, // 1-based Excel row number
      member: {
        id: createId(),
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
      const nextVal = (parsed.member[field] || '').trim();
      const prevVal = (current[field] || '').trim();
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
 * Applies the confirmed diff items to the existing members array.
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
    const nextMembers = selectedItems.map((item) => ({
      ...item.incoming,
      id: item.incoming.id || createId(),
    }));
    return {
      nextMembers,
      addedCount: nextMembers.length,
      updatedCount: 0,
    };
  }

  const nextMembers = existing.map((m) => ({ ...m }));
  let addedCount = 0;
  let updatedCount = 0;

  selectedItems.forEach((item) => {
    if (item.status === 'add') {
      nextMembers.push({
        ...item.incoming,
        id: item.incoming.id || createId(),
      });
      addedCount += 1;
    } else if (item.status === 'update' && item.existingIndex !== undefined) {
      const target = nextMembers[item.existingIndex];
      if (target) {
        nextMembers[item.existingIndex] = {
          ...target,
          n: item.incoming.n || target.n,
          c: item.incoming.c || target.c,
          d: item.incoming.d || target.d,
          ct: item.incoming.ct || target.ct || '',
          st: item.incoming.st || target.st || '',
          gc: item.incoming.gc || target.gc || '',
        };
        updatedCount += 1;
      }
    }
  });

  return { nextMembers, addedCount, updatedCount };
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
  const summaryRows: Array<Array<string | number>> = [
    ['Tháng', 'Thu (đ)', 'Chi (đ)', 'Tồn cuối tháng (đ)'],
    ['Tồn đầu năm', '', '', running],
  ];
  for (let i = 1; i <= 12; i++) {
    const monthTx = yearTx.filter((x) => x.m === i);
    const inc = monthTx
      .filter((x) => x.t === 'Thu')
      .reduce((sum, x) => sum + x.a, 0);
    const exp = monthTx
      .filter((x) => x.t === 'Chi')
      .reduce((sum, x) => sum + x.a, 0);
    running += inc - exp;
    summaryRows.push([`T${i}`, inc, exp, running]);
  }
  summaryRows.push(['Cả năm', totalIncome, totalExpense, running]);
  addSheet(`Tổng hợp ${year}`, summaryRows, [14, 16, 16, 20]);

  // 5. Theo danh mục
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

  // 6. Công văn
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
