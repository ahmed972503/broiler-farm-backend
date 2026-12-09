/**
 * Neon → Supabase full table copy (no pg_dump required).
 *
 * Usage (repo root):
 *   node scripts/migrate-neon-to-supabase.mjs
 *
 * Env (optional overrides):
 *   NEON_DATABASE_URL       — Neon DIRECT (default: DATABASE_URL_UNPOOLED from .env)
 *   SUPABASE_DATABASE_URL   — Supabase DIRECT :5432 (required)
 *   DRY_RUN=1               — list tables only
 */

import fs from "fs";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const require = createRequire(path.join(root, "package.json"));
const pg = require("pg");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const text = fs.readFileSync(filePath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const m = t.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

loadEnvFile(path.join(root, "apps", "api", ".env"));
loadEnvFile(path.join(root, "apps", "api", ".env.local"));
loadEnvFile(path.join(root, ".env.local"));
loadEnvFile(path.join(root, ".env"));

const neonUrl =
  process.env.NEON_DATABASE_URL ||
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.DATABASE_URL;
const supabaseUrl = process.env.SUPABASE_DATABASE_URL;

const ssl = { rejectUnauthorized: false };
const BATCH = 200;

/** pg v8+ treats sslmode=require like verify-full; force libpq-compat + our ssl opts. */
function clientOpts(connectionString) {
  let url = String(connectionString || "");
  if (!/[?&]uselibpqcompat=/i.test(url)) {
    url += (url.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }
  if (!/[?&]sslmode=/i.test(url)) {
    url += "&sslmode=require";
  }
  return { connectionString: url, ssl };
}

function mask(url) {
  return String(url || "").replace(/:\/\/[^@]+@/, "://***@");
}

function assertIdent(name) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    throw new Error(`Unsafe identifier: ${name}`);
  }
  return name;
}

async function listPublicTables(client) {
  const { rows } = await client.query(`
    SELECT c.relname AS table_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
    ORDER BY c.relname
  `);
  return rows.map((r) => r.table_name);
}

async function getCreateTableSql(client, table) {
  const t = assertIdent(table);
  const { rows: cols } = await client.query(
    `
    SELECT
      a.attname AS column_name,
      pg_catalog.format_type(a.atttypid, a.atttypmod) AS data_type,
      a.attnotnull AS not_null,
      pg_get_expr(ad.adbin, ad.adrelid) AS column_default,
      CASE WHEN EXISTS (
        SELECT 1 FROM pg_constraint con
        WHERE con.conrelid = a.attrelid
          AND con.contype = 'p'
          AND a.attnum = ANY (con.conkey)
      ) THEN true ELSE false END AS is_pk
    FROM pg_attribute a
    LEFT JOIN pg_attrdef ad
      ON a.attrelid = ad.adrelid AND a.attnum = ad.adnum
    WHERE a.attrelid = $1::regclass
      AND a.attnum > 0
      AND NOT a.attisdropped
    ORDER BY a.attnum
  `,
    [`public.${t}`],
  );

  if (!cols.length) throw new Error(`No columns for ${t}`);

  const pkCols = cols.filter((c) => c.is_pk).map((c) => c.column_name);
  const parts = cols.map((c) => {
    const name = assertIdent(c.column_name);
    let line = `"${name}" ${c.data_type}`;
    if (c.not_null) line += " NOT NULL";
    if (c.column_default != null) line += ` DEFAULT ${c.column_default}`;
    return line;
  });
  if (pkCols.length) {
    parts.push(
      `PRIMARY KEY (${pkCols.map((n) => `"${assertIdent(n)}"`).join(", ")})`,
    );
  }
  return `CREATE TABLE IF NOT EXISTS "${t}" (\n  ${parts.join(",\n  ")}\n)`;
}

async function getIndexes(client, table) {
  const t = assertIdent(table);
  const { rows } = await client.query(
    `
    SELECT indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = $1
      AND indexname NOT LIKE '%_pkey'
  `,
    [t],
  );
  return rows.map((r) => r.indexdef);
}

