# Al-Barakah Broiler Farm — Production Audit Report

**Date:** 2026-12-17  
**Scope:** A-to-Z requirements audit (REQ-AUTH-01 … REQ-NF-05)  
**Source of truth:** [FULL_REQUIREMENTS_SPECIFICATION.txt](./FULL_REQUIREMENTS_SPECIFICATION.txt) (146 unique REQ-IDs; Section 21 future features N/A)  
**Auditor role:** Evidence-based production readiness review (code + live Postgres + localhost API smoke + unit tests). No fabricated screenshots.

---

## Executive Summary

**Verdict: CONDITIONALLY READY**

Phase 1–3 plus **Phase 4 final verification** are in place. Core data path remains evidence-backed: Postgres as system of record, JWT + RBAC, Shed 1 through-today **9** rows with closing **5468**, finance endpoints denied to workers. Shared tests now **74/74** with branch coverage **89.71%** (threshold met). Dedicated test DB and device E2E remain missing — see Section **Q** and [PHASE_4_FINAL_VERIFICATION_REPORT.md](./PHASE_4_FINAL_VERIFICATION_REPORT.md).

**Phase 2 P0 (executed — historical, still valid):**
- **RBAC:** `requireShedAccess` no longer allows missing shed context; live regression confirms worker own shed **200**, cross-shed **403**, weight without shed/batch **403** (Jest **32/32** on middleware + integration). Reconfirmed in Phase 3.
- **Future seed rows:** Classified as synthetic seed from `seed_shed1_45day_flock.js`; seed script fixed to through-today-only; **36 rows DELETED** after explicit user approval (2026-12-17) — post-DB verify: future count **0**, through-today **9** unchanged, other-batch futures unchanged (**90**), total daily delta **36**.

**Phase 3 (2026-12-17 — see [PHASE_3_UI_E2E_OFFLINE_SYNC_AUDIT.md](./PHASE_3_UI_E2E_OFFLINE_SYNC_AUDIT.md)):**
- Production write policy **BLOCK_WRITES**; device UI E2E **BLOCKED** (no `adb`/emulator).
- Code fixes: CHO-01 daily-entry culls recorded separately; weight `WEIGHT_RECORD` enqueue; theme hydrate; sync 401 refresh; mobile Jest **39/39**.
- Offline airplane scenarios **not** device-proven.

**Active database:** app `DATABASE_URL` host = **Supabase pooler** `aws-0-ap-southeast-2.pooler.supabase.com` / db `postgres`. Local `.neon` metadata lists project `small-wind-66044746` branch label `production` but is **not** the active connection string.

**Phase 4 (2026-12-17):** Production write policy **BLOCK_WRITES**; no dedicated `TEST_DATABASE_URL` → weight/offline→Postgres **BLOCKED**; adb/emulator unavailable → UI/offline device **BLOCKED**; 90 futures **classified read-only** — **not deleted**; shared coverage gate **PASS**.

**Phase 5 (2026-12-17):** Fail-closed `TEST_DATABASE_URL` guard shipped — Jest **no longer falls back** to production `DATABASE_URL`. Weight/device/offline remain **BLOCKED** until isolated DB + Android toolchain exist. See Section **R**.

**Phase 6 (2026-12-17):** Operator configured `TEST_DATABASE_URL` → `127.0.0.1:5432/broiler_test` (`TEST_DB_SAFE true`). Schema applied to test DB only. **RBAC 11/11** and **sync** (WEIGHT_RECORD + idempotency) **PASS** on broiler_test. Production Supabase **not** used for writes. See Section **S**.

**Phase 7 (2026-12-17):** ADB present but **no device/AVD** — Android UI/offline E2E **BLOCKED**. **EXPENSE OfflineStore** implemented (workers sync via `/api/sync`). Mobile expense offline **9/9**; API sync **13/13** on broiler_test. `ROZ_MARRA_LEDGER_ENABLED` remains **false**. See Section **T**.

Residual blockers for full **READY**: Android device UI + airplane offline; explicit approval before enabling Roz-Marra; 90 futures remain untouched.

---

## A. Overall Health

| Metric | Value |
|--------|------:|
| Total REQ-IDs in scope | 146 |
| **PASS** | 66 (45.2%) — Phase 4: +coverage gate; RBAC reconfirm |
| **PARTIAL** | 77 (52.7%) |
| **BLOCKED** | 3 (2.1%) — device UI E2E, device offline, weight Postgres persistence |
| **FAIL** | 0 (0.0%) |
| **N/A** | 0 — Section 21 future features excluded (no REQ-IDs) |
| Strict pass rate | 66 / 146 = **45.2%** |
| Pass + Partial (evidence of implementation) | 143 / 146 = **97.9%** |
| MUST reqs with live S1 evidence | **High** on AUTH login, SYNC-01/02/05/07, SHED-04/05, FLK-05/09, core RBAC-04 |

### Architecture (verified)

| Layer | Evidence |
|-------|----------|
| Monorepo | `apps/api` (Express + Postgres/Neon JSONB), `apps/mobile` (Expo RN), `packages/shared` |
| System of record | Postgres (**26 tables**: sheds, batches, daily_records, users, …) via **Supabase pooler** (active `DATABASE_URL`) |
| Legacy | Mongo present in repo but **unused** for production path; `.neon` file is metadata only for this env |

### Live evidence snapshot (2026-12-17)

| Item | Value |
|------|--------|
| Reference batch | **FLOCK-2026-S1-1** — `chicksPlaced=5500`, placement **2026-12-09**, status **active**, shed **shed_001** |
| Expected flock day (today) | **9** |
| Daily records (S1) | Originally **45** (**9** through-today + **36** future seed); **after approved cleanup: 9 through-today only** (future = 0) |
| Day 1 row | opening **5500**, close **5496**, mortality **4**, age **1** |
| Remaining birds (through-today) | **5468** as of 2026-12-17 |
| Wrong remaining if future rows included | **5413** |
| Bad markers in S1 daily rows | **None** (no 19888 / 19480 / 8000) |
| Other active flocks | S2 6000, S3 6500, S4 7000; S5 8000 **closed**; extra **COBB-01 20000** |

### Automated / smoke summary

| Suite | Result |
|-------|--------|
| `smoke_all_pages.js` (localhost:5000) | **54 pass**, 1 fail = `no_active_batch_Shed 5` (expected — flock closed) |
| Login | admin/admin123 OK; worker1/worker123 OK; bad password **401** |
| Shed 1 API | birds=**5468**, day=**9**, placed=**5500**, batch=FLOCK-2026-S1-1 |
| Worker same shed | birds=**5468** (SYNC-01) |
| Worker 403 | `/expenses`, `/sales`, `/dashboard`, `/reports` |
| `test:shared` | Phase 4: **74 passed**; branch coverage **89.71% ≥ 85%**; exit **0** |
| Phase 2 RBAC Jest (`rbac_middleware` + `rbac`) | **32 passed / 0 failed** (unique fixtures; LIVE-API reconfirm 200/403) |
| `test:api` full suite | Historically collided with live shed/user uniques; RBAC subset now green |

### Evidence code legend

| Code | Meaning |
|------|---------|
| LIVE-API | Executed against running API (localhost:5000) |
| LIVE-DB | Queried production/dev Neon Postgres 2026-12-17 |
| UNIT-TEST | `packages/shared` Jest formulas/RBAC helpers |
| CODE-REVIEW | Static review of controllers, mobile screens, middleware |
| FIXED-RETEST | Fixed during this audit; re-verified via API/DB/unit |
| UI-BLOCKED | No browser/device click-through this run |

