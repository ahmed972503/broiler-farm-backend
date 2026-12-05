# Broiler Farm — Agent Context Handoff
**Project:** Al-Barakah Farm / Poultary Farm (`d:\Poultary Farm`)  
**Stack:** Expo (mobile/web admin+worker) · Node API · Neon Postgres (JSONB via `neonModel`) · `@broiler/shared` formulas  
**Date of handoff:** 2026-12-05  
**Language with user:** Punjabi/Urdu mix (Roman) — keep replies concise in that style when talking to user.

---

## What we were building

Farm ops sheets beyond existing Sales/Feed/Daily flows — documented in `docs/REQUIREMENTS.md`.

| § | Feature | Status |
|---|---|---|
| **1** | **Buyer Cash Khata** — Excel-style party ledger (Weight×Rate = جمع/Credit, Payment = بنام/Debit, running Balance) | Done — Admin → Nayi Sheets → Buyer Cash Khata |
| **2** | Medicine Receive (In) + Medicine Out | Done — admin sheets screens |
| **3** | Feed Bags Receive + Out | Done — admin sheets screens |
| **4** | Blank daily Kharcha (kiryana/labour) flock-wise | Done — admin + **worker** tab |
| Extra | Shed-wise live feed stock | Done |
| Extra | Flock start/end + P&L | Done |
| Extra | SuperAdmin feature-flags | Idea only — not implemented |

**Reference Excel (buyer khata):** `voicenotes/WhatsApp Image 2026-12-05 at 7.06.50 AM.jpeg`  
Columns: Date | Description | Weight | Rate | Debit (بنام) | Credit (جمع) | Balance

---

## Important product decisions

1. **New screens only** — do not rewrite existing Sales / Daily / Feed UIs; sheets are parallel entry points under Admin → **Nayi Sheets**.
2. **Worker** only needs: blank kharcha + own shed feed remaining — **not** buyer khata, medicine rates, warehouse buy, flock P&L.
3. **Roz-Marra Kharcha** (old Ledger petty-cash tab in worker history) was **paused via feature flag**, not deleted:
   - Flag: `apps/mobile/src/features/flags.ts` → `ROZ_MARRA_LEDGER_ENABLED = false`
   - Code kept: `ExpenseSection`, `useExpenseState`, forms, etc.
   - Re-enable by setting flag `true`.
4. New worker blank kharcha is a **separate** bottom tab: `apps/mobile/app/(worker)/kharcha.tsx` (not the old Roz-Marra).

---

## Performance work (Neon / sheets APIs)

Problem: worker sheet GETs were **3–6s+** (`shed-feed-stock`, `flocks`, `kharcha`).

Fixes done:
- `neonModel`: SQL WHERE instead of full-table scan; batched populate; indexes async (don’t block request).
- Pool keepAlive / longer idle.
- Audit logging fire-and-forget.
- Raw SQL aggregates for shed feed stock.
- **`GET /api/sheets/worker-overview`** — one call for worker (feed + flocks + kharcha).
- Worker `kharcha.tsx` uses `worker-overview` instead of 3 sequential GETs.

Warm times ~0.5–1s; first cold Neon hit can still be multi-second (scale-to-zero).

---

## Recent UX fixes (same session)

### Admin sidebar — active tab invisible
- **Cause:** Expo pathname strips `(admin)` groups; `pathname.startsWith("/(admin)/sheets")` never matched.
- **Fix:** `stripRouteGroups` + `isNavActive` in `apps/mobile/app/(admin)/_layout.tsx`.
- Active item now **solid primary green + white text**.

### Buyer Cash Khata — hard to enter data
- Was empty: “add liftings from Sales first”.
- **Now:** inline Excel-style entry on the sheet itself:
  - **جمع Sale:** Date + Flock + Weight + Rate → Credit = Weight×Rate; POST `/api/sales`
  - **بنام Payment:** Amount + notes (e.g. Paid Online); POST `/api/sales/payment`
  - **+ Naya buyer** without leaving the screen
