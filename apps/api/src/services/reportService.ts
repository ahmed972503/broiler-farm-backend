import {
  Batch,
  DailyRecord,
  Expense,
  Sale,
  FeedPurchase,
  FeedIssue,
  FeedTransfer,
  Staff,
  Attendance,
  StaffAdvance,
  WeightRecord,
  FarmSettings,
  DailyKharchaEntry,
} from "../models";
import {
  calculateBirdsRemaining,
  calculateMortalityPercent,
  calculateFCR,
  calculateTrueFCR,
  calculateFarmMethodMetric,
  calculateWeeklyFlockSummaryRow,
  calculateFeedPartyLedger,
  calculateDailyRecordSummary,
  calculateCostPerKg,
  calculateBatchProfit,
  calculateLivabilityPercent,
  calculateEPEF,
  roundTo,
  sumExpenses,
  summarizeSales,
  calculateStaffWage,
  TARGET_WEIGHTS_BY_DAY,
  WeeklyFlockSummaryRow,
  recordDateKey,
} from "@broiler/shared";
import { filterFlockRecords, recordMortality, summarizeFlock, flockDayNumber, farmTodayStr } from "../utils/flockRecords";


/** Invalid/unknown report id: controllers map this to 404 JSON, never 500. */
export class ReportNotFoundError extends Error {
  statusCode = 404;
  constructor(message = "Batch not found") {
    super(message);
    this.name = "ReportNotFoundError";
  }
}

const idOf = (v: any): string => String(v?.id || v?._id || v || "").trim();

/**
 * Strict batchId scope for money/weight rows (P&L ledger, sales,
 * kharcha): a row carrying another flock's batchId NEVER belongs to
 * this flock's report, and a row with no batchId is not silently
 * adopted either. (Daily records are different: legacy/stale-id rows
 * go through shared summarizeFlock/filterFlockRecords below.)
 */
export function strictBatchRows<T>(rows: T[], batchId: string): T[] {
  return (rows || []).filter((r: any) => idOf(r?.batchId) === String(batchId));
}

/** One day's feed in bags, whatever fields the row was saved with. */
export function recordFeedBags(r: any, bagWeightKg = 50): number {
  const direct =
    Number(r?.feedUsed24hBags) ||
    Number(r?.feedUsedBags) ||
    (Number(r?.feedUsedDayShiftBags) || 0) +
      (Number(r?.feedUsedNightShiftBags) || 0);
  if (direct > 0) return direct;
  const kg = Number(r?.feedUsedKg) || 0;
  return kg > 0 && bagWeightKg > 0 ? kg / bagWeightKg : 0;
}

interface FlockReportContext {
  batch: any;
  batchId: string;
  shedId: string;
  summary: ReturnType<typeof summarizeFlock>;
  records: any[];
  sales: any[];
  totalBirdsSold: number;
  /** Placement = Day 1; closed flocks stop at closedAt, active at farm today. */
  elapsedDays: number;
  endDateStr: string;
}

export class ReportService {

  /**
   * THE report flock scope, shared by batch P&L / daily register /
   * weekly summary / HTML / CSV so they can never disagree:
   * batch + shed daily rows through shared summarizeFlock (old-flock
   * row dated before placement / opening above placed is excluded,
   * one row per calendar day), sales strict by batchId. A CLOSED
   * flock is stricter still: only its own batchId (or legacy no-id)
   * rows and nothing after closedAt — the next flock in the same
   * shed must not leak into the closed flock's P&L.
   */
  private static async flockContext(
    batchId: string,
  ): Promise<FlockReportContext> {
    if (!batchId || !String(batchId).trim()) throw new ReportNotFoundError();
    const batch: any = await Batch.findById(batchId).populate("shedId");
    if (!batch) throw new ReportNotFoundError();
    const bid = String(batch._id || batch.id || batchId);
    const shedId = String(
      batch.shedId?.id || batch.shedId?._id || batch.shedId || "",
    );
    const closed = String(batch.status || "") === "closed";
    const endDateStr = closed
      ? recordDateKey(batch.closedAt || batch.closeSummary?.closedAt) ||
        farmTodayStr()
      : farmTodayStr();
    const [batchRecs, shedRecs, salesRaw] = await Promise.all([
      DailyRecord.find({ batchId: bid }).sort({ date: 1 }),
      shedId
        ? DailyRecord.find({ shedId }).sort({ date: 1 })
        : Promise.resolve([]),
      Sale.find({ batchId: bid }).sort({ date: 1 }),
    ]);
    const sales = strictBatchRows(salesRaw as any[], bid);
    const totalBirdsSold = sales.reduce(
      (sum, s) => sum + (Number(s.birdsSold) || 0),
      0,
    );
    let recs = [...(batchRecs as any[]), ...(shedRecs as any[])];
    if (closed) {
      recs = recs.filter((r) => {
        const rb = idOf(r.batchId);
        return !rb || rb === bid;
      });
    }
    const summary = summarizeFlock(recs, {
      batchId: bid,
      shedId: shedId || undefined,
      placementDate: batch.placementDate,
      chicksPlaced: batch.chicksPlaced,
      todayStr: endDateStr,
      salesLiftedBirds: totalBirdsSold,
    });
    const elapsedDays =
      flockDayNumber(batch.placementDate, endDateStr) ??
      Math.max(1, summary.records.length);
    return {
      batch,
      batchId: bid,
      shedId,
      summary,
      records: summary.records,
      sales,
      totalBirdsSold,
      elapsedDays,
      endDateStr,
    };
  }