---

## B. Full Requirements Matrix

| REQ-ID | Status | Evidence | Notes |
|--------|--------|----------|-------|
| REQ-AUTH-01 | PASS | LIVE-API | Admin login smoke OK (admin/admin123) |
| REQ-AUTH-02 | PASS | LIVE-API | Worker login smoke OK (worker1/worker123) |
| REQ-AUTH-03 | PASS | LIVE-API | Invalid password returns 401, no session |
| REQ-AUTH-04 | PARTIAL | CODE-REVIEW | Token storage implemented; secure-store not verified on device |
| REQ-AUTH-05 | PARTIAL | CODE-REVIEW | Refresh flow in client; expired token not exercised live |
| REQ-AUTH-06 | PARTIAL | UI-BLOCKED | Logout implemented; session-clear UI not click-tested |
| REQ-AUTH-07 | PARTIAL | CODE-REVIEW | Deactivated user guard; no live deactivated account test |
| REQ-USER-01 | PARTIAL | LIVE-API | User create API in smoke; admin form not UI-tested |
| REQ-USER-02 | PARTIAL | CODE-REVIEW | Shed reassignment in userController; 2-way sync not E2E |
| REQ-USER-03 | PARTIAL | CODE-REVIEW | Password reset endpoint; admin UI UI-BLOCKED |
| REQ-USER-04 | PARTIAL | CODE-REVIEW | Deactivate/delete supported; not destructive-tested |
| REQ-USER-05 | PASS | LIVE-API | Worker blocked from user management APIs |
| REQ-RBAC-01 | PASS | LIVE-API+FIXED-RETEST | Phase 2: worker own shed 200 / other shed 403; middleware resolves resource shed |
| REQ-RBAC-02 | PARTIAL | UI-BLOCKED | Admin route guard; worker redirect not visual |
| REQ-RBAC-03 | PASS | LIVE-API+FIXED-RETEST | Phase 2: missing shedId/batchId → 403; cross-shed by id blocked |
| REQ-RBAC-04 | PASS | LIVE-API | Worker 403: expenses, sales, dashboard, reports |
| REQ-RBAC-05 | PASS | LIVE-API | Admin farm-wide access (smoke_all_pages) |
| REQ-RBAC-06 | PARTIAL | CODE-REVIEW | Lock + admin unlock APIs; worker past-edit UI-BLOCKED |
| REQ-SHED-01 | PASS | LIVE-API | GET /sheds lists sheds, workers, flock summary |
| REQ-SHED-02 | PARTIAL | LIVE-API | CRUD endpoints; delete-with-active-flock not destructive-tested |
| REQ-SHED-03 | PARTIAL | CODE-REVIEW | Worker assign on shed; 2-way user↔shed not verified live |
| REQ-SHED-04 | PASS | LIVE-API | Shed1: day=9, birds=5468, daily records present |
| REQ-SHED-05 | PASS | LIVE-DB+FIXED-RETEST | Remaining 5468 through 2026-12-17; code ignores future seeds |
| REQ-SHED-06 | PASS | LIVE-DB | Shed 5 closed flock 8000; cleaning/cleared batch state |
| REQ-SHED-07 | PARTIAL | UI-BLOCKED | Worker header shows shed; not visually verified |
| REQ-FLK-01 | PARTIAL | LIVE-API | Batch create in smoke; create-flock UI UI-BLOCKED |
| REQ-FLK-02 | PARTIAL | CODE-REVIEW | chicksPlaced×chickRate on create; S1 cost not re-audited live |
| REQ-FLK-03 | PASS | LIVE-DB | Single active flock per shed S1–S4; S5 closed |
| REQ-FLK-04 | PARTIAL | CODE-REVIEW | Vaccine + chick expense seed on create; not on new flock this run |
| REQ-FLK-05 | PASS | FIXED-RETEST | Flock day 9 for placement 2026-12-09 (BUG-04) |
| REQ-FLK-06 | PARTIAL | CODE-REVIEW | Close flock API; no new close executed (S5 historical) |
| REQ-FLK-07 | PARTIAL | CODE-REVIEW | closeSummary in batchController; metrics not re-export checked |
| REQ-FLK-08 | PASS | LIVE-API | Closed flock readable in P&L/report smoke |
| REQ-FLK-09 | PASS | LIVE-DB+FIXED-RETEST | No 19888/19480/8000 in S1 rows; mocks removed |
| REQ-FLK-10 | PASS | CODE-REVIEW | batchId + date≥placement filters on daily records |
| REQ-TOD-01 | PARTIAL | UI-BLOCKED | Feed \| Chooza \| Doctor tabs present in code; not click-tested |
| REQ-TOD-02 | PARTIAL | LIVE-API+UI-BLOCKED | Bird counts match admin; KPI=start field rule not UI-checked |
| REQ-TOD-03 | PASS | LIVE-API | Header flock day 9 matches API for S1 |
| REQ-TOD-04 | PARTIAL | UI-BLOCKED | EN/UR, theme, sync banner, logout not toggled in UI |
| REQ-TOD-05 | PARTIAL | UI-BLOCKED | Pull-to-refresh wired; not manual |
| REQ-TOD-06 | PARTIAL | CODE-REVIEW | Sync queue present; airplane-mode manual BLOCKED |
| REQ-FEED-W-01 | PARTIAL | UI-BLOCKED | Feed fields on Today; entry not UI-tested |
| REQ-FEED-W-02 | PASS | UNIT-TEST+FIXED-RETEST | SF CLOSE formula + clamp ≥0 (BUG-06) |
| REQ-FEED-W-03 | PARTIAL | CODE-REVIEW | Over-use block in save path; alert not UI-tested |
| REQ-FEED-W-04 | PARTIAL | CODE-REVIEW | One entry per calendar day (upsert); not UI-tested |
| REQ-FEED-W-05 | PARTIAL | LIVE-DB+UI-BLOCKED | 9 through-today S1 rows; ledger UI not rendered |
| REQ-FEED-W-06 | PARTIAL | UI-BLOCKED | Desktop full-width table; responsive not executed |
| REQ-FEED-W-07 | PARTIAL | CODE-REVIEW | Edit/delete SF rules in shared; UI not tested |
| REQ-FEED-W-08 | PARTIAL | CODE-REVIEW | Feed PDF SHOULD; not executed |
| REQ-CHO-01 | PARTIAL | UNIT-TEST+FIXED-RETEST | Phase 3: daily-entry sends culls recorded separately; surviving = open−mort; device UI still BLOCKED |
| REQ-CHO-02 | PARTIAL | CODE-REVIEW | One chooza row per day; UI not verified |
| REQ-CHO-03 | PASS | LIVE-DB | Day 1: opening 5500, close 5496, mort 4 |
| REQ-CHO-04 | PASS | CODE-REVIEW | Reject opening > chicksPlaced |
| REQ-CHO-05 | PASS | LIVE-API | SYNC-01: KPI closing 5468 = admin remaining |
| REQ-CHO-06 | PARTIAL | CODE-REVIEW | Chooza PDF SHOULD; not run |
| REQ-DOC-01 | PARTIAL | FIXED-RETEST | Doctor CRUD; fake defaults removed (BUG-01) |
| REQ-DOC-02 | PARTIAL | FIXED-RETEST | Medicine guide; fake phone removed (BUG-11) |
| REQ-DOC-03 | PARTIAL | CODE-REVIEW | Medical PDF SHOULD; not run |
| REQ-DR-01 | PARTIAL | UI-BLOCKED | daily-entry paper-register fields; not click-tested |
| REQ-DR-02 | PARTIAL | CODE-REVIEW | Offline-first + 16-col merge; admin register UI-BLOCKED |
| REQ-DR-03 | PARTIAL | CODE-REVIEW | Past-date worker lock; admin unlock API exists |
| REQ-DR-04 | PARTIAL | CODE-REVIEW | Reject records on closed batch; S5 not re-tested |
| REQ-DR-05 | PASS | LIVE-API | Worker list filtered to assigned shed |
| REQ-VAC-01 | PASS | FIXED-RETEST | completeTask worker shed ownership (BUG-07) |
| REQ-VAC-02 | PARTIAL | UI-BLOCKED | Worker medicine register UI not click-tested |
| REQ-VAC-03 | PARTIAL | LIVE-API | Admin vaccine template endpoints in smoke |
| REQ-VAC-04 | PARTIAL | CODE-REVIEW | Auto vaccine tasks on flock create |
| REQ-VAC-05 | PASS | CODE-REVIEW | Rozana dawai separate from MED receive/out sheets |
| REQ-LED-01 | PARTIAL | CODE-REVIEW | WORKER_STOCK_INOUT_ENABLED=true; History Stock IN/OUT wired; offline+UI not fully exercised |
| REQ-LED-02 | PARTIAL | UI-BLOCKED | Daily log LOCKED/EDITABLE badges; not visual |
| REQ-LED-03 | PARTIAL | UI-BLOCKED | Worker kharcha screen; totals not UI-verified |
| REQ-LED-04 | PASS | CODE-REVIEW | Worker auto active flock; no cross-flock picker |
| REQ-WGT-01 | PARTIAL | CODE-REVIEW+FIXED-RETEST | Phase 3: enqueues WEIGHT_RECORD; AsyncStorage archive retained; DB sync not device/test-DB proven |
| REQ-DASH-01 | PASS | LIVE-API | Dashboard KPIs smoke; through-today filter (BUG-05) |
| REQ-DASH-02 | PASS | LIVE-API | Shed cards age/live birds in smoke |
| REQ-ALRT-01 | PARTIAL | CODE-REVIEW | Mortality ≥1% rule; not spike-triggered live |
| REQ-ALRT-02 | PARTIAL | CODE-REVIEW | Missed entry warning; not synthetic-tested |
| REQ-ALRT-03 | PARTIAL | LIVE-API | Alerts list/resolve smoke; resolve UI UI-BLOCKED |
| REQ-ALRT-04 | PARTIAL | CODE-REVIEW | Worker cannot resolve; dual-role not tested |
| REQ-ADR-01 | PASS | LIVE-API | Farm-wide daily records smoke |
| REQ-ADR-02 | PARTIAL | CODE-REVIEW | Unlock with reason; UI-BLOCKED |
| REQ-ADR-03 | PARTIAL | CODE-REVIEW | CSV import route; no file executed |
| REQ-ADR-04 | PASS | LIVE-DB+FIXED-RETEST | Day 1→9 through-today on active flock (SYNC-07) |
| REQ-FEED-A-01 | PASS | LIVE-API | Feed purchase smoke |
| REQ-FEED-A-02 | PASS | LIVE-API | Feed issue smoke |
| REQ-FEED-A-03 | PASS | LIVE-API | Stock / purchases / issues lists smoke |
| REQ-FEED-A-04 | PARTIAL | CODE-REVIEW | Low stock SHOULD; threshold not triggered |
| REQ-FEED-A-05 | PASS | LIVE-API | Feed party ledger endpoint smoke |
| REQ-SALE-01 | PASS | LIVE-API | Record sale smoke |
| REQ-SALE-02 | PARTIAL | CODE-REVIEW | Buyer running balance; multi-step not live |
| REQ-SALE-03 | PARTIAL | CODE-REVIEW | Partial payment status; UI-BLOCKED |
| REQ-SALE-04 | PASS | LIVE-API | Buyer Cash Khata sheet smoke |
| REQ-SALE-05 | PARTIAL | CODE-REVIEW | Debit/Credit formulas; sheet UI-BLOCKED |
| REQ-SALE-06 | PARTIAL | CODE-REVIEW | Opening balance carry; not multi-row verified |
| REQ-SALE-07 | PASS | LIVE-API | Buyer khata admin-only (worker 403) |
| REQ-EXP-01 | PASS | FIXED-RETEST | requireAdmin on expenses (BUG-03) |
| REQ-EXP-02 | PARTIAL | CODE-REVIEW | Expense→batch cost rollup; not recalculated live |
| REQ-EXP-03 | PARTIAL | UI-BLOCKED | Admin worker-cost visibility; screen not click-tested |
| REQ-KH-01 | PARTIAL | LIVE-API | Blank kharcha sheet smoke; running total UI-BLOCKED |
| REQ-KH-02 | PARTIAL | CODE-REVIEW | Worker shed-only vs admin all flocks |
| REQ-KH-03 | PARTIAL | UI-BLOCKED | Flock grand total not UI-verified |
| REQ-KH-04 | PASS | CODE-REVIEW | Blank kharcha separate from Expenses module |
| REQ-MED-01 | PASS | LIVE-API | Medicine Receive sheet smoke |
| REQ-MED-02 | PASS | LIVE-API | Medicine Out sheet smoke |
| REQ-MED-03 | PARTIAL | CODE-REVIEW | Stock summary received−out; not qty-reconciled |
| REQ-MED-04 | PASS | CODE-REVIEW | Does not replace rozana peene wali sheet |
| REQ-FB-01 | PASS | LIVE-API | Feed bags receive smoke |
| REQ-FB-02 | PASS | LIVE-API | Feed bags out smoke |
| REQ-FB-03 | PARTIAL | UI-BLOCKED | Split large receive; not UI-tested |
| REQ-FB-04 | PARTIAL | UI-BLOCKED | Medicine vs feed In/Out UX parity not visual |
| REQ-SHT-01 | PASS | LIVE-API | Shed-wise feed stock sheet smoke |
| REQ-SHT-02 | PASS | LIVE-API | Flock P&L sheet smoke |
| REQ-SHT-03 | PARTIAL | UI-BLOCKED | Worker overview sheet; partial API only |
| REQ-STF-01 | PASS | LIVE-API | Staff CRUD smoke |
| REQ-STF-02 | PARTIAL | UI-BLOCKED | Attendance P/A/Half/Leave UI not click-tested |
| REQ-STF-03 | PARTIAL | LIVE-API | Advances in staff smoke |
| REQ-STF-04 | PASS | FIXED-RETEST | Wage summary uses calculateStaffWage (BUG-02) |
| REQ-REP-01 | PASS | LIVE-API | Weekly summary smoke |
| REQ-REP-02 | PASS | LIVE-API | Daily register report smoke |
| REQ-REP-03 | PASS | LIVE-API | Flock cost & P&L smoke |
| REQ-REP-04 | PASS | LIVE-API | Shed comparison smoke |
| REQ-REP-05 | PASS | LIVE-API | Feed, expenses, sales, wages reports smoke |
| REQ-REP-06 | PASS | LIVE-API | Feed party ledger report smoke |
| REQ-REP-07 | PARTIAL | LIVE-API | CSV export endpoints smoke; file bytes not inspected |
| REQ-REP-08 | PASS | LIVE-DB | Closed S5 flock in P&L/report dataset |
| REQ-INV-01 | PASS | FIXED-RETEST | Inventory nav + API (BUG-08) |
| REQ-INV-02 | PARTIAL | CODE-REVIEW | Medicine expiry 30d SHOULD; not triggered |
| REQ-SET-01 | PARTIAL | FIXED-RETEST | Settings read/write API; defaults emptied (BUG-09) |
| REQ-SET-02 | PARTIAL | LIVE-API | Worker read OK; write admin-only |
| REQ-SYNC-01 | PASS | LIVE-API | Worker & admin birds 5468 shed1 |
| REQ-SYNC-02 | PASS | LIVE-DB | Day 1 starting 5500 = chicksPlaced |
| REQ-SYNC-03 | PASS | LIVE-DB | No cross-batch contamination in S1 daily rows |
| REQ-SYNC-04 | PASS | FIXED-RETEST | Stale mocks 19888/19480 removed; load guards (BUG-01) |
| REQ-SYNC-05 | PASS | CODE-REVIEW | Today hydrates from active batch daily records |
| REQ-SYNC-06 | PASS | UNIT-TEST+FIXED-RETEST | SF CLOSE never negative (BUG-06) |
| REQ-SYNC-07 | PASS | FIXED-RETEST | Through-today filter in API (BUG-05); raw DB still has 36 future rows |
| REQ-UX-01 | PARTIAL | UI-BLOCKED | EN↔UR toggle in layouts; not clicked |
| REQ-UX-02 | PARTIAL | UI-BLOCKED | Light/Dark theme; not toggled |
| REQ-UX-03 | PARTIAL | UI-BLOCKED | Admin sidebar/hamburger; no responsive pass |
| REQ-UX-04 | PARTIAL | UI-BLOCKED | Worker bottom tabs; touch targets not measured |
| REQ-UX-05 | BLOCKED | UI-BLOCKED | Sub-60s entry not timed; shift UI off (WORKER_SHIFT_TIME_ENABLED=false) |
| REQ-NF-01 | PASS | LIVE-API | JWT + RBAC on protected routes (smoke) |
| REQ-NF-02 | PASS | LIVE-DB | Postgres SoR via Supabase pooler (26 tables); Mongo unused |
| REQ-NF-03 | PARTIAL | CODE-REVIEW | auditService present; close/critical actions not live-audited |
| REQ-NF-04 | PARTIAL | CODE-REVIEW | EXPENSE entity on server; worker expense queue unused (ROZ_MARRA off) |
| REQ-NF-05 | BLOCKED | UNIT-TEST | shared 67 pass, branch cov 78.83% below 85%; api jest Neon collisions |


