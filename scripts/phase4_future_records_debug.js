/** Read-only debug for future daily_records counts. */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../apps/api/.env") });
const { Client } = require("pg");

async function main() {
  let url = (process.env.DATABASE_URL || "").replace(/^["']|["']$/g, "");
  if (!/[?&]uselibpqcompat=/i.test(url)) {
    url += (url.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }
  const client = new Client({
    connectionString: url,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();

  const todayUtc = new Date().toISOString().slice(0, 10);
  for (const asOf of ["2026-12-17", "2026-12-16", todayUtc]) {
    const total = await client.query(
      `SELECT COUNT(*)::int AS n FROM daily_records WHERE (data->>'date') > $1`,
      [asOf],
    );
    const withBatch = await client.query(
      `
      SELECT COUNT(*)::int AS n
      FROM daily_records d
      JOIN batches b ON b.id = d.batch_id
      WHERE (d.data->>'date') > $1
      `,
      [asOf],
    );
    const orphans = await client.query(
      `
      SELECT COUNT(*)::int AS n
      FROM daily_records d
      LEFT JOIN batches b ON b.id = d.batch_id
      WHERE (d.data->>'date') > $1 AND b.id IS NULL
      `,
      [asOf],
    );
    const byBatch = await client.query(
      `
      SELECT d.batch_id, COUNT(*)::int AS n,
             MIN(d.data->>'date') AS min_d, MAX(d.data->>'date') AS max_d
      FROM daily_records d
      WHERE (d.data->>'date') > $1
      GROUP BY d.batch_id
      ORDER BY n DESC
      `,
      [asOf],
    );
    console.log(
      JSON.stringify({
        asOf,
        total: total.rows[0].n,
        withBatch: withBatch.rows[0].n,
        orphans: orphans.rows[0].n,
        byBatch: byBatch.rows,
      }),
    );
  }

  // S1 check
  const s1 = await client.query(
    `
    SELECT
      COUNT(*) FILTER (WHERE (d.data->>'date') > '2026-12-17')::int AS future,
      COUNT(*) FILTER (WHERE (d.data->>'date') <= '2026-12-17')::int AS through_today
    FROM daily_records d
    JOIN batches b ON b.id = d.batch_id
    WHERE b.data->>'batchNumber' = 'FLOCK-2026-S1-1'
    `,
  );
  console.log("S1", JSON.stringify(s1.rows[0]));

  await client.end();
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
