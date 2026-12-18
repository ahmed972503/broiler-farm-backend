# Weight persistence — BLOCKED
Reason: No dedicated TEST_DATABASE_URL. Active DB is PRODUCTION_LIKE Supabase pooler.
Mutating sync/Postgres verification refused under PHASE4_WRITE_POLICY=BLOCK_WRITES.
Missing: TEST_DATABASE_URL + ALLOW_PHASE4_TEST_WRITES=1 + PHASE4_CONFIRM_TEST_DB=1
Unit/API sync WEIGHT_RECORD tests exist in apps/api but must not target production.