### Matrix rollup (reconciled to Section B table)

- **65 PASS** — includes Phase 2 **REQ-RBAC-01/03**; AUTH smoke, RBAC-04/05, SHED core, FLK integrity, SYNC cluster, reports/sheets/feed-admin smokes, EXP-01, STF-04, INV nav.
- **79 PARTIAL** — predominantly UI-BLOCKED or CODE-REVIEW without live trigger; includes **REQ-LED-01** (`WORKER_STOCK_INOUT_ENABLED=true`, offline/UI not fully exercised).
- **2 BLOCKED** — REQ-UX-05 (timing), REQ-NF-05 (coverage gate / incomplete full API suite).
- **0 FAIL** — residual risks in Section L are not marked FAIL without a failing executed testcase this run.
- **0 N/A** — Section 21 future features have no REQ-IDs (excluded from the 146).

---

## C. Screen-by-Screen Inventory (~32 routes)

Statuses reflect **this audit run** (API/code/unit where noted). **UI-BLOCKED** = route exists; no visual/regression pass. **No screenshots** were captured or invented.

| # | Route / Screen | Role | Audit status | Evidence |
|---|----------------|------|--------------|----------|
| 1 | `(auth)/login` | Both | PARTIAL | LIVE-API login; UI layout UI-BLOCKED |
| 2 | `index` (router) | Both | PASS | CODE-REVIEW role redirect |
| 3 | `(admin)/dashboard` | Admin | PASS | LIVE-API smoke; KPI through-today BUG-05 |
| 4 | `(admin)/sheds/index` | Admin | PASS | LIVE-API list sheds |
| 5 | `(admin)/sheds/[id]` | Admin | PASS | LIVE-API Shed1 day/birds/records |
| 6 | `(admin)/batches/index` | Admin | PARTIAL | LIVE-API list; UI-BLOCKED |
| 7 | `(admin)/batches/create` | Admin | PARTIAL | API create in smoke; UI-BLOCKED |
| 8 | `(admin)/batches/[id]` | Admin | PARTIAL | Close/detail UI-BLOCKED |
| 9 | `(admin)/daily-records/index` | Admin | PASS | LIVE-API farm-wide records |
| 10 | `(admin)/feed/index` | Admin | PASS | LIVE-API feed warehouse |
| 11 | `(admin)/sales/index` | Admin | PASS | LIVE-API sales |
| 12 | `(admin)/expenses/index` | Admin | PASS | FIXED-RETEST requireAdmin BUG-03 |
| 13 | `(admin)/reports/index` | Admin | PASS | LIVE-API all report endpoints |
| 14 | `(admin)/staff/index` | Admin | PARTIAL | LIVE-API CRUD; attendance UI-BLOCKED |
| 15 | `(admin)/users/index` | Admin | PARTIAL | LIVE-API; forms UI-BLOCKED |
| 16 | `(admin)/inventory/index` | Admin | PASS | FIXED-RETEST NAV BUG-08 + smoke |
| 17 | `(admin)/alerts/index` | Admin | PARTIAL | LIVE-API list; resolve UI-BLOCKED |
| 18 | `(admin)/settings/index` | Admin | PARTIAL | FIXED-RETEST empty defaults BUG-09 |
| 19 | `(admin)/sheets/index` | Admin | PASS | LIVE-API hub |
| 20 | `(admin)/sheets/medicine` | Admin | PASS | LIVE-API receive/out |
| 21 | `(admin)/sheets/feed-bags` | Admin | PASS | LIVE-API |
| 22 | `(admin)/sheets/buyer-khata` | Admin | PARTIAL | LIVE-API; ledger UI-BLOCKED |
| 23 | `(admin)/sheets/kharcha` | Admin | PARTIAL | LIVE-API blank kharcha |
| 24 | `(admin)/sheets/flock-pnl` | Admin | PASS | LIVE-API |
| 25 | `(admin)/sheets/shed-feed` | Admin | PASS | LIVE-API |
| 26 | `(worker)/today` | Worker | PARTIAL | LIVE-API day/birds; tabs UI-BLOCKED |
| 27 | `(worker)/daily-entry` | Worker | PARTIAL | Component tests exist; full UI BLOCKED |
| 28 | `(worker)/history` | Worker | PARTIAL | LED flags gate tabs; UI-BLOCKED |
| 29 | `(worker)/vaccinations` | Worker | PARTIAL | FIXED-RETEST BUG-07; UI-BLOCKED |
| 30 | `(worker)/kharcha` | Worker | PARTIAL | API scope CODE-REVIEW |
| 31 | `(worker)/weight` | Worker | PARTIAL | AsyncStorage-only — no server sync |

