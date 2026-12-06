import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Plus, Trash2 } from 'lucide-react';
import {
  ChiBoData,
  TX_CATEGORIES,
  Transaction,
  TransactionType,
} from '../types/chibo';
import { exportAnnualExcel } from '../utils/excel';
import { formatDateVi, formatVnd } from '../utils/format';

interface FinanceTabProps {
  data: ChiBoData;
  onAddTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: number) => void;
  onChangeOpeningBalance: (year: number, amount: number) => void;
  onNotify: (message: string) => void;
}

function getDefaultDateForMonth(year: number, month: number): string {
  const now = new Date();
  const day = Math.min(now.getDate(), 28);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function FinanceTab({
  data,
  onAddTransaction,
  onDeleteTransaction,
  onChangeOpeningBalance,
  onNotify,
}: FinanceTabProps) {
  const now = new Date();
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [year, setYear] = useState<number>(now.getFullYear());

  const [type, setType] = useState<TransactionType>('Thu');
  const [category, setCategory] = useState<string>(TX_CATEGORIES.Thu[0]);
  const [amount, setAmount] = useState<string>('');
  const [date, setDate] = useState<string>(() =>
    getDefaultDateForMonth(now.getFullYear(), now.getMonth() + 1)
  );
  const [note, setNote] = useState<string>('');

  const handleMonthChange = (nextMonth: number) => {
    setMonth(nextMonth);
    setDate(getDefaultDateForMonth(year, nextMonth));
  };

  const handleYearChange = (nextYear: number) => {
    if (!Number.isFinite(nextYear) || nextYear < 1930 || nextYear > 2100) return;
    setYear(nextYear);
    setDate(getDefaultDateForMonth(nextYear, month));
  };

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setCategory(TX_CATEGORIES[nextType][0]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return;

    onAddTransaction({
      id: Date.now(),
      y: year,
      m: month,
      t: type,
      c: category,
      a: numericAmount,
      d: date,
      n: note.trim(),
    });
    setAmount('');
    setNote('');
    onNotify(`Đã thêm khoản ${type.toLowerCase()} ${formatVnd(numericAmount)}.`);
  };

  const monthTransactions = useMemo(() => {
    return data.tx
      .filter((x) => x.y === year && x.m === month)
      .sort((a, b) => (a.d || '').localeCompare(b.d || ''));
  }, [data.tx, year, month]);

  const monthIncome = useMemo(
    () =>
      monthTransactions
        .filter((x) => x.t === 'Thu')
        .reduce((sum, x) => sum + x.a, 0),
    [monthTransactions]
  );

  const monthExpense = useMemo(
    () =>
      monthTransactions
        .filter((x) => x.t === 'Chi')
        .reduce((sum, x) => sum + x.a, 0),
    [monthTransactions]
  );

  const openingBalance = Number(data.open[String(year)] || 0);

  const annualSummary = useMemo(() => {
    let running = openingBalance;
    const rows: Array<{
      month: number;
      income: number;
      expense: number;
      closing: number;
    }> = [];
    for (let m = 1; m <= 12; m++) {
      const mList = data.tx.filter((x) => x.y === year && x.m === m);
      const inc = mList
        .filter((x) => x.t === 'Thu')
        .reduce((s, x) => s + x.a, 0);
      const exp = mList
        .filter((x) => x.t === 'Chi')
        .reduce((s, x) => s + x.a, 0);
      running += inc - exp;
      rows.push({ month: m, income: inc, expense: exp, closing: running });
    }
    return rows;
  }, [data.tx, year, openingBalance]);

  const handleExportAnnual = () => {
    exportAnnualExcel(data, year);
    onNotify(`Đã xuất báo cáo Excel cả năm ${year} (chi-bo-${year}.xlsx).`);
  };

  return (
    <div className="space-y-6">
      {/* Period & Opening Balance Controls */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="grid flex-1 grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label
                htmlFor="fin-month"
                className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
              >
                Tháng
              </label>
              <select
                id="fin-month"
                value={month}
                onChange={(e) => handleMonthChange(Number(e.target.value))}
                className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              >
                {Array.from({ length: 12 }, (_, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    Tháng {idx + 1}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="fin-year"
                className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
              >
                Năm
              </label>
              <input
                id="fin-year"
                type="number"
                value={year}
                onChange={(e) => handleYearChange(Number(e.target.value))}
                className="font-mono-num h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </div>

            <div>
              <label
                htmlFor="fin-open"
                className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
              >
                Quỹ tồn đầu năm (đ)
              </label>
              <input
                id="fin-open"
                type="number"
                min={0}
                value={openingBalance || ''}
                onChange={(e) =>
                  onChangeOpeningBalance(year, Math.max(0, Number(e.target.value) || 0))
                }
                placeholder="0"
                className="font-mono-num h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportAnnual}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-800 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Xuất Excel cả năm
          </button>
        </div>
      </section>

      {/* Month Summary Strip */}
      <section className="grid grid-cols-1 divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="p-5">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Tổng thu tháng {month}/{year}
          </p>
          <p className="font-mono-num mt-1.5 text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatVnd(monthIncome)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Tổng chi tháng {month}/{year}
          </p>
          <p className="font-mono-num mt-1.5 text-xl font-bold text-red-700 dark:text-red-400">
            {formatVnd(monthExpense)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Chênh lệch tháng {month}/{year}
          </p>
          <p className="font-mono-num mt-1.5 text-xl font-bold text-neutral-900 dark:text-neutral-100">
            {formatVnd(monthIncome - monthExpense)}
          </p>
        </div>
      </section>

      {/* New Transaction Form */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#191C22]">
        <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
          Nhập khoản mới
        </h2>
        <form
          onSubmit={handleSubmit}
          className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-6"
        >
          <div>
            <label
              htmlFor="tx-type"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Loại
            </label>
            <select
              id="tx-type"
              value={type}
              onChange={(e) => handleTypeChange(e.target.value as TransactionType)}
              className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            >
              <option value="Thu">Thu</option>
              <option value="Chi">Chi</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="tx-cat"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Danh mục
            </label>
            <select
              id="tx-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            >
              {TX_CATEGORIES[type].map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="tx-amount"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Số tiền (đ) <span className="text-red-600">*</span>
            </label>
            <input
              id="tx-amount"
              type="number"
              min={1}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="VD: 500000"
              className="font-mono-num h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div>
            <label
              htmlFor="tx-date"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Ngày
            </label>
            <input
              id="tx-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="font-mono-num h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="tx-note"
              className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
            >
              Nội dung
            </label>
            <div className="flex gap-2">
              <input
                id="tx-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Thu đảng phí tháng..."
                className="h-10 flex-1 rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
              <button
                type="submit"
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-neutral-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 whitespace-nowrap dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
              >
                <Plus className="h-4 w-4" />
                Thêm khoản
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Monthly Details Table */}
      <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            Chi tiết tháng {month}/{year}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/80 text-xs font-semibold text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-400">
                <th className="px-4 py-3 whitespace-nowrap">Ngày</th>
                <th className="px-4 py-3 whitespace-nowrap">Loại</th>
                <th className="px-4 py-3 whitespace-nowrap">Danh mục</th>
                <th className="px-4 py-3 whitespace-nowrap">Nội dung</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Số tiền</th>
                <th className="w-16 px-4 py-3 text-right">Xóa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {monthTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400"
                  >
                    Chưa có khoản thu chi nào trong tháng {month}/{year}.
                  </td>
                </tr>
              ) : (
                monthTransactions.map((tx) => (
                  <tr
                    key={tx.id}
                    className="transition-colors hover:bg-neutral-50/80 dark:hover:bg-neutral-900/40"
                  >
                    <td className="font-mono-num px-4 py-3 text-xs text-neutral-600 whitespace-nowrap dark:text-neutral-400">
                      {formatDateVi(tx.d) || '—'}
                    </td>
                    <td
                      className={`px-4 py-3 font-semibold whitespace-nowrap ${
                        tx.t === 'Thu'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {tx.t}
                    </td>
                    <td className="px-4 py-3 text-neutral-800 whitespace-nowrap dark:text-neutral-200">
                      {tx.c}
                    </td>
                    <td className="px-4 py-3 text-neutral-600 dark:text-neutral-300">
                      {tx.n || '—'}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right font-medium text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                      {formatVnd(tx.a)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteTransaction(tx.id)}
                        aria-label="Xóa khoản thu chi"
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

      {/* Annual 12-Month Summary Table */}
      <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            Tổng hợp cả năm {year}
          </h2>
          <span className="font-mono-num text-xs text-neutral-500 dark:text-neutral-400">
            Tồn đầu năm: {formatVnd(openingBalance)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/80 text-xs font-semibold text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-400">
                <th className="px-4 py-3 whitespace-nowrap">Tháng</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Thu</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Chi</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Tồn cuối tháng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {annualSummary.map((row) => (
                <tr
                  key={row.month}
                  onClick={() => handleMonthChange(row.month)}
                  className={`cursor-pointer transition-colors ${
                    row.month === month
                      ? 'bg-red-50/60 dark:bg-red-950/20'
                      : 'hover:bg-neutral-50/80 dark:hover:bg-neutral-900/40'
                  }`}
                >
                  <td className="px-4 py-2.5 font-medium text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                    Tháng {row.month}
                  </td>
                  <td className="font-mono-num px-4 py-2.5 text-right text-emerald-700 whitespace-nowrap dark:text-emerald-400">
                    {formatVnd(row.income)}
                  </td>
                  <td className="font-mono-num px-4 py-2.5 text-right text-red-700 whitespace-nowrap dark:text-red-400">
                    {formatVnd(row.expense)}
                  </td>
                  <td className="font-mono-num px-4 py-2.5 text-right font-semibold text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                    {formatVnd(row.closing)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
