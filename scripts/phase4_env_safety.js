/**
 * Phase 4 — environment / DB safety gate (no credentials printed).
 * Exit 0 always; prints CLASSIFICATION and whether mutating tests may run.
 */
require("dotenv").config({ path: require("path").join(__dirname, "../.env.local") });
require("dotenv").config({ path: require("path").join(__dirname, "../apps/api/.env") });

function parseDb(url) {
  if (!url) return null;
  try {
    const u = new URL(url.replace(/^["']|["']$/g, ""));
    const host = u.hostname || "";
    return {
      host,
      port: u.port || "",
      database: (u.pathname || "/").replace(/^\//, "") || "(none)",
      sslmode: u.searchParams.get("sslmode"),
      isSupabase: /supabase\.com/i.test(host),
      isNeon: /neon\.tech/i.test(host),
      isLocal: /^(localhost|127\.0\.0\.1)$/i.test(host),
    };
  } catch {
    return { parseError: true };
  }
}

const primary = parseDb(process.env.DATABASE_URL || process.env.POSTGRES_URL);
const testDb = parseDb(
  process.env.TEST_DATABASE_URL ||
    process.env.DATABASE_URL_TEST ||
    process.env.PHASE4_TEST_DATABASE_URL,
);

const hasDedicatedTestDb =
  !!testDb &&
  !testDb.parseError &&
  testDb.host &&
  primary &&
  (testDb.host !== primary.host ||
    testDb.database !== primary.database ||
    process.env.ALLOW_PHASE4_TEST_WRITES === "1");

const productionLike =
  primary &&
  !primary.isLocal &&
  (primary.isSupabase || primary.isNeon || /pooler/i.test(primary.host || ""));

const allowMutating =
  hasDedicatedTestDb &&
  process.env.ALLOW_PHASE4_TEST_WRITES === "1" &&
  process.env.PHASE4_CONFIRM_TEST_DB === "1";

console.log(
  "ACTIVE_DATABASE",
  JSON.stringify(
    {
      host: primary?.host,
      port: primary?.port,
      database: primary?.database,
      sslmode: primary?.sslmode,
      isSupabase: primary?.isSupabase,
      isNeon: primary?.isNeon,
      isLocal: primary?.isLocal,
    },
    null,
    2,
  ),
);
console.log(
  "TEST_DATABASE",
  testDb
    ? JSON.stringify(
        {
          host: testDb.host,
          port: testDb.port,
          database: testDb.database,
          configured: true,
        },
        null,
        2,
      )
    : "NOT_CONFIGURED",
);
console.log("HAS_DEDICATED_TEST_DB", !!hasDedicatedTestDb && !!testDb);
console.log("CLASSIFICATION", productionLike ? "PRODUCTION_LIKE" : primary?.isLocal ? "LOCAL" : "UNKNOWN");
console.log(
  "PHASE4_WRITE_POLICY",
  allowMutating
    ? "ALLOW_TEST_WRITES (dedicated test DB confirmed)"
    : "BLOCK_WRITES — mutating DB/API persistence tests BLOCKED",
);
console.log(
  "MISSING_FOR_MUTATING_TESTS",
  allowMutating
    ? "none"
    : [
        !testDb ? "TEST_DATABASE_URL (or DATABASE_URL_TEST / PHASE4_TEST_DATABASE_URL)" : null,
        process.env.ALLOW_PHASE4_TEST_WRITES !== "1" ? "ALLOW_PHASE4_TEST_WRITES=1" : null,
        process.env.PHASE4_CONFIRM_TEST_DB !== "1" ? "PHASE4_CONFIRM_TEST_DB=1" : null,
        testDb && primary && testDb.host === primary.host && testDb.database === primary.database
          ? "test URL must not be the same host+db as production without explicit confirm flags"
          : null,
      ]
        .filter(Boolean)
        .join("; "),
);
