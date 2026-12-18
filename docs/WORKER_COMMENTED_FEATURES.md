# Worker features commented out / disabled

**Date:** 2026-12-15  
**How to restore:** flip the flag to `true` in `apps/mobile/src/features/flags.ts` (code was not deleted).

---

## 1. Stock IN / Stock OUT (`WORKER_STOCK_INOUT_ENABLED = true` — restored 2026-12-15 per client)

Previously disabled; **re-enabled** so worker forms show Stock IN / Stock OUT again.

Toggle: `apps/mobile/src/features/flags.ts` → `WORKER_STOCK_INOUT_ENABLED`

Worker-side feed stock movement UI and entry flows are disabled. Source files remain in the repo.

### Worker History (`apps/mobile/app/(worker)/history.tsx`)
- **Feed Entry** header button (opens Stock IN/OUT form)
- **Stock overview cards:** TOTAL FEED IN, TOTAL FEED OUT, AVAILABLE STOCK
- **`FeedTransactionFormCard`** (add Stock IN / Stock OUT transaction)
- **Tabs:** “Stock IN” / “Stock OUT”
- **Tab bodies:** `StockInSection`, `StockOutSection`
- Default tab switched to **Daily Log** while this flag is off

### Worker Today → Feed form (`apps/mobile/src/components/worker/today/FeedFormCard.tsx`)
- **FEED STOCK IN / OUT** controls (`+ Stock IN`, `- Stock OUT`, `No Stock Movement`)
- Incoming/outgoing bags fields
- Feed brand / custom brand picker for stock movement

### Related logic still present (not deleted; unused while UI is off)
- `useFeedTransactionState` hook
- `saveHandlers.handleSaveTransaction` (FEED_TRANSFER enqueue)
- `StockInSection.tsx` / `StockOutSection.tsx` / `FeedTransactionFormCard.tsx`

Admin Feed Stock / warehouse issue flows were **not** changed.

---

## 2. Starter / Grower / Finisher bag types (`WORKER_FEED_TYPE_SELECTOR_ENABLED = false`)

### Worker Daily Entry (`apps/mobile/app/(worker)/daily-entry.tsx`)
- UI chips **starter / grower / finisher** above “Feed Used Bags” are hidden
- State still defaults to `"grower"` if a payload field is sent; workers can no longer pick a type
- **+ Stock IN** and **- Stock OUT** inputs under “Feed Stock & Movement” are hidden when `WORKER_STOCK_INOUT_ENABLED=false` (Opening Stock + Closing Stock remain)
- Save payload forces `feedReceivedBags` / `feedTransferredOutBags` to `0` while the flag is off

Admin feed type (warehouse starter/grower/finisher stock) was **not** removed.

---

## 4. Offline DB fix (web) — 2026-12-15

**Error:** `_ExpoSQLiteNext.default.NativeDatabase is not a constructor` on Save Daily Entry (web).

**Fix:** `apps/mobile/src/db/offlineStore.ts` uses **AsyncStorage** on web (and falls back if SQLite native ctor fails). Native apps still use expo-sqlite.

---

## 3. Water / Temp / Catching calculator (`WORKER_DAILY_EXTRA_FIELDS_ENABLED = false`)

Disabled 2026-12-15 on worker Daily Entry form:

- **Water Consumed**
- **Min Temp (°C)** / **Max Temp (°C)**
- Entire **Catching & Sales Calculation** block (Total Weight, Average Weight, Birds Sold formula)

Flag: `WORKER_DAILY_EXTRA_FIELDS_ENABLED` in `apps/mobile/src/features/flags.ts`  
File: `apps/mobile/app/(worker)/daily-entry.tsx`  
Payload may still send default water/temp values for API compatibility; UI is hidden.

---

## 4. Shift / Time Window (`WORKER_SHIFT_TIME_ENABLED = false`)

Disabled 2026-12-15:

- Today **Feed** / **Chooza** forms: TIME WINDOW SELECTION (Morning / Afternoon / Night / Full 24h) + START TIME / END TIME (`TimeRangeSelector`)
- Daily Entry: Day Shift / Night Shift / Full Day tabs (defaults to full day so day+night fields still show)

Flag: `WORKER_SHIFT_TIME_ENABLED`  
Files: `FeedFormCard.tsx`, `ChoozaFormCard.tsx`, `daily-entry.tsx`

---

## 5. Roz-Marra Kharcha (`ROZ_MARRA_LEDGER_ENABLED = false` — hidden again 2026-12-15)

Worker Ledger → **Roz-Marra Kharcha** tab is **commented out / gated off**.

Source kept: `ExpenseSection`, expense hooks/handlers, forms. Flip flag to `true` to restore.

Flag: `ROZ_MARRA_LEDGER_ENABLED` in `apps/mobile/src/features/flags.ts`

---

## 6. Worker Kharcha page UI (commented 2026-12-15)

File: `apps/mobile/app/(worker)/kharcha.tsx`

- **"Meri shed — feed baqi"** card — commented out
- **Flock picker** — commented out; expense always posts to shed’s **current active flock**
- Shed **capacity** commented out (admin create-shed payload + worker open-birds fallback)

---

## Register Col “E.S” (not commented — explanation)

On the paper flock register, **E.S** is a custom notebook column (farm default label). In code it is stored as `customColumnES` / `es` / `esColumnValue`.

Meaning used in this app: **kaat / discards** (birds removed that are not counted the same as normal day/night mortality) — see comment in `apps/mobile/src/components/worker/today/types.ts` (`es: // 'E.S' (Kaat / Discards)`).

Admin Settings can rename the label (`customDailyColumnLabel`); it stays out of auto formulas until assigned. It is **not** starter/grower/finisher and **not** stock in/out.