**Note:** Layout shells (`_layout.tsx` for admin/worker/auth) implement nav, i18n, theme, sync banner — all **PARTIAL / UI-BLOCKED** for visual verification.

---

## D. Hardcoded Data Audit

### Fixed during audit (removed or emptied)

| ID | Issue | Resolution | Evidence |
|----|-------|------------|----------|
| BUG-01 | `DEFAULT_FLOCKS_DATABASE` (19888), sample medicine/doctor mocks | Removed; empty states | CODE-REVIEW + LIVE-DB no bad markers |
| BUG-09 | Settings invented owner/phone flash | Defaults emptied | CODE-REVIEW |
| BUG-10 | Dead `INITIAL_*` / `FALLBACK_*` / `SAMPLE_*` seed arrays | Emptied | CODE-REVIEW |
| BUG-11 | Medicine guide fake phone/instructions | No fake defaults | CODE-REVIEW |

### Remaining / residual

| Item | Severity | Notes |
|------|----------|-------|
| Future-dated **DB seed** daily rows (36) for S1 | Medium (data) | Application filters **through-today**; raw SQL reports could still see future rows |
| Empty seed constants may still be **re-exported** | Low | No runtime data but confusing surface area |
| Feature-flagged UI commented blocks | Low | `WORKER_SHIFT_TIME_ENABLED=false` hides shift UI — not hardcoded numbers |

