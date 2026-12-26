import { summarizeFlock } from "@broiler/shared";
import { mergeDailyRecordSources } from "../utils/dailyRecordMerge";

/**
 * 2026-12-26 clash invariant: Today ledger and Daily Register read
 * the same merged rows, so today live birds = register close birds.
 */
describe("mergeDailyRecordSources: today = daily register", () => {
  const window = {
    batchId: "batch-02",
    shedId: "shed-1",
    placementDate: "2026-12-20",
    chicksPlaced: 5000,
    todayStr: "2026-12-26",
  };
  const server = [
    { id: "old", batchId: "batch-01", shedId: "shed-1", date: "2026-12-20", openingBirds: 5500, mortalityCount: 20 },
    { id: "d2", batchId: "batch-02", shedId: "shed-1", date: "2026-12-21", openingBirds: 5000, mortalityCount: 20, feedUsedBags: 2 },
    { id: "d6", batchId: "batch-02", shedId: "shed-1", date: "2026-12-25", openingBirds: 4980, mortalityCount: 20, feedUsedBags: 2 },
    { id: "d7", batchId: "batch-02", shedId: "shed-1", date: "2026-12-26", openingBirds: 4960, mortalityCount: 20, feedUsedBags: 2 },
  ];

  it("duplicate date format + old flock count once: live = close = 4,940", () => {
    const rows = mergeDailyRecordSources(
      [...server, { ...server[3], id: "d7-dup", date: "26-Dec-2026" }],
      [],
      window,
    );
    expect(rows).toHaveLength(3);
    const summary = summarizeFlock(rows, window);
    expect(summary.totalMortality).toBe(60);
    expect(summary.liveBirds).toBe(4940);
    expect(5000 - summary.totalMortality - summary.totalLifted).toBe(
      summary.liveBirds,
    );
  });

  it("pending offline entry overlays server; stale cache does not", () => {
    // Entry saved in Daily Register, not yet synced: both screens
    // must show it (pending mutation), keeping the server row id.
    const pending = [
      {
        entityType: "DAILY_RECORD",
        action: "CREATE",
        payload: {
          id: "daily_2026-12-26_shed-1",
          shedId: "shed-1",
          batchId: "batch-02",
          date: "2026-12-26",
          mortalityDayShift: 10,
          mortalityNightShift: 10,
          mortalityCount: 20,
          entrySection: "chooza",
        },
      },
    ];
    const rows = mergeDailyRecordSources(server.slice(0, 3), pending, window);
    expect(rows).toHaveLength(3);
    expect(rows[1].id).toBe("d6");
    expect(rows[2].mortalityCount).toBe(20);
    expect(summarizeFlock(rows, window).liveBirds).toBe(4940);
  });

  it("pending delete removes the day on both screens", () => {
    const pending = [
      {
        entityType: "DAILY_RECORD",
        action: "DELETE",
        payload: { id: "d7", shedId: "shed-1", date: "2026-12-26" },
      },
    ];
    const rows = mergeDailyRecordSources(server, pending, window);
    expect(rows).toHaveLength(2);
    expect(summarizeFlock(rows, window).liveBirds).toBe(4960);
  });
});
