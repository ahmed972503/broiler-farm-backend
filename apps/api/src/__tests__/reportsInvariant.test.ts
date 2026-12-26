/**
 * Reports invariant: batch P&L, daily register, weekly summary and
 * CSVs derive from ONE flock scope (shared summarizeFlock) and must
 * agree with each other. Models are mocked; no database.
 */
jest.mock("../models", () => {
  const model = () => ({ find: jest.fn(), findById: jest.fn(), findOne: jest.fn() });
  return {
    Batch: model(),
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
  sales?: any[];
  expenses?: any[];
  kharcha?: any[];
  weights?: any[];
}) {
  M.Batch.findById.mockImplementation(() => q(opts.batch));
  M.DailyRecord.find.mockImplementation((f: any) =>
    q(f?.batchId ? opts.batchRecs || [] : opts.shedRecs || []),
  );
  M.Sale.find.mockImplementation(() => q(opts.sales || []));
  M.Expense.find.mockImplementation(() => q(opts.expenses || []));
  M.DailyKharchaEntry.find.mockImplementation(() => q(opts.kharcha || []));
  M.WeightRecord.find.mockImplementation(() => q(opts.weights || []));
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
});
