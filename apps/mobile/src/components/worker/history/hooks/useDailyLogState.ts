import { useState, useCallback } from "react";
import { farmTodayStr } from "@broiler/shared";
import { loadFlockDailyRecords } from "../../../../utils/dailyRecordSource";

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
      // Same unified source as Today ledger / Daily Register:
      // server + pending offline mutations, one row per day. Stale
      // entity-cache rows must not resurrect deleted/edited entries.
      const { records, fromServer } = await loadFlockDailyRecords(assignedShedId, {
        shedId: assignedShedId,
        todayStr: farmTodayStr(),
      });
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
