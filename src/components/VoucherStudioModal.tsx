import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ChiBoInfo,
  PartyMember,
  Transaction,
  VoucherRecord,
  VoucherRowItem,
  VoucherTemplateId,
} from '../types/chibo';
import { normalizeText } from '../utils/format';
import {
  VOUCHER_TEMPLATES,
  buildDefaultFileName,
  buildDefaultTitle,
  buildDefaultVoucherDraft,
  docSoTienVietNam,
  downloadVoucherDocx,
  formatMoneyDot,
  getTemplateMeta,
  suggestTemplateForTransaction,
} from '../utils/vouchers';
import { VoucherPrintPreview } from './VoucherPrintPreview';

interface VoucherStudioModalProps {
  open: boolean;
  mode: 'create' | 'edit' | 'preview';
  sourceTx?: Transaction | null;
  initialVoucher?: VoucherRecord | null;
  branchInfo: ChiBoInfo;
  members: PartyMember[];
  localDirName?: string | null;
  onClose: () => void;
  onSaveVoucher: (voucher: VoucherRecord, alsoDownload: boolean) => Promise<void>;
}

export function VoucherStudioModal({
  open,
  mode,
  sourceTx,
  initialVoucher,
  branchInfo,
  members,
  localDirName,
  onClose,
  onSaveVoucher,
}: VoucherStudioModalProps) {
  const [activeView, setActiveView] = useState<'edit' | 'preview'>(
    mode === 'preview' ? 'preview' : 'edit'
  );
  const [draft, setDraft] = useState<VoucherRecord | null>(null);
  const [uniformAmount, setUniformAmount] = useState<string>('30000');
  const [memberSearch, setMemberSearch] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const getSuggestedUnitAmount = (tpl: VoucherTemplateId, tx?: Transaction | null): number => {
    if (tpl === 'tien_an') return 150000;
    if (tpl === 'danh_sach_tham_hoi' || tpl === 'phieu_tham_hoi') return tx?.a || 300000;
    if (tpl === 'chi_ho_tro') return tx?.a || 200000;
    if (tx && tx.a > 0 && members.length > 0) {
      return Math.round(tx.a / members.length);
    }
    return 30000;
  };

  useEffect(() => {
    if (!open) return;
    setActiveView(mode === 'preview' ? 'preview' : 'edit');
    setMemberSearch('');

    if (initialVoucher) {
      setDraft({
        ...initialVoucher,
        rows: initialVoucher.rows.map((r) => ({ ...r })),
      });
      setUniformAmount(
        String(
          initialVoucher.rows[0]?.amount ??
            getSuggestedUnitAmount(initialVoucher.templateId, sourceTx)
        )
      );
    } else if (sourceTx) {
      const tpl = suggestTemplateForTransaction(sourceTx);
      const built = buildDefaultVoucherDraft(sourceTx, tpl, branchInfo, members);
      setDraft(built);
      setUniformAmount(String(getSuggestedUnitAmount(tpl, sourceTx)));
    }
  }, [open, mode, sourceTx, initialVoucher, branchInfo, members]);

  const totalAmount = useMemo(
    () => (draft ? draft.rows.reduce((s, r) => s + (Number(r.amount) || 0), 0) : 0),
    [draft]
  );

  const selectedNameSet = useMemo(() => {
    const set = new Set<string>();
    if (!draft) return set;
    draft.rows.forEach((r) => {
      const key = normalizeText(r.name);
      if (key) set.add(key);
    });
    return set;
  }, [draft]);

  const filteredRoster = useMemo(() => {
    const q = normalizeText(memberSearch);
    return members
      .map((member, idx) => ({ member, stt: idx + 1 }))
      .filter(({ member }) => {
        if (!q) return true;
        return normalizeText(`${member.n} ${member.c || ''}`).includes(q);
      });
  }, [members, memberSearch]);

  if (!open || !draft) return null;

  const meta = getTemplateMeta(draft.templateId);
  const isVisitSlip = meta.layout === 'visit_slip';
  const isSixCol = meta.layout === 'six_col';

  const handleSwitchTemplate = (nextTemplate: VoucherTemplateId) => {
    const nextMeta = getTemplateMeta(nextTemplate);
    const refTx: Transaction = sourceTx || {
      id: draft.txId,
      y: Number(draft.voucherDate.slice(0, 4)) || new Date().getFullYear(),
      m: Number(draft.voucherDate.slice(5, 7)) || new Date().getMonth() + 1,
      t: draft.txType,
      c: draft.txCategory,
      a: totalAmount || 300000,
      d: draft.voucherDate,
      n: '',
    };

    const nextLeftTitle = nextMeta.defaultLeftTitle;
    const nextRightTitle = nextMeta.defaultRightTitle;
    const btName = (branchInfo.bt || draft.rightSignerName || '').trim().toUpperCase();

    setDraft({
      ...draft,
      templateId: nextTemplate,
      title: buildDefaultTitle(nextTemplate, refTx),
      fileName: buildDefaultFileName(nextTemplate, refTx),
      amountColLabel: nextMeta.defaultAmountCol,
      detailColLabel: nextMeta.defaultDetailCol,
      leftSignerTitle: nextLeftTitle,
      rightSignerTitle: nextRightTitle,
      leftSignerName: nextTemplate === 'phieu_tham_hoi' ? btName : draft.leftSignerName,
      rightSignerName:
        nextTemplate === 'phieu_tham_hoi' ? draft.rows[0]?.visitorName || '' : btName,
    });
  };

  const createRowFromMember = (member: PartyMember): VoucherRowItem => ({
    name: member.n,
    role: member.c || 'Đảng viên',
    visitorName: '',
    reason:
      draft.templateId === 'danh_sach_tham_hoi' || draft.templateId === 'phieu_tham_hoi'
        ? sourceTx?.n || 'Bị bệnh'
        : sourceTx?.n || draft.txCategory || '',
    amount: Math.max(0, Number(uniformAmount) || 0),
    note:
      draft.templateId === 'danh_sach_tham_hoi'
        ? 'bao thư'
        : draft.templateId === 'chi_ho_tro'
          ? 'tiền mặt'
          : '',
  });

  const handleToggleMember = (member: PartyMember) => {
    const key = normalizeText(member.n);
    if (selectedNameSet.has(key)) {
      setDraft({
        ...draft,
        rows: draft.rows.filter((r) => normalizeText(r.name) !== key),
      });
      return;
    }
    setDraft({
      ...draft,
      rows: [...draft.rows, createRowFromMember(member)],
    });
  };

  const handleAddAllMembers = () => {
    if (members.length === 0) return;
    // Preserve exact roster order; keep any existing custom/edited rows for matched members and append missing ones in order
    const existingByName = new Map<string, VoucherRowItem>();
    const customRows: VoucherRowItem[] = [];
    const rosterKeys = new Set(members.map((m) => normalizeText(m.n)));

    draft.rows.forEach((r) => {
      const k = normalizeText(r.name);
      if (k && rosterKeys.has(k) && !existingByName.has(k)) {
        existingByName.set(k, r);
      } else {
        customRows.push(r);
      }
    });

    const orderedRosterRows: VoucherRowItem[] = members.map((m) => {
      const existing = existingByName.get(normalizeText(m.n));
      return existing || createRowFromMember(m);
    });

    setDraft({ ...draft, rows: [...orderedRosterRows, ...customRows] });
  };

  const handleClearAllRows = () => {
    setDraft({ ...draft, rows: [] });
  };

  const handleApplyUniformAmount = () => {
    const amt = Math.max(0, Number(uniformAmount) || 0);
    setDraft({
      ...draft,
      rows: draft.rows.map((r) => ({ ...r, amount: amt })),
    });
  };

  const handleDistributeTxAmount = () => {
    const target = sourceTx?.a || totalAmount;
    if (!target || draft.rows.length === 0) return;
    const perRow = Math.round(target / draft.rows.length);
    setUniformAmount(String(perRow));
    setDraft({
      ...draft,
      rows: draft.rows.map((r) => ({ ...r, amount: perRow })),
    });
  };

  const handleAddRow = () => {
    const nextRow: VoucherRowItem = {
      name: '',
      role: 'Đảng viên',
      visitorName: '',
      reason:
        draft.templateId === 'danh_sach_tham_hoi' || draft.templateId === 'phieu_tham_hoi'
          ? 'Bị bệnh'
          : sourceTx?.n || draft.txCategory || '',
      amount: Math.max(0, Number(uniformAmount) || 0),
      note:
        draft.templateId === 'danh_sach_tham_hoi'
          ? 'bao thư'
          : draft.templateId === 'chi_ho_tro'
            ? 'tiền mặt'
            : '',
    };
    setDraft({ ...draft, rows: [...draft.rows, nextRow] });
  };

  const handleUpdateRow = (index: number, patch: Partial<VoucherRowItem>) => {
    const nextRows = draft.rows.map((r, idx) => {
      if (idx !== index) return r;
      const merged = { ...r, ...patch };
      // Auto-fill Chức vụ if user selects an existing Party member name
      if (patch.name !== undefined) {
        const found = members.find((m) => m.n === patch.name);
        if (found && found.c) {
          merged.role = found.c;
        }
      }
      return merged;
    });
    setDraft({ ...draft, rows: nextRows });
  };

  const handleRemoveRow = (index: number) => {
    setDraft({ ...draft, rows: draft.rows.filter((_, idx) => idx !== index) });
  };

  const buildFinalRecord = (): VoucherRecord => {
    const cleanedFileName = (draft.fileName.trim() || 'chung-tu.docx').endsWith('.docx')
      ? draft.fileName.trim() || 'chung-tu.docx'
      : `${draft.fileName.trim()}.docx`;
    return {
      ...draft,
      fileName: cleanedFileName,
      totalAmount,
      rows: draft.rows,
    };
  };

  const handleSave = async (alsoDownload: boolean) => {
    if (draft.rows.length === 0) return;
    setSaving(true);
    try {
      const record = buildFinalRecord();
      await onSaveVoucher(record, alsoDownload);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDirectDownload = async () => {
    if (draft.rows.length === 0) return;
    await downloadVoucherDocx(buildFinalRecord());
  };

  const handlePrint = () => {
    if (draft.rows.length === 0) return;
    setActiveView('preview');
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const liveRecord = buildFinalRecord();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/55 p-3 backdrop-blur-[2px] sm:p-5 print:static print:inset-auto print:block print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voucher-studio-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:shadow-none dark:border-neutral-800 dark:bg-[#191C22]">
        {/* Modal Header (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-5 py-3.5 print:hidden dark:border-neutral-800">
          <div className="min-w-0">
            <h2
              id="voucher-studio-title"
              className="text-base font-bold text-neutral-900 dark:text-neutral-100"
            >
              {mode === 'preview'
                ? `Mở chứng từ: ${draft.fileName}`
                : mode === 'edit'
                  ? `Chỉnh sửa chứng từ: ${draft.fileName}`
                  : 'Tạo chứng từ Word chuẩn văn bản (TT30)'}
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              {draft.txType} · {draft.txCategory}
              {sourceTx ? ` · Khoản gốc: ${formatMoneyDot(sourceTx.a)} đ` : ''} · Thư mục:{' '}
              {draft.folderPath}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900">
              <button
                type="button"
                onClick={() => setActiveView('edit')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeView === 'edit'
                    ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
              >
                <Pencil className="h-3.5 w-3.5" />
                Soạn chứng từ
              </button>
              <button
                type="button"
                onClick={() => setActiveView('preview')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeView === 'preview'
                    ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Xem bản in A4
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 print:overflow-visible print:p-0">
          {activeView === 'preview' ? (
            <div className="bg-neutral-100/80 p-4 rounded-xl print:bg-white print:p-0 dark:bg-neutral-950/60">
              <VoucherPrintPreview voucher={liveRecord} />
            </div>
          ) : (
            <div className="space-y-5">
              {/* Template Selector */}
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="v-template"
                    className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                  >
                    Mẫu chứng từ (chuẩn TT30 / NĐ30)
                  </label>
                  <select
                    id="v-template"
                    value={draft.templateId}
                    onChange={(e) => handleSwitchTemplate(e.target.value as VoucherTemplateId)}
                    className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                  >
                    {VOUCHER_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    {meta.description}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="v-filename"
                      className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                    >
                      Tên file Word (.docx)
                    </label>
                    <input
                      id="v-filename"
                      type="text"
                      value={draft.fileName}
                      onChange={(e) => setDraft({ ...draft, fileName: e.target.value })}
                      className="font-mono-num h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-xs text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="v-folder"
                      className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                    >
                      Thư mục lưu trữ
                    </label>
                    <input
                      id="v-folder"
                      type="text"
                      value={draft.folderPath}
                      onChange={(e) => setDraft({ ...draft, folderPath: e.target.value })}
                      placeholder="VD: 2026 / Tháng 08"
                      className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                </div>
              </div>

              {/* Document Header & Signature Metadata */}
              <div className="grid grid-cols-1 gap-3.5 border-t border-neutral-200 pt-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-neutral-800">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="v-branch"
                    className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                  >
                    Tên Chi bộ (góc trái trên)
                  </label>
                  <input
                    id="v-branch"
                    type="text"
                    value={draft.branchName}
                    onChange={(e) => setDraft({ ...draft, branchName: e.target.value })}
                    className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="v-loc"
                    className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                  >
                    Địa danh ký
                  </label>
                  <input
                    id="v-loc"
                    type="text"
                    value={draft.location}
                    onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                    placeholder="Chi Lăng / Tịnh Biên"
                    className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="v-date"
                    className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                  >
                    Ngày chứng từ
                  </label>
                  <input
                    id="v-date"
                    type="date"
                    value={draft.voucherDate}
                    onChange={(e) => setDraft({ ...draft, voucherDate: e.target.value })}
                    className="font-mono-num h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-4">
                  <label
                    htmlFor="v-title"
                    className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                  >
                    Tiêu đề văn bản (in hoa, căn giữa)
                  </label>
                  <input
                    id="v-title"
                    type="text"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="v-left-title"
                    className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                  >
                    Chức danh ký (trái)
                  </label>
                  <input
                    id="v-left-title"
                    type="text"
                    value={draft.leftSignerTitle}
                    onChange={(e) => setDraft({ ...draft, leftSignerTitle: e.target.value })}
                    className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="v-left-name"
                    className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                  >
                    Họ tên người ký (trái)
                  </label>
                  <input
                    id="v-left-name"
                    type="text"
                    value={draft.leftSignerName}
                    onChange={(e) => setDraft({ ...draft, leftSignerName: e.target.value })}
                    placeholder="VD: PHAN MINH TÂM"
                    className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="v-right-title"
                    className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                  >
                    Chức danh ký (phải)
                  </label>
                  <input
                    id="v-right-title"
                    type="text"
                    value={draft.rightSignerTitle}
                    onChange={(e) => setDraft({ ...draft, rightSignerTitle: e.target.value })}
                    className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="v-right-name"
                    className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                  >
                    Họ tên người ký (phải)
                  </label>
                  <input
                    id="v-right-name"
                    type="text"
                    value={draft.rightSignerName}
                    onChange={(e) => setDraft({ ...draft, rightSignerName: e.target.value })}
                    placeholder="VD: NGUYỄN THẾ PHƯƠNG"
                    className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                  />
                </div>
              </div>

              {/* Party Member Roster Picker + Recipient List */}
              <div className="space-y-4 border-t border-neutral-200 pt-4 dark:border-neutral-800">
                {/* 1. Loaded Party Member Source Roster (keeps exact file order, click to add/remove) */}
                {members.length > 0 && (
                  <div className="rounded-lg border border-neutral-200 bg-neutral-50/70 p-3.5 dark:border-neutral-800 dark:bg-neutral-900/40">
                    <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
                      <div>
                        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                          <Users className="h-4 w-4 text-red-700 dark:text-red-400" />
                          Danh sách chi tiết ({members.length} đồng chí)
                        </h3>
                        <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                          Bấm vào từng đồng chí để thêm hoặc bỏ khỏi danh sách nhận (đang chọn{' '}
                          <strong className="font-mono-num font-semibold text-neutral-900 dark:text-neutral-100">
                            {draft.rows.length}
                          </strong>{' '}
                          / {members.length}).
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative min-w-[180px] flex-1 sm:flex-none">
                          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                          <input
                            type="text"
                            value={memberSearch}
                            onChange={(e) => setMemberSearch(e.target.value)}
                            placeholder="Tìm nhanh đảng viên..."
                            className="h-8 w-full rounded-md border border-neutral-300 bg-white pr-2.5 pl-8 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={handleAddAllMembers}
                          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-neutral-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-neutral-800 whitespace-nowrap dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Thêm tất cả ({members.length})
                        </button>

                        <button
                          type="button"
                          disabled={draft.rows.length === 0}
                          onClick={handleClearAllRows}
                          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa tất cả
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                      {filteredRoster.length === 0 ? (
                        <p className="col-span-full py-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
                          Không tìm thấy đảng viên phù hợp.
                        </p>
                      ) : (
                        filteredRoster.map(({ member, stt }) => {
                          const isAdded = selectedNameSet.has(normalizeText(member.n));
                          return (
                            <button
                              key={member.id || `${member.n}_${stt}`}
                              type="button"
                              onClick={() => handleToggleMember(member)}
                              className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${
                                isAdded
                                  ? 'border-red-700 bg-red-50/80 text-neutral-900 dark:border-red-500 dark:bg-red-950/40 dark:text-neutral-100'
                                  : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <span
                                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                    isAdded
                                      ? 'border-red-700 bg-red-700 text-white dark:border-red-500 dark:bg-red-600'
                                      : 'border-neutral-300 bg-white dark:border-neutral-600 dark:bg-neutral-800'
                                  }`}
                                >
                                  {isAdded && <Check className="h-3 w-3" />}
                                </span>
                                <span className="font-mono-num shrink-0 text-[11px] text-neutral-400">
                                  {stt}.
                                </span>
                                <span className="truncate font-medium">{member.n}</span>
                              </span>
                              <span className="shrink-0 text-[11px] text-neutral-500 dark:text-neutral-400">
                                {member.c || 'ĐV'}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {/* 2. Recipient / Active Rows List */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                      {isVisitSlip
                        ? `Danh sách phiếu thăm hỏi đã chọn (${draft.rows.length} phiếu)`
                        : draft.txType === 'Thu'
                          ? `Danh sách nộp tiền đã chọn (${draft.rows.length} đồng chí)`
                          : `Danh sách nhận đã chọn (${draft.rows.length} đồng chí)`}
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Tổng tiền:{' '}
                      <strong className="font-mono-num font-semibold text-neutral-900 dark:text-neutral-100">
                        {formatMoneyDot(totalAmount)} đ
                      </strong>{' '}
                      · <em>{docSoTienVietNam(totalAmount, true)}</em>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        value={uniformAmount}
                        onChange={(e) => setUniformAmount(e.target.value)}
                        aria-label="Mức tiền mỗi dòng"
                        placeholder="Mức tiền"
                        className="font-mono-num h-9 w-28 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                      />
                      <button
                        type="button"
                        disabled={draft.rows.length === 0}
                        onClick={handleApplyUniformAmount}
                        className="h-9 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-45 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                      >
                        Áp dụng đều
                      </button>
                    </div>

                    {sourceTx && sourceTx.a > 0 && (
                      <button
                        type="button"
                        disabled={draft.rows.length === 0}
                        onClick={handleDistributeTxAmount}
                        className="h-9 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-45 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                      >
                        Chia đều {formatMoneyDot(sourceTx.a)} đ
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleAddRow}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {isVisitSlip ? 'Thêm phiếu trống' : 'Thêm dòng thủ công'}
                    </button>

                    {members.length === 0 && draft.rows.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearAllRows}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Xóa tất cả
                      </button>
                    )}
                  </div>
                </div>

                <datalist id="voucher-member-names">
                  {members.map((m, i) => (
                    <option key={m.id || i} value={m.n} />
                  ))}
                </datalist>

                <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-semibold text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900/70 dark:text-neutral-400">
                        <th className="w-10 px-2.5 py-2 text-center">STT</th>
                        {isVisitSlip ? (
                          <>
                            <th className="px-2.5 py-2 whitespace-nowrap">Người thăm hỏi</th>
                            <th className="px-2.5 py-2 whitespace-nowrap">Người được thăm hỏi</th>
                            <th className="px-2.5 py-2 whitespace-nowrap">Lý do thăm hỏi</th>
                            <th className="px-2.5 py-2 text-right whitespace-nowrap">Số tiền (đ)</th>
                          </>
                        ) : (
                          <>
                            <th className="px-2.5 py-2 whitespace-nowrap">Họ và tên</th>
                            <th className="px-2.5 py-2 whitespace-nowrap">Chức vụ</th>
                            {!isSixCol && (
                              <th className="px-2.5 py-2 whitespace-nowrap">
                                {draft.detailColLabel || 'Nội dung'}
                              </th>
                            )}
                            <th className="px-2.5 py-2 text-right whitespace-nowrap">
                              {draft.amountColLabel || 'Số tiền'} (đ)
                            </th>
                            <th className="px-2.5 py-2 whitespace-nowrap">Ghi chú</th>
                          </>
                        )}
                        <th className="w-10 px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                      {draft.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={isVisitSlip ? 6 : isSixCol ? 6 : 7}
                            className="px-4 py-8 text-center text-xs text-neutral-500 dark:text-neutral-400"
                          >
                            Danh sách nhận đang trống. Hãy bấm chọn từng đảng viên ở khung phía
                            trên, bấm <strong>Thêm tất cả</strong> hoặc <strong>Thêm dòng thủ công</strong>.
                          </td>
                        </tr>
                      ) : (
                        draft.rows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="font-mono-num px-2.5 py-1.5 text-center text-xs text-neutral-500">
                              {idx + 1}
                            </td>
                            {isVisitSlip ? (
                              <>
                                <td className="px-1.5 py-1.5">
                                  <input
                                    type="text"
                                    list="voucher-member-names"
                                    value={row.visitorName || ''}
                                    onChange={(e) =>
                                      handleUpdateRow(idx, { visitorName: e.target.value })
                                    }
                                    placeholder="Họ tên người đi thăm"
                                    className="h-9 w-full min-w-[160px] rounded-md border border-neutral-300 bg-white px-2.5 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                                  />
                                </td>
                                <td className="px-1.5 py-1.5">
                                  <input
                                    type="text"
                                    list="voucher-member-names"
                                    value={row.name}
                                    onChange={(e) => handleUpdateRow(idx, { name: e.target.value })}
                                    placeholder="Họ tên người được thăm"
                                    className="h-9 w-full min-w-[160px] rounded-md border border-neutral-300 bg-white px-2.5 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                                  />
                                </td>
                                <td className="px-1.5 py-1.5">
                                  <input
                                    type="text"
                                    value={row.reason || ''}
                                    onChange={(e) =>
                                      handleUpdateRow(idx, { reason: e.target.value })
                                    }
                                    placeholder="VD: Bị bệnh."
                                    className="h-9 w-full min-w-[140px] rounded-md border border-neutral-300 bg-white px-2.5 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                                  />
                                </td>
                                <td className="px-1.5 py-1.5">
                                  <input
                                    type="number"
                                    min={0}
                                    value={row.amount}
                                    onChange={(e) =>
                                      handleUpdateRow(idx, { amount: Number(e.target.value) || 0 })
                                    }
                                    className="font-mono-num h-9 w-full min-w-[110px] rounded-md border border-neutral-300 bg-white px-2.5 text-right text-sm dark:border-neutral-700 dark:bg-neutral-900"
                                  />
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="px-1.5 py-1.5">
                                  <input
                                    type="text"
                                    list="voucher-member-names"
                                    value={row.name}
                                    onChange={(e) => handleUpdateRow(idx, { name: e.target.value })}
                                    placeholder="Chọn hoặc gõ họ tên..."
                                    className="h-9 w-full min-w-[165px] rounded-md border border-neutral-300 bg-white px-2.5 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                                  />
                                </td>
                                <td className="px-1.5 py-1.5">
                                  <input
                                    type="text"
                                    value={row.role}
                                    onChange={(e) => handleUpdateRow(idx, { role: e.target.value })}
                                    className="h-9 w-full min-w-[105px] rounded-md border border-neutral-300 bg-white px-2.5 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                                  />
                                </td>
                                {!isSixCol && (
                                  <td className="px-1.5 py-1.5">
                                    <input
                                      type="text"
                                      value={row.reason || ''}
                                      onChange={(e) =>
                                        handleUpdateRow(idx, { reason: e.target.value })
                                      }
                                      placeholder={draft.detailColLabel}
                                      className="h-9 w-full min-w-[140px] rounded-md border border-neutral-300 bg-white px-2.5 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                                    />
                                  </td>
                                )}
                                <td className="px-1.5 py-1.5">
                                  <input
                                    type="number"
                                    min={0}
                                    value={row.amount}
                                    onChange={(e) =>
                                      handleUpdateRow(idx, { amount: Number(e.target.value) || 0 })
                                    }
                                    className="font-mono-num h-9 w-full min-w-[105px] rounded-md border border-neutral-300 bg-white px-2.5 text-right text-sm dark:border-neutral-700 dark:bg-neutral-900"
                                  />
                                </td>
                                <td className="px-1.5 py-1.5">
                                  <input
                                    type="text"
                                    value={row.note || ''}
                                    onChange={(e) => handleUpdateRow(idx, { note: e.target.value })}
                                    placeholder="bao thư / tiền mặt..."
                                    className="h-9 w-full min-w-[115px] rounded-md border border-neutral-300 bg-white px-2.5 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                                  />
                                </td>
                              </>
                            )}
                            <td className="px-1.5 py-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveRow(idx)}
                                aria-label="Xóa dòng"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-400 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/30"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions (hidden when printing) */}
        <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-neutral-200 bg-neutral-50/80 px-5 py-3.5 sm:flex-row sm:items-center print:hidden dark:border-neutral-800 dark:bg-neutral-900/50">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {draft.rows.length === 0
              ? 'Hãy chọn ít nhất 1 đồng chí vào danh sách nhận để lưu, in hoặc xuất file Word (.docx).'
              : localDirName
                ? `Đang liên kết thư mục máy tính: ${localDirName} (tự ghi file .docx khi lưu).`
                : 'Chứng từ được lưu vào thư mục lưu trữ hệ thống để mở xem, in ấn hoặc tải Word bất cứ lúc nào.'}
          </p>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={draft.rows.length === 0}
              onClick={handlePrint}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-xs font-medium text-neutral-800 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
            >
              <Printer className="h-3.5 w-3.5" />
              In ngay
            </button>

            {mode === 'preview' ? (
              <button
                type="button"
                disabled={draft.rows.length === 0}
                onClick={handleDirectDownload}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-700 px-4 text-xs font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Tải file Word (.docx)
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saving || draft.rows.length === 0}
                  onClick={() => void handleSave(false)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-900 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
                >
                  <Save className="h-3.5 w-3.5" />
                  Lưu vào thư mục
                </button>
                <button
                  type="button"
                  disabled={saving || draft.rows.length === 0}
                  onClick={() => void handleSave(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-700 px-4 text-xs font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Lưu & Tải Word (.docx)
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
