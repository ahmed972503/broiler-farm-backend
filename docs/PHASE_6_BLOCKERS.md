# Phase 6 / 7 — Blockers

**Updated:** 2026-12-17 (Phase 7)

---

## Resolved

| ID | Item | Resolution |
|----|------|------------|
| B1 | Isolated TEST_DATABASE_URL | **Resolved** — `broiler_test`, `TEST_DB_SAFE true` |
| B2 | Weight → Postgres on isolated DB | **Resolved** (Phase 6 sync) |
| B3 | RBAC/sync mutating suites | **Resolved** — 11/11, 13/13 on broiler_test |
| B5a | EXPENSE OfflineStore missing | **Resolved in code** (Phase 7) — flag still OFF |

---

## Remaining

| ID | Severity | Item | Notes |
|----|----------|------|-------|
| B4 | High | Android ADB device / AVD E2E | ADB installed; **no device/AVD** — scenarios 1–7 **BLOCKED** |
| B5b | Medium | Roz-Marra flag enablement | Implementation ready for review; **do not enable** without device proof + approval |
| B6 | Out of scope | 90 future production records | **Untouched** |

---

## Not claimed READY

Device offline E2E remains open. Integration + OfflineStore unit PASS ≠ full production READY.
