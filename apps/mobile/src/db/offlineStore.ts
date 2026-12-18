import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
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

async function readWebQueue(): Promise<
  Array<SyncItem & { createdAt: number }>
> {
  try {
    const raw = await AsyncStorage.getItem(WEB_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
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

export class OfflineStore {
  /** Test-only: reset module-level web/sqlite routing (Jest isolation). */
  static __resetForTests(): void {
    useWebStore = null;
    dbInstance = null;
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

  /**
   * Retrieves all currently pending sync mutations in FIFO sequence
   */
  static async getQueue(): Promise<SyncItem[]> {
    try {
      if (shouldUseWebStore()) {
        const rows = await readWebQueue();
        return rows
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
          .map(({ createdAt: _c, ...item }) => item);
      }
      const db = await this.getDb();
      const rows = await db.getAllAsync(
        "SELECT clientMutationId, entityType, action, payload, clientTimestamp FROM sync_queue ORDER BY createdAt ASC",
      );
      return rows.map((r: any) => ({
        clientMutationId: r.clientMutationId,
        entityType: r.entityType as SyncEntity,
        action: r.action as SyncAction,
        payload:
          typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload,
        clientTimestamp: r.clientTimestamp,
      }));
    } catch (err: any) {
      if (String(err?.message || err).includes("WEB_OFFLINE_STORE")) {
        useWebStore = true;
        const rows = await readWebQueue();
        return rows
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
          .map(({ createdAt: _c, ...item }) => item);
      }
      console.warn("Error reading sync queue", err);
      return [];
    }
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
    const clientMutationId = customMutationId || generateUUID();
    const clientTimestamp = new Date().toISOString();
    const createdAt = Date.now();
    const item: SyncItem & { createdAt: number } = {
      clientMutationId,
      entityType,
      action,
      payload,
      clientTimestamp,
      createdAt,
    };

    const bumpPendingCount = () => {
      try {
        // Lazy import avoids circular init with useSyncStore
        const { useSyncStore } = require("../store/useSyncStore");
        useSyncStore.getState().refreshPendingCount?.().catch?.(() => {});
      } catch {
        // ignore
      }
    };

    const enqueueWeb = async () => {
      const queue = await readWebQueue();
      if (queue.some((q) => q.clientMutationId === clientMutationId)) {
        const existing = queue.find(
          (q) => q.clientMutationId === clientMutationId,
        )!;
        const { createdAt: _c, ...rest } = existing;
        return rest as SyncItem;
      }
      queue.push(item);
      await writeWebQueue(queue);
      await this.updateLocalEntityCache(entityType, payload);
      bumpPendingCount();
      const { createdAt: _c, ...rest } = item;
      return rest as SyncItem;
    };

    try {
      if (shouldUseWebStore()) {
        return await enqueueWeb();
      }
      const db = await this.getDb();

      const existing = await db.getFirstAsync(
        "SELECT clientMutationId FROM sync_queue WHERE clientMutationId = ?",
        clientMutationId,
      );
      if (existing) {
        return {
          clientMutationId,
          entityType,
          action,
          payload,
          clientTimestamp,
        };
      }

      const payloadJson = JSON.stringify(payload);
      await db.runAsync(
        "INSERT INTO sync_queue (clientMutationId, entityType, action, payload, clientTimestamp, createdAt) VALUES (?, ?, ?, ?, ?, ?)",
        clientMutationId,
        entityType,
        action,
        payloadJson,
        clientTimestamp,
        createdAt,
      );

      await this.updateLocalEntityCache(entityType, payload);
      bumpPendingCount();

      return {
        clientMutationId,
        entityType,
        action,
        payload,
        clientTimestamp,
      };
    } catch (err: any) {
      if (String(err?.message || err).includes("WEB_OFFLINE_STORE")) {
        useWebStore = true;
        return await enqueueWeb();
      }
      throw err;
    }
  }

  /**
   * Removes processed items from the sync queue
   */
  static async removeProcessedMutations(mutationIds: string[]): Promise<void> {
    if (!mutationIds || mutationIds.length === 0) return;
    try {
      if (shouldUseWebStore()) {
        const queue = await readWebQueue();
        const next = queue.filter(
          (q) => !mutationIds.includes(q.clientMutationId),
        );
        await writeWebQueue(next);
        return;
      }
      const db = await this.getDb();
      for (const id of mutationIds) {
        await db.runAsync(
          "DELETE FROM sync_queue WHERE clientMutationId = ?",
          id,
        );
      }
    } catch (err: any) {
      if (String(err?.message || err).includes("WEB_OFFLINE_STORE")) {
        useWebStore = true;
        const queue = await readWebQueue();
        const next = queue.filter(
          (q) => !mutationIds.includes(q.clientMutationId),
        );
        await writeWebQueue(next);
      }
    }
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
      const dataJson = JSON.stringify({ ...payload, isOffline });
      const clientUpdatedAt =
        payload.clientUpdatedAt || new Date().toISOString();

      if (shouldUseWebStore()) {
        const rows = await readWebCache();
        const next = rows.filter((r) => r.key !== key);
        next.unshift({
          key,
          entityType,
          entityId: String(entityId),
          data: dataJson,
          clientUpdatedAt,
          isOffline: isOffline ? 1 : 0,
        });
        await writeWebCache(next.slice(0, 500));
        return;
      }

      const db = await this.getDb();
      await db.runAsync(
        "INSERT OR REPLACE INTO entity_cache (key, entityType, entityId, data, clientUpdatedAt, isOffline) VALUES (?, ?, ?, ?, ?, ?)",
        key,
        entityType,
        String(entityId),
        dataJson,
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

  /**
   * Clears the entire queue and cache
   */
  static async clearAll(): Promise<void> {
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
  }
}
