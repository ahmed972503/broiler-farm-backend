import {
  summarizeFlock,
  recordMortality,
  isFlockRecord,
  sumExpenses,
  summarizeSales,
  summarizeFeedStock,
  summarizeShedFeed,
  summarizeFeedReconciliation,
  feedStockForDate,
  overlayFeedStock,
  flockDayNumber,
  overlayDayNumbers,
  vaccinationDueDate,
  recordDateKey,
  recordFeedBags,
  summarizeBuyers,
  calculateFlockPnLCost,
  calculateMedicineSheetStock,
  weekDateRange,
  filterActiveFlocks,
  calculateWeeklyFlockSummaryRow,
  birdCountsForDate,
  overlayBirdCounts,
  bagsToKg,
  salaryLedger,
  calculateSalaryMonth,
} from "./index";
import { CreateSaleSchema, CreateBuyerSchema } from "../schemas";

/**
 * Strict guardrail invariants (2026-12-25). These encode the exact
 * failures the owner caught: admin 4,940 vs worker 4,960, dashboard
 * expenses Rs 0, old-flock entry counted in the new flock.
 */
describe("guardrails: one formula, one source", () => {
  const window = {
    batchId: "batch-02",
    shedId: "shed-1",
    placementDate: "2026-12-20",
    chicksPlaced: 5000,
    todayStr: "2026-12-25",
  };
  const records = [
    // Old flock Day-1 row left in shed register: must NEVER count.
    { id: "old", batchId: "batch-01", shedId: "shed-1", date: "2026-12-20", openingBirds: 5500, mortalityCount: 20, mortality24h: 20 },
    { id: "d2", batchId: "batch-02", shedId: "shed-1", date: "2026-12-21", openingBirds: 5000, mortalityDayShift: 10, mortalityNightShift: 10, mortalityCount: 20, mortality24h: 20 },
    // Stale batchId but this flock's entry (25-Dec): must count.
    { id: "d6", batchId: "stale-id", shedId: "shed-1", date: "2026-12-25", openingBirds: 4980, mortalityDayShift: 10, mortalityNightShift: 10, mortalityCount: 20, mortality24h: 20 },
  ];

  it("admin birds = worker birds = 4,960 (old-flock excluded)", () => {
    const admin = summarizeFlock(records, window);
    const worker = summarizeFlock([...records].reverse(), window);
    expect(admin.liveBirds).toBe(4960);
    expect(worker.liveBirds).toBe(admin.liveBirds);
    expect(admin.totalMortality).toBe(40);
    expect(admin.records).toHaveLength(2);
  });

  it("ledger totals = live birds", () => {
    const s = summarizeFlock(records, window);
    expect(5000 - s.totalMortality - s.totalLifted).toBe(s.liveBirds);
  });

  it("mortality day+night never double counted", () => {
    expect(recordMortality({ mortalityCount: 20, mortality24h: 20, mortalityDayShift: 10, mortalityNightShift: 10 })).toBe(20);
    expect(recordMortality({ mortalityDayShift: 10, mortalityNightShift: 10 })).toBe(20);
    expect(recordMortality({ mortality24h: 7 })).toBe(7);
  });

  it("culls are not deducted", () => {
    const s = summarizeFlock(
      [{ batchId: "batch-02", shedId: "shed-1", date: "2026-12-21", openingBirds: 5000, mortalityCount: 40, culls: 30, liftedBirds: 0 }],
      window,
    );
    expect(s.liveBirds).toBe(4960);
    expect(s.totalCulls).toBe(30);
  });

  it("strict flock identity: other flock / other shed excluded", () => {
    expect(isFlockRecord({ batchId: "batch-01", shedId: "shed-1", date: "2026-12-19", openingBirds: 5500 }, window)).toBe(false);
    expect(isFlockRecord({ batchId: "batch-02", shedId: "shed-9", date: "2026-12-21", openingBirds: 5000 }, window)).toBe(false);
    expect(isFlockRecord({ batchId: "batch-02", shedId: "shed-1", date: "2026-12-21", openingBirds: 5000 }, window)).toBe(true);
  });

  it("duplicate same-day rows count once", () => {
    const dup = [...records, { ...records[1], id: "d2-dup" }];
    expect(summarizeFlock(dup, window).liveBirds).toBe(4960);
  });

  it("dashboard expenses = admin expenses + kharcha total", () => {
    const admin = [{ id: "e1", amount: 1000 }, { id: "e2", amount: 500 }];
    const kharcha = [{ id: "k1", amount: 250 }, { id: "k1", amount: 250 }];
    expect(sumExpenses(admin, kharcha)).toBe(1750);
    expect(sumExpenses([], kharcha)).toBe(250);
    expect(sumExpenses(admin, [])).toBe(1500);
  });

  it("sales summary: revenue, cash, receivables agree", () => {
    const s = summarizeSales([
      { totalAmount: 1000, amountPaid: 400, balanceAmount: 600 },
      { totalAmount: 500, amountPaid: 500 },
    ]);
    expect(s).toEqual({ revenue: 1500, cashReceived: 900, receivables: 600 });
  });

  it("feed is one single stock, bags only (no kg anywhere)", () => {
    const stock = summarizeFeedStock([
      { currentBags: 10, currentKg: 500 },
      { currentBags: 5, currentKg: 250 },
    ]);
    expect(stock).toEqual({ currentBags: 15 });
    expect(Object.keys(stock).some((k) => /kg/i.test(k))).toBe(false);
  });

  it("shed feed: issued 20, used 0 => remaining 20 everywhere", () => {
    const issues=[{id:"i1",batchId:"batch-02",shedId:"shed-1",date:"2026-12-21",bags:20}];
    const recs=[{batchId:"batch-02",shedId:"shed-1",date:"2026-12-21",openingBirds:5000,feedUsedBags:0,closingFeedStockBags:0}];
    const admin=summarizeShedFeed(issues,recs,window);
    const worker=summarizeShedFeed(issues,[...recs].reverse(),window);
    expect(admin.remainingBags).toBe(20);
    expect(worker.remainingBags).toBe(20);
    expect(admin.ledger[admin.ledger.length-1].sfClose).toBe(20);
  });

  it("shed feed: used X => remaining 20-X, stock-in not double counted", () => {
    const issues=[{batchId:"batch-02",shedId:"shed-1",date:"2026-12-21",bags:20}];
    const recs=[
      {batchId:"batch-02",shedId:"shed-1",date:"2026-12-21",openingBirds:5000,feedReceivedBags:20,feedUsedDayShiftBags:2,feedUsedNightShiftBags:1},
      {batchId:"batch-02",shedId:"shed-1",date:"2026-12-25",openingBirds:4980,feedUsedBags:2},
    ];
    const s=summarizeShedFeed(issues,recs,window);
    expect(s.inboundBags).toBe(20);
    expect(s.usedBags).toBe(5);
    expect(s.remainingBags).toBe(15);
    expect(s.ledger.map((r:any)=>r.sfClose)).toEqual([17,15]);
  });

  it("shed feed: other flock issue excluded, received-only still counts", () => {
    const s=summarizeShedFeed(
      [{batchId:"batch-01",shedId:"shed-1",date:"2026-12-20",bags:99}],
      [{batchId:"batch-02",shedId:"shed-1",date:"2026-12-21",openingBirds:5000,feedReceivedBags:10,feedUsedBags:3}],
      window,
    );
    expect(s.remainingBags).toBe(7);
  });

  it("shed feed: opening, transfer out, future/other-shed issues", () => {
    const s=summarizeShedFeed(
      [
        {shedId:"shed-1",date:"2026-12-19",bags:50},
        {batchId:"batch-02",shedId:"shed-9",date:"2026-12-21",bags:50},
        {batchId:"batch-02",shedId:"shed-1",date:"2026-12-26",bags:50},
        {batchId:"batch-02",shedId:"shed-1",date:"2026-12-22",bags:10},
      ],
      [{batchId:"batch-02",shedId:"shed-1",date:"2026-12-22",openingBirds:5000,feedUsedBags:4,feedTransferredOutBags:1}],
      window, 5,
    );
    expect(s.issuedBags).toBe(10);
    expect(s.remainingBags).toBe(10);
    expect(summarizeShedFeed([],[],window).remainingBags).toBe(0);
    expect(summarizeShedFeed(null as any,null as any).ledger).toEqual([]);
  });

  it("feed ledger: available = IN - OUT = Today remaining (170/0/0 bug)", () => {
    // Old-flock/no-scope issues must not inflate IN; available must
    // never be a stored closing that disagrees with IN-OUT.
    const issues=[
      {batchId:"batch-01",shedId:"shed-1",date:"2026-11-20",bags:150},
      {batchId:"batch-02",shedId:"shed-1",date:"2026-12-21",bags:20},
    ];
    const recs=[{batchId:"batch-02",shedId:"shed-1",date:"2026-12-25",openingBirds:4980,feedUsedBags:0,closingFeedStockBags:0}];
    const s=summarizeShedFeed(issues,recs,window);
    expect(s.totalInBags).toBe(20);
    expect(s.totalOutBags).toBe(0);
    expect(s.availableBags).toBe(s.totalInBags - s.totalOutBags);
    expect(s.availableBags).toBe(20);
    expect(s.availableBags).toBe(s.remainingBags);
  });

  it("sale lifting deducts from live birds everywhere", () => {
    const s=summarizeFlock(records,{...window,salesLiftedBirds:1000});
    expect(s.totalLifted).toBe(1000);
    expect(s.liveBirds).toBe(3960);
  });

  it("flock day same everywhere, from placement", () => {
    expect(flockDayNumber("2026-12-21","2026-12-21")).toBe(1);
    expect(flockDayNumber("2026-12-21","2026-12-25")).toBe(5);
    expect(flockDayNumber("2026-12-20","2026-12-25")).toBe(6);
    expect(flockDayNumber(null,"2026-12-25")).toBeNull();
    expect(flockDayNumber("2026-12-21",null)).toBeNull();
    // Before placement: no authentic day, never clamped Day 1.
    expect(flockDayNumber("2026-12-21","2026-12-20")).toBeNull();
    // Week boundary: Day 7 = placement+6, Day 8 starts Week 2.
    expect(flockDayNumber("2026-12-21","2026-12-27")).toBe(7);
    expect(flockDayNumber("2026-12-21","2026-12-28")).toBe(8);
  });

  it("day label overlay: placement shift relabels stored rows, client label ignored", () => {
    // COBB-02 live case: placement corrected 20->21 Dec, stored
    // 25-Dec row still said D6; derived label must be Day 5.
    const rows = [
      { id: "r1", batchId: "cobb-02", date: "2026-12-25", ageInDays: 6, dayNumber: 6 },
      { id: "r2", batchId: "cobb-02", date: "2026-12-21", ageInDays: 99, dayNumber: 99 },
      // Closed flock derives from its OWN placement, never relinked.
      { id: "old", batchId: "cobb-01", date: "2026-12-20", ageInDays: 1, dayNumber: 1 },
      // Before its flock's placement: null, never fake Day 1.
      { id: "pre", batchId: "cobb-02", date: "2026-12-20", ageInDays: 1, dayNumber: 1 },
    ];
    const placement: Record<string, string> = {
      "cobb-02": "2026-12-21",
      "cobb-01": "2026-12-14",
    };
    const out = overlayDayNumbers(rows, (r) => placement[r.batchId]);
    expect(out[0].ageInDays).toBe(5);
    expect(out[0].dayNumber).toBe(5);
    expect(out[1].ageInDays).toBe(1);
    expect(out[2].ageInDays).toBe(7);
    expect(out[3].ageInDays).toBeNull();
    expect((out[3] as any).beforePlacement).toBe(true);
  });

  it("today live = daily register close (duplicate date format + old flock)", () => {
    // 2026-12-26 clash: Daily Register showed 4 rows / mortality 80 /
    // close 4,920 while Today ledger showed 3 days / 60 / live 4,940
    // for the same flock. Same rows, same window, same formula must
    // give one answer on both screens (and admin).
    const w = { ...window, todayStr: "2026-12-26" };
    const rows = [
      // Old-flock row on placement date: never counts.
      { id: "old", batchId: "batch-01", shedId: "shed-1", date: "2026-12-20", openingBirds: 5500, mortalityCount: 20 },
      { id: "d2", batchId: "batch-02", shedId: "shed-1", date: "2026-12-21", openingBirds: 5000, mortalityDayShift: 10, mortalityNightShift: 10, mortalityCount: 20 },
      { id: "d6", batchId: "batch-02", shedId: "shed-1", date: "2026-12-25", openingBirds: 4980, mortalityDayShift: 10, mortalityNightShift: 10, mortalityCount: 20 },
      { id: "d7", batchId: "batch-02", shedId: "shed-1", date: "2026-12-26", openingBirds: 4960, mortalityDayShift: 10, mortalityNightShift: 10, mortalityCount: 20 },
      // Same calendar day saved in display format: one entry, not two.
      { id: "d7-dup", batchId: "batch-02", shedId: "shed-1", date: "26-Dec-2026", openingBirds: 4960, mortalityCount: 20 },
    ];
    const today = summarizeFlock(rows, w);
    const register = summarizeFlock([...rows].reverse(), w);
    expect(recordDateKey("26-Dec-2026")).toBe("2026-12-26");
    expect(today.records).toHaveLength(3);
    expect(today.totalMortality).toBe(60);
    expect(today.liveBirds).toBe(4940);
    // Daily Register close = placed - total mortality - lifted.
    const registerClose = 5000 - register.totalMortality - register.totalLifted;
    expect(registerClose).toBe(today.liveBirds);
    expect(register.records.map((r: any) => recordDateKey(r.date))).toEqual(
      today.records.map((r: any) => recordDateKey(r.date)),
    );
  });

  it("feed today: day+night = 4 bags on Dashboard and Sheds, bags only", () => {
    // Shed 2/3 2026-12-26: 2 day + 2 night bags.
    const row = { date: "26-Dec-2026", feedUsedDayShiftBags: 2, feedUsedNightShiftBags: 2, feedUsedBags: 4, feedUsedKg: 0 };
    expect(recordDateKey(row.date)).toBe("2026-12-26");
    expect(recordFeedBags(row)).toBe(4);
    expect(recordFeedBags({ feedUsed24hBags: 4 })).toBe(4);
    // Legacy kg-only row derives bags internally, never shows kg.
    expect(recordFeedBags({ feedUsedKg: 200 })).toBe(4);
    expect(
      recordFeedBags({ feedUsedKg: 200, feedUsedDayShiftBags: 2, feedUsedNightShiftBags: 2 }),
    ).toBe(4);
  });

  it("live COBB-02 shape: Dec20 old row out, Dec25 stale-opening row in, mort 0 live 5000", () => {
    const w = { batchId: "batch-02", shedId: "shed-1", placementDate: "2026-12-20", chicksPlaced: 5000, todayStr: "2026-12-26" };
    const rows = [
      { id: "old", batchId: "batch-02", shedId: "shed-1", date: "2026-12-20", openingBirds: 6000, closingBirds: 5980, mortalityCount: 20 },
      { id: "d6", batchId: "batch-02", shedId: "shed-1", date: "2026-12-25", openingBirds: 5980, closingBirds: 5980, mortalityCount: 0 },
    ];
    const s2 = summarizeFlock(rows, w);
    expect(s2.records.map((r: any) => r.id)).toEqual(["d6"]);
    expect(s2.totalMortality).toBe(0);
    expect(s2.liveBirds).toBe(5000);
  });

  it("shed isolation: one shed data never counts in another, empty shed zero", () => {
    const rows = [
      { id: "s1", batchId: "b1", shedId: "shed-1", date: "2026-12-25", openingBirds: 5000, mortalityCount: 20, feedUsedKg: 1000 },
      { id: "s4", batchId: "b4", shedId: "shed-4", date: "2026-12-25", openingBirds: 0, mortalityCount: 0 },
    ];
    const shed4 = summarizeFlock(rows, { batchId: "b4", shedId: "shed-4", placementDate: "2026-12-25", chicksPlaced: 0, todayStr: "2026-12-26" });
    expect(shed4.totalMortality).toBe(0);
    expect(shed4.liveBirds).toBe(0);
    expect(shed4.totalFeedBags).toBe(0);
    const shed1 = summarizeFlock(rows, { batchId: "b1", shedId: "shed-1", placementDate: "2026-12-20", chicksPlaced: 5000, todayStr: "2026-12-26" });
    expect(shed1.totalMortality).toBe(20);
    expect(shed1.liveBirds).toBe(4980);
  });

  it("vaccination due date: placement = Day 1, never a day late", () => {
    // 21-Dec placement: Day 1 vaccine due 21-Dec, Day 5 due 25-Dec
    // (not 26-Dec), Day 7 due 27-Dec.
    expect(vaccinationDueDate("2026-12-21", 1)).toBe("2026-12-21");
    expect(vaccinationDueDate("2026-12-21", 5)).toBe("2026-12-25");
    expect(vaccinationDueDate("2026-12-21", 7)).toBe("2026-12-27");
    // Inverse identity with flockDayNumber for every schedule day,
    // including across a month boundary.
    for (const day of [1, 5, 7, 11, 18, 22, 28, 42]) {
      expect(flockDayNumber("2026-12-21", vaccinationDueDate("2026-12-21", day))).toBe(day);
    }
    expect(vaccinationDueDate("2026-12-30", 5)).toBe("2027-01-03");
    // Placement corrected a day later shifts every due date a day.
    expect(vaccinationDueDate("2026-12-22", 5)).toBe("2026-12-26");
    expect(vaccinationDueDate(null, 5)).toBeNull();
    expect(vaccinationDueDate("2026-12-21", 0)).toBeNull();
  });

  // Owner rule 2026-12-26: opening stock ONLY from authentic server
  // data (dispatch + daily records), never mobile/local numbers.
  // Shed 3: 20 issued 25-Dec, first entry 26-Dec used 4, form sent
  // opening 0 from empty local log -> stored 0 vs Dashboard 16.
  describe("authentic opening stock (server ledger only)", () => {
    const w3 = {
      batchId: "cobb-04",
      shedId: "shed-3",
      placementDate: "2026-12-25",
      chicksPlaced: 6000,
      todayStr: "2026-12-27",
    };
    const issues3 = [
      { id: "i1", batchId: "cobb-04", shedId: "shed-3", date: "2026-12-25", bags: 10 },
      { id: "i2", batchId: "cobb-04", shedId: "shed-3", date: "2026-12-25", bags: 10 },
    ];
    // Stored row exactly as the bug left it: opening/closing 0.
    const stored26 = {
      id: "r26", batchId: "cobb-04", shedId: "shed-3", date: "2026-12-26",
      openingBirds: 6000, openingFeedStockBags: 0, closingFeedStockBags: 0,
      feedUsedDayShiftBags: 2, feedUsedNightShiftBags: 2, feedReceivedBags: 0,
    };

    it("dispatch day before first entry: opening 20, closing 16, tomorrow opening 16", () => {
      const day = feedStockForDate(issues3, [], w3, "2026-12-26", {
        feedUsedDayShiftBags: 2, feedUsedNightShiftBags: 2,
        openingFeedStockBags: 0, closingFeedStockBags: 0, // client local numbers ignored
      });
      expect(day.sfOpen).toBe(20);
      expect(day.stockInBags).toBe(0);
      expect(day.sfClose).toBe(16);
      const tomorrow = feedStockForDate(issues3, [stored26], w3, "2026-12-27");
      expect(tomorrow.sfOpen).toBe(16);
      // Dashboard remaining identity: opening - used = remaining.
      expect(
        summarizeShedFeed(issues3, [stored26], w3).remainingBags,
      ).toBe(day.sfClose);
    });

    it("read overlay repairs stored 0 row on every surface", () => {
      const [row] = overlayFeedStock([stored26], issues3, w3);
      expect(row.openingFeedStockBags).toBe(20);
      expect(row.closingFeedStockBags).toBe(16);
      expect(row.sfOpen).toBe(20);
      expect(row.sfClose).toBe(16);
    });

    it("same dispatch returned by shed + batch queries counts once (Reports register Op 20 not 40)", () => {
      // Reports daily register fetches issues by shedId AND by
      // batchId and concatenates: each dispatch row (tagged with
      // both) arrives twice. Live 2026-12-26: register Op 40 /
      // Cls 36 vs Edit SF Open 20 / Dashboard remaining 16.
      const doubled = [...issues3, ...issues3];
      const [row] = overlayFeedStock([stored26], doubled, w3);
      expect(row.openingFeedStockBags).toBe(20);
      expect(row.closingFeedStockBags).toBe(16);
      const summary = summarizeShedFeed(doubled, [stored26], w3);
      expect(summary.issuedBags).toBe(20);
      expect(summary.remainingBags).toBe(16);
      expect(summary.remainingBags).toBe(row.closingFeedStockBags);
      // Second shed/flock isolation under the same doubled input:
      // Shed 2 COBB-03 issued 10, used 4 -> Op 10 / Cls 6, and
      // Shed 3 bags never leak into it.
      const w2 = {
        batchId: "cobb-03", shedId: "shed-2",
        placementDate: "2026-12-25", chicksPlaced: 5000,
        todayStr: "2026-12-27",
      };
      const issues2 = [
        { id: "j1", batchId: "cobb-03", shedId: "shed-2", date: "2026-12-25", bags: 10 },
      ];
      const stored2 = {
        id: "r2", batchId: "cobb-03", shedId: "shed-2", date: "2026-12-26",
        openingBirds: 5000, openingFeedStockBags: 0, closingFeedStockBags: 0,
        feedUsedDayShiftBags: 2, feedUsedNightShiftBags: 2, feedReceivedBags: 0,
      };
      const [row2] = overlayFeedStock(
        [stored2], [...issues2, ...issues2, ...doubled], w2,
      );
      expect(row2.openingFeedStockBags).toBe(10);
      expect(row2.closingFeedStockBags).toBe(6);
    });

    it("same-day dispatch lands as stock-in, opening stays previous close", () => {
      const day = feedStockForDate(
        [{ batchId: "cobb-04", shedId: "shed-3", date: "2026-12-26", bags: 20 }],
        [], w3, "2026-12-26",
        { feedUsedDayShiftBags: 2, feedUsedNightShiftBags: 2 },
      );
      expect(day.sfOpen).toBe(0);
      expect(day.stockInBags).toBe(20);
      expect(day.sfClose).toBe(16);
    });

    it("worker Stock IN duplicating dispatch never double-counts", () => {
      const day = feedStockForDate(issues3, [], w3, "2026-12-26", {
        feedUsedDayShiftBags: 2, feedUsedNightShiftBags: 2,
        feedReceivedBags: 20, // same bags admin dispatched 25-Dec
      });
      expect(day.sfOpen).toBe(20);
      expect(day.sfClose).toBe(16);
    });

    it("fresh device / no local data: derivation needs no client opening", () => {
      const day = feedStockForDate(issues3, [], w3, "2026-12-26", {
        feedUsedBags: 4,
      });
      expect(day.sfOpen).toBe(20);
      expect(day.sfClose).toBe(16);
    });

    it("shed isolation + old flock excluded from opening", () => {
      const mixedIssues = [
        ...issues3,
        { batchId: "cobb-02", shedId: "shed-1", date: "2026-12-25", bags: 99 },
        { batchId: "old-flock", shedId: "shed-3", date: "2026-12-20", bags: 77 },
      ];
      const day = feedStockForDate(mixedIssues, [], w3, "2026-12-26", {
        feedUsedBags: 4,
      });
      expect(day.sfOpen).toBe(20);
      expect(day.sfClose).toBe(16);
      const emptyShed = feedStockForDate(
        mixedIssues, [],
        { batchId: "b5", shedId: "shed-5", placementDate: "2026-12-25", chicksPlaced: 0, todayStr: "2026-12-27" },
        "2026-12-26", { feedUsedBags: 0 },
      );
      expect(emptyShed.sfOpen).toBe(0);
      expect(emptyShed.sfClose).toBe(0);
    });
  });
});

