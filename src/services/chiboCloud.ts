import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  ChiBoData,
  ChiBoInfo,
  Dispatch,
  PartyMember,
  Transaction,
  VoucherRecord,
  VoucherRowItem,
  VoucherTemplateId,
} from '../types/chibo';
import { createId } from '../utils/format';

// Blueprint maxLength constants (synchronized verbatim with firebase-blueprint.json & firestore.rules)
const LIMITS = {
  profile: {
    name: 200,
    dang: 200,
    bt: 120,
    pbt: 120,
    cu: 300,
    ngay: 20,
    dc: 300,
    sdt: 40,
    gc: 1000,
  },
  member: {
    n: 150,
    c: 120,
    d: 20,
    ct: 20,
    st: 60,
    gc: 500,
  },
  transaction: {
    c: 80,
    d: 20,
    n: 500,
    maxAmount: 1000000000000,
  },
  dispatch: {
    s: 80,
    d: 20,
    p: 200,
    q: 1000,
    n: 500,
  },
};

function clampStr(val: unknown, maxLen: number): string {
  if (val === null || val === undefined) return '';
  return String(val).trim().slice(0, maxLen);
}

export function sanitizeDocId(raw?: string | number): string {
  const cleaned = String(raw ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  if (cleaned.length >= 1) return cleaned;
  return createId().replace(/[^a-zA-Z0-9_-]/g, '_');
}

function buildProfilePayload(uid: string, info: ChiBoInfo) {
  return {
    ownerId: uid,
    name: clampStr(info.name, LIMITS.profile.name),
    dang: clampStr(info.dang, LIMITS.profile.dang),
    bt: clampStr(info.bt, LIMITS.profile.bt),
    pbt: clampStr(info.pbt, LIMITS.profile.pbt),
    cu: clampStr(info.cu, LIMITS.profile.cu),
    ngay: clampStr(info.ngay, LIMITS.profile.ngay),
    dc: clampStr(info.dc, LIMITS.profile.dc),
    sdt: clampStr(info.sdt, LIMITS.profile.sdt),
    gc: clampStr(info.gc, LIMITS.profile.gc),
  };
}

function buildMemberPayload(uid: string, m: PartyMember, fallbackOrder = 0) {
  const rawOrd = typeof m.ord === 'number' && Number.isFinite(m.ord) ? Math.trunc(m.ord) : fallbackOrder;
  const safeOrd = Math.min(100000, Math.max(0, rawOrd));
  return {
    ownerId: uid,
    n: clampStr(m.n, LIMITS.member.n) || 'Chưa rõ tên',
    c: clampStr(m.c, LIMITS.member.c),
    d: clampStr(m.d, LIMITS.member.d),
    ct: clampStr(m.ct, LIMITS.member.ct),
    st: clampStr(m.st, LIMITS.member.st),
    gc: clampStr(m.gc, LIMITS.member.gc),
    ord: safeOrd,
  };
}

function buildTransactionPayload(uid: string, tx: Transaction) {
  const year = Math.min(2100, Math.max(1930, Math.trunc(Number(tx.y) || new Date().getFullYear())));
  const month = Math.min(12, Math.max(1, Math.trunc(Number(tx.m) || 1)));
  const amount = Math.min(LIMITS.transaction.maxAmount, Math.max(1, Number(tx.a) || 1));
  const type = tx.t === 'Chi' ? 'Chi' : 'Thu';
  return {
    ownerId: uid,
    y: year,
    m: month,
    t: type,
    c: clampStr(tx.c, LIMITS.transaction.c) || 'Khác',
    a: amount,
    d: clampStr(tx.d, LIMITS.transaction.d),
    n: clampStr(tx.n, LIMITS.transaction.n),
  };
}

function buildDispatchPayload(uid: string, cv: Dispatch) {
  return {
    ownerId: uid,
    k: cv.k === 'Đi' ? 'Đi' : 'Đến',
    s: clampStr(cv.s, LIMITS.dispatch.s),
    d: clampStr(cv.d, LIMITS.dispatch.d),
    p: clampStr(cv.p, LIMITS.dispatch.p),
    q: clampStr(cv.q, LIMITS.dispatch.q),
    n: clampStr(cv.n, LIMITS.dispatch.n),
  };
}

const VALID_TEMPLATES: VoucherTemplateId[] = [
  'nuoc_uong_thang',
  'hop_cuoi_nam',
  'tien_an',
  'danh_sach_tham_hoi',
  'phieu_tham_hoi',
  'chi_ho_tro',
  'danh_sach_thu',
];

function buildVoucherPayload(uid: string, v: VoucherRecord) {
  const safeTemplate: VoucherTemplateId = VALID_TEMPLATES.includes(v.templateId)
    ? v.templateId
    : 'chi_ho_tro';
  const safeRows: VoucherRowItem[] = (Array.isArray(v.rows) ? v.rows : [])
    .slice(0, 200)
    .map((r) => ({
      name: clampStr(r.name, 150),
      role: clampStr(r.role, 100),
      visitorName: clampStr(r.visitorName, 150),
      reason: clampStr(r.reason, 250),
      amount: Math.min(LIMITS.transaction.maxAmount, Math.max(0, Number(r.amount) || 0)),
      note: clampStr(r.note, 150),
    }));
  if (safeRows.length === 0) {
    safeRows.push({ name: 'Chưa rõ', role: '', visitorName: '', reason: '', amount: 0, note: '' });
  }
  const safeTotal = Math.min(
    LIMITS.transaction.maxAmount,
    Math.max(0, Number(v.totalAmount) || 0)
  );
  return {
    ownerId: uid,
    txId: Math.max(0, Math.trunc(Number(v.txId) || 0)),
    txType: v.txType === 'Thu' ? 'Thu' : 'Chi',
    txCategory: clampStr(v.txCategory, 80),
    templateId: safeTemplate,
    fileName: clampStr(v.fileName, 180) || 'chung-tu.docx',
    folderPath: clampStr(v.folderPath, 120),
    branchName: clampStr(v.branchName, 200),
    title: clampStr(v.title, 300) || 'CHỨNG TỪ THU CHI',
    location: clampStr(v.location, 120),
    voucherDate: clampStr(v.voucherDate, 20),
    leftSignerTitle: clampStr(v.leftSignerTitle, 120),
    leftSignerName: clampStr(v.leftSignerName, 120),
    rightSignerTitle: clampStr(v.rightSignerTitle, 120),
    rightSignerName: clampStr(v.rightSignerName, 120),
    amountColLabel: clampStr(v.amountColLabel, 80),
    detailColLabel: clampStr(v.detailColLabel, 80),
    totalAmount: safeTotal,
    rows: safeRows,
    createdAtMs: Math.max(0, Math.trunc(Number(v.createdAtMs) || Date.now())),
  };
}

/**
 * Ensures the parent /users/{uid} BranchProfile document exists (Master Gate prerequisite).
 */
export async function ensureBranchProfile(uid: string, seedInfo?: ChiBoInfo): Promise<boolean> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) return true;
    await setDoc(ref, {
      ...buildProfilePayload(uid, seedInfo || {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return false;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveBranchProfile(uid: string, info: ChiBoInfo): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    const payload = buildProfilePayload(uid, info);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: payload.name,
        dang: payload.dang,
        bt: payload.bt,
        pbt: payload.pbt,
        cu: payload.cu,
        ngay: payload.ngay,
        dc: payload.dc,
        sdt: payload.sdt,
        gc: payload.gc,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CloudLoadResult {
  hasCloudProfile: boolean;
  data: ChiBoData;
}

/**
 * Quota-efficient one-time load of the user's Chi bo workspace from Firestore.
 */
export async function loadAllChiBoData(uid: string): Promise<CloudLoadResult> {
  const profilePath = `users/${uid}`;
  let profileSnap;
  try {
    profileSnap = await getDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  if (!profileSnap.exists()) {
    return {
      hasCloudProfile: false,
      data: { info: {}, mem: [], tx: [], cv: [], open: {} },
    };
  }

  const pData = profileSnap.data();
  const info: ChiBoInfo = {
    name: pData.name || '',
    dang: pData.dang || '',
    bt: pData.bt || '',
    pbt: pData.pbt || '',
    cu: pData.cu || '',
    ngay: pData.ngay || '',
    dc: pData.dc || '',
    sdt: pData.sdt || '',
    gc: pData.gc || '',
  };

  const membersPath = `users/${uid}/members`;
  const txPath = `users/${uid}/transactions`;
  const openPath = `users/${uid}/openingBalances`;
  const cvPath = `users/${uid}/dispatches`;
  const voucherPath = `users/${uid}/vouchers`;

  const [memSnap, txSnap, openSnap, cvSnap, voucherSnap] = await Promise.all([
    getDocs(
      query(collection(db, membersPath), where('ownerId', '==', uid), limit(1000))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, membersPath)),
    getDocs(
      query(collection(db, txPath), where('ownerId', '==', uid), limit(2000))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, txPath)),
    getDocs(
      query(collection(db, openPath), where('ownerId', '==', uid), limit(100))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, openPath)),
    getDocs(
      query(collection(db, cvPath), where('ownerId', '==', uid), limit(1000))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, cvPath)),
    getDocs(
      query(collection(db, voucherPath), where('ownerId', '==', uid), limit(500))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, voucherPath)),
  ]);

  const mem: PartyMember[] = memSnap.docs
    .map((d) => {
      const v = d.data();
      const ordVal = typeof v.ord === 'number' && Number.isFinite(v.ord) ? Math.trunc(v.ord) : undefined;
      return {
        id: d.id,
        ord: ordVal,
        origOrd: ordVal,
        n: String(v.n || ''),
        c: String(v.c || ''),
        d: String(v.d || ''),
        ct: String(v.ct || ''),
        st: String(v.st || ''),
        gc: String(v.gc || ''),
      };
    })
    .sort((a, b) => {
      const oa = a.ord ?? Number.MAX_SAFE_INTEGER;
      const ob = b.ord ?? Number.MAX_SAFE_INTEGER;
      if (oa !== ob) return oa - ob;
      return (a.id || '').localeCompare(b.id || '');
    })
    .map((m, idx) => ({
      ...m,
      ord: m.ord ?? idx,
      origOrd: m.origOrd ?? idx,
    }));

  const tx: Transaction[] = txSnap.docs.map((d) => {
    const v = d.data();
    const numericId = Number(d.id);
    return {
      id: Number.isFinite(numericId) && numericId > 0 ? numericId : Date.now(),
      docId: d.id,
      y: Number(v.y || new Date().getFullYear()),
      m: Number(v.m || 1),
      t: v.t === 'Chi' ? 'Chi' : 'Thu',
      c: String(v.c || 'Khác'),
      a: Number(v.a || 0),
      d: String(v.d || ''),
      n: String(v.n || ''),
    };
  });

  const open: Record<string, number> = {};
  openSnap.docs.forEach((d) => {
    const v = d.data();
    const yearKey = String(v.year || d.id);
    open[yearKey] = Number(v.amount || 0);
  });

  const cv: Dispatch[] = cvSnap.docs.map((d) => {
    const v = d.data();
    const numericId = Number(d.id);
    return {
      id: Number.isFinite(numericId) && numericId > 0 ? numericId : Date.now(),
      docId: d.id,
      k: v.k === 'Đi' ? 'Đi' : 'Đến',
      s: String(v.s || ''),
      d: String(v.d || ''),
      p: String(v.p || ''),
      q: String(v.q || ''),
      n: String(v.n || ''),
    };
  });

  const vouchers: VoucherRecord[] = voucherSnap.docs.map((d) => {
    const v = d.data();
    return {
      id: d.id,
      txId: Number(v.txId || 0),
      txType: v.txType === 'Thu' ? 'Thu' : 'Chi',
      txCategory: String(v.txCategory || ''),
      templateId: VALID_TEMPLATES.includes(v.templateId) ? v.templateId : 'chi_ho_tro',
      fileName: String(v.fileName || 'chung-tu.docx'),
      folderPath: String(v.folderPath || ''),
      branchName: String(v.branchName || ''),
      title: String(v.title || ''),
      location: String(v.location || ''),
      voucherDate: String(v.voucherDate || ''),
      leftSignerTitle: String(v.leftSignerTitle || ''),
      leftSignerName: String(v.leftSignerName || ''),
      rightSignerTitle: String(v.rightSignerTitle || ''),
      rightSignerName: String(v.rightSignerName || ''),
      amountColLabel: String(v.amountColLabel || 'Số tiền'),
      detailColLabel: String(v.detailColLabel || ''),
      totalAmount: Number(v.totalAmount || 0),
      rows: Array.isArray(v.rows) ? (v.rows as VoucherRowItem[]) : [],
      createdAtMs: Number(v.createdAtMs || Date.now()),
    };
  });

  return {
    hasCloudProfile: true,
    data: { info, mem, tx, cv, open, vouchers, t: Date.now() },
  };
}

