import React, { useRef } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  FileSpreadsheet,
  FolderSync,
  LogIn,
  LogOut,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ChiBoData } from '../types/chibo';
import { downloadMemberTemplate, exportAnnualExcel } from '../utils/excel';
import { triggerBlobDownload } from '../utils/format';

interface BackupTabProps {
  data: ChiBoData;
  user: User | null;
  authReady: boolean;
  cloudSyncing: boolean;
  lastCloudSyncAt: number | null;
  syncFileName: string | null;
  syncNote: string;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onPushAllToCloud: () => void;
  onReloadFromCloud: () => void;
  onPickSyncFile: () => void;
  onImportJson: (nextData: ChiBoData) => void;
  onNotify: (message: string) => void;
}

export function BackupTab({
  data,
  user,
  authReady,
  cloudSyncing,
  lastCloudSyncAt,
  syncFileName,
  syncNote,
  onSignInGoogle,
  onSignOut,
  onPushAllToCloud,
  onReloadFromCloud,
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
        vouchers: Array.isArray(parsed.vouchers) ? parsed.vouchers : [],
        t: Date.now(),
      };
      onImportJson(normalized);
      onNotify(
        `Đã nạp dữ liệu từ ${file.name} (${normalized.mem.length} đảng viên, ${normalized.tx.length} khoản thu chi, ${normalized.vouchers?.length || 0} chứng từ, ${normalized.cv.length} công văn).`
      );
    } catch {
      onNotify('File JSON sao lưu không hợp lệ.');
    } finally {
      if (jsonInputRef.current) jsonInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Cloud Database Persistence (Firebase Firestore) */}
      <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex items-center gap-2">
              {user ? (
                <Cloud className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <CloudOff className="h-5 w-5 text-neutral-400" />
              )}
              <h1 className="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
                Lưu trữ đám mây hệ thống
              </h1>
            </div>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {user
                ? 'Dữ liệu Chi bộ được lưu bảo mật trên cơ sở dữ liệu đám mây theo tài khoản Google của bạn và tự động đồng bộ giữa các thiết bị.'
                : 'Đăng nhập bằng tài khoản Google để bật lưu trữ cơ sở dữ liệu đám mây và đồng bộ hồ sơ Chi bộ trên nhiều thiết bị.'}
            </p>
          </div>

          {authReady && (
            <div className="shrink-0">
              {user ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                >
                  <LogOut className="h-4 w-4" />
                  Đăng xuất
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-800 whitespace-nowrap"
                >
                  <LogIn className="h-4 w-4" />
                  Đăng nhập Google
                </button>
              )}
            </div>
          )}
        </div>

        {/* Clean metadata summary (no static pills) */}
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-neutral-200 pt-4 text-xs text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
          <span>
            Trạng thái:{' '}
            <strong className="font-semibold text-neutral-900 dark:text-neutral-100">
              {!authReady
                ? 'Đang kiểm tra kết nối...'
                : cloudSyncing
                  ? 'Đang đồng bộ đám mây...'
                  : user
                    ? `Đã kết nối (${user.email})`
                    : 'Chỉ lưu cục bộ trên trình duyệt'}
            </strong>
          </span>
          {lastCloudSyncAt && user && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                Đồng bộ gần nhất: {new Date(lastCloudSyncAt).toLocaleTimeString('vi-VN')}
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">
            {data.mem.length} đảng viên · {data.tx.length} khoản thu chi ·{' '}
            {data.vouchers?.length || 0} chứng từ · {data.cv.length} công văn
          </span>
        </div>

        {user && (
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={cloudSyncing}
              onClick={onPushAllToCloud}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-neutral-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50 whitespace-nowrap dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
            >
              <Upload className="h-4 w-4" />
              Đẩy toàn bộ lên đám mây
            </button>

            <button
              type="button"
              disabled={cloudSyncing}
              onClick={onReloadFromCloud}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-50 disabled:opacity-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
            >
              <RefreshCw className={`h-4 w-4 ${cloudSyncing ? 'animate-spin' : ''}`} />
              Tải lại từ đám mây
            </button>
          </div>
        )}
      </section>

      {/* Local File Sync & JSON Backup */}
      <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#191C22]">
        <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
          Sao lưu tệp cục bộ & Đồng bộ ổ đĩa (JSON)
        </h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{syncNote}</p>

        {syncFileName && (
          <p className="mt-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            Đang tự động ghi vào file: <span className="font-mono-num">{syncFileName}</span>
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onPickSyncFile}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-50 whitespace-nowrap dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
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
          Bản sao lưu .json tương thích hoàn toàn với phiên bản phần mềm trước đó; nếu bạn đang đăng
          nhập Google, dữ liệu sau khi nạp sẽ tự động được đồng bộ lên đám mây.
        </p>
      </section>

      {/* Excel Reports & Templates */}
      <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#191C22]">
        <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
          Xuất báo cáo & Biểu mẫu Excel
        </h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          Tải file mẫu danh sách đảng viên hoặc xuất toàn bộ hồ sơ Chi bộ kèm bảng tổng hợp theo
          tháng và quý.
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
