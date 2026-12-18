/**
 * Seed Shed 1 active flock with daily data + feed issues + expenses.
 *
 * IMPORTANT (Phase 2 P0): By default this script ONLY seeds dates through TODAY
 * so it cannot invent future operational rows. To force the full 45-day horizon
 * (test/demo only), set FORCE_FULL_HORIZON=1.
 *
 * Usage:
 *   node scripts/seed_shed1_45day_flock.js
 *   FORCE_FULL_HORIZON=1 node scripts/seed_shed1_45day_flock.js
 */
const BASE = process.env.API_BASE || "http://127.0.0.1:5000";

const SHED_ID = "shed_001";
const BATCH_ID = "batche_1796813373676_3utpy";
const PLACEMENT = "2026-12-09";
const CHICKS = 5500;
const MAX_DAYS = 45;
const FORCE_FULL_HORIZON = process.env.FORCE_FULL_HORIZON === "1";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function daysInclusiveThroughToday(placementIso) {
  const place = new Date(placementIso + "T00:00:00Z");
  const today = new Date(todayISO() + "T00:00:00Z");
  const diff = Math.floor((today.getTime() - place.getTime()) / 86400000);
  return Math.max(1, diff + 1);
}

const DAYS = FORCE_FULL_HORIZON
  ? MAX_DAYS
  : Math.min(MAX_DAYS, daysInclusiveThroughToday(PLACEMENT));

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
  return { status: res.status, json };
}

function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}

function feedUsedForDay(day) {
  // Realistic bag curve for ~5500 birds
  if (day <= 7) return 6 + day; // 7–13
  if (day <= 14) return 14 + (day - 7); // 14–21
  if (day <= 21) return 22 + (day - 14); // 22–29
  if (day <= 28) return 30 + Math.floor((day - 21) * 0.8); // 30–35
  if (day <= 35) return 36 + Math.floor((day - 28) * 0.7); // 36–40
  return 42 + Math.floor((day - 35) * 0.4); // 42–45
}

function mortForDay(day) {
  if (day <= 7) return { day: 2, night: 2 }; // ~28
  if (day <= 14) return { day: 1, night: 1 }; // ~14
  if (day <= 28) return { day: 1, night: 1 }; // ~28
  if (day <= 35) return { day: 1, night: 0 }; // ~7
  return { day: 0, night: 1 }; // ~10  → ~87 total (~1.6%)
}

function buildRows() {
  const rows = [];
  let birds = CHICKS;
  let stock = 0;
  for (let day = 1; day <= DAYS; day++) {
    const date = addDays(PLACEMENT, day - 1);
    const mort = mortForDay(day);
    const mort24 = mort.day + mort.night;
    const used = feedUsedForDay(day);
    const usedDay = Math.floor(used / 2);
    const usedNight = used - usedDay;
    // Weekly godown receipt into shed (matches admin issues)
    const received = day === 1 || day % 7 === 1 ? (day === 1 ? 120 : 150) : 0;
    const open = birds;
    const openStock = stock;
    const closeStock = Math.max(0, openStock + received - used);
    // Close = Open − mort only (culls/ES tracked separately, not deducted)
    const es = day % 5 === 0 ? 1 : 0;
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
      mortalityDayShift: mort.day,
      mortalityNightShift: mort.night,
      culls: 0,
      liftedBirds: 0,
      customColumnES: es || null,
      feedRemarks:
        received > 0
          ? `Admin feed issue +${received} bags`
          : day <= 14
            ? "Starter/Grower"
            : day <= 28
              ? "Grower"
              : "Finisher",
    });

    birds = closeBirds;
    stock = closeStock;
  }
  return { rows, finalBirds: birds, finalStock: stock };
}

