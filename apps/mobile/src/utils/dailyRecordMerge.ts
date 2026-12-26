import {
  filterFlockRecords,
  recordDateKey,
  type FlockRecordWindow,
} from "@broiler/shared";

/**
 * THE daily-record source merge, shared by Today ledger and Daily
 * Register (2026-12-26 clash: Register 4 rows / mortality 80 / close
 * 4,920 vs Today 3 days / 60 / live 4,940 for the same flock).
 *
 * Rules, identical on every screen:
 * - Server rows are the base, one per calendar day (recordDateKey,
 *   so "26-Dec-2026" and "2026-12-26" are the same entry).
 * - Only PENDING offline mutations overlay the server. The entity
 *   cache is never merged over a successful server response: cache
 *   rows keep isOffline=true forever (they are not cleared on sync),
 *   so a stale cached row used to resurrect in Daily Register while
 *   Today (server-only) had already moved on.
 * - A pending CREATE/UPDATE merges its fields over that day's server
 *   row (section saves are partial: a chooza save must not wipe feed
 *   fields, and vice versa); a pending DELETE removes the day.
 * - The result is flock-scoped with the shared filterFlockRecords
 *   window (batch/shed/placement..today) and sorted by date.
 */
export function mergeDailyRecordSources(
  serverRows: any[],
  pendingMutations: any[],
  window: FlockRecordWindow,
): any[] {
  const byDate = new Map<string, any>();
  for (const row of serverRows || []) {
    const key = recordDateKey(row?.date);
    if (!key) continue;
    const prev = byDate.get(key);
    if (!prev) {
      byDate.set(key, { ...row, date: key });
      continue;
    }
    // Duplicate calendar day on the server: keep the most complete
    // row (summarizeFlock applies the same rule to totals).
    const score = (x: any) =>
      (Number(x?.mortalityCount) || 0) +
      (Number(x?.feedUsedBags) || 0) +
      (Number(x?.feedUsedDayShiftBags) || 0) +
      (Number(x?.feedUsedNightShiftBags) || 0);
    if (score(row) > score(prev)) byDate.set(key, { ...row, date: key });
  }

  for (const item of pendingMutations || []) {
    if (item?.entityType !== "DAILY_RECORD") continue;
    const payload = item.payload || {};
    if (
      window.shedId &&
      payload.shedId &&
      String(payload.shedId) !== String(window.shedId)
    ) {
      continue;
    }
    const key = recordDateKey(payload.date);
    if (item.action === "DELETE") {
      if (key) byDate.delete(key);
      const targetId = String(payload.id || payload._id || "");
      if (targetId) {
        for (const [k, row] of byDate) {
          if (String(row?.id || row?._id || "") === targetId) byDate.delete(k);
        }
      }
      continue;
    }
    if (!key) continue;
    const existing = byDate.get(key);
    const {
      entrySection: _entrySection,
      isOffline: _isOffline,
      ...fields
    } = payload;
    byDate.set(key, {
      ...(existing || {}),
      ...fields,
      // Keep the server row identity for edit/delete; the queued
      // payload carries a synthetic daily_<date>_<shed> id.
      id: existing?.id || existing?._id || payload.id || payload._id,
      _id: existing?._id || existing?.id || payload._id || payload.id,
      date: key,
    });
  }

  return filterFlockRecords([...byDate.values()], window).sort((a, b) =>
    recordDateKey(a.date).localeCompare(recordDateKey(b.date)),
  );
}
