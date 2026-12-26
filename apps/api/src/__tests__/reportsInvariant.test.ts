/**
 * Reports invariant: batch P&L, daily register, weekly summary and
 * CSVs derive from ONE flock scope (shared summarizeFlock) and must
 * agree with each other. Models are mocked; no database.
 */
jest.mock("../models", () => {
  const model = () => ({ find: jest.fn(), findById: jest.fn(), findOne: jest.fn() });
  return {
    Batch: model(),
    Shed: model(),
    DailyRecord: model(),
    Expense: model(),
    Sale: model(),
    FeedPurchase: model(),
    FeedIssue: model(),
    FeedTransfer: model(),
    Staff: model(),
    Attendance: model(),
    StaffAdvance: model(),
    WeightRecord: model(),
    FarmSettings: model(),
    DailyKharchaEntry: model(),
  };
});

import * as models from "../models";
import { ReportService, ReportNotFoundError } from "../services/reportService";
import { ReportController } from "../controllers/reportController";

const M = models as any;

/** Chainable thenable like NeonQuery (sort/populate/limit/select). */
function q(rows: any): any {
  const p: any = Promise.resolve(rows);
  p.sort = () => q(rows);
  p.populate = () => q(rows);
  p.limit = () => q(rows);
  p.select = () => q(rows);
  p.lean = () => q(rows);
  return p;
}

const day = (offset: number): string => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

function setup(opts: {
  batch: any;
  batchRecs?: any[];
  shedRecs?: any[];
  allRecs?: any[];
  sales?: any[];
  expenses?: any[];
  kharcha?: any[];
  weights?: any[];
  sheds?: any[];
  allBatches?: any[];
  activeBatches?: any[];
  batchesById?: Record<string, any>;
  dailyFind?: (f: any) => any[];
  salesFind?: (f: any) => any[];
  transfers?: any[];
  purchases?: any[];
  issues?: any[];
}) {
  const knownBatches = [
    ...(opts.allBatches || []),
    ...Object.values(opts.batchesById || {}),
    ...(opts.batch ? [opts.batch] : []),
  ];
  M.Batch.findById.mockImplementation((id: string) =>
    q(
      opts.batchesById
        ? opts.batchesById[String(id)] || null
        : opts.batch,
    ),
  );
  M.Batch.find.mockImplementation((f: any) => {
    if (f?.status === "active") return q(opts.activeBatches || []);
    if (f?.batchNumber)
      return q(
        knownBatches.filter((b) => b?.batchNumber === f.batchNumber),
      );
    return q(opts.allBatches || knownBatches);
  });
  M.Shed.find.mockImplementation(() => q(opts.sheds || []));
  M.Shed.findById.mockImplementation((id: string) =>
    q((opts.sheds || []).find((sh: any) => String(sh._id || sh.id) === String(id)) || null),
  );
  M.DailyRecord.find.mockImplementation((f: any) =>
    q(
      opts.dailyFind
        ? opts.dailyFind(f)
        : f?.batchId
          ? opts.batchRecs || []
          : f?.shedId
            ? opts.shedRecs || []
            : opts.allRecs ?? opts.shedRecs ?? [],
    ),
  );
  M.Sale.find.mockImplementation((f: any) =>
    q(opts.salesFind ? opts.salesFind(f) : opts.sales || []),
  );
  M.Expense.find.mockImplementation(() => q(opts.expenses || []));
  M.DailyKharchaEntry.find.mockImplementation(() => q(opts.kharcha || []));
  M.WeightRecord.find.mockImplementation(() => q(opts.weights || []));
  M.FeedTransfer.find.mockImplementation(() => q(opts.transfers || []));
  M.FeedPurchase.find.mockImplementation(() => q(opts.purchases || []));
  M.FeedIssue.find.mockImplementation(() => q(opts.issues || []));
  M.FarmSettings.findOne.mockImplementation(() =>
    q({ defaultFeedBagWeightKg: 50 }),
  );
}

