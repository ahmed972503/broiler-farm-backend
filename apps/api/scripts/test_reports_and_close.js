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

  const login = await req("/api/auth/login", {
    method: "POST",
    body: { username: "admin", password: "admin123" },
  });
  const token = login.json.data.accessToken;

  const batches = (await req("/api/batches", { token })).json.data || [];
  const shed1 = batches.find((b) => b.batchNumber === "FLOCK-2026-S1-1");
  const shed5 = batches.find((b) => b.batchNumber === "FLOCK-2026-S5-5");
  const active = batches.filter((b) => b.status === "active");
  console.log(
    "batches",
    batches.map((b) => ({
      n: b.batchNumber,
      status: b.status,
      chicks: b.chicksPlaced,
      rate: b.chickRate,
      cost: b.initialCost,
      id: b.id || b._id,
    })),
  );

  const bid = shed1?.id || shed1?._id || active[0]?.id || active[0]?._id;
  if (!bid) {
    console.error("no batch");
    process.exit(1);
  }

  // --- Reports ---
  const checks = [
    [`/api/reports/weekly-summary/${bid}`, "weekly"],
    [`/api/reports/daily-register/${bid}`, "daily"],
    [`/api/reports/batch/${bid}`, "batch_pnl"],
    [`/api/reports/feed-party-ledger`, "party_ledger"],
    [`/api/reports/sheds`, "sheds"],
    [`/api/reports/feed`, "feed"],
    [`/api/reports/expenses`, "expenses"],
    [`/api/reports/sales`, "sales"],
    [`/api/reports/wages`, "wages"],
  ];

  for (const [path, name] of checks) {
    const r = await req(path, { token });
    if (!r.ok) {
      fail.push(`${name}:${r.status}:${r.json?.error || ""}`);
      continue;
    }
    pass.push(name);
    if (name === "weekly") {
      const weeks = r.json.data?.weeks || [];
      console.log("weekly", {
        batch: r.json.data?.batch?.batchNumber,
        weeks: weeks.length,
        w1: weeks[0],
      });
      if (!weeks.length) fail.push("weekly_empty");
    }
    if (name === "daily") {
      const rows = r.json.data?.rows || [];
      console.log("daily", {
        batch: r.json.data?.batchNumber,
        chicks: r.json.data?.chicksPlaced,
        chickCost: r.json.data?.chickCost,
        rows: rows.length,
        first: rows[0],
        last: rows[rows.length - 1],
      });
      if (rows.length < 30) fail.push(`daily_rows_${rows.length}`);
      if (!r.json.data?.chickCost && r.json.data?.chickCost !== 0) {
        fail.push("daily_missing_chick_cost");
      }
    }
    if (name === "batch_pnl") {
      const m = r.json.data?.metrics || {};
      const b = r.json.data?.batch || {};
      console.log("batch_cost_record", {
        flock: b.batchNumber,
        chicks: b.chicksPlaced,
        rate: b.chickRate,
        chickCost: m.chickCost || b.initialCost,
        expenses: m.totalBatchCost,
        sales: m.totalSalesRevenue,
        profit: m.netProfit,
        expenseRows: (r.json.data?.expenses || []).length,
      });
      if (!(m.chickCost > 0 || b.initialCost > 0)) fail.push("no_chick_cost");
    }
    if (name === "party_ledger") {
      const ledger = r.json.data?.ledger || r.json.data || [];
      console.log("party_ledger_len", Array.isArray(ledger) ? ledger.length : "bad");
    }
    if (name === "sheds") {
      console.log(
        "shed_compare",
        (r.json.data || []).map((s) => ({
          shed: s.shedName,
          flock: s.batchNumber,
          placed: s.chicksPlaced,
          live: s.birdsRemaining,
        })),
      );
    }
  }

  // --- Close Shed 5 flock ---
  const closeId = shed5?.id || shed5?._id;
  if (!closeId) {
    fail.push("shed5_missing");
  } else if (shed5.status === "closed") {
    pass.push("shed5_already_closed");
    console.log("shed5_closeSummary", shed5.closeSummary);
  } else {
    const closedAt = "2027-01-04";
    const close = await req(`/api/batches/${closeId}/close`, {
      method: "POST",
      token,
      body: {
        closedAt,
        finalMortalityAdjustment: 0,
        finalCullsAdjustment: 0,
        notes: "E2E harvest test — Shed 5 flock closed after 35 days",
      },
    });
    console.log("close_result", close.status, close.json?.success, close.json?.error);
    if (!close.ok) {
      fail.push(`close_fail:${close.json?.error || close.status}`);
    } else {
      pass.push("close_ok");
      const summary = close.json.data?.closeSummary || close.json.data?.data?.closeSummary;
      console.log("close_summary", summary);
      if (!summary) fail.push("close_summary_missing");
      else {
        if (summary.birdsPlaced !== 8000) fail.push("close_placed_mismatch");
        if (!(summary.totalChickCost > 0)) fail.push("close_chick_cost_missing");
        if (!(summary.finalAgeDays >= 30)) fail.push("close_age_low");
        pass.push("close_summary_ok");
      }

      // Shed should be cleaning / no active batch
      const shed = await req(`/api/sheds/${shed5.shedId?.id || shed5.shedId || "shed_005_1797324614844"}`, {
        token,
      });
      const ab = shed.json.data?.activeBatch || shed.json.data?.currentBatch;
      console.log("shed5_after_close", {
        status: shed.json.data?.status,
        currentBatchId: shed.json.data?.currentBatchId,
        activeBatch: ab?.batchNumber || null,
      });
      if (shed.json.data?.status !== "cleaning" && ab) {
        // soft warn — some paths keep batch until cleared
        console.log("warn_shed_status", shed.json.data?.status);
      } else {
        pass.push("shed_cleaning_or_cleared");
      }

      // Batch report after close should still work + show closed
      const after = await req(`/api/batches/${closeId}`, { token });
      console.log("batch_after", {
        status: after.json.data?.status,
        closedAt: after.json.data?.closedAt,
        hasSummary: !!after.json.data?.closeSummary,
      });
      if (after.json.data?.status !== "closed") fail.push("batch_not_closed");
      else pass.push("batch_closed_persisted");

      // Closed flock still in P&L report
      const pnl = await req(`/api/reports/batch/${closeId}`, { token });
      console.log("pnl_after_close", {
        status: pnl.json.data?.batch?.status,
        chickCost: pnl.json.data?.metrics?.chickCost,
        cost: pnl.json.data?.metrics?.totalBatchCost,
      });
      if (!pnl.ok) fail.push("pnl_after_close");
      else pass.push("pnl_after_close_ok");
    }
  }

  console.log("\n===== REPORTS + CLOSE REPORT =====");
  console.log(JSON.stringify({ pass, fail }, null, 2));
  if (fail.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
