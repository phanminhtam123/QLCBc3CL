import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { Dispatch, DispatchKind } from '../types/chibo';
import { formatDateVi, normalizeText } from '../utils/format';

interface DispatchTabProps {
  dispatches: Dispatch[];
  onAddDispatch: (dispatch: Dispatch) => void;
  onDeleteDispatch: (id: number) => void;
  onNotify: (message: string) => void;
}

export function DispatchTab({
  dispatches,
  onAddDispatch,
  onDeleteDispatch,
  onNotify,
}: DispatchTabProps) {
  const [kind, setKind] = useState<DispatchKind>('Đến');
  const [code, setCode] = useState('');
  const [date, setDate] = useState('');
  const [org, setOrg] = useState('');
  const [summary, setSummary] = useState('');
  const [note, setNote] = useState('');

  const [search, setSearch] = useState('');
  const [filterKind, setFilterKind] = useState<'' | DispatchKind>('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim() && !code.trim()) return;

    onAddDispatch({
      id: Date.now(),
      k: kind,
      s: code.trim(),
      d: date,
      p: org.trim(),
      q: summary.trim(),
      n: note.trim(),
    });
    setCode('');
    setDate('');
    setOrg('');
    setSummary('');
    setNote('');
    onNotify(`Đã lưu công văn ${kind.toLowerCase()} ${code.trim() || ''}.`.trim());
  };

  const filtered = useMemo(() => {
    const q = normalizeText(search);
    return dispatches
      .filter((item) => {
        if (filterKind && item.k !== filterKind) return false;
        if (!q) return true;
        return normalizeText(`${item.s} ${item.p} ${item.q} ${item.n}`).includes(q);
      })
      .sort((a, b) => (b.d || '').localeCompare(a.d || ''));
  }, [dispatches, search, filterKind]);

  return (
    <div className="space-y-6">
      {/* Add Dispatch Form */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#191C22]">
        <h1 className="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
          Sổ công văn Đến – Đi
        </h1>
        <form
          onSubmit={handleSubmit}
          className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label
              htmlFor="cv-kind"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Loại
            </label>
            <select
              id="cv-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as DispatchKind)}
              className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            >
              <option value="Đến">Đến</option>
              <option value="Đi">Đi</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="cv-code"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Số hiệu
            </label>
            <input
              id="cv-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="VD: 12-CV/ĐU"
              className="font-mono-num h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div>
            <label
              htmlFor="cv-date"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Ngày ban hành
            </label>
            <input
              id="cv-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="font-mono-num h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div>
            <label
              htmlFor="cv-org"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Nơi gửi / nhận
            </label>
            <input
              id="cv-org"
              type="text"
              value={org}
              onChange={(e) => setOrg(e.target.value)}
              placeholder="Đảng ủy cấp trên, đơn vị..."
              className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label
              htmlFor="cv-summary"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Trích yếu
            </label>
            <input
              id="cv-summary"
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Nội dung tóm tắt của công văn..."
              className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div>
            <label
              htmlFor="cv-note"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Ghi chú
            </label>
            <input
              id="cv-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Nơi lưu, hạn xử lý..."
              className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-red-800 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Thêm công văn
            </button>
          </div>
        </form>
      </section>

      {/* Filter & Register Table */}
      <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="flex flex-col justify-between gap-3 border-b border-neutral-200 px-5 py-4 sm:flex-row sm:items-center dark:border-neutral-800">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm số hiệu, trích yếu, nơi gửi / nhận..."
              className="h-10 w-full rounded-lg border border-neutral-300 bg-white pr-3 pl-9 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div
            className="inline-flex rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900"
            role="tablist"
            aria-label="Lọc loại công văn"
          >
            {(['', 'Đến', 'Đi'] as const).map((val) => (
              <button
                key={val || 'all'}
                type="button"
                role="tab"
                aria-selected={filterKind === val}
                onClick={() => setFilterKind(val)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  filterKind === val
                    ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
              >
                {val === '' ? 'Tất cả' : `Công văn ${val}`}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/80 text-xs font-semibold text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-400">
                <th className="px-4 py-3 whitespace-nowrap">Loại</th>
                <th className="px-4 py-3 whitespace-nowrap">Số hiệu</th>
                <th className="px-4 py-3 whitespace-nowrap">Ngày</th>
                <th className="px-4 py-3 whitespace-nowrap">Nơi gửi / nhận</th>
                <th className="px-4 py-3 whitespace-nowrap">Trích yếu</th>
                <th className="px-4 py-3 whitespace-nowrap">Ghi chú</th>
                <th className="w-16 px-4 py-3 text-right">Xóa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400"
                  >
                    Không có công văn nào phù hợp.
                  </td>
                </tr>
              ) : (
                filtered.map((cv) => (
                  <tr
                    key={cv.id}
                    className="transition-colors hover:bg-neutral-50/80 dark:hover:bg-neutral-900/40"
                  >
                    <td
                      className={`px-4 py-3 font-semibold whitespace-nowrap ${
                        cv.k === 'Đến'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {cv.k}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-xs font-medium text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                      {cv.s || '—'}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-xs text-neutral-600 whitespace-nowrap dark:text-neutral-400">
                      {formatDateVi(cv.d) || '—'}
                    </td>
                    <td className="px-4 py-3 text-neutral-800 whitespace-nowrap dark:text-neutral-200">
                      {cv.p || '—'}
                    </td>
                    <td className="min-w-[220px] px-4 py-3 text-neutral-700 dark:text-neutral-300">
                      {cv.q || '—'}
                    </td>
                    <td className="px-4 py-3 text-neutral-500 whitespace-nowrap dark:text-neutral-400">
                      {cv.n || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteDispatch(cv.id)}
                        aria-label={`Xóa công văn ${cv.s}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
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
      </section>
    </div>
  );
}