  /**
   * Generates comprehensive Batch Performance Report
   */
  static async getBatchReport(batchId: string) {
    const ctx = await this.flockContext(batchId);
    const { batch, summary: flockSummary } = ctx;
    const bid = ctx.batchId;
    const [weightRaw, expensesRaw, kharchaRaw] = await Promise.all([
      WeightRecord.find({ batchId: bid }).sort({ ageInDays: 1 }),
      Expense.find({ batchId: bid }).sort({ date: 1 }),
      DailyKharchaEntry.find({ batchId: bid }).sort({ date: 1 }),
    ]);
    // Strict batchId scope: other flock rows never enter this P&L.
    const weightRecords = strictBatchRows(weightRaw as any[], bid);
    const expenseRows = strictBatchRows(expensesRaw as any[], bid);
    const kharchaRows = strictBatchRows(kharchaRaw as any[], bid);
    const sales = ctx.sales;
    const totalBirdsSold = ctx.totalBirdsSold;
    const dailyRecords = flockSummary.records;
    const totalMortality = flockSummary.totalMortality;
    const totalCulls = flockSummary.totalCulls;
    const totalFeedBags = roundTo(
      dailyRecords.reduce((s, r) => s + recordFeedBags(r), 0),
      2,
    );
    const totalFeedKg =
      flockSummary.totalFeedKg > 0
        ? flockSummary.totalFeedKg
        : roundTo(totalFeedBags * 50, 2);
    const totalLiveWeightSoldKg = sales.reduce(
      (sum, s) => sum + (Number(s.totalLiveWeightKg) || 0),
      0,
    );
    const totalSalesRevenue = summarizeSales(sales as any[]).revenue;

    // P&L expense ledger = admin expenses + daily kharcha (+ chick
    // cost only for the part not already an expense row, same rule
    // as sheets flock P&L). totalBatchCost IS the ledger sum, so the
    // ledger on screen always adds up to the total.
    const chickCost =
      Number(batch.initialCost) ||
      roundTo(
        Number(batch.chicksPlaced || 0) * Number(batch.chickRate || 0),
        2,
      );
    const chickExpenseTotal = expenseRows
      .filter((e: any) => String(e.category || "").toLowerCase() === "chicks")
      .reduce((s: number, e: any) => s + (Number(e.amount) || 0), 0);
    const chickMissing = roundTo(Math.max(0, chickCost - chickExpenseTotal), 2);
    const expenseLedger: any[] = [
      ...expenseRows.map((e: any) => ({
        ...e,
        id: idOf(e),
        _id: idOf(e),
        batchId: bid,
        amount: Number(e.amount) || 0,
        source: "expense",
      })),
      ...kharchaRows.map((k: any) => ({
        ...k,
        id: idOf(k),
        _id: idOf(k),
        batchId: bid,
        category: k.category || "kharcha",
        description: k.description || k.notes || "Daily kharcha",
        amount: Number(k.amount) || 0,
        source: "kharcha",
      })),
      ...(chickMissing > 0
        ? [
            {
              id: `chick-cost-${bid}`,
              _id: `chick-cost-${bid}`,
              batchId: bid,
              date: recordDateKey(batch.placementDate),
              category: "chicks",
              description: "Chick purchase cost",
              amount: chickMissing,
              source: "batch",
            },
          ]
        : []),
    ].sort((a, b) =>
      String(a.date || "").localeCompare(String(b.date || "")),
    );
    const totalBatchCost = roundTo(
      expenseLedger.reduce((s, e) => s + (Number(e.amount) || 0), 0),
      2,
    );
    const kharchaTotal = roundTo(
      kharchaRows.reduce((s: number, k: any) => s + (Number(k.amount) || 0), 0),
      2,
    );

    const birdsRemaining = flockSummary.liveBirds;
    const mortalityRate = calculateMortalityPercent(
      batch.chicksPlaced,
      totalMortality,
      false,
    );
    const livability = calculateLivabilityPercent(
      batch.chicksPlaced,
      birdsRemaining,
      totalBirdsSold,
    );
    // One FCR definition everywhere: fcr === trueFcr (feed kg / live
    // kg); farmMethodFcr is the separate legacy kg-per-bag metric.
    const trueFcr = calculateTrueFCR(totalFeedKg, totalLiveWeightSoldKg, false);
    const farmMethodFcr = calculateFarmMethodMetric(
      totalLiveWeightSoldKg,
      totalFeedBags,
    );
    const fcr = trueFcr;
    const costPerKg = calculateCostPerKg(totalBatchCost, totalLiveWeightSoldKg);
    const netProfit = calculateBatchProfit(totalSalesRevenue, totalBatchCost);

    return {
      batch: {
        id: batch._id || batch.id,
        batchNumber: batch.batchNumber,
        shedName: (batch.shedId as any)?.name || "Shed",
        shedNumber: (batch.shedId as any)?.shedNumber || 1,
        chicksPlaced: batch.chicksPlaced,
        placementDate: batch.placementDate,
        expectedCloseDate: batch.expectedCloseDate,
        supplier: batch.supplier,
        breed: batch.breed,
        chickRate: batch.chickRate,
        initialCost: chickCost,
        status: batch.status,
        closedAt: batch.closedAt,
        closeSummary: batch.closeSummary || null,
      },
      metrics: {
        birdsRemaining,
        totalMortality,
        mortalityRate,
        totalCulls,
        totalFeedKg: roundTo(totalFeedKg, 2),
        totalFeedBags,
        totalBirdsSold,
        totalLiveWeightSoldKg: roundTo(totalLiveWeightSoldKg, 2),
        averageLiveWeightSoldKg:
          totalBirdsSold > 0
            ? roundTo(totalLiveWeightSoldKg / totalBirdsSold, 3)
            : 0,
        fcr,
        trueFcr,
        farmMethodFcr,
        chickCost,
        kharchaTotal,
        expenseLedgerTotal: totalBatchCost,
        totalBatchCost,
        costPerKg,
        totalSalesRevenue: roundTo(totalSalesRevenue, 2),
        netProfit,
        livability,
      },
      dailyRecords,
      weightRecords,
      sales,
      // Ledger shown in P&L: expenses + kharcha (+ chick cost row).
      expenses: expenseLedger,
      expenseLedger,
      kharcha: kharchaRows,
    };
  }

