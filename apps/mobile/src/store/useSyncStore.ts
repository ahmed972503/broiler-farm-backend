import { create } from "zustand";
import { OfflineStore } from "../db/offlineStore";
import { SyncPacket, SyncResponse, SyncItemResult } from "@broiler/shared";
import { useAuthStore } from "./useAuthStore";
import { refreshSession, invalidateApiCache } from "../api/client";
import { isPermanentSyncError } from "../db/cacheReconciliation";

interface SyncState {
  isSyncing: boolean;
  pendingCount: number;
  /** Queue could not be read: pendingCount is unknown, NOT zero. */
  queueError: string | null;
  /** False until the offline queue has actually been read this session.
   *  pendingCount=0 before that means "unknown", never "synced". */
  queueChecked: boolean;
  /** Set only after a sync POST the server confirmed. An empty queue
   *  alone never proves records are up to date on the server. */
  serverConfirmedAt: string | null;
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

const SYNC_TIMEOUT_MS = 20000;
const MAX_SYNC_ROUNDS = 3;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
): Promise<Response> {
  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), SYNC_TIMEOUT_MS)
    : null;
  try {
    return await fetch(url, {
      ...init,
      signal: controller ? controller.signal : undefined,
    });
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error("Sync timeout — entry phone mein mehfooz hai");
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const useSyncStore = create<SyncState>((set, get) => ({
  isSyncing: false,
  pendingCount: 0,
  queueError: null,
  queueChecked: false,
  serverConfirmedAt: null,
  lastSyncTime: null,
  syncError: null,
  lastSyncResults: null,

  refreshPendingCount: async () => {
    try {
      const queue = await OfflineStore.getQueue();
      set({ pendingCount: queue.length, queueError: null, queueChecked: true });
    } catch (err: any) {
      // Read error != empty queue: surface it, never show "synced".
      const message =
        err?.message || "Sync queue parhi nahi ja saki — entry mehfooz hai";
      set({ queueError: message, syncError: message, queueChecked: true });
    }
  },

  syncWithServer: async (
    apiBaseUrl: string,
    token: string,
    userId: string,
  ): Promise<boolean> => {
    if (get().isSyncing) return false;
    set({ isSyncing: true, syncError: null });
    try {
      let accessToken = token;
      for (let round = 0; round < MAX_SYNC_ROUNDS; round++) {
        const allQueue:any[] = await OfflineStore.getQueue();
        const queue:any[] = allQueue.filter((i:any)=>!i.needsAttention);
        set({ pendingCount: allQueue.length, queueError: null, queueChecked: true });
        if (queue.length === 0) {
          // No server contact happened: do not claim server-confirmed.
          set({ isSyncing: false, pendingCount: 0, syncError: null });
          return true;
        }

        const packet: SyncPacket = {
          deviceId: "mobile-client-device",
          userId,
          items: queue,
        };
        const post = (tok: string) =>
          fetchWithTimeout(`${apiBaseUrl}/api/sync`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${tok}`,
            },
            body: JSON.stringify(packet),
          });

        let res = await post(accessToken);
        if (res.status === 401) {
          const nextAccess = await refreshSession();
          if (nextAccess) {
            accessToken = nextAccess;
            res = await post(accessToken);
          }
        }
        if (!res.ok) {
          throw new Error(
            res.status === 401 && useAuthStore.getState().sessionExpired
              ? "Session khatam — ek dafa dobara login karein, entry mehfooz hai"
              : `Sync failed with HTTP ${res.status}`,
          );
        }

        const data: SyncResponse = await res.json();
        if (!data.success || !data.results) {
          throw new Error("Sync response indicated failure");
        }

        // Only a server-confirmed "synced" clears the queue.
        // conflict/duplicate/error stay pending and visible — the
        // entry was not accepted as-is, so it must not vanish
        // behind a success toast.
        const processedIds = data.results
          .filter((r) => r.status === "synced")
          .map((r) => r.clientMutationId);
        await OfflineStore.removeProcessedMutations(processedIds);
        // Own synced change is on the server now: drop cached GETs so
        // no screen keeps showing pre-sync numbers for the TTL window.
        if (processedIds.length) invalidateApiCache(/\/api\//);
        const permanent = data.results.filter((r:any)=>r.status!=="synced" && isPermanentSyncError(r));
        if (permanent.length) await OfflineStore.markRejectedMutations(permanent);

        const remainingQueue = await OfflineStore.getQueue();
        const failed = data.results.filter((r) => r.status !== "synced");
        const confirmedAt = new Date().toLocaleTimeString();
        set({
          pendingCount: remainingQueue.length,
          lastSyncTime: confirmedAt,
          serverConfirmedAt: confirmedAt,
          lastSyncResults: data.results,
          syncError:
            remainingQueue.length > 0
              ? failed[0]?.message ||
                (failed[0]
                  ? `Server ne entry accept nahi ki (${failed[0].status}) — pending hai`
                  : `${remainingQueue.length} change(s) still pending`)
              : null,
        });

        if (remainingQueue.length === 0) {
          set({ isSyncing: false });
          return true;
        }
        // Retry only when this round made progress (items cleared,
        // e.g. new saves enqueued mid-sync) and rounds are capped —
        // a partial/no-progress response must not loop re-POSTing.
        const madeProgress = processedIds.length > 0;
        const onlyNewItems =
          failed.length === 0 &&
          remainingQueue.every(
            (q) => !queue.some((o) => o.clientMutationId === q.clientMutationId),
          );
        if (!madeProgress && !onlyNewItems) break;
        if (failed.length > 0 && !onlyNewItems) break;
      }
      set({ isSyncing: false });
      await get().refreshPendingCount();
      return get().pendingCount === 0 && !get().queueError;
    } catch (err: any) {
      console.warn("[Sync Error]: Offline or server unavailable:", err.message);
      set({
        isSyncing: false,
        syncError: err.message || "Network unavailable",
      });
      // Pending count must reflect reality after a failure too.
      await get().refreshPendingCount().catch(() => {});
      if (get().queueError) {
        set({ syncError: get().queueError });
      }
      return false;
    }
  },
}));

/**
 * Await a sync attempt and report honestly whether THIS mutation
 * reached the server. Save toasts use this: "synced" only when the
 * mutation is gone from the queue, otherwise "pending".
 */
export async function syncAndConfirm(
  syncWithServer: (
    baseUrl: string,
    token: string,
    userId: string,
  ) => Promise<any>,
  apiBaseUrl: string,
  token: string | null | undefined,
  userId: string | null | undefined,
  clientMutationId: string,
): Promise<"synced" | "pending"> {
  if (token && userId) {
    try {
      await syncWithServer(apiBaseUrl, token, userId);
    } catch {
      // syncWithServer reports via state; queue check below decides
    }
  }
  try {
    const queue = await OfflineStore.getQueue();
    return queue.some((q) => q.clientMutationId === clientMutationId)
      ? "pending"
      : "synced";
  } catch {
    return "pending";
  }
}