const activeBatch = {
  _id: "batch_cobb02",
  id: "batch_cobb02",
  batchNumber: "COBB-02",
  shedId: { _id: "shed1", id: "shed1", name: "Shed 1", shedNumber: 1 },
  chicksPlaced: 5000,
  chickRate: 20,
  initialCost: 100000,
  placementDate: day(-4), // Day 5 today
  status: "active",
};

const activeRecs = [
  // Old-flock row carrying this batchId: before placement, opening
  // above placed — must never count in daily/weekly/P&L.
  {
    _id: "old1", batchId: "batch_cobb02", shedId: "shed1", date: day(-5),
    openingBirds: 6000, mortalityCount: 999, feedUsedBags: 99,
  },
  {
    _id: "d1", batchId: "batch_cobb02", shedId: "shed1", date: day(-4),
    openingBirds: 5000, mortalityDayShift: 2, mortalityNightShift: 3,
    mortalityCount: 0, cumulativeMortality: 0, feedUsedDayShiftBags: 1,
  },
  {
    _id: "d2", batchId: "batch_cobb02", shedId: "shed1", date: day(-3),
    mortalityCount: 4, cumulativeMortality: 0, feedUsedNightShiftBags: 2,
  },
];

describe("reports agree (one flock scope)", () => {
  beforeEach(() => jest.clearAllMocks());

  it("old-flock row excluded; cum mort recomputed; elapsed weeks only", async () => {
    setup({ batch: activeBatch, batchRecs: activeRecs, shedRecs: activeRecs });
    const daily = await ReportService.getDailyRegisterReport("batch_cobb02");
    expect(daily.rows).toHaveLength(2);
    expect(daily.rows.map((r) => r.cumulativeMortality)).toEqual([5, 9]);
    expect(daily.rows[1].closingBirds).toBe(5000 - 9);
    expect(daily.totalMortality).toBe(9);

    const weekly = await ReportService.getWeeklySummaryReport("batch_cobb02");
    expect(weekly.weeks).toHaveLength(1); // Day 5: no future weeks
    expect(weekly.weeks[0].totalMortality).toBe(9);
    expect(weekly.weeks[0].totalFeedBags).toBe(3);
    expect(weekly.weeks[0].remainingChicks).toBe(5000 - 9);

    const batch = await ReportService.getBatchReport("batch_cobb02");
    expect(batch.metrics.totalMortality).toBe(9);
    expect(batch.metrics.birdsRemaining).toBe(5000 - 9);
    expect(batch.dailyRecords).toHaveLength(2);
  });

  it("P&L ledger includes kharcha, strict batchId, total = sum(ledger)", async () => {
    setup({
      batch: activeBatch,
      batchRecs: activeRecs,
      shedRecs: [],
      expenses: [
        { _id: "e1", batchId: "batch_cobb02", date: day(-4), category: "feed", description: "Feed", amount: 1000 },
        { _id: "e2", batchId: "other_flock", date: day(-4), category: "feed", description: "Other", amount: 777 },
      ],
      kharcha: [
        { _id: "k1", batchId: "batch_cobb02", date: day(-3), description: "Diesel", amount: 500 },
        { _id: "k2", batchId: "other_flock", date: day(-3), description: "Other", amount: 888 },
      ],
      sales: [
        { _id: "s2", batchId: "other_flock", date: day(-1), birdsSold: 100, totalLiveWeightKg: 200, totalAmount: 9999, amountPaid: 0 },
      ],
    });
    const batch = await ReportService.getBatchReport("batch_cobb02");
    const ledgerSum = batch.expenses.reduce(
      (s: number, e: any) => s + e.amount, 0,
    );
    expect(batch.metrics.totalBatchCost).toBe(ledgerSum);
    // chick cost 100000 (not an expense row) + feed 1000 + kharcha 500
    expect(batch.metrics.totalBatchCost).toBe(101500);
    expect(batch.expenses.some((e: any) => e.source === "kharcha")).toBe(true);
    expect(batch.expenses.some((e: any) => e.amount === 777 || e.amount === 888)).toBe(false);
    expect(batch.sales).toHaveLength(0); // other flock sale excluded
    expect(batch.metrics.fcr).toBe(batch.metrics.trueFcr);
  });

  it("closed flock: next flock in same shed does not leak in", async () => {
    const closed = {
      ...activeBatch,
      _id: "batch_closed", id: "batch_closed", batchNumber: "COBB-01",
      placementDate: day(-30), status: "closed", closedAt: day(-17),
    };
    const own = [
      { _id: "c1", batchId: "batch_closed", shedId: "shed1", date: day(-30), mortalityCount: 10, feedUsedBags: 5 },
      { _id: "c2", batchId: "batch_closed", shedId: "shed1", date: day(-20), mortalityCount: 5, feedUsedBags: 5 },
    ];
    const nextFlock = [
      { _id: "n1", batchId: "batch_cobb02", shedId: "shed1", date: day(-4), mortalityCount: 50, feedUsedBags: 9 },
    ];
    setup({ batch: closed, batchRecs: own, shedRecs: [...own, ...nextFlock] });
    const batch = await ReportService.getBatchReport("batch_closed");
    expect(batch.metrics.totalMortality).toBe(15);
    expect(batch.dailyRecords).toHaveLength(2);
    const weekly = await ReportService.getWeeklySummaryReport("batch_closed");
    expect(weekly.weeks).toHaveLength(2); // closed Day 14
    expect(weekly.weeks[1].totalMortality).toBe(15);
  });

  it("weekly CSV: FCR blank (not 0) when no feed; headers when empty", async () => {
    setup({
      batch: activeBatch,
      batchRecs: [{ _id: "d1", batchId: "batch_cobb02", shedId: "shed1", date: day(-4), mortalityCount: 1 }],
      shedRecs: [],
    });
    const csv = await ReportService.exportWeeklySummaryCSV("batch_cobb02");
    const cells = csv.split("\n")[1].split(",");
    expect(cells[cells.length - 1]).toBe('""'); // farm method blank
    expect(cells[cells.length - 2]).toBe('""'); // true FCR blank
    expect(ReportService.convertToCSV([], ["A", "B"])).toBe("A,B");
    expect(ReportService.convertToCSV([])).toBe("");
  });

  it("invalid report id -> ReportNotFoundError / controller 404 JSON", async () => {
    setup({ batch: null });
    await expect(ReportService.getBatchReport("nope")).rejects.toBeInstanceOf(
      ReportNotFoundError,
    );
    const res: any = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      setHeader: jest.fn(),
      send: jest.fn(),
    };
    await ReportController.getBatchReport({ params: { id: "nope" } } as any, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ success: false, error: "Batch not found" });
  });

  it("batch P&L CSV is never empty (header + summary row, no daily rows)", async () => {
    setup({ batch: activeBatch, batchRecs: [], shedRecs: [] });
    const res: any = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      setHeader: jest.fn(),
      send: jest.fn(),
    };
    await ReportController.getBatchCSV(
      { params: { id: "batch_cobb02" } } as any, res,
    );
    const csv = res.send.mock.calls[0][0] as string;
    expect(csv.split("\n")).toHaveLength(2);
    expect(csv).toContain("Date,AgeInDays,Mortality");
    expect(csv).toContain(activeBatch.placementDate);
  });

  it("alias-tagged rows counted (live COBB-02): stale batch.shedId, batchNumber/shed-name tags, scoped miss -> all-records scope", async () => {
    // batch.shedId is stale (shed999); the real shed points back via
    // currentBatchId, like dashboard/worker resolution. Rows carry
    // batchNumber + shed-name tags, so exact-id queries miss them.
    const batch = {
      ...activeBatch,
      shedId: { _id: "shed999", id: "shed999", name: "Stale", shedNumber: 9 },
    };
    const aliasRecs = [
      { _id: "a1", batchId: "COBB-02", shedId: "Shed 1", date: day(-4), openingBirds: 5000, mortalityCount: 25, feedUsedBags: 2 },
      { _id: "a2", batchId: "stale_unknown_id", shedId: "shed1", date: day(-3), openingBirds: 4975, mortalityCount: 35, feedUsedBags: 3 },
      // Known other flock in same shed/window: must never count.
      { _id: "x1", batchId: "COBB-01", shedId: "shed1", date: day(-2), openingBirds: 5000, mortalityCount: 999, feedUsedBags: 99 },
      { _id: "x2", batchId: "batch_cobb01", shedId: "shed1", date: day(-1), openingBirds: 5000, mortalityCount: 888, feedUsedBags: 99 },
      // Other shed, unknown batch: shed scope excludes it.
      { _id: "x3", batchId: "whatever", shedId: "shed2", date: day(-1), openingBirds: 5000, mortalityCount: 777, feedUsedBags: 99 },
      // Old flock: before placement / opening above placed.
      { _id: "x4", batchId: "COBB-02", shedId: "shed1", date: day(-5), openingBirds: 6000, mortalityCount: 666, feedUsedBags: 99 },
    ];
    setup({
      batch,
      batchRecs: [], // exact scoped queries miss alias-tagged rows
      shedRecs: [],
      allRecs: aliasRecs,
      sheds: [
        { _id: "shed1", id: "shed1", name: "Shed 1", shedNumber: 1, currentBatchId: "batch_cobb02" },
      ],
      allBatches: [
        batch,
        { _id: "batch_cobb01", id: "batch_cobb01", batchNumber: "COBB-01", status: "active" },
      ],
    });
    const daily = await ReportService.getDailyRegisterReport("batch_cobb02");
    expect(daily.shedName).toBe("Shed 1");
    expect(daily.rows).toHaveLength(2);
    expect(daily.totalMortality).toBe(60);
    expect(daily.birdsRemaining).toBe(4940);
    const report = await ReportService.getBatchReport("batch_cobb02");
    expect(report.batch.shedName).toBe("Shed 1");
    expect(report.metrics.totalMortality).toBe(60);
    expect(report.metrics.birdsRemaining).toBe(4940);
    const csv = await ReportService.exportDailyRegisterCSV("batch_cobb02");
    expect(csv.split("\n")).toHaveLength(3); // header + 2 rows, not header-only
  });

  it("closed flock strict: own batchNumber alias counts, unknown stale id does not", async () => {
    const closed = {
      ...activeBatch,
      _id: "batch_closed", id: "batch_closed", batchNumber: "COBB-01",
      placementDate: day(-30), status: "closed", closedAt: day(-17),
    };
    const recs = [
      { _id: "c1", batchId: "COBB-01", shedId: "shed1", date: day(-30), mortalityCount: 10, feedUsedBags: 5 },
      { _id: "n1", batchId: "stale_unknown_id", shedId: "shed1", date: day(-20), openingBirds: 4990, mortalityCount: 50, feedUsedBags: 9 },
    ];
    setup({ batch: closed, batchRecs: recs, shedRecs: recs, allBatches: [closed] });
    const report = await ReportService.getBatchReport("batch_closed");
    expect(report.metrics.totalMortality).toBe(10);
    expect(report.dailyRecords).toHaveLength(1);
  });

  it("shed comparison uses flockContext: COBB-02 live 4940, COBB-03 sold>placed floors live 0 and exposes sold", async () => {
    const cobb03 = {
      _id: "batch_cobb03", id: "batch_cobb03", batchNumber: "COBB-03",
      shedId: { _id: "shed2", id: "shed2", name: "Shed 2", shedNumber: 2 },
      chicksPlaced: 5000, placementDate: day(-4), status: "active",
    };
    const recs02 = [
      { _id: "a1", batchId: "COBB-02", shedId: "Shed 1", date: day(-4), openingBirds: 5000, mortalityCount: 60, feedUsedBags: 5 },
    ];
    setup({
      batch: activeBatch,
      batchesById: { batch_cobb02: activeBatch, batch_cobb03: cobb03 },
      activeBatches: [activeBatch, cobb03],
      allBatches: [activeBatch, cobb03],
      sheds: [
        { _id: "shed1", id: "shed1", name: "Shed 1", shedNumber: 1, currentBatchId: "batch_cobb02" },
        { _id: "shed2", id: "shed2", name: "Shed 2", shedNumber: 2, currentBatchId: "batch_cobb03" },
      ],
      dailyFind: (f: any) => {
        const inList = f?.batchId?.$in || f?.shedId?.$in || [];
        if (inList.includes("COBB-02") || inList.includes("Shed 1")) return recs02;
        return [];
      },
      salesFind: (f: any) =>
        (f?.batchId?.$in || []).includes("COBB-03")
          ? [{ _id: "s1", batchId: "COBB-03", date: day(-1), birdsSold: 10000, totalLiveWeightKg: 20000, totalAmount: 1, amountPaid: 0 }]
          : [],
    });
    const rows = await ReportService.getShedComparisonReport();
    expect(rows).toHaveLength(2);
    expect(rows[0].batchNumber).toBe("COBB-02");
    expect(rows[0].cumulativeMortality).toBe(60);
    expect(rows[0].birdsRemaining).toBe(4940);
    expect(rows[1].batchNumber).toBe("COBB-03");
    expect(rows[1].cumulativeMortality).toBe(0);
    expect(rows[1].birdsRemaining).toBe(0);
    expect(rows[1].totalBirdsSold).toBe(10000);
    expect(rows[1].salesExceedPlaced).toBe(true);
  });

  it("new CSV exports: header row even when empty, rows when present", async () => {
    setup({ batch: activeBatch, activeBatches: [], sheds: [] });
    for (const [csv, header] of [
      [await ReportService.exportShedComparisonCSV(), "Shed,Shed number,Flock"],
      [await ReportService.exportFeedPartyLedgerCSV(), "Party,Bags in,Bags out"],
      [await ReportService.exportFeedReportCSV(), "Date,Type,Supplier / Shed"],
      [await ReportService.exportSalesLedgerCSV(), "Date,Buyer,Buyer phone"],
    ] as const) {
      expect(csv.split("\n")).toHaveLength(1);
      expect(csv.startsWith(header)).toBe(true);
    }

    setup({
      batch: activeBatch,
      transfers: [
        { _id: "t1", date: day(-1), partyName: "Ali", type: "transfer_out", bags: 10 },
        { _id: "t2", date: day(-1), partyName: "Ali", type: "transfer_in", bags: 4 },
      ],
      purchases: [
        { _id: "p1", date: day(-2), supplier: "FeedCo", feedType: "feed", bags: 100, bagWeightKg: 50, totalKg: 5000, ratePerBag: 9000, totalAmount: 900000, paymentStatus: "paid", amountPaid: 900000, balanceAmount: 0 },
      ],
      issues: [
        { _id: "i1", date: day(-1), shedId: { _id: "shed1", name: "Shed 1" }, feedType: "feed", bags: 20, bagWeightKg: 50, totalKg: 1000 },
      ],
      sales: [
        { _id: "s1", batchId: "batch_cobb02", shedId: "shed1", date: day(-1), buyerName: "Buyer A", birdsSold: 100, totalLiveWeightKg: 200, averageWeightKg: 2, ratePerKg: 300, totalAmount: 60000, amountPaid: 60000, balanceAmount: 0 },
      ],
    });
    const ledgerCsv = await ReportService.exportFeedPartyLedgerCSV();
    expect(ledgerCsv).toContain('"Ali","4","10","6"');
    const feedCsv = await ReportService.exportFeedReportCSV();
    expect(feedCsv.split("\n")).toHaveLength(3);
    expect(feedCsv).toContain('"Purchase"');
    expect(feedCsv).toContain('"Issue"');
    const salesCsv = await ReportService.exportSalesLedgerCSV();
    expect(salesCsv).toContain('"Buyer A"');
    expect(salesCsv).toContain('"100"');
  });
});

