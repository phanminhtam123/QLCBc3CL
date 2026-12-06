import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  Download,
  FileSpreadsheet,
  Minus,
  Plus,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { DiffPreviewItem, ImportMode, PartyMember } from '../types/chibo';
import {
  ExcelParseResult,
  applyMemberImport,
  buildDiffPreview,
  downloadMemberTemplate,
  parseMembersWorkbook,
} from '../utils/excel';
import { formatDateVi } from '../utils/format';

interface MemberExcelModalProps {
  open: boolean;
  existingMembers: PartyMember[];
  onClose: () => void;
  onApply: (
    nextMembers: PartyMember[],
    summary: { added: number; updated: number; mode: ImportMode }
  ) => void;
}

const MODE_OPTIONS: Array<{
  value: ImportMode;
  label: string;
  description: string;
}> = [
  {
    value: 'merge',
    label: 'Cập nhật & thêm mới',
    description:
      'Đối chiếu theo Số thẻ Đảng hoặc Họ tên để cập nhật thông tin mới, đồng thời thêm các đảng viên chưa có. Đảng viên ngoài file vẫn được giữ nguyên.',
  },
  {
    value: 'replace',
    label: 'Thay thế toàn bộ',
    description:
      'Thay toàn bộ danh sách đảng viên hiện có bằng các dòng hợp lệ được chọn từ file Excel này.',
  },
  {
    value: 'append',
    label: 'Chỉ thêm mới',
    description:
      'Chỉ bổ sung các đảng viên chưa có trong danh sách; bỏ qua các đảng viên đã tồn tại.',
  },
];