  /**
   * Comparative Report across all 5 sheds
   */
  static async getShedComparisonReport() {
    const batches = await Batch.find({ status: "active" }).populate("shedId");
    const shedData = [];

    for (const batch of batches) {
      const shedIdCmp = String(
        (batch.shedId as any)?.id || (batch.shedId as any)?._id || batch.shedId || "",
      );
      const [bRecs, sRecs] = await Promise.all([
        DailyRecord.find({ batchId: batch._id }),
        shedIdCmp ? DailyRecord.find({ shedId: shedIdCmp }) : Promise.resolve([]),
      ]);
      const weights = await WeightRecord.find({ batchId: batch._id })
        .sort({ ageInDays: -1 })
        .limit(1);
      const sales = strictBatchRows(
        (await Sale.find({ batchId: batch._id })) as any[],
        String(batch._id || (batch as any).id || ""),
      );

      const sold = sales.reduce((sum, s) => sum + (Number(s.birdsSold) || 0), 0);
      const cmpSummary = summarizeFlock(
        [...(bRecs as any[]), ...(sRecs as any[])],
        {
          batchId: String(batch._id || (batch as any).id || ""),
          shedId: shedIdCmp || undefined,
          placementDate: batch.placementDate,
          chicksPlaced: batch.chicksPlaced,
          todayStr: farmTodayStr(),
          salesLiftedBirds: sold,
        },
      );
      const mortality = cmpSummary.totalMortality;
      const feedKg = cmpSummary.totalFeedKg;
      const remaining = cmpSummary.liveBirds;
      const ageInDays = flockDayNumber(batch.placementDate, farmTodayStr()) ?? 1;

      const latestAvgWeightGrams = weights[0]?.averageWeightGrams || 0;
      const estimatedLiveWeightKg = (remaining * latestAvgWeightGrams) / 1000;
      const estimatedFcr = calculateFCR(feedKg, estimatedLiveWeightKg);

      shedData.push({
        shedNumber: (batch.shedId as any)?.shedNumber,
        shedName: (batch.shedId as any)?.name,
        batchNumber: batch.batchNumber,
        ageInDays,
        chicksPlaced: batch.chicksPlaced,
        birdsRemaining: remaining,
        cumulativeMortality: mortality,
        mortalityPercent: calculateMortalityPercent(
          batch.chicksPlaced,
          mortality,
          false,
        ),
        feedConsumedKg: roundTo(feedKg, 1),
        latestAvgWeightGrams,
        estimatedFcr,
      });
    }

    return shedData.sort((a, b) => a.shedNumber - b.shedNumber);
  }

