/**
 * Preflight for future daily_records cleanup — READ ONLY (no DELETE).
 */
require("dotenv").config({ path: require("path").join(__dirname, "../apps/api/.env") });
require("dotenv").config({
  path: require("path").join(__dirname, "../apps/api/.env.local"),
  override: true,
});
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const AS_OF = "2026-12-17";
const BATCH_ID = "batche_1796813373676_3utpy";
const EXPECTED = 36;

function redactUrl(url) {
  try {
    const u = new URL(url.replace(/^postgresql:/i, "postgres:"));
    return {
      protocol: u.protocol,
      host: u.hostname,
      port: u.port || "5432",
      database: u.pathname.replace(/^\//, ""),
      user: u.username,
      hasPassword: Boolean(u.password),
      searchKeys: [...u.searchParams.keys()],
    };
  } catch {
    return { parseError: true };
  }
}

async function main() {
  let url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("NO_DATABASE_URL");
  console.log("ACTIVE_DATABASE", JSON.stringify(redactUrl(url), null, 2));

  // Neon project metadata if present
  const neonPath = path.join(__dirname, "../.neon");
  if (fs.existsSync(neonPath)) {
    const raw = fs.readFileSync(neonPath, "utf8").trim();
    try {
      const j = JSON.parse(raw);
      console.log("NEON_META_KEYS", Object.keys(j));
      if (j.branchId || j.branch_id) console.log("NEON_BRANCH_ID", j.branchId || j.branch_id);
      if (j.branchName || j.branch_name) console.log("NEON_BRANCH_NAME", j.branchName || j.branch_name);
      if (j.projectId || j.project_id) console.log("NEON_PROJECT_ID", j.projectId || j.project_id);
    } catch {
      console.log("NEON_FILE_RAW_LINES", raw.split(/\r?\n/).slice(0, 8));
    }
  } else {
    console.log("NEON_FILE", "missing");
  }

  if (!/[?&]uselibpqcompat=/i.test(url)) {
    url += (url.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }
  const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false } });

  const server = await pool.query(
    "SELECT current_database() AS db, inet_server_addr()::text AS addr, current_user AS usr, NOW() AS now",
  );
  console.log("SERVER", server.rows[0]);

  const batch = await pool.query(
    `SELECT id, data->>'batchNumber' AS batch_number,
            data->>'placementDate' AS placement,
            data->>'chicksPlaced' AS placed,
            data->>'status' AS status,
            data->>'shedId' AS shed_id,
            data->>'notes' AS notes
     FROM batches WHERE id = $1`,
    [BATCH_ID],
  );
  console.log("BATCH_ROW", batch.rows[0] || null);

  const future = await pool.query(
    `SELECT id, data->>'date' AS d, data->>'ageInDays' AS age,
            data->>'openingBirds' AS open, data->>'closingBirds' AS close,
            data->>'mortalityCount' AS mort, data->>'createdBy' AS created_by,
            data->>'feedRemarks' AS feed_remarks, data->>'remarks' AS remarks,
            created_at
     FROM daily_records
     WHERE data->>'batchId' = $1 AND (data->>'date') > $2
     ORDER BY data->>'date' ASC`,
    [BATCH_ID, AS_OF],
  );
  console.log("FUTURE_COUNT", future.rows.length);
  console.log("EXPECTED", EXPECTED);
  console.log("COUNT_MATCH", future.rows.length === EXPECTED);

  const throughToday = await pool.query(
    `SELECT COUNT(*)::int AS n FROM daily_records
     WHERE data->>'batchId' = $1 AND (data->>'date') <= $2`,
    [BATCH_ID, AS_OF],
  );
  console.log("THROUGH_TODAY_COUNT", throughToday.rows[0].n);

  // Legitimacy checks: all must look like seed (createdBy admin, burst date, age 10-45)
  const createdBys = [...new Set(future.rows.map((r) => r.created_by))];
  const createdDays = [
    ...new Set(
      future.rows
        .map((r) => (r.created_at ? new Date(r.created_at).toISOString().slice(0, 10) : null))
        .filter(Boolean),
    ),
  ];
  const ages = future.rows.map((r) => Number(r.age));
  const dates = future.rows.map((r) => r.d);
  console.log("CREATED_BY_SET", createdBys);
  console.log("CREATED_ON_DATES", createdDays);
  console.log("DATE_RANGE", dates[0], "->", dates[dates.length - 1]);
  console.log("AGE_RANGE", Math.min(...ages), "->", Math.max(...ages));

  const suspicious = future.rows.filter((r) => {
    const by = String(r.created_by || "");
    const day = r.created_at
      ? new Date(r.created_at).toISOString().slice(0, 10)
      : "";
    // Flag if not the known seed signature
    return by !== "user_admin_001" || day !== "2026-12-15";
  });
  console.log("SUSPICIOUS_NON_SEED_SIGNATURE", suspicious.length);
  if (suspicious.length) {
    console.log("SUSPICIOUS_SAMPLES", suspicious.slice(0, 5));
  }

  // Ensure no through-today rows are in the delete set
  const overlap = future.rows.filter((r) => r.d <= AS_OF);
  console.log("OVERLAP_WITH_THROUGH_TODAY", overlap.length);

  // Fresh dry-run backup
  const backupDir = path.join(__dirname, "backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(
    backupDir,
    `preflight_future_daily_records_${BATCH_ID}_${AS_OF}_${stamp}.json`,
  );
  const full = await pool.query(
    `SELECT id, data, created_at, updated_at FROM daily_records
     WHERE data->>'batchId' = $1 AND (data->>'date') > $2
     ORDER BY data->>'date' ASC`,
    [BATCH_ID, AS_OF],
  );
  const payload = {
    meta: {
      createdAt: new Date().toISOString(),
      asOf: AS_OF,
      batchId: BATCH_ID,
      batchNumber: batch.rows[0]?.batch_number,
      count: full.rows.length,
      classification: "seed/test synthetic 45-day horizon",
      source: "verify_cleanup_preflight.js",
    },
    rows: full.rows,
  };
  fs.writeFileSync(backupPath, JSON.stringify(payload, null, 2), "utf8");
  const parsed = JSON.parse(fs.readFileSync(backupPath, "utf8"));
  console.log("BACKUP_PATH", backupPath);
  console.log("BACKUP_READABLE", true);
  console.log("BACKUP_META_COUNT", parsed.meta.count);
  console.log("BACKUP_ROWS_LENGTH", parsed.rows.length);
  console.log(
    "BACKUP_IDS_MATCH_DB",
    parsed.rows.length === full.rows.length &&
      parsed.rows.every((r, i) => r.id === full.rows[i].id),
  );

  console.log(
    "DELETION_PLAN_IDS_FIRST3_LAST3",
    [...full.rows.slice(0, 3), ...full.rows.slice(-3)].map((r) => ({
      id: r.id,
      date: r.data.date,
      age: r.data.ageInDays,
    })),
  );

  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
