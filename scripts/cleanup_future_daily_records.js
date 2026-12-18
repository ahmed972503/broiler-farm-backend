/**
 * Phase 2 Task 2 — Cleanup script for future-dated daily_records (SAFE BY DEFAULT).
 *
 * Origin (investigated 2026-12-17):
 *   apps/api/scripts/seed_shed1_45day_flock.js seeded 45 days from placement
 *   2026-12-09 for FLOCK-2026-S1-1 in one burst on 2026-12-15 (createdBy user_admin_001).
 *   Rows dated after "today" are synthetic test/seed data, NOT live farm entries.
 *
 * Safety:
 *   - Default mode is DRY_RUN (lists + writes backup JSON only).
 *   - Destructive delete requires BOTH:
 *       CONFIRM_DELETE=1
 *       BATCH_ID=<exact batch id>
 *   - Always writes a timestamped backup under scripts/backups/ before delete.
 *
 * Usage:
 *   node scripts/cleanup_future_daily_records.js
 *   node scripts/cleanup_future_daily_records.js --as-of=2026-12-17
 *   CONFIRM_DELETE=1 BATCH_ID=batche_1796813373676_3utpy node scripts/cleanup_future_daily_records.js
 *
 * Rollback:
 *   Re-import the backup JSON via a controlled admin import, or restore from
 *   the Neon/Postgres point-in-time backup taken before delete.
 */
require("dotenv").config({ path: require("path").join(__dirname, "../apps/api/.env") });
require("dotenv").config({
  path: require("path").join(__dirname, "../apps/api/.env.local"),
  override: true,
});
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

function parseAsOf() {
  const arg = process.argv.find((a) => a.startsWith("--as-of="));
  if (arg) return arg.slice("--as-of=".length);
  return new Date().toISOString().slice(0, 10);
}

async function main() {
  const asOf = parseAsOf();
  const confirm = process.env.CONFIRM_DELETE === "1";
  const batchFilter = process.env.BATCH_ID || "";
  const defaultBatch = "batche_1796813373676_3utpy"; // FLOCK-2026-S1-1

  let url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("NO_DATABASE_URL");
  if (!/[?&]uselibpqcompat=/i.test(url)) {
    url += (url.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }
  const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false } });

  const targetBatch = batchFilter || defaultBatch;
  console.log({
    mode: confirm ? "DELETE" : "DRY_RUN",
    asOf,
    targetBatch,
    confirmDelete: confirm,
  });

  if (confirm && !batchFilter) {
    console.error(
      "Refusing delete: set BATCH_ID explicitly when CONFIRM_DELETE=1",
    );
    process.exit(1);
  }

  const rows = await pool.query(
    `SELECT id, data, created_at, updated_at
     FROM daily_records
     WHERE data->>'batchId' = $1
       AND (data->>'date') > $2
     ORDER BY data->>'date' ASC`,
    [targetBatch, asOf],
  );

  console.log("CANDIDATE_COUNT", rows.rows.length);
  if (rows.rows.length === 0) {
    await pool.end();
    return;
  }

  const backupDir = path.join(__dirname, "backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(
    backupDir,
    `future_daily_records_${targetBatch}_${asOf}_${stamp}.json`,
  );
  const payload = {
    meta: {
      createdAt: new Date().toISOString(),
      asOf,
      batchId: targetBatch,
      count: rows.rows.length,
      source: "cleanup_future_daily_records.js",
      classification: "seed/test synthetic 45-day horizon",
    },
    rows: rows.rows,
  };
  fs.writeFileSync(backupPath, JSON.stringify(payload, null, 2), "utf8");
  console.log("BACKUP_WRITTEN", backupPath);

  console.log(
    "SAMPLE",
    rows.rows.slice(0, 3).map((r) => ({
      id: r.id,
      date: r.data.date,
      ageInDays: r.data.ageInDays,
      createdBy: r.data.createdBy,
    })),
  );

  if (!confirm) {
    console.log(
      "DRY_RUN complete. To delete after review:\n" +
        `  CONFIRM_DELETE=1 BATCH_ID=${targetBatch} node scripts/cleanup_future_daily_records.js --as-of=${asOf}`,
    );
    await pool.end();
    return;
  }

  const ids = rows.rows.map((r) => r.id);
  const del = await pool.query(
    `DELETE FROM daily_records WHERE id = ANY($1::text[]) RETURNING id`,
    [ids],
  );
  console.log("DELETED", del.rowCount);
  console.log("ROLLBACK_HINT", `Restore from backup file ${backupPath}`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
