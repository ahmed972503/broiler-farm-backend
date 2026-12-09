// Placeholder overwritten by scripts/vercel-build.mjs during Vercel build.
module.exports = function handler(_req, res) {
  res.statusCode = 503;
  res.setHeader("content-type", "application/json");
  res.end(
    JSON.stringify({
      success: false,
      error: "API bundle not built yet",
    }),
  );
};
