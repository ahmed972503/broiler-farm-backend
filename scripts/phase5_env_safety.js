/**
 * Phase 5 — environment / test-DB readiness (credentials never printed).
 */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env.local") });
require("dotenv").config({ path: path.join(__dirname, "../apps/api/.env") });

function parseIdentity(url) {
  if (!url) return null;
  try {
    const u = new URL(String(url).replace(/^["']|["']$/g, ""));
    return {
      host: u.hostname || "",
      port: u.port || "",
      database: (u.pathname || "/").replace(/^\//, "") || "",
    };
  } catch {
    return null;
  }
}

function isProductionLike(host) {
  if (!host) return true;
  if (/^(localhost|127\.0\.0\.1)$/i.test(host)) return false;
  return /(supabase\.com|neon\.tech|amazonaws\.com|pooler\.)/i.test(host);
}

const prodUrl =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL_UNPOOLED ||
  "";
const testUrl =
  process.env.TEST_DATABASE_URL ||
  process.env.DATABASE_URL_TEST ||
  process.env.PHASE5_TEST_DATABASE_URL ||
  "";

const prod = parseIdentity(prodUrl);
const test = parseIdentity(testUrl);

console.log(
  "ACTIVE_DATABASE",
  JSON.stringify({
    host: prod?.host,
    port: prod?.port,
    database: prod?.database,
    productionLike: prod ? isProductionLike(prod.host) : null,
  }),
);
console.log(
  "TEST_DATABASE",
  testUrl
    ? JSON.stringify({
        host: test?.host,
        port: test?.port,
        database: test?.database,
        productionLike: test ? isProductionLike(test.host) : null,
      })
    : "NOT_CONFIGURED",
);

let ok = false;
let reason = "";
if (!testUrl) {
  reason = "TEST_DATABASE_URL missing";
} else if (!test?.host) {
  reason = "TEST_DATABASE_URL unparseable";
} else if (isProductionLike(test.host)) {
  reason = `TEST_DATABASE_URL host is production-like (${test.host})`;
} else if (
  prod &&
  test.host === prod.host &&
  test.database === prod.database
) {
  reason = "TEST_DATABASE_URL matches production host+database";
} else {
  ok = true;
}

console.log("TEST_DB_SAFE", ok);
console.log("PHASE5_WRITE_POLICY", ok ? "ALLOW_ISOLATED_TEST_WRITES" : "BLOCK_WRITES");
console.log("BLOCK_REASON", ok ? "none" : reason);
console.log(
  "FAIL_CLOSED_GUARD",
  "NODE_ENV=test never falls back to DATABASE_URL (apps/api/src/config/testDatabaseGuard.ts)",
);
process.exitCode = 0;