  /**
   * Feed Reconciliation Report (Purchases, Issues, and Consumed)
   */
  static async getFeedReport(startDate?: string, endDate?: string) {
    const dateQuery: any = {};
    if (startDate && endDate) {
      dateQuery.date = { $gte: startDate, $lte: endDate };
    }

    const purchases = await FeedPurchase.find(dateQuery).sort({ date: -1 });
    const issues = await FeedIssue.find(dateQuery)
      .populate("shedId")
      .sort({ date: -1 });
    const consumedRecords = await DailyRecord.find(dateQuery);

    const totalPurchasedKg = purchases.reduce((sum, p) => sum + p.totalKg, 0);
    const totalPurchasedAmount = purchases.reduce(
      (sum, p) => sum + p.totalAmount,
      0,
    );
    const totalIssuedKg = issues.reduce((sum, i) => sum + i.totalKg, 0);
    const totalConsumedKg = consumedRecords.reduce(
      (sum, r) => sum + r.feedUsedKg,
      0,
    );

    return {
      totalPurchasedKg: roundTo(totalPurchasedKg, 1),
      totalPurchasedAmount: roundTo(totalPurchasedAmount, 2),
      totalIssuedKg: roundTo(totalIssuedKg, 1),
      totalConsumedKg: roundTo(totalConsumedKg, 1),
      reconciliationDifferenceKg: roundTo(totalIssuedKg - totalConsumedKg, 1),
      purchases,
      issues,
    };
  }

  /**
   * Expense Report categorized by Cost Center
   */
  static async getExpenseReport(
    batchId?: string,
    startDate?: string,
    endDate?: string,
  ) {
    const query: any = {};
    if (batchId) query.batchId = batchId;
    if (startDate && endDate) query.date = { $gte: startDate, $lte: endDate };

    const expensesRaw = await Expense.find(query).sort({ date: -1 });
    const expenses = batchId
      ? strictBatchRows(expensesRaw as any[], String(batchId))
      : expensesRaw;

    const byCategory: Record<string, number> = {};
    let totalExpense = 0;

    for (const exp of expenses) {
      byCategory[exp.category] = (byCategory[exp.category] || 0) + exp.amount;
      totalExpense += exp.amount;
    }

    return {
      totalExpense: roundTo(totalExpense, 2),
      byCategory,
      expenses,
    };
  }

  /**
   * Sales & Buyer Ledger Report
   */
  static async getSalesLedgerReport() {
    const sales = await Sale.find().sort({ date: -1 });

    const buyerMap: Record<
      string,
      {
        totalBilled: number;
        totalPaid: number;
        balance: number;
        salesCount: number;
      }
    > = {};

    let grandTotalBilled = 0;
    let grandTotalPaid = 0;

    for (const sale of sales) {
      if (!buyerMap[sale.buyerName]) {
        buyerMap[sale.buyerName] = {
          totalBilled: 0,
          totalPaid: 0,
          balance: 0,
          salesCount: 0,
        };
      }
      buyerMap[sale.buyerName].totalBilled += sale.totalAmount;
      buyerMap[sale.buyerName].totalPaid += sale.amountPaid;
      buyerMap[sale.buyerName].balance += sale.balanceAmount;
      buyerMap[sale.buyerName].salesCount += 1;

      grandTotalBilled += sale.totalAmount;
      grandTotalPaid += sale.amountPaid;
    }

    return {
      grandTotalBilled: roundTo(grandTotalBilled, 2),
      grandTotalPaid: roundTo(grandTotalPaid, 2),
      grandTotalOutstanding: roundTo(grandTotalBilled - grandTotalPaid, 2),
      buyers: Object.entries(buyerMap).map(([buyerName, stats]) => ({
        buyerName,
        totalBilled: roundTo(stats.totalBilled, 2),
        totalPaid: roundTo(stats.totalPaid, 2),
        balance: roundTo(stats.balance, 2),
        salesCount: stats.salesCount,
      })),
      sales,
    };
  }

