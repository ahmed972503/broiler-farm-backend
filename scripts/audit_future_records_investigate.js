/**
 * Phase 2 Task 2 — Investigate future-dated daily_records (READ-ONLY).
 * Does NOT delete or mutate any rows.
 */
require("dotenv").config({ path: require("path").join(__dirname, "../apps/api/.env") });
require("dotenv").config({
  path: require("path").join(__dirname, "../apps/api/.env.local"),
  override: true,
});
const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");

async function main() {
  let url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("NO_DATABASE_URL");
  if (!/[?&]uselibpqcompat=/i.test(url)) {
    url += (url.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }
  const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false } });
  const today = new Date().toISOString().slice(0, 10);
  console.log("TODAY", today);
  console.log("MODE", "READ_ONLY");

  const batch = await pool.query(
    `SELECT id, data FROM batches WHERE data->>'batchNumber' = 'FLOCK-2026-S1-1' LIMIT 1`,
  );
  if (!batch.rows[0]) {
    console.log("BATCH_NOT_FOUND");
    await pool.end();
    return;
  }
  const b = batch.rows[0];
  const bd = b.data || {};
  console.log("BATCH", {
    id: b.id,
    batchNumber: bd.batchNumber,
    placementDate: bd.placementDate,
    chicksPlaced: bd.chicksPlaced,
    status: bd.status,
  });

  const future = await pool.query(
    `SELECT id, data, created_at, updated_at
     FROM daily_records
     WHERE data->>'batchId' = $1
       AND (data->>'date') > $2
     ORDER BY data->>'date' ASC`,
    [b.id, today],
  );

  console.log("FUTURE_COUNT", future.rows.length);
  if (future.rows.length === 0) {
    await pool.end();
    return;
  }

  const first = future.rows[0];
  const last = future.rows[future.rows.length - 1];
  console.log("DATE_RANGE", first.data.date, "→", last.data.date);

  // Pattern analysis
  const opens = future.rows.map((r) => Number(r.data.openingBirds));
  const closes = future.rows.map((r) => Number(r.data.closingBirds));
  const morts = future.rows.map(
    (r) => Number(r.data.mortalityCount || r.data.mortality24h || 0),
  );
  const feeds = future.rows.map(
    (r) => Number(r.data.feedUsedBags || r.data.feedUsed24hBags || 0),
  );
  const ages = future.rows.map((r) => Number(r.data.ageInDays));
  const createdBys = [
    ...new Set(future.rows.map((r) => String(r.data.createdBy || ""))),
  ];
  const remarks = future.rows
    .map((r) => r.data.remarks || r.data.feedRemarks || r.data.notes || "")
    .filter(Boolean)
    .slice(0, 10);

  console.log("OPEN_MIN_MAX", Math.min(...opens), Math.max(...opens));
  console.log("CLOSE_MIN_MAX", Math.min(...closes), Math.max(...closes));
  console.log("MORT_UNIQUE", [...new Set(morts)].slice(0, 20));
  console.log("FEED_UNIQUE", [...new Set(feeds)].slice(0, 20));
  console.log("AGE_FIRST_LAST", ages[0], ages[ages.length - 1]);
  console.log("CREATED_BY", createdBys);
  console.log("SAMPLE_REMARKS", remarks);

  // created_at clustering (seed scripts often insert in one burst)
  const createdAts = future.rows
    .map((r) => r.created_at || r.data.createdAt)
    .filter(Boolean)
    .map((d) => new Date(d).toISOString());
  console.log("CREATED_AT_FIRST", createdAts[0]);
  console.log("CREATED_AT_LAST", createdAts[createdAts.length - 1]);
  const createdDates = [...new Set(createdAts.map((s) => s.slice(0, 10)))];
  console.log("CREATED_ON_DATES", createdDates);

  // id pattern
  console.log(
    "ID_SAMPLES",
    future.rows.slice(0, 3).map((r) => r.id),
  );

  // Compare to seed script signatures
  const seedPaths = [
    "apps/api/scripts/seed_shed1_45day_flock.js",
    "apps/api/src/utils/seed.ts",
  ];
  for (const rel of seedPaths) {
    const full = path.join(__dirname, "..", rel);
    if (fs.existsSync(full)) {
      const text = fs.readFileSync(full, "utf8");
      const hits = [];
      if (/45.?day|for\s*\(.*45|day\s*<=\s*45|DAYS\s*=\s*45/i.test(text))
        hits.push("45-day loop");
      if (/FLOCK-2026-S1-1/.test(text)) hits.push("FLOCK-2026-S1-1");
      if (/5500/.test(text)) hits.push("5500 chicks");
      if (/DailyRecord\.create|daily_records|INSERT/i.test(text))
        hits.push("writes daily records");
      console.log("SEED_FILE", rel, hits.join(", ") || "present");
    }
  }

  // Sample 3 full rows (truncated for evidence)
  console.log(
    "SAMPLE_ROWS",
    JSON.stringify(
      future.rows.slice(0, 2).map((r) => ({
        id: r.id,
        date: r.data.date,
        ageInDays: r.data.ageInDays,
        openingBirds: r.data.openingBirds,
        closingBirds: r.data.closingBirds,
        mortalityCount: r.data.mortalityCount,
        feedUsedBags: r.data.feedUsedBags,
        createdBy: r.data.createdBy,
        clientUpdatedAt: r.data.clientUpdatedAt,
        created_at: r.created_at,
      })),
      null,
      2,
    ),
  );

  // Audit log hints
  try {
    const audit = await pool.query(
      `SELECT id, data->>'action' AS action, data->>'entityType' AS entity,
              data->>'entityId' AS entity_id, created_at
       FROM audit_logs
       WHERE data->>'entityType' ILIKE '%Daily%'
          OR data->>'entityId' = ANY($1::text[])
       ORDER BY created_at DESC
       LIMIT 20`,
      [future.rows.slice(0, 5).map((r) => r.id)],
    );
    console.log("AUDIT_HITS", audit.rows.length);
    console.log(JSON.stringify(audit.rows.slice(0, 5), null, 2));
  } catch (e) {
    console.log("AUDIT_ERR", e.message);
  }

  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
