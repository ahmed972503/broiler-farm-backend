/**
 * Approved one-shot delete of 36 future seed daily_records.
 * SKIP_BACKUP honored — user waived new backup for this operation.
 * Stops if preflight checks differ from approved plan.
 */
require("dotenv").config({ path: require("path").join(__dirname, "../apps/api/.env") });
require("dotenv").config({
  path: require("path").join(__dirname, "../apps/api/.env.local"),
  override: true,
});
const { Pool } = require("pg");

const AS_OF = "2026-12-17";
const BATCH_ID = "batche_1796813373676_3utpy";
const EXPECTED_HOST = "aws-0-ap-southeast-2.pooler.supabase.com";
const EXPECTED_COUNT = 36;
const EXPECTED_THROUGH_TODAY = 9;

function redactHost(url) {
  try {
    const u = new URL(url.replace(/^postgresql:/i, "postgres:"));
    return { host: u.hostname, port: u.port || "5432", database: u.pathname.replace(/^\//, "") };
  } catch {
    return null;
  }
}

async function main() {
  let url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("STOP: NO_DATABASE_URL");

  const info = redactHost(url);
  console.log("ACTIVE_DB", info);
  if (!info || info.host !== EXPECTED_HOST) {
    console.error("STOP: DATABASE_URL host mismatch", info);
    process.exit(2);
  }
  if (BATCH_ID !== "batche_1796813373676_3utpy") {
    console.error("STOP: batch id mismatch");
    process.exit(2);
  }

  if (!/[?&]uselibpqcompat=/i.test(url)) {
    url += (url.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }
  const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false } });

  const batch = await pool.query(
    `SELECT id, data->>'batchNumber' AS bn FROM batches WHERE id = $1`,
    [BATCH_ID],
  );
  if (!batch.rows[0] || batch.rows[0].bn !== "FLOCK-2026-S1-1") {
    console.error("STOP: batch not FLOCK-2026-S1-1", batch.rows[0]);
    await pool.end();
    process.exit(2);
  }

  const future = await pool.query(
    `SELECT id, data->>'date' AS d, data->>'ageInDays' AS age,
            data->>'createdBy' AS created_by, created_at
     FROM daily_records
     WHERE data->>'batchId' = $1 AND (data->>'date') > $2
     ORDER BY data->>'date' ASC`,
    [BATCH_ID, AS_OF],
  );

  console.log("CANDIDATE_COUNT", future.rows.length);
  if (future.rows.length !== EXPECTED_COUNT) {
    console.error("STOP: count != 36");
    await pool.end();
    process.exit(2);
  }

  const bad = future.rows.filter((r) => {
    const day = r.created_at
      ? new Date(r.created_at).toISOString().slice(0, 10)
      : "";
    return r.created_by !== "user_admin_001" || day !== "2026-12-15" || r.d <= AS_OF;
  });
  if (bad.length) {
    console.error("STOP: non-seed or overlapping rows", bad.slice(0, 5));
    await pool.end();
    process.exit(2);
  }

  if (future.rows[0].d !== "2026-12-18" || future.rows[35].d !== "2027-01-22") {
    console.error("STOP: date range mismatch", future.rows[0].d, future.rows[35].d);
    await pool.end();
    process.exit(2);
  }

  const beforeThrough = await pool.query(
    `SELECT id, data->>'date' AS d FROM daily_records
     WHERE data->>'batchId' = $1 AND (data->>'date') <= $2
     ORDER BY data->>'date' ASC`,
    [BATCH_ID, AS_OF],
  );
  if (beforeThrough.rows.length !== EXPECTED_THROUGH_TODAY) {
    console.error("STOP: through-today count != 9", beforeThrough.rows.length);
    await pool.end();
    process.exit(2);
  }
  const throughIdsBefore = beforeThrough.rows.map((r) => r.id);

  const otherFutureBefore = await pool.query(
    `SELECT COUNT(*)::int AS n FROM daily_records
     WHERE data->>'batchId' <> $1 AND (data->>'date') > $2`,
    [BATCH_ID, AS_OF],
  );
  console.log("OTHER_BATCH_FUTURE_BEFORE", otherFutureBefore.rows[0].n);

  const totalBefore = await pool.query(`SELECT COUNT(*)::int AS n FROM daily_records`);
  console.log("TOTAL_DAILY_BEFORE", totalBefore.rows[0].n);

  const ids = future.rows.map((r) => r.id);
  console.log("DELETED_IDS", JSON.stringify(ids));
  console.log("SKIP_BACKUP", true);
  console.log("EXECUTING_DELETE");

  const del = await pool.query(
    `DELETE FROM daily_records WHERE id = ANY($1::text[]) AND data->>'batchId' = $2
     AND (data->>'date') > $3
     RETURNING id, data->>'date' AS d`,
    [ids, BATCH_ID, AS_OF],
  );
  console.log("DELETED_COUNT", del.rowCount);

  if (del.rowCount !== EXPECTED_COUNT) {
    console.error("VERIFY_FAIL: deleted count", del.rowCount);
    await pool.end();
    process.exit(3);
  }

  const afterFuture = await pool.query(
    `SELECT COUNT(*)::int AS n FROM daily_records
     WHERE data->>'batchId' = $1 AND (data->>'date') > $2`,
    [BATCH_ID, AS_OF],
  );
  const afterThrough = await pool.query(
    `SELECT id, data->>'date' AS d FROM daily_records
     WHERE data->>'batchId' = $1 AND (data->>'date') <= $2
     ORDER BY data->>'date' ASC`,
    [BATCH_ID, AS_OF],
  );
  const throughIdsAfter = afterThrough.rows.map((r) => r.id);
  const throughUnchanged =
    throughIdsBefore.length === throughIdsAfter.length &&
    throughIdsBefore.every((id, i) => id === throughIdsAfter[i]);

  const otherFutureAfter = await pool.query(
    `SELECT COUNT(*)::int AS n FROM daily_records
     WHERE data->>'batchId' <> $1 AND (data->>'date') > $2`,
    [BATCH_ID, AS_OF],
  );
  const totalAfter = await pool.query(`SELECT COUNT(*)::int AS n FROM daily_records`);

  console.log("POST_FUTURE_COUNT", afterFuture.rows[0].n);
  console.log("POST_THROUGH_TODAY_COUNT", afterThrough.rows.length);
  console.log("THROUGH_TODAY_UNCHANGED", throughUnchanged);
  console.log("THROUGH_TODAY_IDS", JSON.stringify(throughIdsAfter));
  console.log("OTHER_BATCH_FUTURE_AFTER", otherFutureAfter.rows[0].n);
  console.log(
    "OTHER_BATCH_FUTURE_UNCHANGED",
    otherFutureBefore.rows[0].n === otherFutureAfter.rows[0].n,
  );
  console.log("TOTAL_DAILY_AFTER", totalAfter.rows[0].n);
  console.log(
    "TOTAL_DELTA",
    totalBefore.rows[0].n - totalAfter.rows[0].n,
  );

  const ok =
    afterFuture.rows[0].n === 0 &&
    afterThrough.rows.length === 9 &&
    throughUnchanged &&
    otherFutureBefore.rows[0].n === otherFutureAfter.rows[0].n &&
    totalBefore.rows[0].n - totalAfter.rows[0].n === 36;

  console.log("POST_VERIFY_OK", ok);
  await pool.end();
  process.exit(ok ? 0 : 3);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
