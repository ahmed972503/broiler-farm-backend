import {
  assertSafeTestDatabaseUrl,
  isProductionLikeHost,
  parseDatabaseIdentity,
  resolvePostgresUrlForProcess,
} from "../config/testDatabaseGuard";

describe("testDatabaseGuard (fail-closed)", () => {
  it("parses database identity without exposing credentials", () => {
    const id = parseDatabaseIdentity(
      "postgresql://user:secret@127.0.0.1:5432/broiler_test",
    );
    expect(id).toEqual({
      host: "127.0.0.1",
      port: "5432",
      database: "broiler_test",
    });
  });

  it("rejects missing TEST_DATABASE_URL", () => {
    const r = assertSafeTestDatabaseUrl("", "postgresql://x@prod.example/postgres");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/not configured/i);
  });

  it("rejects production-like hosts including Supabase pooler", () => {
    expect(isProductionLikeHost("aws-0-ap-southeast-2.pooler.supabase.com")).toBe(
      true,
    );
    const r = assertSafeTestDatabaseUrl(
      "postgresql://u:p@aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres",
      "",
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/production-like/i);
  });

  it("rejects Neon production-like hosts", () => {
    expect(isProductionLikeHost("ep-aged-flower-bdou1t6x-pooler.c-8.us-east-2.aws.neon.tech")).toBe(
      true,
    );
    const r = assertSafeTestDatabaseUrl(
      "postgresql://u:p@ep-aged-flower-bdou1t6x-pooler.c-8.us-east-2.aws.neon.tech/neondb",
      "",
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toMatch(/production-like/i);
      expect(r.reason).not.toMatch(/:p@|password|secret/i);
    }
  });

  it("rejects TEST_DATABASE_URL that matches production host+db", () => {
    const r = assertSafeTestDatabaseUrl(
      "postgresql://u:p@127.0.0.1:5432/postgres",
      "postgresql://u:p@127.0.0.1:5432/postgres",
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/same host\+database/i);
  });

  it("rejects invalid / unparseable URLs safely without leaking secrets", () => {
    const cases = [
      "not-a-valid-url://user:SuperSecretPass@bad",
      "http://127.0.0.1:5432/broiler_test",
      "postgresql://user:SuperSecretPass@",
      "%%%",
    ];
    for (const raw of cases) {
      const r = assertSafeTestDatabaseUrl(raw, "");
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.reason).toMatch(/could not be parsed|not configured/i);
        expect(r.reason).not.toMatch(/SuperSecretPass/);
      }
    }
  });

  it("accepts isolated local test database", () => {
    const r = assertSafeTestDatabaseUrl(
      "postgresql://u:p@127.0.0.1:5432/broiler_test",
      "postgresql://u:p@aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres",
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.identity.host).toBe("127.0.0.1");
      expect(r.identity.database).toBe("broiler_test");
    }
  });

  it("accepts localhost alias as non-production-like", () => {
    expect(isProductionLikeHost("localhost")).toBe(false);
    const r = assertSafeTestDatabaseUrl(
      "postgresql://u:p@localhost:5432/broiler_test",
      "postgresql://u:p@aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres",
    );
    expect(r.ok).toBe(true);
  });

  it("never falls back to DATABASE_URL when NODE_ENV=test", () => {
    const resolved = resolvePostgresUrlForProcess({
      NODE_ENV: "test",
      DATABASE_URL:
        "postgresql://u:p@aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres",
    } as NodeJS.ProcessEnv);
    expect(resolved.source).toBe("none");
    expect(resolved.url).toBe("");
    expect(resolved.blockedReason).toMatch(/not configured/i);
  });

  it("uses TEST_DATABASE_URL in test mode when safe", () => {
    const resolved = resolvePostgresUrlForProcess({
      NODE_ENV: "test",
      TEST_DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/broiler_test",
      DATABASE_URL:
        "postgresql://u:p@aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres",
    } as NodeJS.ProcessEnv);
    expect(resolved.source).toBe("test");
    expect(resolved.url).toContain("127.0.0.1");
    expect(resolved.url).toContain("broiler_test");
    expect(resolved.url).not.toContain("supabase.com");
  });
});
