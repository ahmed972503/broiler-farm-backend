# Phase 3 — UI E2E + Offline Sync Audit & Remediation

**Date:** 2026-12-17  
**App:** Al-Barakah Broiler Farm  
**Prior report:** [PRODUCTION_AUDIT_REPORT_2026-12-17.md](./PRODUCTION_AUDIT_REPORT_2026-12-17.md)  
**Evidence root:** [phase-3-evidence/](./phase-3-evidence/)

---

## Executive summary

| Metric | Value |
|--------|--------|
| **Verdict** | **CONDITIONALLY READY** |
| Screens inventoried (route files) | **34** app screens (+ layouts) |
| Screens device E2E tested | **0** (adb/emulator unavailable) |
| Screens component-tested (Jest) | **4 suites** covering dashboard, reports, sales, daily-entry |
| Screens failed (device) | **0** (not run) |
| Screens BLOCKED (device UI) | **All interactive UI E2E** |
| Offline device scenarios | **BLOCKED** (no airplane-mode harness) |
| Offline unit / architecture | **PASS** (queue, idempotency, conflict LWW unit tests) |
| Sync code paths improved | Daily `DAILY_RECORD` batchId; weight `WEIGHT_RECORD` enqueue; sync 401 refresh; theme hydrate |
| Security (API RBAC) | **PASS** live 200/403/403/200; Jest **32/32** |
| Production writes this phase | **None** (`PHASE3_WRITE_POLICY=BLOCK_WRITES`) |
| Bugs fixed (safe scope) | CHO-01 daily-entry culls≠E.S.; weight enqueue; theme persist; sync 401; test isolation |
| Bugs remaining | Device offline proof; worker expense OfflineStore; other-batch 90 futures; shared coverage &lt;85% |

---

## Phase A — Repository & environment

### Active database

| Field | Value |
|-------|--------|
| Host | `aws-0-ap-southeast-2.pooler.supabase.com:6543` |
| DB | `postgres` |
| Classification | **PRODUCTION_LIKE** (Supabase pooler) |
| Write policy | **BLOCK_WRITES** |
| Evidence | `docs/phase-3-evidence/api/env_safety_2026-12-17.txt` |

### Stack (verified)

- `apps/api` — Express + Postgres  
- `apps/mobile` — Expo Router RN  
- `packages/shared` — formulas/schemas  
- Offline: `OfflineStore` (SQLite + AsyncStorage fallback) + `useSyncStore`  
- Auth: JWT + refresh in `api/client` / `useAuthStore`  
- Feature flags: `apps/mobile/src/features/flags.ts` (`WORKER_SHIFT_TIME_ENABLED=false`, `ROZ_MARRA_LEDGER_ENABLED=false`)

### Screen inventory (implementation routes)

| Screen | Role | Navigation | API / offline | Test status | Evidence |
|--------|------|------------|---------------|-------------|----------|
| `(auth)/login` | Both | Entry | `/api/auth/login` | Not device-tested | BLOCKED UI |
| `(admin)/dashboard` | Admin | Admin tabs | `/api/dashboard` | Jest PASS | component |
| `(admin)/sheds`, `[id]` | Admin | Nav | `/api/sheds` | Not device | BLOCKED |
| `(admin)/batches/*` | Admin | Nav | `/api/batches` | Not device | BLOCKED |
| `(admin)/daily-records` | Admin | Nav | `/api/daily-records` | Not device | BLOCKED |
| `(admin)/expenses` | Admin | Nav | `/api/expenses` | Not device | BLOCKED |
| `(admin)/feed` | Admin | Nav | `/api/feed/*` | Not device | BLOCKED |
| `(admin)/sales` | Admin | Nav | `/api/sales` | Jest PASS | component |
| `(admin)/reports` | Admin | Nav | `/api/reports/*` | Jest PASS | component |
| `(admin)/inventory` | Admin | Nav | `/api/inventory` | Not device | BLOCKED |
| `(admin)/staff` | Admin | Nav | `/api/staff` | Not device | BLOCKED |
| `(admin)/users` | Admin | Nav | `/api/auth/users` | Not device | BLOCKED |
| `(admin)/alerts` | Admin | Nav | `/api/alerts` | Not device | BLOCKED |
| `(admin)/settings` | Admin | Nav | `/api/settings` | Not device | BLOCKED |
| `(admin)/sheets/*` | Admin | Sheets hub | sheet APIs | Not device | BLOCKED |
| `(worker)/today` | Worker | Tabs | Offline DAILY_RECORD + API | Code + unit | PARTIAL |
| `(worker)/daily-entry` | Worker | Route | Offline DAILY_RECORD | Jest PASS | CHO-01 fix |
| `(worker)/weight` | Worker | Tabs | AsyncStorage + WEIGHT_RECORD enqueue | Code review | PARTIAL |
| `(worker)/history` | Worker | Tabs | Cache + FEED_TRANSFER | Code | PARTIAL |
| `(worker)/vaccinations` | Worker | Tabs | `/api/vaccinations` | Not device | BLOCKED |
| `(worker)/kharcha` | Worker | Route | No OfflineStore | Code — gap | PARTIAL/N/A flag |
| Theme/i18n | Both | Settings / header | AsyncStorage theme key | Code hydrate | UI BLOCKED |

