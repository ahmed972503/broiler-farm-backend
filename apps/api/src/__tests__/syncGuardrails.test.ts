/**
 * Sync guardrails: section delete, replay delete, zero-wipe,
 * batch split (currentBatchId first), KHARCHA, admin flock scope.
 * In-memory model fakes — no database.
 */
jest.mock("../services/alertService", () => ({
  AlertService: { runAlertSweep: jest.fn(async () => {}) },
}));

jest.mock("../models", () => {
  const stores: Record<string, any[]> = {};
  let seq = 0;
  const matches = (doc: any, query: any): boolean =>
    Object.entries(query || {}).every(([k, v]: [string, any]) => {
      if (k.includes(".")) {
        const [head, tail] = k.split(".");
        return String(doc?.[head]?.[tail] ?? "") === String(v);
      }
      if (v && typeof v === "object" && Array.isArray(v.$in)) {
        return v.$in.map(String).includes(String(doc?.[k] ?? doc?._id ?? ""));
      }
      const actual = k === "id" ? doc?._id : doc?.[k];
      const actualId =
        actual && typeof actual === "object" ? actual.id || actual._id : actual;
      return String(actualId ?? "") === String(v ?? "");
    });
  const makeModel = (name: string) => {
    stores[name] = [];
    const wrap = (doc: any) => {
      if (!doc.save) {
        doc.save = async () => doc;
        doc.toObject = () => ({ ...doc });
      }
      return doc;
    };
    const q = (rows: any): any => {
      const p: any = Promise.resolve(rows);
      p.sort = () => q(rows);
      p.populate = () => q(rows);
      p.limit = () => q(rows);
      p.select = () => q(rows);
      return p;
    };
    return {
      __store: stores[name],
      find: jest.fn((query: any = {}) =>
        q(stores[name].filter((d) => matches(d, query))),
      ),
      findOne: jest.fn(async (query: any = {}) => {
        // newest first, like the real store
        const rows = stores[name].filter((d) => matches(d, query));
        return rows.length ? wrap(rows[rows.length - 1]) : null;
      }),
      findById: jest.fn(async (id: any) => {
        const doc = stores[name].find(
          (d) => String(d._id) === String(id) || String(d.id) === String(id),
        );
        const p: any = Promise.resolve(doc ? wrap(doc) : null);
        p.select = () => p;
        p.populate = () => p;
        return p;
      }),
      create: jest.fn(async (data: any) => {
        const doc = wrap({
          ...data,
          _id: data._id || data.id || `${name}_${++seq}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
        stores[name].push(doc);
        return doc;
      }),
      findByIdAndDelete: jest.fn(async (id: any) => {
        const idx = stores[name].findIndex(
          (d) => String(d._id) === String(id),
        );
        if (idx < 0) return null;
        return stores[name].splice(idx, 1)[0];
      }),
      findByIdAndUpdate: jest.fn(async (id: any, patch: any) => {
        const doc = stores[name].find((d) => String(d._id) === String(id));
        if (doc) Object.assign(doc, patch);
        return doc || null;
      }),
      findOneAndUpdate: jest.fn(async () => null),
      countDocuments: jest.fn(async () => stores[name].length),
    };
  };
  const names = [
    "DailyRecord", "WeightRecord", "VaccinationTask", "MedicineRecord",
    "DailyMedicineSheet", "FeedIssue", "FeedTransfer", "Expense",
    "Attendance", "AuditLog", "FeedStock", "Batch", "Sale", "Shed",
    "DailyKharchaEntry", "FarmSettings",
  ];
  const out: any = {};
  for (const n of names) out[n] = makeModel(n);
  return out;
});

import * as models from "../models";
import { SyncService, sanitizeCreatePayload } from "../services/syncService";
import { DailyRecordController } from "../controllers/dailyRecordController";
import { summarizeFlock } from "@broiler/shared";

const M = models as any;
const store = (name: string) => M[name].__store as any[];

function seedFlock() {
  store("Shed").push({ _id: "shedA", id: "shedA", name: "Shed 1", currentBatchId: "batchNew" });
  store("Batch").push(
    { _id: "batchOld", id: "batchOld", shedId: "shedA", status: "closed", placementDate: "2026-11-01", chicksPlaced: 5000 },
    { _id: "batchNew", id: "batchNew", shedId: "shedA", status: "active", placementDate: "2026-12-21", chicksPlaced: 4980 },
  );
}

const item = (over: any) => ({
  clientMutationId: over.clientMutationId,
  entityType: over.entityType || "DAILY_RECORD",
  action: over.action || "CREATE",
  payload: over.payload,
  clientTimestamp: over.clientTimestamp || new Date().toISOString(),
});
const sync = (items: any[]) =>
  SyncService.processSyncPacket({ items } as any, "user1");

describe("sync guardrails", () => {
  beforeEach(() => {
    for (const name of Object.keys(M)) {
      if (M[name]?.__store) M[name].__store.length = 0;
    }
    seedFlock();
  });

  it("batch split: chooza on closed batch + opening>placed lands on current flock, feed joins same row", async () => {
    const r1 = await sync([
      item({
        clientMutationId: "daily_chooza_2026-12-25_shedA",
        payload: {
          date: "2026-12-25", shedId: "shedA", batchId: "batchOld",
          id: "daily_2026-12-25_shedA", entrySection: "chooza",
          mortalityDayShift: 20, mortalityNightShift: 0, mortalityCount: 20,
          culls: 0, openingBirds: 5000,
        },
      }),
    ]);
    expect(r1[0].status).toBe("synced");
    expect(store("DailyRecord")).toHaveLength(1);
    expect(store("DailyRecord")[0].batchId).toBe("batchNew");
    expect(store("DailyRecord")[0].openingBirds).toBe(4980);
    expect(store("DailyRecord")[0].mortalityCount).toBe(20);

    const r2 = await sync([
      item({
        clientMutationId: "daily_feed_2026-12-25_shedA",
        payload: {
          date: "2026-12-25", shedId: "shedA", batchId: "batchOld",
          id: "daily_2026-12-25_shedA", entrySection: "feed",
          feedUsedDayShiftBags: 2, feedUsedNightShiftBags: 0, feedUsedBags: 2,
          openingFeedStockBags: 20, feedReceivedBags: 0, feedTransferredOutBags: 0,
        },
      }),
    ]);
    expect(r2[0].status).toBe("synced");
    expect(store("DailyRecord")).toHaveLength(1);
    expect(store("DailyRecord")[0].mortalityCount).toBe(20);
    expect(store("DailyRecord")[0].feedUsedBags).toBe(2);
  });

  it("pre-placement entry stays on old flock, never relinked", async () => {
    await sync([
      item({
        clientMutationId: "old-1",
        payload: {
          date: "2026-12-20", shedId: "shedA", batchId: "batchOld",
          entrySection: "chooza", mortalityDayShift: 20, mortalityCount: 20,
          openingBirds: 5000,
        },
      }),
    ]);
    expect(store("DailyRecord")[0].batchId).toBe("batchOld");
  });

  it("zero-wipe: no-entrySection payload with zeroed other section keeps stored values", async () => {
    store("DailyRecord").push({
      _id: "row1", batchId: "batchNew", shedId: "shedA", date: "2026-12-25",
      mortalityDayShift: 20, mortalityNightShift: 0, mortalityCount: 20, mortality24h: 20,
      feedUsedDayShiftBags: 2, feedUsedNightShiftBags: 0, feedUsedBags: 2,
      openingBirds: 4980, openingFeedStockBags: 20, feedReceivedBags: 0,
      feedTransferredOutBags: 0, culls: 0, liftedBirds: 0,
      save: async function () { return this; },
    });
    // Daily-Entry-style full payload: feed real, mortality zeroed.
    await sync([
      item({
        clientMutationId: "full-1",
        payload: {
          date: "2026-12-25", shedId: "shedA", batchId: "batchNew",
          feedUsedDayShiftBags: 3, feedUsedNightShiftBags: 0, feedUsedBags: 3,
          mortalityDayShift: 0, mortalityNightShift: 0, mortalityCount: 0,
          openingFeedStockBags: 20, openingBirds: 4980,
        },
      }),
    ]);
    expect(store("DailyRecord")[0].mortalityCount).toBe(20);
    expect(store("DailyRecord")[0].feedUsedBags).toBe(3);
  });

  it("section delete zeroes only that section; row deleted only when both empty", async () => {
    store("DailyRecord").push({
      _id: "row1", batchId: "batchNew", shedId: "shedA", date: "2026-12-25",
      mortalityDayShift: 20, mortalityNightShift: 0, mortalityCount: 20, mortality24h: 20,
      feedUsedDayShiftBags: 2, feedUsedNightShiftBags: 0, feedUsedBags: 2,
      feedReceivedBags: 0, feedTransferredOutBags: 0, openingFeedStockBags: 20,
      openingBirds: 4980, culls: 0, liftedBirds: 0,
      save: async function () { return this; },
    });
    await sync([
      item({
        clientMutationId: "del-feed-1", action: "DELETE",
        payload: { id: "row1", date: "2026-12-25", shedId: "shedA", entrySection: "feed" },
      }),
    ]);
    expect(store("DailyRecord")).toHaveLength(1);
    expect(store("DailyRecord")[0].feedUsedBags).toBe(0);
    expect(store("DailyRecord")[0].mortalityCount).toBe(20);

    await sync([
      item({
        clientMutationId: "del-chooza-1", action: "DELETE",
        payload: { id: "row1", date: "2026-12-25", shedId: "shedA", entrySection: "chooza" },
      }),
    ]);
    expect(store("DailyRecord")).toHaveLength(0);
  });

  it("replay delete cannot kill recreated row; date-only delete deletes nothing", async () => {
    store("DailyRecord").push({
      _id: "row1", batchId: "batchNew", shedId: "shedA", date: "2026-12-25",
      mortalityCount: 20, save: async function () { return this; },
    });
    const del = item({
      clientMutationId: "del-whole-1", action: "DELETE",
      payload: { id: "row1", date: "2026-12-25", shedId: "shedA" },
    });
    await sync([del]);
    expect(store("DailyRecord")).toHaveLength(0);
    // Worker re-enters the day.
    store("DailyRecord").push({
      _id: "row2", batchId: "batchNew", shedId: "shedA", date: "2026-12-25",
      mortalityCount: 20, save: async function () { return this; },
    });
    const replay = await sync([del]);
    expect(replay[0].status).toBe("synced");
    expect(replay[0].message).toContain("idempotently");
    expect(store("DailyRecord")).toHaveLength(1);
    expect(store("DailyRecord")[0]._id).toBe("row2");

    // Local-id delete without shed scope must not guess by date.
    await sync([
      item({
        clientMutationId: "del-date-only", action: "DELETE",
        payload: { id: "daily_2026-12-25_shedA", date: "2026-12-25" },
      }),
    ]);
    expect(store("DailyRecord")).toHaveLength(1);
  });

  it("KHARCHA sync create/update; non-daily delete/update without id is error, not silent synced", async () => {
    const created = await sync([
      item({
        clientMutationId: "kh-1", entityType: "KHARCHA",
        payload: { date: "2026-12-25", description: "Diesel", amount: 1000, batchId: "batchNew", shedId: "shedA" },
      }),
    ]);
    expect(created[0].status).toBe("synced");
    expect(store("DailyKharchaEntry")).toHaveLength(1);
    const khId = store("DailyKharchaEntry")[0]._id;
    const updated = await sync([
      item({
        clientMutationId: "kh-2", entityType: "DAILY_KHARCHA", action: "UPDATE",
        payload: { id: khId, date: "2026-12-25", description: "Diesel", amount: 1200, batchId: "batchNew" },
      }),
    ]);
    expect(updated[0].status).toBe("synced");
    expect(store("DailyKharchaEntry")[0].amount).toBe(1200);

    const badDelete = await sync([
      item({ clientMutationId: "bad-del", entityType: "EXPENSE", action: "DELETE", payload: {} }),
    ]);
    expect(badDelete[0].status).toBe("error");
    const badUpdate = await sync([
      item({ clientMutationId: "bad-upd", entityType: "SALE", action: "UPDATE", payload: { birdsSold: 10 } }),
    ]);
    expect(badUpdate[0].status).toBe("error");
    expect(store("Sale")).toHaveLength(0);
  });

  it("admin Daily Records scope=current total matches dashboard, old row excluded", async () => {
    store("DailyRecord").push(
      { _id: "oldRow", batchId: "batchOld", shedId: "shedA", date: "2026-12-20", mortalityDayShift: 20, mortalityCount: 20, mortality24h: 20, openingBirds: 5000, feedUsedBags: 0 },
      { _id: "newRow", batchId: "batchNew", shedId: "shedA", date: "2026-12-25", mortalityDayShift: 0, mortalityCount: 0, mortality24h: 0, openingBirds: 4980, feedUsedBags: 0 },
    );
    let body: any = null;
    const res: any = {
      json: (b: any) => { body = b; },
      status: () => res,
    };
    await DailyRecordController.getDailyRecords(
      { query: { scope: "current" }, user: { role: "admin" } } as any,
      res,
    );
    expect(body.success).toBe(true);
    expect(body.data.map((r: any) => r._id)).toEqual(["newRow"]);
    expect(body.excludedCount).toBe(1);
    const dashboardTotal = summarizeFlock(store("DailyRecord"), {
      batchId: "batchNew", shedId: "shedA",
      placementDate: "2026-12-21", chicksPlaced: 4980,
    }).totalMortality;
    expect(body.totalMortality).toBe(dashboardTotal);
    expect(body.totalMortality).toBe(0);
  });

  it("RECORD_GONE: serverId deleted feed/expense/kharcha/daily never resurrects", async () => {
    const cases=[
      item({clientMutationId:"gone-feed",entityType:"FEED_ISSUE",payload:{serverId:"feed_issue_deleted",shedId:"shedA",batchId:"batchNew",bags:2,date:"2026-12-25"}}),
      item({clientMutationId:"gone-exp",entityType:"EXPENSE",payload:{serverId:"expense_deleted",amount:100,category:"food_tea",date:"2026-12-25",description:"Tea"}}),
      item({clientMutationId:"gone-kh",entityType:"KHARCHA",payload:{serverId:"kharcha_deleted",shedId:"shedA",batchId:"batchNew",amount:100,date:"2026-12-25",description:"Tea"}}),
      item({clientMutationId:"gone-daily",entityType:"DAILY_RECORD",payload:{serverId:"daily_deleted",shedId:"shedA",batchId:"batchNew",date:"2026-12-25",mortalityCount:1}}),
    ];
    const r=await sync(cases);
    expect(r.every((x:any)=>x.status==="error"&&x.code==="RECORD_GONE")).toBe(true);
    expect(store("FeedIssue")).toHaveLength(0); expect(store("Expense")).toHaveLength(0);
    expect(store("DailyKharchaEntry")).toHaveLength(0); expect(store("DailyRecord")).toHaveLength(0);
  });
  it("new local entry without serverId creates; client id stripped", async () => {
    expect(sanitizeCreatePayload({id:"daily_x",_id:"x",serverId:"y",bags:1})).toEqual({bags:1});
    const r=await sync([item({clientMutationId:"new-exp",entityType:"EXPENSE",payload:{id:"exp-1",amount:100,category:"food_tea",date:"2026-12-25",description:"Tea"}})]);
    expect(r[0].status).toBe("synced"); expect(store("Expense")).toHaveLength(1);
  });
});
