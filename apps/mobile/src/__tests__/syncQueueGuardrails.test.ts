/**
 * Sync silent-drop guardrails: queue race, error != empty,
 * deterministic payload-replace, DELETE/UPDATE compaction.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { OfflineStore, compactQueue } from "../db/offlineStore";
import { useSyncStore } from "../store/useSyncStore";

const QUEUE_KEY = "@broiler_offline_sync_queue_v1";

describe("sync queue guardrails", () => {
  beforeEach(async () => {
    (Platform as any).OS = "ios";
    OfflineStore.__resetForTests();
    await AsyncStorage.clear();
    await OfflineStore.clearAll();
    useSyncStore.setState({
      isSyncing: false,
      pendingCount: 0,
      queueError: null,
      syncError: null,
      lastSyncResults: null,
    } as any);
  });

  it("concurrent enqueues and a sync removal lose nothing (mutex)", async () => {
    const feed = await OfflineStore.enqueueMutation(
      "DAILY_RECORD" as any,
      "CREATE" as any,
      { date: "2026-12-25", shedId: "shedA", entrySection: "feed", feedUsedDayShiftBags: 2 },
      "daily_feed_2026-12-25_shedA",
    );
    // Chooza save racing feed sync-completion removal + another save.
    await Promise.all([
      OfflineStore.enqueueMutation(
        "DAILY_RECORD" as any,
        "CREATE" as any,
        { date: "2026-12-25", shedId: "shedA", entrySection: "chooza", mortalityDayShift: 20 },
        "daily_chooza_2026-12-25_shedA",
      ),
      OfflineStore.removeProcessedMutations([feed.clientMutationId]),
      OfflineStore.enqueueMutation(
        "EXPENSE" as any,
        "CREATE" as any,
        { id: "exp-1", amount: 100, date: "2026-12-25" },
        "exp-1",
      ),
    ]);
    const queue = await OfflineStore.getQueue();
    const ids = queue.map((q) => q.clientMutationId).sort();
    expect(ids).toEqual(["daily_chooza_2026-12-25_shedA", "exp-1"]);
    expect(
      queue.find((q) => q.clientMutationId.startsWith("daily_chooza"))?.payload
        .mortalityDayShift,
    ).toBe(20);
  });

  it("same deterministic mutation id replaces payload, not drops edit", async () => {
    await OfflineStore.enqueueMutation(
      "DAILY_RECORD" as any,
      "CREATE" as any,
      { date: "2026-12-25", shedId: "shedA", entrySection: "chooza", mortalityDayShift: 20 },
      "daily_chooza_2026-12-25_shedA",
    );
    await OfflineStore.enqueueMutation(
      "DAILY_RECORD" as any,
      "CREATE" as any,
      { date: "2026-12-25", shedId: "shedA", entrySection: "chooza", mortalityDayShift: 18 },
      "daily_chooza_2026-12-25_shedA",
    );
    const queue = await OfflineStore.getQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].payload.mortalityDayShift).toBe(18);
  });

  it("section DELETE cancels pending create of that section only", async () => {
    await OfflineStore.enqueueMutation(
      "DAILY_RECORD" as any, "CREATE" as any,
      { date: "2026-12-25", shedId: "shedA", entrySection: "feed", feedUsedDayShiftBags: 2 },
      "daily_feed_2026-12-25_shedA",
    );
    await OfflineStore.enqueueMutation(
      "DAILY_RECORD" as any, "CREATE" as any,
      { date: "2026-12-25", shedId: "shedA", entrySection: "chooza", mortalityDayShift: 20 },
      "daily_chooza_2026-12-25_shedA",
    );
    await OfflineStore.enqueueMutation(
      "DAILY_RECORD" as any, "DELETE" as any,
      { id: "daily_2026-12-25_shedA", date: "2026-12-25", shedId: "shedA", entrySection: "feed" },
      "daily_delete_feed_2026-12-25_shedA",
    );
    const queue = await OfflineStore.getQueue();
    const ids = queue.map((q) => q.clientMutationId);
    expect(ids).toContain("daily_chooza_2026-12-25_shedA");
    expect(ids).not.toContain("daily_feed_2026-12-25_shedA");
    expect(ids).toContain("daily_delete_feed_2026-12-25_shedA");
  });

  it("expense DELETE cancels pending CREATE so it cannot resurrect", async () => {
    await OfflineStore.enqueueMutation(
      "EXPENSE" as any, "CREATE" as any,
      { id: "exp-9", amount: 500, date: "2026-12-25" },
      "exp-9",
    );
    const removed = await OfflineStore.cancelPendingMutations("EXPENSE", ["exp-9"]);
    expect(removed).toBe(1);
    expect(await OfflineStore.getQueue()).toHaveLength(0);
  });

  it("UPDATE merges into pending CREATE (stays CREATE, newest values)", () => {
    const create: any = {
      clientMutationId: "exp-5", entityType: "EXPENSE", action: "CREATE",
      payload: { id: "exp-5", amount: 100 }, clientTimestamp: "t1", createdAt: 1,
    };
    const update: any = {
      clientMutationId: "exp-5", entityType: "EXPENSE", action: "UPDATE",
      payload: { id: "exp-5", amount: 250 }, clientTimestamp: "t2", createdAt: 2,
    };
    const { queue } = compactQueue([create], update);
    expect(queue).toHaveLength(1);
    expect(queue[0].action).toBe("CREATE");
    expect(queue[0].payload.amount).toBe(250);
  });

  it("corrupt web queue is an error, never empty/synced, and is preserved", async () => {
    (Platform as any).OS = "web";
    OfflineStore.__resetForTests();
    await AsyncStorage.setItem(QUEUE_KEY, "{corrupt-json");
    await expect(OfflineStore.getQueue()).rejects.toThrow();
    // Original payload untouched + quarantined copy exists.
    expect(await AsyncStorage.getItem(QUEUE_KEY)).toBe("{corrupt-json");
    expect(
      await AsyncStorage.getItem(`${QUEUE_KEY}_corrupt`),
    ).toBe("{corrupt-json");
    // Enqueue must not overwrite the stranded queue either.
    await expect(
      OfflineStore.enqueueMutation("EXPENSE" as any, "CREATE" as any, { amount: 1 }, "exp-x"),
    ).rejects.toThrow();
    expect(await AsyncStorage.getItem(QUEUE_KEY)).toBe("{corrupt-json");
    // pendingCount hydration surfaces the error instead of green 0.
    await useSyncStore.getState().refreshPendingCount();
    expect(useSyncStore.getState().queueError).toBeTruthy();
    expect(useSyncStore.getState().syncError).toBeTruthy();
  });

  it("only synced clears queue: conflict/duplicate stay pending", async () => {
    await OfflineStore.enqueueMutation(
      "EXPENSE" as any, "CREATE" as any,
      { id: "exp-c", amount: 10, date: "2026-12-25" },
      "exp-c",
    );
    const originalFetch = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        results: [
          { clientMutationId: "exp-c", status: "conflict", message: "conflict" },
        ],
      }),
    })) as any;
    try {
      const ok = await useSyncStore
        .getState()
        .syncWithServer("http://x", "tok", "user1");
      expect(ok).toBe(false);
      expect(await OfflineStore.getQueue()).toHaveLength(1);
      expect(useSyncStore.getState().pendingCount).toBe(1);
    } finally {
      global.fetch = originalFetch;
    }
  });
});