async function copyTable(src, dest, table) {
  const t = assertIdent(table);
  console.log(`\n→ ${t}`);

  const createSql = await getCreateTableSql(src, t);
  await dest.query(createSql);

  const { rows: colRows } = await src.query(
    `
    SELECT a.attname AS column_name
    FROM pg_attribute a
    WHERE a.attrelid = $1::regclass
      AND a.attnum > 0
      AND NOT a.attisdropped
    ORDER BY a.attnum
  `,
    [`public.${t}`],
  );
  const cols = colRows.map((r) => assertIdent(r.column_name));
  const colList = cols.map((c) => `"${c}"`).join(", ");
  const placeholders = (offset) =>
    cols.map((_, i) => `$${offset + i + 1}`).join(", ");

  const countRes = await src.query(`SELECT COUNT(*)::int AS n FROM "${t}"`);
  const total = countRes.rows[0].n;
  console.log(`  rows: ${total}`);

  await dest.query(`TRUNCATE TABLE "${t}" CASCADE`);

  let offset = 0;
  let copied = 0;
  while (offset < total) {
    const { rows } = await src.query(
      `SELECT ${colList} FROM "${t}" ORDER BY 1 LIMIT ${BATCH} OFFSET ${offset}`,
    );
    if (!rows.length) break;

    try {
      await dest.query("BEGIN");
      for (const row of rows) {
        const values = cols.map((c) => row[c]);
        await dest.query(
          `INSERT INTO "${t}" (${colList}) VALUES (${placeholders(0)})
           ON CONFLICT DO NOTHING`,
          values,
        );
      }
      await dest.query("COMMIT");
    } catch (e) {
      await dest.query("ROLLBACK").catch(() => {});
      throw e;
    }

    copied += rows.length;
    offset += rows.length;
    process.stdout.write(`  copied ${copied}/${total}\r`);
  }
  console.log(`  copied ${copied}/${total}`);

  const indexes = await getIndexes(src, t);
  for (const idx of indexes) {
    try {
      // IF NOT EXISTS when possible
      const sql = idx.includes(" IF NOT EXISTS ")
        ? idx
        : idx.replace(/^CREATE (UNIQUE )?INDEX /, "CREATE $1INDEX IF NOT EXISTS ");
      await dest.query(sql);
    } catch (e) {
      console.warn(`  index warn: ${e.message}`);
    }
  }
}

async function main() {
  console.log("========================================================");
  console.log("  Neon → Supabase (Node copy, no pg_dump)               ");
  console.log("========================================================");

  if (!neonUrl) {
    console.error("ERROR: Neon URL missing (NEON_DATABASE_URL / DATABASE_URL_UNPOOLED)");
    process.exit(1);
  }
  if (/pooler/i.test(neonUrl)) {
    console.warn("WARNING: Neon URL looks pooled — prefer DATABASE_URL_UNPOOLED");
  }

  console.log("Source:", mask(neonUrl));

  const src = new pg.Client(clientOpts(neonUrl));
  await src.connect();

  try {
    const tables = await listPublicTables(src);
    console.log(`\nFound ${tables.length} public tables:`);
    for (const t of tables) console.log(`  - ${t}`);

    if (process.env.DRY_RUN === "1") {
      console.log("\nDRY_RUN=1 — no copy.");
      return;
    }

    if (!supabaseUrl) {
      console.error("\nERROR: Set SUPABASE_DATABASE_URL (Supabase DIRECT db.*.supabase.co:5432)");
      console.error("Example:");
      console.error(
        '  $env:SUPABASE_DATABASE_URL="postgresql://postgres:PASS@db.xxx.supabase.co:5432/postgres"',
      );
      console.error("  node scripts/migrate-neon-to-supabase.mjs");
      process.exit(1);
    }
    if (/pooler/i.test(supabaseUrl)) {
      console.warn("NOTE: Using pooler URL (OK if direct host is IPv6-only on this network).");
    }
    console.log("Target:", mask(supabaseUrl));

    const dest = new pg.Client(clientOpts(supabaseUrl));
    await dest.connect();
    try {
      await runCopy(src, dest, tables);
    } finally {
      await dest.end().catch(() => {});
    }
  } finally {
    await src.end().catch(() => {});
  }
}

async function runCopy(src, dest, tables) {
  // users/sheds first, then the rest
  const priority = ["users", "sheds"];
  const ordered = [
    ...priority.filter((t) => tables.includes(t)),
    ...tables.filter((t) => !priority.includes(t)),
  ];

  for (const table of ordered) {
    await copyTable(src, dest, table);
  }

  console.log("\nDone. Next:");
  console.log("  1) Set apps/api/.env DATABASE_URL to Supabase POOLER (:6543)");
  console.log("  2) npm start → login + sheets smoke test");
  console.log("  3) docs/SUPABASE_MIGRATION.md");
}

main().catch((err) => {
  console.error("\nMigration failed:", err.message || err);
  process.exit(1);
});
