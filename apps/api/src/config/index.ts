import dotenv from "dotenv";
import path from "path";
import { resolvePostgresUrlForProcess } from "./testDatabaseGuard";

// 1. Load local api .env
dotenv.config();

// 2. Load root .env.local (DATABASE_URL — Neon or Supabase)
dotenv.config({ path: path.resolve(__dirname, "../../.env.local") });
dotenv.config({ path: path.resolve(__dirname, "../../../.env.local") });

const resolvedDb = resolvePostgresUrlForProcess(process.env);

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
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "1h",
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  corsOrigin: process.env.CORS_ORIGIN || "*",
};
