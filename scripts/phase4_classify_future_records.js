/**
 * Phase 4 Task 7 — READ-ONLY classification of future-dated daily_records.
 * Never DELETE/UPDATE.
 *
 * Note: some historical rows have NULL relational batch_id but carry batchId
 * inside JSONB data — classify using COALESCE(relational, json).
 */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env.local") });
require("dotenv").config({ path: path.join(__dirname, "../apps/api/.env") });
const { Client } = require("pg");
const fs = require("fs");

const AS_OF = process.env.AS_OF || "2026-12-17";

async function main() {
  let url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("NO_DATABASE_URL");
  url = url.replace(/^["']|["']$/g, "");
  if (!/[?&]uselibpqcompat=/i.test(url)) {
    url += (url.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }

  const client = new Client({
    connectionString: url,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();

  const host = new URL(url).hostname;
  console.log("READ_ONLY_CLASSIFICATION");
  console.log("HOST", host);
  console.log("AS_OF", AS_OF);
  console.log("MODE", "SELECT only — no mutations");

  const linkage = await client.query(
    `
    SELECT
      COUNT(*)::int AS total_future,
      COUNT(*) FILTER (WHERE d.batch_id IS NULL)::int AS null_relational_batch_id,
      COUNT(*) FILTER (WHERE d.batch_id IS NOT NULL)::int AS has_relational_batch_id,
      COUNT(*) FILTER (
        WHERE COALESCE(d.batch_id, d.data->>'batchId', d.data->'batchId'->>'id') IS NULL
      )::int AS unresolved_batch
    FROM daily_records d
    WHERE (d.data->>'date') > $1
    `,
    [AS_OF],
  );
  console.log("LINKAGE", JSON.stringify(linkage.rows[0]));

  const summary = await client.query(
    `
    SELECT
      COALESCE(d.batch_id, d.data->>'batchId', d.data->'batchId'->>'id') AS batch_ref,
      COALESCE(b.data->>'batchNumber', d.data->>'batchNumber', '(unknown)') AS batch_number,
      COALESCE(b.data->>'status', d.data->>'batchStatus') AS batch_status,
      COALESCE(
        b.data->>'shedId',
        b.data->'shedId'->>'id',
        d.data->>'shedId',
        d.data->'shedId'->>'id'
      ) AS shed_id,
      s.name AS shed_name,
      s.shed_number AS shed_number,
      COUNT(*)::int AS future_count,
      MIN(d.data->>'date') AS min_date,
      MAX(d.data->>'date') AS max_date,
      MIN(d.created_at) AS first_created_at,
      MAX(d.created_at) AS last_created_at,
      COUNT(DISTINCT COALESCE(d.data->>'createdBy', d.data->>'created_by'))::int AS distinct_created_by,
      array_agg(DISTINCT COALESCE(d.data->>'createdBy', d.data->>'created_by'))
        FILTER (WHERE COALESCE(d.data->>'createdBy', d.data->>'created_by') IS NOT NULL) AS created_by_ids,
      BOOL_OR(d.batch_id IS NULL) AS any_null_relational_batch_id
    FROM daily_records d
    LEFT JOIN batches b
      ON b.id = COALESCE(d.batch_id, d.data->>'batchId', d.data->'batchId'->>'id')
    LEFT JOIN sheds s
      ON s.id = COALESCE(
        b.data->>'shedId',
        b.data->'shedId'->>'id',
        d.data->>'shedId',
        d.data->'shedId'->>'id'
      )
    WHERE (d.data->>'date') > $1
    GROUP BY 1, 2, 3, 4, 5, 6
    ORDER BY future_count DESC, batch_number
    `,
    [AS_OF],
  );

  console.log("BATCH_SUMMARY_JSON");
  console.log(JSON.stringify(summary.rows, null, 2));
  const total = summary.rows.reduce((a, r) => a + Number(r.future_count), 0);
  console.log("TOTAL_FUTURE_ROWS", total);

  const reportBatches = [];

  for (const row of summary.rows) {
    const samples = await client.query(
      `
      SELECT
        d.id,
        d.batch_id AS relational_batch_id,
        COALESCE(d.batch_id, d.data->>'batchId', d.data->'batchId'->>'id') AS resolved_batch_id,
        d.data->>'date' AS date,
        d.data->>'ageInDays' AS age,
        d.data->>'openingBirds' AS opening_birds,
        d.data->>'closingBirds' AS closing_birds,
        d.data->>'mortalityCount' AS mortality,
        d.data->>'feedUsedBags' AS feed_bags,
        LEFT(COALESCE(d.data->>'feedRemarks', ''), 120) AS feed_remarks,
        COALESCE(d.data->>'createdBy', d.data->>'created_by') AS created_by,
        d.created_at
      FROM daily_records d
      WHERE (d.data->>'date') > $1
        AND COALESCE(d.batch_id, d.data->>'batchId', d.data->'batchId'->>'id')
            IS NOT DISTINCT FROM $2
      ORDER BY d.data->>'date'
      LIMIT 5
      `,
      [AS_OF, row.batch_ref],
    );

    const stats = await client.query(
      `
      SELECT
        COUNT(*) FILTER (
          WHERE COALESCE(d.data->>'feedRemarks','') ~* 'starter|grower|finisher|seed|import'
        )::int AS remark_seedish,
        COUNT(*) FILTER (
          WHERE COALESCE((d.data->>'mortalityCount')::numeric, 0) BETWEEN 0 AND 5
        )::int AS low_mort_rows,
        COUNT(*)::int AS n,
        COUNT(DISTINCT date_trunc('second', d.created_at))::int AS distinct_create_seconds,
        MIN(COALESCE((d.data->>'mortalityCount')::numeric, 0)) AS min_mort,
        MAX(COALESCE((d.data->>'mortalityCount')::numeric, 0)) AS max_mort,
        MIN(COALESCE((d.data->>'feedUsedBags')::numeric, 0)) AS min_feed,
        MAX(COALESCE((d.data->>'feedUsedBags')::numeric, 0)) AS max_feed
      FROM daily_records d
      WHERE (d.data->>'date') > $1
        AND COALESCE(d.batch_id, d.data->>'batchId', d.data->'batchId'->>'id')
            IS NOT DISTINCT FROM $2
      `,
      [AS_OF, row.batch_ref],
    );

    const s = stats.rows[0] || {};
    const bursty =
      Number(s.n) > 5 &&
      Number(s.distinct_create_seconds) <= Math.max(3, Math.ceil(Number(s.n) / 10));
    const seedLikely =
      bursty ||
      Number(s.remark_seedish) >= Math.ceil(Number(s.n) * 0.5) ||
      (Number(s.min_mort) >= 0 && Number(s.max_mort) <= 3 && Number(s.n) >= 10);

    const orphanLink = row.any_null_relational_batch_id === true;
    const classification = !row.batch_ref
      ? "ORPHAN_NO_BATCH_REF"
      : seedLikely
        ? orphanLink
          ? "LIKELY_SYNTHETIC_SEED_ORPHAN_RELATIONAL_FK"
          : "LIKELY_SYNTHETIC_SEED"
        : orphanLink
          ? "NEEDS_MANUAL_REVIEW_ORPHAN_FK"
          : "NEEDS_MANUAL_REVIEW_POSSIBLY_OPERATIONAL";

    const entry = {
      ...row,
      sample_head: samples.rows,
      stats: s,
      classification,
      recommendation:
        classification.startsWith("LIKELY_SYNTHETIC")
          ? "Do not delete without explicit approval + backup. Scope cleanup by resolved batch_ref after farm confirmation."
          : "Do not auto-delete. Confirm with farm manager whether these dates are planned seed or real forward entries.",
    };
    reportBatches.push(entry);
    console.log(
      "BATCH_CLASS",
      row.batch_ref,
      classification,
      JSON.stringify({
        future_count: row.future_count,
        range: [row.min_date, row.max_date],
        batch_number: row.batch_number,
        shed_name: row.shed_name,
        bursty,
      }),
    );
  }

  const creators = await client.query(
    `
    SELECT DISTINCT
      COALESCE(d.data->>'createdBy', d.data->>'created_by') AS created_by,
      u.username,
      u.role
    FROM daily_records d
    LEFT JOIN users u ON u.id = COALESCE(d.data->>'createdBy', d.data->>'created_by')
    WHERE (d.data->>'date') > $1
    `,
    [AS_OF],
  );
  console.log("CREATORS_JSON", JSON.stringify(creators.rows, null, 2));

  const outDir = path.join(
    __dirname,
    "../docs/PHASE_4_TEST_EVIDENCE/future-records",
  );
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(
    outDir,
    `future_records_classification_${AS_OF}.json`,
  );
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        asOf: AS_OF,
        host,
        mode: "READ_ONLY",
        linkage: linkage.rows[0],
        totalFutureRows: total,
        creators: creators.rows,
        batches: reportBatches,
        safetyNote:
          "No rows were modified. 90-row cohort remains intact pending approval.",
      },
      null,
      2,
    ),
  );
  console.log("WROTE", outPath);

  await client.end();
  console.log("DONE_NO_MUTATIONS");
}

main().catch((e) => {
  console.error("FATAL", e.message);
  process.exit(1);
});
