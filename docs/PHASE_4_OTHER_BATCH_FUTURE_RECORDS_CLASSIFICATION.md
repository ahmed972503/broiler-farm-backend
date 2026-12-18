# Phase 4 — Other-batch future daily records (READ-ONLY)

**Date:** 2026-12-17  
**Mode:** SELECT only — **zero mutations**  
**As-of cutoff:** `2026-12-17`  
**Host:** `aws-0-ap-southeast-2.pooler.supabase.com` (production-like)  
**Evidence JSON:** `docs/PHASE_4_TEST_EVIDENCE/future-records/future_records_classification_2026-12-17.json`

---

## Summary

| Metric | Value |
|--------|------:|
| Total future rows (`date > 2026-12-17`) | **90** |
| Relational `daily_records.batch_id` NULL | **90 / 90** |
| Resolvable via JSON `data.batchId` | **90 / 90** |
| Distinct creators | **1** (`user_admin_001` / username `admin`) |
| Date range | **2026-12-18 → 2027-01-04** |
| Rows modified this phase | **0** |

**Recommendation:** Do **not** delete. Treat as **likely synthetic seed** with a **relational FK hygiene defect** (JSON batchId present, column `batch_id` null). Obtain farm/admin approval and a backup before any cleanup.

---

## Per-batch classification

| Batch number | Batch ref | Shed | Status | Future count | Created (UTC burst) | Classification |
|--------------|-----------|------|--------|-------------:|---------------------|----------------|
| FLOCK-2026-COBB-01 | `batche_1796666193552_2s9uy` | Shed 6 | (from join) | 18 | 2026-12-15 ~08:48:41–08:48:48Z | **LIKELY_SYNTHETIC_SEED_ORPHAN_RELATIONAL_FK** |
| FLOCK-2026-S2-2 | `batche_1796813375781_mvqd6` | Shed 2 | active | 18 | 2026-12-15 ~08:47:50–08:47:56Z | **LIKELY_SYNTHETIC_SEED_ORPHAN_RELATIONAL_FK** |
| FLOCK-2026-S3-3 | `batche_1796813377406_dw8yk` | Shed 3 | active | 18 | 2026-12-15 ~08:48:07–08:48:14Z | **LIKELY_SYNTHETIC_SEED_ORPHAN_RELATIONAL_FK** |
| FLOCK-2026-S4-4 | `batche_1796813379007_vkj8f` | Shed 4 | active | 18 | 2026-12-15 ~08:48:24–08:48:31Z | **LIKELY_SYNTHETIC_SEED_ORPHAN_RELATIONAL_FK** |
| FLOCK-2026-S5-5 | `batche_1797324619848_npdom` | Shed 5 | closed | 18 | 2026-12-15 ~08:50:31–08:50:39Z | **LIKELY_SYNTHETIC_SEED_ORPHAN_RELATIONAL_FK** |

All rows: `created_by = user_admin_001` (admin).

### Why “likely synthetic”

1. Uniform **18** future days per flock (same horizon pattern as prior S1 seed).  
2. Created in **second-scale bursts** on **2026-12-15** by admin (not worker daily entry).  
3. Same calendar window across five flocks.  
4. Matches Phase 2 S1 seed signature family (admin import / seed scripts on 2026-12-15).

### Why not auto-delete

1. Batches include **active** S2–S4 flocks — operational risk if misclassified.  
2. S5 is **closed** but still must not be purged without approval.  
3. COBB-01 / Shed 6 may be a real extra flock.  
4. Null `batch_id` column means naive SQL joins miss these rows — cleanup must use `COALESCE(batch_id, data->>'batchId')`.

---

## Related integrity note (S1, read-only)

S1 (`FLOCK-2026-S1-1`) still has **9 through-today** rows (2026-12-09…2026-12-17), future **0**.  
**8 of 9** S1 rows also have `batch_id` NULL with JSON `batchId` set — same FK pattern. Closing birds on 2026-12-17 remain **5468**.

---

## Recommended next actions (no execution here)

1. Farm manager confirms whether S2–S5 / COBB future dates were intentional.  
2. If seed: DRY_RUN cleanup per batch (like Phase 2 S1), with backup, after explicit approval.  
3. Separately fix writers so new `daily_records` always set relational `batch_id`.  
4. Do **not** bulk-update production in Phase 4.
