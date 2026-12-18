const BASE = process.env.API_BASE || "http://127.0.0.1:5000";

async function req(path, { method = "GET", token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function tryLogin(username, passwords) {
  for (const password of passwords) {
    const r = await req("/api/auth/login", {
      method: "POST",
      body: { username, password },
    });
    if (r.json?.data?.accessToken) {
      return { ...r, passwordUsed: password };
    }
  }
  return null;
}

(async () => {
  const admin = await tryLogin("admin", ["admin123", "Admin123", "password"]);
  const worker = await tryLogin("worker1", [
    "worker123",
    "Worker123",
    "123456",
    "password",
  ]);
  console.log("ADMIN_LOGIN", !!admin, admin?.passwordUsed);
  console.log("WORKER_LOGIN", !!worker, worker?.passwordUsed);

  const bad = await req("/api/auth/login", {
    method: "POST",
    body: { username: "admin", password: "wrong-password-xyz" },
  });
  console.log("BAD_LOGIN", bad.status, bad.json?.error || bad.json?.success);

  if (!admin) return;
  const at = admin.json.data.accessToken;
  const sheds = await req("/api/sheds", { token: at });
  const s1 = (sheds.json.data || []).find(
    (s) =>
      String(s.name || "").includes("1") ||
      s.shedNumber === 1 ||
      s.shedNumber === "1",
  );
  console.log(
    "S1_SUMMARY",
    s1 && {
      name: s1.name,
      birds: s1.currentBatch?.birdsRemaining,
      day: s1.currentBatch?.ageInDays,
      placed: s1.currentBatch?.chicksPlaced,
      batch: s1.currentBatch?.batchNumber,
    },
  );

  if (!worker) return;
  const wt = worker.json.data.accessToken;
  for (const [label, path] of [
    ["EXPENSES", "/api/expenses"],
    ["SALES", "/api/sales"],
    ["DASH", "/api/dashboard"],
    ["REPORTS", "/api/reports/sheds"],
  ]) {
    const r = await req(path, { token: wt });
    console.log("RBAC_WORKER_" + label, r.status, r.json?.error || "ok");
  }

  if (s1) {
    const sid = s1.id || s1._id;
    const shedW = await req("/api/sheds/" + sid, { token: wt });
    const ab = shedW.json?.data?.activeBatch || shedW.json?.data?.currentBatch;
    console.log("WORKER_S1", shedW.status, {
      birds: ab?.birdsRemaining,
      day: ab?.ageInDays,
      placed: ab?.chicksPlaced,
    });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