  /**
   * Staff Wages & Attendance Report
   */
  static async getStaffWagesReport(monthStr: string) {
    // monthStr format: "YYYY-MM"
    const staffList = await Staff.find({ status: "active" });
    const reports = [];

    for (const staff of staffList) {
      const attendance = await Attendance.find({
        staffId: staff._id,
        date: { $regex: `^${monthStr}` },
      });

      const presentCount = attendance.filter(
        (a) => a.status === "present",
      ).length;
      const halfDayCount = attendance.filter(
        (a) => a.status === "half_day",
      ).length;
      const absentCount = attendance.filter(
        (a) => a.status === "absent",
      ).length;
      const leaveCount = attendance.filter((a) => a.status === "leave").length;

      const advances = await StaffAdvance.find({
        staffId: staff._id,
        date: { $regex: `^${monthStr}` },
      });
      const totalAdvances = advances.reduce((sum, a) => sum + a.amount, 0);

      const wageCalc = calculateStaffWage(
        staff.dailyWage,
        presentCount,
        halfDayCount,
        totalAdvances,
      );

      reports.push({
        staffId: staff._id,
        name: staff.name,
        role: staff.role,
        dailyWage: staff.dailyWage,
        presentDays: presentCount,
        halfDays: halfDayCount,
        absentDays: absentCount,
        leaveDays: leaveCount,
        grossWage: wageCalc.grossWage,
        advancesDeducted: wageCalc.advanceDeductions,
        netPayable: wageCalc.netPayable,
      });
    }

    return reports;
  }

  /**
   * Generates Weekly Flock Summary (weeks 1 to 6) in the farm's exact paper register layout
   */
  static async getWeeklySummaryReport(batchId: string): Promise<{
    batch: any;
    weeks: WeeklyFlockSummaryRow[];
  }> {
    const ctx = await this.flockContext(batchId);
    const { batch } = ctx;
    const settings = await FarmSettings.findOne();
    const bagWeightKg = settings?.defaultFeedBagWeightKg || 50.0;
    const dailyRecords = ctx.records;
    const weightRecords = strictBatchRows(
      (await WeightRecord.find({ batchId: ctx.batchId }).sort({
        ageInDays: 1,
      })) as any[],
      ctx.batchId,
    );
    const sales = ctx.sales;
    const dayOf = (r: any): number =>
      flockDayNumber(batch.placementDate, r.date) ??
      (Number(r.ageInDays) || Number(r.dayNumber) || 0);

    // Elapsed weeks only: a Day-5 flock has Week 1, never Weeks 2-6
    // fabricated from the same first records. Closed flocks stop at
    // their closing week.
    const elapsedWeeks = Math.min(6, Math.max(0, Math.ceil(ctx.elapsedDays / 7)));
    const weeks: WeeklyFlockSummaryRow[] = [];
    let prevCumFeed = 0;
    let prevCumMort = 0;

    for (let w = 1; w <= elapsedWeeks; w++) {
      const endAge = w * 7;
      const recordsUpToWeek = dailyRecords.filter((r) => dayOf(r) <= endAge);
      const currentCumFeed = recordsUpToWeek.reduce(
        (sum, r) => sum + recordFeedBags(r, bagWeightKg),
        0,
      );
      const currentCumMort = recordsUpToWeek.reduce(
        (sum, r) => sum + recordMortality(r),
        0,
      );
      const sampleWeight = weightRecords
        .filter((wr: any) => {
          const d =
            flockDayNumber(batch.placementDate, wr.date) ??
            Number(wr.ageInDays) ??
            0;
          return d <= endAge && d >= endAge - 6;
        })
        .pop();
      const ageDays = Math.min(endAge, ctx.elapsedDays);
      const avgWeightGrams =
        sampleWeight?.averageWeightGrams ||
        TARGET_WEIGHTS_BY_DAY[ageDays] ||
        TARGET_WEIGHTS_BY_DAY[endAge] ||
        200;
      // Birds lifted up to this week's end (not only in week 6).
      const liftedUpToWeek = sales
        .filter((s: any) => {
          const d = flockDayNumber(batch.placementDate, s.date);
          return d == null ? w === elapsedWeeks : d <= endAge;
        })
        .reduce((sum: number, s: any) => sum + (Number(s.birdsSold) || 0), 0);

      const row = calculateWeeklyFlockSummaryRow({
        weekNumber: w,
        ageDays,
        totalChicksPlaced: batch.chicksPlaced,
        currentCumulativeFeedBags: currentCumFeed,
        previousCumulativeFeedBags: prevCumFeed,
        currentCumulativeMortality: currentCumMort,
        previousCumulativeMortality: prevCumMort,
        averageWeightGrams: avgWeightGrams,
        totalLiftedBirds: liftedUpToWeek,
        bagWeightKg,
      });
      weeks.push(row);
      prevCumFeed = currentCumFeed;
      prevCumMort = currentCumMort;
    }

    return {
      batch: {
        id: batch._id || batch.id,
        batchNumber: batch.batchNumber,
        shedName: (batch.shedId as any)?.name || "Shed",
        shedNumber: (batch.shedId as any)?.shedNumber || 1,
        chicksPlaced: batch.chicksPlaced,
        placementDate: batch.placementDate,
        expectedCloseDate: batch.expectedCloseDate,
        status: batch.status,
        closedAt: batch.closedAt,
      },
      weeks,
    };
  }

