# Phase 4 — Final Verification & Production Gate

**Date:** 2026-12-17  
**Prior:** Phase 1–3 in `PRODUCTION_AUDIT_REPORT_2026-12-17.md`, `PHASE_3_UI_E2E_OFFLINE_SYNC_AUDIT.md`  
**Evidence:** `docs/PHASE_4_TEST_EVIDENCE/`  
**Future-row class report:** `docs/PHASE_4_OTHER_BATCH_FUTURE_RECORDS_CLASSIFICATION.md`

---

## Executive verdict

# **CONDITIONALLY READY**

Unconditional **READY** is **not** justified: no dedicated test database (weight/offline→Postgres persistence blocked), no device/emulator (UI + airplane offline blocked). Security RBAC remains green; shared coverage threshold now **met**; 90 future rows classified read-only and **not deleted**.

---

## Task 1 — Environment & database safety

| Check | Result |
|-------|--------|
| Active host | `aws-0-ap-southeast-2.pooler.supabase.com` |
| Database | `postgres` |
| Classification | **PRODUCTION_LIKE** (Supabase pooler) |
| `TEST_DATABASE_URL` / `DATABASE_URL_TEST` | **NOT_CONFIGURED** |
| Dedicated test DB | **No** |
| Phase 4 write policy | **BLOCK_WRITES** |
| Production mutations this phase | **None** |

**Missing for mutating tests:**

1. `TEST_DATABASE_URL` (or `DATABASE_URL_TEST` / `PHASE4_TEST_DATABASE_URL`) pointing at an isolated branch/DB  
2. `ALLOW_PHASE4_TEST_WRITES=1`  
3. `PHASE4_CONFIRM_TEST_DB=1`  
4. Test URL must not be the same host+db as production unless explicitly dual-confirmed

Evidence: `PHASE_4_TEST_EVIDENCE/env/env_safety.txt`, `scripts/phase4_env_safety.js`

---

## Task 2 — Weight persistence

| Step | Status |
|------|--------|
| Code: `weight.tsx` → `OfflineStore.enqueueMutation('WEIGHT_RECORD')` | Present (Phase 3) |
| Code: `syncService` WEIGHT_RECORD handler | Present |
| Code: `weight_records` model / routes | Present |
| Unit/API sync test (historical in `sync.test.ts`) | Exists — **must not run against production** |
| Create → queue → sync → Postgres → ack → idempotency → restart | **BLOCKED** |

**Blocker:** No isolated test database. Refused to write weight rows to production Supabase.

Evidence: `PHASE_4_TEST_EVIDENCE/weight/BLOCKED.md`

---

## Task 3 — Offline sync (device)

| Scenario | Status |
|----------|--------|
| 1 Online daily record | **BLOCKED** |
| 2 Offline daily record | **BLOCKED** |
| 3 Reconnect auto-sync | **BLOCKED** |
| 4 Restart before reconnect | **BLOCKED** |
| 5 Retry after API failure | **BLOCKED** (unit only) |
| 6 Expired token + refresh | **BLOCKED** (code path Phase 3; not device) |
| 7 Duplicate / idempotency | **BLOCKED** (unit only) |

**Required setup:** Android SDK + `adb` + AVD or physical device with Expo Go; network airplane toggle; optional `TEST_DATABASE_URL` for Postgres assert after sync.

Host check: `adb` not found; emulator not found; Expo CLI **0.18.31** present.  
Expo Web was **not** used as a substitute for Android proof.

Evidence: `PHASE_4_TEST_EVIDENCE/offline/BLOCKED.md`

---

## Task 4 — Worker expense offline

| Surface | Production-enabled? | Offline |
|---------|---------------------|---------|
| `kharcha.tsx` (blank flock kharcha / sheets) | Yes (route live) | Online `POST /api/sheets/kharcha` only — **no OfflineStore** |
| Roz-Marra History `ExpenseSection` | **`ROZ_MARRA_LEDGER_ENABLED=false`** (not enabled) | AsyncStorage list + direct `POST /api/expenses`; **no** `enqueueMutation('EXPENSE')` |
| Server `syncService` `EXPENSE` | Implemented | Unused by current Roz-Marra save path |
| Flag flipped without fix? | — | **Risk:** local-only / failed POST with “sync later” comment but **no sync queue** → potential lost server persistence |

**Flag not enabled** (per rules).

**REQ-NF-04** (offline queue must support expense): server entity exists; worker Roz-Marra path **incomplete**.  
**REQ-LED-03 / REQ-KH-***: blank kharcha screen exists; offline not proven.

**Proposed implementation (not done — needs approval):** On Roz-Marra save, `OfflineStore.enqueueMutation('EXPENSE', …)` with idempotent clientMutationId; rely on `/api/sync` instead of only direct POST; confirm worker authorization for expense create vs sheets kharcha.

---

## Task 5 — UI / UX

| Tool | Available |
|------|-----------|
| Android SDK / adb / emulator | **No** |
| Expo CLI | Yes (0.18.31) |
| Playwright / device automation | Not configured for this app |

Device UI (login, dashboards, theme, Urdu, restart persistence): **BLOCKED**.  
No screenshots fabricated.

Evidence: `PHASE_4_TEST_EVIDENCE/ui/README.md`

---

## Task 6 — Shared coverage

| Metric | Before Phase 4 | After |
|--------|----------------:|------:|
| Tests | 68/68 | **74/74** |
| Branch coverage | 79.83% | **89.71%** (218/243) |
| Statements / lines / funcs | high | **100%** |
| Exit code | 1 (threshold) | **0** |
| Threshold changed? | — | **No** |

