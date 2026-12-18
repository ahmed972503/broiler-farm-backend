/**
 * Full-farm seed + verification for admin + all workers.
 * node scripts/full_farm_e2e.js
 */
const BASE = process.env.API_BASE || "http://127.0.0.1:5000";

async function req(path, { method = "GET", token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, ok: res.status >= 200 && res.status < 300 };
}

function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}

function buildRows({ placement, chicks, days }) {
  const rows = [];
  let birds = chicks;
  let stock = 0;
  for (let day = 1; day <= days; day++) {
    const date = addDays(placement, day - 1);
    const mortDay = day <= 7 ? 2 : day <= 21 ? 1 : day % 2;
    const mortNight = day <= 14 ? 1 : 0;
    const mort24 = mortDay + mortNight;
    const used = Math.min(80, 5 + Math.floor(day * 0.9) + Math.floor(chicks / 500));
    const usedDay = Math.floor(used / 2);
    const usedNight = used - usedDay;
    const received = day === 1 || day % 7 === 1 ? Math.max(80, Math.floor(chicks / 40)) : 0;
    const openStock = stock;
    const closeStock = Math.max(0, openStock + received - used);
    const open = birds;
    const closeBirds = Math.max(0, open - mort24);
    rows.push({
      date,
      dayNumber: day,
      openingFeedStockBags: openStock,
      feedUsedDayShiftBags: usedDay,
      feedUsedNightShiftBags: usedNight,
      feedReceivedBags: received,
      feedTransferredOutBags: 0,
      closingFeedStockBags: closeStock,
      openingBirds: open,
      mortalityDayShift: mortDay,
      mortalityNightShift: mortNight,
      culls: 0,
      liftedBirds: 0,
      customColumnES: day % 6 === 0 ? 1 : null,
      feedRemarks: received ? `+${received} bags issued` : "ok",
    });
    birds = closeBirds;
    stock = closeStock;
  }
  return { rows, finalBirds: birds, finalStock: stock };
}

async function login(username, password) {
  const r = await req("/api/auth/login", {
    method: "POST",
    body: { username, password },
  });
  if (!r.ok) return { ok: false, error: r.json?.error || r.status, username };
  const token = r.json?.data?.accessToken || r.json?.accessToken;
  const user = r.json?.data?.user || r.json?.user;
  return { ok: true, token, user, username };
}

