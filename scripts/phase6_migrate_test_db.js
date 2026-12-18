/**
 * Phase 6 — apply schema to isolated TEST_DATABASE_URL only.
 * Never uses DATABASE_URL. Never prints credentials.
 */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../apps/api/.env") });
require("dotenv").config({ path: path.join(__dirname, "../.env.local") });
const { Client } = require("pg");

function identity(url) {
  const u = new URL(String(url).replace(/^["']|["']$/g, ""));
  return {
    host: u.hostname,
    port: u.port || "",
    database: (u.pathname || "/").replace(/^\//, ""),
  };
}

async function main() {
  process.env.NODE_ENV = "test";
  const testUrl =
    process.env.TEST_DATABASE_URL ||
    process.env.DATABASE_URL_TEST ||
    process.env.PHASE5_TEST_DATABASE_URL;
  const prodUrl =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    "";

  if (!testUrl) {
    console.error("STOP: TEST_DATABASE_URL missing");
    process.exit(2);
  }

  const testId = identity(testUrl);
  const prodId = prodUrl ? identity(prodUrl) : null;
  console.log("MIGRATE_TARGET", JSON.stringify(testId));
  if (prodId) console.log("PROD_REF", JSON.stringify({ host: prodId.host, database: prodId.database }));

  if (
    !/^(localhost|127\.0\.0\.1)$/i.test(testId.host) ||
    testId.database !== "broiler_test"
  ) {
    console.error("STOP: refusing migrate — expected 127.0.0.1/broiler_test");
    process.exit(2);
  }
  if (
    prodId &&
    testId.host === prodId.host &&
    testId.database === prodId.database
  ) {
    console.error("STOP: TEST_DATABASE_URL matches production");
    process.exit(2);
  }

  // Register ts-node so we can call initNeonDatabase from TypeScript sources
  require("ts-node/register/transpile-only");
  // Ensure process env is test + TEST url for guard
  process.env.TEST_DATABASE_URL = testUrl;

  const { initNeonDatabase, getPostgresPool } = require("../apps/api/src/config/postgres");
  await initNeonDatabase();
  const pool = getPostgresPool();
  if (!pool) throw new Error("No pool after init");

  const client = await pool.connect();
  try {
    const db = await client.query("SELECT current_database() AS db, inet_server_addr()::text AS addr");
    console.log("CONNECTED", JSON.stringify(db.rows[0]));
    if (db.rows[0].db !== "broiler_test") {
      throw new Error("STOP: connected database is not broiler_test");
    }
    const tables = await client.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema='public' ORDER BY table_name`,
    );
    console.log(
      "TABLES",
      tables.rows.map((r) => r.table_name).join(","),
    );
    console.log("TABLE_COUNT", tables.rows.length);
  } finally {
    client.release();
  }

  await pool.end();
  console.log("MIGRATE_OK");
}

main().catch((e) => {
  console.error("MIGRATE_FAIL", e.message);
  process.exit(1);
});