Meaningful tests added for `buildBuyerKhataRows` (createdAt sort), kharcha/medicine edge branches, staff schema monthlySalary / refine failure.

Evidence: `PHASE_4_TEST_EVIDENCE/tests/shared_coverage.txt`

Also re-run: mobile Jest **39/39**; live RBAC **200/403/403/200**.

---

## Task 7 — 90 future records (READ-ONLY)

See **`docs/PHASE_4_OTHER_BATCH_FUTURE_RECORDS_CLASSIFICATION.md`**.

| Finding | Detail |
|---------|--------|
| Count | **90** unchanged |
| Batches | COBB-01, S2, S3, S4, S5 — **18 each** |
| Creator | admin `user_admin_001` on **2026-12-15** |
| Classification | **LIKELY_SYNTHETIC_SEED_ORPHAN_RELATIONAL_FK** |
| Action taken | **None** (no delete/update) |

Integrity note: nearly all future rows (and most S1 historical rows) have **NULL** relational `batch_id` with JSON `batchId` populated — join hygiene risk for SQL that only uses the column.

---

## Task 8 — Requirements reconciliation (Phase 4 deltas)

Headline counts after Phase 4 evidence (146 REQ-IDs). Only statuses with new evidence move; UI-only items stay PARTIAL/BLOCKED.

| Status | Count | Notes |
|--------|------:|-------|
| **PASS** | **66** | + shared coverage / NF formula confidence; RBAC reconfirm |
| **PARTIAL** | **77** | Weight enqueue still unproven to DB; expense offline incomplete |
| **BLOCKED** | **3** | Device UI E2E, device offline scenarios, weight Postgres persistence (test DB missing) |
| **FAIL** | **0** | |
| **Total** | **146** | |

Material updates vs Phase 3:

| REQ | Prior | Phase 4 | Evidence |
|-----|-------|---------|----------|
| REQ-WGT-01 | PARTIAL | **PARTIAL** | Local archive OK per spec; server sync code present, DB proof BLOCKED |
| REQ-TOD-06 / DR-02 offline | PARTIAL | **PARTIAL** / device **BLOCKED** | Unit only |
| REQ-NF-04 expense offline | PARTIAL | **PARTIAL** | Server EXPENSE sync exists; Roz-Marra does not enqueue |
| REQ-UX-01…04 | PARTIAL UI-BLOCKED | **BLOCKED** (device) | No adb |
| REQ-RBAC-01/03 | PASS | **PASS** | Live reconfirm |
| Shared formula quality / NF math | PARTIAL coverage gate | **PASS** on coverage gate | 89.71% branches |

Full matrix remains in `PRODUCTION_AUDIT_REPORT_2026-12-17.md` Section B with Section Q deltas.

---

## Remaining blockers

| # | Blocker | Blocks READY? | Next action |
|---|---------|---------------|-------------|
| 1 | No dedicated test DB | **Yes** | Provision Neon/Supabase branch; set `TEST_DATABASE_URL` + confirm flags |
| 2 | Weight/offline → Postgres unproven | **Yes** for sync claims | Run Task 2 lifecycle on test DB |
| 3 | No device/emulator | **Yes** for UI/offline MUST UX | Install Android SDK or use physical Expo Go |
| 4 | Roz-Marra expense not queue-synced | Medium (flag off) | Implement OfflineStore EXPENSE before enabling flag |
| 5 | 90 future seed-like rows + null `batch_id` | Medium (KPI mitigated by through-today filters) | Approval + DRY_RUN cleanup; fix FK writers |

---

## Exact next actions (ordered)

1. **Create isolated test database** (Neon branch or Supabase branch) and wire `TEST_DATABASE_URL`.  
2. Point API Jest + a Phase-4 weight sync script at that DB only; prove WEIGHT_RECORD end-to-end.  
3. Install Android emulator or connect a phone; execute offline scenarios 1–7 with screenshots under `PHASE_4_TEST_EVIDENCE/ui/` and `offline/`.  
4. Before enabling `ROZ_MARRA_LEDGER_ENABLED`, wire `EXPENSE` into OfflineStore queue and verify worker auth path.  
5. After farm confirmation, optionally cleanup 90 futures **per batch** with backup (do not start without approval).  
6. Plan a migration/backfill for NULL `daily_records.batch_id` from JSON (separate approved change).

---

## Database mutations

**None.** All DB access was SELECT-only classification / S1 verification / env inspection.

---

## Files changed (Phase 4)

| File | Why |
|------|-----|
| `packages/shared/src/formulas/formulas.test.ts` | Branch coverage — meaningful edge cases |
| `packages/shared/src/schemas/schemas.test.ts` | CreateStaff monthlySalary / refine branches |
| `scripts/phase4_env_safety.js` | Test-DB gate |
| `scripts/phase4_classify_future_records.js` | Read-only 90-row classifier |
| `scripts/phase4_future_records_debug.js` | Orphan FK discovery |
| `scripts/phase4_inspect_sheds_schema.js` | Schema inspect |
| `scripts/phase4_s1_readonly_check.js` | S1 integrity read-only |
| `docs/PHASE_4_*.md` + `PHASE_4_TEST_EVIDENCE/**` | Deliverables |
| `docs/PRODUCTION_AUDIT_REPORT_2026-12-17.md` | Section Q reconciliation |