describe("guardrails: sheets + sales surfaces agree (2026-12-26)", () => {
  const w = (shedId: string, batchId: string) => ({
    shedId, batchId, placementDate: "2026-12-25", chicksPlaced: 6000, todayStr: "2026-12-26",
  });
  // Shed 1 shape: dispatch 20 AND worker Stock IN 20 = same bags once.
  // Shed 3 shape: dispatch 10+10, worker Stock IN 0, used day2+night2.
  const cases = [
    { shed: "shed-1", batch: "cobb-02", issues: [{ id: "i1", shedId: "shed-1", batchId: "cobb-02", date: "2026-12-25", bags: 20 }],
      records: [{ id: "r1", shedId: "shed-1", batchId: "cobb-02", date: "2026-12-26", feedReceivedBags: 20, feedUsedDayShiftBags: 0, feedUsedNightShiftBags: 0 }],
      received: 20, used: 0, remaining: 20 },
    { shed: "shed-3", batch: "cobb-04", issues: [
        { id: "i2", shedId: "shed-3", batchId: "cobb-04", date: "2026-12-25", bags: 10 },
        { id: "i3", shedId: "shed-3", batchId: "cobb-04", date: "2026-12-25", bags: 10 }],
      records: [{ id: "r3", shedId: "shed-3", batchId: "cobb-04", date: "2026-12-26", feedReceivedBags: 0, feedUsedBags: 2, feedUsedDayShiftBags: 2, feedUsedNightShiftBags: 2 }],
      received: 20, used: 4, remaining: 16 },
  ];
  for (const c of cases) {
    it(`${c.shed}: Opening + Received - Used - Out = Remaining`, () => {
      const s = summarizeShedFeed(c.issues, c.records, w(c.shed, c.batch));
      expect(s.openingBags).toBe(0);
      expect(s.inboundBags).toBe(c.received);
      expect(s.usedBags).toBe(c.used); // shifts win over stale feedUsedBags
      expect(s.openingBags + s.inboundBags - s.usedBags - s.transferredOutBags).toBe(s.remainingBags);
      expect(s.remainingBags).toBe(c.remaining);
    });
  }

  it("buyer union: zero-row buyer survives, billed-paid=balanceDue", () => {
    const rows = summarizeBuyers(
      [{ id: "buyer_ali", buyerName: "Ali", buyerPhone: "0300" }],
      [{ buyerName: "Bilal", totalAmount: 1000 }],
      [{ buyerName: " bilal ", amount: 400 }],
    );
    const ali = rows.find((r: any) => r.buyerName === "Ali");
    const bilal = rows.find((r: any) => r.buyerName === "Bilal");
    expect(ali).toMatchObject({ totalBilled: 0, totalPaid: 0, balanceDue: 0, lotsCount: 0 });
    expect(bilal).toMatchObject({ totalBilled: 1000, totalPaid: 400, balanceDue: 600, balance: -600, lotsCount: 1 });
  });

  it("medicine stock splits by unit, totals reconcile", () => {
    const stock = calculateMedicineSheetStock(
      [
        { medicineName: "Vitamin AD3", quantity: 20, unit: "bottle" },
        { medicineName: "Electrolyte", quantity: 10, unit: "pack" },
        { medicineName: "Electrolyte", quantity: 2, unit: "litre" },
      ],
      [{ medicineName: "Vitamin AD3", quantity: 2, unit: "bottle" }],
    );
    expect(stock).toHaveLength(3);
    expect(stock.find((s: any) => s.medicineName === "Vitamin AD3")).toMatchObject({ received: 20, out: 2, balance: 18, unit: "bottle" });
  });

  it("flock P&L: Other never duplicates chick cost, lines sum to total", () => {
    const c = calculateFlockPnLCost({ blankKharcha: 0, categorizedExpenses: 600000, chickExpense: 600000, chickCost: 600000 });
    expect(c.otherExpenses).toBe(0);
    expect(c.totalCost).toBe(600000);
    const c2 = calculateFlockPnLCost({ blankKharcha: 50500, categorizedExpenses: 510000, chickExpense: 500000, chickCost: 500000 });
    expect(c2.otherExpenses).toBe(10000);
    expect(50500 + c2.otherExpenses + 500000).toBe(c2.totalCost);
  });

  it("catching lot schema: no sample sale, paid cannot exceed total", () => {
    const base = { batchId: "b1", shedId: "s1", buyerName: "Ali", date: "2026-12-26", totalLiveWeightKg: 100, averageWeightKg: 2, ratePerKg: 300 };
    expect(CreateSaleSchema.safeParse({ ...base, amountPaid: 30000 }).success).toBe(true);
    expect(CreateSaleSchema.safeParse({ ...base, amountPaid: 30001 }).success).toBe(false);
    expect(CreateSaleSchema.safeParse({ ...base, totalLiveWeightKg: 0, amountPaid: 0 }).success).toBe(false);
    expect(CreateBuyerSchema.safeParse({ buyerName: "Ali" }).success).toBe(true);
    expect(CreateBuyerSchema.safeParse({ buyerName: "A" }).success).toBe(false);
  });

  it("reconciliation card: current-flock 50/8/42, old flock out, warehouse all-time", () => {
    // Live shape 2026-12-27: Shed 1 old flock dispatched 50+100,
    // current flocks 20+10+20, Sheds 2/3 used day2+night2 each.
    // Card showed all-time 200 / stored-total 4 / 196 from a stale
    // cached payload; the shared totals must be 50 / 8 / 42 and
    // remaining must equal Dashboard shed remaining sum.
    const scopes = [
      { shedId: "shed-1", shedName: "Shed 1", batchId: "cobb-02", placementDate: "2026-12-20", chicksPlaced: 5000 },
      { shedId: "shed-2", shedName: "Shed 2", batchId: "cobb-03", placementDate: "2026-12-25", chicksPlaced: 5000 },
      { shedId: "shed-3", shedName: "Shed 3", batchId: "cobb-04", placementDate: "2026-12-25", chicksPlaced: 6000 },
      { shedId: "shed-4", shedName: "Shed 4", batchId: "cobb-05", placementDate: "2026-12-25", chicksPlaced: 4000 },
      { shedId: "shed-5", shedName: "Shed 5", batchId: "cobb-06", placementDate: "2026-12-25", chicksPlaced: 10000 },
    ];
    const issues = [
      { id: "old-1", shedId: "shed-1", batchId: "cobb-01", date: "2026-12-10", bags: 50 },
      { id: "old-2", shedId: "shed-1", batchId: "cobb-01", date: "2026-12-15", bags: 100 },
      { id: "i1", shedId: "shed-1", batchId: "cobb-02", date: "2026-12-25", bags: 20 },
      { id: "i2", shedId: "shed-2", batchId: "cobb-03", date: "2026-12-25", bags: 10 },
      { id: "i3", shedId: "shed-3", batchId: "cobb-04", date: "2026-12-25", bags: 10 },
      { id: "i4", shedId: "shed-3", batchId: "cobb-04", date: "2026-12-25", bags: 10 },
      // Same dispatch returned by a second query: counts once.
      { id: "i4", shedId: "shed-3", batchId: "cobb-04", date: "2026-12-25", bags: 10 },
    ];
    const records = [
      { id: "r2", shedId: "shed-2", batchId: "cobb-03", date: "2026-12-26", openingBirds: 5000, feedReceivedBags: 10, feedUsedBags: 2, feedUsedDayShiftBags: 2, feedUsedNightShiftBags: 2 },
      { id: "r3", shedId: "shed-3", batchId: "cobb-04", date: "2026-12-26", openingBirds: 6000, feedReceivedBags: 20, feedUsedBags: 2, feedUsedDayShiftBags: 2, feedUsedNightShiftBags: 2 },
    ];
    const recon = summarizeFeedReconciliation(scopes, issues, records, {
      todayStr: "2026-12-27",
      purchasedBags: 600,
      manualTransferOutBags: 0,
    });
    expect(recon.totalIssuedBags).toBe(50);
    expect(recon.totalConsumedBags).toBe(8);
    expect(recon.totalTransferredOutBags).toBe(0);
    expect(recon.remainingInShedsBags).toBe(42);
    expect(
      recon.totalIssuedBags -
        recon.totalConsumedBags -
        recon.totalTransferredOutBags,
    ).toBe(recon.remainingInShedsBags);
    expect(recon.byShed.map((r) => r.remainingBags)).toEqual([20, 6, 16, 0, 0]);
    expect(recon.allTimeIssuedBags).toBe(200);
    expect(recon.warehouseBalanceBags).toBe(400);
    // Feed Usage shape (2026-12-27): purchased 600 bags, issued
    // all-time 200 bags, consumed 8 bags — and no kg key anywhere
    // in the reconciliation payload.
    expect(recon.purchasedBags).toBe(600);
    const kgKeys: string[] = [];
    const walk = (v: any) => {
      if (Array.isArray(v)) return v.forEach(walk);
      if (v && typeof v === "object")
        for (const [k, val] of Object.entries(v)) {
          if (/kg/i.test(k)) kgKeys.push(k);
          walk(val);
        }
    };
    walk(recon);
    expect(kgKeys).toEqual([]);
  });
});

