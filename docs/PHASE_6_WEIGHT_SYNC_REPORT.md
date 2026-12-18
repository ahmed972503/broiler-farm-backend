# Phase 6 — Weight / Sync Verification Report

**Date:** 2026-12-17  
**Database:** `127.0.0.1:5432/broiler_test` only

---

## Verdict for this track

**API sync + WEIGHT_RECORD persistence on isolated DB: PASS**  
**Mobile OfflineStore unit queue: PASS** (prior mobile Jest)  
**Device airplane-mode / OfflineStore on phone: BLOCKED** (no ADB)

---

## Sync integration (`sync.test.ts`)

```bash
cd apps/api && npx jest --runInBand --forceExit src/__tests__/sync.test.ts
```

| Result | Value |
|--------|--------|
| Exit | **0** |
| Tests | **12 passed / 12 total** |
| DB log | `Connecting host=127.0.0.1 db=broiler_test source=test` |

Relevant cases:

| Test | Result |
|------|--------|
| Offline sync packet + **idempotency** | **PASS** |
| WEIGHT_RECORD create and update | **PASS** |
| DAILY_RECORD / ATTENDANCE / FEED_* / SALE / VACCINATION / MEDICINE | **PASS** |

Fixture note: unique `shedNumber` / username required so fixtures do not collide with `initNeonDatabase` seed sheds 1–5 on broiler_test (test isolation fix in `sync.test.ts`).

---

## Weight Postgres evidence (broiler_test)

```bash
node scripts/phase6_verify_test_db_post_tests.js
```

| Check | Result |
|-------|--------|
| `current_database` | `broiler_test` |
| `weight_records` table | Present |
| Row count after suite | **≥ 1** |
| Sample | date `2026-03-14`, avg **865** g, sampleSize **60** (matches update mutation in suite) |

Lifecycle mapping:

| Step | Evidence type | Status |
|------|---------------|--------|
| Create weight via sync CREATE | Integration | **PASS** |
| Persist in Postgres | DB query | **PASS** |
| Update same record | Integration | **PASS** |
| Idempotent clientMutationId (daily/attendance packet) | Integration | **PASS** |
| Mobile OfflineStore enqueue in RN app | Code + unit | **PARTIAL** (not re-device-tested) |
| Airplane-mode queue → sync on device | Device | **BLOCKED** |

---

## RBAC integration

```bash
cd apps/api && npx jest --runInBand --forceExit src/__tests__/rbac.test.ts
```

**11/11 PASS** on broiler_test (worker shed boundaries, weight without shed context, finance 403s).

---

## Still BLOCKED / PARTIAL

| Item | Status |
|------|--------|
| Android UI E2E | **BLOCKED** |
| Offline scenarios 1–7 on device | **BLOCKED** |
| Roz-Marra EXPENSE OfflineStore | **PARTIAL** / flag OFF — not implemented |
| Full production READY | **No** — device + expense offline remain |

---

## Production mutation confirmation

**No production writes.** Weight row evidence was read from `broiler_test` only.
