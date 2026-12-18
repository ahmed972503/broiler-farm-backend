/**
 * READ-ONLY: compare admin-shown birdsRemaining vs ledger formulas per shed.
 */
require("dotenv").config({
  path: require("path").join(__dirname, "../apps/api/.env"),
});
const { Client } = require("pg");

async function main() {
  let pooledUrl = process.env.DATABASE_URL;
  if (!pooledUrl) throw new Error("DATABASE_URL missing");
  if (!/[?&]uselibpqcompat=/i.test(pooledUrl)) {
    pooledUrl +=
      (pooledUrl.includes("?") ? "&" : "?") + "uselibpqcompat=true";
  }
  const c = new Client({
    connectionString: pooledUrl,
    ssl: { rejectUnauthorized: false },
  });
  await c.connect();
  const idn = await c.query(
    "select current_database() as db, inet_server_addr()::text as addr",
  );
  console.log("CONNECTED", idn.rows[0]);
  console.log("MODE read-only inspection");

  const today = new Date().toISOString().slice(0, 10);
  console.log("TODAY", today);

  const sheds = await c.query(`
    SELECT id as shed_id, shed_number, name, current_batch_id as batch_id, status
    FROM sheds
    ORDER BY shed_number NULLS LAST
  `);

  for (const s of sheds.rows) {
    if (!s.batch_id) {
      console.log(
        JSON.stringify({
          shed: s.shed_number,
          name: s.name,
          status: s.status,
          batch: null,
        }),
      );
      continue;
    }

    const b = await c.query(`SELECT id, batch_number, status, data FROM batches WHERE id = $1 LIMIT 1`, [
      s.batch_id,
    ]);
    if (!b.rows.length) {
      console.log(
        JSON.stringify({
          shed: s.shed_number,
          name: s.name,
          batchId: s.batch_id,
          batchMissing: true,
        }),
      );
      continue;
    }

    const bd = b.rows[0].data || {};
    const bid = b.rows[0].id;
    const placed = Number(bd.chicksPlaced) || 0;
    const storedRemaining =
      bd.birdsRemaining != null ? Number(bd.birdsRemaining) : null;

    const recs = await c.query(
      `
      SELECT date as d,
             data->>'closingBirds' as close,
             data->>'mortalityCount' as mort,
             data->>'mortality24h' as mort24,
             data->>'culls' as culls,
             data->>'liftedBirds' as lifted
      FROM daily_records
      WHERE batch_id = $1
      ORDER BY date ASC
    `,
      [bid],
    );

    const rows = recs.rows;
    const through = rows.filter((r) => String(r.d || "").slice(0, 10) <= today);
    const future = rows.filter((r) => String(r.d || "").slice(0, 10) > today);

    let mort = 0;
    let culls = 0;
    let lifted = 0;
    for (const r of through) {
      mort += Number(r.mort) || Number(r.mort24) || 0;
      culls += Number(r.culls) || 0;
      lifted += Number(r.lifted) || 0;
    }

    const sortedDesc = [...through].sort((a, b2) =>
      String(b2.d || "").localeCompare(String(a.d || "")),
    );
    const latestClose = sortedDesc.find(
      (r) => r.close != null && r.close !== "" && !isNaN(Number(r.close)),
    );
    const oldestClose = [...through]
      .sort((a, b2) => String(a.d || "").localeCompare(String(b2.d || "")))
      .find(
        (r) => r.close != null && r.close !== "" && !isNaN(Number(r.close)),
      );

    // Admin dashboard / sheds list API
    const adminApiShows =
      latestClose != null
        ? Math.max(0, Number(latestClose.close))
        : Math.max(0, placed - mort - culls);

    const formulaFull = Math.max(0, placed - mort - culls - lifted);
    const formulaMortOnly = Math.max(0, placed - mort);
    const shedDetailUiIfBug =
      oldestClose != null ? Math.max(0, Number(oldestClose.close)) : null;

    console.log(
      JSON.stringify({
        shed: s.shed_number,
        name: s.name,
        batchNumber: b.rows[0].batch_number,
        batchStatus: b.rows[0].status,
        placed,
        recordsThroughToday: through.length,
        futureRecords: future.length,
        mort,
        culls,
        lifted,
        adminDashboard_API: adminApiShows,
        formula_placed_mort_culls_lifted: formulaFull,
        formula_placed_mort_only: formulaMortOnly,
        stored_batch_birdsRemaining: storedRemaining,
        shedDetail_if_uses_day1_close: shedDetailUiIfBug,
        latestCloseDate: latestClose ? latestClose.d : null,
        oldestCloseDate: oldestClose ? oldestClose.d : null,
        match_API_vs_fullFormula: adminApiShows === formulaFull,
        match_API_vs_mortOnly: adminApiShows === formulaMortOnly,
        mismatch_detailUI_vs_API:
          shedDetailUiIfBug != null && shedDetailUiIfBug !== adminApiShows,
      }),
    );
  }

  await c.end();
}

main().catch((e) => {
  console.error("ERR", e.message);
  process.exit(1);
});
