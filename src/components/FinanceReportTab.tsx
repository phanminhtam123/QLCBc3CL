import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  FileSpreadsheet,
  Printer,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { ChiBoData, ReportPeriodType } from '../types/chibo';
import { exportPeriodFinanceReportExcel } from '../utils/excel';
import { formatDateVi, formatVnd } from '../utils/format';

interface FinanceReportTabProps {
  data: ChiBoData;
  onNavigateToFinance: () => void;
  onNotify: (message: string) => void;
}

const QUARTER_META = [
  { value: 1, label: 'Quý I', range: 'Tháng 1 – 3', months: [1, 2, 3] },
  { value: 2, label: 'Quý II', range: 'Tháng 4 – 6', months: [4, 5, 6] },
  { value: 3, label: 'Quý III', range: 'Tháng 7 – 9', months: [7, 8, 9] },
  { value: 4, label: 'Quý IV', range: 'Tháng 10 – 12', months: [10, 11, 12] },
];

export function FinanceReportTab({
  data,
  onNavigateToFinance,
  onNotify,
}: FinanceReportTabProps) {
  const now = new Date();
  const [periodType, setPeriodType] = useState<ReportPeriodType>('quarter');
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [quarter, setQuarter] = useState<number>(Math.floor(now.getMonth() / 3) + 1);

  const yearTx = useMemo(
    () =>
      data.tx
        .filter((x) => x.y === year)
        .sort((a, b) => a.m - b.m || (a.d || '').localeCompare(b.d || '')),
    [data.tx, year]
  );

  const yearOpening = Number(data.open[String(year)] || 0);

  // Full 12-month ledger with running balances
  const monthlyTable = useMemo(() => {
    let running = yearOpening;
    return Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const list = yearTx.filter((x) => x.m === m);
      const thu = list.filter((x) => x.t === 'Thu').reduce((s, x) => s + x.a, 0);
      const chi = list.filter((x) => x.t === 'Chi').reduce((s, x) => s + x.a, 0);
      const openBal = running;
      const delta = thu - chi;
      const closeBal = openBal + delta;
      running = closeBal;
      return { month: m, count: list.length, openBal, thu, chi, delta, closeBal };
    });
  }, [yearTx, yearOpening]);

  // Quarterly table (Q1-Q4)
  const quarterlyTable = useMemo(() => {
    return QUARTER_META.map((q) => {
      const slice = monthlyTable.filter((m) => q.months.includes(m.month));
      const openBal = slice[0]?.openBal ?? yearOpening;
      const thu = slice.reduce((s, m) => s + m.thu, 0);
      const chi = slice.reduce((s, m) => s + m.chi, 0);
      const count = slice.reduce((s, m) => s + m.count, 0);
      const delta = thu - chi;
      const closeBal = slice[slice.length - 1]?.closeBal ?? openBal;
      return { ...q, count, openBal, thu, chi, delta, closeBal };
    });
  }, [monthlyTable, yearOpening]);

  const startMonth =
    periodType === 'month' ? month : periodType === 'quarter' ? (quarter - 1) * 3 + 1 : 1;
  const endMonth =
    periodType === 'month' ? month : periodType === 'quarter' ? quarter * 3 : 12;

  const activeMonths = useMemo(
    () => monthlyTable.filter((m) => m.month >= startMonth && m.month <= endMonth),
    [monthlyTable, startMonth, endMonth]
  );

  const periodTx = useMemo(
    () => yearTx.filter((x) => x.m >= startMonth && x.m <= endMonth),
    [yearTx, startMonth, endMonth]
  );

  const periodMetrics = useMemo(() => {
    const openBal = activeMonths[0]?.openBal ?? yearOpening;
    const thu = activeMonths.reduce((s, m) => s + m.thu, 0);
    const chi = activeMonths.reduce((s, m) => s + m.chi, 0);
    const delta = thu - chi;
    const closeBal = openBal + delta;
    return { openBal, thu, chi, delta, closeBal, count: periodTx.length };
  }, [activeMonths, yearOpening, periodTx.length]);

  const categoryBreakdown = useMemo(() => {
    const mapThu = new Map<string, { cat: string; count: number; total: number }>();
    const mapChi = new Map<string, { cat: string; count: number; total: number }>();

    periodTx.forEach((tx) => {
      const target = tx.t === 'Thu' ? mapThu : mapChi;
      const item = target.get(tx.c) || { cat: tx.c, count: 0, total: 0 };
      item.count += 1;
      item.total += tx.a;
      target.set(tx.c, item);
    });

    const sortDesc = (a: { total: number }, b: { total: number }) => b.total - a.total;
    return {
      thu: Array.from(mapThu.values()).sort(sortDesc),
      chi: Array.from(mapChi.values()).sort(sortDesc),
    };
  }, [periodTx]);

  const chartSeries = useMemo(() => {
    if (periodType === 'year') {
      return monthlyTable.map((m) => ({
        label: `T${m.month}`,
        thu: m.thu,
        chi: m.chi,
        onClick: () => {
          setMonth(m.month);
          setPeriodType('month');
        },
      }));
    }
    return activeMonths.map((m) => ({
      label: `Tháng ${m.month}`,
      thu: m.thu,
      chi: m.chi,
      onClick: () => {
        setMonth(m.month);
        setPeriodType('month');
      },
    }));
  }, [periodType, monthlyTable, activeMonths]);

  const chartMax = useMemo(() => {
    const maxVal = chartSeries.reduce((max, item) => Math.max(max, item.thu, item.chi), 0);
    return maxVal > 0 ? maxVal : 1;
  }, [chartSeries]);

  const periodTitle =
    periodType === 'month'
      ? `Tháng ${month}/${year}`
      : periodType === 'quarter'
        ? `${QUARTER_META[quarter - 1].label}/${year} (${QUARTER_META[quarter - 1].range})`
        : `Cả năm ${year}`;

  const handleExportExcel = () => {
    exportPeriodFinanceReportExcel(data, { periodType, year, month, quarter });
    onNotify(`Đã xuất báo cáo tổng hợp thu chi ${periodTitle} ra file Excel.`);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Formal Print-Only Vietnamese Administrative Header */}
      <div className="hidden print:block print:mb-6">
        <div className="flex items-start justify-between text-sm">
          <div className="text-center">
            <p className="font-semibold uppercase">
              {data.info.dang?.trim() || 'ĐẢNG BỘ CẤP TRÊN'}
            </p>
            <p className="font-bold uppercase">
              {data.info.name?.trim() || 'CHI BỘ'}
            </p>
            <div className="mx-auto mt-1 h-px w-24 bg-neutral-900" />
          </div>
          <div className="text-center">
            <p className="font-bold uppercase">ĐẢNG CỘNG SẢN VIỆT NAM</p>
            <p className="mt-0.5 text-xs italic">
              Ngày {now.getDate()} tháng {now.getMonth() + 1} năm {now.getFullYear()}
            </p>
          </div>
        </div>
        <div className="mt-6 text-center">
          <h1 className="text-lg font-bold uppercase">
            BÁO CÁO TỔNG HỢP THU – CHI QUỸ CHI BỘ
          </h1>
          <p className="mt-1 text-sm font-medium">Kỳ báo cáo: {periodTitle}</p>
        </div>
      </div>

      {/* Controls Bar (hidden when printing) */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 print:hidden dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
              Báo cáo tổng hợp Thu – Chi
            </h1>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
              Theo dõi biến động quỹ Chi bộ theo tháng, quý và năm · Kỳ đang xem:{' '}
              <strong className="font-semibold text-neutral-800 dark:text-neutral-200">
                {periodTitle}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
            >
              <Printer className="h-4 w-4" />
              In báo cáo
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-800 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Xuất Excel kỳ này
            </button>
          </div>
        </div>

        {/* Period Switcher & Selectors */}
        <div className="mt-5 flex flex-col justify-between gap-3 border-t border-neutral-200 pt-4 sm:flex-row sm:items-center dark:border-neutral-800">
          <div
            className="inline-flex rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900"
            role="tablist"
            aria-label="Chọn kỳ báo cáo"
          >
            {(
              [
                { value: 'month', label: 'Theo Tháng' },
                { value: 'quarter', label: 'Theo Quý' },
                { value: 'year', label: 'Theo Năm' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={periodType === opt.value}
                onClick={() => setPeriodType(opt.value)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  periodType === opt.value
                    ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {periodType === 'month' && (
              <select
                aria-label="Chọn tháng báo cáo"
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="h-10 rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              >
                {Array.from({ length: 12 }, (_, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    Tháng {idx + 1}
                  </option>
                ))}
              </select>
            )}

            {periodType === 'quarter' && (
              <select
                aria-label="Chọn quý báo cáo"
                value={quarter}
                onChange={(e) => setQuarter(Number(e.target.value))}
                className="h-10 rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              >
                {QUARTER_META.map((q) => (
                  <option key={q.value} value={q.value}>
                    {q.label} ({q.range})
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center gap-2">
              <label
                htmlFor="report-year"
                className="text-xs font-medium text-neutral-500 whitespace-nowrap dark:text-neutral-400"
              >
                Năm
              </label>
              <input
                id="report-year"
                type="number"
                min={1930}
                max={2100}
                value={year}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v >= 1930 && v <= 2100) setYear(v);
                }}
                className="font-mono-num h-10 w-24 rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </div>
          </div>
        </div>
      </section>

      {/* KPI Summary Strip (5 financial indicators) */}
      <section className="grid grid-cols-1 divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white sm:grid-cols-2 lg:grid-cols-5 lg:divide-x lg:divide-y-0 dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="p-4">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Tồn đầu kỳ
          </p>
          <p className="font-mono-num mt-1.5 text-lg font-bold text-neutral-900 dark:text-neutral-100">
            {formatVnd(periodMetrics.openBal)}
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Tổng thu trong kỳ
          </p>
          <p className="font-mono-num mt-1.5 text-lg font-bold text-emerald-700 dark:text-emerald-400">
            {formatVnd(periodMetrics.thu)}
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Tổng chi trong kỳ
          </p>
          <p className="font-mono-num mt-1.5 text-lg font-bold text-red-700 dark:text-red-400">
            {formatVnd(periodMetrics.chi)}
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Chênh lệch Thu – Chi
          </p>
          <p
            className={`font-mono-num mt-1.5 flex items-center gap-1 text-lg font-bold ${
              periodMetrics.delta >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-700 dark:text-red-400'
            }`}
          >
            {periodMetrics.delta >= 0 ? (
              <TrendingUp className="h-4 w-4 shrink-0" />
            ) : (
              <TrendingDown className="h-4 w-4 shrink-0" />
            )}
            <span>
              {periodMetrics.delta > 0 ? '+' : ''}
              {formatVnd(periodMetrics.delta)}
            </span>
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Tồn cuối kỳ
          </p>
          <p className="font-mono-num mt-1.5 text-lg font-bold text-neutral-900 dark:text-neutral-100">
            {formatVnd(periodMetrics.closeBal)}
          </p>
        </div>
      </section>

      {/* Bar Chart Comparison (for Quarter & Year views) */}
      {periodType !== 'month' && (
        <section className="rounded-xl border border-neutral-200 bg-white p-5 print:break-inside-avoid dark:border-neutral-800 dark:bg-[#191C22]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                Biểu đồ đối chiếu Thu – Chi ({periodTitle})
              </h2>
              <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                Bấm vào cột bất kỳ để xem chi tiết báo cáo của tháng đó.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-neutral-600 dark:text-neutral-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
                Thu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-red-600" aria-hidden="true" />
                Chi
              </span>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <div className="flex h-48 min-w-[420px] items-end justify-between gap-2 border-b border-neutral-200 pb-2 dark:border-neutral-800">
              {chartSeries.map((col) => {
                const thuPct = col.thu > 0 ? Math.max(4, Math.round((col.thu / chartMax) * 100)) : 0;
                const chiPct = col.chi > 0 ? Math.max(4, Math.round((col.chi / chartMax) * 100)) : 0;
                return (
                  <button
                    key={col.label}
                    type="button"
                    onClick={col.onClick}
                    title={`${col.label}: Thu ${formatVnd(col.thu)} | Chi ${formatVnd(col.chi)}`}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5 rounded-md px-1 pt-2 transition-colors hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-red-700 dark:hover:bg-neutral-900/50"
                  >
                    <div className="flex h-full w-full items-end justify-center gap-1">
                      <div
                        className="w-3 max-w-[18px] rounded-t-xs bg-emerald-600/90 transition-opacity group-hover:bg-emerald-600 sm:w-4"
                        style={{ height: `${thuPct}%` }}
                      />
                      <div
                        className="w-3 max-w-[18px] rounded-t-xs bg-red-600/85 transition-opacity group-hover:bg-red-600 sm:w-4"
                        style={{ height: `${chiPct}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                      {col.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Quarterly Summary Table (shown in Annual Report) */}
      {periodType === 'year' && (
        <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white print:break-inside-avoid dark:border-neutral-800 dark:bg-[#191C22]">
          <div className="border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Tổng hợp theo 4 Quý năm {year}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50/80 text-xs font-semibold text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-400">
                  <th className="px-4 py-3 whitespace-nowrap">Quý</th>
                  <th className="px-4 py-3 whitespace-nowrap">Giai đoạn</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Số khoản</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Tồn đầu quý</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Tổng thu</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Tổng chi</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Chênh lệch</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Tồn cuối quý</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {quarterlyTable.map((q) => (
                  <tr
                    key={q.value}
                    onClick={() => {
                      setQuarter(q.value);
                      setPeriodType('quarter');
                    }}
                    className="cursor-pointer transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900/40"
                  >
                    <td className="px-4 py-3 font-semibold text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                      {q.label}
                    </td>
                    <td className="px-4 py-3 text-neutral-600 whitespace-nowrap dark:text-neutral-400">
                      {q.range}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right text-neutral-600 dark:text-neutral-400">
                      {q.count}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right text-neutral-700 whitespace-nowrap dark:text-neutral-300">
                      {formatVnd(q.openBal)}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right text-emerald-700 whitespace-nowrap dark:text-emerald-400">
                      {formatVnd(q.thu)}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right text-red-700 whitespace-nowrap dark:text-red-400">
                      {formatVnd(q.chi)}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right font-medium text-neutral-800 whitespace-nowrap dark:text-neutral-200">
                      {q.delta > 0 ? '+' : ''}
                      {formatVnd(q.delta)}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right font-semibold text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                      {formatVnd(q.closeBal)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-neutral-50 font-semibold dark:bg-neutral-900/70">
                  <td className="px-4 py-3 text-neutral-900 dark:text-neutral-100" colSpan={2}>
                    Tổng cộng năm {year}
                  </td>
                  <td className="font-mono-num px-4 py-3 text-right text-neutral-800 dark:text-neutral-200">
                    {periodMetrics.count}
                  </td>
                  <td className="font-mono-num px-4 py-3 text-right text-neutral-800 whitespace-nowrap dark:text-neutral-200">
                    {formatVnd(periodMetrics.openBal)}
                  </td>
                  <td className="font-mono-num px-4 py-3 text-right text-emerald-700 whitespace-nowrap dark:text-emerald-400">
                    {formatVnd(periodMetrics.thu)}
                  </td>
                  <td className="font-mono-num px-4 py-3 text-right text-red-700 whitespace-nowrap dark:text-red-400">
                    {formatVnd(periodMetrics.chi)}
                  </td>
                  <td className="font-mono-num px-4 py-3 text-right text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                    {periodMetrics.delta > 0 ? '+' : ''}
                    {formatVnd(periodMetrics.delta)}
                  </td>
                  <td className="font-mono-num px-4 py-3 text-right text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                    {formatVnd(periodMetrics.closeBal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Monthly Breakdown Table (shown in Quarter & Year views) */}
      {periodType !== 'month' && (
        <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white print:break-inside-avoid dark:border-neutral-800 dark:bg-[#191C22]">
          <div className="border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Tổng hợp theo từng tháng ({periodTitle})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50/80 text-xs font-semibold text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-400">
                  <th className="px-4 py-3 whitespace-nowrap">Tháng</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Số khoản</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Tồn đầu tháng</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Tổng thu</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Tổng chi</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Chênh lệch</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Tồn cuối tháng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {activeMonths.map((row) => (
                  <tr
                    key={row.month}
                    onClick={() => {
                      setMonth(row.month);
                      setPeriodType('month');
                    }}
                    className="cursor-pointer transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900/40"
                  >
                    <td className="px-4 py-2.5 font-medium text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                      Tháng {row.month}/{year}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-neutral-600 dark:text-neutral-400">
                      {row.count}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-neutral-700 whitespace-nowrap dark:text-neutral-300">
                      {formatVnd(row.openBal)}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-emerald-700 whitespace-nowrap dark:text-emerald-400">
                      {formatVnd(row.thu)}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-red-700 whitespace-nowrap dark:text-red-400">
                      {formatVnd(row.chi)}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right text-neutral-800 whitespace-nowrap dark:text-neutral-200">
                      {row.delta > 0 ? '+' : ''}
                      {formatVnd(row.delta)}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right font-semibold text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                      {formatVnd(row.closeBal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Category Breakdown Grid (2 balanced columns: Cơ cấu Thu & Cơ cấu Chi) */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2 print:break-inside-avoid">
        {/* Income Categories */}
        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#191C22]">
          <div className="flex items-center justify-between border-b border-neutral-200 pb-3 dark:border-neutral-800">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Cơ cấu các khoản Thu
            </h2>
            <span className="font-mono-num text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              {formatVnd(periodMetrics.thu)}
            </span>
          </div>
          {categoryBreakdown.thu.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
              Chưa phát sinh khoản thu nào trong kỳ này.
            </p>
          ) : (
            <div className="mt-4 space-y-3.5">
              {categoryBreakdown.thu.map((item) => {
                const pct =
                  periodMetrics.thu > 0
                    ? Math.round((item.total / periodMetrics.thu) * 1000) / 10
                    : 0;
                return (
                  <div key={item.cat}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium text-neutral-800 dark:text-neutral-200">
                        {item.cat}{' '}
                        <span className="text-xs font-normal text-neutral-400">
                          ({item.count} khoản)
                        </span>
                      </span>
                      <span className="font-mono-num text-xs font-semibold text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                        {formatVnd(item.total)}{' '}
                        <span className="font-normal text-neutral-500">· {pct}%</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Expense Categories */}
        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#191C22]">
          <div className="flex items-center justify-between border-b border-neutral-200 pb-3 dark:border-neutral-800">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Cơ cấu các khoản Chi
            </h2>
            <span className="font-mono-num text-sm font-semibold text-red-700 dark:text-red-400">
              {formatVnd(periodMetrics.chi)}
            </span>
          </div>
          {categoryBreakdown.chi.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
              Chưa phát sinh khoản chi nào trong kỳ này.
            </p>
          ) : (
            <div className="mt-4 space-y-3.5">
              {categoryBreakdown.chi.map((item) => {
                const pct =
                  periodMetrics.chi > 0
                    ? Math.round((item.total / periodMetrics.chi) * 1000) / 10
                    : 0;
                return (
                  <div key={item.cat}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium text-neutral-800 dark:text-neutral-200">
                        {item.cat}{' '}
                        <span className="text-xs font-normal text-neutral-400">
                          ({item.count} khoản)
                        </span>
                      </span>
                      <span className="font-mono-num text-xs font-semibold text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                        {formatVnd(item.total)}{' '}
                        <span className="font-normal text-neutral-500">· {pct}%</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                      <div
                        className="h-full rounded-full bg-red-600"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Detailed Ledger for Selected Period */}
      <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <div>
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Chi tiết phát sinh ({periodTitle})
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Tổng cộng <span className="font-mono-num font-semibold">{periodTx.length}</span> khoản
              thu chi trong kỳ.
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateToFinance}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 hover:text-red-800 whitespace-nowrap print:hidden dark:text-red-400 dark:hover:text-red-300"
          >
            Nhập / sửa khoản thu chi
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/80 text-xs font-semibold text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-400">
                <th className="w-12 px-4 py-3 text-center">STT</th>
                <th className="px-4 py-3 whitespace-nowrap">Tháng</th>
                <th className="px-4 py-3 whitespace-nowrap">Ngày</th>
                <th className="px-4 py-3 whitespace-nowrap">Loại</th>
                <th className="px-4 py-3 whitespace-nowrap">Danh mục</th>
                <th className="px-4 py-3 whitespace-nowrap">Nội dung</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Số tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {periodTx.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400"
                  >
                    Chưa có giao dịch nào trong {periodTitle}.
                  </td>
                </tr>
              ) : (
                periodTx.map((tx, idx) => (
                  <tr key={tx.docId || tx.id} className="hover:bg-neutral-50/80 dark:hover:bg-neutral-900/40">
                    <td className="font-mono-num px-4 py-2.5 text-center text-xs text-neutral-500">
                      {idx + 1}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-xs text-neutral-600 whitespace-nowrap dark:text-neutral-400">
                      T{tx.m}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-xs text-neutral-600 whitespace-nowrap dark:text-neutral-400">
                      {formatDateVi(tx.d) || '—'}
                    </td>
                    <td
                      className={`px-4 py-2.5 font-semibold whitespace-nowrap ${
                        tx.t === 'Thu'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {tx.t}
                    </td>
                    <td className="px-4 py-2.5 text-neutral-800 whitespace-nowrap dark:text-neutral-200">
                      {tx.c}
                    </td>
                    <td className="px-4 py-2.5 text-neutral-600 dark:text-neutral-300">
                      {tx.n || '—'}
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right font-medium text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                      {formatVnd(tx.a)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Formal Print-Only Signature Block */}
      <div className="hidden print:mt-10 print:grid print:grid-cols-2 print:gap-8 print:text-center print:text-sm">
        <div>
          <p className="font-semibold uppercase">Người lập biểu</p>
          <p className="text-xs italic text-neutral-500">(Ký, ghi rõ họ tên)</p>
        </div>
        <div>
          <p className="font-semibold uppercase">TM. Chi bộ — Bí thư</p>
          <p className="text-xs italic text-neutral-500">(Ký, ghi rõ họ tên)</p>
          {data.info.bt && <p className="mt-16 font-semibold">{data.info.bt}</p>}
        </div>
      </div>
    </div>
  );
}
