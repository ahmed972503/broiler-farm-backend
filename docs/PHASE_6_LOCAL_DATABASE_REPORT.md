# Phase 6 — Local Database Report

**Date:** 2026-12-17  
**Status:** Isolated local DB **verified and used** for mutating integration tests

---

## Database identity (no credentials)

| Role | Host | Port | Database |
|------|------|------|----------|
| Production (untouched for writes) | `aws-0-ap-southeast-2.pooler.supabase.com` | 6543 | `postgres` |
| **Test (all Phase 6 writes)** | `127.0.0.1` | 5432 | **`broiler_test`** |

Safety script:

```bash
node scripts/phase6_verify_test_db_identity.js
# TEST_DB_SAFE true
# PHASE6_WRITE_POLICY ALLOW_ISOLATED_TEST_WRITES
```

Also: `node scripts/phase5_env_safety.js` → `TEST_DB_SAFE true`.

---

## Guard

| Check | Result |
|-------|--------|
| `TEST_DATABASE_URL` → 127.0.0.1 / broiler_test | **Accepted** |
| Production Supabase never used as test pool | **Confirmed** (logs: `source=test`, host=127.0.0.1) |
| Unit guard suite | **10/10 PASS** |
| Jest globalSetup loads `apps/api/.env` for TEST URL | **Yes** (Phase 6 fix) |

---

## Schema / “migration”

Project has no separate migration folder. Schema is applied via `initNeonDatabase()` + jsonb table ensure.

```bash
node scripts/phase6_migrate_test_db.js
```

| Result | Detail |
|--------|--------|
| Target check | Refuses unless host local + db `broiler_test` |
| SSL | Local host uses `ssl: false` (cloud still TLS) |
| Outcome | **MIGRATE_OK** — `users`, `sheds` created; connected `current_database=broiler_test` |
| Seed on empty test DB | Default admin/worker + Shed 1–5 **only inside broiler_test** (not production) |

Post-test tables on broiler_test include `weight_records`, `daily_records`, `batches`, etc. (19 public tables).

---

## Production protection

- `DATABASE_URL` was **not** replaced or used for test writes.  
- All Jest Postgres logs: `host=127.0.0.1 db=broiler_test source=test`.  
- 90 future production records: **untouched**.  
- Feature flags: **unchanged**.
