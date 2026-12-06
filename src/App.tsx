import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  Cloud,
  FileText,
  HardDrive,
  LogIn,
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
import { FinanceReportTab } from './components/FinanceReportTab';
import { FinanceTab } from './components/FinanceTab';
import { MembersTab } from './components/MembersTab';
import { auth, signInWithGoogle, signOutAccount } from './firebase';
import {
  addDispatchToCloud,
  addTransactionToCloud,
  deleteDispatchFromCloud,
  deleteTransactionFromCloud,
  deleteVoucherFromCloud,
  loadAllChiBoData,
  replaceAllCloudData,
  saveBranchProfile,
  saveOpeningBalanceToCloud,
  saveVoucherToCloud,
  syncMembersDiffToCloud,
  updateTransactionInCloud,
} from './services/chiboCloud';
import {
  ChiBoData,
  ChiBoInfo,
  Dispatch,
  PartyMember,
  STORAGE_KEY,
  TabKey,
  Transaction,
  VoucherRecord,
} from './types/chibo';
import { createId, triggerBlobDownload } from './utils/format';
import { generateVoucherDocxBlob } from './utils/vouchers';

interface FileSystemWritableFileStreamLike {
  write: (data: string | Blob) => Promise<void>;
  close: () => Promise<void>;
}

interface FileSystemFileHandleLike {
  name: string;
  createWritable: () => Promise<FileSystemWritableFileStreamLike>;
}

interface FileSystemDirectoryHandleLike {
  name: string;
  getFileHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<FileSystemFileHandleLike>;
}

const DEFAULT_DATA: ChiBoData = {
  info: {},
  mem: [],
  tx: [],
  cv: [],
  open: {},
  vouchers: [],
};

function hasMeaningfulData(d: ChiBoData): boolean {
  const hasInfo = Object.values(d.info || {}).some((v) => Boolean(v && v.trim()));
  const hasOpen = Object.values(d.open || {}).some((v) => Number(v) > 0);
  return (
    hasInfo ||
    hasOpen ||
    d.mem.length > 0 ||
    d.tx.length > 0 ||
    d.cv.length > 0 ||
    (d.vouchers?.length || 0) > 0
  );
}

function loadInitialData(): ChiBoData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DATA;
    const parsed = JSON.parse(raw) as Partial<ChiBoData>;
    return {
      info: parsed.info && typeof parsed.info === 'object' ? parsed.info : {},
      mem: Array.isArray(parsed.mem)
        ? parsed.mem.map((m, idx) => ({
            ...m,
            id: m.id || createId(),
            ord: typeof m.ord === 'number' ? m.ord : idx,
            origOrd: typeof m.origOrd === 'number' ? m.origOrd : typeof m.ord === 'number' ? m.ord : idx,
          }))
        : [],
      tx: Array.isArray(parsed.tx) ? parsed.tx : [],
      cv: Array.isArray(parsed.cv) ? parsed.cv : [],
      open: parsed.open && typeof parsed.open === 'object' ? parsed.open : {},
      vouchers: Array.isArray(parsed.vouchers) ? parsed.vouchers : [],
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
  { key: 'reports', label: 'Báo cáo Thu – Chi', icon: BarChart3 },
  { key: 'dispatch', label: 'Công văn', icon: FileText },
  { key: 'backup', label: 'Lưu trữ & Đồng bộ', icon: HardDrive },
];

