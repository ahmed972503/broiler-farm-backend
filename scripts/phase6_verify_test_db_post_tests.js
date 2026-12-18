/**
 * Phase 6 — post-test identity + weight table evidence on broiler_test only.
 * Never connects to DATABASE_URL. Never prints credentials.
 */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../apps/api/.env") });
const { Client } = require("pg");

async function main() {
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) {
    console.error("STOP: TEST_DATABASE_URL missing");
    process.exit(2);
  }
  const u = new URL(String(testUrl).replace(/^["']|["']$/g, ""));
  const id = {
    host: u.hostname,
    port: u.port || "",
    database: (u.pathname || "/").replace(/^\//, ""),
  };
  console.log("TARGET", JSON.stringify(id));
  if (
    !/^(localhost|127\.0\.0\.1)$/i.test(id.host) ||
    id.database !== "broiler_test"
  ) {
    console.error("STOP: refusing — not local broiler_test");
    process.exit(2);
  }

  const client = new Client({
    connectionString: testUrl,
    ssl: false,
  });
  await client.connect();
  const who = await client.query(
    "SELECT current_database() AS db, inet_server_addr()::text AS addr",
  );
  console.log("CONNECTED", JSON.stringify(who.rows[0]));

  const tables = await client.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema='public' ORDER BY table_name`,
  );
  console.log(
    "TABLES",
    tables.rows.map((r) => r.table_name).join(","),
  );

  const hasWeights = tables.rows.some((r) => r.table_name === "weight_records");
  if (hasWeights) {
    const n = await client.query("SELECT COUNT(*)::int AS n FROM weight_records");
    console.log("WEIGHT_RECORDS_COUNT", n.rows[0].n);
    const sample = await client.query(
      `SELECT id,
              data->>'batchId' AS batch_id,
              data->>'shedId' AS shed_id,
              data->>'date' AS date,
              data->>'averageWeightGrams' AS avg_g,
              data->>'sampleSize' AS sample_size
       FROM weight_records
       ORDER BY created_at DESC NULLS LAST
       LIMIT 3`,
    );
    console.log("WEIGHT_SAMPLE", JSON.stringify(sample.rows));
  } else {
    console.log("WEIGHT_RECORDS_COUNT", 0);
  }

  await client.end();
  console.log("POST_CHECK_OK");
}

main().catch((e) => {
  console.error("POST_CHECK_FAIL", e.message);
  process.exit(1);
});
