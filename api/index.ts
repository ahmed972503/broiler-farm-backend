// Placeholder only. Real handler is bundled to api/index.js by scripts/vercel-build.mjs
export default function handler(_req: any, res: any) {
  res.statusCode = 503;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ success: false, error: "API bundle missing — build failed" }));
}