export default function App() {
  const [data, setData] = useState<ChiBoData>(loadInitialData);
  const dataRef = useRef<ChiBoData>(data);
  dataRef.current = data;

  const [activeTab, setActiveTab] = useState<TabKey>('members');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  // Firebase Auth & Cloud Sync state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<number | null>(null);
  const [pendingLocalMigration, setPendingLocalMigration] = useState(false);

  const infoDebounceRef = useRef<number | null>(null);
  const openDebounceRef = useRef<number | null>(null);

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

  const localDirHandleRef = useRef<FileSystemDirectoryHandleLike | null>(null);
  const [localDirName, setLocalDirName] = useState<string | null>(null);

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
    }, 4500);
  }, []);

  const persistLocalOnly = useCallback((nextData: ChiBoData) => {
    const stamped: ChiBoData = { ...nextData, t: Date.now() };
    setData(stamped);
    dataRef.current = stamped;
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

  const fetchCloudWorkspace = useCallback(
    async (uid: string, showToast = false) => {
      setCloudSyncing(true);
      try {
        const result = await loadAllChiBoData(uid);
        if (result.hasCloudProfile) {
          persistLocalOnly(result.data);
          setPendingLocalMigration(false);
          setLastCloudSyncAt(Date.now());
          if (showToast) {
            notify('Đã tải dữ liệu mới nhất từ đám mây.');
          }
        } else {
          // Cloud is empty; if user already has local records, offer one-click push
          if (hasMeaningfulData(dataRef.current)) {
            setPendingLocalMigration(true);
          } else {
            setPendingLocalMigration(false);
          }
        }
      } catch (err) {
        console.error(err);
        notify('Không thể tải dữ liệu đám mây. Đang sử dụng bản lưu trên máy.');
      } finally {
        setCloudSyncing(false);
      }
    },
    [notify, persistLocalOnly]
  );

  // Subscribe to Firebase Authentication state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        void fetchCloudWorkspace(nextUser.uid, false);
      } else {
        setPendingLocalMigration(false);
      }
    });
    return unsub;
  }, [fetchCloudWorkspace]);

  const runCloudTask = useCallback(
    async (task: () => Promise<void>) => {
      if (!user || !user.emailVerified) return;
      setCloudSyncing(true);
      try {
        await task();
        setLastCloudSyncAt(Date.now());
        setPendingLocalMigration(false);
      } catch (err) {
        console.error(err);
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('quota exceeded')) {
          notify('Hết hạn mức ghi đám mây miễn phí hôm nay; dữ liệu vẫn được lưu trên máy.');
        } else {
          notify('Đồng bộ đám mây tạm gián đoạn; dữ liệu vẫn được lưu an toàn trên trình duyệt.');
        }
      } finally {
        setCloudSyncing(false);
      }
    },
    [user, notify]
  );

  const handleSignInGoogle = async () => {
    try {
      await signInWithGoogle();
      notify('Đã đăng nhập tài khoản Google thành công.');
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user') {
        notify('Không thể đăng nhập Google. Vui lòng thử lại hoặc cho phép cửa sổ bật lên.');
      }
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutAccount();
      setLastCloudSyncAt(null);
      setPendingLocalMigration(false);
      notify('Đã đăng xuất tài khoản Google.');
    } catch {
      notify('Không thể đăng xuất lúc này.');
    }
  };

  const handlePushAllToCloud = async () => {
    if (!user || !user.emailVerified) return;
    await runCloudTask(async () => {
      await replaceAllCloudData(user.uid, dataRef.current);
    });
    notify('Đã đồng bộ toàn bộ hồ sơ Chi bộ lên đám mây.');
  };

  const handleReloadFromCloud = async () => {
    if (!user || !user.emailVerified) return;
    await fetchCloudWorkspace(user.uid, true);
  };

  const handlePickSyncFile = async () => {
    const picker = (
      window as unknown as {
        showSaveFilePicker?: (options: unknown) => Promise<FileSystemFileHandleLike>;
      }
    ).showSaveFilePicker;

    if (!picker) {
      setSyncNote(
        'Trình duyệt hoặc khung hiện tại không hỗ trợ ghi file trực tiếp. Hãy dùng "Tải bản sao lưu (.json)" hoặc bật lưu trữ đám mây.'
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
      await writable.write(JSON.stringify(dataRef.current, null, 2));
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

  const handlePickLocalDirectory = async () => {
    const picker = (
      window as unknown as {
        showDirectoryPicker?: (options?: unknown) => Promise<FileSystemDirectoryHandleLike>;
      }
    ).showDirectoryPicker;

    if (!picker) {
      notify(
        'Trình duyệt hoặc khung hiện tại không hỗ trợ chọn thư mục ổ đĩa trực tiếp. Chứng từ vẫn tự lưu trong Thư mục lưu trữ hệ thống để mở in & tải Word.'
      );
      return;
    }

    try {
      const dirHandle = await picker({ mode: 'readwrite' });
      localDirHandleRef.current = dirHandle;
      setLocalDirName(dirHandle.name);
      notify(`Đã liên kết thư mục "${dirHandle.name}" — file Word (.docx) sẽ tự ghi vào đây khi lưu.`);
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        notify(
          'Không thể mở hộp thoại chọn thư mục trong khung hiện tại. Chứng từ vẫn được lưu đầy đủ trong Thư mục lưu trữ hệ thống.'
        );
      }
    }
  };

  // --- Data Mutations (Local + Quota-Efficient Cloud Persistence) ---
  const handleChangeMembers = (nextMembers: PartyMember[]) => {
    const prevMembers = dataRef.current.mem;
    const normalizedNext = nextMembers.map((m, idx) => ({
      ...m,
      id: m.id || createId(),
      ord: idx,
      origOrd: typeof m.origOrd === 'number' ? m.origOrd : idx,
    }));
    persistLocalOnly({ ...dataRef.current, mem: normalizedNext });
    if (user && user.emailVerified) {
      void runCloudTask(() => syncMembersDiffToCloud(user.uid, prevMembers, normalizedNext));
    }
  };

  const handleChangeInfo = (nextInfo: ChiBoInfo) => {
    persistLocalOnly({ ...dataRef.current, info: nextInfo });
    if (user && user.emailVerified) {
      if (infoDebounceRef.current) window.clearTimeout(infoDebounceRef.current);
      infoDebounceRef.current = window.setTimeout(() => {
        void runCloudTask(() => saveBranchProfile(user.uid, nextInfo));
      }, 1200);
    }
  };

  const handleAddTransaction = (tx: Transaction) => {
    const withDocId: Transaction = { ...tx, docId: tx.docId || String(tx.id) };
    persistLocalOnly({ ...dataRef.current, tx: [...dataRef.current.tx, withDocId] });
    if (user && user.emailVerified) {
      void runCloudTask(async () => {
        await addTransactionToCloud(user.uid, withDocId);
      });
    }
  };

  const handleUpdateTransaction = (updated: Transaction) => {
    const withDocId: Transaction = { ...updated, docId: updated.docId || String(updated.id) };
    persistLocalOnly({
      ...dataRef.current,
      tx: dataRef.current.tx.map((t) =>
        t.id === withDocId.id || (withDocId.docId && t.docId === withDocId.docId)
          ? withDocId
          : t
      ),
    });
    if (user && user.emailVerified) {
      void runCloudTask(async () => {
        await updateTransactionInCloud(user.uid, withDocId);
      });
    }
  };

  const handleDeleteTransaction = (id: number) => {
    const target = dataRef.current.tx.find((t) => t.id === id);
    persistLocalOnly({ ...dataRef.current, tx: dataRef.current.tx.filter((t) => t.id !== id) });
    if (target && user && user.emailVerified) {
      void runCloudTask(() => deleteTransactionFromCloud(user.uid, target));
    }
    notify('Đã xóa khoản thu chi.');
  };

  const handleChangeOpeningBalance = (year: number, amount: number) => {
    persistLocalOnly({
      ...dataRef.current,
      open: { ...dataRef.current.open, [String(year)]: amount },
    });
    if (user && user.emailVerified) {
      if (openDebounceRef.current) window.clearTimeout(openDebounceRef.current);
      openDebounceRef.current = window.setTimeout(() => {
        void runCloudTask(() => saveOpeningBalanceToCloud(user.uid, year, amount));
      }, 1200);
    }
  };

  const handleAddDispatch = (dispatch: Dispatch) => {
    const withDocId: Dispatch = { ...dispatch, docId: dispatch.docId || String(dispatch.id) };
    persistLocalOnly({ ...dataRef.current, cv: [...dataRef.current.cv, withDocId] });
    if (user && user.emailVerified) {
      void runCloudTask(async () => {
        await addDispatchToCloud(user.uid, withDocId);
      });
    }
  };

  const handleDeleteDispatch = (id: number) => {
    const target = dataRef.current.cv.find((c) => c.id === id);
    persistLocalOnly({ ...dataRef.current, cv: dataRef.current.cv.filter((c) => c.id !== id) });
    if (target && user && user.emailVerified) {
      void runCloudTask(() => deleteDispatchFromCloud(user.uid, target));
    }
    notify('Đã xóa công văn.');
  };

  const handleSaveVoucher = async (voucher: VoucherRecord, alsoDownload: boolean) => {
    const existing = dataRef.current.vouchers || [];
    const exists = existing.some((v) => v.id === voucher.id);
    const nextVouchers = exists
      ? existing.map((v) => (v.id === voucher.id ? voucher : v))
      : [voucher, ...existing];

    persistLocalOnly({ ...dataRef.current, vouchers: nextVouchers });

    if (user && user.emailVerified) {
      void runCloudTask(async () => {
        await saveVoucherToCloud(user.uid, voucher);
      });
    }

    let wroteToDisk = false;
    if (alsoDownload || localDirHandleRef.current) {
      const blob = await generateVoucherDocxBlob(voucher);
      if (localDirHandleRef.current) {
        try {
          const safeName = voucher.fileName.replace(/[\\/:*?"<>|]/g, '_');
          const fileHandle = await localDirHandleRef.current.getFileHandle(safeName, {
            create: true,
          });
          const writable = await fileHandle.createWritable();
          await writable.write(blob);
          await writable.close();
          wroteToDisk = true;
        } catch {
          wroteToDisk = false;
        }
      }
      if (alsoDownload) {
        triggerBlobDownload(blob, voucher.fileName);
      }
    }

    if (wroteToDisk && alsoDownload) {
      notify(
        `Đã lưu chứng từ vào thư mục lưu trữ, ghi vào "${localDirName}" và tải ${voucher.fileName}.`
      );
    } else if (wroteToDisk) {
      notify(`Đã lưu chứng từ ${voucher.fileName} vào thư mục hệ thống và "${localDirName}".`);
    } else if (alsoDownload) {
      notify(`Đã lưu chứng từ vào thư mục lưu trữ và tải file Word ${voucher.fileName}.`);
    } else {
      notify(`Đã lưu chứng từ ${voucher.fileName} vào thư mục lưu trữ.`);
    }
  };

  const handleDeleteVoucher = (voucherId: string) => {
    const existing = dataRef.current.vouchers || [];
    persistLocalOnly({
      ...dataRef.current,
      vouchers: existing.filter((v) => v.id !== voucherId),
    });
    if (user && user.emailVerified) {
      void runCloudTask(() => deleteVoucherFromCloud(user.uid, voucherId));
    }
    notify('Đã xóa chứng từ khỏi thư mục lưu trữ.');
  };

  const handleImportJson = (nextData: ChiBoData) => {
    const normalized: ChiBoData = {
      ...nextData,
      mem: nextData.mem.map((m, idx) => ({
        ...m,
        id: m.id || createId(),
        ord: idx,
        origOrd: typeof m.origOrd === 'number' ? m.origOrd : idx,
      })),
      tx: nextData.tx.map((t, i) => ({ ...t, docId: t.docId || `${t.id}_${i}` })),
      cv: nextData.cv.map((c, i) => ({ ...c, docId: c.docId || `${c.id}_${i}` })),
      vouchers: Array.isArray(nextData.vouchers) ? nextData.vouchers : [],
    };
    persistLocalOnly(normalized);
    if (user && user.emailVerified) {
      void runCloudTask(() => replaceAllCloudData(user.uid, normalized));
    }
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

        {/* Sidebar Footer: Account Sync + Theme Switch */}
        <div className="space-y-1 border-t border-neutral-200 p-3 dark:border-neutral-800">
          {authReady &&
            (user ? (
              <button
                type="button"
                onClick={() => setActiveTab('backup')}
                className="flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800/70"
              >
                <Cloud className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <span className="truncate">
                  {cloudSyncing ? 'Đang đồng bộ...' : user.email || 'Đã kết nối đám mây'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignInGoogle}
                className="flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap dark:text-red-400 dark:hover:bg-red-950/30"
              >
                <LogIn className="h-4 w-4 shrink-0" />
                Đăng nhập đám mây
              </button>
            ))}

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
            <div className="space-y-1 border-t border-neutral-200 p-3 dark:border-neutral-800">
              {authReady && !user && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleSignInGoogle();
                  }}
                  className="flex h-11 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                >
                  <LogIn className="h-4 w-4" />
                  Đăng nhập đám mây
                </button>
              )}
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
          {/* One-click Migration Banner when cloud is empty but browser has local records */}
          {pendingLocalMigration && user && (
            <div className="mb-6 flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 sm:flex-row sm:items-center print:hidden dark:border-amber-900/60 dark:bg-amber-950/30">
              <p className="text-sm text-amber-950 dark:text-amber-200">
                Tài khoản đám mây ({user.email}) chưa có dữ liệu. Bạn có muốn lưu toàn bộ hồ sơ hiện
                có trên máy lên đám mây không?
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPendingLocalMigration(false)}
                  className="h-9 rounded-lg border border-amber-300 px-3 text-xs font-medium text-amber-900 hover:bg-amber-100 whitespace-nowrap dark:border-amber-800 dark:text-amber-200 dark:hover:bg-amber-900/40"
                >
                  Để sau
                </button>
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={handlePushAllToCloud}
                  className="h-9 rounded-lg bg-red-700 px-3.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50 whitespace-nowrap"
                >
                  Lưu hồ sơ lên đám mây
                </button>
              </div>
            </div>
          )}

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
              localDirName={localDirName}
              onPickLocalDirectory={handlePickLocalDirectory}
              onAddTransaction={handleAddTransaction}
              onUpdateTransaction={handleUpdateTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              onSaveVoucher={handleSaveVoucher}
              onDeleteVoucher={handleDeleteVoucher}
              onChangeOpeningBalance={handleChangeOpeningBalance}
              onOpenReports={() => setActiveTab('reports')}
              onNotify={notify}
            />
          )}

          {activeTab === 'reports' && (
            <FinanceReportTab
              data={data}
              onNavigateToFinance={() => setActiveTab('finance')}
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
              user={user}
              authReady={authReady}
              cloudSyncing={cloudSyncing}
              lastCloudSyncAt={lastCloudSyncAt}
              syncFileName={syncFileName}
              syncNote={syncNote}
              onSignInGoogle={handleSignInGoogle}
              onSignOut={handleSignOut}
              onPushAllToCloud={handlePushAllToCloud}
              onReloadFromCloud={handleReloadFromCloud}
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
          className="fixed right-4 bottom-4 z-50 flex max-w-md items-center gap-2.5 rounded-lg border border-neutral-200 bg-neutral-900 px-4 py-3 text-sm text-white shadow-lg print:hidden dark:border-neutral-700 dark:bg-neutral-100 dark:text-neutral-900"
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