---

## E. Input Field Audit (Representative Critical Fields)

**Scope note:** Exhaustive per-field UI validation on all ~32 screens was **not executed** this run. Below: critical fields with best available evidence. Unlisted fields default to **BLOCKED** for UI validation.

| Area | Field(s) | Expected behavior | Status | Evidence |
|------|----------|-------------------|--------|----------|
| Login | username, password | Auth / 401 | PASS | LIVE-API |
| Today — Feed | SF Open, day/night bags, Stock IN/OUT | SF CLOSE ≥ 0; block over-use | PARTIAL | UNIT-TEST SF; UI-BLOCKED |
| Today — Chooza | starting, day/night mort, culls | closing/surviving rules | PARTIAL | LIVE-DB day1; CHO-01 ambiguity |
| Daily entry | feed, mort, culls, stocks, remarks | 1 row/day; offline queue | PARTIAL | CODE-REVIEW; UI-BLOCKED |
| Flock create | chicksPlaced, placement, chickRate | cost = placed × rate | PARTIAL | CODE-REVIEW |
| Expense admin | amount, category, batchId | Admin only | PASS | FIXED-RETEST BUG-03 |
| Sales | birds, weight, rate, buyer | amount = weight × rate | PARTIAL | LIVE-API smoke; UI-BLOCKED |
| Staff wage | present/half days, advances | STF-04 formula | PASS | FIXED-RETEST BUG-02 |
| Settings | farm name, phones, formulas | No flash of fake defaults | PARTIAL | FIXED-RETEST BUG-09; UI-BLOCKED |

---

## F. Calculation Audit

### F.1 Shed 1 (FLOCK-2026-S1-1) — live numbers

| Calculation | Input / rule | Result | Evidence |
|-------------|--------------|--------|----------|
| Flock day | placement 2026-12-09; today 2026-12-17; floor(diff)+1, min 1 | **Day 9** | LIVE-API + FIXED BUG-04 |
| Day 1 closing | opening 5500 − mort 4 (culls per row) | **5496** | LIVE-DB |
| Remaining birds | Latest closing on/before today; **exclude** future seed dates | **5468** | LIVE-DB + SYNC-07 |
| Incorrect remaining | If future rows included | **5413** | LIVE-DB (hygiene issue) |
| Contamination check | No 8000/19888/19480 in S1 dailies | **Clean** | LIVE-DB + BUG-01 |

### F.2 Feed — SF CLOSE (REQ-FEED-W-02 / SYNC-06)

**Formula:** `SF_CLOSE = SF_OPEN + STOCK_IN − STOCK_OUT − (dayFeed + nightFeed)`

**Rule:** Display/save **never negative**; clamp to **0** with **shortage** when raw expected < 0 (BUG-06).

| Evidence | Result |
|----------|--------|
| UNIT-TEST (`packages/shared`) | PASS |
| CODE-REVIEW API + mobile save paths | PASS post-fix |

### F.3 Staff wage (REQ-STF-04)

**Formula:** `monthly = presentDays × dailyWage + halfDays × 0.5 × dailyWage − advances`

| Evidence | Result |
|----------|--------|
| `calculateStaffWage` in shared + `getWageSummary` fix BUG-02 | PASS |
| UNIT-TEST fixtures | PASS |

### F.4 Chooza / surviving (REQ-CHO-01) — known ambiguity

| Layer | Behavior |
|-------|----------|
| Shared `closingBirds` | opening − mortality − **culls** − lifted (per types) |
| Mobile surviving KPI (documented risk) | May show **start − 24h mortality only**; culls handling may differ from closing |

**Status:** **PARTIAL** — do **not** claim CHO-01 fully aligned UI↔shared without dedicated UI test.

### F.5 Dashboard aggregates (REQ-SYNC-07 / BUG-05)

Bird totals and shed cards use **through-today** daily rows and prefer **latest closingBirds** for active flocks — verified API-side for Shed 1 parity with worker.

---

## G. Security & RBAC

| Control | Status | Evidence |
|---------|--------|----------|
| JWT on protected routes | PASS | LIVE-API smoke |
| Worker denied admin finance | PASS | 403 on expenses, sales, dashboard, reports |
| Admin farm-wide | PASS | smoke_all_pages |
| Worker shed data scope | PARTIAL | SYNC-01 pass; middleware **requireShedAccess** may `next()` when `shedId` omitted |
| Vaccine task complete | PASS | FIXED BUG-07 worker shed ownership in controller |
| Expenses admin-only | PASS | FIXED BUG-03 `requireAdmin` |
| PUT daily-records/:id worker boundary | PARTIAL | Possible gap on loaded record shed vs worker assignment |
| Deactivated user login | PARTIAL | CODE-REVIEW only |

---

## H. API & Database

### API

| Check | Result |
|-------|--------|
| Smoke coverage | 54/55 routes (Shed 5 inactive expected) |
| Auth | Login + 401 bad password |
| Shed 1 integrity endpoint | birds/day/placed/batch consistent |
| Reports + sheets | Endpoints respond in smoke |

### Database (Postgres / Neon)

| Check | Result |
|-------|--------|
| SoR | 26 tables; batches, daily_records, users, sheds authoritative |
| S1 integrity | 9 legitimate rows through today; 36 **future** rows flagged for cleanup |
| Multi-flock farm state | S2–S4 active; S5 closed; COBB-01 20k separate batch |
| Mongo | Legacy unused |

---

## I. Offline & Sync

| Topic | Status | Notes |
|-------|--------|-------|
| Worker/admin bird parity SYNC-01 | **PASS** | 5468/5468 Shed 1 LIVE-API |
| Hydrate from active batchId SYNC-05 | PASS | CODE-REVIEW |
| Stale cache discard SYNC-04 | PASS | Post BUG-01 mock removal |
| SF CLOSE non-negative SYNC-06 | PASS | UNIT-TEST + fix |
| Through-today filter SYNC-07 | PASS in code | DB still has future seeds |
| Offline queue daily/feed/vaccine | PARTIAL | CODE-REVIEW; airplane-mode **BLOCKED** |
| Expense entity in queue NF-04 | PARTIAL | Server supports; **worker expense queue unused** with `ROZ_MARRA_LEDGER_ENABLED=false` |
| Weight sync | **PARTIAL** | AsyncStorage only |

---

## J. UI/UX & Responsive

| REQ | Status | Justification |
|-----|--------|---------------|
| UX-01 EN/UR | PARTIAL | Toggle in layout; not clicked — **UI-BLOCKED** |
| UX-02 Theme | PARTIAL | ThemeProvider present; not toggled — **UI-BLOCKED** |
| UX-03 Admin nav | PARTIAL | Sidebar/hamburger in `(admin)/_layout`; no desktop/mobile screenshots |
| UX-04 Worker tabs | PARTIAL | Bottom tabs configured; target size not measured |
| UX-05 Sub-60s entry | **BLOCKED** | Not timed; shift UI disabled by flag |

