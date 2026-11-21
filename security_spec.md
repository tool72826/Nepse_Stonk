# Nepse Stonk Security Specification (Eight Pillars & Dirty Dozen Audit)

## Phase 0: Data Invariants
1. **Master Gate Ownership**: No `/users/{userId}/watchlists/{watchlistId}`, `/users/{userId}/sandbox/{accountId}`, `/users/{userId}/strategies/{strategyId}`, or `/users/{userId}/backtestRuns/{runId}` document can be created or updated unless the parent `/users/{userId}` workspace exists and its `ownerId` equals `request.auth.uid`.
2. **Verified Identity & Zero PII**: Write and read access on `/users/{userId}` and all personal subcollections strictly require `request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId`. No PII (`email`, `phone`, `address`) is stored in `/users/{userId}` or public cache collections.
3. **Immutable Ownership & Timestamps**: `ownerId`, `workspaceId`, and `createdAt` are immutable across updates. Server timestamps (`request.time`) are strictly enforced on create (`createdAt == request.time`, `updatedAt == request.time`) and update (`updatedAt == request.time`).
4. **Strict Field Allowlisting & Bounds**: Only blueprint-declared keys are permitted via `keys().hasAll(...) && keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`. Path document IDs are validated via `^[a-zA-Z0-9_\-]+$` (`size() <= 128`), symbol lists are capped at `100` entries, strategy rule arrays at `12`, future project arrays at `15`, AGM briefings at `10`, vetted videos at `15`, publications at `20`, public corporate people profiles at `25`, article paragraphs at `20`, and numeric trust scores/balances strictly bounded.
5. **Safe List Queries & Public Non-PII Cache Scoping**: All `allow list` rules explicitly evaluate `resource.data` (`resource.data.ownerId == request.auth.uid` on private user collections, or `resource.data.visibility == 'public'` on non-PII `/tickerDossiers`, `/marketNews`, and `/vettedMedia` caches) without issuing parent `get()`/`exists()` calls during list execution.
6. **Verified Cache Writes & Public Officer Non-PII Isolation**: Creating or updating `/tickerDossiers/{symbol}`, `/marketNews/{articleId}`, or `/vettedMedia/{mediaId}` requires `isVerified()` (`email_verified == true`), strict identity integrity (`updatedBy == request.auth.uid`), valid schema types/bounds, and matching path IDs. `keyPeople` profiles contain exclusively public corporate officer/director disclosures—never private PII (`email`, `phone`, `address`).

## The "Dirty Dozen" Adversarial Payloads (All Must Yield PERMISSION_DENIED)
1. **Unauthenticated Workspace Read**: `GET /users/user_abc` with `auth == null` -> DENIED.
2. **Unverified Email Write**: `CREATE /users/user_abc` with `auth.uid == 'user_abc'` and `email_verified == false` -> DENIED.
3. **Cross-Tenant Ownership Spoof**: `CREATE /users/user_abc/strategies/strat_1` with `auth.uid == 'attacker_xyz'` setting `{ "ownerId": "user_abc" }` -> DENIED.
4. **Shadow Ghost Field Injection**: `CREATE /users/user_abc/strategies/strat_1` adding `{ ..., "isAdmin": true }` -> DENIED by `hasOnly`.
5. **ID Poisoning Attack (1.5KB Junk ID)**: `CREATE /users/user_abc/strategies/<1500_char_invalid_id>` -> DENIED by `isValidId(strategyId)`.
6. **Orphaned Strategy Write (Missing Parent Workspace)**: `CREATE /users/user_abc/strategies/strat_1` when `/users/user_abc` does not exist -> DENIED by Master Gate `exists()`.
7. **Unbounded Rule Array Flood (DoW)**: `CREATE /users/user_abc/strategies/strat_1` with `entryRules` containing `15` items -> DENIED by `data.entryRules.size() <= 12`.
8. **Invalid Array Element Type**: `CREATE /users/user_abc/watchlists/primary` with `symbols: [12345]` -> DENIED by `data.symbols[0] is string`.
9. **Client Timestamp Forgery**: `UPDATE /users/user_abc/strategies/strat_1` with `{ "updatedAt": "2020-01-01T00:00:00Z" }` != `request.time` -> DENIED.
10. **Immortal `createdAt` Tampering**: `UPDATE /users/user_abc/strategies/strat_1` modifying `createdAt` or `ownerId` -> DENIED by `affectedKeys().hasOnly(...)` & `incoming().createdAt == existing().createdAt`.
11. **Public Cache Impersonation**: `CREATE /tickerDossiers/NABIL` setting `updatedBy: "someone_else"` or `visibility: "private"` -> DENIED.
12. **Blanket List Query Scraping**: `LIST /users/user_abc/backtestRuns` without constraining `ownerId == request.auth.uid` by a non-owner -> DENIED.
