import { useState, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiFetch } from "../../../../api/client";
import { OfflineStore } from "../../../../db/offlineStore";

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
    if (!assignedShedId) return;
    try {
      const res = await apiFetch(`/api/daily-records?shedId=${assignedShedId}`);
      if (res.success && res.data && res.data.length > 0) {
        setDailyRecords(res.data);
      } else {
        const cached = await OfflineStore.getLocalCache("DAILY_RECORD");
        if (cached && cached.length > 0) {
          setDailyRecords(cached);
        } else {
          const storedFeed = await AsyncStorage.getItem(`@broiler_farm_feed_log_${assignedShedId}`);
          if (storedFeed) {
            const parsed = JSON.parse(storedFeed);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setDailyRecords(
                parsed.map((f: any) => ({
                  id: f.id,
                  date: f.date,
                  ageInDays: f.dayNumber,
                  feedUsedBags: f.usedBags,
                  isLocked: true,
                  createdBy: { name: userName || (isShed1 ? "Bashir Ahmed" : "Ahmed Two") },
                }))
              );
            } else {
              setDailyRecords([]);
            }
          } else {
            setDailyRecords([]);
          }
        }
      }
    } catch (err) {
      console.warn("Could not load daily log records", err);
    }
  }, [assignedShedId, isShed1, userName]);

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