export function MemberExcelModal({
  open,
  existingMembers,
  onClose,
  onApply,
}: MemberExcelModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const [rawBuffer, setRawBuffer] = useState<ArrayBuffer | null>(null);
  const [parseResult, setParseResult] = useState<ExcelParseResult | null>(null);
  const [mode, setMode] = useState<ImportMode>('merge');
  const [selectionOverrides, setSelectionOverrides] = useState<Record<string, boolean>>({});
  const [readError, setReadError] = useState<string | null>(null);

  const diffItems: DiffPreviewItem[] = useMemo(() => {
    if (!parseResult || parseResult.error) return [];
    const base = buildDiffPreview(existingMembers, parseResult.rows, mode);
    return base.map((item) =>
      selectionOverrides[item.key] !== undefined && item.status !== 'invalid'
        ? { ...item, selected: selectionOverrides[item.key] }
        : item
    );
  }, [existingMembers, parseResult, mode, selectionOverrides]);

  const stats = useMemo(() => {
    let add = 0;
    let update = 0;
    let unchanged = 0;
    let skip = 0;
    let invalid = 0;
    let selectedCount = 0;

    for (const item of diffItems) {
      if (item.status === 'add') add += 1;
      else if (item.status === 'update') update += 1;
      else if (item.status === 'unchanged') unchanged += 1;
      else if (item.status === 'skip_existing') skip += 1;
      else if (item.status === 'invalid') invalid += 1;

      if (item.selected && item.status !== 'invalid') selectedCount += 1;
    }

    return { total: diffItems.length, add, update, unchanged, skip, invalid, selectedCount };
  }, [diffItems]);

  if (!open) return null;

  const resetFile = () => {
    setFileName('');
    setRawBuffer(null);
    setParseResult(null);
    setSelectionOverrides({});
    setReadError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    resetFile();
    onClose();
  };

  const processFile = async (file: File) => {
    setReadError(null);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseMembersWorkbook(buffer);
      setFileName(file.name);
      setRawBuffer(buffer);
      setParseResult(parsed);
      setSelectionOverrides({});
    } catch {
      setReadError(
        'Không thể đọc file này. Vui lòng chọn đúng định dạng Excel (.xlsx, .xls) hoặc .csv.'
      );
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleSheetChange = (sheetName: string) => {
    if (!rawBuffer) return;
    const parsed = parseMembersWorkbook(rawBuffer, sheetName);
    setParseResult(parsed);
    setSelectionOverrides({});
  };

  const handleModeChange = (nextMode: ImportMode) => {
    setMode(nextMode);
    setSelectionOverrides({});
  };

  const toggleRow = (item: DiffPreviewItem) => {
    if (item.status === 'invalid' || item.status === 'skip_existing' || item.status === 'unchanged') {
      return;
    }
    setSelectionOverrides((prev) => ({
      ...prev,
      [item.key]: !item.selected,
    }));
  };

  const selectableItems = diffItems.filter(
    (item) => item.status === 'add' || item.status === 'update'
  );
  const allSelectableChecked =
    selectableItems.length > 0 && selectableItems.every((item) => item.selected);

  const toggleAllSelectable = () => {
    const target = !allSelectableChecked;
    const next: Record<string, boolean> = {};
    selectableItems.forEach((item) => {
      next[item.key] = target;
    });
    setSelectionOverrides(next);
  };

  const handleConfirm = () => {
    const { nextMembers, addedCount, updatedCount } = applyMemberImport(
      existingMembers,
      diffItems,
      mode
    );
    onApply(nextMembers, { added: addedCount, updated: updatedCount, mode });
    resetFile();
    onClose();
  };

  const detectedLabels = parseResult
    ? [
        parseResult.detectedColumns.name && `Họ tên (${parseResult.detectedColumns.name})`,
        parseResult.detectedColumns.role && `Chức vụ (${parseResult.detectedColumns.role})`,
        parseResult.detectedColumns.joinDate &&
          `Ngày vào Đảng (${parseResult.detectedColumns.joinDate})`,
        parseResult.detectedColumns.officialDate &&
          `Ngày chính thức (${parseResult.detectedColumns.officialDate})`,
        parseResult.detectedColumns.cardNo && `Số thẻ (${parseResult.detectedColumns.cardNo})`,
        parseResult.detectedColumns.note && `Ghi chú (${parseResult.detectedColumns.note})`,
      ].filter(Boolean)
    : [];

  const activeModeMeta = MODE_OPTIONS.find((m) => m.value === mode)!;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-import-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xl dark:border-neutral-800 dark:bg-[#191C22]">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
          <div className="min-w-0">
            <h2
              id="excel-import-title"
              className="text-lg font-semibold text-neutral-900 dark:text-neutral-100"
            >
              Cập nhật danh sách đảng viên từ Excel
            </h2>
            <p className="mt-0.5 text-sm text-neutral-500 dark:text-neutral-400">
              Hỗ trợ file .xlsx, .xls hoặc .csv theo file mẫu chuẩn của Chi bộ.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng cửa sổ"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {!parseResult ? (
            <div className="space-y-5">
              {/* Step 1: Template Download Guidance */}
              <div className="flex flex-col justify-between gap-4 rounded-lg border border-neutral-200 bg-neutral-50 p-4 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-neutral-900/60">
                <div>
                  <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    Bước 1: Chuẩn bị file Excel mẫu
                  </p>
                  <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                    Tải file mẫu gồm sẵn các cột: STT, Họ và tên, Chức vụ, Ngày vào Đảng, Ngày
                    chính thức, Số thẻ Đảng và Ghi chú (kèm sheet Hướng dẫn).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={downloadMemberTemplate}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
                >
                  <Download className="h-4 w-4" />
                  Tải file Excel mẫu
                </button>
              </div>

              {/* Step 2: File Dropzone */}
              <div>
                <p className="mb-2 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  Bước 2: Chọn hoặc kéo thả file Excel cần nhập
                </p>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
                    isDragging
                      ? 'border-red-600 bg-red-50/60 dark:border-red-500 dark:bg-red-950/20'
                      : 'border-neutral-300 bg-neutral-50/50 hover:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-900/30 dark:hover:border-neutral-600'
                  }`}
                >
                  <FileSpreadsheet className="h-10 w-10 text-neutral-400 dark:text-neutral-500" />
                  <p className="mt-3 text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    Kéo thả file Excel vào đây hoặc bấm để chọn từ máy tính
                  </p>
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    Chấp nhận .xlsx, .xls, .csv · Tự động nhận diện cột và định dạng ngày DD/MM/YYYY
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileInput}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-red-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 whitespace-nowrap"
                  >
                    <Upload className="h-4 w-4" />
                    Chọn file Excel
                  </button>
                </div>

                {readError && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{readError}</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* File Info Bar & Sheet Selector */}
              <div className="flex flex-col justify-between gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-center dark:border-neutral-800">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                    <span className="truncate font-semibold text-neutral-900 dark:text-neutral-100">
                      {fileName}
                    </span>
                    <span className="text-neutral-400" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono-num text-neutral-600 dark:text-neutral-400">
                      {parseResult.rows.length} dòng dữ liệu
                    </span>
                  </div>
                  {detectedLabels.length > 0 && (
                    <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                      Cột đã nhận diện: {detectedLabels.join(' · ')}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {parseResult.sheetNames.length > 1 && (
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="excel-sheet-select"
                        className="text-xs font-medium text-neutral-500 whitespace-nowrap dark:text-neutral-400"
                      >
                        Trang tính:
                      </label>
                      <select
                        id="excel-sheet-select"
                        value={parseResult.activeSheet}
                        onChange={(e) => handleSheetChange(e.target.value)}
                        className="h-9 rounded-lg border border-neutral-300 bg-white px-2.5 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                      >
                        {parseResult.sheetNames.map((sheet) => (
                          <option key={sheet} value={sheet}>
                            {sheet}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={resetFile}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-100 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                  >
                    Chọn file khác
                  </button>
                </div>
              </div>

              {parseResult.error ? (
                <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <p className="font-semibold">Chưa thể đọc danh sách từ trang tính này</p>
                    <p className="mt-1">{parseResult.error}</p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Mode Selector */}
                  <div className="space-y-2">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                        Chế độ cập nhật
                      </span>
                      <div
                        className="inline-flex rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900"
                        role="tablist"
                        aria-label="Chế độ cập nhật danh sách"
                      >
                        {MODE_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            role="tab"
                            aria-selected={mode === opt.value}
                            onClick={() => handleModeChange(opt.value)}
                            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              mode === opt.value
                                ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                                : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      {activeModeMeta.description}
                    </p>
                    {mode === 'replace' && existingMembers.length > 0 && (
                      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                          Lưu ý: {existingMembers.length} đảng viên hiện có sẽ được thay thế hoàn
                          toàn bằng {stats.selectedCount} dòng được chọn bên dưới.
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Summary Strip (clean unboxed metadata with typographic separators) */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="font-medium text-neutral-800 dark:text-neutral-200">
                      Tổng đọc:{' '}
                      <span className="font-mono-num font-semibold">{stats.total}</span>
                    </span>
                    <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400">
                      Thêm mới: <span className="font-mono-num font-semibold">{stats.add}</span>
                    </span>
                    {mode === 'merge' && (
                      <>
                        <span
                          className="text-neutral-300 dark:text-neutral-700"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        <span className="text-amber-700 dark:text-amber-400">
                          Cập nhật:{' '}
                          <span className="font-mono-num font-semibold">{stats.update}</span>
                        </span>
                        <span
                          className="text-neutral-300 dark:text-neutral-700"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        <span className="text-neutral-500 dark:text-neutral-400">
                          Không đổi:{' '}
                          <span className="font-mono-num font-semibold">{stats.unchanged}</span>
                        </span>
                      </>
                    )}
                    {mode === 'append' && (
                      <>
                        <span
                          className="text-neutral-300 dark:text-neutral-700"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        <span className="text-neutral-500 dark:text-neutral-400">
                          Đã có (bỏ qua):{' '}
                          <span className="font-mono-num font-semibold">{stats.skip}</span>
                        </span>
                      </>
                    )}
                    {stats.invalid > 0 && (
                      <>
                        <span
                          className="text-neutral-300 dark:text-neutral-700"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        <span className="text-red-700 dark:text-red-400">
                          Lỗi: <span className="font-mono-num font-semibold">{stats.invalid}</span>
                        </span>
                      </>
                    )}
                  </div>

                  {/* Preview Table */}
                  <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-semibold text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900/70 dark:text-neutral-400">
                          <th className="w-10 px-3 py-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={allSelectableChecked}
                              onChange={toggleAllSelectable}
                              disabled={selectableItems.length === 0}
                              aria-label="Chọn tất cả các dòng có thể cập nhật"
                              className="h-4 w-4 rounded border-neutral-300 accent-red-700"
                            />
                          </th>
                          <th className="px-3 py-2.5 whitespace-nowrap">Dòng</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">Trạng thái</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">Họ và tên</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">Chức vụ</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">Ngày vào Đảng</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">Số thẻ Đảng</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">Chi tiết thay đổi / Lưu ý</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {diffItems.length === 0 ? (
                          <tr>
                            <td
                              colSpan={8}
                              className="px-4 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400"
                            >
                              Không có dòng dữ liệu nào dưới dòng tiêu đề.
                            </td>
                          </tr>
                        ) : (
                          diffItems.map((item) => {
                            const canToggle =
                              item.status === 'add' || item.status === 'update';
                            return (
                              <tr
                                key={item.key}
                                className={`transition-colors ${
                                  item.status === 'invalid'
                                    ? 'bg-red-50/50 dark:bg-red-950/15'
                                    : item.status === 'unchanged' ||
                                        item.status === 'skip_existing'
                                      ? 'text-neutral-400 dark:text-neutral-500'
                                      : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/40'
                                }`}
                              >
                                <td className="px-3 py-2.5 text-center">
                                  <input
                                    type="checkbox"
                                    checked={item.selected}
                                    disabled={!canToggle}
                                    onChange={() => toggleRow(item)}
                                    aria-label={`Chọn dòng ${item.rowIndex}`}
                                    className="h-4 w-4 rounded border-neutral-300 accent-red-700 disabled:opacity-40"
                                  />
                                </td>
                                <td className="font-mono-num px-3 py-2.5 text-xs text-neutral-500 dark:text-neutral-400">
                                  {item.rowIndex}
                                </td>
                                <td className="px-3 py-2.5 whitespace-nowrap">
                                  {item.status === 'add' && (
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                      <Plus className="h-3.5 w-3.5" />
                                      Thêm mới
                                    </span>
                                  )}
                                  {item.status === 'update' && (
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                                      <RefreshCw className="h-3.5 w-3.5" />
                                      Cập nhật
                                    </span>
                                  )}
                                  {item.status === 'unchanged' && (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                                      <Check className="h-3.5 w-3.5" />
                                      Không đổi
                                    </span>
                                  )}
                                  {item.status === 'skip_existing' && (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                                      <Minus className="h-3.5 w-3.5" />
                                      Đã có
                                    </span>
                                  )}
                                  {item.status === 'invalid' && (
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400">
                                      <AlertCircle className="h-3.5 w-3.5" />
                                      Lỗi
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2.5 font-medium text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                                  {item.incoming.n || '—'}
                                </td>
                                <td className="px-3 py-2.5 whitespace-nowrap">
                                  {item.incoming.c || '—'}
                                </td>
                                <td className="font-mono-num px-3 py-2.5 text-xs whitespace-nowrap">
                                  {formatDateVi(item.incoming.d) || '—'}
                                </td>
                                <td className="font-mono-num px-3 py-2.5 text-xs whitespace-nowrap">
                                  {item.incoming.st || '—'}
                                </td>
                                <td className="min-w-[200px] px-3 py-2.5 text-xs">
                                  {item.errors.length > 0 && (
                                    <p className="font-medium text-red-700 dark:text-red-400">
                                      {item.errors.join('; ')}
                                    </p>
                                  )}
                                  {item.changes.length > 0 && (
                                    <div className="space-y-0.5 text-neutral-700 dark:text-neutral-300">
                                      {item.changes.map((chg) => (
                                        <div
                                          key={chg.field}
                                          className="flex flex-wrap items-center gap-1"
                                        >
                                          <span className="font-medium">{chg.label}:</span>
                                          <span className="text-neutral-500 line-through">
                                            {chg.from}
                                          </span>
                                          <ArrowRight className="h-3 w-3 text-neutral-400" />
                                          <span className="font-medium text-amber-800 dark:text-amber-300">
                                            {chg.to}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  {item.warnings.length > 0 && (
                                    <p className="text-amber-700 dark:text-amber-400">
                                      {item.warnings.join('; ')}
                                    </p>
                                  )}
                                  {item.errors.length === 0 &&
                                    item.changes.length === 0 &&
                                    item.warnings.length === 0 && (
                                      <span className="text-neutral-400 dark:text-neutral-500">
                                        {item.incoming.gc || '—'}
                                      </span>
                                    )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-neutral-200 bg-neutral-50/70 px-6 py-4 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-neutral-900/40">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            {parseResult && !parseResult.error
              ? `Đang chọn ${stats.selectedCount} dòng để áp dụng vào danh sách đảng viên.`
              : 'Dữ liệu chỉ được cập nhật sau khi bạn xem trước và xác nhận.'}
          </div>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-100 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!parseResult || Boolean(parseResult.error) || stats.selectedCount === 0}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-red-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
            >
              <Check className="h-4 w-4" />
              {stats.selectedCount > 0
                ? `Xác nhận cập nhật (${stats.selectedCount})`
                : 'Xác nhận cập nhật'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