describe("guardrails: weekly summary dates + closed-flock pickers", () => {
  it("week ranges derive from placement = Day 1", () => {
    // COBB-02 placed 20-Dec: W1 20-26 Dec, W2 starts 27 Dec.
    expect(weekDateRange("2026-12-20", 1, "2026-12-27")).toEqual({
      startDate: "2026-12-20",
      endDate: "2026-12-26",
      label: "20 Dec 2026 - 26 Dec 2026",
      capped: false,
    });
    // Current week capped at today and labelled so-far.
    expect(weekDateRange("2026-12-20", 2, "2026-12-27")).toEqual({
      startDate: "2026-12-27",
      endDate: "2026-12-27",
      label: "27 Dec 2026 - 27 Dec 2026 (so far)",
      capped: true,
    });
    // COBB-03 placed 25-Dec, Day 3 on 27-Dec: W1 capped.
    expect(weekDateRange("2026-12-25", 1, "2026-12-27")?.label).toBe(
      "25 Dec 2026 - 27 Dec 2026 (so far)",
    );
    expect(weekDateRange(null, 1)).toBeNull();
    expect(weekDateRange("2026-12-20", 0)).toBeNull();
  });

  it("weekly row carries the same date range, FCR unchanged", () => {
    const row = calculateWeeklyFlockSummaryRow({
      weekNumber: 1,
      ageDays: 3,
      totalChicksPlaced: 5000,
      currentCumulativeFeedBags: 4,
      previousCumulativeFeedBags: 0,
      currentCumulativeMortality: 4,
      previousCumulativeMortality: 0,
      averageWeightGrams: 88,
      placementDate: "2026-12-25",
      weekEndCapDate: "2026-12-27",
    });
    expect(row.dateRangeLabel).toBe("25 Dec 2026 - 27 Dec 2026 (so far)");
    expect(row.remainingChicks).toBe(4996);
    expect(row.trueFcr).toBe(0.45);
  });

  it("closed flocks never reach a picker list", () => {
    const flocks = [
      { batchNumber: "FLOCK-2026-COBB-01", status: "closed" },
      { batchNumber: "FLOCK-2026-COBB-02", status: "active" },
      { batchNumber: "FLOCK-2026-COBB-03", status: "Active" },
      { batchNumber: "FLOCK-2026-COBB-04", status: undefined },
    ];
    expect(filterActiveFlocks(flocks).map((f) => f.batchNumber)).toEqual([
      "FLOCK-2026-COBB-02",
      "FLOCK-2026-COBB-03",
    ]);
    expect(filterActiveFlocks(null)).toEqual([]);
  });

  it("bird opening/closing server-derived: edit never double-subtracts", () => {
    // TEST flock 2026-12-27: 10 placed, mortality edited 0->1->2,
    // client sent opening 9, stored closing 7. Derived: 10 / 8.
    for (const mort of [0, 1, 2]) {
      const c = birdCountsForDate([], 10, "2026-12-27", {
        date: "2026-12-27", mortalityDayShift: mort, mortalityNightShift: 0,
        openingBirds: 9, closingBirds: 7, culls: 1,
      });
      expect(c.openingBirds).toBe(10);
      expect(c.closingBirds).toBe(10 - mort); // culls not deducted
    }
    const rows = overlayBirdCounts([
      { date: "2026-12-27", mortalityDayShift: 2, openingBirds: 9, closingBirds: 7 },
      { date: "2026-12-28", mortalityDayShift: 1, liftedBirds: 3, openingBirds: 99, closingBirds: 99 },
    ], 10);
    expect(rows[0]).toMatchObject({ openingBirds: 10, closingBirds: 8 });
    expect(rows[1]).toMatchObject({ openingBirds: 8, closingBirds: 4 });
  });

  it("kharcha counted once: dashboard = expenses + kharcha stores", () => {
    // Worker kharcha writes ONLY daily_kharcha_entries; staff
    // advance writes ONLY expenses. No mirror row exists, so
    // sumExpenses adding both stores counts each rupee once.
    const expenses = [{ id: "e1", amount: 6124310 }];
    const kharcha = [{ id: "k1", amount: 50490 }];
    expect(sumExpenses(expenses, kharcha)).toBe(6174800);
    expect(sumExpenses(expenses, [])).toBe(6124310);
  });

  it("dormant currentKg derives from bags: 300 bags = 15000 kg", () => {
    expect(bagsToKg(300)).toBe(15000);
    expect(bagsToKg(299)).toBe(14950);
  });
});