**Honest statement:** Full visual regression, responsive breakpoints, and Roman Urdu copy review were **not executed** in browser/device this run.

---

## K. Bugs Found & Fixed (This Audit)

| Bug | Description | REQ impact |
|-----|-------------|------------|
| **BUG-01** | Removed production mock flocks (19888), sample medicine log, fake doctors; empty states | FLK-09, SYNC-04 |
| **BUG-02** | `staffController.getWageSummary` uses `calculateStaffWage` | REQ-STF-04 |
| **BUG-03** | `expense.routes` `requireAdmin` | REQ-EXP-01 |
| **BUG-04** | Flock day = floor(diff)+1 min 1 across controllers/sync | REQ-FLK-05 |
| **BUG-05** | Dashboard through-today + latest closingBirds | REQ-SYNC-07, DASH |
| **BUG-06** | SF CLOSE clamp ≥0 + shortage on negative raw | REQ-FEED-W-02, SYNC-06 |
| **BUG-07** | Vaccine `completeTask` worker shed ownership | REQ-RBAC-01/03, VAC-01 |
| **BUG-08** | Inventory added to admin `NAV_ITEMS` | REQ-INV-01 |
| **BUG-09** | Settings defaults emptied (no fake owner flash) | SET-01 |
| **BUG-10** | Dead seed arrays emptied | Hardcoded audit |
| **BUG-11** | Medicine guide phone/instructions no fake defaults | DOC-02 |
| **BUG-12** | Hardened `requireShedAccess` (no silent next; resolve sheds/:id, record, task, batch) | RBAC-01/03 |
| **BUG-13** | Seed script no longer writes future daily rows by default | SYNC-07 data hygiene |

---

## L. Remaining Issues

| Priority | Issue |
|----------|-------|
| **High** | ~~`requireShedAccess` silent allow when shedId omitted~~ — **RESOLVED in Phase 2 P0** (see Section N) |
| **High** | Worker **expense offline queue** not used; critical if `ROZ_MARRA_LEDGER_ENABLED` turned on (NF-04) — Phase 3 confirmed no OfflineStore in `kharcha.tsx` |
| **Medium** | ~~36 future-dated S1 daily rows~~ — **DELETED** after approval (post-verify OK); other batches still have **90** future-dated rows (out of this P0 scope; **not** modified in Phase 3) |
| **Medium** | ~~Weight AsyncStorage-only~~ — **PARTIAL fix**: `WEIGHT_RECORD` enqueue added; **DB persistence still unproven** |
| **Medium** | ~~PUT daily-records/:id shed boundary~~ — **RESOLVED** (middleware + controller defense-in-depth) |
| **Medium** | ~~CHO-01 daily-entry culls mapping~~ — **FIXED** in Phase 3 for daily-entry/today handlers; shared cull helpers unchanged |
| **Low** | Empty seed constants still exported |
| **Process** | Full mobile UI E2E **BLOCKED** (no adb); shared coverage threshold <85%; mobile Jest now **39/39** |
| **Config** | `WORKER_SHIFT_TIME_ENABLED=false` hides shift-time UI |

---

## M. Production Readiness Verdict

### **CONDITIONALLY READY**

**Go-live supported when:**

- Operations use **Shed 1–4 active flocks** with awareness that **software enforces through-today math** even if DB still contains future seed rows (cleanup recommended after approval).
- **Admin** handles finance/sales/reports; **workers** limited to shed operations (verified 403 on finance APIs + Phase 2 shed hardening).
- Team accepts **PARTIAL** UX/i18n/responsive evidence until a dedicated UI regression pass is run.

**Not ready for unconditional READY until:**

1. ~~S1 future-row cleanup~~ — **done** (36 deleted; verified). Consider separately reviewing **90** other-batch future rows.  
2. ~~RBAC hardening~~ — **done in Phase 2 P0** (reconfirmed Phase 3).  
3. Dedicated test DB branch for full API Jest + offline sync proof.  
4. UI-BLOCKED matrix (UX-01–04, worker Today ledgers, offline airplane test) — **still BLOCKED** in Phase 3.  
5. Weight DB sync proof + worker expense OfflineStore if those modules are production-enabled.

---

## N. Phase 2 P0 Follow-up (2026-12-17)

### N.1 Task 1 — Harden `requireShedAccess`

| Item | Detail |
|------|--------|
| **Root cause** | Middleware only compared `params/query/body.shedId` (or batch→shed). If omitted, it called `next()`. `GET /sheds/:id` used `params.id`, so workers could read other sheds. `PUT /daily-records/:id` and vaccine complete by id had no shed resolution in middleware. |
| **Fix** | Resolve shed from: explicit shedId, `sheds/:id`, `batchId`, daily-record id, vaccination-task id. Reject array/empty IDs. Reject missing shed context on worker mutations (except `GET …/today`). Bind `req.authorizedShedId`. |
| **Defense-in-depth** | `updateDailyRecord` + `createWeight` also enforce worker shed ownership in controllers. Vaccine `completeTask` already shed-checked (BUG-07). |
| **Files modified** | `apps/api/src/middleware/rbac.ts`; `apps/api/src/controllers/dailyRecordController.ts`; `apps/api/src/controllers/weightController.ts`; `apps/api/src/__tests__/rbac_middleware.test.ts`; `apps/api/src/__tests__/middleware.test.ts`; `apps/api/src/__tests__/rbac.test.ts` |
| **DB tables** | None mutated for Task 1 |

#### Tests executed (evidence)

| Suite | Result |
|-------|--------|
| `npx jest src/__tests__/rbac_middleware.test.ts src/__tests__/rbac.test.ts` | **32 passed / 0 failed** (2026-12-17) |
| Live API `scripts/audit_rbac_phase2_live.js` | Worker own shed **200**; other shed **403**; weight without shed/batch **403**; admin other shed **200** |

REQ-RBAC-01 / REQ-RBAC-03 / related shed-scoped mutations: upgraded from PARTIAL→**PASS** on API layer (UI still PARTIAL where UI-BLOCKED).

---

### N.2 Task 2 — Future daily records investigation

| Item | Detail |
|------|--------|
| **Table** | `daily_records` (Postgres / Neon JSONB) |
| **Batch** | `batche_1796813373676_3utpy` / **FLOCK-2026-S1-1** / shed `shed_001` |
| **Count** | **36** rows with `data.date` > 2026-12-17 (range **2026-12-18 → 2027-01-22**, ages 10–45) |
| **Classification** | **Synthetic seed / test data** — not live farm operational entries |
| **Origin** | `apps/api/scripts/seed_shed1_45day_flock.js` — imports 45 days from placement `2026-12-09` via `POST /api/daily-records/import-history` |
| **Creation burst** | All `created_at` on **2026-12-15** ~08:39:15–08:39:28Z; `createdBy` = `user_admin_001` |
| **Signature match** | Scripted mort (1–2/day) + rising feed bags + remarks (`Starter/Grower`, weekly receive notes) match seed generators |

#### Process fix (prevent recurrence)

| File | Change |
|------|--------|
| `apps/api/scripts/seed_shed1_45day_flock.js` | Default seed horizon = **through today only**. Full 45-day (incl. future) requires `FORCE_FULL_HORIZON=1`. Aborts if future rows generated without that flag. |

#### Cleanup — **SUPERSEDED by Section O**

Historical note: at the time of Section N drafting, delete was awaiting approval. **Section O records the approved execution** (36 deleted). Do not treat the “awaiting approval” text above as current state.

---

### N.3 Remaining risks after Phase 2 P0

