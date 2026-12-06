import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  FileText,
  HardDrive,
  Menu,
  Moon,
  Sun,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { BackupTab } from './components/BackupTab';
import { BranchInfoTab } from './components/BranchInfoTab';
import { DispatchTab } from './components/DispatchTab';
import { FinanceTab } from './components/FinanceTab';
import { MembersTab } from './components/MembersTab';
import {
  ChiBoData,
  ChiBoInfo,
  Dispatch,
  PartyMember,
  STORAGE_KEY,
  TabKey,
  Transaction,
} from './types/chibo';
import { createId } from './utils/format';

interface FileSystemWritableFileStreamLike {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

interface FileSystemFileHandleLike {
  name: string;
  createWritable: () => Promise<FileSystemWritableFileStreamLike>;
}

const DEFAULT_DATA: ChiBoData = {
  info: {},
  mem: [],
  tx: [],
  cv: [],
  open: {},
};

function loadInitialData(): ChiBoData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DATA;
    const parsed = JSON.parse(raw) as Partial<ChiBoData>;
    return {
      info: parsed.info && typeof parsed.info === 'object' ? parsed.info : {},
      mem: Array.isArray(parsed.mem)
        ? parsed.mem.map((m) => ({
            ...m,
            id: m.id || createId(),
          }))
        : [],
      tx: Array.isArray(parsed.tx) ? parsed.tx : [],
      cv: Array.isArray(parsed.cv) ? parsed.cv : [],
      open: parsed.open && typeof parsed.open === 'object' ? parsed.open : {},
      t: parsed.t,
    };
  } catch {
    return DEFAULT_DATA;
  }
}

const NAV_ITEMS: Array<{
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'members', label: 'Đảng viên', icon: Users },
  { key: 'info', label: 'Thông tin Chi bộ', icon: Building2 },
  { key: 'finance', label: 'Thu – Chi', icon: Wallet },
  { key: 'dispatch', label: 'Công văn', icon: FileText },
  { key: 'backup', label: 'Sao lưu', icon: HardDrive },
];