describe("live COBB-02 shape: closed-flock tag on current rows", () => {
  beforeEach(() => jest.clearAllMocks());
  it("rows tagged closed COBB-01, shed1, 21/25/26 Dec mort20 -> reports 60/4940 like worker", async () => {
    const batch = { ...activeBatch, placementDate: "2026-12-20" };
    const recs = [
      { _id: "old", batchId: "batch_cobb01", shedId: "shed1", date: "2026-12-20", openingBirds: 6000, mortalityCount: 20 },
      { _id: "r21", batchId: "batch_cobb01", shedId: "shed1", date: "2026-12-21", openingBirds: 5000, mortalityCount: 20 },
      { _id: "r25", batchId: "batch_cobb01", shedId: "shed1", date: "2026-12-25", openingBirds: 4980, mortalityCount: 20 },
      { _id: "r26", batchId: "batch_cobb01", shedId: "shed1", date: "2026-12-26", openingBirds: 4960, mortalityCount: 20 },
    ];
    setup({
      batch, batchRecs: [], shedRecs: recs, allRecs: recs,
      sheds: [{ _id: "shed1", id: "shed1", name: "Shed 1", shedNumber: 1, currentBatchId: "batch_cobb02" }],
      allBatches: [batch, { _id: "batch_cobb01", id: "batch_cobb01", batchNumber: "COBB-01", status: "closed", closedAt: "2026-12-20" }],
    });
    const daily = await ReportService.getDailyRegisterReport("batch_cobb02");
    expect(daily.rows).toHaveLength(3);
    expect(daily.totalMortality).toBe(60);
    expect(daily.birdsRemaining).toBe(4940);
    const report = await ReportService.getBatchReport("batch_cobb02");
    expect(report.metrics.totalMortality).toBe(60);
    expect(report.metrics.birdsRemaining).toBe(4940);
  });

  it("stale opening chain 5980/5960/5940 + real shed id proven by batch-tagged row -> 60/4940", async () => {
    const batch = { ...activeBatch, placementDate: "2026-12-20" };
    const recs = [
      { _id: "old", batchId: "batch_cobb01", shedId: "shed-uuid-1", date: "2026-12-20", openingBirds: 6000, closingBirds: 5980, mortalityCount: 20 },
      { _id: "r21", batchId: "batch_cobb01", shedId: "shed-uuid-1", date: "2026-12-21", openingBirds: 5980, closingBirds: 5960, mortalityCount: 20 },
      { _id: "r25", batchId: "batch_cobb02", shedId: "shed-uuid-1", date: "2026-12-25", openingBirds: 5960, closingBirds: 5940, mortalityCount: 20 },
      { _id: "r26", batchId: "batch_cobb01", shedId: "shed-uuid-1", date: "2026-12-26", openingBirds: 5940, closingBirds: 5920, mortalityCount: 20 },
    ];
    setup({
      batch, batchRecs: [], shedRecs: [], allRecs: recs,
      sheds: [{ _id: "shed-stale", id: "shed-stale", name: "Shed 1", shedNumber: 1, currentBatchId: null }],
      allBatches: [batch, { _id: "batch_cobb01", id: "batch_cobb01", batchNumber: "COBB-01", status: "closed", closedAt: "2026-12-20" }],
    });
    const daily = await ReportService.getDailyRegisterReport("batch_cobb02");
    expect(daily.rows).toHaveLength(3);
    expect(daily.totalMortality).toBe(60);
    expect(daily.birdsRemaining).toBe(4940);
  });
});
