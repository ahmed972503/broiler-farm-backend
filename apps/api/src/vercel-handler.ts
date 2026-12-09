import { createApp } from "./app";
import { initNeonDatabase } from "./config/postgres";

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
    console.error("[Vercel] handler error:", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          success: false,
          error: err?.message || String(err),
        }),
      );
    }
  }
}
