import React, { useRef } from 'react';
import { Download, FileSpreadsheet, FolderSync, Upload } from 'lucide-react';
import { ChiBoData } from '../types/chibo';
import { downloadMemberTemplate, exportAnnualExcel } from '../utils/excel';
import { triggerBlobDownload } from '../utils/format';

interface BackupTabProps {
  data: ChiBoData;
  syncFileName: string | null;
  syncNote: string;
  onPickSyncFile: () => void;
  onImportJson: (nextData: ChiBoData) => void;
  onNotify: (message: string) => void;
}

export function BackupTab({
  data,
  syncFileName,
  syncNote,
  onPickSyncFile,
  onImportJson,
  onNotify,
}: BackupTabProps) {
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const currentYear = new Date().getFullYear();

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    triggerBlobDownload(blob, 'chi-bo-du-lieu.json');
    onNotify('Đã tải bản sao lưu chi-bo-du-lieu.json.');
  };

  const handleUploadJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<ChiBoData>;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Invalid JSON');
      }
      const normalized: ChiBoData = {
        info: parsed.info && typeof parsed.info === 'object' ? parsed.info : {},
        mem: Array.isArray(parsed.mem) ? parsed.mem : [],
        tx: Array.isArray(parsed.tx) ? parsed.tx : [],
        cv: Array.isArray(parsed.cv) ? parsed.cv : [],
        open: parsed.open && typeof parsed.open === 'object' ? parsed.open : {},
        t: Date.now(),
      };
      onImportJson(normalized);
      onNotify(
        `Đã nạp dữ liệu từ ${file.name} (${normalized.mem.length} đảng viên, ${normalized.tx.length} khoản thu chi, ${normalized.cv.length} công văn).`
      );
    } catch {
      onNotify('File JSON sao lưu không hợp lệ.');
    } finally {
      if (jsonInputRef.current) jsonInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#191C22]">
        <h1 className="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
          Lưu trữ & Đồng bộ dữ liệu
        </h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          {syncNote}
        </p>

        {syncFileName && (
          <p className="mt-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            Đang tự động ghi đồng bộ vào file: <span className="font-mono-num">{syncFileName}</span>
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onPickSyncFile}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-800 whitespace-nowrap"
          >
            <FolderSync className="h-4 w-4" />
            Chọn file tự động lưu (OneDrive / Drive)
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
          >
            <Download className="h-4 w-4" />
            Tải bản sao lưu (.json)
          </button>

          <input
            ref={jsonInputRef}
            type="file"
            accept=".json"
            onChange={handleUploadJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
          >
            <Upload className="h-4 w-4" />
            Nạp từ file sao lưu (.json)
          </button>
        </div>

        <p className="mt-4 text-xs text-neutral-500 dark:text-neutral-400">
          Mẹo: Chọn file nằm trong thư mục đã đồng bộ của OneDrive hoặc Google Drive trên máy tính;
          mỗi lần bạn nhập liệu, file được tự động ghi đè sau ~1 giây và đồng bộ lên đám mây. Định
          dạng sao lưu JSON tương thích hoàn toàn với phiên bản phần mềm Quản lý Chi bộ trước đó.
        </p>
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#191C22]">
        <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
          Xuất báo cáo & Biểu mẫu Excel
        </h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          Tải file mẫu danh sách đảng viên để nhập liệu nhanh hoặc xuất toàn bộ hồ sơ Chi bộ ra
          Excel.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              downloadMemberTemplate();
              onNotify('Đã tải file mẫu mau-danh-sach-dang-vien.xlsx.');
            }}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
          >
            <Download className="h-4 w-4" />
            Tải file Excel mẫu đảng viên
          </button>

          <button
            type="button"
            onClick={() => {
              exportAnnualExcel(data, currentYear);
              onNotify(`Đã xuất báo cáo Excel năm ${currentYear}.`);
            }}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Xuất hồ sơ Excel cả năm {currentYear}
          </button>
        </div>
      </section>
    </div>
  );
}
