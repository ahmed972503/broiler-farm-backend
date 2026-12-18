import AsyncStorage from "@react-native-async-storage/async-storage";
import { OfflineStore } from "../db/offlineStore";
import { useSyncStore } from "../store/useSyncStore";
import { STORAGE_KEY_OFFLINE_EXPENSES } from "../components/worker/history/hooks/useExpenseState";

describe("Phase 7 — EXPENSE OfflineStore + queue isolation", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    OfflineStore.__resetForTests();
    await OfflineStore.clearAll();
    useSyncStore.setState({
      isSyncing: false,
      pendingCount: 0,
      lastSyncTime: null,
      syncError: null,
      lastSyncResults: null,
    });
  });

  it("enqueues offline expense with stable idempotency key", async () => {
    const localId = "exp-1700000000001";
    const item = await OfflineStore.enqueueMutation(
      "EXPENSE",
      "CREATE",
      {
        category: "food_tea",
        amount: 250,
        description: "Staff chai",
        date: "2026-12-17",
        paymentMethod: "cash",
        batchId: null,
      },
      localId,
    );

    expect(item.clientMutationId).toBe(localId);
    expect(item.entityType).toBe("EXPENSE");
    const queue = await OfflineStore.getQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].payload.amount).toBe(250);
  });

  it("persists expense queue across OfflineStore reset (app restart)", async () => {
    const localId = "exp-1700000000002";
    await OfflineStore.enqueueMutation(
      "EXPENSE",
      "CREATE",
      {
        category: "fuel_generator",
        amount: 2000,
        description: "Generator diesel",
        date: "2026-12-17",
        paymentMethod: "cash",
      },
      localId,
    );

    // Simulate process restart: drop in-memory routing, re-read storage
    OfflineStore.__resetForTests();
    const queue = await OfflineStore.getQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].clientMutationId).toBe(localId);
  });

  it("prevents duplicate enqueue with same mutation id (retry)", async () => {
    const localId = "exp-dup-1";
    await OfflineStore.enqueueMutation(
      "EXPENSE",
      "CREATE",
      { category: "misc", amount: 100, description: "A", date: "2026-12-17" },
      localId,
    );
    await OfflineStore.enqueueMutation(
      "EXPENSE",
      "CREATE",
      { category: "misc", amount: 100, description: "A", date: "2026-12-17" },
      localId,
    );
    expect((await OfflineStore.getQueue()).length).toBe(1);
  });

  it("keeps WEIGHT_RECORD and EXPENSE isolated in the same queue", async () => {
    await OfflineStore.enqueueMutation(
      "WEIGHT_RECORD",
      "CREATE",
      {
        batchId: "b1",
        shedId: "s1",
        date: "2026-12-17",
        averageWeightGrams: 900,
        sampleSize: 40,
      },
      "weight_mut_1",
    );
    await OfflineStore.enqueueMutation(
      "EXPENSE",
      "CREATE",
      {
        category: "transport",
        amount: 300,
        description: "Kiraya",
        date: "2026-12-17",
      },
      "exp_mut_1",
    );

    const queue = await OfflineStore.getQueue();
    expect(queue).toHaveLength(2);
    expect(queue.map((q) => q.entityType).sort()).toEqual([
      "EXPENSE",
      "WEIGHT_RECORD",
    ]);

    await OfflineStore.removeProcessedMutations(["weight_mut_1"]);
    const remaining = await OfflineStore.getQueue();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].entityType).toBe("EXPENSE");
  });

  it("does not clear expense queue on server failure; exposes syncError", async () => {
    await OfflineStore.enqueueMutation(
      "EXPENSE",
      "CREATE",
      {
        category: "food_tea",
        amount: 150,
        description: "Nashta",
        date: "2026-12-17",
      },
      "exp-fail-1",
    );

    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: false, status: 503 } as any);

    const ok = await useSyncStore
      .getState()
      .syncWithServer("http://localhost:5000", "tok", "u-1");
    expect(ok).toBe(false);
    expect(useSyncStore.getState().syncError).toMatch(/503/);
    expect((await OfflineStore.getQueue()).length).toBe(1);
  });

  it("does not clear queue on unauthorized (401) sync", async () => {
    await OfflineStore.enqueueMutation(
      "EXPENSE",
      "CREATE",
      {
        category: "misc",
        amount: 50,
        description: "Misc",
        date: "2026-12-17",
      },
      "exp-401",
    );

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: "token missing" }),
    } as any);

    const ok = await useSyncStore
      .getState()
      .syncWithServer("http://localhost:5000", "tok", "u-1");
    expect(ok).toBe(false);
    expect((await OfflineStore.getQueue())[0].clientMutationId).toBe("exp-401");
  });

  it("removes expense after successful sync ack and stores lastSyncResults", async () => {
    await OfflineStore.enqueueMutation(
      "EXPENSE",
      "CREATE",
      {
        category: "maintenance",
        amount: 500,
        description: "Choona",
        date: "2026-12-17",
      },
      "exp-ok-1",
    );

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        results: [
          {
            clientMutationId: "exp-ok-1",
            status: "synced",
            serverId: "srv-expense-99",
          },
        ],
      }),
    } as any);

    const ok = await useSyncStore
      .getState()
      .syncWithServer("http://localhost:5000", "tok", "u-1");
    expect(ok).toBe(true);
    expect(await OfflineStore.getQueue()).toHaveLength(0);
    expect(useSyncStore.getState().lastSyncResults?.[0].serverId).toBe(
      "srv-expense-99",
    );
  });

  it("blocks concurrent sync attempts (second call returns false)", async () => {
    await OfflineStore.enqueueMutation(
      "EXPENSE",
      "CREATE",
      {
        category: "labour",
        amount: 1000,
        description: "Day labour",
        date: "2026-12-17",
      },
      "exp-conc-1",
    );

    useSyncStore.setState({ isSyncing: true });
    const blocked = await useSyncStore
      .getState()
      .syncWithServer("http://localhost:5000", "tok", "u-1");
    expect(blocked).toBe(false);
    expect((await OfflineStore.getQueue()).length).toBe(1);
    useSyncStore.setState({ isSyncing: false });
  });

  it("keeps UI offline expense list in AsyncStorage independently of sync queue", async () => {
    const list = [
      {
        _id: "exp-ui-1",
        amount: 200,
        category: "food_tea",
        date: "2026-12-17",
        pendingSync: true,
      },
    ];
    await AsyncStorage.setItem(STORAGE_KEY_OFFLINE_EXPENSES, JSON.stringify(list));
    await OfflineStore.enqueueMutation(
      "EXPENSE",
      "CREATE",
      {
        category: "food_tea",
        amount: 200,
        description: "Chai",
        date: "2026-12-17",
      },
      "exp-ui-1",
    );

    OfflineStore.__resetForTests();
    const raw = await AsyncStorage.getItem(STORAGE_KEY_OFFLINE_EXPENSES);
    expect(JSON.parse(raw!).length).toBe(1);
    expect((await OfflineStore.getQueue()).length).toBe(1);
  });
});
