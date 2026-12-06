# Security Specification — Quản lý hồ sơ Chi bộ

## 1. Data Invariants
1. **Strict Owner & Email Verification Isolation**: Every document in `/users/{userId}` and its subcollections (`members`, `transactions`, `openingBalances`, `dispatches`) contains PII and confidential organizational/financial records. Read and write access MUST require `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == userId`.
2. **Master Gate (Parent Existence)**: No subcollection record (`members`, `transactions`, `openingBalances`, `dispatches`) may be created or updated unless the parent `/users/{userId}` document exists.
3. **Schema & Boundary Integrity**: Every create and update MUST pass its dedicated `isValid*` helper enforcing exact allowed keys (`hasAll` + `hasOnly`), strict types, numeric bounds, and string `size()` caps matching `firebase-blueprint.json`.
4. **Immutability & Temporal Integrity**: `ownerId` and `createdAt` are immutable after creation; `createdAt` on create and `updatedAt` on create/update MUST equal `request.time`.
5. **Path Hardening**: All single-document operations (`get`, `create`, `update`, `delete`) validate document IDs with `isValidId()` (`<= 128` chars, `^[a-zA-Z0-9_\-]+$`). `list` operations enforce `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Reading `/users/{uid}/members` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Writing `/users/{uid}` with `auth.uid == uid` and `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-Tenant PII Read**: Authenticated verified user B reading `/users/{uidA}` or `/users/{uidA}/members/{id}` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: User A creating `/users/{uidA}/members/m1` with `ownerId: uidB` -> `PERMISSION_DENIED`.
5. **Shadow Ghost Field Injection**: Creating `/users/{uidA}` with extra field `isAdmin: true` -> `PERMISSION_DENIED` (`hasOnly` rejection).
6. **Immutable Field Tampering**: Updating `/users/{uidA}/transactions/t1` to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
7. **Forged Client Timestamp**: Creating `/users/{uidA}/dispatches/d1` with a past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
8. **Resource Poisoning via Oversized ID**: Creating `/users/{uidA}/members/{200-char-id}` or invalid punctuation ID -> `PERMISSION_DENIED`.
9. **Resource Poisoning via Oversized String**: Creating a member with `n` > 150 chars or `gc` > 500 chars -> `PERMISSION_DENIED`.
10. **Financial Value Poisoning**: Creating a transaction with `a: -50000` (negative), `m: 13` (invalid month), or `t: "Other"` -> `PERMISSION_DENIED`.
11. **Orphaned Subcollection Write**: Creating `/users/{uidA}/members/m1` before `/users/{uidA}` exists -> `PERMISSION_DENIED` (Master Gate).
12. **Blanket Query Scraping**: User B listing `/users/{uidA}/transactions` -> `PERMISSION_DENIED`.