---

## Phase B — Auth & RBAC

| Check | Result | Evidence |
|-------|--------|----------|
| Live worker own shed | **200** | `phase-3-evidence/tests/rbac_jest_live_2026-12-17.txt` |
| Live worker other shed | **403** | same |
| Live weight missing shed/batch | **403** | same |
| Live admin other shed | **200** | same |
| Jest RBAC | **32/32** | same |
| Worker admin-only UI deep links | **BLOCKED** (no device) | — |
| Token expiry UI | **PARTIAL** — client refresh + sync 401 retry coded; not device-proven | code |

Hidden UI is **not** treated as sole control; API middleware enforces shed access (Phase 2 + reconfirm).

---

## Phase C–D — UI E2E, theme, language

| Area | Status | Notes |
|------|--------|-------|
| Device E2E / screenshots | **BLOCKED** | `adb` not installed |
| Small/large Android / landscape | **BLOCKED** | no emulator |
| Theme light/dark persist | **PARTIAL** | `hydrateTheme` + `@broiler_farm_theme_mode` in `_layout`; not restart-tested on device |
| English / Roman Urdu | **PARTIAL** | `tx(en,ur)` + i18n JSON; **not RTL Urdu** (Roman Urdu); many labels dual-string; device toggle BLOCKED |
| Hardcoded strings | Likely remain on some admin sheets | CODE-REVIEW only |

Screenshots: **none fabricated**. See `phase-3-evidence/ui/README.md`.

---

## Phase E–G — Offline, weight, worker expense

### Offline scenarios 1–7

All **BLOCKED** on device (write policy + no emulator). Unit coverage:

- Queue empty / enqueue / idempotent ID / remove processed — **PASS** (`offlineStore.test.ts`)
- Sync ack clears queue; network failure keeps queue — **PASS** (`stores.test.ts`)
- Conflict LWW + audit — **PASS** (unit)

### Weight (Phase F)

| Item | Status |
|------|--------|
| Prior gap | AsyncStorage-only archive |
| Phase 3 fix | `weight.tsx` enqueues `WEIGHT_RECORD` with batchId/shedId/date + background `syncWithServer` |
| Device sync → DB proof | **BLOCKED** (no prod writes; no test DB write run) |
| Verdict | **PARTIAL** — code path present; not production-proven |

### Worker expense (Phase G)

| Item | Status |
|------|--------|
| `kharcha.tsx` OfflineStore | **Not found** |
| `ROZ_MARRA_LEDGER_ENABLED` | **false** |
| Server worker finance APIs | historically **403** (Phase 1/2) |
| Verdict | **PARTIAL / N/A for offline** until flag + queue implemented |

---

## Phase H — Business logic / CHO-01

**REQ-CHO-01:** surviving = start − 24h mortality; **E.S. not deducted from close**.

| Surface | Behavior after Phase 3 |
|---------|------------------------|
| `daily-entry` payload | `culls` = culls field; `customColumnES` = E.S.; closing via `computeCloseBirds(open, mort)` |
| Today chooza `saveHandlers` | `culls: 0`, `customColumnES` from E.S. |
| Shared formulas | still support culls in remaining-birds helpers for true culls |

Jest daily-entry asserts `customColumnES: 12`, `culls: 0`.

---

## Phase I — API / DB

- Critical write workflows **not** re-executed against production (BLOCK_WRITES).  
- Read-only RBAC live script reconfirmed.  
- Dedicated test DB: **still missing** — full `test:api` remains risky against live uniques.

---

## Phase J — Automated regression

| Suite | Command | Exit | Passed | Notes |
|-------|---------|-----:|-------:|-------|
| Shared | `npm run test:shared` | 1 | **68/68** | Branch cov 79.83% &lt; 85% (threshold unchanged) |
| Mobile | `npx jest --runInBand --forceExit --coverage=false` | 0 | **39/39** | |
| API RBAC | jest rbac_middleware + rbac | 0 | **32/32** | |
| Live RBAC | `audit_rbac_phase2_live.js` | 0 | 4 checks | |

