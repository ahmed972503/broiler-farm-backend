# Phase 7 — Offline Reliability Report

**Date:** 2026-12-17  
**DB for integration:** `127.0.0.1:5432/broiler_test` only  
**Feature flag:** `ROZ_MARRA_LEDGER_ENABLED = false` (**not enabled**)

---

## Verdict (this track)

| Track | Result |
|-------|--------|
| Weight offline architecture (code) | **PASS** (implemented) |
| Weight device airplane E2E | **BLOCKED** |
| EXPENSE OfflineStore implementation | **PASS** (code + unit + API sync) |
| Roz-Marra flag enablement | **NOT SAFE YET** — needs device E2E + explicit approval |
| Overall Phase 7 | **CONDITIONALLY READY** (device still open) |

---

## Weight lifecycle (code audit)

| Step | Implementation | Device evidence |
|------|----------------|-----------------|
| 1 Online create | `weight.tsx` → `OfflineStore.enqueueMutation(WEIGHT_RECORD)` + background sync | **BLOCKED** |
| 2 Disconnect | OS airplane mode | **BLOCKED** |
| 3 Offline create | Same enqueue path (local first) | **BLOCKED** |
| 4 Queue persistence | SQLite / AsyncStorage fallback | Unit **PASS** |
| 5–6 App restart | Queue survives `__resetForTests` / storage | Unit **PASS** |
| 7–8 Reconnect sync | `useSyncStore.syncWithServer` → `/api/sync` | API **PASS** on broiler_test |
| 9 Server record | `handleWeightRecordSync` | Phase 6/7 sync **PASS** |
| 10–11 Retry / no dup | AuditLog idempotency + stable mutation id | API **PASS** |
| 12 Flock/shed/date/avg | Payload includes batchId, shedId, date, averageWeightGrams | Code review **PASS** |

Idempotency key pattern: `weight_${flockId}_${date}_${age}_${weight}`.

---

## Why EXPENSE was missing from OfflineStore

| Finding | Detail |
|---------|--------|
| UI path | `handleSaveExpense` saved AsyncStorage list + `POST /api/expenses` |
| RBAC gap | `/api/expenses` is **admin-only** (`requireAdmin`) — workers get 403 |
| Sync path | Server already supported `entityType: EXPENSE` in `SyncService` |
| Gap | Worker Roz-Marra never enqueued `EXPENSE` on `OfflineStore` |
| Flag | UI gated by `ROZ_MARRA_LEDGER_ENABLED` (still false) |

### Implementation (flag still OFF)

1. `handleSaveExpense` → local list + `OfflineStore.enqueueMutation("EXPENSE", …, localId)`.  
2. Authenticated `syncWithServer` (not admin `/api/expenses`).  
3. Stable idempotency key = local `exp-<timestamp>` id.  
4. `pendingSync` flag for failed/deferred visibility.  
5. `lastSyncResults` on sync store for serverId remapping.  
6. `handleExpenseSync` validates amount/category/date/description.  
7. Preset category `cleaning_disinfection` → `maintenance` (valid enum).

---

## Automated tests (evidence)

### Mobile

```bash
cd apps/mobile && npm test -- --runInBand --forceExit \
  src/__tests__/expenseOfflineStore.test.ts src/__tests__/stores.test.ts
```

| Suite | Result |
|-------|--------|
| `expenseOfflineStore.test.ts` | **9/9 PASS** |
| `stores.test.ts` | **PASS** (incl. EXPENSE network-failure queue retain) |

Covers: offline enqueue, restart persistence, duplicate retry, weight/expense isolation, 503/401 retain queue, sync ack + `lastSyncResults`, concurrent sync guard, UI list vs sync queue.

### API (broiler_test)

```bash
cd apps/api && npx jest --runInBand --forceExit src/__tests__/sync.test.ts
```

| Result | Value |
|--------|--------|
| Exit | **0** |
| Tests | **13/13 PASS** |
| Guard | `host=127.0.0.1 db=broiler_test source=test` |
| New | Phase 7 EXPENSE validate + idempotent + invalid amount |

Production `DATABASE_URL` **not** used for writes.

---

## Remaining gaps before enabling Roz-Marra

1. Android airplane E2E for weight **and** expense (device required).  
2. Worker cannot `GET /api/expenses` — UI remains local-first; admin list is separate.  
3. Explicit product approval to set `ROZ_MARRA_LEDGER_ENABLED = true`.  
4. Optional: worker-readable expense list endpoint (out of scope unless requested).

**Do not enable the flag based on this report alone.**
