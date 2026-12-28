import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { reconcileCacheRows, classifyLegacyRow, annotateRow, type FetchScope } from "./cacheReconciliation";
import {
  SyncItem,
  SyncEntity,
  SyncAction,
} from "@broiler/shared";

/**
 * Lightweight UUID v4 generator for React Native / Web
 */
export function generateUUID(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export interface ConflictLog {
  id: string;
  clientMutationId: string;
  entityType: string;
  conflictType: string;
  resolution: "client_wins" | "server_wins";
  localData: string;
  serverData: string;
  resolvedAt: string;
}

const WEB_QUEUE_KEY = "@broiler_offline_sync_queue_v1";
const WEB_CACHE_KEY = "@broiler_offline_entity_cache_v1";
const WEB_CONFLICT_KEY = "@broiler_offline_conflict_log_v1";


const WEB_QUEUE_CORRUPT_KEY = "@broiler_offline_sync_queue_v1_corrupt";

/**
 * Serializes every queue read-modify-write. Without this, an enqueue
 * (chooza save) interleaved with sync-completion removal (feed) wrote
 * a stale whole-array snapshot and silently wiped the new mutation.
 */
let queueLock: Promise<unknown> = Promise.resolve();
export function withQueueLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = queueLock.then(fn, fn);
  queueLock = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

type QueueItem = SyncItem & { createdAt: number; needsAttention?: boolean; syncError?: string; syncErrorCode?: string; attempts?: number };

function dateKeyOf(payload: any): string {
  return String(payload?.date || "").slice(0, 10);
}
function entityOf(item: any): string {
  return String(item?.entityType || "").toUpperCase();
}
function actionOf(item: any): string {
  return String(item?.action || "").toUpperCase();
}
function payloadIds(payload: any): string[] {
  return [payload?.id, payload?._id, payload?.serverId, payload?.taskId]
    .filter(Boolean)
    .map(String);
}
/** Same daily row: same calendar date and compatible shed. */
function sameDailyRow(a: any, b: any): boolean {
  if (!dateKeyOf(a) || dateKeyOf(a) !== dateKeyOf(b)) return false;
  const sa = a?.shedId ? String(a.shedId) : "";
  const sb = b?.shedId ? String(b.shedId) : "";
  return !sa || !sb || sa === sb;
}
function zeroDailySection(payload: any, section: string): any {
  const next = { ...payload };
  if (section === "feed") {
    next.feedUsedDayShiftBags = 0;
    next.feedUsedNightShiftBags = 0;
    next.feedUsedBags = 0;
    next.feedReceivedBags = 0;
    next.feedTransferredOutBags = 0;
  } else if (section === "chooza") {
    next.mortalityDayShift = 0;
    next.mortalityNightShift = 0;
    next.mortalityCount = 0;
    next.mortality24h = 0;
    next.culls = 0;
  }
  return next;
}

/**
 * Queue compaction, applied inside the mutex before persisting:
 * - same clientMutationId: replace payload (an edit is never dropped)
 * - DAILY_RECORD CREATE/UPDATE for a section already pending: replace
 *   that pending payload instead of stacking stale partials FIFO
 * - UPDATE over a pending CREATE of the same entity: merge into CREATE
 * - DELETE cancels pending CREATE/UPDATE it supersedes (whole daily
 *   delete cancels the day; section delete cancels that section and
 *   zeroes it inside a pending full-day payload, keeping the other
 *   section; non-daily delete cancels a pending create of that id and
 *   is itself dropped when the row only ever existed locally)
 * Returns the queue to persist and whether `item` itself is queued.
 */
export function compactQueue(
  queue: QueueItem[],
  item: QueueItem,
): { queue: QueueItem[]; queued: boolean; result: QueueItem } {
  const sameId = queue.findIndex(
    (q) => q.clientMutationId === item.clientMutationId,
  );
  if (sameId >= 0) {
    const existing = queue[sameId];
    const replaced = {
      ...existing,
      entityType: item.entityType,
      // UPDATE over a pending CREATE stays a CREATE with merged
      // payload (server has never seen the row; an UPDATE against a
      // local id would error forever).
      action:
        actionOf(existing) === "CREATE" && actionOf(item) === "UPDATE"
          ? existing.action
          : item.action,
      payload:
        actionOf(existing) === "CREATE" && actionOf(item) === "UPDATE"
          ? { ...existing.payload, ...item.payload }
          : item.payload,
      clientTimestamp: item.clientTimestamp,
    };
    const next = [...queue];
    next[sameId] = replaced;
    return { queue: next, queued: true, result: replaced };
  }

  const entity = entityOf(item);
  const action = actionOf(item);

  if (action === "DELETE") {
    let cancelledCreate = false;
    const section = item.payload?.entrySection;
    const targetIds = payloadIds(item.payload);
    const next: QueueItem[] = [];
    for (const q of queue) {
      if (entityOf(q) !== entity || actionOf(q) === "DELETE") {
        next.push(q);
        continue;
      }
      if (entity === "DAILY_RECORD") {
        if (!sameDailyRow(q.payload, item.payload)) {
          next.push(q);
          continue;
        }
        const qSection = q.payload?.entrySection;
        if (!section) {
          if (actionOf(q) === "CREATE") cancelledCreate = true;
          continue; // whole-day delete supersedes the day
        }
        if (qSection === section) {
          if (actionOf(q) === "CREATE") cancelledCreate = true;
          continue;
        }
        if (!qSection) {
          // Pending full-day payload: zero only the deleted section.
          next.push({ ...q, payload: zeroDailySection(q.payload, section) });
          continue;
        }
        next.push(q);
        continue;
      }
      const qIds = [...payloadIds(q.payload), q.clientMutationId];
      if (targetIds.some((id) => qIds.includes(id))) {
        if (actionOf(q) === "CREATE") cancelledCreate = true;
        continue;
      }
      next.push(q);
    }
    // A row that only existed as a pending local create needs no
    // server DELETE (it would resolve against some other row).
    const hasServerId = Boolean(
      item.payload?.serverId ||
        (targetIds[0] &&
          !/^(exp|f|c|in|out|sample)-/.test(targetIds[0]) &&
          !targetIds[0].startsWith("daily_")),
    );
    if (cancelledCreate && !hasServerId && entity !== "DAILY_RECORD") {
      return { queue: next, queued: false, result: item };
    }
    next.push(item);
    return { queue: next, queued: true, result: item };
  }

  // CREATE/UPDATE: replace/merge into an equivalent pending item.
  const matchIdx = queue.findIndex((q) => {
    if (entityOf(q) !== entity || actionOf(q) === "DELETE") return false;
    if (entity === "DAILY_RECORD") {
      return (
        sameDailyRow(q.payload, item.payload) &&
        (q.payload?.entrySection || "") ===
          (item.payload?.entrySection || "")
      );
    }
    if (action === "UPDATE" && actionOf(q) === "CREATE") {
      const qIds = [...payloadIds(q.payload), q.clientMutationId];
      return payloadIds(item.payload).some((id) => qIds.includes(id));
    }
    return false;
  });
  if (matchIdx >= 0) {
    const existing = queue[matchIdx];
    const merged: QueueItem = {
      ...existing,
      // A pending CREATE stays a CREATE (server has never seen it);
      // its payload becomes the newest values.
      action:
        actionOf(existing) === "CREATE" ? existing.action : item.action,
      payload:
        actionOf(existing) === "CREATE" && action === "UPDATE"
          ? { ...existing.payload, ...item.payload }
          : item.payload,
      clientTimestamp: item.clientTimestamp,
    };
    const next = [...queue];
    next[matchIdx] = merged;
    return { queue: next, queued: true, result: merged };
  }

  return { queue: [...queue, item], queued: true, result: item };
}

type WebCacheRow = {
  key: string;
  entityType: string;
  entityId: string;
  data: string;
  clientUpdatedAt: string;
  isOffline: number;
};

let dbInstance: any = null;
let useWebStore: boolean | null = null;

function shouldUseWebStore(): boolean {
  if (useWebStore !== null) return useWebStore;
  // expo-sqlite NativeDatabase is not available on web — use AsyncStorage there
  useWebStore = Platform.OS === "web";
  return useWebStore;
}

async function readWebQueue(): Promise<QueueItem[]> {
  const raw = await AsyncStorage.getItem(WEB_QUEUE_KEY);
  if (!raw) return [];
  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Corrupt queue is NOT an empty queue: preserve the raw payload
    // under a quarantine key and surface the error. Returning []
    // here made the banner show "synced" and let the next enqueue
    // overwrite every stranded mutation.
    try {
      const existing = await AsyncStorage.getItem(WEB_QUEUE_CORRUPT_KEY);
      if (!existing) await AsyncStorage.setItem(WEB_QUEUE_CORRUPT_KEY, raw);
    } catch {
      // quarantine is best-effort; the original key stays untouched
    }
    throw new Error(
      "Sync queue data kharab hai — entry mehfooz hai, sync nahi hua",
    );
  }
  if (!Array.isArray(parsed)) {
    throw new Error(
      "Sync queue data kharab hai — entry mehfooz hai, sync nahi hua",
    );
  }
  return parsed;
}

