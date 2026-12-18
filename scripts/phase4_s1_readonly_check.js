require("dotenv").config({ path: require("path").join(__dirname, "../apps/api/.env") });
const { Client } = require("pg");

async function main() {
  let url = (process.env.DATABASE_URL || "").replace(/^["']|["']$/g, "");
  if (!/[?&]uselibpqcompat=/i.test(url)) {
    url += (url.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }
  const c = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await c.connect();
  const r = await c.query(
    `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE (d.data->>'date') <= '2026-12-17')::int AS through_today,
      COUNT(*) FILTER (WHERE (d.data->>'date') > '2026-12-17')::int AS future,
      COUNT(*) FILTER (WHERE d.batch_id IS NULL)::int AS null_fk,
      MIN(d.data->>'date') AS min_d,
      MAX(d.data->>'date') AS max_d
    FROM daily_records d
    WHERE COALESCE(d.batch_id, d.data->>'batchId') IN (
      SELECT id FROM batches WHERE data->>'batchNumber' = 'FLOCK-2026-S1-1'
    )
       OR COALESCE(d.batch_id, d.data->>'batchId') = (
      SELECT id FROM batches WHERE data->>'batchNumber' = 'FLOCK-2026-S1-1' LIMIT 1
    )
    `,
  );
  const rows = await c.query(
    `
    SELECT d.id, d.batch_id, d.data->>'batchId' AS json_batch, d.data->>'date' AS date,
           d.data->>'openingBirds' AS open, d.data->>'closingBirds' AS close
    FROM daily_records d
    JOIN batches b ON b.id = COALESCE(d.batch_id, d.data->>'batchId')
    WHERE b.data->>'batchNumber' = 'FLOCK-2026-S1-1'
    ORDER BY d.data->>'date'
    `,
  );
  console.log("S1_SUMMARY", JSON.stringify(r.rows[0]));
  console.log("S1_ROWS", JSON.stringify(rows.rows, null, 2));
  await c.end();
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