/**
 * Diffs previous and next member lists and commits only changed/added/removed docs in batches.
 */
export async function syncMembersDiffToCloud(
  uid: string,
  prevMembers: PartyMember[],
  nextMembers: PartyMember[]
): Promise<void> {
  await ensureBranchProfile(uid);

  const prevMap = new Map<string, PartyMember>();
  prevMembers.forEach((m, idx) => {
    if (m.id) prevMap.set(sanitizeDocId(m.id), { ...m, ord: m.ord ?? idx });
  });

  const nextMap = new Map<string, PartyMember>();
  nextMembers.forEach((m, idx) => {
    const id = sanitizeDocId(m.id);
    nextMap.set(id, { ...m, id, ord: idx });
  });

  type Op =
    | { kind: 'create'; id: string; member: PartyMember }
    | { kind: 'update'; id: string; member: PartyMember }
    | { kind: 'delete'; id: string };

  const ops: Op[] = [];

  nextMap.forEach((member, id) => {
    const old = prevMap.get(id);
    if (!old) {
      ops.push({ kind: 'create', id, member });
    } else if (
      old.n !== member.n ||
      old.c !== member.c ||
      old.d !== member.d ||
      (old.ct || '') !== (member.ct || '') ||
      (old.st || '') !== (member.st || '') ||
      (old.gc || '') !== (member.gc || '') ||
      old.ord !== member.ord
    ) {
      ops.push({ kind: 'update', id, member });
    }
  });

  prevMap.forEach((_, id) => {
    if (!nextMap.has(id)) {
      ops.push({ kind: 'delete', id });
    }
  });

  if (ops.length === 0) return;

  const basePath = `users/${uid}/members`;
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((op) => {
      const ref = doc(db, basePath, op.id);
      if (op.kind === 'create') {
        batch.set(ref, {
          ...buildMemberPayload(uid, op.member, op.member.ord ?? 0),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (op.kind === 'update') {
        const p = buildMemberPayload(uid, op.member, op.member.ord ?? 0);
        batch.update(ref, {
          n: p.n,
          c: p.c,
          d: p.d,
          ct: p.ct,
          st: p.st,
          gc: p.gc,
          ord: p.ord,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.delete(ref);
      }
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, basePath);
    }
  }
}

export async function addTransactionToCloud(uid: string, tx: Transaction): Promise<string> {
  await ensureBranchProfile(uid);
  const docId = sanitizeDocId(tx.docId || tx.id);
  const path = `users/${uid}/transactions/${docId}`;
  try {
    await setDoc(doc(db, `users/${uid}/transactions`, docId), {
      ...buildTransactionPayload(uid, tx),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTransactionInCloud(uid: string, tx: Transaction): Promise<void> {
  await ensureBranchProfile(uid);
  const docId = sanitizeDocId(tx.docId || tx.id);
  const path = `users/${uid}/transactions/${docId}`;
  const ref = doc(db, `users/${uid}/transactions`, docId);
  try {
    const snap = await getDoc(ref);
    const payload = buildTransactionPayload(uid, tx);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        y: payload.y,
        m: payload.m,
        t: payload.t,
        c: payload.c,
        a: payload.a,
        d: payload.d,
        n: payload.n,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransactionFromCloud(uid: string, tx: Transaction): Promise<void> {
  const docId = sanitizeDocId(tx.docId || tx.id);
  const path = `users/${uid}/transactions/${docId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/transactions`, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveOpeningBalanceToCloud(
  uid: string,
  year: number,
  amount: number
): Promise<void> {
  await ensureBranchProfile(uid);
  const safeYear = Math.min(2100, Math.max(1930, Math.trunc(year)));
  const yearId = String(safeYear);
  const safeAmount = Math.min(LIMITS.transaction.maxAmount, Math.max(0, Number(amount) || 0));
  const path = `users/${uid}/openingBalances/${yearId}`;
  const ref = doc(db, `users/${uid}/openingBalances`, yearId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        year: safeYear,
        amount: safeAmount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        amount: safeAmount,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addDispatchToCloud(uid: string, cv: Dispatch): Promise<string> {
  await ensureBranchProfile(uid);
  const docId = sanitizeDocId(cv.docId || cv.id);
  const path = `users/${uid}/dispatches/${docId}`;
  try {
    await setDoc(doc(db, `users/${uid}/dispatches`, docId), {
      ...buildDispatchPayload(uid, cv),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteDispatchFromCloud(uid: string, cv: Dispatch): Promise<void> {
  const docId = sanitizeDocId(cv.docId || cv.id);
  const path = `users/${uid}/dispatches/${docId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/dispatches`, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveVoucherToCloud(uid: string, voucher: VoucherRecord): Promise<string> {
  await ensureBranchProfile(uid);
  const docId = sanitizeDocId(voucher.id);
  const path = `users/${uid}/vouchers/${docId}`;
  const ref = doc(db, `users/${uid}/vouchers`, docId);
  try {
    const snap = await getDoc(ref);
    const payload = buildVoucherPayload(uid, voucher);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        txId: payload.txId,
        txType: payload.txType,
        txCategory: payload.txCategory,
        templateId: payload.templateId,
        fileName: payload.fileName,
        folderPath: payload.folderPath,
        branchName: payload.branchName,
        title: payload.title,
        location: payload.location,
        voucherDate: payload.voucherDate,
        leftSignerTitle: payload.leftSignerTitle,
        leftSignerName: payload.leftSignerName,
        rightSignerTitle: payload.rightSignerTitle,
        rightSignerName: payload.rightSignerName,
        amountColLabel: payload.amountColLabel,
        detailColLabel: payload.detailColLabel,
        totalAmount: payload.totalAmount,
        rows: payload.rows,
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteVoucherFromCloud(uid: string, voucherId: string): Promise<void> {
  const docId = sanitizeDocId(voucherId);
  const path = `users/${uid}/vouchers/${docId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/vouchers`, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Full upload/restore of an entire ChiBoData snapshot (e.g. migrating local data or restoring a JSON backup).
 */
export async function replaceAllCloudData(uid: string, snapshot: ChiBoData): Promise<void> {
  await saveBranchProfile(uid, snapshot.info || {});

  // Delete existing docs in subcollections before writing restored snapshot
  const subcollections = [
    'members',
    'transactions',
    'openingBalances',
    'dispatches',
    'vouchers',
  ] as const;
  for (const sub of subcollections) {
    const colPath = `users/${uid}/${sub}`;
    const existingSnap = await getDocs(
      query(collection(db, colPath), where('ownerId', '==', uid), limit(2000))
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, colPath));

    for (let i = 0; i < existingSnap.docs.length; i += 400) {
      const batch = writeBatch(db);
      existingSnap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit().catch((err) => handleFirestoreError(err, OperationType.DELETE, colPath));
    }
  }

  // Write members (preserving exact list order via ord)
  for (let i = 0; i < snapshot.mem.length; i += 400) {
    const batch = writeBatch(db);
    snapshot.mem.slice(i, i + 400).forEach((m, idx) => {
      const id = sanitizeDocId(m.id);
      const orderIndex = i + idx;
      batch.set(doc(db, `users/${uid}/members`, id), {
        ...buildMemberPayload(uid, { ...m, ord: orderIndex }, orderIndex),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch
      .commit()
      .catch((err) => handleFirestoreError(err, OperationType.CREATE, `users/${uid}/members`));
  }

  // Write transactions
  for (let i = 0; i < snapshot.tx.length; i += 400) {
    const batch = writeBatch(db);
    snapshot.tx.slice(i, i + 400).forEach((tx, idx) => {
      const id = sanitizeDocId(tx.docId || `${tx.id}_${idx}`);
      batch.set(doc(db, `users/${uid}/transactions`, id), {
        ...buildTransactionPayload(uid, tx),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch
      .commit()
      .catch((err) =>
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/transactions`)
      );
  }

  // Write opening balances
  const openEntries = Object.entries(snapshot.open || {});
  if (openEntries.length > 0) {
    const batch = writeBatch(db);
    openEntries.forEach(([yearKey, amount]) => {
      const yearNum = Math.trunc(Number(yearKey));
      if (!Number.isFinite(yearNum) || yearNum < 1930 || yearNum > 2100) return;
      const safeAmount = Math.min(LIMITS.transaction.maxAmount, Math.max(0, Number(amount) || 0));
      batch.set(doc(db, `users/${uid}/openingBalances`, String(yearNum)), {
        ownerId: uid,
        year: yearNum,
        amount: safeAmount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch
      .commit()
      .catch((err) =>
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/openingBalances`)
      );
  }

  // Write dispatches
  for (let i = 0; i < snapshot.cv.length; i += 400) {
    const batch = writeBatch(db);
    snapshot.cv.slice(i, i + 400).forEach((cv, idx) => {
      const id = sanitizeDocId(cv.docId || `${cv.id}_${idx}`);
      batch.set(doc(db, `users/${uid}/dispatches`, id), {
        ...buildDispatchPayload(uid, cv),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch
      .commit()
      .catch((err) => handleFirestoreError(err, OperationType.CREATE, `users/${uid}/dispatches`));
  }

  // Write vouchers
  const voucherList = Array.isArray(snapshot.vouchers) ? snapshot.vouchers : [];
  for (let i = 0; i < voucherList.length; i += 400) {
    const batch = writeBatch(db);
    voucherList.slice(i, i + 400).forEach((v, idx) => {
      const id = sanitizeDocId(v.id || `ct_${Date.now()}_${idx}`);
      batch.set(doc(db, `users/${uid}/vouchers`, id), {
        ...buildVoucherPayload(uid, v),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch
      .commit()
      .catch((err) => handleFirestoreError(err, OperationType.CREATE, `users/${uid}/vouchers`));
  }
}
