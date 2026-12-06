import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
} from 'docx';
import {
  ChiBoInfo,
  PartyMember,
  Transaction,
  VoucherRecord,
  VoucherRowItem,
  VoucherTemplateId,
} from '../types/chibo';
import { normalizeText, triggerBlobDownload } from './format';

export interface VoucherTemplateMeta {
  id: VoucherTemplateId;
  label: string;
  shortLabel: string;
  description: string;
  txTypes: Array<'Thu' | 'Chi'>;
  layout: 'six_col' | 'seven_col' | 'visit_slip';
  defaultAmountCol: string;
  defaultDetailCol: string;
  defaultLeftTitle: string;
  defaultRightTitle: string;
  defaultAllMembers: boolean;
  filePrefix: string;
}

export const VOUCHER_TEMPLATES: VoucherTemplateMeta[] = [
  {
    id: 'nuoc_uong_thang',
    label: 'Danh sách hỗ trợ nước uống hàng tháng',
    shortLabel: 'Hỗ trợ nước uống tháng',
    description: 'Mẫu 6 cột (STT, Họ Và Tên, Chức vụ, Nước uống, Ký nhận, Ghi Chú) — Lập bảng & Bí thư Chi bộ.',
    txTypes: ['Chi'],
    layout: 'six_col',
    defaultAmountCol: 'Nước uống',
    defaultDetailCol: '',
    defaultLeftTitle: 'LẬP BẢNG',
    defaultRightTitle: 'BÍ THƯ CHI BỘ',
    defaultAllMembers: true,
    filePrefix: '03_Denghihotro_NuocUong',
  },
  {
    id: 'hop_cuoi_nam',
    label: 'Danh sách hỗ trợ tiền họp & kiểm điểm cuối năm',
    shortLabel: 'Tiền họp kiểm điểm cuối năm',
    description: 'Mẫu 6 cột hỗ trợ tiền họp Chi bộ và kiểm điểm cuối năm — Lập bảng & Bí thư Chi bộ.',
    txTypes: ['Chi'],
    layout: 'six_col',
    defaultAmountCol: 'Nước uống',
    defaultDetailCol: '',
    defaultLeftTitle: 'LẬP BẢNG',
    defaultRightTitle: 'BÍ THƯ CHI BỘ',
    defaultAllMembers: true,
    filePrefix: '03_Denghihotro_CuoiNam',
  },
  {
    id: 'tien_an',
    label: 'Danh sách chi tiền hỗ trợ tiền ăn đảng viên',
    shortLabel: 'Hỗ trợ tiền ăn',
    description: 'Mẫu 6 cột (STT, Họ Và Tên, Chức vụ, Tiền ăn, Ký nhận, Ghi Chú) — Lập bảng & Bí thư Chi bộ.',
    txTypes: ['Chi'],
    layout: 'six_col',
    defaultAmountCol: 'Tiền ăn',
    defaultDetailCol: '',
    defaultLeftTitle: 'LẬP BẢNG',
    defaultRightTitle: 'BÍ THƯ CHI BỘ',
    defaultAllMembers: true,
    filePrefix: '03_Denghihotro_TienAn',
  },
  {
    id: 'danh_sach_tham_hoi',
    label: 'Danh sách chi tiền đảng viên nhận hỗ trợ thăm hỏi',
    shortLabel: 'Danh sách thăm hỏi',
    description: 'Mẫu 7 cột (có cột Lý do, Ghi chú hình thức) — Kế toán chi bộ & Bí thư Chi bộ.',
    txTypes: ['Chi'],
    layout: 'seven_col',
    defaultAmountCol: 'Số tiền',
    defaultDetailCol: 'Lý do',
    defaultLeftTitle: 'Kế toán chi bộ',
    defaultRightTitle: 'BÍ THƯ CHI BỘ',
    defaultAllMembers: false,
    filePrefix: '03_Danhsach_NhanThamHoi',
  },
  {
    id: 'phieu_tham_hoi',
    label: 'Phiếu thăm hỏi đảng viên (2 phiếu / trang A4)',
    shortLabel: 'Phiếu thăm hỏi đảng viên',
    description: 'Mẫu phiếu thăm hỏi ghi tên người thăm hỏi, người được thăm, lý do, số tiền — Bí thư Chi bộ & Người thăm hỏi.',
    txTypes: ['Chi'],
    layout: 'visit_slip',
    defaultAmountCol: 'Số tiền',
    defaultDetailCol: 'Lý do thăm hỏi',
    defaultLeftTitle: 'BÍ THƯ CHI BỘ',
    defaultRightTitle: 'Người thăm hỏi',
    defaultAllMembers: false,
    filePrefix: '03_Denghihotro_PhieuThamHoi',
  },
  {
    id: 'chi_ho_tro',
    label: 'Danh sách chi tiền hỗ trợ (Photo / Hành chính / Khen thưởng / Khác)',
    shortLabel: 'Danh sách chi hỗ trợ',
    description: 'Mẫu 7 cột (STT, Họ Và Tên, Chức vụ, Nội dung chi, Số tiền, Ký nhận, Ghi chú hình thức) — Kế toán & Bí thư.',
    txTypes: ['Chi'],
    layout: 'seven_col',
    defaultAmountCol: 'Số tiền',
    defaultDetailCol: 'Nội dung chi',
    defaultLeftTitle: 'Kế toán chi bộ',
    defaultRightTitle: 'BÍ THƯ CHI BỘ',
    defaultAllMembers: false,
    filePrefix: '03_Denghihotro_ChiHoTro',
  },
  {
    id: 'danh_sach_thu',
    label: 'Danh sách thu Đảng phí / Quỹ hỗ trợ',
    shortLabel: 'Danh sách thu quỹ / Đảng phí',
    description: 'Mẫu 7 cột chuẩn TT30 dành cho khoản Thu (Đảng phí, Quỹ / Hỗ trợ, Khác) — Kế toán & Bí thư.',
    txTypes: ['Thu'],
    layout: 'seven_col',
    defaultAmountCol: 'Số tiền',
    defaultDetailCol: 'Nội dung thu',
    defaultLeftTitle: 'Kế toán chi bộ',
    defaultRightTitle: 'BÍ THƯ CHI BỘ',
    defaultAllMembers: true,
    filePrefix: '03_Danhsach_ThuQuy',
  },
];

