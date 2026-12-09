/**
 * Build shared + bundle API into a single api/index.js for Vercel.
 * Uses npx esbuild (no local dep required).
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outFile = path.join(root, "api", "index.js");

console.log("[vercel-build] compiling @broiler/shared...");
const tscBin = path.join(root, "node_modules", "typescript", "bin", "tsc");
const tscCmd = fs.existsSync(tscBin)
  ? `"${tscBin}" -b packages/shared/tsconfig.json`
  : "npx -y -p typescript@5.5.4 tsc -b packages/shared/tsconfig.json";
execSync(tscCmd, {
  cwd: root,
  stdio: "inherit",
  env: process.env,
  shell: true,
});

fs.mkdirSync(path.join(root, "api"), { recursive: true });

console.log("[vercel-build] bundling API → api/index.js...");
const entry = path.join(root, "apps/api/src/vercel-handler.ts").replace(/\\/g, "/");
const out = outFile.replace(/\\/g, "/");
const external = [
  "mongoose",
  "mongodb",
  "bson",
  "kerberos",
  "snappy",
  "aws4",
  "mongodb-client-encryption",
  "@mongodb-js/zstd",
  "gcp-metadata",
  "socks",
]
  .map((p) => `--external:${p}`)
  .join(" ");

execSync(
  `npx -y esbuild@0.25.0 "${entry}" --bundle --platform=node --target=node20 --format=cjs --outfile="${out}" ${external}`,
  {
    cwd: root,
    stdio: "inherit",
    env: process.env,
    shell: true,
  },
);

if (!fs.existsSync(outFile)) {
  throw new Error("vercel-build failed: api/index.js was not created");
}

// Prefer the bundled JS over any TS stub so Vercel serves the real handler.
const stubTs = path.join(root, "api", "index.ts");
if (fs.existsSync(stubTs)) {
  fs.unlinkSync(stubTs);
}

console.log(
  "[vercel-build] done, size=",
  Math.round(fs.statSync(outFile).size / 1024),
  "KB",
);
