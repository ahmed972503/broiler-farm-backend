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

function buildRows(placement, chicks, days) {
  const rows = [];
  let birds = chicks;
  let stock = 0;
  for (let day = 1; day <= days; day++) {
    const date = addDays(placement, day - 1);
    const mortDay = day <= 7 ? 2 : 1;
    const mortNight = day <= 10 ? 1 : 0;
    const mort24 = mortDay + mortNight;
    const used = 8 + Math.floor(day * 0.8);
    const usedDay = Math.floor(used / 2);
    const usedNight = used - usedDay;
    const received = day === 1 || day % 7 === 1 ? 100 : 0;
    const closeStock = Math.max(0, stock + received - used);
    rows.push({
      date,
      dayNumber: day,
      openingFeedStockBags: stock,
      feedUsedDayShiftBags: usedDay,
      feedUsedNightShiftBags: usedNight,
      feedReceivedBags: received,
      feedTransferredOutBags: 0,
      closingFeedStockBags: closeStock,
      openingBirds: birds,
      mortalityDayShift: mortDay,
      mortalityNightShift: mortNight,
      culls: 0,
      liftedBirds: 0,
      customColumnES: null,
      feedRemarks: received ? `+${received}` : "-",
    });
    birds = Math.max(0, birds - mort24);
    stock = closeStock;
  }
  return rows;
}

async function main() {
  const login = await req("/api/auth/login", {
    method: "POST",
    body: { username: "admin", password: "admin123" },
  });
  const token = login.json.data.accessToken;
  const users = await req("/api/auth/users", { token });
  const worker5 = (users.json.data || []).find((u) => u.username === "worker5");
  if (!worker5) {
    console.error("worker5 missing");
    process.exit(1);
  }
  const worker5Id = worker5.id || worker5._id;

  // Create Shed 5 if missing
  const sheds = await req("/api/sheds", { token });
  let shed5 = (sheds.json.data || []).find((s) => s.shedNumber === 5);
  if (!shed5) {
    const created = await req("/api/sheds", {
      method: "POST",
      token,
      body: {
        name: "Shed 5",
        shedNumber: 5,
        capacity: 8000,
        status: "empty",
        assignedWorkerId: worker5Id,
        notes: "Created for worker5 E2E coverage",
      },
    });
    console.log("create_shed5", created.status, created.json?.success || created.json?.error);
    shed5 = created.json?.data;
  }
  const shedId = shed5.id || shed5._id;

  // Assign worker5
  const updUser = await req(`/api/auth/users/${worker5Id}`, {
    method: "PUT",
    token,
    body: { assignedShedId: shedId },
  });
  console.log("assign_worker5", updUser.status, updUser.json?.success);

  // Also set shed.assignedWorkerId
  await req(`/api/sheds/${shedId}`, {
    method: "PUT",
    token,
    body: { assignedWorkerId: worker5Id, status: "active" },
  });

  // Create flock if none
  const detail = await req(`/api/sheds/${shedId}`, { token });
  let batch =
    detail.json?.data?.activeBatch || detail.json?.data?.currentBatch;
  let batchId = batch?.id || batch?._id || detail.json?.data?.currentBatchId;
  const placement = "2026-12-01";
  const chicks = 8000;
  if (!batchId) {
    const b = await req("/api/batches", {
      method: "POST",
      token,
      body: {
        batchNumber: "FLOCK-2026-S5-5",
        shedId,
        chicksPlaced: chicks,
        placementDate: placement,
        expectedCloseDate: addDays(placement, 44),
        supplier: "Jadeed Chicks",
        breed: "Cobb 500",
        chickRate: 100,
      },
    });
    console.log("create_batch", b.status, b.json?.success || b.json?.error);
    batchId = b.json?.data?.id || b.json?.data?._id;
  }

  const rows = buildRows(placement, chicks, 35);
  const imp = await req("/api/daily-records/import-history", {
    method: "POST",
    token,
    body: { batchId, shedId, rows },
  });
  console.log("import35", imp.status, imp.json?.success);

  // expenses
  for (const e of [
    {
      category: "labour",
      amount: 25000,
      date: addDays(placement, 2),
      description: "Shed 5 labour",
    },
    {
      category: "electricity",
      amount: 12000,
      date: addDays(placement, 7),
      description: "Shed 5 electricity",
    },
  ]) {
    await req("/api/expenses", {
      method: "POST",
      token,
      body: {
        ...e,
        batchId,
        flockLabel: "FLOCK-2026-S5-5",
        paymentMethod: "cash",
        paidTo: "E2E",
      },
    });
  }

  // verify worker5 login
  const wlogin = await req("/api/auth/login", {
    method: "POST",
    body: { username: "worker5", password: "worker123" },
  });
  const wUser = wlogin.json?.data?.user;
  console.log("worker5_login", {
    ok: wlogin.status === 200,
    shed: wUser?.assignedShedId || wUser?.assigned_shed_id,
  });

  const shedCheck = await req(`/api/sheds/${shedId}`, {
    token: wlogin.json.data.accessToken,
  });
  const ab =
    shedCheck.json?.data?.activeBatch || shedCheck.json?.data?.currentBatch;
  console.log("DONE", {
    shedId,
    batchId,
    chicksPlaced: ab?.chicksPlaced,
    birdsRemaining: ab?.birdsRemaining,
    batchNumber: ab?.batchNumber,
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