export function getTemplateMeta(id: VoucherTemplateId): VoucherTemplateMeta {
  return VOUCHER_TEMPLATES.find((t) => t.id === id) || VOUCHER_TEMPLATES[5];
}

export function suggestTemplateForTransaction(tx: Transaction): VoucherTemplateId {
  if (tx.t === 'Thu') return 'danh_sach_thu';
  const cat = normalizeText(tx.c);
  const note = normalizeText(tx.n);
  if (cat.includes('nuoc')) {
    if (note.includes('cuoi nam') || note.includes('kiem diem')) return 'hop_cuoi_nam';
    return 'nuoc_uong_thang';
  }
  if (cat.includes('an')) return 'tien_an';
  if (cat.includes('tham hoi')) return 'danh_sach_tham_hoi';
  return 'chi_ho_tro';
}

export function formatMoneyDot(amount: number): string {
  return Math.round(amount || 0)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseDateParts(isoDate?: string): { day: string; month: string; year: string } {
  const m = (isoDate || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) {
    return {
      day: m[3].padStart(2, '0'),
      month: m[2].padStart(2, '0'),
      year: m[1],
    };
  }
  const now = new Date();
  return {
    day: String(now.getDate()).padStart(2, '0'),
    month: String(now.getMonth() + 1).padStart(2, '0'),
    year: String(now.getFullYear()),
  };
}

/**
 * Converts a non-negative VND integer into formal Vietnamese currency words.
 * Example: 1020000 -> "Một triệu không trăm hai mươi nghìn đồng chẵn"
 */
export function docSoTienVietNam(rawAmount: number, includeChan = true): string {
  const num = Math.round(Math.abs(Number(rawAmount) || 0));
  if (num === 0) return 'Không đồng';

  const digits = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  const units = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

  const readThreeDigits = (n: number, full: boolean): string => {
    const tram = Math.floor(n / 100);
    const chuc = Math.floor((n % 100) / 10);
    const donvi = n % 10;
    const parts: string[] = [];

    if (tram > 0 || full) {
      parts.push(`${digits[tram]} trăm`);
    }

    if (chuc > 1) {
      parts.push(`${digits[chuc]} mươi`);
      if (donvi === 1) parts.push('mốt');
      else if (donvi === 5) parts.push('lăm');
      else if (donvi > 0) parts.push(digits[donvi]);
    } else if (chuc === 1) {
      parts.push('mười');
      if (donvi === 5) parts.push('lăm');
      else if (donvi > 0) parts.push(digits[donvi]);
    } else if (donvi > 0) {
      if (tram > 0 || full) parts.push('lẻ');
      parts.push(digits[donvi]);
    }

    return parts.join(' ');
  };

  const groups: number[] = [];
  let temp = num;
  while (temp > 0) {
    groups.push(temp % 1000);
    temp = Math.floor(temp / 1000);
  }

  const resultParts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g === 0) continue;
    const isLeading = resultParts.length === 0;
    const text = readThreeDigits(g, !isLeading);
    const unit = units[i] || '';
    resultParts.push(unit ? `${text} ${unit}` : text);
  }

  const joined = resultParts.join(' ').replace(/\s+/g, ' ').trim();
  const capitalized = joined.charAt(0).toUpperCase() + joined.slice(1);
  return includeChan ? `${capitalized} đồng chẵn` : `${capitalized} đồng`;
}