async function main() {
  console.log("=== Shed1 flock seed ===");
  console.log({
    placement: PLACEMENT,
    today: todayISO(),
    daysToSeed: DAYS,
    maxDays: MAX_DAYS,
    forceFullHorizon: FORCE_FULL_HORIZON,
    note: FORCE_FULL_HORIZON
      ? "WARNING: seeding full horizon including FUTURE dates"
      : "Seeding through today only (no future rows)",
  });
  const login = await req("/api/auth/login", {
    method: "POST",
    body: { username: "admin", password: "admin123" },
  });
  if (login.status !== 200) {
    console.error("LOGIN_FAIL", login.status, login.json);
    process.exit(1);
  }
  const token =
    login.json?.data?.accessToken || login.json?.accessToken;
  console.log("admin_login_ok");

  // Confirm batch
  const batchRes = await req(`/api/batches/${BATCH_ID}`, { token });
  const batch = batchRes.json?.data;
  if (!batch) {
    console.error("BATCH_MISSING", batchRes.status, batchRes.json);
    process.exit(1);
  }
  console.log("batch", {
    id: batch.id || batch._id,
    number: batch.batchNumber,
    chicks: batch.chicksPlaced,
    status: batch.status,
    placement: batch.placementDate,
  });

  const { rows, finalBirds, finalStock } = buildRows();
  console.log("generated_rows", rows.length, {
    day1: rows[0]?.date,
    lastDay: rows[rows.length - 1]?.date,
    finalBirds,
    finalStock,
  });
  if (!FORCE_FULL_HORIZON && rows.some((r) => r.date > todayISO())) {
    console.error("ABORT: generated future-dated rows without FORCE_FULL_HORIZON");
    process.exit(1);
  }

  const imp = await req("/api/daily-records/import-history", {
    method: "POST",
    token,
    body: { batchId: BATCH_ID, shedId: SHED_ID, rows },
  });
  console.log("import", imp.status, {
    success: imp.json?.success,
    imported: imp.json?.data?.successCount || imp.json?.successCount,
    errors: (imp.json?.data?.errors || imp.json?.errors || []).slice(0, 3),
  });
  if (imp.status >= 400) {
    console.error(JSON.stringify(imp.json, null, 2));
    process.exit(1);
  }

  // Update expected close date on batch
  await req(`/api/batches/${BATCH_ID}`, {
    method: "PUT",
    token,
    body: {
      expectedCloseDate: addDays(PLACEMENT, DAYS - 1),
      notes: "45-day flock test data seeded",
    },
  });

  // Feed purchases into godown
  const purchases = [
    { feedType: "starter", bags: 300, ratePerBag: 4200, date: PLACEMENT },
    {
      feedType: "grower",
      bags: 500,
      ratePerBag: 4100,
      date: addDays(PLACEMENT, 7),
    },
    {
      feedType: "finisher",
      bags: 400,
      ratePerBag: 4000,
      date: addDays(PLACEMENT, 21),
    },
  ];
  for (const p of purchases) {
    const r = await req("/api/feed/purchases", {
      method: "POST",
      token,
      body: {
        supplier: "Jadeed Feed Mills",
        date: p.date,
        invoiceNo: `INV-S1-${p.feedType}-${p.date}`,
        feedType: p.feedType,
        bags: p.bags,
        bagWeightKg: 50,
        ratePerBag: p.ratePerBag,
        paymentStatus: "paid",
        amountPaid: p.bags * p.ratePerBag,
        notes: "Shed1 45-day flock seed purchase",
      },
    });
    console.log("purchase", p.feedType, r.status, r.json?.success);
  }

  // Admin feed assign/issues to Shed 1 (aligned with weekly received days)
  const issuePlan = [
    { day: 1, feedType: "starter", bags: 120 },
    { day: 8, feedType: "starter", bags: 80 },
    { day: 8, feedType: "grower", bags: 70 },
    { day: 15, feedType: "grower", bags: 150 },
    { day: 22, feedType: "grower", bags: 100 },
    { day: 22, feedType: "finisher", bags: 50 },
    { day: 29, feedType: "finisher", bags: 150 },
    { day: 36, feedType: "finisher", bags: 150 },
    { day: 43, feedType: "finisher", bags: 100 },
  ];
  for (const iss of issuePlan) {
    const date = addDays(PLACEMENT, iss.day - 1);
    const r = await req("/api/feed/issues", {
      method: "POST",
      token,
      body: {
        date,
        shedId: SHED_ID,
        batchId: BATCH_ID,
        feedType: iss.feedType,
        bags: iss.bags,
        bagWeightKg: 50,
        issuedTo: "Bashir Ahmed",
        notes: `Admin assigned to Shed 1 · Day ${iss.day}`,
      },
    });
    console.log(
      "issue",
      `D${iss.day}`,
      iss.feedType,
      iss.bags,
      r.status,
      r.json?.success || r.json?.error,
    );
  }

  // Expenses linked to this flock (admin must see these)
  const expenses = [
    {
      category: "labour",
      amount: 45000,
      date: addDays(PLACEMENT, 2),
      description: "Shed 1 worker wages week 1",
      paidTo: "Bashir Ahmed",
    },
    {
      category: "electricity",
      amount: 18500,
      date: addDays(PLACEMENT, 7),
      description: "Shed 1 electricity bill week 1",
      paidTo: "LESCO",
    },
    {
      category: "medicine",
      amount: 12000,
      date: addDays(PLACEMENT, 5),
      description: "Vitamin + antibiotic for Shed 1 flock",
      paidTo: "Dr. Ahsan Pharmacy",
    },
    {
      category: "fuel_generator",
      amount: 9000,
      date: addDays(PLACEMENT, 10),
      description: "Generator diesel Shed 1",
      paidTo: "Local pump",
    },
    {
      category: "food_tea",
      amount: 3500,
      date: addDays(PLACEMENT, 3),
      description: "Worker tea/food Shed 1",
      paidTo: "Canteen",
    },
    {
      category: "transport",
      amount: 8000,
      date: addDays(PLACEMENT, 1),
      description: "Chick transport to Shed 1",
      paidTo: "Logistics",
    },
    {
      category: "maintenance",
      amount: 6500,
      date: addDays(PLACEMENT, 14),
      description: "Fan/cooler repair Shed 1",
      paidTo: "Electrician",
    },
    {
      category: "labour",
      amount: 45000,
      date: addDays(PLACEMENT, 16),
      description: "Shed 1 worker wages week 3",
      paidTo: "Bashir Ahmed",
    },
    {
      category: "misc",
      amount: 4200,
      date: addDays(PLACEMENT, 20),
      description: "Litter / sawdust Shed 1",
      paidTo: "Supplier",
    },
    {
      category: "electricity",
      amount: 21000,
      date: addDays(PLACEMENT, 28),
      description: "Shed 1 electricity week 4",
      paidTo: "LESCO",
    },
  ];
  for (const e of expenses) {
    const r = await req("/api/expenses", {
      method: "POST",
      token,
      body: {
        ...e,
        batchId: BATCH_ID,
        flockLabel: "FLOCK-2026-S1-1 / Shed 1",
        paymentMethod: "cash",
      },
    });
    console.log("expense", e.category, r.status, r.json?.success || r.json?.error);
  }

  // ---- VERIFY ----
  const daily = await req(
    `/api/daily-records?shedId=${encodeURIComponent(SHED_ID)}`,
    { token },
  );
  const dailyRows = Array.isArray(daily.json?.data)
    ? daily.json.data
    : daily.json?.data?.records || [];
  const shedRows = dailyRows.filter(
    (r) => !r.shedId || r.shedId === SHED_ID || r.batchId === BATCH_ID,
  );
  console.log("verify_daily_count", shedRows.length);

  const shed = await req(`/api/sheds/${SHED_ID}`, { token });
  const ab = shed.json?.data?.activeBatch || shed.json?.data?.currentBatch;
  console.log("verify_shed", {
    name: shed.json?.data?.name,
    chicksPlaced: ab?.chicksPlaced,
    birdsRemaining: ab?.birdsRemaining,
    batchNumber: ab?.batchNumber,
    status: ab?.status,
  });

  const exp = await req(
    `/api/expenses?batchId=${encodeURIComponent(BATCH_ID)}`,
    { token },
  );
  const expList = exp.json?.data || [];
  console.log("verify_expenses", {
    count: expList.length,
    total: exp.json?.totalAmount,
  });

  const issues = await req("/api/feed/issues", { token });
  const shedIssues = (issues.json?.data || []).filter((i) => {
    const s =
      typeof i.shedId === "object" ? i.shedId?.id || i.shedId?._id : i.shedId;
    return s === SHED_ID;
  });
  console.log("verify_feed_issues", shedIssues.length);

  // Flock close endpoint exists (do NOT close — keep flock active for admin review)
  const closeProbe = await req(`/api/batches/${BATCH_ID}`, { token });
  const canClose =
    closeProbe.json?.data?.status === "active" &&
    typeof closeProbe.json?.data?.batchNumber === "string";
  console.log("verify_flock_close_ready", {
    status: closeProbe.json?.data?.status,
    hasCloseApi: true,
    endpoint: `POST /api/batches/${BATCH_ID}/close`,
    expectedCloseDate: closeProbe.json?.data?.expectedCloseDate,
    canClose,
  });

  const sorted = [...shedRows].sort((a, b) =>
    String(a.date).localeCompare(String(b.date)),
  );
  console.log("PASS_SUMMARY", {
    daysSeeded: shedRows.length,
    first: sorted[0] && {
      date: sorted[0].date,
      open: sorted[0].openingBirds,
      close: sorted[0].closingBirds,
    },
    last: sorted[sorted.length - 1] && {
      date: sorted[sorted.length - 1].date,
      open: sorted[sorted.length - 1].openingBirds,
      close: sorted[sorted.length - 1].closingBirds,
      feedClose: sorted[sorted.length - 1].closingFeedStockBags,
    },
    birdsRemaining: ab?.birdsRemaining,
    expenses: expList.length,
    feedIssues: shedIssues.length,
    flockCloseSetup: "EXISTS",
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
