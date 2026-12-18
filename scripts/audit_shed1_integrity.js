/* Evidence: Shed 1 flock integrity vs REQ-SYNC / reference scenario */
require("dotenv").config({ path: require("path").join(__dirname, "../apps/api/.env") });
require("dotenv").config({
  path: require("path").join(__dirname, "../apps/api/.env.local"),
  override: true,
});
const { Pool } = require("pg");

async function main() {
  let url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("NO_DATABASE_URL");
  if (!/[?&]uselibpqcompat=/i.test(url)) {
    url += (url.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }
  const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false } });

  const today = new Date().toISOString().slice(0, 10);
  console.log("TODAY", today);

  const batch = await pool.query(
    `SELECT id, data FROM batches WHERE data->>'batchNumber' = 'FLOCK-2026-S1-1' LIMIT 1`,
  );
  if (!batch.rows[0]) {
    console.log("BATCH_NOT_FOUND FLOCK-2026-S1-1");
    await pool.end();
    return;
  }
  const b = batch.rows[0];
  const d = b.data || {};
  console.log("BATCH", {
    id: b.id,
    batchNumber: d.batchNumber,
    chicksPlaced: d.chicksPlaced,
    placementDate: d.placementDate,
    status: d.status,
    shedId: d.shedId,
  });

  const place = String(d.placementDate || "").slice(0, 10);
  const dayMs = 1000 * 60 * 60 * 24;
  const flockDay = Math.max(
    1,
    Math.floor((new Date(today).getTime() - new Date(place).getTime()) / dayMs) + 1,
  );
  console.log("EXPECTED_FLOCK_DAY", flockDay, "(placement Day 1)");

  const recs = await pool.query(
    `SELECT id, data FROM daily_records WHERE data->>'batchId' = $1 ORDER BY data->>'date' ASC`,
    [b.id],
  );
  const all = recs.rows.map((r) => ({
    id: r.id,
    date: String(r.data.date || "").slice(0, 10),
    open: Number(r.data.openingBirds),
    close: Number(r.data.closingBirds),
    mort: Number(r.data.mortalityCount || r.data.mortality24h || 0),
    age: r.data.ageInDays,
  }));
  const throughToday = all.filter((r) => r.date <= today);
  const future = all.filter((r) => r.date > today);
  const pre = all.filter((r) => r.date < place);

  console.log("RECORDS_TOTAL", all.length);
  console.log("THROUGH_TODAY", throughToday.length);
  console.log("FUTURE_ROWS", future.length, future.length ? `first=${future[0].date} last=${future[future.length - 1].date}` : "");
  console.log("PRE_PLACEMENT", pre.length);

  const day1 = throughToday.find((r) => r.date === place) || throughToday[0];
  console.log("DAY1_ROW", day1);

  const sorted = [...throughToday].sort((a, b2) => b2.date.localeCompare(a.date));
  const latestClose = sorted.find((r) => !isNaN(r.close));
  console.log("REMAINING_THROUGH_TODAY", latestClose ? latestClose.close : d.chicksPlaced, "from", latestClose?.date);

  const lastAny = [...all].sort((a, b2) => b2.date.localeCompare(a.date))[0];
  console.log("REMAINING_IF_INCLUDE_FUTURE", lastAny?.close, "from", lastAny?.date);

  // Cross-check: any opening > chicksPlaced?
  const over = all.filter((r) => r.open > Number(d.chicksPlaced));
  console.log("OPENING_GT_PLACED", over.length, over.slice(0, 3));

  // 8000 / 19888 / 19480 contamination markers
  const markers = all.filter(
    (r) => [8000, 19888, 19480, 19135].includes(r.open) || [8000, 19888, 19480, 19135].includes(r.close),
  );
  console.log("STALE_MARKER_ROWS", markers.length, markers.slice(0, 5));

  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
