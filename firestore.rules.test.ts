/**
 * Security rules specification tests covering the "Dirty Dozen" payloads
 * documented in security_spec.md against firestore.rules.
 *
 * Designed for execution with @firebase/rules-unit-testing against the
 * Firestore Emulator when running security verification suites.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; emailVerified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read on members subcollection',
    operation: 'list',
    path: 'users/userA/members',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email write on branch profile',
    operation: 'create',
    path: 'users/userA',
    auth: { uid: 'userA', emailVerified: false },
    payload: { ownerId: 'userA', name: 'Chi bộ A' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-tenant PII read on another user branch profile',
    operation: 'get',
    path: 'users/userA',
    auth: { uid: 'userB', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing with foreign ownerId',
    operation: 'create',
    path: 'users/userA/members/m1',
    auth: { uid: 'userA', emailVerified: true },
    payload: { ownerId: 'userB', n: 'Nguyễn Văn A', c: 'Đảng viên', d: '', ct: '', st: '', gc: '' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow ghost field injection (isAdmin)',
    operation: 'create',
    path: 'users/userA',
    auth: { uid: 'userA', emailVerified: true },
    payload: { ownerId: 'userA', name: 'Chi bộ A', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Immutable ownerId tampering on update',
    operation: 'update',
    path: 'users/userA/transactions/t1',
    auth: { uid: 'userA', emailVerified: true },
    payload: { ownerId: 'userB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Forged client timestamp on dispatch create',
    operation: 'create',
    path: 'users/userA/dispatches/d1',
    auth: { uid: 'userA', emailVerified: true },
    payload: {
      ownerId: 'userA',
      k: 'Đến',
      s: '01-CV',
      d: '2026-01-01',
      p: 'Đảng ủy',
      q: 'Thông báo',
      n: '',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Oversized / invalid characters document ID',
    operation: 'create',
    path: `users/userA/members/${'a'.repeat(140)}`,
    auth: { uid: 'userA', emailVerified: true },
    payload: { ownerId: 'userA', n: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Oversized member name string (>150 chars)',
    operation: 'create',
    path: 'users/userA/members/m2',
    auth: { uid: 'userA', emailVerified: true },
    payload: { ownerId: 'userA', n: 'N'.repeat(151), c: 'Đảng viên', d: '', ct: '', st: '', gc: '' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Negative financial amount and invalid month (13)',
    operation: 'create',
    path: 'users/userA/transactions/t2',
    auth: { uid: 'userA', emailVerified: true },
    payload: { ownerId: 'userA', y: 2026, m: 13, t: 'Thu', c: 'Đảng phí', a: -1000, d: '', n: '' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Orphaned subcollection create without parent user profile',
    operation: 'create',
    path: 'users/userWithoutProfile/members/m1',
    auth: { uid: 'userWithoutProfile', emailVerified: true },
    payload: { ownerId: 'userWithoutProfile', n: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-tenant list scraping on transactions',
    operation: 'list',
    path: 'users/userA/transactions',
    auth: { uid: 'userB', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
];
