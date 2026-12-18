/* Audit helper: snapshot live Postgres for evidence (no secrets printed). */
require("dotenv").config({ path: require("path").join(__dirname, "../apps/api/.env") });
require("dotenv").config({
  path: require("path").join(__dirname, "../apps/api/.env.local"),
  override: true,
});
const { Pool } = require("pg");

async function main() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    console.error("NO_DATABASE_URL");
    process.exit(1);
  }
  let pooledUrl = url;
  if (pooledUrl && !/[?&]uselibpqcompat=/i.test(pooledUrl)) {
    pooledUrl += (pooledUrl.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }
  const pool = new Pool({
    connectionString: pooledUrl,
    ssl: { rejectUnauthorized: false },
  });

  const tables = await pool.query(
    "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1",
  );
  console.log("TABLES", tables.rows.map((r) => r.tablename).join(", "));

  for (const q of [
    ["sheds_count", "SELECT COUNT(*)::int AS n FROM sheds"],
    ["users_count", "SELECT COUNT(*)::int AS n FROM users"],
    ["batches_sample", "SELECT id, data->>'batchNumber' AS batch, data->>'chicksPlaced' AS placed, data->>'placementDate' AS place, data->>'status' AS status FROM batches LIMIT 20"],
    ["daily_sample", "SELECT id, data->>'date' AS d, data->>'batchId' AS batch, data->>'openingBirds' AS open, data->>'closingBirds' AS close, data->>'mortalityCount' AS mort FROM daily_records ORDER BY data->>'date' DESC LIMIT 15"],
  ]) {
    try {
      const r = await pool.query(q[1]);
      console.log("\n==", q[0], "==");
      console.log(JSON.stringify(r.rows, null, 2));
    } catch (e) {
      console.log("\n==", q[0], "ERR==", e.message);
    }
  }

  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
