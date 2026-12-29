import { useState, useCallback } from "react";
import { farmTodayStr } from "@broiler/shared";
import { loadFlockDailyRecords } from "../../../../utils/dailyRecordSource";
import { apiFetch } from "../../../../api/client";

export interface UseDailyLogStateProps {
  assignedShedId?: string;
  token?: string | null;
  isShed1?: boolean;
  userName?: string;
}

export function useDailyLogState({
  assignedShedId,
  token,
  isShed1 = true,
  userName,
}: UseDailyLogStateProps = {}) {
  const [dailyRecords, setDailyRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const fetchDailyRecords = useCallback(async () => {
    if (!assignedShedId) return false;
    try {
      // Same unified source AND same flock window as Today ledger /
      // Daily Register: active batch + placement..today. Shed-only
      // scope leaked a 2026-12-27 entry (dated before the 2026-12-28
      // placement, mortality 20) into Daily Log while Today/Daily
      // correctly showed no entries (owner screenshot 2026-12-29).
      let window: any = { shedId: assignedShedId, todayStr: farmTodayStr() };
      try {
        const shedRes = await apiFetch(
          `/api/sheds/${encodeURIComponent(assignedShedId)}`,
          { forceRefresh: true },
        );
        const batch =
          shedRes?.data?.activeBatch || shedRes?.data?.currentBatch;
        if (batch) {
          const placement = String(
            batch.placementDate || batch.startDate || "",
          ).slice(0, 10);
          window = {
            batchId:
              String(batch._id || batch.id || shedRes.data?.currentBatchId || "") ||
              undefined,
            shedId: assignedShedId,
            placementDate: /^\d{4}-\d{2}-\d{2}$/.test(placement)
              ? placement
              : undefined,
            chicksPlaced: Number(batch.chicksPlaced) || undefined,
            todayStr: farmTodayStr(),
          };
        }
      } catch {
        // Offline: shed-only scope, cache rows still date-filtered by
        // merge window todayStr; next online load applies flock window.
      }
      const { records, fromServer } = await loadFlockDailyRecords(
        assignedShedId,
        window,
      );
      setDailyRecords([...records].reverse());
      return fromServer;
    } catch (err) {
      console.warn("Could not load daily log records", err);
      return false;
    }
  }, [assignedShedId]);

  return {
    // Daily log records and aliases
    dailyRecords,
    setDailyRecords,
    dailyLogs: dailyRecords,
    setDailyLogs: setDailyRecords,

    // Loading & Refreshing states and aliases
    loading,
    setLoading,
    dailyLoading: loading,
    setDailyLoading: setLoading,
    refreshing,
    setRefreshing,

    // Fetch / sync method
    fetchDailyRecords,
    loadDailyLogs: fetchDailyRecords,
  };
}
