WEIGHT LIFECYCLE — PASS (isolated broiler_test only)

Evidence:
- sync.test.ts: 12/12 PASS including WEIGHT_RECORD create/update
- post_tests_identity: WEIGHT_RECORDS_COUNT 1
- sample: date=2026-03-14 avg_g=865 sample_size=60
- DB: 127.0.0.1:5432/broiler_test
- Production writes: none

Still BLOCKED: Android airplane-mode OfflineStore → sync on device (no ADB).
