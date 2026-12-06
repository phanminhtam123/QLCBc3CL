import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { ImportMode, PartyMember, ROLE_SUGGESTIONS } from '../types/chibo';
import {
  downloadMemberTemplate,
  exportMembersExcel,
  restoreMembersOriginalOrder,
  sortMembersByRole,
} from '../utils/excel';
import { createId, formatDateVi, normalizeText } from '../utils/format';
import { MemberExcelModal } from './MemberExcelModal';

interface MembersTabProps {
  members: PartyMember[];
  branchName?: string;
  onChangeMembers: (next: PartyMember[]) => void;
  onNotify: (message: string) => void;
  importModalOpen: boolean;
  onOpenImportModal: () => void;
  onCloseImportModal: () => void;
}

const EMPTY_FORM = {
  n: '',
  c: '',
  d: '',
  ct: '',
  st: '',
  gc: '',
};

export function MembersTab({
  members,
  branchName,
  onChangeMembers,
  onNotify,
  importModalOpen,
  onOpenImportModal,
  onCloseImportModal,
}: MembersTabProps) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<PartyMember | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const uniqueRoles = useMemo(() => {
    const roles = new Set<string>();
    members.forEach((m) => {
      if (m.c && m.c.trim()) roles.add(m.c.trim());
    });
    return Array.from(roles).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [members]);

  const filteredEntries = useMemo(() => {
    const q = normalizeText(search);
    return members
      .map((member, index) => ({ member, index }))
      .filter(({ member }) => {
        if (roleFilter && (member.c || '').trim() !== roleFilter) return false;
        if (!q) return true;
        const haystack = normalizeText(
          `${member.n} ${member.c} ${member.st || ''} ${member.gc || ''} ${formatDateVi(member.d)}`
        );
        return haystack.includes(q);
      });
  }, [members, search, roleFilter]);

  const committeeCount = useMemo(
    () =>
      members.filter((m) => {
        const r = normalizeText(m.c);
        return r.includes('bi thu') || r.includes('chi uy');
      }).length,
    [members]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = form.n.trim();
    if (!trimmedName) return;

    const next: PartyMember[] = [
      ...members,
      {
        id: createId(),
        n: trimmedName,
        c: form.c.trim() || 'Đảng viên',
        d: form.d,
        ct: form.ct,
        st: form.st.trim(),
        gc: form.gc.trim(),
      },
    ];
    onChangeMembers(next);
    setForm(EMPTY_FORM);
    onNotify(`Đã thêm đảng viên ${trimmedName}.`);
  };

  const handleStartEdit = (index: number) => {
    setEditingIndex(index);
    setEditDraft({ ...members[index] });
  };

  const handleSaveEdit = () => {
    if (editingIndex === null || !editDraft) return;
    const trimmedName = editDraft.n.trim();
    if (!trimmedName) return;

    const next = members.map((m, idx) =>
      idx === editingIndex
        ? {
            ...editDraft,
            n: trimmedName,
            c: editDraft.c.trim() || 'Đảng viên',
            st: (editDraft.st || '').trim(),
            gc: (editDraft.gc || '').trim(),
          }
        : m
    );
    onChangeMembers(next);
    setEditingIndex(null);
    setEditDraft(null);
    onNotify(`Đã cập nhật thông tin đảng viên ${trimmedName}.`);
  };

  const handleDelete = (index: number) => {
    const target = members[index];
    const next = members.filter((_, idx) => idx !== index);
    if (editingIndex === index) {
      setEditingIndex(null);
      setEditDraft(null);
    }
    onChangeMembers(next);
    onNotify(`Đã xóa đảng viên ${target?.n || ''}.`);
  };

  const handleApplyImport = (
    nextMembers: PartyMember[],
    summary: { added: number; updated: number; mode: ImportMode }
  ) => {
    onChangeMembers(nextMembers);
    if (summary.mode === 'replace') {
      onNotify(`Đã thay thế danh sách với ${summary.added} đảng viên từ file Excel.`);
    } else if (summary.added > 0 && summary.updated > 0) {
      onNotify(
        `Đã thêm mới ${summary.added} và cập nhật ${summary.updated} đảng viên từ file Excel.`
      );
    } else if (summary.updated > 0) {
      onNotify(`Đã cập nhật thông tin ${summary.updated} đảng viên từ file Excel.`);
    } else {
      onNotify(`Đã thêm mới ${summary.added} đảng viên từ file Excel.`);
    }
  };

  const handleDownloadTemplate = () => {
    downloadMemberTemplate();
    onNotify('Đã tải file mẫu mau-danh-sach-dang-vien.xlsx.');
  };

  const handleExportCurrent = () => {
    exportMembersExcel(members, branchName);
    onNotify(`Đã xuất danh sách ${members.length} đảng viên ra file Excel.`);
  };

  const isOriginalOrder = useMemo(() => {
    if (members.length <= 1) return true;
    for (let i = 1; i < members.length; i++) {
      const prevOrig = members[i - 1].origOrd ?? i - 1;
      const currOrig = members[i].origOrd ?? i;
      if (currOrig < prevOrig) return false;
    }
    return true;
  }, [members]);

  const handleSortByRole = () => {
    if (members.length <= 1) return;
    const sorted = sortMembersByRole(members);
    setEditingIndex(null);
    setEditDraft(null);
    onChangeMembers(sorted);
    onNotify('Đã sắp xếp danh sách đảng viên theo thứ tự chức vụ.');
  };

  const handleRestoreOriginalOrder = () => {
    if (members.length <= 1) return;
    const restored = restoreMembersOriginalOrder(members);
    setEditingIndex(null);
    setEditDraft(null);
    onChangeMembers(restored);
    onNotify('Đã khôi phục đúng thứ tự file gốc nạp vào.');
  };

  const handleClearAll = () => {
    onChangeMembers([]);
    setConfirmClear(false);
    setEditingIndex(null);
    setEditDraft(null);
    onNotify('Đã xóa toàn bộ danh sách đảng viên.');
  };

  return (
    <div className="space-y-6">
      {/* Header Summary & Excel Workflow Bar */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
              Danh sách đảng viên
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
              <span>
                Tổng số:{' '}
                <strong className="font-mono-num font-semibold text-neutral-900 dark:text-neutral-100">
                  {members.length}
                </strong>{' '}
                đảng viên
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Cấp ủy:{' '}
                <strong className="font-mono-num font-semibold text-neutral-900 dark:text-neutral-100">
                  {committeeCount}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>Hỗ trợ tải mẫu và cập nhật hàng loạt bằng Excel</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
            >
              <Download className="h-4 w-4" />
              Tải file Excel mẫu
            </button>
            <button
              type="button"
              onClick={handleExportCurrent}
              disabled={members.length === 0}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Xuất danh sách Excel
            </button>
            <button
              type="button"
              onClick={onOpenImportModal}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              Cập nhật từ Excel
            </button>
          </div>
        </div>
      </section>

      {/* Quick Manual Entry Form */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#191C22]">
        <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
          Thêm đảng viên thủ công
        </h2>
        <form onSubmit={handleAdd} className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label
              htmlFor="mem-name"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Họ và tên <span className="text-red-600">*</span>
            </label>
            <input
              id="mem-name"
              type="text"
              required
              value={form.n}
              onChange={(e) => setForm({ ...form, n: e.target.value })}
              placeholder="VD: Nguyễn Văn An"
              className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div>
            <label
              htmlFor="mem-role"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Chức vụ
            </label>
            <input
              id="mem-role"
              type="text"
              list="role-suggestions"
              value={form.c}
              onChange={(e) => setForm({ ...form, c: e.target.value })}
              placeholder="Bí thư, Phó BT, Đảng viên..."
              className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
            <datalist id="role-suggestions">
              {ROLE_SUGGESTIONS.map((role) => (
                <option key={role} value={role} />
              ))}
            </datalist>
          </div>

          <div>
            <label
              htmlFor="mem-join-date"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Ngày vào Đảng
            </label>
            <input
              id="mem-join-date"
              type="date"
              value={form.d}
              onChange={(e) => setForm({ ...form, d: e.target.value })}
              className="font-mono-num h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div>
            <label
              htmlFor="mem-official-date"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Ngày chính thức
            </label>
            <input
              id="mem-official-date"
              type="date"
              value={form.ct}
              onChange={(e) => setForm({ ...form, ct: e.target.value })}
              className="font-mono-num h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div>
            <label
              htmlFor="mem-card"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Số thẻ Đảng
            </label>
            <input
              id="mem-card"
              type="text"
              value={form.st}
              onChange={(e) => setForm({ ...form, st: e.target.value })}
              placeholder="VD: 21045891"
              className="font-mono-num h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-5">
            <label
              htmlFor="mem-note"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Ghi chú
            </label>
            <input
              id="mem-note"
              type="text"
              value={form.gc}
              onChange={(e) => setForm({ ...form, gc: e.target.value })}
              placeholder="Tổ Đảng, tình trạng sinh hoạt hoặc thông tin bổ sung..."
              className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-neutral-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 whitespace-nowrap dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
            >
              <Plus className="h-4 w-4" />
              Thêm đảng viên
            </button>
          </div>
        </form>
      </section>

      {/* Search, Filter & Roster Table */}
      <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="flex flex-col justify-between gap-3 border-b border-neutral-200 px-5 py-4 sm:flex-row sm:items-center dark:border-neutral-800">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo họ tên, chức vụ, số thẻ Đảng..."
                className="h-10 w-full rounded-lg border border-neutral-300 bg-white pr-3 pl-9 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </div>

            {uniqueRoles.length > 0 && (
              <select
                aria-label="Lọc theo chức vụ"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="h-10 rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              >
                <option value="">Tất cả chức vụ</option>
                {uniqueRoles.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            )}
          </div>

          {members.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {members.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handleSortByRole}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-800 transition-colors hover:bg-neutral-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" />
                    Sắp xếp theo chức vụ
                  </button>
                  {!isOriginalOrder && (
                    <button
                      type="button"
                      onClick={handleRestoreOriginalOrder}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Thứ tự gốc
                    </button>
                  )}
                </>
              )}

              {confirmClear ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-medium text-red-700 dark:text-red-400">
                    Xóa cả {members.length} người?
                  </span>
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="rounded-md bg-red-700 px-2.5 py-1.5 font-semibold text-white hover:bg-red-800 whitespace-nowrap"
                  >
                    Xác nhận xóa
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded-md border border-neutral-300 px-2.5 py-1.5 font-medium text-neutral-700 hover:bg-neutral-100 whitespace-nowrap dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    Hủy
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-neutral-500 transition-colors hover:bg-red-50 hover:text-red-700 whitespace-nowrap dark:text-neutral-400 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Xóa toàn bộ
                </button>
              )}
            </div>
          )}
        </div>

        {members.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Users className="h-10 w-10 text-neutral-300 dark:text-neutral-600" />
            <h3 className="mt-3 text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Chưa có đảng viên nào trong danh sách
            </h3>
            <p className="mt-1 max-w-md text-sm text-neutral-500 dark:text-neutral-400">
              Bạn có thể thêm từng đảng viên ở biểu mẫu phía trên hoặc tải file Excel mẫu để nhập
              nhanh toàn bộ danh sách Chi bộ.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
              >
                <Download className="h-4 w-4" />
                Tải file Excel mẫu
              </button>
              <button
                type="button"
                onClick={onOpenImportModal}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-800 whitespace-nowrap"
              >
                <Upload className="h-4 w-4" />
                Nhập danh sách từ Excel
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50/80 text-xs font-semibold text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-400">
                  <th className="w-12 px-4 py-3 text-center">STT</th>
                  <th className="px-4 py-3 whitespace-nowrap">Họ và tên</th>
                  <th className="px-4 py-3 whitespace-nowrap">Chức vụ</th>
                  <th className="px-4 py-3 whitespace-nowrap">Ngày vào Đảng</th>
                  <th className="px-4 py-3 whitespace-nowrap">Ngày chính thức</th>
                  <th className="px-4 py-3 whitespace-nowrap">Số thẻ Đảng</th>
                  <th className="px-4 py-3 whitespace-nowrap">Ghi chú</th>
                  <th className="w-24 px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {filteredEntries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400"
                    >
                      Không tìm thấy đảng viên phù hợp với từ khóa hoặc bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map(({ member, index }, displayIdx) => {
                    const isEditing = editingIndex === index && editDraft;
                    return (
                      <tr
                        key={member.id || `${member.n}_${index}`}
                        className="transition-colors hover:bg-neutral-50/80 dark:hover:bg-neutral-900/40"
                      >
                        <td className="font-mono-num px-4 py-3 text-center text-xs text-neutral-500 dark:text-neutral-400">
                          {displayIdx + 1}
                        </td>

                        {isEditing ? (
                          <>
                            <td className="px-2 py-2">
                              <input
                                type="text"
                                value={editDraft.n}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, n: e.target.value })
                                }
                                className="h-9 w-full min-w-[160px] rounded-md border border-neutral-300 bg-white px-2.5 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="text"
                                list="role-suggestions"
                                value={editDraft.c}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, c: e.target.value })
                                }
                                className="h-9 w-full min-w-[120px] rounded-md border border-neutral-300 bg-white px-2.5 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="date"
                                value={editDraft.d}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, d: e.target.value })
                                }
                                className="font-mono-num h-9 w-full rounded-md border border-neutral-300 bg-white px-2 text-xs dark:border-neutral-700 dark:bg-neutral-900"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="date"
                                value={editDraft.ct || ''}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, ct: e.target.value })
                                }
                                className="font-mono-num h-9 w-full rounded-md border border-neutral-300 bg-white px-2 text-xs dark:border-neutral-700 dark:bg-neutral-900"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="text"
                                value={editDraft.st || ''}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, st: e.target.value })
                                }
                                className="font-mono-num h-9 w-full min-w-[100px] rounded-md border border-neutral-300 bg-white px-2.5 text-xs dark:border-neutral-700 dark:bg-neutral-900"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="text"
                                value={editDraft.gc || ''}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, gc: e.target.value })
                                }
                                className="h-9 w-full min-w-[130px] rounded-md border border-neutral-300 bg-white px-2.5 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                              />
                            </td>
                            <td className="px-4 py-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={handleSaveEdit}
                                  aria-label="Lưu thay đổi"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-emerald-700 text-white hover:bg-emerald-800"
                                >
                                  <Check className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingIndex(null);
                                    setEditDraft(null);
                                  }}
                                  aria-label="Hủy sửa"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-neutral-300 text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-4 py-3 font-medium text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                              {member.n}
                            </td>
                            <td className="px-4 py-3 text-neutral-700 whitespace-nowrap dark:text-neutral-300">
                              {member.c || 'Đảng viên'}
                            </td>
                            <td className="font-mono-num px-4 py-3 text-xs text-neutral-700 whitespace-nowrap dark:text-neutral-300">
                              {formatDateVi(member.d) || '—'}
                            </td>
                            <td className="font-mono-num px-4 py-3 text-xs text-neutral-700 whitespace-nowrap dark:text-neutral-300">
                              {formatDateVi(member.ct) || '—'}
                            </td>
                            <td className="font-mono-num px-4 py-3 text-xs text-neutral-700 whitespace-nowrap dark:text-neutral-300">
                              {member.st || '—'}
                            </td>
                            <td className="max-w-[240px] truncate px-4 py-3 text-neutral-600 dark:text-neutral-400">
                              {member.gc || '—'}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(index)}
                                  aria-label={`Sửa ${member.n}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(index)}
                                  aria-label={`Xóa ${member.n}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-red-50 hover:text-red-700 dark:text-neutral-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <MemberExcelModal
        open={importModalOpen}
        existingMembers={members}
        onClose={onCloseImportModal}
        onApply={handleApplyImport}
      />
    </div>
  );
}