  /**
   * JSON Daily Register for admin Reports UI (paper-register column order).
   */
  static async getDailyRegisterReport(batchId: string) {
    const ctx = await this.flockContext(batchId);
    const { batch } = ctx;
    // Cumulative columns are RECOMPUTED from the flock rows, never
    // read from stored cumulativeMortality/cumulativeFeedBags (those
    // were never maintained, so Cum. Mort showed 0). Opening/closing
    // birds chain from placed - mortality - lifted (culls not
    // deducted), agreeing with summarizeFlock totals.
    let cumMort = 0;
    let cumFeed = 0;
    let cumLifted = 0;
    let prevClosingFeed: number | null = null;
    const placed = Number(batch.chicksPlaced) || 0;
    const rows = ctx.records.map((r: any) => {
      const mort = recordMortality(r);
      const feedBags = recordFeedBags(r);
      const lifted = Number(r.liftedBirds) || 0;
      const openingBirds = Math.max(0, placed - cumMort - cumLifted);
      cumMort += mort;
      cumFeed = roundTo(cumFeed + feedBags, 2);
      cumLifted += lifted;
      const closingBirds = Math.max(0, placed - cumMort - cumLifted);
      const openingFeedStockBags =
        Number(r.openingFeedStockBags) || prevClosingFeed || 0;
      const closingFeedStockBags =
        r.closingFeedStockBags != null && Number(r.closingFeedStockBags) !== 0
          ? Number(r.closingFeedStockBags)
          : roundTo(
              Math.max(
                0,
                openingFeedStockBags +
                  (Number(r.feedReceivedBags) || 0) -
                  feedBags -
                  (Number(r.feedTransferredOutBags) || 0),
              ),
              2,
            );
      prevClosingFeed = closingFeedStockBags;
      return {
        date: recordDateKey(r.date) || r.date,
        dayNumber:
          flockDayNumber(batch.placementDate, r.date) ??
          r.ageInDays ??
          r.dayNumber ??
          0,
        openingFeedStockBags,
        feedUsedDayBags: r.feedUsedDayShiftBags ?? 0,
        feedUsedNightBags: r.feedUsedNightShiftBags ?? 0,
        totalFeed24hBags: roundTo(feedBags, 2),
        cumulativeFeedBags: cumFeed,
        closingFeedStockBags,
        openingBirds,
        mortalityDay: r.mortalityDayShift ?? 0,
        mortalityNight: r.mortalityNightShift ?? 0,
        totalMortality24h: mort,
        cumulativeMortality: cumMort,
        closingBirds,
        liftedBirds: lifted,
        culls: Number(r.culls) || 0,
        feedRemarks: r.feedRemarks || "",
      };
    });

    const chickCost =
      Number(batch.initialCost) ||
      roundTo(
        Number(batch.chicksPlaced || 0) * Number(batch.chickRate || 0),
        2,
      );

    return {
      batchId: ctx.batchId,
      batchNumber: batch.batchNumber,
      chicksPlaced: batch.chicksPlaced,
      chickRate: batch.chickRate,
      chickCost,
      supplier: batch.supplier,
      breed: batch.breed,
      placementDate: batch.placementDate,
      shedName: (batch.shedId as any)?.name || "Shed",
      totalMortality: ctx.summary.totalMortality,
      birdsRemaining: ctx.summary.liveBirds,
      rows,
    };
  }

