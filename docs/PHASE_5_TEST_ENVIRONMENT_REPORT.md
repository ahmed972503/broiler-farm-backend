# Phase 5 — Isolated Test Environment & Device Verification

**Date:** 2026-12-17  
**Baseline:** Phase 4 CONDITIONALLY READY  
**Evidence:** `docs/PHASE_5_TEST_EVIDENCE/`  
**Device report:** `docs/PHASE_5_DEVICE_E2E_REPORT.md` (BLOCKED)

---

## Final verdict

# **CONDITIONALLY READY**

Not **READY**: isolated `TEST_DATABASE_URL` still missing (weight/offline→Postgres blocked); Android device/emulator still unavailable (UI + offline scenarios blocked). Fail-closed guard now prevents Jest from mutating production.

---

## Task 1 — Test database setup readiness

### Findings

| Item | Result |
|------|--------|
| `TEST_DATABASE_URL` supported? | **Yes** (after Phase 5) via `testDatabaseGuard` + config |
| Silent fallback to `DATABASE_URL` in `NODE_ENV=test`? | **No — removed** (fail-closed) |
| Production-like hosts accepted as test DB? | **Rejected** (supabase/neon/pooler patterns) |
| Same host+db as production? | **Rejected** |
| Missing test URL? | Aborts Postgres pool / mutating integration tests |
| Migrations on isolated DB | Possible once URL set (`initNeonDatabase` CREATE IF NOT EXISTS) — **not run** this phase |
| Cloud provisioning | **Not performed** (no authorization) |

### Guard implementation

| File | Role |
|------|------|
| `apps/api/src/config/testDatabaseGuard.ts` | Parse identity; reject prod-like; no credential logging |
| `apps/api/src/config/index.ts` | `databaseUrl` from test resolver in `NODE_ENV=test` |
| `apps/api/src/config/postgres.ts` | `getPostgresPool` / `initNeonDatabase` assert guard |
| `apps/api/src/__tests__/globalSetup.ts` | Warn early; do not inject prod URL |
| `apps/api/src/app.ts` | Rethrow init errors in test |
| `apps/api/.env.example` | Documents `TEST_DATABASE_URL` |
| `scripts/phase5_env_safety.js` | Operator-facing identity check |

### Proof of fail-closed

`npx jest src/__tests__/rbac.test.ts` without `TEST_DATABASE_URL` → all cases abort with:

`[TEST_DB_GUARD] TEST_DATABASE_URL is not configured…`

→ **no production Shed.create / writes**.

Guard unit tests: **7 passed** (`test_database_guard.test.ts`).

### Required operator config (not created here)

```text
TEST_DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:5432/broiler_test
```

Must be local or otherwise non–production-like. Never the Supabase pooler URL.

Evidence: `PHASE_5_TEST_EVIDENCE/env/env_safety.txt`

---

## Task 2 — Weight persistence lifecycle

| Step | Status |
|------|--------|
| Code path (enqueue WEIGHT_RECORD) | Present (Phase 3) |
| Isolated DB create → queue → sync → Postgres → ack → idempotency → restart | **BLOCKED** |

**Blocker:** `TEST_DATABASE_URL` missing. Refused production writes.

Evidence: `PHASE_5_TEST_EVIDENCE/weight/BLOCKED.md`

---

## Task 3 — Expense offline architecture

### Surfaces (flags unchanged; `ROZ_MARRA_LEDGER_ENABLED` remains **false**)

| Surface | Flag | Write path | OfflineStore |
|---------|------|------------|--------------|
| Blank Kharcha `kharcha.tsx` | Always available | `POST /api/sheets/kharcha` | **No** |
| Roz-Marra History `ExpenseSection` | `ROZ_MARRA_LEDGER_ENABLED=false` | AsyncStorage + `POST /api/expenses` | **No** `enqueueMutation('EXPENSE')` |
| Server sync | — | `syncService` case `EXPENSE` | Supported server-side |

### Gaps before production offline expense

1. Roz-Marra must enqueue `EXPENSE` with stable `clientMutationId`.  
2. Retry/idempotency via `/api/sync` (not only optimistic AsyncStorage).  
3. Confirm worker authorization for expense create vs admin-only `/api/expenses`.  
4. Independent tests on isolated DB + device airplane mode.

**Not implemented this phase** (cannot safely E2E-verify without test DB/device; flag must stay off).

Evidence notes: `PHASE_5_TEST_EVIDENCE/expense/` (architecture captured in this report).

---

## Task 4–5 — Android UI + offline scenarios

| Check | Result |
|-------|--------|
| ADB | **Not found** |
| ANDROID_HOME / SDK | **Not set** |
| Emulator AVDs | **Not found** |
| Expo CLI | Present (0.18.x) — **not used as Android proof** |
| Scenarios 1–7 | **BLOCKED** |
| Screenshots | **None** (none fabricated) |

See `PHASE_5_DEVICE_E2E_REPORT.md`.

---

## Task 6 — Regression

| Suite | Result | Notes |
|-------|--------|-------|
| Guard + rbac_middleware | **28 passed** | Safe (no prod writes) |
| Shared Jest | **74/74**, branches **89.71%**, exit **0** | Threshold unchanged |
| Mobile Jest | **39/39** | |
| Live RBAC (read-only) | **200 / 403 / 403 / 200** | |
| `rbac.test.ts` integration | **Fail-closed abort** | Environment — expected without test DB |
| Weight sync integration | **Not run** against prod | BLOCKED |

Classification of `rbac.test` abort: **Environment issue** (missing isolated DB), not a product defect.

---

## Task 7 — 90 future records

**READ ONLY.** Preserved:

`docs/PHASE_4_TEST_EVIDENCE/future-records/future_records_classification_2026-12-17.json`

No delete/update/reassign. No cleanup.

---

## Production mutation confirmation

**Production was not mutated in Phase 5.**

- Active host (identity only): `aws-0-ap-southeast-2.pooler.supabase.com` / db `postgres`  
- Mutating Jest paths aborted by guard  
- Live RBAC script is authorization-read only  

---

## Remaining blockers

1. Provision **isolated** Postgres (`TEST_DATABASE_URL`) — local or dedicated branch (not Supabase prod pooler).  
2. Re-run weight lifecycle + API integration tests against that DB.  
3. Install Android SDK/ADB/emulator (or physical device) for UI + offline 1–7.  
4. Before enabling Roz-Marra: OfflineStore `EXPENSE` queue + auth proof.  
5. 90 futures: wait for farm approval + backup before any cleanup.

---

## Recommended next action

1. Stand up local Postgres database `broiler_test`.  
2. Set `TEST_DATABASE_URL` in `apps/api/.env` (not committed).  
3. Re-run `npx jest src/__tests__/rbac.test.ts src/__tests__/sync.test.ts` and weight persistence script.  
4. Install Android toolchain; execute device E2E + offline matrix.  
5. Re-evaluate for **READY** only after those PASS with evidence.