async function main() {
  const report = { pass: [], fail: [], warn: [], sheds: [] };

  const admin = await login("admin", "admin123");
  if (!admin.ok) {
    console.error("ADMIN_LOGIN_FAIL", admin);
    process.exit(1);
  }
  report.pass.push("admin_login");

  const shedsRes = await req("/api/sheds", { token: admin.token });
  const sheds = shedsRes.json?.data || [];
  if (!sheds.length) {
    report.fail.push("no_sheds");
    console.log(JSON.stringify(report, null, 2));
    process.exit(1);
  }
  report.pass.push(`sheds_list_${sheds.length}`);

  // Ensure every shed has an active flock with enough daily history
  for (const shed of sheds) {
    const shedId = shed.id || shed._id;
    const batchInfo = shed.currentBatch || shed.activeBatch;
    let batchId =
      batchInfo?.id ||
      batchInfo?._id ||
      shed.currentBatchId ||
      null;
    let chicks = Number(batchInfo?.chicksPlaced) || 0;
    let placement = String(batchInfo?.placementDate || "").slice(0, 10);
    let batchNumber = batchInfo?.batchNumber;

    if (!batchId || !chicks) {
      // create flock
      chicks = Math.max(4000, Number(shed.capacity) || 5000);
      placement = "2026-12-01";
      const create = await req("/api/batches", {
        method: "POST",
        token: admin.token,
        body: {
          batchNumber: `FLOCK-E2E-S${shed.shedNumber || shedId}`,
          shedId,
          chicksPlaced: chicks,
          placementDate: placement,
          expectedCloseDate: addDays(placement, 44),
          supplier: "Jadeed Chicks",
          breed: "Cobb 500",
          chickRate: 100,
        },
      });
      if (!create.ok) {
        report.fail.push(`create_batch_${shed.name}:${create.json?.error || create.status}`);
        continue;
      }
      batchId = create.json?.data?.id || create.json?.data?._id;
      batchNumber = create.json?.data?.batchNumber;
      report.pass.push(`created_batch_${shed.name}`);
    }

    // How many daily rows already?
    const dailyRes = await req(
      `/api/daily-records?shedId=${encodeURIComponent(shedId)}`,
      { token: admin.token },
    );
    const daily = Array.isArray(dailyRes.json?.data)
      ? dailyRes.json.data
      : dailyRes.json?.data?.records || [];
    const shedDaily = daily.filter(
      (r) =>
        !r.shedId ||
        r.shedId === shedId ||
        String(r.batchId) === String(batchId),
    );

    const targetDays = 35; // mid-cycle coverage for every shed
    if (shedDaily.length < targetDays) {
      if (!placement) placement = "2026-12-01";
      if (!chicks) chicks = 5000;
      const { rows, finalBirds } = buildRows({
        placement,
        chicks,
        days: targetDays,
      });
      const imp = await req("/api/daily-records/import-history", {
        method: "POST",
        token: admin.token,
        body: { batchId, shedId, rows },
      });
      if (!imp.ok) {
        report.fail.push(`import_${shed.name}:${imp.json?.error || imp.status}`);
      } else {
        report.pass.push(`import_${shed.name}_${targetDays}d_final_${finalBirds}`);
      }
    } else {
      report.pass.push(`daily_ok_${shed.name}_${shedDaily.length}`);
    }

    // At least one expense per flock
    const expRes = await req(
      `/api/expenses?batchId=${encodeURIComponent(batchId)}`,
      { token: admin.token },
    );
    const exps = expRes.json?.data || [];
    if (exps.length < 2) {
      for (const e of [
        {
          category: "labour",
          amount: 20000,
          description: `${shed.name} labour E2E`,
          date: addDays(placement || "2026-12-01", 3),
        },
        {
          category: "medicine",
          amount: 5000,
          description: `${shed.name} medicine E2E`,
          date: addDays(placement || "2026-12-01", 5),
        },
      ]) {
        await req("/api/expenses", {
          method: "POST",
          token: admin.token,
          body: {
            ...e,
            batchId,
            flockLabel: batchNumber || shed.name,
            paymentMethod: "cash",
            paidTo: "E2E",
          },
        });
      }
      report.pass.push(`expenses_seeded_${shed.name}`);
    }

    // Feed issue if possible
    const stockRes = await req("/api/feed/stock", { token: admin.token });
    const stocks = stockRes.json?.data || [];
    const grower = stocks.find(
      (s) => (s.feedType || s.type) === "grower" && Number(s.bags || s.quantity || 0) >= 10,
    );
    if (grower) {
      const iss = await req("/api/feed/issues", {
        method: "POST",
        token: admin.token,
        body: {
          date: addDays(placement || "2026-12-01", 2),
          shedId,
          batchId,
          feedType: "grower",
          bags: 10,
          bagWeightKg: 50,
          issuedTo: shed.name,
          notes: "E2E admin assign",
        },
      });
      if (iss.ok) report.pass.push(`feed_issue_${shed.name}`);
      else report.warn.push(`feed_issue_${shed.name}:${iss.json?.error || iss.status}`);
    }

    const shedDetail = await req(`/api/sheds/${shedId}`, { token: admin.token });
    const ab =
      shedDetail.json?.data?.activeBatch ||
      shedDetail.json?.data?.currentBatch;
    report.sheds.push({
      name: shed.name,
      id: shedId,
      batchId,
      batchNumber: ab?.batchNumber || batchNumber,
      chicksPlaced: ab?.chicksPlaced,
      birdsRemaining: ab?.birdsRemaining,
      status: ab?.status,
      worker: shed.assignedWorkerId || shed.assignedWorker?.name,
    });
  }

  // ---- Admin module endpoints ----
  const adminChecks = [
    ["/api/dashboard", "dashboard"],
    ["/api/batches", "batches"],
    ["/api/daily-records", "daily_records"],
    ["/api/feed/stock", "feed_stock"],
    ["/api/feed/purchases", "feed_purchases"],
    ["/api/feed/issues", "feed_issues"],
    ["/api/expenses", "expenses"],
    ["/api/sales", "sales"],
    ["/api/staff", "staff"],
    ["/api/alerts", "alerts"],
    ["/api/users", "users"],
    ["/api/sheets/kharcha", "sheets_kharcha"],
    ["/api/reports/sheds", "reports_sheds"],
  ];
  for (const [path, name] of adminChecks) {
    const r = await req(path, { token: admin.token });
    if (r.ok) report.pass.push(`admin_${name}`);
    else report.fail.push(`admin_${name}:${r.status}:${r.json?.error || ""}`);
  }

  // Flock close endpoint exists (probe with invalid body → 400, not 404)
  const anyBatch = report.sheds.find((s) => s.batchId);
  if (anyBatch) {
    const closeProbe = await req(`/api/batches/${anyBatch.batchId}/close`, {
      method: "POST",
      token: admin.token,
      body: {}, // invalid → should be 400 validation, proves route exists
    });
    if (closeProbe.status === 404) {
      report.fail.push("flock_close_route_missing");
    } else {
      report.pass.push(`flock_close_route_${closeProbe.status}`);
    }
  }

  // ---- Workers ----
  const workerCreds = [
    ["worker1", "worker123"],
    ["worker2", "worker123"],
    ["worker3", "worker123"],
    ["worker4", "worker123"],
    ["worker5", "worker123"],
    ["worker6", "worker123"],
  ];
  for (const [u, p] of workerCreds) {
    const w = await login(u, p);
    if (!w.ok) {
      report.fail.push(`worker_login_${u}`);
      continue;
    }
    report.pass.push(`worker_login_${u}`);
    const shedId = w.user?.assignedShedId || w.user?.assigned_shed_id;
    if (!shedId) {
      report.warn.push(`worker_no_shed_${u}`);
      continue;
    }
    const shed = await req(`/api/sheds/${shedId}`, { token: w.token });
    if (!shed.ok) report.fail.push(`worker_shed_${u}:${shed.status}`);
    else report.pass.push(`worker_shed_${u}`);

    const daily = await req(
      `/api/daily-records?shedId=${encodeURIComponent(shedId)}`,
      { token: w.token },
    );
    if (!daily.ok) report.fail.push(`worker_daily_${u}`);
    else {
      const rows = Array.isArray(daily.json?.data)
        ? daily.json.data
        : daily.json?.data?.records || [];
      report.pass.push(`worker_daily_${u}_${rows.length}`);
    }

    // Worker should NOT access admin-only create batch
    const forbidden = await req("/api/batches", {
      method: "POST",
      token: w.token,
      body: {
        batchNumber: "HACK",
        shedId,
        chicksPlaced: 100,
        placementDate: "2026-01-01",
        expectedCloseDate: "2026-02-01",
        supplier: "x",
        breed: "Cobb 500",
        chickRate: 1,
      },
    });
    if (forbidden.status === 403 || forbidden.status === 401) {
      report.pass.push(`rbac_block_batch_${u}`);
    } else if (forbidden.ok) {
      report.fail.push(`rbac_leak_batch_${u}`);
    } else {
      report.warn.push(`rbac_batch_${u}_${forbidden.status}`);
    }
  }

  // Cross-check: admin sees expenses for shed1 batch
  const s1 = report.sheds.find((s) => s.name === "Shed 1" || s.id === "shed_001");
  if (s1?.batchId) {
    const e = await req(
      `/api/expenses?batchId=${encodeURIComponent(s1.batchId)}`,
      { token: admin.token },
    );
    const n = (e.json?.data || []).length;
    if (n > 0) report.pass.push(`admin_sees_shed1_expenses_${n}`);
    else report.fail.push("admin_missing_shed1_expenses");
  }

  console.log("\n===== FULL FARM E2E REPORT =====");
  console.log(JSON.stringify({ sheds: report.sheds, pass: report.pass.length, fail: report.fail, warn: report.warn }, null, 2));
  if (report.fail.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
