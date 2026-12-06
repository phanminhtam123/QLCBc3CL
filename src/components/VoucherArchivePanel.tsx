import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  Pencil,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { Transaction, VoucherRecord } from '../types/chibo';
import { formatDateVi, formatVnd, normalizeText } from '../utils/format';
import {
  downloadVoucherDocx,
  getTemplateMeta,
  suggestTemplateForTransaction,
} from '../utils/vouchers';

interface VoucherArchivePanelProps {
  transactions: Transaction[];
  vouchers: VoucherRecord[];
  localDirName: string | null;
  onPickLocalDirectory: () => void;
  onCreateFromTransaction: (tx: Transaction) => void;
  onOpenVoucherPreview: (voucher: VoucherRecord) => void;
  onEditVoucher: (voucher: VoucherRecord) => void;
  onDeleteVoucher: (voucherId: string) => void;
  onNotify: (message: string) => void;
}

interface IndexedTransaction {
  key: string;
  tx: Transaction;
}

export function VoucherArchivePanel({
  transactions,
  vouchers,
  localDirName,
  onPickLocalDirectory,
  onCreateFromTransaction,
  onOpenVoucherPreview,
  onEditVoucher,
  onDeleteVoucher,
  onNotify,
}: VoucherArchivePanelProps) {
  const [selectedTxKey, setSelectedTxKey] = useState<string>('');
  const [txPickerOpen, setTxPickerOpen] = useState(false);
  const [txSearch, setTxSearch] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState<'' | 'Thu' | 'Chi'>('');
  const [txYearFilter, setTxYearFilter] = useState<string>('');
  const pickerRef = useRef<HTMLDivElement>(null);

  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState<'' | 'Thu' | 'Chi'>('');

  useEffect(() => {
    if (!txPickerOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setTxPickerOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTxPickerOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [txPickerOpen]);

  const indexedTransactions = useMemo<IndexedTransaction[]>(() => {
    return transactions
      .map((tx, idx) => ({
        key: tx.docId ? `doc:${tx.docId}` : `idx:${tx.id}_${idx}`,
        tx,
      }))
      .sort((a, b) => {
        const dateA = a.tx.d || `${a.tx.y}-${String(a.tx.m).padStart(2, '0')}-00`;
        const dateB = b.tx.d || `${b.tx.y}-${String(b.tx.m).padStart(2, '0')}-00`;
        if (dateB !== dateA) return dateB.localeCompare(dateA);
        return b.tx.id - a.tx.id;
      });
  }, [transactions]);

  const txYears = useMemo(() => {
    const set = new Set<number>();
    transactions.forEach((t) => {
      if (t.y) set.add(t.y);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [transactions]);

  const scopedTxOptions = useMemo(() => {
    return indexedTransactions.filter(({ tx }) => {
      if (txTypeFilter && tx.t !== txTypeFilter) return false;
      if (txYearFilter && String(tx.y) !== txYearFilter) return false;
      return true;
    });
  }, [indexedTransactions, txTypeFilter, txYearFilter]);

  const filteredTxOptions = useMemo(() => {
    const q = normalizeText(txSearch);
    if (!q) return scopedTxOptions;
    return scopedTxOptions.filter(({ tx }) =>
      normalizeText(
        `${tx.t} T${tx.m}/${tx.y} ${formatDateVi(tx.d)} ${tx.c} ${tx.n || ''} ${tx.a}`
      ).includes(q)
    );
  }, [scopedTxOptions, txSearch]);

  const selectedEntry = useMemo(() => {
    if (scopedTxOptions.length === 0) return null;
    return (
      scopedTxOptions.find((item) => item.key === selectedTxKey) ||
      scopedTxOptions[0]
    );
  }, [scopedTxOptions, selectedTxKey]);

  const suggestedTemplate = useMemo(() => {
    if (!selectedEntry) return null;
    return getTemplateMeta(suggestTemplateForTransaction(selectedEntry.tx));
  }, [selectedEntry]);

  const folders = useMemo(() => {
    const set = new Set<string>();
    vouchers.forEach((v) => {
      if (v.folderPath) set.add(v.folderPath);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a, 'vi'));
  }, [vouchers]);

  const filteredVouchers = useMemo(() => {
    const q = normalizeText(search);
    return [...vouchers]
      .filter((v) => {
        if (folderFilter && v.folderPath !== folderFilter) return false;
        if (typeFilter && v.txType !== typeFilter) return false;
        if (!q) return true;
        return normalizeText(
          `${v.fileName} ${v.title} ${v.txCategory} ${v.folderPath}`
        ).includes(q);
      })
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }, [vouchers, search, folderFilter, typeFilter]);

  const handleQuickCreate = () => {
    if (!selectedEntry) {
      onNotify('Hãy nhập ít nhất một khoản thu hoặc chi trước khi tạo chứng từ.');
      return;
    }
    onCreateFromTransaction(selectedEntry.tx);
  };

  const handleDownloadWord = async (voucher: VoucherRecord) => {
    await downloadVoucherDocx(voucher);
    onNotify(`Đã tải file Word chuẩn TT30: ${voucher.fileName}`);
  };

  return (
    <div className="space-y-6">
      {/* Quick Voucher Generator from Existing Transactions */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Tạo chứng từ Word chuẩn TT30 từ khoản Thu / Chi đã nhập
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Chọn khoản thu hoặc chi bên dưới — hệ thống tự khớp mẫu văn bản chuẩn và nạp sẵn danh
              sách đảng viên.
            </p>
          </div>

          <button
            type="button"
            onClick={onPickLocalDirectory}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3.5 text-xs font-medium text-neutral-800 transition-colors hover:bg-neutral-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
          >
            <FolderOpen className="h-4 w-4" />
            {localDirName ? `Thư mục máy: ${localDirName}` : 'Chọn thư mục lưu trên máy'}
          </button>
        </div>

        {/* Transaction Selector Controls */}
        <div className="mt-4 space-y-3">
          {/* Optional quick filters */}
          {indexedTransactions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex rounded-lg bg-neutral-100 p-0.5 dark:bg-neutral-900">
                {(['', 'Chi', 'Thu'] as const).map((val) => (
                  <button
                    key={val || 'all'}
                    type="button"
                    onClick={() => setTxTypeFilter(val)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      txTypeFilter === val
                        ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                        : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
                    }`}
                  >
                    {val === '' ? 'Tất cả khoản' : `Khoản ${val}`}
                  </button>
                ))}
              </div>

              {txYears.length > 1 && (
                <select
                  aria-label="Lọc khoản thu chi theo năm"
                  value={txYearFilter}
                  onChange={(e) => setTxYearFilter(e.target.value)}
                  className="h-8 min-w-[118px] rounded-lg border border-neutral-300 bg-white px-2.5 text-xs text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                >
                  <option value="">Tất cả năm</option>
                  {txYears.map((y) => (
                    <option key={y} value={String(y)}>
                      Năm {y}
                    </option>
                  ))}
                </select>
              )}

              <span className="font-mono-num text-xs text-neutral-500 dark:text-neutral-400">
                {scopedTxOptions.length} khoản phù hợp
              </span>
            </div>
          )}

          {/* Main Picker + Create Action */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div ref={pickerRef} className="relative min-w-0 flex-1">
              <button
                type="button"
                disabled={scopedTxOptions.length === 0}
                onClick={() => setTxPickerOpen((prev) => !prev)}
                aria-haspopup="listbox"
                aria-expanded={txPickerOpen}
                className="flex h-11 w-full items-center justify-between gap-3 rounded-lg border border-neutral-300 bg-white px-3.5 text-left text-sm text-neutral-900 transition-colors hover:border-neutral-400 focus:border-red-700 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:border-neutral-600"
              >
                {selectedEntry ? (
                  <span className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
                    <span
                      className={`shrink-0 text-xs font-bold ${
                        selectedEntry.tx.t === 'Thu'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {selectedEntry.tx.t}
                    </span>
                    <span className="font-mono-num shrink-0 text-xs text-neutral-500 dark:text-neutral-400">
                      {formatDateVi(selectedEntry.tx.d) ||
                        `T${selectedEntry.tx.m}/${selectedEntry.tx.y}`}
                    </span>
                    <span className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                      {selectedEntry.tx.c}
                      {selectedEntry.tx.n ? ` — ${selectedEntry.tx.n}` : ''}
                    </span>
                    <span className="font-mono-num ml-auto shrink-0 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                      {formatVnd(selectedEntry.tx.a)}
                    </span>
                  </span>
                ) : (
                  <span className="text-neutral-500 dark:text-neutral-400">
                    {indexedTransactions.length === 0
                      ? 'Chưa có khoản thu chi nào trong sổ'
                      : 'Không có khoản nào phù hợp bộ lọc đang chọn'}
                  </span>
                )}
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-neutral-400 transition-transform ${
                    txPickerOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {txPickerOpen && indexedTransactions.length > 0 && (
                <div
                  role="listbox"
                  className="absolute right-0 left-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-lg dark:border-neutral-700 dark:bg-[#191C22]"
                >
                  <div className="border-b border-neutral-200 p-2 dark:border-neutral-800">
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                      <input
                        type="text"
                        autoFocus
                        value={txSearch}
                        onChange={(e) => setTxSearch(e.target.value)}
                        placeholder="Tìm theo danh mục, nội dung, số tiền, tháng..."
                        className="h-8 w-full rounded-md border border-neutral-200 bg-neutral-50 pr-2.5 pl-8 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                      />
                    </div>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800/80">
                    {filteredTxOptions.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
                        Không có khoản thu chi nào khớp điều kiện lọc.
                      </div>
                    ) : (
                      filteredTxOptions.map((item) => {
                        const isSelected = selectedEntry?.key === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setSelectedTxKey(item.key);
                              setTxPickerOpen(false);
                            }}
                            className={`flex w-full items-start justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                              isSelected
                                ? 'bg-red-50/70 dark:bg-red-950/30'
                                : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                                <span
                                  className={`font-bold ${
                                    item.tx.t === 'Thu'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-red-700 dark:text-red-400'
                                  }`}
                                >
                                  {item.tx.t}
                                </span>
                                <span className="font-mono-num text-neutral-500 dark:text-neutral-400">
                                  {formatDateVi(item.tx.d) ||
                                    `Tháng ${item.tx.m}/${item.tx.y}`}
                                </span>
                                <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                                  {item.tx.c}
                                </span>
                              </div>
                              {item.tx.n && (
                                <p className="mt-0.5 line-clamp-1 text-xs text-neutral-600 dark:text-neutral-400">
                                  {item.tx.n}
                                </p>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <span className="font-mono-num text-xs font-semibold text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                                {formatVnd(item.tx.a)}
                              </span>
                              {isSelected && (
                                <Check className="h-4 w-4 text-red-700 dark:text-red-400" />
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!selectedEntry}
              onClick={handleQuickCreate}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-red-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-red-800 disabled:opacity-45 whitespace-nowrap"
            >
              <FilePlus2 className="h-4 w-4" />
              Tạo chứng từ (.docx)
            </button>
          </div>

          {/* Selected Transaction Preview Line */}
          {selectedEntry && suggestedTemplate && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-neutral-50 px-3.5 py-2 text-xs text-neutral-600 dark:bg-neutral-900/60 dark:text-neutral-400">
              <span>
                Đang chọn:{' '}
                <strong className="font-semibold text-neutral-900 dark:text-neutral-100">
                  {selectedEntry.tx.c}
                </strong>
                {selectedEntry.tx.n ? ` (${selectedEntry.tx.n})` : ''}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num font-semibold text-neutral-900 dark:text-neutral-100">
                {formatVnd(selectedEntry.tx.a)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Mẫu gợi ý:{' '}
                <strong className="font-medium text-neutral-800 dark:text-neutral-200">
                  {suggestedTemplate.label}
                </strong>
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Saved Vouchers Folder Archive */}
      <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="flex flex-col justify-between gap-3 border-b border-neutral-200 px-5 py-4 lg:flex-row lg:items-center dark:border-neutral-800">
          <div>
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Thư mục lưu trữ chứng từ
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              <span className="font-mono-num font-semibold text-neutral-800 dark:text-neutral-200">
                {vouchers.length}
              </span>{' '}
              file chứng từ đã lưu · Chọn bất kỳ file nào để mở xem, in ấn trực tiếp hoặc tải file
              Word (.docx).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên file, tiêu đề..."
                className="h-9 w-full rounded-lg border border-neutral-300 bg-white pr-3 pl-9 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </div>

            {folders.length > 0 && (
              <select
                aria-label="Lọc theo thư mục"
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                className="h-9 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              >
                <option value="">Tất cả thư mục</option>
                {folders.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            )}

            <div className="inline-flex rounded-lg bg-neutral-100 p-0.5 dark:bg-neutral-900">
              {(['', 'Chi', 'Thu'] as const).map((val) => (
                <button
                  key={val || 'all'}
                  type="button"
                  onClick={() => setTypeFilter(val)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    typeFilter === val
                      ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
                  }`}
                >
                  {val === '' ? 'Tất cả' : val}
                </button>
              ))}
            </div>
          </div>
        </div>

        {vouchers.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Folder className="h-10 w-10 text-neutral-300 dark:text-neutral-600" />
            <h3 className="mt-3 text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Thư mục lưu trữ chứng từ đang trống
            </h3>
            <p className="mt-1 max-w-md text-sm text-neutral-500 dark:text-neutral-400">
              Chọn một khoản Thu hoặc Chi phía trên (hoặc bấm biểu tượng tạo chứng từ ngay trên dòng
              Thu – Chi) để tạo và lưu file Word chuẩn TT30.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50/80 text-xs font-semibold text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-400">
                  <th className="px-4 py-3 whitespace-nowrap">Thư mục</th>
                  <th className="px-4 py-3 whitespace-nowrap">Tên file Word & Tiêu đề</th>
                  <th className="px-4 py-3 whitespace-nowrap">Loại / Mẫu</th>
                  <th className="px-4 py-3 whitespace-nowrap">Ngày lập</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Tổng tiền</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Mở / In / Tải</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {filteredVouchers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400"
                    >
                      Không tìm thấy file chứng từ phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredVouchers.map((v) => {
                    const tpl = getTemplateMeta(v.templateId);
                    return (
                      <tr
                        key={v.id}
                        className="transition-colors hover:bg-neutral-50/80 dark:hover:bg-neutral-900/40"
                      >
                        <td className="px-4 py-3 text-xs text-neutral-600 whitespace-nowrap dark:text-neutral-400">
                          <span className="inline-flex items-center gap-1.5">
                            <Folder className="h-3.5 w-3.5 text-amber-600 dark:text-amber-500" />
                            {v.folderPath || 'Chung'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => onOpenVoucherPreview(v)}
                            className="group text-left"
                          >
                            <p className="flex items-center gap-1.5 font-mono-num text-xs font-semibold text-neutral-900 group-hover:text-red-700 dark:text-neutral-100 dark:group-hover:text-red-400">
                              <FileText className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                              {v.fileName}
                            </p>
                            <p className="mt-0.5 line-clamp-1 text-xs text-neutral-500 dark:text-neutral-400">
                              {v.title} · {v.rows.length} dòng
                            </p>
                          </button>
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              v.txType === 'Thu'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {v.txType}
                          </span>
                          <span className="mx-1.5 text-neutral-300 dark:text-neutral-700">·</span>
                          <span className="text-neutral-600 dark:text-neutral-400">
                            {tpl.shortLabel}
                          </span>
                        </td>
                        <td className="font-mono-num px-4 py-3 text-xs text-neutral-600 whitespace-nowrap dark:text-neutral-400">
                          {formatDateVi(v.voucherDate) || '—'}
                        </td>
                        <td className="font-mono-num px-4 py-3 text-right font-semibold text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                          {formatVnd(v.totalAmount)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenVoucherPreview(v)}
                              title="Mở xem & in ấn"
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Mở & In
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownloadWord(v)}
                              aria-label={`Tải file Word ${v.fileName}`}
                              title="Tải file Word (.docx)"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
                            >
                              <Download className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditVoucher(v)}
                              aria-label={`Chỉnh sửa ${v.fileName}`}
                              title="Chỉnh sửa nội dung"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteVoucher(v.id)}
                              aria-label={`Xóa ${v.fileName}`}
                              title="Xóa khỏi thư mục lưu trữ"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-400 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
