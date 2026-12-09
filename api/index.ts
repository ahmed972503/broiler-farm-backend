import type { IncomingMessage, ServerResponse } from "http";

let handlerPromise: Promise<(req: any, res: any) => any> | null = null;

async function getHandler() {
  const { createApp } = await import("../apps/api/src/app");
  const { initNeonDatabase } = await import("../apps/api/src/config/postgres");
  const app = createApp();
  try {
    await initNeonDatabase();
  } catch (err) {
    console.error("[Vercel] Postgres init failed:", err);
  }
  return (req: any, res: any) => app(req, res);
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  try {
    if (!handlerPromise) handlerPromise = getHandler();
    const run = await handlerPromise;
    return run(req, res);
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