1. ~~Future S1 rows still in DB~~ — **resolved in Section O** (0 remaining).  
2. Other batches may have similar seed horizons — **90** future rows remain (unchanged through Phase 3).  
3. Integration tests previously collided with live usernames/shed numbers; fixtures now use unique names (mitigation, not a dedicated test DB).

---

## O. Phase 2 P0 Finalization — DELETE EXECUTED

**Status:** User approved. Preflight re-verified. **36 rows deleted. Post-DB verification PASSED.**

### O.1 Database identity (at execution)

| Field | Value |
|-------|--------|
| Active `DATABASE_URL` host | `aws-0-ap-southeast-2.pooler.supabase.com:6543` |
| Database name | `postgres` |
| Provider (from URL) | **Supabase pooler** (same as preflight) |
| `.neon` metadata (not active URL) | project `small-wind-66044746`, branch label **`production`** |
| Batch ID | `batche_1796813373676_3utpy` (**FLOCK-2026-S1-1**, shed `shed_001`) |
| as-of cutoff | `2026-12-17` |
| New backup | **Not created** (user waived) |

### O.2 Pre-delete gate (all must match — they did)

| Check | Result |
|-------|--------|
| Host match preflight | **PASS** |
| Batch ID exact | **PASS** |
| Candidate count | **36** |
| Seed signature only | **PASS** (`user_admin_001` / `2026-12-15`; range 2026-12-18→2027-01-22) |
| Through-today before | **9** |

### O.3 Execution outcome

| Metric | Before | After |
|--------|-------:|------:|
| S1 future (`date > 2026-12-17`) | 36 | **0** |
| S1 through-today | 9 | **9** (IDs unchanged) |
| Other-batch future rows | 90 | **90** (unchanged) |
| Total `daily_records` | 226 | **190** (Δ **36**) |
| `DELETED_COUNT` | — | **36** |

**Deleted IDs (36):**  
`daily_record_1797323955279_oz7hj`, `daily_record_1797323955660_4jbya`, `daily_record_1797323956043_zvo3c`, `daily_record_1797323956423_s2sab`, `daily_record_1797323956804_fhzvp`, `daily_record_1797323957185_kq86t`, `daily_record_1797323957571_4m5i1`, `daily_record_1797323957953_4htqh`, `daily_record_1797323958336_0xbl5`, `daily_record_1797323958717_uhg3b`, `daily_record_1797323959100_p8ujk`, `daily_record_1797323959483_eo3wj`, `daily_record_1797323959867_u5ng4`, `daily_record_1797323960248_6id6w`, `daily_record_1797323960633_sie3q`, `daily_record_1797323961014_tuwpn`, `daily_record_1797323961398_cns1o`, `daily_record_1797323961783_3fl3k`, `daily_record_1797323962163_v8o7h`, `daily_record_1797323962544_n8wm0`, `daily_record_1797323962925_y9epg`, `daily_record_1797323963310_zycqb`, `daily_record_1797323963692_sm9k4`, `daily_record_1797323964078_2j6xj`, `daily_record_1797323964463_znwec`, `daily_record_1797323964845_90crg`, `daily_record_1797323965226_a32w4`, `daily_record_1797323965607_fjcmi`, `daily_record_1797323965989_tyvkt`, `daily_record_1797323966371_1nizj`, `daily_record_1797323966760_o0ka1`, `daily_record_1797323967161_3xdpe`, `daily_record_1797323967545_e3mxs`, `daily_record_1797323967927_myr72`, `daily_record_1797323968310_fbady`, `daily_record_1797323968692_e46ay`

**Through-today IDs retained (9):**  
`daily_record_1797323951837_zbre8`, `daily_record_1797323952224_2s1oj`, `daily_record_1797323952607_vj1v5`, `daily_record_1797323952989_vg0jx`, `daily_record_1797323953374_89nio`, `daily_record_1797323953754_5uv7z`, `daily_record_1797317203262_uyln6`, `daily_record_1797322617675_shed1d8`, `daily_record_1797323954898_cncdn`

Executor: `scripts/execute_approved_future_cleanup.js` (same criteria as approved cleanup; **SKIP_BACKUP=true** per user). Prior preflight backup still on disk if needed: `scripts/backups/preflight_future_daily_records_*.json`.

### O.4 RBAC regression (pre-delete finalization)

| Check | Result |
|-------|--------|
| Jest `rbac_middleware` + `rbac` | **32 passed / 0 failed** |
| Live worker own shed | **200** |
| Live worker other shed | **403** |
| Live worker weight no shed/batch | **403** |
| Live admin other shed | **200** |

### O.5 Requirement counts (reconciled)

| Status | Count |
|--------|------:|
| PASS | **65** |
| PARTIAL | **79** |
| BLOCKED | **2** |
| FAIL | **0** |
| Total | **146** |

REQ-LED-01 = **PARTIAL** (flag **true**; UI/offline not fully exercised).

---

## P. Phase 3 — UI E2E + Offline Sync (2026-12-17)

**Companion report:** [PHASE_3_UI_E2E_OFFLINE_SYNC_AUDIT.md](./PHASE_3_UI_E2E_OFFLINE_SYNC_AUDIT.md)  
**Evidence:** [phase-3-evidence/](./phase-3-evidence/)

### P.1 Safety

| Check | Result |
|-------|--------|
| Active DB | Supabase pooler `aws-0-ap-southeast-2.pooler.supabase.com` |
| Write policy | **BLOCK_WRITES** — no production mutating E2E |
| S1 futures | Remain **0** (not re-touched) |
| Other-batch futures | Remain **90** (not modified) |
| adb / emulator | **Unavailable** → device UI + offline scenarios **BLOCKED** |

### P.2 What was actually tested

| Area | Result |
|------|--------|
| Live RBAC script | **200 / 403 / 403 / 200** |
| API RBAC Jest | **32/32** |
| Mobile Jest | **39/39** |
| Shared Jest | **68/68** (exit 1 = branch coverage 79.83% &lt; 85%) |
| Device UI screenshots / airplane offline | **BLOCKED** |

### P.3 Remediation applied (safe scope)

| Fix | Detail |
|-----|--------|
| CHO-01 | `daily-entry` payload: culls recorded in `culls` |
| Weight sync | `WEIGHT_RECORD` enqueue + background sync (DB proof still open) |
| Theme | Persist + `hydrateTheme` on app launch |
| Sync auth | 401 → refresh → retry before failing queue |
| OfflineStore | Test isolation + web clearAll fallback; SQLite via `require` for Jest mock |

### P.4 Outdated statements reconciled

| Prior statement | Current |
|-----------------|---------|
| 36 S1 future rows present / awaiting delete | **Historical** — deleted in Section O; S1 future = **0** |
| `requireShedAccess` omission bypass | **Superseded** — Phase 2 fix; Phase 3 live reconfirm |
| Weight AsyncStorage-only | **Superseded in part** — enqueue added; persistence unproven |
| Phase 2 cleanup “not executed” (Section N draft) | **Superseded by Section O** |

### P.5 Verdict after Phase 3

**CONDITIONALLY READY** — unchanged overall classification. Unconditional READY still blocked by missing device UI/offline proof and unproven weight/expense sync against a dedicated test DB.

---

## Q. Phase 4 — Final Verification Gate (2026-12-17)

**Companion:** [PHASE_4_FINAL_VERIFICATION_REPORT.md](./PHASE_4_FINAL_VERIFICATION_REPORT.md)  
**Evidence:** [PHASE_4_TEST_EVIDENCE/](./PHASE_4_TEST_EVIDENCE/)  
**90-row class report:** [PHASE_4_OTHER_BATCH_FUTURE_RECORDS_CLASSIFICATION.md](./PHASE_4_OTHER_BATCH_FUTURE_RECORDS_CLASSIFICATION.md)

