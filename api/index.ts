import { createApp } from "../apps/api/src/app";
import { initNeonDatabase } from "../apps/api/src/config/postgres";

const app = createApp();
let isInitialized = false;

/** Vercel serverless entry (`/api` → this file). */
export default async function handler(req: any, res: any) {
  if (!isInitialized) {
    try {
      await initNeonDatabase();
      isInitialized = true;
    } catch (err) {
      console.error("[Vercel Postgres Init Error]:", err);
    }
  }
  return app(req, res);
}
