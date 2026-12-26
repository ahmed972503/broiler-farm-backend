import { OfflineStore } from "../../../../db/offlineStore";
import { API_BASE_URL, apiFetch } from "../../../../api/client";
import { syncAndConfirm } from "../../../../store/useSyncStore";
import { isRealBatchId } from "../../../../utils/shedHelper";

/**
 * Server wiring for Today edit/delete (flag 7). Edits/deletes used to
 * touch only local AsyncStorage, so the server (and admin) kept the old
 * row and the next hydrate resurrected it.
 *
 * Route: PUT /api/daily-records/:id and DELETE /api/daily-records/:id.
 * Entries are never locked (owner rule): edit/delete always apply to
 * the same server row; only shed ownership (RBAC) can reject. When
 * the network is unreachable the change is queued as a DAILY_RECORD
 * UPDATE/DELETE sync mutation instead.
 */

export interface ServerSyncContext {
  assignedShedId: string;
  activeBatchId?: string;
  token?: string | null;
  user?: any;
  syncWithServer?: (
    baseUrl: string,
    token: string,
    userId: string,
  ) => Promise<any>;
}

export type ServerWriteResult =
  | { ok: true; queued: boolean; synced: boolean }
  | { ok: false; error: string };

/** Rows hydrated from the server carry the daily-record id; locally
 * created rows carry f-/c-<timestamp> or the synthetic daily_ id. */
export function isServerRowId(id: string | undefined | null): boolean {
  const s = String(id || "");
  return !!s && !/^[fc]-\d+$/.test(s) && !s.startsWith("daily_") && !s.startsWith("daily-") && !s.startsWith("feed-");
}

function isNetworkError(error: string): boolean {
  return /cannot connect|network|failed to fetch|timeout|timed out/i.test(
    error || "",
  );
}

async function queueMutation(
  ctx: ServerSyncContext,
  action: "UPDATE" | "DELETE",
  payload: Record<string, any>,
): Promise<ServerWriteResult> {
  try {
    const section = payload.entrySection || "full";
    const queuedItem = await OfflineStore.enqueueMutation(
      "DAILY_RECORD",
      action,
      {
        ...payload,
        shedId: ctx.assignedShedId,
        batchId: isRealBatchId(ctx.activeBatchId)
          ? ctx.activeBatchId
          : isRealBatchId(payload.batchId)
            ? payload.batchId
            : undefined,
      },
      // Deterministic per-section id: a re-edit replaces the queued
      // payload; compaction cancels pending creates on delete.
      `daily_${action.toLowerCase()}_${section}_${payload.date}_${ctx.assignedShedId}`,
    );
    let synced = false;
    if (ctx.token && ctx.user && ctx.syncWithServer) {
      synced =
        (await syncAndConfirm(
          ctx.syncWithServer,
          API_BASE_URL,
          ctx.token,
          ctx.user.id,
          queuedItem.clientMutationId,
        )) === "synced";
    }
    return { ok: true, queued: !synced, synced };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Sync queue failed" };
  }
}

export async function pushDailyRecordUpdate(
  ctx: ServerSyncContext,
  rowId: string,
  payload: Record<string, any>,
): Promise<ServerWriteResult> {
  if (isServerRowId(rowId)) {
    const res = await apiFetch(`/api/daily-records/${encodeURIComponent(rowId)}`, {
      method: "PUT",
      body: JSON.stringify({
        ...payload,
        shedId: ctx.assignedShedId,
        batchId: isRealBatchId(ctx.activeBatchId) ? ctx.activeBatchId : isRealBatchId(payload.batchId) ? payload.batchId : undefined,
      }),
    });
    if (res.success) return { ok: true, queued: false, synced: true };
    const error = res.error || "Update failed";
    if (!isNetworkError(error)) return { ok: false, error };
    // Offline: queue for sync, caller applies the local change.
  }
  return queueMutation(ctx, "UPDATE", { ...payload, id: rowId });
}

export async function pushDailyRecordDelete(
  ctx: ServerSyncContext,
  rowId: string,
  payload: Record<string, any>,
): Promise<ServerWriteResult> {
  if (isServerRowId(rowId)) {
    const section = payload.entrySection;
    const res = await apiFetch(
      `/api/daily-records/${encodeURIComponent(rowId)}${section ? `?section=${encodeURIComponent(section)}` : ""}`,
      { method: "DELETE" },
    );
    if (res.success) return { ok: true, queued: false, synced: true };
    const error = res.error || "Delete failed";
    if (!isNetworkError(error)) return { ok: false, error };
  }
  return queueMutation(ctx, "DELETE", { ...payload, id: rowId });
}
