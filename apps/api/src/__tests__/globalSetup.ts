import path from "path";
import dotenv from "dotenv";
import { MongoMemoryServer } from "mongodb-memory-server";
import {
  assertSafeTestDatabaseUrl,
  resolveProductionDatabaseUrl,
  resolveTestDatabaseUrl,
} from "../config/testDatabaseGuard";

export default async function globalSetup() {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "test-secret-key-32chars-for-testing";
  process.env.JWT_REFRESH_SECRET =
    "test-refresh-secret-key-32chars-for-testing";

  // Load api/.env so TEST_DATABASE_URL is visible to the guard.
  // Does not change DATABASE_URL fallback policy — resolveTestDatabaseUrl
  // still never uses DATABASE_URL for test connections.
  dotenv.config({ path: path.resolve(__dirname, "../../.env") });
  dotenv.config({ path: path.resolve(__dirname, "../../../.env.local") });

  // Fail-closed notice (do not load production DATABASE_URL into config.databaseUrl).
  // Middleware-only suites can still run; Postgres-mutating suites abort at pool open.
  const testUrl = resolveTestDatabaseUrl(process.env);
  const prodUrl = resolveProductionDatabaseUrl(process.env);
  const check = assertSafeTestDatabaseUrl(testUrl, prodUrl);
  if (!check.ok) {
    console.warn(`[TEST_DB_GUARD] ${check.reason}`);
    console.warn(
      "[TEST_DB_GUARD] Postgres-mutating integration tests will abort until an isolated TEST_DATABASE_URL is configured.",
    );
    delete process.env.TEST_DATABASE_URL;
  } else {
    console.log(
      `[TEST_DB_GUARD] Isolated test DB OK host=${check.identity.host} db=${check.identity.database}`,
    );
  }

  const mongoServer = await MongoMemoryServer.create({
    instance: {
      ip: "127.0.0.1",
    },
    binary: {
      version: "4.4.29",
    },
  });

  process.env.TEST_MONGODB_URI = mongoServer.getUri();
  (global as any).__MONGO_SERVER__ = mongoServer;
}
