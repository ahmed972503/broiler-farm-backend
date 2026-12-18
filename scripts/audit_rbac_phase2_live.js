/** Live evidence for Phase 2 requireShedAccess hardening (non-destructive). */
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

async function login(username, password) {
  const r = await req("/api/auth/login", {
    method: "POST",
    body: { username, password },
  });
  return r.json?.data?.accessToken;
}

(async () => {
  const admin = await login("admin", "admin123");
  const worker = await login("worker1", "worker123");
  console.log("TOKENS", { admin: !!admin, worker: !!worker });

  const sheds = await req("/api/sheds", { token: admin });
  const list = sheds.json.data || [];
  const s1 = list.find((s) => s.shedNumber === 1 || String(s.name).includes("1"));
  const s2 = list.find((s) => s.shedNumber === 2 || String(s.name).includes("2"));
  console.log("SHEDS", {
    s1: s1 && { id: s1.id || s1._id, name: s1.name },
    s2: s2 && { id: s2.id || s2._id, name: s2.name },
  });

  if (!worker || !s1 || !s2) return;

  const wOwn = await req(`/api/sheds/${s1.id || s1._id}`, { token: worker });
  const wOther = await req(`/api/sheds/${s2.id || s2._id}`, { token: worker });
  console.log("WORKER_OWN_SHED", wOwn.status);
  console.log("WORKER_OTHER_SHED", wOther.status, wOther.json?.error);

  const wWeight = await req("/api/weights", {
    method: "POST",
    token: worker,
    body: {
      date: "2026-12-17",
      ageInDays: 9,
      sampleSize: 50,
      averageWeightGrams: 300,
    },
  });
  console.log(
    "WORKER_WEIGHT_NO_SHED",
    wWeight.status,
    wWeight.json?.error || wWeight.json?.message,
  );

  const aOther = await req(`/api/sheds/${s2.id || s2._id}`, { token: admin });
  console.log("ADMIN_OTHER_SHED", aOther.status);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