  /**
   * Exports Daily Register in the EXACT column order of the farm's paper register:
   * Date, Day number, opening feed stock (bags), feed used DAY shift, feed used NIGHT shift,
   * 24h feed total, cumulative feed, closing feed stock, opening birds, mortality DAY shift,
   * mortality NIGHT shift, 24h mortality, cumulative mortality, closing birds, Feed In/Out remarks
   */
  static async exportDailyRegisterCSV(batchId: string): Promise<string> {
    const report = await this.getDailyRegisterReport(batchId);
    const rows = report.rows.map((r) => ({
      Date: r.date,
      "Day number": r.dayNumber,
      "Opening feed stock (bags)": r.openingFeedStockBags,
      "Feed used DAY shift": r.feedUsedDayBags,
      "Feed used NIGHT shift": r.feedUsedNightBags,
      "24h feed total": r.totalFeed24hBags,
      "Cumulative feed": r.cumulativeFeedBags,
      "Closing feed stock": r.closingFeedStockBags,
      "Opening birds": r.openingBirds,
      "Mortality DAY shift": r.mortalityDay,
      "Mortality NIGHT shift": r.mortalityNight,
      "24h mortality": r.totalMortality24h,
      "Cumulative mortality": r.cumulativeMortality,
      "Closing birds": r.closingBirds,
      "Feed In/Out remarks": r.feedRemarks || "",
    }));

    return this.convertToCSV(rows, [
      "Date", "Day number", "Opening feed stock (bags)", "Feed used DAY shift",
      "Feed used NIGHT shift", "24h feed total", "Cumulative feed",
      "Closing feed stock", "Opening birds", "Mortality DAY shift",
      "Mortality NIGHT shift", "24h mortality", "Cumulative mortality",
      "Closing birds", "Feed In/Out remarks",
    ]);
  }

  /**
   * Exports Weekly Flock Summary in the EXACT column order of the farm's paper register:
   * Week, Total chicks, Remaining chicks, Weekly feed (bags), Total feed (bags),
   * Weekly mortality, Total mortality, Average weight (grams), Total weight (kg), TRUE FCR, Farm method (kg/bag)
   */
  static async exportWeeklySummaryCSV(batchId: string): Promise<string> {
    const report = await this.getWeeklySummaryReport(batchId);
    const rows = report.weeks.map((w) => ({
      Week: `Week ${w.weekNumber}`,
      "Total chicks": w.totalChicks,
      "Remaining chicks": w.remainingChicks,
      "Weekly feed (bags)": w.weeklyFeedBags,
      "Total feed (bags)": w.totalFeedBags,
      "Weekly mortality": w.weeklyMortality,
      "Total mortality": w.totalMortality,
      "Average weight (grams)": w.averageWeightGrams,
      "Total weight (kg)": w.totalWeightKg,
      // No feed yet => FCR is undefined, blank in CSV (never 0).
      "TRUE FCR": w.totalFeedBags > 0 ? w.trueFcr : "",
      "Farm method (kg/bag)": w.totalFeedBags > 0 ? w.farmMethodFcr : "",
    }));

    return this.convertToCSV(rows, [
      "Week", "Total chicks", "Remaining chicks", "Weekly feed (bags)",
      "Total feed (bags)", "Weekly mortality", "Total mortality",
      "Average weight (grams)", "Total weight (kg)", "TRUE FCR",
      "Farm method (kg/bag)",
    ]);
  }

  /**
   * Feed Party Ledger Report in bags (who owes whom)
   */
  static async getFeedPartyLedgerReport() {
    const transfers = await FeedTransfer.find().sort({ date: -1 });
    const ledger = calculateFeedPartyLedger(
      transfers.map((t) => ({
        partyName: t.partyName,
        type: t.type,
        bags: t.bags,
      })),
    );
    return {
      transfers,
      ledger,
    };
  }

