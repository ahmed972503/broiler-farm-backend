/**
 * Phase 6 — print DB identity only (never passwords / full URLs).
 */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../apps/api/.env") });
require("dotenv").config({ path: path.join(__dirname, "../.env.local") });

function identity(label, raw) {
  if (!raw) {
    console.log(label, "ABSENT");
    return null;
  }
  try {
    const u = new URL(String(raw).replace(/^["']|["']$/g, ""));
    const info = {
      host: u.hostname,
      port: u.port || "",
      database: (u.pathname || "/").replace(/^\//, ""),
      userPresent: Boolean(u.username),
      passwordPresent: Boolean(u.password),
    };
    console.log(label, JSON.stringify(info));
    return info;
  } catch {
    console.log(label, "PARSE_ERROR");
    return null;
  }
}

const prod =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL_UNPOOLED ||
  "";
const test =
  process.env.TEST_DATABASE_URL ||
  process.env.DATABASE_URL_TEST ||
  process.env.PHASE5_TEST_DATABASE_URL ||
  "";

const p = identity("PRODUCTION_DATABASE", prod);
const t = identity("TEST_DATABASE", test);

const prodLike = (h) =>
  !h ||
  (!/^(localhost|127\.0\.0\.1)$/i.test(h) &&
    /(supabase\.com|neon\.tech|amazonaws\.com|pooler\.)/i.test(h));

let ok = false;
let reason = "";
if (!t) reason = "TEST_DATABASE_URL missing";
else if (prodLike(t.host)) reason = "TEST host production-like";
else if (p && t.host === p.host && t.database === p.database)
  reason = "TEST matches production host+db";
else if (
  !/^(localhost|127\.0\.0\.1)$/i.test(t.host) ||
  t.database !== "broiler_test"
)
  reason = `expected 127.0.0.1|localhost / broiler_test, got ${t.host}/${t.database}`;
else ok = true;

console.log("TEST_DB_SAFE", ok);
console.log("PHASE6_WRITE_POLICY", ok ? "ALLOW_ISOLATED_TEST_WRITES" : "BLOCK_WRITES");
console.log("BLOCK_REASON", ok ? "none" : reason);
process.exitCode = ok ? 0 : 2;
