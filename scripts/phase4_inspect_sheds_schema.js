require("dotenv").config({ path: require("path").join(__dirname, "../apps/api/.env") });
const { Pool } = require("pg");

async function main() {
  let url = (process.env.DATABASE_URL || "").replace(/^["']|["']$/g, "");
  if (!url) throw new Error("NO_DATABASE_URL");
  if (!/[?&]uselibpqcompat=/i.test(url)) {
    url += (url.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }
  const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false } });
  const cols = await pool.query(
    `SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'sheds' ORDER BY ordinal_position`,
  );
  console.log("SHEDS_COLUMNS", JSON.stringify(cols.rows));
  const sample = await pool.query(`SELECT * FROM sheds LIMIT 1`);
  console.log("SAMPLE_KEYS", Object.keys(sample.rows[0] || {}));
  if (sample.rows[0]) {
    const row = sample.rows[0];
    console.log(
      "SAMPLE_PREVIEW",
      JSON.stringify({
        id: row.id,
        name: row.name,
        shedNumber: row.shed_number || row.shedNumber,
        hasData: !!row.data,
      }),
    );
  }
  await pool.end();
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
