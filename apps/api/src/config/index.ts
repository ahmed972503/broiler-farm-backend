import dotenv from "dotenv";
import path from "path";
import { resolvePostgresUrlForProcess } from "./testDatabaseGuard";

// 1. Load local api .env
dotenv.config();

// 2. Load root .env.local (DATABASE_URL — Neon or Supabase)
dotenv.config({ path: path.resolve(__dirname, "../../.env.local") });
dotenv.config({ path: path.resolve(__dirname, "../../../.env.local") });

const resolvedDb = resolvePostgresUrlForProcess(process.env);

/** Parse "30m" / "12h" / "7d" / seconds and return max(value, floor) seconds. */
function expiryWithFloor(value: string | undefined, floorSeconds: number): number {
  if (!value) return floorSeconds;
  const m = String(value).trim().match(/^(\d+)\s*([smhd])?$/i);
  if (!m) return floorSeconds;
  const mult = { s: 1, m: 60, h: 3600, d: 86400 }[(m[2] || "s").toLowerCase() as "s" | "m" | "h" | "d"];
  return Math.max(parseInt(m[1], 10) * mult, floorSeconds);
}

export const config = {
  port: parseInt(process.env.PORT || "5000", 10),
  nodeEnv: process.env.NODE_ENV || "development",
  /**
   * In NODE_ENV=test this is TEST_DATABASE_URL only (never production DATABASE_URL).
   * Missing/unsafe test URL → empty string (fail-closed for mutating paths).
   */
  databaseUrl: resolvedDb.url,
  databaseUrlSource: resolvedDb.source,
  databaseUrlBlockedReason: resolvedDb.blockedReason || "",
  jwtSecret:
    process.env.JWT_SECRET ||
    "fallback-super-secure-broiler-farm-secret-32chars",
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET ||
    "fallback-super-secure-refresh-broiler-32chars",
  // Long-lived sessions: workers stay logged in on phone + web for a full
  // flock cycle. Access 24h (auto-refreshed by the client on 401),
  // refresh 90 days. Floors are enforced in code so a stale short value
  // in deployment env (previously 1h / 7d) cannot force repeated logins.
  jwtAccessExpiresIn: expiryWithFloor(process.env.JWT_ACCESS_EXPIRES_IN, 24 * 3600),
  jwtRefreshExpiresIn: expiryWithFloor(
    process.env.JWT_REFRESH_EXPIRES_IN,
    90 * 24 * 3600,
  ),
  corsOrigin: process.env.CORS_ORIGIN || "*",
};