---

## Phase K — Findings & fixes

### Bugs fixed this phase

| ID | Sev | Defect | Fix | Regression |
|----|-----|--------|-----|------------|
| P3-01 | P1 | Daily entry mapped E.S. into `culls` | Separate culls / customColumnES | daily_entry.test |
| P3-02 | P2 | Weight samples never queued for sync | `enqueueMutation('WEIGHT_RECORD')` | code + syncService existing test |
| P3-03 | P2 | Theme not hydrated on launch | `hydrateTheme` in root layout | code |
| P3-04 | P2 | Sync 401 dropped pending without refresh | refresh then retry in `useSyncStore` | stores tests |
| P3-05 | P3 | OfflineStore Jest isolation / clearAll web fallback | `__resetForTests`, clearAll web path, require sqlite | offlineStore + stores |
| P3-06 | P3 | Stale mobile component tests vs flags/APIs | Updated mocks & assertions | admin/lifting/daily |

### Remaining findings

| ID | Sev | Item |
|----|-----|------|
| P3-R1 | P1 | Full device UI E2E + offline airplane scenarios **BLOCKED** |
| P3-R2 | P2 | Weight sync not proven to Postgres on a test DB |
| P3-R3 | P2 | Worker expense offline queue absent |
| P3-R4 | P3 | Other-batch **90** future-dated daily rows untouched |
| P3-R5 | P3 | Shared branch coverage below 85% |

---

## Requirement traceability (delta vs Phase 1–2)

Previous counts preserved unless re-verified. Material Phase 3 updates:

| REQ | Prior | Phase 3 | Notes |
|-----|-------|---------|-------|
| REQ-CHO-01 | PARTIAL | **PARTIAL→improved** | daily-entry aligned; device UI still BLOCKED |
| REQ-WGT-01 | PARTIAL (AsyncStorage-only) | **PARTIAL** | enqueue added; DB sync unproven |
| REQ-TOD-06 / NF offline | PARTIAL/BLOCKED | **PARTIAL** | unit PASS; device BLOCKED |
| REQ-UX-01…04 | PARTIAL UI-BLOCKED | **BLOCKED/PARTIAL** | still no device |
| REQ-RBAC-01/03 | PASS | **PASS** | reconfirmed live + Jest |
| REQ-LED-03 expense | PARTIAL | **PARTIAL** | no OfflineStore |

Overall (unchanged headline counts pending full matrix re-score):

| Status | Count |
|--------|------:|
| PASS | **65** |
| PARTIAL | **79** |
| BLOCKED | **2** (+ many UI items remain PARTIAL with UI-BLOCKED evidence code) |
| FAIL | **0** |
| Total | **146** |

---

## Change log (Phase 3 code)

| File | Why |
|------|-----|
| `apps/mobile/app/(worker)/daily-entry.tsx` | CHO-01 payload; safe Alert for Jest |
| `apps/mobile/app/(worker)/weight.tsx` | WEIGHT_RECORD enqueue + background sync |
| `apps/mobile/app/_layout.tsx` | theme hydrate (prior turn) |
| `apps/mobile/src/db/offlineStore.ts` | pending bump, test reset, clearAll web, require sqlite |
| `apps/mobile/src/store/useSyncStore.ts` | 401 refresh retry (prior turn) |
| `apps/mobile/src/theme/index.ts` | persist/hydrate (prior turn) |
| `apps/mobile/src/components/worker/today/handlers/saveHandlers.ts` | DAILY_RECORD + batchId (prior turn) |
| `apps/mobile/src/__tests__/*` | align with flags/APIs; CHO-01 assert |
| `docs/phase-3-evidence/**` | evidence |
| This report + main audit Section P | reporting |

---

## Remaining blockers (release)

| Blocker | Prevents READY? | Action |
|---------|-----------------|--------|
| No device UI/offline proof | **Yes** for unconditional READY | Emulator/device pass + screenshots |
| No dedicated test DB for mutating API/offline sync proof | **Yes** for sync READY claim | Provision test branch DB |
| Weight DB persistence unproven | Medium | Sync against test DB |
| Worker expense offline missing | Medium if flag enabled | Implement OfflineStore EXPENSE path |
| 90 other-batch futures | Low (app through-today filters) | Separate cleanup approval |

---

## Final production readiness decision

# **CONDITIONALLY READY**

Objective basis: Phase 2 P0 RBAC + S1 future cleanup remain valid; Phase 3 improved offline/weight/CHO-01 code and mobile Jest **39/39**, but **device UI E2E and offline sync scenarios remain BLOCKED**, and production writes were correctly refused. Unconditional **READY** is not justified.
