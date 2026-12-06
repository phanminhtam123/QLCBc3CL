import React, { useMemo } from 'react';
import { ArrowRight, Upload } from 'lucide-react';
import { ChiBoData, ChiBoInfo, INFO_FIELDS, TabKey } from '../types/chibo';
import { formatVnd } from '../utils/format';

interface BranchInfoTabProps {
  data: ChiBoData;
  onChangeInfo: (nextInfo: ChiBoInfo) => void;
  onNavigate: (tab: TabKey) => void;
  onQuickImportExcel: () => void;
}

export function BranchInfoTab({
  data,
  onChangeInfo,
  onNavigate,
  onQuickImportExcel,
}: BranchInfoTabProps) {
  const currentYear = new Date().getFullYear();

  const currentYearBalance = useMemo(() => {
    const opening = Number(data.open[String(currentYear)] || 0);
    const yearTx = data.tx.filter((t) => t.y === currentYear);
    const income = yearTx
      .filter((t) => t.t === 'Thu')
      .reduce((sum, t) => sum + t.a, 0);
    const expense = yearTx
      .filter((t) => t.t === 'Chi')
      .reduce((sum, t) => sum + t.a, 0);
    return opening + income - expense;
  }, [data.open, data.tx, currentYear]);

  const handleFieldChange = (key: keyof ChiBoInfo, value: string) => {
    onChangeInfo({
      ...data.info,
      [key]: value,
    });
  };

  return (
    <div className="space-y-6">
      {/* Compact Overview Metrics (flat single-elevation strip, zero nested cards) */}
      <section className="grid grid-cols-1 divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="flex flex-col justify-between p-5">
          <div>
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Tổng số đảng viên
            </p>
            <p className="font-mono-num mt-1.5 text-2xl font-bold text-neutral-900 dark:text-neutral-100">
              {data.mem.length}
            </p>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('members')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:text-red-800 whitespace-nowrap dark:text-red-400 dark:hover:text-red-300"
            >
              Xem danh sách
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={onQuickImportExcel}
              className="inline-flex items-center gap-1 text-xs font-medium text-neutral-600 hover:text-neutral-900 whitespace-nowrap dark:text-neutral-400 dark:hover:text-neutral-100"
            >
              <Upload className="h-3.5 w-3.5" />
              Cập nhật Excel
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between p-5">
          <div>
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Tồn quỹ năm {currentYear}
            </p>
            <p className="font-mono-num mt-1.5 text-2xl font-bold text-neutral-900 dark:text-neutral-100">
              {formatVnd(currentYearBalance)}
            </p>
          </div>
          <div className="mt-3">
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-700 hover:text-neutral-900 whitespace-nowrap dark:text-neutral-300 dark:hover:text-white"
            >
              Mở sổ Thu – Chi
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between p-5">
          <div>
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Công văn đã lưu
            </p>
            <p className="font-mono-num mt-1.5 text-2xl font-bold text-neutral-900 dark:text-neutral-100">
              {data.cv.length}
            </p>
          </div>
          <div className="mt-3">
            <button
              type="button"
              onClick={() => onNavigate('dispatch')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-700 hover:text-neutral-900 whitespace-nowrap dark:text-neutral-300 dark:hover:text-white"
            >
              Xem sổ Công văn
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Branch Profile Form */}
      <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="mb-5">
          <h1 className="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
            Thông tin Chi bộ
          </h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Mọi thay đổi được tự động lưu và đồng bộ vào báo cáo Excel cả năm.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {INFO_FIELDS.map((field) => (
            <div key={field.key} className={field.key === 'gc' ? 'sm:col-span-2 lg:col-span-3' : ''}>
              <label
                htmlFor={`info-${field.key}`}
                className="mb-1.5 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
              >
                {field.label}
              </label>
              <input
                id={`info-${field.key}`}
                type={field.type || 'text'}
                value={data.info[field.key] || ''}
                onChange={(e) => handleFieldChange(field.key, e.target.value)}
                placeholder={field.placeholder}
                className={`h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 ${
                  field.type === 'date' || field.key === 'sdt' ? 'font-mono-num' : ''
                }`}
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