  /**
   * Generates printable HTML representation for Daily Register in paper register layout
   */
  static async generateDailyRegisterHTML(batchId: string): Promise<string> {
    const report = await this.getDailyRegisterReport(batchId);
    const records = report.rows;

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Daily Register - ${report.batchNumber || "Flock"}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 20px; font-size: 11px; }
    h2, h4 { margin: 4px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border: 1px solid #333; padding: 4px 6px; text-align: right; }
    th { background: #eee; font-weight: bold; }
    .text-left { text-align: left; }
    .text-center { text-align: center; }
  </style>
</head>
<body>
  <h2>Al-Barakah Broiler Farm - Daily Flock Register</h2>
  <h4>Flock: ${report.batchNumber || ""} | Shed: ${report.shedName || "Shed"} | Placed: ${report.chicksPlaced || 0} chicks</h4>
  <table>
    <thead>
      <tr>
        <th class="text-left">Date</th>
        <th>Day #</th>
        <th>Opening Feed (bags)</th>
        <th>Feed Day</th>
        <th>Feed Night</th>
        <th>24h Feed Total</th>
        <th>Cum. Feed</th>
        <th>Closing Feed</th>
        <th>Opening Birds</th>
        <th>Mort Day</th>
        <th>Mort Night</th>
        <th>24h Mort</th>
        <th>Cum. Mort</th>
        <th>Closing Birds</th>
        <th class="text-left">Feed Remarks</th>
      </tr>
    </thead>
    <tbody>
      ${records
        .map(
          (r) => `<tr>
        <td class="text-left">${r.date}</td>
        <td class="text-center">${r.dayNumber}</td>
        <td>${r.openingFeedStockBags ?? 0}</td>
        <td>${r.feedUsedDayBags ?? 0}</td>
        <td>${r.feedUsedNightBags ?? 0}</td>
        <td><strong>${r.totalFeed24hBags || 0}</strong></td>
        <td>${r.cumulativeFeedBags ?? 0}</td>
        <td>${r.closingFeedStockBags ?? 0}</td>
        <td>${r.openingBirds ?? ""}</td>
        <td>${r.mortalityDay ?? 0}</td>
        <td>${r.mortalityNight ?? 0}</td>
        <td><strong>${r.totalMortality24h || 0}</strong></td>
        <td>${r.cumulativeMortality ?? 0}</td>
        <td><strong>${r.closingBirds ?? ""}</strong></td>
        <td class="text-left">${r.feedRemarks || ""}</td>
      </tr>`,
        )
        .join("")}
    </tbody>
  </table>
</body>
</html>`;
  }

  /**
   * Generates printable HTML representation for Weekly Summary in paper register layout
   */
  static async generateWeeklySummaryHTML(batchId: string): Promise<string> {
    const report = await this.getWeeklySummaryReport(batchId);

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Weekly Flock Summary - ${report.batch.batchNumber}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 25px; font-size: 13px; }
    h2, h4 { margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 15px; }
    th, td { border: 1px solid #222; padding: 6px 10px; text-align: right; }
    th { background: #e0e0e0; font-weight: bold; }
    .text-left { text-align: left; }
    .text-center { text-align: center; }
  </style>
</head>
<body>
  <h2>Al-Barakah Broiler Farm - Weekly Flock Summary</h2>
  <h4>Flock: ${report.batch.batchNumber} | Shed: ${report.batch.shedName} | Placed: ${report.batch.chicksPlaced} chicks</h4>
  <table>
    <thead>
      <tr>
        <th class="text-left">Week</th>
        <th>Total Chicks</th>
        <th>Remaining Chicks</th>
        <th>Weekly Feed (bags)</th>
        <th>Total Feed (bags)</th>
        <th>Weekly Mortality</th>
        <th>Total Mortality</th>
        <th>Avg Weight (g)</th>
        <th>Total Weight (kg)</th>
        <th>TRUE FCR</th>
        <th>Farm Method (kg/bag)</th>
      </tr>
    </thead>
    <tbody>
      ${report.weeks
        .map(
          (w) => `<tr>
        <td class="text-left">Week ${w.weekNumber} (Day ${w.ageDays})</td>
        <td>${w.totalChicks}</td>
        <td><strong>${w.remainingChicks}</strong></td>
        <td>${w.weeklyFeedBags}</td>
        <td><strong>${w.totalFeedBags}</strong></td>
        <td>${w.weeklyMortality}</td>
        <td>${w.totalMortality}</td>
        <td>${w.averageWeightGrams}</td>
        <td>${w.totalWeightKg}</td>
        <td><strong>${w.totalFeedBags > 0 ? w.trueFcr : ""}</strong></td>
        <td><em>${w.totalFeedBags > 0 ? w.farmMethodFcr : ""}</em></td>
      </tr>`,
        )
        .join("")}
    </tbody>
  </table>
  <p style="margin-top:20px; font-size:11px; color:#555;">
    * Note: <strong>TRUE FCR</strong> = total feed (kg) / total live weight (kg). <em>Farm method</em> = total live weight (kg) / total feed (bags).
  </p>
</body>
</html>`;
  }

  /**
   * Formats array of objects to CSV string
   */
  static convertToCSV(data: any[], headersOverride?: string[]): string {
    // With explicit headers an empty report still downloads a valid
    // header-only CSV instead of a 0-byte file. Without them the
    // legacy empty-string behaviour is kept.
    if (!data || data.length === 0)
      return headersOverride?.length ? headersOverride.join(",") : "";
    const headers = headersOverride?.length
      ? headersOverride
      : Object.keys(data[0]);
    const rows = data.map((row) =>
      headers
        .map((header) => {
          const val = row[header];
          if (val === null || val === undefined) return '""';
          if (typeof val === "object")
            return `"${JSON.stringify(val).replace(/"/g, '""')}"`;
          return `"${String(val).replace(/"/g, '""')}"`;
        })
        .join(","),
    );
    return [headers.join(","), ...rows].join("\n");
  }
}