export default function App() {
  const [data, setData] = useState<ChiBoData>(loadInitialData);
  const [activeTab, setActiveTab] = useState<TabKey>('members');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('chibo_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const fileHandleRef = useRef<FileSystemFileHandleLike | null>(null);
  const [syncFileName, setSyncFileName] = useState<string | null>(null);
  const [syncNote, setSyncNote] = useState<string>(
    'Mọi thay đổi tự động lưu vào trình duyệt sau mỗi thao tác.'
  );
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('chibo_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4200);
  }, []);

  const persistData = useCallback((nextData: ChiBoData) => {
    const stamped: ChiBoData = { ...nextData, t: Date.now() };
    setData(stamped);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stamped));
    } catch {
      // ignore quota errors
    }

    if (fileHandleRef.current) {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = window.setTimeout(async () => {
        if (!fileHandleRef.current) return;
        try {
          const writable = await fileHandleRef.current.createWritable();
          await writable.write(JSON.stringify(stamped, null, 2));
          await writable.close();
          setSyncNote(
            `Đã tự động lưu lúc ${new Date().toLocaleTimeString('vi-VN')} (Trình duyệt + File).`
          );
        } catch {
          setSyncNote('Không thể ghi vào file đồng bộ. Hãy chọn lại file hoặc tải bản sao lưu.');
        }
      }, 800);
    }
  }, []);

  const handlePickSyncFile = async () => {
    const picker = (
      window as unknown as {
        showSaveFilePicker?: (options: unknown) => Promise<FileSystemFileHandleLike>;
      }
    ).showSaveFilePicker;

    if (!picker) {
      setSyncNote(
        'Trình duyệt hoặc khung hiện tại không hỗ trợ ghi file trực tiếp. Hãy dùng "Tải bản sao lưu (.json)" và lưu vào thư mục OneDrive/Drive.'
      );
      return;
    }

    try {
      const handle = await picker({
        suggestedName: 'chi-bo-du-lieu.json',
        types: [
          {
            description: 'JSON',
            accept: { 'application/json': ['.json'] },
          },
        ],
      });
      fileHandleRef.current = handle;
      setSyncFileName(handle.name);
      const writable = await handle.createWritable();
      await writable.write(JSON.stringify(data, null, 2));
      await writable.close();
      setSyncNote(`Đã kết nối và ghi dữ liệu vào file ${handle.name}.`);
      notify(`Đã bật tự động lưu vào ${handle.name}.`);
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setSyncNote(
          'Khung hiện tại không cho phép ghi file trực tiếp. Hãy dùng "Tải bản sao lưu (.json)" để lưu thủ công.'
        );
      }
    }
  };

  const handleChangeMembers = (nextMembers: PartyMember[]) => {
    persistData({ ...data, mem: nextMembers });
  };

  const handleChangeInfo = (nextInfo: ChiBoInfo) => {
    persistData({ ...data, info: nextInfo });
  };

  const handleAddTransaction = (tx: Transaction) => {
    persistData({ ...data, tx: [...data.tx, tx] });
  };

  const handleDeleteTransaction = (id: number) => {
    persistData({ ...data, tx: data.tx.filter((t) => t.id !== id) });
    notify('Đã xóa khoản thu chi.');
  };

  const handleChangeOpeningBalance = (year: number, amount: number) => {
    persistData({
      ...data,
      open: { ...data.open, [String(year)]: amount },
    });
  };

  const handleAddDispatch = (dispatch: Dispatch) => {
    persistData({ ...data, cv: [...data.cv, dispatch] });
  };

  const handleDeleteDispatch = (id: number) => {
    persistData({ ...data, cv: data.cv.filter((c) => c.id !== id) });
    notify('Đã xóa công văn.');
  };

  const handleImportJson = (nextData: ChiBoData) => {
    persistData(nextData);
  };

  const activeNav = NAV_ITEMS.find((item) => item.key === activeTab)!;

  const openQuickImport = () => {
    setActiveTab('members');
    setImportModalOpen(true);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#F8F9FA] text-neutral-900 dark:bg-[#111317] dark:text-neutral-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-neutral-200 bg-white lg:flex dark:border-neutral-800 dark:bg-[#191C22]">
        <div className="flex h-14 items-center border-b border-neutral-200 px-5 dark:border-neutral-800">
          <span className="flex items-center gap-2 text-base font-bold tracking-tight text-neutral-900 whitespace-nowrap dark:text-neutral-100">
            <span className="text-red-700 dark:text-red-500" aria-hidden="true">
              ☭
            </span>
            Quản lý Chi bộ
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`flex h-10 w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                    : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800/70 dark:hover:text-neutral-100'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.key === 'members' && (
                  <span className="font-mono-num text-xs text-neutral-400 dark:text-neutral-500">
                    {data.mem.length}
                  </span>
                )}
                {item.key === 'dispatch' && data.cv.length > 0 && (
                  <span className="font-mono-num text-xs text-neutral-400 dark:text-neutral-500">
                    {data.cv.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-neutral-200 p-3 dark:border-neutral-800">
          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            className="flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 whitespace-nowrap dark:text-neutral-400 dark:hover:bg-neutral-800/70 dark:hover:text-neutral-100"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {darkMode ? 'Giao diện sáng' : 'Giao diện tối'}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-neutral-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col bg-white shadow-xl dark:bg-[#191C22]">
            <div className="flex h-14 items-center justify-between border-b border-neutral-200 px-4 dark:border-neutral-800">
              <span className="flex items-center gap-2 text-base font-bold text-neutral-900 whitespace-nowrap dark:text-neutral-100">
                <span className="text-red-700 dark:text-red-500" aria-hidden="true">
                  ☭
                </span>
                Quản lý Chi bộ
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Đóng menu"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex h-11 w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                        : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800/70 dark:hover:text-neutral-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </span>
                    {item.key === 'members' && (
                      <span className="font-mono-num text-xs text-neutral-400">
                        {data.mem.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-neutral-200 p-3 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setDarkMode((prev) => !prev)}
                className="flex h-11 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                {darkMode ? 'Giao diện sáng' : 'Giao diện tối'}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Contextual Top Bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-neutral-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 dark:border-neutral-800 dark:bg-[#191C22]/95">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 lg:hidden dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden truncate text-neutral-500 sm:inline dark:text-neutral-400">
                {data.info.name?.trim() || 'Hồ sơ Chi bộ'}
              </span>
              <span className="hidden text-neutral-300 sm:inline dark:text-neutral-700">/</span>
              <span className="truncate font-semibold text-neutral-900 dark:text-neutral-100">
                {activeNav.label}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={openQuickImport}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-red-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Cập nhật Excel
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {activeTab === 'members' && (
            <MembersTab
              members={data.mem}
              branchName={data.info.name}
              onChangeMembers={handleChangeMembers}
              onNotify={notify}
              importModalOpen={importModalOpen}
              onOpenImportModal={() => setImportModalOpen(true)}
              onCloseImportModal={() => setImportModalOpen(false)}
            />
          )}

          {activeTab === 'info' && (
            <BranchInfoTab
              data={data}
              onChangeInfo={handleChangeInfo}
              onNavigate={setActiveTab}
              onQuickImportExcel={openQuickImport}
            />
          )}

          {activeTab === 'finance' && (
            <FinanceTab
              data={data}
              onAddTransaction={handleAddTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              onChangeOpeningBalance={handleChangeOpeningBalance}
              onNotify={notify}
            />
          )}

          {activeTab === 'dispatch' && (
            <DispatchTab
              dispatches={data.cv}
              onAddDispatch={handleAddDispatch}
              onDeleteDispatch={handleDeleteDispatch}
              onNotify={notify}
            />
          )}

          {activeTab === 'backup' && (
            <BackupTab
              data={data}
              syncFileName={syncFileName}
              syncNote={syncNote}
              onPickSyncFile={handlePickSyncFile}
              onImportJson={handleImportJson}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Action Confirmation Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-4 z-50 flex max-w-md items-center gap-2.5 rounded-lg border border-neutral-200 bg-neutral-900 px-4 py-3 text-sm text-white shadow-lg dark:border-neutral-700 dark:bg-neutral-100 dark:text-neutral-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 dark:text-emerald-700" />
          <span className="leading-snug">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Đóng thông báo"
            className="ml-1 rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