export function buildDefaultTitle(
  templateId: VoucherTemplateId,
  tx: Transaction
): string {
  const mStr = String(tx.m).padStart(2, '0');
  const yStr = String(tx.y);
  switch (templateId) {
    case 'nuoc_uong_thang':
      return `DANH SÁCH ĐẢNG VIÊN NHẬN HỖ TRỢ NƯỚC UỐNG THÁNG ${mStr} NĂM ${yStr}`;
    case 'hop_cuoi_nam':
      return `DANH SÁCH ĐẢNG VIÊN NHẬN HỖ TRỢ TIỀN HỌP CHI BỘ VÀ KIỂM ĐIỂM CUỐI NĂM ${yStr}`;
    case 'tien_an':
      return `DANH SÁCH CHI TIỀN HỖ TRỢ TIỀN ĂN ĐẢNG VIÊN HỌP KIỂM ĐIỂM CUỐI NĂM ${yStr}`;
    case 'danh_sach_tham_hoi':
      return 'DANH SÁCH CHI TIỀN ĐẢNG VIÊN NHẬN HỖ TRỢ THĂM HỎI';
    case 'phieu_tham_hoi':
      return 'PHIẾU THĂM HỎI ĐẢNG VIÊN';
    case 'chi_ho_tro':
      return 'DANH SÁCH CHI TIỀN HỖ TRỢ';
    case 'danh_sach_thu':
      return `DANH SÁCH ĐẢNG VIÊN NỘP ${tx.c.toUpperCase()} THÁNG ${mStr} NĂM ${yStr}`;
  }
}

export function buildDefaultFileName(
  templateId: VoucherTemplateId,
  tx: Transaction
): string {
  const meta = getTemplateMeta(templateId);
  const mStr = String(tx.m).padStart(2, '0');
  return `${meta.filePrefix}_T${mStr}_${tx.y}.docx`;
}

export function buildDefaultVoucherDraft(
  tx: Transaction,
  templateId: VoucherTemplateId,
  info: ChiBoInfo,
  _members: PartyMember[]
): VoucherRecord {
  const meta = getTemplateMeta(templateId);
  const branchName = info.name?.trim() || 'Chi Bộ';
  const btName = (info.bt || '').trim().toUpperCase();
  const location = info.dc?.trim()
    ? info.dc.trim().split(',')[0].slice(0, 40)
    : 'Chi Lăng';

  const voucherDate =
    tx.d || `${tx.y}-${String(tx.m).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;

  // Always start with an empty recipient list so users choose individual members or click "Thêm tất cả"
  const rows: VoucherRowItem[] = [];

  return {
    id: `ct_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    txId: tx.id,
    txType: tx.t,
    txCategory: tx.c,
    templateId,
    fileName: buildDefaultFileName(templateId, tx),
    folderPath: `${tx.y} / Tháng ${String(tx.m).padStart(2, '0')}`,
    branchName,
    title: buildDefaultTitle(templateId, tx),
    location,
    voucherDate,
    leftSignerTitle: meta.defaultLeftTitle,
    leftSignerName: templateId === 'phieu_tham_hoi' ? btName : '',
    rightSignerTitle: meta.defaultRightTitle,
    rightSignerName: templateId === 'phieu_tham_hoi' ? '' : btName,
    amountColLabel: meta.defaultAmountCol,
    detailColLabel: meta.defaultDetailCol,
    totalAmount: 0,
    rows,
    createdAtMs: Date.now(),
  };
}

// --- TT30 / NĐ30 Word (.docx) Document Builder ---
const FONT_FAMILY = 'Times New Roman';
const SOLID_BORDER = { style: BorderStyle.SINGLE, size: 6, color: '000000' };
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const ALL_BORDERS = {
  top: SOLID_BORDER,
  bottom: SOLID_BORDER,
  left: SOLID_BORDER,
  right: SOLID_BORDER,
};
const NO_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
};