### Q.1 Safety

| Item | Result |
|------|--------|
| Active DB | Supabase pooler `aws-0-ap-southeast-2.pooler.supabase.com` / `postgres` |
| Dedicated test DB | **Missing** |
| Write policy | **BLOCK_WRITES** |
| DB mutations | **None** |

### Q.2 Executed vs blocked

| Area | Result |
|------|--------|
| Live RBAC | **200 / 403 / 403 / 200** |
| Mobile Jest | **39/39** |
| Shared Jest + coverage | **74/74**, branches **89.71%**, exit **0** |
| Weight → Postgres lifecycle | **BLOCKED** (no test DB) |
| Device offline scenarios 1–7 | **BLOCKED** (no adb/emulator) |
| Device UI / theme / i18n | **BLOCKED** |
| 90 future rows | **Classified read-only**; **0 deleted** |
| S1 through-today | **9** rows retained; close **5468** on 2026-12-17; future **0** |

### Q.3 90-row finding (supersedes vague “other batches” note)

All **90** futures resolve to five flocks (**18 each**): COBB-01, S2, S3, S4, S5; admin `user_admin_001` on **2026-12-15**; dates **2026-12-18→2027-01-04**; classification **LIKELY_SYNTHETIC_SEED_ORPHAN_RELATIONAL_FK** (`batch_id` column NULL, JSON `batchId` set). **Do not delete without approval.**

### Q.4 Requirement count after Phase 4

| Status | Count |
|--------|------:|
| PASS | **66** |
| PARTIAL | **77** |
| BLOCKED | **3** |
| FAIL | **0** |
| Total | **146** |

### Q.5 Verdict after Phase 4

**CONDITIONALLY READY**

Not **READY** while test-DB persistence, device UI, and device offline remain unverified.

---

## R. Phase 5 — Isolated Test Environment Gate (2026-12-17)

**Companion:** [PHASE_5_TEST_ENVIRONMENT_REPORT.md](./PHASE_5_TEST_ENVIRONMENT_REPORT.md)  
**Device:** [PHASE_5_DEVICE_E2E_REPORT.md](./PHASE_5_DEVICE_E2E_REPORT.md) (**BLOCKED**)  
**Evidence:** [PHASE_5_TEST_EVIDENCE/](./PHASE_5_TEST_EVIDENCE/)

### R.1 Fail-closed test DB guard (implemented)

| Item | Result |
|------|--------|
| `NODE_ENV=test` uses `TEST_DATABASE_URL` only | **Yes** |
| Fallback to production `DATABASE_URL` | **Removed** |
| Production-like test hosts | **Rejected** |
| Missing test URL | Mutating Jest aborts at `getPostgresPool` |
| Production mutations this phase | **None** |

### R.2 Still BLOCKED

| Item | Why |
|------|-----|
| Weight → Postgres lifecycle | No isolated `TEST_DATABASE_URL` |
| Device UI E2E | No ADB/SDK/emulator |
| Offline scenarios 1–7 | No device |
| Roz-Marra offline queue | Flag off; EXPENSE not enqueued |

### R.3 Regression reconfirm

| Suite | Result |
|-------|--------|
| Guard + middleware Jest | **28 passed** |
| Shared | **74/74**, branches **89.71%** |
| Mobile | **39/39** |
| Live RBAC | **200 / 403 / 403 / 200** |
| 90 futures | Untouched; Phase 4 JSON preserved |

### R.4 Verdict after Phase 5

**CONDITIONALLY READY**

Unconditional **READY** still requires Android device UI/offline verification (isolated DB weight/sync now evidenced in Section S).

---

## S. Phase 6 — Local Test DB Gate (2026-12-17)

**Companions:**  
[PHASE_6_LOCAL_DATABASE_REPORT.md](./PHASE_6_LOCAL_DATABASE_REPORT.md) ·  
[PHASE_6_WEIGHT_SYNC_REPORT.md](./PHASE_6_WEIGHT_SYNC_REPORT.md) ·  
[PHASE_6_BLOCKERS.md](./PHASE_6_BLOCKERS.md)  
**Evidence:** [PHASE_6_TEST_EVIDENCE/](./PHASE_6_TEST_EVIDENCE/)

### S.1 Environment (after operator config)

| Item | Result |
|------|--------|
| Local Postgres | **18** on `127.0.0.1:5432` |
| `TEST_DATABASE_URL` | **Configured** → db **`broiler_test`** |
| Safety scripts | **`TEST_DB_SAFE true`** / `ALLOW_ISOLATED_TEST_WRITES` |
| Production host | Supabase pooler — **not used for test writes** |

### S.2 Schema + integration

| Item | Result |
|------|--------|
| Migrate/init on broiler_test | **MIGRATE_OK** (`phase6_migrate_test_db.js`) |
| Local SSL | `ssl:false` for localhost only |
| `rbac.test.ts` | **11/11 PASS** on broiler_test |
| `sync.test.ts` | **13/13 PASS** on broiler_test (WEIGHT_RECORD + Phase 7 EXPENSE) |
| `weight_records` evidence | Count ≥ 1; sample avg 865 g / date 2026-03-14 |
| Guard unit | **10/10 PASS** |

### S.3 Still open

| Item | Result |
|------|--------|
| Android UI / airplane offline 1–7 | **BLOCKED** (addressed further in Section T) |
| Roz-Marra EXPENSE OfflineStore | Implemented in Phase 7; flag still OFF |
| 90 future production rows | **Untouched** |
| Production mutations | **None** |

### S.4 Verdict after Phase 6

**CONDITIONALLY READY**

Local DB weight/sync integration is evidenced. Full **READY** still needs Android device verification (see Section T).

---

## T. Phase 7 — Android E2E & Offline Reliability (2026-12-17)

**Companions:**  
[PHASE_7_ANDROID_E2E_REPORT.md](./PHASE_7_ANDROID_E2E_REPORT.md) ·  
[PHASE_7_OFFLINE_RELIABILITY_REPORT.md](./PHASE_7_OFFLINE_RELIABILITY_REPORT.md) ·  
[PHASE_6_BLOCKERS.md](./PHASE_6_BLOCKERS.md)

### T.1 Android readiness

| Item | Result |
|------|--------|
| SDK / adb | SDK present; adb 37.0.1 |
| Devices / AVDs | **None** |
| UI scenarios 1–7 | **BLOCKED** (no fabricated passes) |

### T.2 Offline architecture

| Item | Result |
|------|--------|
| Weight → OfflineStore → sync | **Implemented** (code + API) |
| EXPENSE OfflineStore | **Implemented** (flag OFF) |
| `/api/expenses` worker access | Still **admin-only** (by design); workers use `/api/sync` |
| `ROZ_MARRA_LEDGER_ENABLED` | **false** — **not safe to enable** without device E2E + approval |

### T.3 Tests

| Suite | Result |
|-------|--------|
| Mobile `expenseOfflineStore.test.ts` | **9/9 PASS** |
| API `sync.test.ts` on broiler_test | **13/13 PASS** |
| Production writes | **None** |

### T.4 Verdict after Phase 7

**CONDITIONALLY READY**

OfflineStore + isolated-DB sync evidence improved. Unconditional **READY** still blocked by missing Android device E2E.

---

*End of report — 146/146 REQ-IDs in Section B. Phase 2–7 (N–T) complete.*