async function writeWebQueue(
  items: Array<SyncItem & { createdAt: number }>,
): Promise<void> {
  await AsyncStorage.setItem(WEB_QUEUE_KEY, JSON.stringify(items));
}

async function readWebCache(): Promise<WebCacheRow[]> {
  try {
    const raw = await AsyncStorage.getItem(WEB_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeWebCache(rows: WebCacheRow[]): Promise<void> {
  await AsyncStorage.setItem(WEB_CACHE_KEY, JSON.stringify(rows));
}

async function readWebConflicts(): Promise<ConflictLog[]> {
  try {
    const raw = await AsyncStorage.getItem(WEB_CONFLICT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeWebConflicts(rows: ConflictLog[]): Promise<void> {
  await AsyncStorage.setItem(WEB_CONFLICT_KEY, JSON.stringify(rows));
}

/**
 * Server-deletion reconciliation: when a fresh server list no longer
 * contains a shed/flock, queued mutations pointing at it must be
 * dropped, never re-uploaded (that resurrects deleted records).
 * Returns kept queue + dropped count for the sync banner/log.
 */
export function pruneQueueForDeletedParents(
  queue: QueueItem[],
  liveShedIds: string[],
  liveBatchIds: string[],
): { queue: QueueItem[]; dropped: number } {
  const sheds = new Set(liveShedIds.map(String));
  const batches = new Set(liveBatchIds.map(String));
  const kept = queue.filter((q) => {
    const p: any = q.payload || {};
    const shedId = p.shedId ? String(p.shedId?.id || p.shedId?._id || p.shedId) : "";
    const batchId = p.batchId ? String(p.batchId?.id || p.batchId?._id || p.batchId) : "";
    if (shedId && sheds.size && !sheds.has(shedId)) return false;
    if (batchId && batches.size && !batches.has(batchId)) return false;
    return true;
  });
  return { queue: kept, dropped: queue.length - kept.length };
}

export class OfflineStore {
  /** Test-only: reset module-level web/sqlite routing (Jest isolation). */
  static __resetForTests(): void {
    useWebStore = null;
    dbInstance = null;
    queueLock = Promise.resolve();
  }

  /**
   * Initializes or returns the expo-sqlite database instance with tables.
   * On web (or if SQLite native ctor fails), callers should use web helpers via getDb path.
   */
  static async getDb(): Promise<any> {
    if (shouldUseWebStore()) {
      throw new Error("WEB_OFFLINE_STORE");
    }
    if (!dbInstance) {
      try {
        // require() so Jest can mock expo-sqlite; web/native still guarded below
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const SQLite = require("expo-sqlite");
        const open =
          SQLite?.openDatabaseAsync || SQLite?.default?.openDatabaseAsync;
        if (typeof open !== "function") {
          useWebStore = true;
          throw new Error("WEB_OFFLINE_STORE");
        }
        dbInstance = await open("broiler_farm.db");
        await dbInstance.execAsync(`
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS sync_queue (
          clientMutationId TEXT PRIMARY KEY,
          entityType TEXT NOT NULL,
          action TEXT NOT NULL,
          payload TEXT NOT NULL,
          clientTimestamp TEXT NOT NULL,
          createdAt INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS entity_cache (
          key TEXT PRIMARY KEY,
          entityType TEXT NOT NULL,
          entityId TEXT NOT NULL,
          data TEXT NOT NULL,
          clientUpdatedAt TEXT NOT NULL,
          isOffline INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS conflict_audit_log (
          id TEXT PRIMARY KEY,
          clientMutationId TEXT NOT NULL,
          entityType TEXT NOT NULL,
          conflictType TEXT NOT NULL,
          resolution TEXT NOT NULL,
          localData TEXT NOT NULL,
          serverData TEXT NOT NULL,
          resolvedAt TEXT NOT NULL
        );
      `);
      } catch (err: any) {
        console.warn(
          "[OfflineStore] SQLite unavailable — using AsyncStorage fallback:",
          err?.message || err,
        );
        useWebStore = true;
        dbInstance = null;
        throw new Error("WEB_OFFLINE_STORE");
      }
    }
    return dbInstance;
  }


  private static bumpPendingCount(): void {
    try {
      const { useSyncStore } = require("../store/useSyncStore");
      useSyncStore.getState().refreshPendingCount?.().catch?.(() => {});
    } catch {
      // ignore
    }
  }

  /** Raw queue read. Throws on storage/parse error — never fakes empty. */
  private static async readQueueRaw(): Promise<QueueItem[]> {
    try {
      if (shouldUseWebStore()) return await readWebQueue();
      const db = await this.getDb();
      const rows = await db.getAllAsync(
        "SELECT clientMutationId, entityType, action, payload, clientTimestamp, createdAt FROM sync_queue ORDER BY createdAt ASC",
      );
      return rows.map((r: any) => ({
        clientMutationId: r.clientMutationId,
        entityType: r.entityType as SyncEntity,
        action: r.action as SyncAction,
        payload:
          typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload,
        clientTimestamp: r.clientTimestamp,
        createdAt: Number(r.createdAt) || 0,
      }));
    } catch (err: any) {
      if (String(err?.message || err).includes("WEB_OFFLINE_STORE")) {
        useWebStore = true;
        return await readWebQueue();
      }
      throw err;
    }
  }

  private static async writeQueueRaw(items: QueueItem[]): Promise<void> {
    try {
      if (shouldUseWebStore()) {
        await writeWebQueue(items);
        return;
      }
      const db = await this.getDb();
      const rewrite = async () => {
        await db.runAsync("DELETE FROM sync_queue");
        for (const item of items) {
          await db.runAsync(
            "INSERT INTO sync_queue (clientMutationId, entityType, action, payload, clientTimestamp, createdAt) VALUES (?, ?, ?, ?, ?, ?)",
            item.clientMutationId,
            item.entityType,
            item.action,
            JSON.stringify(item.payload),
            item.clientTimestamp,
            item.createdAt || Date.now(),
          );
        }
      };
      if (typeof db.withTransactionAsync === "function") {
        await db.withTransactionAsync(rewrite);
      } else {
        await rewrite();
      }
    } catch (err: any) {
      if (String(err?.message || err).includes("WEB_OFFLINE_STORE")) {
        useWebStore = true;
        await writeWebQueue(items);
        return;
      }
      throw err;
    }
  }

  /**
   * Retrieves all currently pending sync mutations in FIFO sequence
   */
  static async getQueue(): Promise<SyncItem[]> {
    return withQueueLock(async () => {
      const rows = await this.readQueueRaw();
      return rows
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
        .map(({ createdAt: _c, ...item }) => item as SyncItem);
    });
  }

  /**
   * Enqueues an offline mutation with duplicate prevention (idempotency)
   */
  static async enqueueMutation(
    entityType: SyncEntity,
    action: SyncAction,
    payload: any,
    customMutationId?: string,
  ): Promise<SyncItem> {
    // Explicit server identity: edits of a server row carry serverId;
    // brand-new local entries do not. Backend uses this to reject a
    // SQL-deleted record instead of resurrecting it.
    if (payload && !payload.serverId && payload.fromServer && (payload.id || payload._id)) payload = { ...payload, serverId: payload.id || payload._id };
    const clientMutationId = customMutationId || generateUUID();
    const item: QueueItem = {
      clientMutationId,
      entityType,
      action,
      payload,
      clientTimestamp: new Date().toISOString(),
      createdAt: Date.now(),
    };
    // Whole read-modify-write under the mutex: a concurrent sync
    // removal or second save can no longer wipe this mutation.
    // Enqueue errors propagate — callers must not toast success.
    const result = await withQueueLock(async () => {
      const queue = await this.readQueueRaw();
      const compacted = compactQueue(queue, item);
      await this.writeQueueRaw(compacted.queue);
      return compacted.result;
    });
    await this.updateLocalEntityCache(entityType, payload);
    this.bumpPendingCount();
    const { createdAt: _c, ...rest } = result;
    return rest as SyncItem;
  }

  /**
   * Cancel pending mutations for an entity id (e.g. expense delete
   * cancelling its still-queued CREATE so it cannot resurrect).
   * Returns how many were removed.
   */
  static async cancelPendingMutations(
    entityType: string,
    ids: string[],
  ): Promise<number> {
    const wanted = new Set(ids.filter(Boolean).map(String));
    if (wanted.size === 0) return 0;
    const removed = await withQueueLock(async () => {
      const queue = await this.readQueueRaw();
      const next = queue.filter((q) => {
        if (entityOf(q) !== entityType.toUpperCase()) return true;
        const qIds = [...payloadIds(q.payload), q.clientMutationId];
        return !qIds.some((id) => wanted.has(id));
      });
      if (next.length !== queue.length) await this.writeQueueRaw(next);
      return queue.length - next.length;
    });
    if (removed > 0) this.bumpPendingCount();
    return removed;
  }

  /**
   * Drop queued mutations whose shed/flock no longer exists on the
   * server, so a server-deleted record is never re-uploaded.
   */
  static async pruneDeletedParents(
    liveShedIds: string[],
    liveBatchIds: string[],
  ): Promise<number> {
    const dropped = await withQueueLock(async () => {
      const queue = await this.readQueueRaw();
      const pruned = pruneQueueForDeletedParents(
        queue,
        liveShedIds,
        liveBatchIds,
      );
      if (pruned.dropped > 0) await this.writeQueueRaw(pruned.queue);
      return pruned.dropped;
    });
    if (dropped > 0) this.bumpPendingCount();
    return dropped;
  }

  /**
   * Removes processed items from the sync queue
   */
  static async removeProcessedMutations(mutationIds: string[]): Promise<void> {
    if (!mutationIds || mutationIds.length === 0) return;
    const ids = new Set(mutationIds);
    // Re-read inside the mutex: mutations enqueued while sync was
    // running survive the removal write.
    await withQueueLock(async () => {
      const queue = await this.readQueueRaw();
      const next = queue.filter((q) => !ids.has(q.clientMutationId));
      if (next.length !== queue.length) await this.writeQueueRaw(next);
    });
    this.bumpPendingCount();
  }

  /**
   * Last-Write-Wins (LWW) conflict resolver comparing client vs server timestamps
   */
  static async resolveConflict(
    clientMutation: SyncItem,
    serverEntity: {
      updatedAt?: string;
      clientUpdatedAt?: string;
      [key: string]: any;
    },
  ): Promise<{
    resolution: "client_wins" | "server_wins";
    effectiveData: any;
  }> {
    const clientTime = new Date(clientMutation.clientTimestamp).getTime();
    const serverTime = new Date(
      serverEntity.updatedAt || serverEntity.clientUpdatedAt || 0,
    ).getTime();

    let resolution: "client_wins" | "server_wins" = "client_wins";
    let effectiveData = clientMutation.payload;

    if (serverTime > clientTime) {
      resolution = "server_wins";
      effectiveData = serverEntity;
    }

    const log: ConflictLog = {
      id: generateUUID(),
      clientMutationId: clientMutation.clientMutationId,
      entityType: clientMutation.entityType,
      conflictType: "TIMESTAMP_CONCURRENCY",
      resolution,
      localData: JSON.stringify(clientMutation.payload),
      serverData: JSON.stringify(serverEntity),
      resolvedAt: new Date().toISOString(),
    };

    try {
      if (shouldUseWebStore()) {
        const logs = await readWebConflicts();
        logs.unshift(log);
        await writeWebConflicts(logs.slice(0, 200));
      } else {
        const db = await this.getDb();
        await db.runAsync(
          "INSERT INTO conflict_audit_log (id, clientMutationId, entityType, conflictType, resolution, localData, serverData, resolvedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          log.id,
          log.clientMutationId,
          log.entityType,
          log.conflictType,
          log.resolution,
          log.localData,
          log.serverData,
          log.resolvedAt,
        );
      }
    } catch (err) {
      console.warn("Conflict log write failed", err);
    }

    await this.updateLocalEntityCache(
      clientMutation.entityType,
      effectiveData,
      false,
    );

    return { resolution, effectiveData };
  }

  /**
   * Retrieves all conflict audit logs
   */
  static async getConflictLogs(): Promise<ConflictLog[]> {
    try {
      if (shouldUseWebStore()) {
        return await readWebConflicts();
      }
      const db = await this.getDb();
      return await db.getAllAsync(
        "SELECT * FROM conflict_audit_log ORDER BY resolvedAt DESC",
      );
    } catch {
      if (shouldUseWebStore()) return readWebConflicts();
      return [];
    }
  }

  /**
   * Caches entities locally so worker views data with zero network
   */
  static async updateLocalEntityCache(
    entityType: string,
    payload: any,
    isOffline: boolean = true,
  ): Promise<void> {
    try {
      const entityId =
        payload.id ||
        payload._id ||
        payload.date ||
        payload.taskId ||
        generateUUID();
      const key = `${entityType}_${entityId}`;
      const dataJson = JSON.stringify({ ...payload, isOffline, _cache: { ...(payload._cache||{}), savedAt: payload._cache?.savedAt || new Date().toISOString(), shedId: payload.shedId, batchId: payload.batchId, syncState: payload._cache?.syncState || (isOffline ? "pending" : "synced") } });
      const clientUpdatedAt =
        payload.clientUpdatedAt || new Date().toISOString();

      if (shouldUseWebStore()) {
        const rows = await readWebCache();
        // Merge fields: a feed partial must not evict chooza fields
        // cached for the same daily row (and vice versa).
        const prior = rows.find((r) => r.key === key);
        let mergedData = dataJson;
        if (prior) {
          try {
            const priorData = JSON.parse(prior.data);
            mergedData = JSON.stringify({
              ...priorData,
              ...payload,
              isOffline,
              _cache: { ...(priorData._cache||{}), ...(payload._cache||{}), savedAt: payload._cache?.savedAt || priorData._cache?.savedAt || new Date().toISOString(), syncState: payload._cache?.syncState || priorData._cache?.syncState || (isOffline ? "pending" : "synced") },
            });
          } catch {
            mergedData = dataJson;
          }
        }
        const next = rows.filter((r) => r.key !== key);
        next.unshift({
          key,
          entityType,
          entityId: String(entityId),
          data: mergedData,
          clientUpdatedAt,
          isOffline: isOffline ? 1 : 0,
        });
        await writeWebCache(next.slice(0, 500));
        return;
      }

      const db = await this.getDb();
      let mergedData = dataJson;
      try {
        const prior = await db.getFirstAsync(
          "SELECT data FROM entity_cache WHERE key = ?",
          key,
        );
        if (prior?.data) {
          const priorData = JSON.parse(prior.data);
          mergedData = JSON.stringify({
            ...priorData,
            ...payload,
            isOffline,
            _cache: { ...(priorData._cache||{}), ...(payload._cache||{}), savedAt: payload._cache?.savedAt || priorData._cache?.savedAt || new Date().toISOString(), syncState: payload._cache?.syncState || priorData._cache?.syncState || (isOffline ? "pending" : "synced") },
          });
        }
      } catch {
        mergedData = dataJson;
      }
      await db.runAsync(
        "INSERT OR REPLACE INTO entity_cache (key, entityType, entityId, data, clientUpdatedAt, isOffline) VALUES (?, ?, ?, ?, ?, ?)",
        key,
        entityType,
        String(entityId),
        mergedData,
        clientUpdatedAt,
        isOffline ? 1 : 0,
      );
    } catch (err) {
      console.warn("Local cache write failed", err);
    }
  }

  /**
   * Gets locally cached records for offline viewing
   */
  static async getLocalCache<T = any>(entityType: string): Promise<T[]> {
    try {
      if (shouldUseWebStore()) {
        const rows = await readWebCache();
        return rows
          .filter((r) => r.entityType === entityType)
          .sort((a, b) =>
            String(b.clientUpdatedAt).localeCompare(String(a.clientUpdatedAt)),
          )
          .map((r) => JSON.parse(r.data));
      }
      const db = await this.getDb();
      const rows = await db.getAllAsync(
        "SELECT data FROM entity_cache WHERE entityType = ? ORDER BY clientUpdatedAt DESC",
        entityType,
      );
      return rows.map((r: any) => JSON.parse(r.data));
    } catch {
      return [];
    }
  }


  static async getSyncableQueue(): Promise<SyncItem[]> {
    const q:any[] = await this.getQueue();
    return q.filter((i:any)=>!i.needsAttention);
  }
  /** Permanent rejects stay preserved + visible; never auto-retried. */
  static async markRejectedMutations(results:any[]): Promise<void> {
    if(!results?.length)return;
    await withQueueLock(async()=>{
      const queue:any[]=await this.readQueueRaw();
      const byId=new Map(results.map(r=>[r.clientMutationId,r]));
      let changed=false;
      const next=queue.map(q=>{const r=byId.get(q.clientMutationId);if(!r)return q;changed=true;return {...q,needsAttention:true,syncError:r.message||"Server ne entry accept nahi ki",syncErrorCode:r.code,attempts:(q.attempts||0)+1}});
      if(changed)await this.writeQueueRaw(next as QueueItem[]);
    }); this.bumpPendingCount();
  }
  static async retryRejectedMutation(clientMutationId:string):Promise<void>{
    await withQueueLock(async()=>{const q:any[]=await this.readQueueRaw();await this.writeQueueRaw(q.map(i=>i.clientMutationId===clientMutationId?{...i,needsAttention:false,syncError:undefined}:i) as QueueItem[])});
    this.bumpPendingCount();
  }
  /**
   * Reconcile one entity cache against a COMPLETE server list for an
   * exact shed/date range. Queue read failure aborts cleanup (fail
   * closed): pending/rejected/orphan rows are never removed here.
   */
  static async reconcileEntityCache(entityType:string,serverRows:any[],scope:FetchScope):Promise<{removed:number;orphans:number;rows:any[]}>{
    const queue=await this.getQueue(); // throws => no cleanup
    const cached=await this.getLocalCache(entityType);
    const result=reconcileCacheRows(cached,serverRows,queue,scope);
    // Replace only this entity's synced cache; protected rows in
    // result are rewritten, queue itself is untouched.
    if(shouldUseWebStore()){
      const all=await readWebCache(); const others=all.filter(r=>r.entityType!==entityType);
      const rows=result.rows.map((row:any)=>({key:`${entityType}_${row.id||row._id||row.serverId||row.date}`,entityType,entityId:String(row.id||row._id||row.serverId||row.date),data:JSON.stringify(row),clientUpdatedAt:row._cache?.savedAt||new Date().toISOString(),isOffline:row.syncState==="synced"?0:1}));
      await writeWebCache([...rows,...others].slice(0,500));
    }else{
      try{const db=await this.getDb();await db.runAsync("DELETE FROM entity_cache WHERE entityType = ?",entityType);
      for(const row of result.rows){const id=String(row.id||row._id||row.serverId||row.date);await db.runAsync("INSERT OR REPLACE INTO entity_cache (key, entityType, entityId, data, clientUpdatedAt, isOffline) VALUES (?, ?, ?, ?, ?, ?)",`${entityType}_${id}`,entityType,id,JSON.stringify(row),row._cache?.savedAt||new Date().toISOString(),row.syncState==="synced"?0:1)}}
      catch(err:any){if(String(err?.message||err).includes("WEB_OFFLINE_STORE")){useWebStore=true;return this.reconcileEntityCache(entityType,serverRows,scope)}throw err}
    }
    return result;
  }
  /** Logout: clear synced entity cache only; queue/rejected/orphan stay. */
  static async clearSyncedCachePreservingPending():Promise<void>{
    const queue=await this.getQueue().catch(()=>null); if(!queue)return; // fail closed
    if(shouldUseWebStore()){
      const rows=await readWebCache(); const kept=rows.filter(r=>{try{return classifyLegacyRow(JSON.parse(r.data),queue)!=="synced"}catch{return true}});
      await writeWebCache(kept); return;
    }
    try{const db=await this.getDb();const rows=await db.getAllAsync("SELECT key,data FROM entity_cache");
      for(const r of rows){let keep=true;try{keep=classifyLegacyRow(JSON.parse(r.data),queue)!=="synced"}catch{} if(!keep)await db.runAsync("DELETE FROM entity_cache WHERE key = ?",r.key)}
    }catch(err:any){if(String(err?.message||err).includes("WEB_OFFLINE_STORE")){useWebStore=true;return this.clearSyncedCachePreservingPending()}}
  }

  /**
   * Clears the entire queue and cache
   */
  static async clearAll(): Promise<void> {
    return withQueueLock(async () => {
    const clearWeb = async () => {
      await AsyncStorage.multiRemove([
        WEB_QUEUE_KEY,
        WEB_CACHE_KEY,
        WEB_CONFLICT_KEY,
      ]);
    };
    try {
      if (shouldUseWebStore()) {
        await clearWeb();
        return;
      }
      const db = await this.getDb();
      await db.runAsync("DELETE FROM sync_queue");
      await db.runAsync("DELETE FROM entity_cache");
      await db.runAsync("DELETE FROM conflict_audit_log");
    } catch (err: any) {
      if (String(err?.message || err).includes("WEB_OFFLINE_STORE")) {
        useWebStore = true;
        await clearWeb();
        return;
      }
      console.error("Clear offline store error", err);
    }
    });
  }
}
