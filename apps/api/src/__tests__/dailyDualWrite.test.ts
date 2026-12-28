/**
 * PowerSync pilot dual-write: daily_records (JSONB source) and
 * daily_records_sync (mirror) must be written in ONE transaction on
 * create / update / delete, through the model layer every daily
 * write path funnels through. Fake pool only — no live DB.
 */

const queries: Array<{ sql: string; params?: any[] }> = [];
let failMirrorInsert = false;
let storedRow: any = null;

function fakeQuery(sql: string, params?: any[]) {
  queries.push({ sql, params });
  if (failMirrorInsert && sql.includes("INSERT INTO daily_records_sync")) {
    return Promise.reject(new Error("mirror boom"));
  }
  if (/SELECT id, data, created_at, updated_at FROM daily_records/.test(sql)) {
    return Promise.resolve({ rows: storedRow ? [storedRow] : [] });
  }
  return Promise.resolve({ rows: [], rowCount: 1 });
}

jest.mock("../config/postgres", () => ({
  getPostgresPool: () => ({
    query: fakeQuery,
    connect: async () => ({
      query: fakeQuery,
      release: () => {},
    }),
  }),
}));

import { createNeonModel } from "../config/neonModel";
import { mapDailyRecordToMirror } from "../services/dailyRecordSyncMirror";

const DailyRecord = createNeonModel("daily_records");

const baseDoc = {
  id: "daily_test_1",
  batchId: "batch_1",
  shedId: "shed_1",
  date: "2026-12-28",
  feedUsedDayShiftBags: 3,
  feedUsedNightShiftBags: 2,
  mortalityDayShift: 4,
  mortalityNightShift: 1,
  culls: 10,
  liftedBirds: 0,
  feedReceivedBags: 20,
  feedTransferredOutBags: 0,
  openingBirds: 1000,
  closingBirds: 995,
  openingFeedStockBags: 20,
  closingFeedStockBags: 15,
  ageInDays: 1,
  createdBy: "user_1",
};

function sqlList(): string[] {
  return queries.map((q) => q.sql.replace(/\s+/g, " ").trim());
}

beforeEach(() => {
  queries.length = 0;
  failMirrorInsert = false;
  storedRow = null;
  delete process.env.POWERSYNC_DAILY_DUAL_WRITE;
});

describe("mirror mapping rules", () => {
  it("culls are stored but NOT deducted from closing birds", () => {
    const row = mapDailyRecordToMirror({ ...baseDoc, closingBirds: undefined });
    // 1000 - 4 - 1 mortality - 0 lifted = 995; culls 10 ignored.
    expect(row?.closing_birds).toBe(995);
    expect(row?.culls).toBe(10);
  });

  it("feed is bags only, no kg anywhere in the mirror row", () => {
    const row = mapDailyRecordToMirror({ ...baseDoc, feedUsedKg: 250 });
    expect(row?.feed_used_day_bags).toBe(3);
    expect(row?.feed_used_night_bags).toBe(2);
    expect(Object.keys(row || {}).some((k) => /kg/i.test(k))).toBe(false);
  });

  it("legacy totals fall back when shift fields are absent", () => {
    const row = mapDailyRecordToMirror({
      id: "x",
      batchId: "b",
      shedId: "s",
      date: "2026-12-28T00:00:00.000Z",
      mortalityCount: 7,
      feedUsedBags: 5,
    });
    expect(row?.mortality_day).toBe(7);
    expect(row?.feed_used_day_bags).toBe(5);
    expect(row?.date).toBe("2026-12-28");
  });

  it("missing identity maps to null", () => {
    expect(mapDailyRecordToMirror({ id: "x", date: "2026-12-28" })).toBeNull();
  });
});

describe("dual-write through the model layer", () => {
  it("create writes source + mirror in one transaction", async () => {
    await DailyRecord.create({ ...baseDoc });
    const sql = sqlList();
    expect(sql[0]).toContain("CREATE TABLE IF NOT EXISTS daily_records");
    const begin = sql.indexOf("BEGIN");
    const commit = sql.indexOf("COMMIT");
    expect(begin).toBeGreaterThanOrEqual(0);
    expect(commit).toBeGreaterThan(begin);
    const inside = sql.slice(begin, commit);
    expect(inside.some((s) => s.startsWith("INSERT INTO daily_records ("))).toBe(true);
    expect(inside.some((s) => s.startsWith("INSERT INTO daily_records_sync"))).toBe(true);
    expect(inside.some((s) => s.includes("cumulative_mortality = agg.cum_mortality"))).toBe(true);
    const mirrorInsert = queries.find((q) =>
      q.sql.includes("INSERT INTO daily_records_sync"),
    );
    expect(mirrorInsert?.params).toContain("shed_1");
    expect(mirrorInsert?.params).toContain("2026-12-28");
  });

  it("duplicate day save updates the same mirror row and bumps version", async () => {
    storedRow = {
      id: "daily_test_1",
      data: { ...baseDoc },
      created_at: new Date(),
      updated_at: new Date(),
    };
    const doc: any = await DailyRecord.findById("daily_test_1");
    doc.mortalityDayShift = 6;
    queries.length = 0;
    await doc.save();
    const sql = sqlList();
    expect(sql).toContain("BEGIN");
    expect(sql).toContain("COMMIT");
    expect(sql.some((s) => s.startsWith("UPDATE daily_records SET data"))).toBe(true);
    const upsert = sql.find((s) => s.startsWith("INSERT INTO daily_records_sync"));
    expect(upsert).toContain("ON CONFLICT (id) DO UPDATE");
    expect(upsert).toContain("version = daily_records_sync.version + 1");
    // Same batch+date under another id is replaced, never duplicated.
    expect(
      sql.some((s) =>
        s.startsWith("DELETE FROM daily_records_sync WHERE batch_id"),
      ),
    ).toBe(true);
  });

  it("delete removes source and mirror in one transaction", async () => {
    storedRow = {
      id: "daily_test_1",
      data: { ...baseDoc },
      created_at: new Date(),
      updated_at: new Date(),
    };
    await DailyRecord.findByIdAndDelete("daily_test_1");
    const sql = sqlList();
    const begin = sql.indexOf("BEGIN");
    const commit = sql.indexOf("COMMIT");
    const inside = sql.slice(begin, commit);
    expect(inside).toContain("DELETE FROM daily_records WHERE id = $1");
    expect(inside).toContain("DELETE FROM daily_records_sync WHERE id = $1");
  });

  it("mirror failure rolls back the source write too (no silent drift)", async () => {
    failMirrorInsert = true;
    await expect(DailyRecord.create({ ...baseDoc })).rejects.toThrow(
      "mirror boom",
    );
    const sql = sqlList();
    expect(sql).toContain("ROLLBACK");
    expect(sql).not.toContain("COMMIT");
  });

  it("flag off writes only the JSONB source, like before the pilot", async () => {
    process.env.POWERSYNC_DAILY_DUAL_WRITE = "false";
    await DailyRecord.create({ ...baseDoc });
    const sql = sqlList();
    expect(sql.some((s) => s.startsWith("INSERT INTO daily_records ("))).toBe(true);
    expect(sql.some((s) => s.includes("daily_records_sync"))).toBe(false);
    expect(sql).not.toContain("BEGIN");
  });
});
