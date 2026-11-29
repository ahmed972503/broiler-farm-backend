const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env.local') });

const connectionString =
  process.env.DATABASE_URL || process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL;

if (!connectionString) {
  console.error('Missing DATABASE_URL. Set it in the environment or in .env.local at the repo root.');
  process.exit(1);
}

const { Pool } = require('pg');
const pool = new Pool({
  connectionString,
  ssl: /neon\.tech|sslmode=require/.test(connectionString)
    ? { rejectUnauthorized: false }
    : undefined,
});

async function main() {
  try {
    const r = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'");
    console.log('Tables:', r.rows.map(x => x.table_name));

    const s = await pool.query("SELECT * FROM sheds");
    console.log('Sheds count:', s.rows.length);
    console.log('Sheds:', s.rows);

    const u = await pool.query("SELECT id, username, role, assigned_shed_id FROM users");
    console.log('Users count:', u.rows.length);
    console.log('Users:', u.rows);
  } catch (e) {
    console.error('DB Error:', e.message);
  } finally {
    await pool.end();
  }
}

main();
