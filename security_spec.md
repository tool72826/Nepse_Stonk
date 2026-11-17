# Nepse Stonk Security Specification (Eight Pillars & Dirty Dozen Audit)

## Phase 0: Data Invariants
1. **Master Gate Ownership**: No `/users/{userId}/watchlists/{watchlistId}` or `/users/{userId}/sandbox/{accountId}` document can be created or updated unless the parent `/users/{userId}` workspace exists and its `ownerId` equals `request.auth.uid`.
2. **Verified Identity & Zero PII**: Write and read access on `/users/{userId}` and all subcollections strictly require `request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId`. No PII (`email`, `phone`, `address`) is stored in `/users/{userId}`.
3. **Immutable Ownership & Timestamps**: `ownerId`, `workspaceId`, and `createdAt` are immutable across updates. Server timestamps (`request.time`) are strictly enforced on create (`createdAt == request.time`, `updatedAt == request.time`) and update (`updatedAt == request.time`).
4. **Strict Field Allowlisting & Bounds**: Only blueprint-declared keys are permitted via `keys().hasAll(...) && keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`. Path document IDs are validated via `^[a-zA-Z0-9_\-]+$` (`size() <= 128`), symbol lists are capped at `100` entries, and numeric sandbox balances are bounded `[0, 1_000_000_000]`.
5. **Safe List Queries**: `allow list` explicitly checks `resource.data.ownerId == request.auth.uid` without issuing parent `get()`/`exists()` calls during list execution.

## The "Dirty Dozen" Adversarial Payloads (All Must Yield PERMISSION_DENIED)
1. **Unauthenticated Workspace Read**: `GET /users/user_abc` with `auth == null` -> DENIED.
2. **Unverified Email Write**: `CREATE /users/user_abc` with `auth.uid == 'user_abc'` and `email_verified == false` -> DENIED.
3. **Cross-Tenant Ownership Spoof**: `CREATE /users/user_abc` with `auth.uid == 'attacker_xyz'` setting `{ "ownerId": "user_abc" }` -> DENIED.
4. **Shadow Ghost Field Injection**: `CREATE /users/user_abc` adding `{ "ownerId": "user_abc", "activeWatchlistName": "Core", "isAdmin": true, "createdAt": "<ts>", "updatedAt": "<ts>" }` -> DENIED by `hasOnly`.
5. **ID Poisoning Attack (1.5KB Junk ID)**: `CREATE /users/user_abc/watchlists/<1500_char_invalid_id>` -> DENIED by `isValidId(watchlistId)`.
6. **Orphaned Watchlist Write (Missing Parent Workspace)**: `CREATE /users/user_abc/watchlists/primary` when `/users/user_abc` does not exist -> DENIED by Master Gate `exists()`.
7. **Unbounded Symbol Array Flood (DoW)**: `CREATE /users/user_abc/watchlists/primary` with `symbols` array of `101` tickers -> DENIED by `data.symbols.size() <= 100`.
8. **Invalid Array Element Type**: `CREATE /users/user_abc/watchlists/primary` with `symbols: [12345]` -> DENIED by `data.symbols[0] is string`.
9. **Client Timestamp Forgery**: `UPDATE /users/user_abc/watchlists/primary` with `{ "updatedAt": "2020-01-01T00:00:00Z" }` != `request.time` -> DENIED.
10. **Immortal `createdAt` Tampering**: `UPDATE /users/user_abc/sandbox/paper` modifying `createdAt` or `ownerId` -> DENIED by `affectedKeys().hasOnly(...)` & `incoming().createdAt == existing().createdAt`.
11. **Negative / Overflow DEMAT Balance Spoof**: `UPDATE /users/user_abc/sandbox/paper` with `{ "cashBalance": -50000 }` or `999999999999` -> DENIED by range check.
12. **Blanket List Query Scraping**: `LIST /users/user_abc/watchlists` without constraining `ownerId == request.auth.uid` by a non-owner -> DENIED.