- File: `apps/mobile/app/(admin)/sheets/buyer-khata.tsx`
- API helpers: `buildBuyerKhataRows` in `@broiler/shared`; `GET /api/sheets/buyers`, `GET /api/sheets/buyer-khata/:buyerName`

### Bug: “Flock select karo” even when flock shown
- UI showed flock label but validation required `selectedFlock.shedId` which was sometimes missing (stale list / cache).
- **Fix:** resolve `shedId` from flock list or fallback `GET /api/batches/:id` before POST sale.
- `GET /api/sheets/flocks` also returns `shedId` now.

---

## Key file map

| Area | Path |
|---|---|
| Requirements | `docs/REQUIREMENTS.md` |
| Feature flags | `apps/mobile/src/features/flags.ts` |
| Admin nav | `apps/mobile/app/(admin)/_layout.tsx` |
| Sheets hub | `apps/mobile/app/(admin)/sheets/index.tsx` |
| Buyer khata UI | `apps/mobile/app/(admin)/sheets/buyer-khata.tsx` |
| Worker kharcha | `apps/mobile/app/(worker)/kharcha.tsx` |
| Sheets API | `apps/api/src/controllers/sheetsController.ts` |
| Sheets routes | `apps/api/src/routes/sheets.routes.ts` |
| Neon model | `apps/api/src/config/neonModel.ts` |
| Shared formulas | `packages/shared/src/formulas/index.ts` |
| Old Roz-Marra UI (gated) | `apps/mobile/src/components/worker/history/sections/ExpenseSection.tsx` |
| Worker Ledger | `apps/mobile/app/(worker)/history.tsx` |

### Useful API routes (`/api/sheets/...`)
- `GET/POST /kharcha`, `GET /flocks`, `GET /shed-feed-stock`
- `GET /worker-overview` (worker bundle)
- `GET /buyers`, `GET /buyer-khata/:buyerName`
- medicine-receive/out, feed-receive/out, flock-pnl (admin)

Sales still: `POST /api/sales`, `POST /api/sales/payment`

---

## Run / verify

- API: `npm start` (repo root) → typically `http://localhost:5000`
- Default admin: `admin` / `admin123` · worker: `worker1` / `worker123`
- Admin sheets: sidebar **Nayi Sheets**
- Worker: bottom tab **Expense/Kharcha** (new blank kharcha)

---

## What NOT to do / open notes

- Don’t delete Roz-Marra code — only toggle `ROZ_MARRA_LEDGER_ENABLED`.
- Don’t merge buyer cash khata into feed party ledger (different feature).
- Sale from khata still needs a real **batchId + shedId** (flock picker); Excel sheet didn’t show flock but DB schema requires it.
- Sale create uses a default `averageWeightKg: 2.0` for bird-count helper when Excel only has Weight×Rate — may want a cleaner optional birds field later.
- SuperAdmin feature flags for enabling sheets modules: specified as idea only.
- Neon cold starts still cause occasional slow first request.

---

## Suggested next work (if continuing)

1. Smoke-test Buyer Khata: new buyer → جمع row → بنام payment → balance matches Excel math.
2. Confirm admin sidebar active state on every route.
3. Optional: allow sale/khata entry without flock if product wants pure cash ledger (would need schema/API change).
4. Optional: seed/demo buyer rows so empty state isn’t confusing.
5. Worker overview latency: further SQL consolidation if cold starts remain painful.

---

## One-liner for the next agent

> We’re finishing **Admin “Nayi Sheets”** (buyer Excel khata, medicine/feed in-out, blank kharcha, shed feed, flock P&L) + **worker kharcha tab**, with Neon perf fixes and Roz-Marra **feature-flagged off**; latest fixes were **sidebar active state** and **Buyer Khata inline entry** (incl. shedId resolve bug on save).
