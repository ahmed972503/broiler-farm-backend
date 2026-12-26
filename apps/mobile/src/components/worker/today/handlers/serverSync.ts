import { OfflineStore } from "../../../../db/offlineStore";
import { API_BASE_URL, apiFetch } from "../../../../api/client";

/**
 * Server wiring for Today edit/delete (flag 7). Edits/deletes used to
 * touch only local AsyncStorage, so the server (and admin) kept the old
 * row and the next hydrate resurrected it.
 *
 * Route: PUT /api/daily-records/:id (existing) and
 * DELETE /api/daily-records/:id (added with this fix; section-locked
 * rows are rejected server-side too). When the network is unreachable
 * the change is queued as a DAILY_RECORD UPDATE/DELETE sync mutation
 * instead — the sync service applies the same section-lock rules.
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
  | { ok: true; queued: boolean }
  | { ok: false; locked: boolean; error: string };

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

function isLockedError(error: string): boolean {
  return /locked|403|forbidden/i.test(error || "");
}

async function queueMutation(
  ctx: ServerSyncContext,
  action: "UPDATE" | "DELETE",
  payload: Record<string, any>,
): Promise<ServerWriteResult> {
  try {
    await OfflineStore.enqueueMutation(
      "DAILY_RECORD",
      action,
      {
        ...payload,
        shedId: ctx.assignedShedId,
        batchId: ctx.activeBatchId || payload.batchId || undefined,
      },
      `daily_${action.toLowerCase()}_${payload.date}_${ctx.assignedShedId}_${Date.now()}`,
    );
    if (ctx.token && ctx.user && ctx.syncWithServer) {
      ctx
        .syncWithServer(API_BASE_URL, ctx.token, ctx.user.id)
        .catch((e) => console.warn("Background sync error", e));
    }
    return { ok: true, queued: true };
  } catch (e: any) {
    return { ok: false, locked: false, error: e?.message || "Sync queue failed" };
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
        batchId: ctx.activeBatchId || payload.batchId || undefined,
      }),
    });
    if (res.success) return { ok: true, queued: false };
    const error = res.error || "Update failed";
    if (isLockedError(error)) return { ok: false, locked: true, error };
    if (!isNetworkError(error)) return { ok: false, locked: false, error };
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
    const res = await apiFetch(`/api/daily-records/${encodeURIComponent(rowId)}`, {
      method: "DELETE",
    });
    if (res.success) return { ok: true, queued: false };
    const error = res.error || "Delete failed";
    if (isLockedError(error)) return { ok: false, locked: true, error };
    if (!isNetworkError(error)) return { ok: false, locked: false, error };
  }
  return queueMutation(ctx, "DELETE", { ...payload, id: rowId });
}
