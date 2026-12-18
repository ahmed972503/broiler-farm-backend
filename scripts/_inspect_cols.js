require("dotenv").config({ path: require("path").join(__dirname, "../apps/api/.env") });
const { Client } = require("pg");
(async () => {
  let u = process.env.DATABASE_URL;
  if (!/[?&]uselibpqcompat=/i.test(u)) {
    u += (u.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }
  const c = new Client({ connectionString: u, ssl: { rejectUnauthorized: false } });
  await c.connect();
  for (const t of ["sheds", "batches", "daily_records", "users"]) {
    const r = await c.query(
      `select column_name, data_type from information_schema.columns where table_name = $1 order by ordinal_position`,
      [t],
    );
    console.log("TABLE", t, r.rows);
  }
  // sample one shed row
  const s = await c.query(`select * from sheds limit 1`);
  console.log("SAMPLE_SHED_KEYS", s.rows[0] ? Object.keys(s.rows[0]) : null);
  console.log("SAMPLE_SHED", s.rows[0]);
  await c.end();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
