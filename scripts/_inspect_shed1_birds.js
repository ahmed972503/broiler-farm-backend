require("dotenv").config({
  path: require("path").join(__dirname, "../apps/api/.env"),
});
const { Client } = require("pg");

(async () => {
  let u = process.env.DATABASE_URL;
  if (!/[?&]uselibpqcompat=/i.test(u)) {
    u += (u.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }
  const c = new Client({
    connectionString: u,
    ssl: { rejectUnauthorized: false },
  });
  await c.connect();
  const today = new Date().toISOString().slice(0, 10);

  const farmSheds = await c.query(`
    SELECT id, shed_number, name, current_batch_id, status
    FROM sheds
    WHERE shed_number BETWEEN 1 AND 20
    ORDER BY shed_number
  `);
  console.log("FARM_SHEDS", farmSheds.rows.length);

  for (const s of farmSheds.rows) {
    console.log("\n====", s.shed_number, s.name, "batch", s.current_batch_id);
    if (!s.current_batch_id) continue;

    const b = await c.query(
      `SELECT id, batch_number, status, data FROM batches WHERE id = $1`,
      [s.current_batch_id],
    );
    if (!b.rows.length) {
      console.log("BATCH_MISSING");
      continue;
    }
    const bd = b.rows[0].data || {};
    console.log("BATCH", {
      id: b.rows[0].id,
      number: b.rows[0].batch_number,
      status: b.rows[0].status,
      chicksPlaced: bd.chicksPlaced,
      birdsRemaining: bd.birdsRemaining,
      placementDate: bd.placementDate,
    });

    const recs = await c.query(
      `
      SELECT date,
             data->>'openingBirds' as open,
             data->>'closingBirds' as close,
             data->>'mortalityCount' as mort,
             data->>'mortality24h' as mort24,
             data->>'mortalityDayShift' as md,
             data->>'mortalityNightShift' as mn,
             data->>'culls' as culls,
             data->>'liftedBirds' as lifted,
             data->>'ageInDays' as age
      FROM daily_records
      WHERE batch_id = $1 OR shed_id = $2
      ORDER BY date ASC
    `,
      [s.current_batch_id, s.id],
    );
    console.log("RECORDS_COUNT", recs.rows.length);
    for (const r of recs.rows) {
      const flag = String(r.date).slice(0, 10) > today ? "FUTURE" : "OK";
      console.log(
        flag,
        r.date,
        "age",
        r.age,
        "open",
        r.open,
        "mort",
        r.mort || r.mort24,
        "day/night",
        r.md,
        r.mn,
        "culls",
        r.culls,
        "lifted",
        r.lifted,
        "close",
        r.close,
      );
    }

    // Also any other batches on this shed
    const other = await c.query(
      `SELECT id, batch_number, status, data->>'chicksPlaced' as placed,
              data->>'birdsRemaining' as rem, data->>'placementDate' as place
       FROM batches WHERE shed_id = $1 ORDER BY created_at DESC`,
      [s.id],
    );
    console.log(
      "ALL_BATCHES_ON_SHED",
      other.rows.map((x) => ({
        id: x.id,
        num: x.batch_number,
        status: x.status,
        placed: x.placed,
        rem: x.rem,
        place: x.place,
      })),
    );
  }

  await c.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
