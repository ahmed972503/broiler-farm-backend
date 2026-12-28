import type { FlockRecordWindow } from "@broiler/shared";
import { apiFetch } from "../api/client";
import { OfflineStore } from "../db/offlineStore";
import { mergeDailyRecordSources } from "./dailyRecordMerge";
import { annotateRow, classifyLegacyRow, offlineWarning } from "../db/cacheReconciliation";

/**
 * Load THE flock daily records for a shed: server rows for the shed
 * overlaid with pending offline mutations, flock-scoped. Today
 * ledger and Daily Register both call this so they can never show
 * different rows/totals for the same flock again. The offline entity
 * cache is only a base when the server cannot be reached at all.
 */
export async function loadFlockDailyRecords(
  shedId: string,
  window: FlockRecordWindow,
): Promise<{ records: any[]; fromServer: boolean; offlineWarning?: string | null; cacheRemoved?: number }> {
  const pending = await OfflineStore.getQueue().catch((err: any) => {
    // Queue read error != empty: surface it on the sync banner
    // instead of silently showing server-only rows as complete.
    try {
      const { useSyncStore } = require("../store/useSyncStore");
      useSyncStore.setState({
        queueError: err?.message || "Sync queue parhi nahi ja saki",
        syncError: err?.message || "Sync queue parhi nahi ja saki",
      });
    } catch {}
    return [];
  });
  const fetchStartedAt = Date.now();
  try {
    const res = await apiFetch(
      `/api/daily-records?shedId=${encodeURIComponent(shedId)}`,
      { forceRefresh: true },
    );
    const rows = Array.isArray(res?.data)
      ? res.data
      : Array.isArray(res?.data?.records)
        ? res.data.records
        : null;
    if (res?.success && rows) {
      const dateFrom = String(window.placementDate || "0000-01-01").slice(0,10);
      const dateTo = String(window.todayStr || new Date().toISOString()).slice(0,10);
      const rec = await OfflineStore.reconcileEntityCache("DAILY_RECORD", rows, { shedId, batchId: window.batchId || undefined, dateFrom, dateTo, startedAt: fetchStartedAt, complete: true }).catch(() => ({ removed: 0, rows: [] as any[] }));
      return {
        records: mergeDailyRecordSources(rows, pending, window),
        fromServer: true,
        cacheRemoved: rec.removed,
      };
    }
  } catch {
    // Offline: fall through to the entity cache.
  }
  const cached = await OfflineStore.getLocalCache("DAILY_RECORD").catch(
    () => [],
  );
  const cachedRows = Array.isArray(cached) ? cached : [];
  const savedAt = cachedRows.map((r:any)=>r?._cache?.savedAt).filter(Boolean).sort().pop();
  return {
    records: mergeDailyRecordSources(cachedRows, pending, window).map((r:any)=>annotateRow(r, classifyLegacyRow(r, pending), r?._cache?.savedAt)),
    fromServer: false,
    offlineWarning: offlineWarning(savedAt),
  };
}
