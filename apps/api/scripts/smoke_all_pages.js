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

async function main() {
  const fail = [];
  const pass = [];

  const adminLogin = await req("/api/auth/login", {
    method: "POST",
    body: { username: "admin", password: "admin123" },
  });
  if (!adminLogin.ok) {
    console.error("admin login fail");
    process.exit(1);
  }
  const token = adminLogin.json.data.accessToken;

  const adminPaths = [
    "/api/dashboard",
    "/api/sheds",
    "/api/batches",
    "/api/daily-records",
    "/api/feed/stock",
    "/api/feed/purchases",
    "/api/feed/issues",
    "/api/feed/reconciliation",
    "/api/expenses",
    "/api/sales",
    "/api/staff",
    "/api/staff/wages",
    "/api/alerts",
    "/api/auth/users",
    "/api/inventory",
    "/api/settings",
    "/api/sheets/kharcha",
    "/api/sheets/flocks",
    "/api/sheets/flock-pnl",
    "/api/sheets/buyers",
    "/api/sheets/shed-feed-stock",
    "/api/sheets/feed-receive",
    "/api/sheets/feed-out",
    "/api/sheets/medicine-receive",
    "/api/sheets/medicine-out",
    "/api/sheets/medicine-stock",
    "/api/reports/sheds",
    "/api/weights",
    "/api/vaccinations/tasks",
    "/api/vaccinations/templates",
  ];

  for (const p of adminPaths) {
    const r = await req(p, { token });
    if (r.ok) pass.push(p);
    else fail.push(`${p} -> ${r.status} ${r.json?.error || ""}`);
  }

  const sheds = (await req("/api/sheds", { token })).json.data || [];
  for (const s of sheds) {
    const id = s.id || s._id;
    const r = await req(`/api/sheds/${id}`, { token });
    if (!r.ok) fail.push(`shed_detail_${s.name}`);
    else {
      const ab = r.json.data?.activeBatch;
      if (!ab) fail.push(`no_active_batch_${s.name}`);
      else pass.push(`shed_ok_${s.name}_birds_${ab.birdsRemaining}`);
    }
  }

  const workers = [
    "worker1",
    "worker2",
    "worker3",
    "worker4",
    "worker5",
    "worker6",
  ];
  for (const u of workers) {
    const w = await req("/api/auth/login", {
      method: "POST",
      body: { username: u, password: "worker123" },
    });
    if (!w.ok) {
      fail.push(`login_${u}`);
      continue;
    }
    pass.push(`login_${u}`);
    const user = w.json.data.user;
    const shedId = user.assignedShedId?.id || user.assignedShedId;
    if (!shedId) {
      fail.push(`no_shed_${u}`);
      continue;
    }
    const wt = w.json.data.accessToken;
    const shed = await req(`/api/sheds/${shedId}`, { token: wt });
    const daily = await req(
      `/api/daily-records?shedId=${encodeURIComponent(shedId)}`,
      { token: wt },
    );
    const rows = Array.isArray(daily.json?.data)
      ? daily.json.data
      : daily.json?.data?.records || [];
    if (!shed.ok) fail.push(`shed_access_${u}`);
    else pass.push(`shed_access_${u}`);
    if (rows.length < 1) fail.push(`no_daily_${u}`);
    else pass.push(`daily_${u}_${rows.length}`);
  }

  // Flock close route
  const batch = ((await req("/api/batches", { token })).json.data || [])[0];
  if (batch) {
    const bid = batch.id || batch._id;
    const close = await req(`/api/batches/${bid}/close`, {
      method: "POST",
      token,
      body: {},
    });
    if (close.status === 404) fail.push("close_route_404");
    else pass.push(`close_route_${close.status}`);
  }

  console.log(
    JSON.stringify(
      {
        pass: pass.length,
        fail,
        sheds: sheds.map((s) => s.name),
      },
      null,
      2,
    ),
  );
  if (fail.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