describe("guardrails: one salary formula with carry", () => {
  const base = {
    monthlySalary: 30000,
    joiningDate: "2026-01-01",
    advances: [{ date: "2026-01-20", amount: 35000 }],
  };

  it("example: salary 30000, advance 35000 -> net 0, carry 5000; next month advance 0 -> net 25000, carry 0", () => {
    const jan = calculateSalaryMonth({ ...base, targetMonth: "2026-01" });
    expect(jan).toEqual({
      month: "2026-01", salary: 30000, monthlyRate: 30000,
      workedDays: 31, daysInMonth: 31, previousCarry: 0,
      advance: 35000, netPayable: 0, carryNext: 5000,
    });
    const feb = calculateSalaryMonth({ ...base, targetMonth: "2026-02" });
    expect(feb).toEqual({
      month: "2026-02", salary: 30000, monthlyRate: 30000,
      workedDays: 28, daysInMonth: 28, previousCarry: 5000,
      advance: 0, netPayable: 25000, carryNext: 0,
    });
  });

  it("joining month pro-rated by calendar days, whole rupees", () => {
    // Joined 16 Jan: 16 worked days of 31 -> 30000*16/31 = 15484.
    const row = calculateSalaryMonth({
      monthlySalary: 30000, joiningDate: "2026-01-16",
      advances: [], targetMonth: "2026-01",
    });
    expect(row).toMatchObject({
      salary: 15484, monthlyRate: 30000, workedDays: 16,
      daysInMonth: 31, netPayable: 15484,
    });
    const feb = calculateSalaryMonth({
      monthlySalary: 30000, joiningDate: "2026-01-16",
      advances: [], targetMonth: "2026-02",
    });
    expect(feb.salary).toBe(30000);
  });

  it("salary history: new rate only from effective month", () => {
    const rows = salaryLedger({
      monthlySalary: 40000, joiningDate: "2026-01-01",
      salaryHistory: [
        { effectiveMonth: "2026-01", monthlySalary: 30000 },
        { effectiveMonth: "2026-03", monthlySalary: 40000 },
      ],
      advances: [], targetMonth: "2026-04",
    });
    expect(rows.map((r) => [r.month, r.monthlyRate, r.salary])).toEqual([
      ["2026-01", 30000, 30000],
      ["2026-02", 30000, 30000],
      ["2026-03", 40000, 40000],
      ["2026-04", 40000, 40000],
    ]);
  });

  it("no history: existing salary assumed from joining month", () => {
    const rows = salaryLedger({
      monthlySalary: 30000, joiningDate: "2026-01-01",
      salaryHistory: [{ effectiveMonth: "2026-03", monthlySalary: 40000 }],
      advances: [], targetMonth: "2026-03",
    });
    // Jan/Feb use current 30000 (joining assumption), Mar 40000.
    expect(rows.map((r) => r.salary)).toEqual([30000, 30000, 40000]);
  });

  it("multi-month carry is only partly absorbed", () => {
    // Jan adv 80000 -> carry 50000; Feb salary 30000 -> net 0,
    // carry 20000; Mar -> net 10000, carry 0.
    const rows = salaryLedger({
      monthlySalary: 30000, joiningDate: "2026-01-01",
      advances: [{ date: "2026-01-10", amount: 80000 }],
      targetMonth: "2026-03",
    });
    expect(rows.map((r) => [r.netPayable, r.carryNext])).toEqual([
      [0, 50000], [0, 20000], [10000, 0],
    ]);
    expect(rows[1].previousCarry).toBe(50000);
    expect(rows[2].previousCarry).toBe(20000);
  });

  it("editing an old advance recalculates later months (carry never stored)", () => {
    const before = calculateSalaryMonth({ ...base, targetMonth: "2026-02" });
    expect(before.netPayable).toBe(25000);
    // Same staff, January advance edited 35000 -> 20000.
    const after = calculateSalaryMonth({
      ...base,
      advances: [{ date: "2026-01-20", amount: 20000 }],
      targetMonth: "2026-02",
    });
    expect(after.previousCarry).toBe(0);
    expect(after.netPayable).toBe(30000);
    expect(after.carryNext).toBe(0);
  });

  it("leaving month pro-rated, no salary after, final carry receivable", () => {
    const rows = salaryLedger({
      monthlySalary: 30000, joiningDate: "2026-01-01",
      leavingDate: "2026-02-14", status: "inactive",
      advances: [{ date: "2026-02-05", amount: 25000 }],
      targetMonth: "2026-04",
    });
    // Feb: 14/28 days -> 15000; advance 25000 -> carry 10000.
    expect(rows.map((r) => r.salary)).toEqual([30000, 15000, 0, 0]);
    expect(rows[1]).toMatchObject({
      workedDays: 14, daysInMonth: 28, netPayable: 0, carryNext: 10000,
    });
    expect(rows[3]).toMatchObject({
      salary: 0, previousCarry: 10000, netPayable: 0, carryNext: 10000,
    });
  });

  it("before joining month: zero row; pre-joining advance excluded", () => {
    const row = calculateSalaryMonth({
      monthlySalary: 30000, joiningDate: "2026-02-01",
      advances: [{ date: "2026-01-20", amount: 5000 }],
      targetMonth: "2026-02",
    });
    expect(row).toMatchObject({
      salary: 30000, previousCarry: 0, advance: 0, netPayable: 30000,
    });
  });
});
