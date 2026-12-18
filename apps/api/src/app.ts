import express, { Application, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import routes from "./routes";
import { requestLogger } from "./middleware/requestLogger";
import { errorHandler } from "./middleware/errorHandler";
import { initNeonDatabase, getPostgresPool } from "./config/postgres";
import { timingSafeEqual } from "crypto";
import { config } from "./config";
let isNeonInitialized = false;

async function ensureDatabases() {
  if (!isNeonInitialized && config.databaseUrl) {
    try {
      await initNeonDatabase();
      isNeonInitialized = true;
    } catch (err) {
      console.error("[Neon Init Error]:", err);
      // Fail-closed in tests: never continue with a half-initialized prod pool
      if (process.env.NODE_ENV === "test") {
        throw err;
      }
    }
  } else if (
    process.env.NODE_ENV === "test" &&
    !config.databaseUrl &&
    config.databaseUrlBlockedReason
  ) {
    // Surface guard reason early when app boots under Jest without TEST_DATABASE_URL
    console.warn(`[TEST_DB_GUARD] ${config.databaseUrlBlockedReason}`);
  }
}

export function createApp(): Application {
  const app = express();

  // Support Vercel serverless rewrites: restore the original requested path
  app.use((req, _res, next) => {
    const originalPath = (req.headers["x-matched-path"] ||
                          req.headers["x-vercel-matched-path"] ||
                          req.headers["x-forwarded-uri"] ||
                          req.headers["x-original-url"] ||
                          req.headers["x-rewrite-url"]) as string;
    if (typeof originalPath === "string" && originalPath.length > 0 && !originalPath.endsWith("/index.ts") && !originalPath.endsWith("/api/index")) {
      const queryIdx = req.url.indexOf("?");
      if (queryIdx !== -1 && !originalPath.includes("?")) {
        req.url = originalPath + req.url.substring(queryIdx);
      } else {
        req.url = originalPath;
      }
    }
    next();
  });

  // Security headers
  app.use(helmet());

  // CORS configuration
  app.use(cors({ origin: "*", credentials: true }));

  // JSON Body Parser
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  // Request logger
  app.use(requestLogger);

  // Lazy database initialization for serverless invocations
  app.use(async (_req, _res, next) => {
    try {
      await ensureDatabases();
    } catch (e) {
      console.warn("[Lazy DB Init Error]:", e);
    }
    next();
  });

  // Rate Limiter
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 1000, // Limit each IP to 1000 requests per 15 minutes
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: "Too many requests, please try again later.",
    },
  });
  app.use("/api/", limiter);

  // Root endpoint
  app.get("/", (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      service: "Broiler Farm Management System API",
      timestamp: new Date().toISOString(),
    });
  });

  // Health check endpoint
  app.get("/health", (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      service: "Broiler Farm Management System API",
      timestamp: new Date().toISOString(),
    });
  });

  // Debug version endpoint
  app.get(["/debug-version", "/api/debug-version"], (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      version: "v2-neon-sheds-fixed",
      databaseUrlSet: !!config.databaseUrl,
      timestamp: new Date().toISOString(),
    });
  });

  // Temporary one-time maintenance endpoint: back up / clear all farm data
  // except user accounts. Guarded by DATA_RESET_SECRET; removed after use.
  app.post("/api/maintenance/reset-data", async (req: Request, res: Response) => {
    const expected = process.env.DATA_RESET_SECRET || "";
    const provided = String(req.headers["x-reset-secret"] || "");
    const ok =
      expected.length > 0 &&
      provided.length === expected.length &&
      timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
    if (!ok) return res.status(403).json({ success: false, error: "Forbidden" });

    const pool = getPostgresPool();
    if (!pool) return res.status(500).json({ success: false, error: "No database pool" });

    const mode = String(req.body?.mode || "");
    const tablesRes = await pool.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
         AND table_name <> 'users' ORDER BY table_name`
    );
    const tables: string[] = tablesRes.rows.map((r: any) => r.table_name);
    const usersRes = await pool.query(
      "SELECT id, username, name, role FROM users ORDER BY created_at"
    );

    if (mode === "backup") {
      const backup: Record<string, any[]> = {};
      for (const t of tables) {
        const r = await pool.query(`SELECT * FROM "${t}"`);
        backup[t] = r.rows;
      }
      return res.json({
        success: true,
        mode,
        usersKept: usersRes.rows,
        counts: Object.fromEntries(tables.map((t) => [t, backup[t].length])),
        backup,
      });
    }

    if (mode === "delete") {
      if (req.body?.confirm !== "DELETE_ALL_EXCEPT_USERS") {
        return res.status(400).json({ success: false, error: "Missing confirm" });
      }
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const deleted: Record<string, number> = {};
        await client.query("UPDATE users SET assigned_shed_id = NULL");
        for (const t of tables) {
          const r = await client.query(`DELETE FROM "${t}"`);
          deleted[t] = r.rowCount || 0;
        }
        await client.query("COMMIT");
        const after: Record<string, number> = {};
        for (const t of tables) {
          const r = await pool.query(`SELECT COUNT(*)::int AS c FROM "${t}"`);
          after[t] = r.rows[0].c;
        }
        return res.json({
          success: true,
          mode,
          usersKept: usersRes.rows,
          deleted,
          remaining: after,
        });
      } catch (err: any) {
        await client.query("ROLLBACK").catch(() => undefined);
        return res.status(500).json({ success: false, error: err.message });
      } finally {
        client.release();
      }
    }

    return res.status(400).json({ success: false, error: "mode must be backup or delete" });
  });

  // Mount API routes (supports both /api/* and direct /* paths)
  app.use("/api", routes);
  app.use("/", routes);

  // Catch /index.ts and /api/index explicitly in case rewrite retained filename
  app.all(["/index.ts", "/api/index", "/api/index.ts"], (req: Request, res: Response, next) => {
    const originalPath = (req.headers["x-matched-path"] ||
                          req.headers["x-vercel-matched-path"] ||
                          req.headers["x-forwarded-uri"] ||
                          req.headers["x-original-url"] ||
                          req.headers["x-rewrite-url"]) as string;
    if (typeof originalPath === "string" && originalPath.length > 0 && !originalPath.includes("index")) {
      req.url = originalPath;
      return (app as any).handle(req, res, next);
    }
    return res.json({
      status: "ok",
      service: "Broiler Farm Management System API",
      timestamp: new Date().toISOString(),
      url: req.url,
      headers: req.headers,
    });
  });

  // Centralized Error Handling
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
