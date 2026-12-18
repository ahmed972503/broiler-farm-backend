/**
 * Fail-closed guard for mutating API/integration tests.
 * Never fall back to production DATABASE_URL when NODE_ENV=test.
 */

export type DbIdentity = {
  host: string;
  port: string;
  database: string;
};

const PRODUCTION_LIKE_HOST =
  /(supabase\.com|neon\.tech|amazonaws\.com|pooler\.)/i;

export function parseDatabaseIdentity(url: string): DbIdentity | null {
  if (!url || !String(url).trim()) return null;
  try {
    const cleaned = String(url).replace(/^["']|["']$/g, "");
    const u = new URL(cleaned);
    // Only accept postgres connection schemes (reject http/not-a-valid-url/etc.)
    if (!/^postgres(ql)?:$/i.test(u.protocol)) {
      return null;
    }
    if (!u.hostname) {
      return null;
    }
    return {
      host: u.hostname || "",
      port: u.port || "",
      database: (u.pathname || "/").replace(/^\//, "") || "",
    };
  } catch {
    return null;
  }
}

export function isProductionLikeHost(host: string): boolean {
  if (!host) return true;
  if (/^(localhost|127\.0\.0\.1)$/i.test(host)) return false;
  return PRODUCTION_LIKE_HOST.test(host);
}

export function resolveTestDatabaseUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  return (
    env.TEST_DATABASE_URL ||
    env.DATABASE_URL_TEST ||
    env.PHASE5_TEST_DATABASE_URL ||
    env.PHASE4_TEST_DATABASE_URL ||
    ""
  ).trim();
}

export function resolveProductionDatabaseUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  return (
    env.DATABASE_URL ||
    env.POSTGRES_URL ||
    env.DATABASE_URL_UNPOOLED ||
    ""
  ).trim();
}

export type TestDbGuardResult =
  | { ok: true; url: string; identity: DbIdentity }
  | { ok: false; reason: string };

/**
 * Validates an isolated test database URL.
 * Rejects missing URL, unparseable URL, production-like hosts,
 * and URLs that match the active production DATABASE_URL host+db.
 */
export function assertSafeTestDatabaseUrl(
  testUrl: string,
  productionUrl: string = "",
): TestDbGuardResult {
  if (!testUrl) {
    return {
      ok: false,
      reason:
        "TEST_DATABASE_URL is not configured. Mutating integration tests are aborted (fail-closed).",
    };
  }

  const identity = parseDatabaseIdentity(testUrl);
  if (!identity || !identity.host) {
    return { ok: false, reason: "TEST_DATABASE_URL could not be parsed." };
  }

  if (isProductionLikeHost(identity.host)) {
    return {
      ok: false,
      reason: `TEST_DATABASE_URL host looks production-like (${identity.host}). Use a dedicated local or isolated branch database.`,
    };
  }

  const prodIdentity = parseDatabaseIdentity(productionUrl);
  if (
    prodIdentity &&
    prodIdentity.host &&
    identity.host === prodIdentity.host &&
    identity.database === prodIdentity.database
  ) {
    return {
      ok: false,
      reason:
        "TEST_DATABASE_URL must not point at the same host+database as DATABASE_URL.",
    };
  }

  return { ok: true, url: testUrl, identity };
}

/**
 * Resolves the Postgres URL for the current process.
 * - test: TEST_DATABASE_URL only (never DATABASE_URL fallback)
 * - other: normal DATABASE_URL chain
 */
export function resolvePostgresUrlForProcess(
  env: NodeJS.ProcessEnv = process.env,
): { url: string; source: "test" | "runtime" | "none"; blockedReason?: string } {
  const nodeEnv = env.NODE_ENV || "development";
  if (nodeEnv === "test") {
    const testUrl = resolveTestDatabaseUrl(env);
    const prodUrl = resolveProductionDatabaseUrl(env);
    const check = assertSafeTestDatabaseUrl(testUrl, prodUrl);
    if (!check.ok) {
      return { url: "", source: "none", blockedReason: check.reason };
    }
    return { url: check.url, source: "test" };
  }

  const runtime = resolveProductionDatabaseUrl(env);
  return { url: runtime, source: runtime ? "runtime" : "none" };
}

export function assertTestDatabaseOrThrow(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const resolved = resolvePostgresUrlForProcess(env);
  if (env.NODE_ENV === "test" && resolved.source !== "test") {
    throw new Error(
      `[TEST_DB_GUARD] ${resolved.blockedReason || "Unsafe or missing TEST_DATABASE_URL"}`,
    );
  }
  if (!resolved.url) {
    throw new Error("[TEST_DB_GUARD] No database URL resolved.");
  }
  return resolved.url;
}
