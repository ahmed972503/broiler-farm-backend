import { createApp } from "../apps/api/src/app";
import { initNeonDatabase } from "../apps/api/src/config/postgres";

// Keep heavy deps in the static graph so @vercel/node file-tracing bundles them.
import "express";
import "cors";
import "helmet";
import "pg";
import "bcryptjs";
import "jsonwebtoken";
import "dotenv";
import "zod";
import "@broiler/shared";

const app = createApp();
let ready: Promise<void> | null = null;

async function ensureReady() {
  if (!ready) {
    ready = (async () => {
      try {
        await initNeonDatabase();
      } catch (err) {
        console.error("[Vercel] Postgres init failed:", err);
      }
    })();
  }
  await ready;
}

export default async function handler(req: any, res: any) {
  try {
    await ensureReady();
    return app(req, res);
  } catch (err: any) {
    console.error("[Vercel] FUNCTION_INVOCATION_FAILED:", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          success: false,
          error: err?.message || String(err),
          stack: String(err?.stack || "")
            .split("\n")
            .slice(0, 12),
        }),
      );
    }
  }
}