function makeRun(
  text: string,
  opts?: { size?: number; bold?: boolean; italics?: boolean; underline?: boolean }
): TextRun {
  return new TextRun({
    text,
    font: FONT_FAMILY,
    size: (opts?.size ?? 13) * 2, // half-points
    bold: opts?.bold,
    italics: opts?.italics,
    underline: opts?.underline ? { type: UnderlineType.SINGLE } : undefined,
    color: '000000',
  });
}

function makeCell(
  text: string,
  opts: {
    widthPct?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    bold?: boolean;
    size?: number;
    columnSpan?: number;
    compact?: boolean;
  }
): TableCell {
  const padY = opts.compact ? 45 : 85;
  return new TableCell({
    width: opts.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    columnSpan: opts.columnSpan,
    verticalAlign: VerticalAlign.CENTER,
    borders: ALL_BORDERS,
    margins: { top: padY, bottom: padY, left: 80, right: 80 },
    children: [
      new Paragraph({
        alignment: opts.align ?? AlignmentType.LEFT,
        spacing: { before: 0, after: 0, line: 240 },
        children: [makeRun(text, { size: opts.size ?? 12, bold: opts.bold })],
      }),
    ],
  });
}

function buildSignatureTable(
  voucher: VoucherRecord,
  overrideRightName?: string,
  compact?: boolean
): Table {
  const { day, month, year } = parseDateParts(voucher.voucherDate);
  const dateLine = `${voucher.location || 'Chi Lăng'}, ngày ${day} tháng ${month} năm ${year}`;
  const rightName = overrideRightName ?? voucher.rightSignerName;
  const blankSpace = compact ? 760 : 1080;

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: NO_BORDER,
      bottom: NO_BORDER,
      left: NO_BORDER,
      right: NO_BORDER,
      insideHorizontal: NO_BORDER,
      insideVertical: NO_BORDER,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 48, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 200, after: 0 },
                children: [makeRun('', { size: 12 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: blankSpace },
                children: [makeRun(voucher.leftSignerTitle, { size: 13, bold: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [makeRun(voucher.leftSignerName, { size: 13, bold: true })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 52, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 200, after: 0 },
                children: [makeRun(dateLine, { size: 12, italics: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: blankSpace },
                children: [makeRun(voucher.rightSignerTitle, { size: 13, bold: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [makeRun(rightName, { size: 13, bold: true })],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function buildVisitSlipsContent(voucher: VoucherRecord): Array<Paragraph | Table> {
  const children: Array<Paragraph | Table> = [];
  const { day, month, year } = parseDateParts(voucher.voucherDate);
  const dateLine = `${voucher.location || 'Tịnh Biên'}, Ngày ${day} tháng ${month} Năm ${year}`;

  voucher.rows.forEach((row, index) => {
    const isSecondOnPage = index % 2 === 1;
    const isNewPage = index > 0 && index % 2 === 0;

    if (isSecondOnPage) {
      // Horizontal separator line between 2 slips on the same A4 page (matches 03_Denghihotro_Thamhoi.pdf)
      children.push(
        new Paragraph({
          spacing: { before: 240, after: 280 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: '000000' } },
          children: [],
        })
      );
    }

    children.push(
      new Paragraph({
        pageBreakBefore: isNewPage,
        spacing: { before: 0, after: 140 },
        children: [makeRun(voucher.branchName, { size: 12, bold: true })],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 60, after: 220 },
        children: [makeRun(voucher.title || 'PHIẾU THĂM HỎI ĐẢNG VIÊN', { size: 15, bold: true })],
      })
    );

    const fieldLine = (label: string, value: string, boldLabel = false, boldValue = true) =>
      new Paragraph({
        indent: { left: 720 },
        spacing: { before: 40, after: 60, line: 280 },
        children: [
          makeRun(`${label} `, { size: 13, bold: boldLabel }),
          makeRun(value, { size: 13, bold: boldValue }),
        ],
      });

    children.push(
      fieldLine('Họ và tên người thăm hỏi:', row.visitorName || voucher.rightSignerName || '............................', false, true),
      fieldLine('Họ và tên người được thăm hỏi:', row.name || '............................', false, true),
      fieldLine('Lý do thăm hỏi:', row.reason || 'Bị bệnh.', true, true),
      fieldLine('Số tiền:', `${formatMoneyDot(row.amount)} đồng`, true, true),
      new Paragraph({
        indent: { left: 720 },
        spacing: { before: 20, after: 240 },
        children: [
          makeRun('(Bằng chữ: ', { size: 13 }),
          makeRun(`${docSoTienVietNam(row.amount, true)}`, { size: 13, italics: true }),
          makeRun(')', { size: 13 }),
        ],
      })
    );

    // Signature block matching 03_Denghihotro_Thamhoi.pdf (Left: BÍ THƯ CHI BỘ, Right: Người thăm hỏi)
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: NO_BORDER,
          bottom: NO_BORDER,
          left: NO_BORDER,
          right: NO_BORDER,
          insideHorizontal: NO_BORDER,
          insideVertical: NO_BORDER,
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders: NO_BORDERS,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 120, after: 0 },
                    children: [makeRun('', { size: 12 })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 40, after: 840 },
                    children: [makeRun(voucher.leftSignerTitle || 'BÍ THƯ CHI BỘ', { size: 13, bold: true })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0 },
                    children: [makeRun(voucher.leftSignerName, { size: 13, bold: true })],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders: NO_BORDERS,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 120, after: 0 },
                    children: [makeRun(dateLine, { size: 12, italics: true })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 40, after: 840 },
                    children: [makeRun(voucher.rightSignerTitle || 'Người thăm hỏi', { size: 13, bold: true })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0 },
                    children: [makeRun(row.visitorName || voucher.rightSignerName, { size: 13, bold: true })],
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  });

  return children;
}

function buildTableVoucherContent(voucher: VoucherRecord): Array<Paragraph | Table> {
  const meta = getTemplateMeta(voucher.templateId);
  const isSixCol = meta.layout === 'six_col';
  const compact = voucher.rows.length > 14;
  const tableFontSize = compact ? 10.5 : 12;

  const totalAmount = voucher.rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const countStr = String(voucher.rows.length).padStart(2, '0');

  const headerRow = isSixCol
    ? new TableRow({
        tableHeader: true,
        children: [
          makeCell('STT', { widthPct: 7, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell('Họ Và Tên', { widthPct: 30, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell('Chức vụ', { widthPct: 16, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell(voucher.amountColLabel || 'Nước uống', { widthPct: 15, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell('Ký nhận', { widthPct: 16, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell('Ghi Chú', { widthPct: 16, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
        ],
      })
    : new TableRow({
        tableHeader: true,
        children: [
          makeCell('STT', { widthPct: 6, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell('Họ Và Tên', { widthPct: 24, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell('Chức vụ', { widthPct: 13, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell(voucher.detailColLabel || 'Nội dung chi', { widthPct: 17, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell(voucher.amountColLabel || 'Số tiền', { widthPct: 13, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell(voucher.txType === 'Thu' ? 'Ký nộp' : 'Ký nhận', { widthPct: 12, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell(voucher.txType === 'Thu' ? 'Ghi Chú' : 'Ghi Chú\n(hình thức)', { widthPct: 15, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
        ],
      });

  const dataRows = voucher.rows.map((row, idx) =>
    isSixCol
      ? new TableRow({
          children: [
            makeCell(String(idx + 1), { widthPct: 7, align: AlignmentType.CENTER, size: tableFontSize, compact }),
            makeCell(row.name, { widthPct: 30, align: AlignmentType.LEFT, size: tableFontSize, compact }),
            makeCell(row.role, { widthPct: 16, align: AlignmentType.CENTER, size: tableFontSize, compact }),
            makeCell(formatMoneyDot(row.amount), { widthPct: 15, align: AlignmentType.CENTER, size: tableFontSize, compact }),
            makeCell('', { widthPct: 16, align: AlignmentType.CENTER, size: tableFontSize, compact }),
            makeCell(row.note || '', { widthPct: 16, align: AlignmentType.LEFT, size: tableFontSize, compact }),
          ],
        })
      : new TableRow({
          children: [
            makeCell(String(idx + 1), { widthPct: 6, align: AlignmentType.CENTER, size: tableFontSize, compact }),
            makeCell(row.name, { widthPct: 24, align: AlignmentType.LEFT, size: tableFontSize, compact }),
            makeCell(row.role, { widthPct: 13, align: AlignmentType.CENTER, size: tableFontSize, compact }),
            makeCell(row.reason || '', { widthPct: 17, align: AlignmentType.CENTER, size: tableFontSize, compact }),
            makeCell(formatMoneyDot(row.amount), { widthPct: 13, align: AlignmentType.CENTER, size: tableFontSize, compact }),
            makeCell('', { widthPct: 12, align: AlignmentType.CENTER, size: tableFontSize, compact }),
            makeCell(row.note || '', { widthPct: 15, align: AlignmentType.CENTER, size: tableFontSize, compact }),
          ],
        })
  );

  const totalRow = isSixCol
    ? new TableRow({
        children: [
          makeCell('Tổng', { columnSpan: 3, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell(formatMoneyDot(totalAmount), { widthPct: 15, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell('', { widthPct: 16, align: AlignmentType.CENTER, size: tableFontSize, compact }),
          makeCell('', { widthPct: 16, align: AlignmentType.CENTER, size: tableFontSize, compact }),
        ],
      })
    : new TableRow({
        children: [
          makeCell('Tổng', { columnSpan: 3, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell('', { widthPct: 17, align: AlignmentType.CENTER, size: tableFontSize, compact }),
          makeCell(formatMoneyDot(totalAmount), { widthPct: 13, align: AlignmentType.CENTER, bold: true, size: tableFontSize, compact }),
          makeCell('', { widthPct: 12, align: AlignmentType.CENTER, size: tableFontSize, compact }),
          makeCell('', { widthPct: 15, align: AlignmentType.CENTER, size: tableFontSize, compact }),
        ],
      });

  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...dataRows, totalRow],
  });

  const summaryParagraphs: Paragraph[] = isSixCol
    ? [
        new Paragraph({
          spacing: { before: compact ? 140 : 200, after: 40 },
          children: [
            makeRun(
              `Danh sách có ${voucher.rows.length} đồng chí nhận hỗ trợ với số tiền ${formatMoneyDot(totalAmount)} đồng.`,
              { size: 12, bold: true }
            ),
          ],
        }),
        new Paragraph({
          spacing: { before: 0, after: compact ? 100 : 180 },
          children: [
            makeRun(`(Số tiền: ${docSoTienVietNam(totalAmount, false)})`, {
              size: 12,
              italics: true,
            }),
          ],
        }),
      ]
    : [
        new Paragraph({
          spacing: { before: 200, after: 40 },
          children: [
            makeRun(
              voucher.txType === 'Thu'
                ? `Danh sách có ${countStr} đồng chí nộp tiền`
                : `Danh sách có ${countStr} đồng chí nhận hỗ trợ`,
              { size: 13, bold: true, italics: true }
            ),
          ],
        }),
        new Paragraph({
          spacing: { before: 0, after: 180 },
          children: [
            makeRun(`Số tiền:  ${docSoTienVietNam(totalAmount, true)}.`, {
              size: 13,
              italics: true,
            }),
          ],
        }),
      ];

  return [
    new Paragraph({
      spacing: { before: 0, after: compact ? 100 : 180 },
      children: [makeRun(voucher.branchName, { size: 12, bold: true, underline: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 40, after: compact ? 160 : 240, line: 280 },
      children: [makeRun(voucher.title, { size: 14, bold: true })],
    }),
    table,
    ...summaryParagraphs,
    buildSignatureTable(voucher, undefined, compact),
  ];
}

/**
 * Generates a TT30 / NĐ30-compliant A4 Word (.docx) Blob from a VoucherRecord.
 */
export async function generateVoucherDocxBlob(voucher: VoucherRecord): Promise<Blob> {
  const isCompact = voucher.rows.length > 14 && voucher.templateId !== 'phieu_tham_hoi';
  const children =
    voucher.templateId === 'phieu_tham_hoi'
      ? buildVisitSlipsContent(voucher)
      : buildTableVoucherContent(voucher);

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: FONT_FAMILY,
            size: 26, // 13pt default per Nghị định 30/2020/NĐ-CP
            color: '000000',
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 11906, // A4 210mm
              height: 16838, // A4 297mm
            },
            margin: {
              top: isCompact ? 850 : 1134, // 15-20mm
              bottom: isCompact ? 850 : 1134,
              left: 1701, // 30mm (chuẩn đóng gáy TT30/NĐ30)
              right: 850, // 15mm (chuẩn NĐ30)
            },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function downloadVoucherDocx(voucher: VoucherRecord): Promise<Blob> {
  const blob = await generateVoucherDocxBlob(voucher);
  const safeName = voucher.fileName.endsWith('.docx')
    ? voucher.fileName
    : `${voucher.fileName}.docx`;
  triggerBlobDownload(blob, safeName);
  return blob;
}
