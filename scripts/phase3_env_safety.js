/** Phase 3 — identify active DB; never print secrets. */
require("dotenv").config({ path: require("path").join(__dirname, "../apps/api/.env") });
require("dotenv").config({
  path: require("path").join(__dirname, "../apps/api/.env.local"),
  override: true,
});
const fs = require("fs");
const path = require("path");

function redact(url) {
  try {
    const u = new URL(String(url).replace(/^postgresql:/i, "postgres:"));
    return {
      host: u.hostname,
      port: u.port || "5432",
      database: u.pathname.replace(/^\//, ""),
      user: u.username,
      sslmode: u.searchParams.get("sslmode"),
      isSupabase: /supabase\.com/i.test(u.hostname),
      isNeon: /neon\.tech/i.test(u.hostname),
      isLocal: /localhost|127\.0\.0\.1/i.test(u.hostname),
    };
  } catch {
    return null;
  }
}

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const info = redact(url);
console.log("ACTIVE_DATABASE", JSON.stringify(info, null, 2));
console.log("NODE_ENV", process.env.NODE_ENV || "(unset)");
console.log("API_PORT", process.env.PORT || "(unset)");

const neonPath = path.join(__dirname, "../.neon");
if (fs.existsSync(neonPath)) {
  try {
    const j = JSON.parse(fs.readFileSync(neonPath, "utf8"));
    console.log("NEON_META", {
      projectId: j.projectId,
      branch: j.branch,
      orgId: j.orgId,
    });
  } catch (e) {
    console.log("NEON_META_PARSE_ERR", e.message);
  }
}

const writeSafe =
  info && (info.isLocal || process.env.ALLOW_PHASE3_WRITES === "1");
const productionLike = info && (info.isSupabase || info.isNeon) && !info.isLocal;
console.log("CLASSIFICATION", productionLike ? "PRODUCTION_LIKE" : "NON_PRODUCTION_OR_UNKNOWN");
console.log(
  "PHASE3_WRITE_POLICY",
  productionLike && !writeSafe
    ? "BLOCK_WRITES — read-only / unit-test / isolated fixtures only"
    : "WRITES_ALLOWED",
);
