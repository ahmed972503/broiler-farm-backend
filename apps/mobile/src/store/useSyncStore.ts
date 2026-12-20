import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { OfflineStore } from "../db/offlineStore";
import { SyncPacket, SyncResponse, SyncItemResult } from "@broiler/shared";
import { useAuthStore } from "./useAuthStore";

interface SyncState {
  isSyncing: boolean;
  pendingCount: number;
  lastSyncTime: string | null;
  syncError: string | null;
  /** Last successful sync item results (for mapping local IDs → serverIds). */
  lastSyncResults: SyncItemResult[] | null;
  refreshPendingCount: () => Promise<void>;
  syncWithServer: (
    apiBaseUrl: string,
    token: string,
    userId: string,
  ) => Promise<boolean>;
}

export const useSyncStore = create<SyncState>((set, get) => ({
  isSyncing: false,
  pendingCount: 0,
  lastSyncTime: null,
  syncError: null,
  lastSyncResults: null,

  refreshPendingCount: async () => {
    const queue = await OfflineStore.getQueue();
    set({ pendingCount: queue.length });
  },

  syncWithServer: async (
    apiBaseUrl: string,
    token: string,
    userId: string,
  ): Promise<boolean> => {
    if (get().isSyncing) return false;

    const queue = await OfflineStore.getQueue();
    if (queue.length === 0) {
      set({ pendingCount: 0 });
      return true;
    }

    set({ isSyncing: true, syncError: null });

    try {
      const packet: SyncPacket = {
        deviceId: "mobile-client-device",
        userId,
        items: queue,
      };

      let accessToken = token;
      let res = await fetch(`${apiBaseUrl}/api/sync`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(packet),
      });

      // One refresh retry on expired access token (mirrors apiFetch)
      if (res.status === 401) {
        const refresh =
          useAuthStore.getState().refreshToken ||
          (await AsyncStorage.getItem("@broiler_farm_auth_refresh"));
        if (refresh) {
          const refreshRes = await fetch(`${apiBaseUrl}/api/auth/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken: refresh }),
          });
          if (refreshRes.ok) {
            const refreshJson = await refreshRes.json();
            const nextAccess =
              refreshJson?.data?.accessToken || refreshJson?.accessToken;
            const nextRefresh =
              refreshJson?.data?.refreshToken || refreshJson?.refreshToken;
            if (nextAccess) {
              accessToken = nextAccess;
              const auth = useAuthStore.getState();
              if (auth.user) {
                await auth.setAuth(
                  auth.user,
                  nextAccess,
                  nextRefresh || refresh,
                );
              } else {
                await AsyncStorage.setItem(
                  "@broiler_farm_auth_token",
                  nextAccess,
                );
              }
              res = await fetch(`${apiBaseUrl}/api/sync`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${accessToken}`,
                },
                body: JSON.stringify(packet),
              });
            }
          }
        }
      }

      if (!res.ok) {
        throw new Error(`Sync failed with HTTP ${res.status}`);
      }

      const data: SyncResponse = await res.json();
      if (data.success && data.results) {
        // Collect successfully processed mutation IDs
        const processedIds = data.results
          .filter(
            (r) =>
              r.status === "synced" ||
              r.status === "conflict" ||
              r.status === "duplicate",
          )
          .map((r) => r.clientMutationId);

        await OfflineStore.removeProcessedMutations(processedIds);

        const remainingQueue = await OfflineStore.getQueue();
        const failed = data.results.filter((r) => r.status === "error");
        set({
          isSyncing: false,
          pendingCount: remainingQueue.length,
          lastSyncTime: new Date().toLocaleTimeString(),
          // A queued item that failed (or was enqueued mid-sync) must
          // not report success while the pending banner still shows.
          syncError:
            remainingQueue.length > 0
              ? failed[0]?.message ||
                `${remainingQueue.length} change(s) still pending`
              : null,
          lastSyncResults: data.results,
        });
        if (remainingQueue.length > 0 && failed.length === 0) {
          // Enqueued while this sync was running: sync it right away
          // instead of leaving the pending banner behind a success toast.
          return get().syncWithServer(apiBaseUrl, accessToken, userId);
        }
        return remainingQueue.length === 0;
      } else {
        throw new Error("Sync response indicated failure");
      }
    } catch (err: any) {
      console.warn("[Sync Error]: Offline or server unavailable:", err.message);
      set({
        isSyncing: false,
        syncError: err.message || "Network unavailable",
      });
      return false;
    }
  },
}));
