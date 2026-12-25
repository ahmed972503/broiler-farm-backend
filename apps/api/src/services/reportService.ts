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
} from "@broiler/shared";
import { filterFlockRecords, recordMortality, summarizeFlock, flockDayNumber, farmTodayStr } from "../utils/flockRecords";

export class ReportService {
  /**
   * Generates comprehensive Batch Performance Report
   */
  static async getBatchReport(batchId: string) {
    const batch = await Batch.findById(batchId).populate("shedId");
    if (!batch) throw new Error("Batch not found");

    const shedIdOfBatch = String(
      (batch.shedId as any)?.id || (batch.shedId as any)?._id || batch.shedId || "",
    );
    const [batchRecs, shedRecs] = await Promise.all([
      DailyRecord.find({ batchId }).sort({ date: 1 }),
      shedIdOfBatch
        ? DailyRecord.find({ shedId: shedIdOfBatch }).sort({ date: 1 })
        : Promise.resolve([]),
    ]);
    const weightRecords = await WeightRecord.find({ batchId }).sort({
      ageInDays: 1,
    });
    const sales = await Sale.find({ batchId }).sort({ date: 1 });
    const expenses = await Expense.find({ batchId }).sort({ date: 1 });
    const kharcha = await DailyKharchaEntry.find({ batchId });

    const totalBirdsSold = sales.reduce((sum, s) => sum + (Number(s.birdsSold) || 0), 0);
    const flockSummary = summarizeFlock(
      [...(batchRecs as any[]), ...(shedRecs as any[])],
      {
        batchId: String(batch._id || (batch as any).id || ""),
        shedId: shedIdOfBatch || undefined,
        placementDate: batch.placementDate,
        chicksPlaced: batch.chicksPlaced,
        todayStr: farmTodayStr(),
        salesLiftedBirds: totalBirdsSold,
      },
    );
    const dailyRecords = flockSummary.records;
    const totalMortality = flockSummary.totalMortality;
    const totalCulls = flockSummary.totalCulls;
    const totalFeedKg = flockSummary.totalFeedKg;
    const totalLiveWeightSoldKg = sales.reduce(
      (sum, s) => sum + s.totalLiveWeightKg,
      0,
    );
    const totalSalesRevenue = summarizeSales(sales as any[]).revenue;
    const totalBatchCost = sumExpenses(expenses as any[], kharcha as any[]);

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
    const fcr = calculateFCR(totalFeedKg, totalLiveWeightSoldKg);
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
        initialCost:
          Number(batch.initialCost) ||
          roundTo(
            Number(batch.chicksPlaced || 0) * Number(batch.chickRate || 0),
            2,
          ),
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
        totalBirdsSold,
        totalLiveWeightSoldKg: roundTo(totalLiveWeightSoldKg, 2),
        averageLiveWeightSoldKg:
          totalBirdsSold > 0
            ? roundTo(totalLiveWeightSoldKg / totalBirdsSold, 3)
            : 0,
        fcr,
        chickCost:
          Number(batch.initialCost) ||
          roundTo(
            Number(batch.chicksPlaced || 0) * Number(batch.chickRate || 0),
            2,
          ),
        totalBatchCost: roundTo(totalBatchCost, 2),
        costPerKg,
        totalSalesRevenue: roundTo(totalSalesRevenue, 2),
        netProfit,
        livability,
      },
      dailyRecords,
      weightRecords,
      sales,
      expenses,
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
      const sales = await Sale.find({ batchId: batch._id });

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

    const expenses = await Expense.find(query).sort({ date: -1 });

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
    const batch = await Batch.findById(batchId).populate("shedId");
    if (!batch) throw new Error("Batch not found");

    const settings = await FarmSettings.findOne();
    const bagWeightKg = settings?.defaultFeedBagWeightKg || 50.0;

    const dailyRecords = await DailyRecord.find({ batchId }).sort({
      ageInDays: 1,
      date: 1,
    });
    const weightRecords = await WeightRecord.find({ batchId }).sort({
      ageInDays: 1,
    });
    const sales = await Sale.find({ batchId });

    const totalLiftedBirds = sales.reduce(
      (sum, s) => sum + (s.birdsSold || 0),
      0,
    );

    const weeks: WeeklyFlockSummaryRow[] = [];
    let prevCumFeed = 0;
    let prevCumMort = 0;

    for (let w = 1; w <= 6; w++) {
      const endAge = w * 7;
      // Records up to end of week
      const recordsUpToWeek = dailyRecords.filter((r) => r.ageInDays <= endAge);
      if (recordsUpToWeek.length === 0) continue;

      const currentCumFeed = recordsUpToWeek.reduce(
        (sum, r) => sum + (r.feedUsed24hBags || r.feedUsedBags || 0),
        0,
      );
      const currentCumMort = recordsUpToWeek.reduce(
        (sum, r) => sum + (r.mortality24h || r.mortalityCount || 0),
        0,
      );

      // Find closest sample weight for this week
      const sampleWeight = weightRecords
        .filter((wr) => wr.ageInDays <= endAge && wr.ageInDays >= endAge - 6)
        .pop();
      const avgWeightGrams =
        sampleWeight?.averageWeightGrams ||
        TARGET_WEIGHTS_BY_DAY[endAge] ||
        200;

      const row = calculateWeeklyFlockSummaryRow({
        weekNumber: w,
        ageDays: endAge,
        totalChicksPlaced: batch.chicksPlaced,
        currentCumulativeFeedBags: currentCumFeed,
        previousCumulativeFeedBags: prevCumFeed,
        currentCumulativeMortality: currentCumMort,
        previousCumulativeMortality: prevCumMort,
        averageWeightGrams: avgWeightGrams,
        totalLiftedBirds: w === 6 ? totalLiftedBirds : 0,
        bagWeightKg,
      });

      weeks.push(row);
      prevCumFeed = currentCumFeed;
      prevCumMort = currentCumMort;
    }

    return {
      batch: {
        id: batch._id,
        batchNumber: batch.batchNumber,
        shedName: (batch.shedId as any)?.name || "Shed",
        shedNumber: (batch.shedId as any)?.shedNumber || 1,
        chicksPlaced: batch.chicksPlaced,
        placementDate: batch.placementDate,
        expectedCloseDate: batch.expectedCloseDate,
      },
      weeks,
    };
  }

  /**
   * JSON Daily Register for admin Reports UI (paper-register column order).
   */
  static async getDailyRegisterReport(batchId: string) {
    const batch = await Batch.findById(batchId).populate("shedId");
    if (!batch) throw new Error("Batch not found");

    const dailyRecords = await DailyRecord.find({ batchId }).sort({
      date: 1,
      ageInDays: 1,
    });
    const rows = dailyRecords.map((r) => ({
      date: r.date,
      dayNumber: r.ageInDays ?? r.dayNumber ?? 0,
      openingFeedStockBags: r.openingFeedStockBags ?? 0,
      feedUsedDayBags: r.feedUsedDayShiftBags ?? 0,
      feedUsedNightBags: r.feedUsedNightShiftBags ?? 0,
      totalFeed24hBags: r.feedUsed24hBags || r.feedUsedBags || 0,
      cumulativeFeedBags: r.cumulativeFeedBags ?? 0,
      closingFeedStockBags: r.closingFeedStockBags ?? 0,
      openingBirds: r.openingBirds ?? 0,
      mortalityDay: r.mortalityDayShift ?? 0,
      mortalityNight: r.mortalityNightShift ?? 0,
      totalMortality24h: r.mortality24h || r.mortalityCount || 0,
      cumulativeMortality: r.cumulativeMortality ?? 0,
      closingBirds: r.closingBirds ?? 0,
      feedRemarks: r.feedRemarks || "",
    }));

    const chickCost =
      Number(batch.initialCost) ||
      roundTo(
        Number(batch.chicksPlaced || 0) * Number(batch.chickRate || 0),
        2,
      );

    return {
      batchNumber: batch.batchNumber,
      chicksPlaced: batch.chicksPlaced,
      chickRate: batch.chickRate,
      chickCost,
      supplier: batch.supplier,
      breed: batch.breed,
      placementDate: batch.placementDate,
      shedName: (batch.shedId as any)?.name || "Shed",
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

    return this.convertToCSV(rows);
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
      "TRUE FCR": w.trueFcr,
      "Farm method (kg/bag)": w.farmMethodFcr,
    }));

    return this.convertToCSV(rows);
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
    const batch = await Batch.findById(batchId).populate("shedId");
    const records = await DailyRecord.find({ batchId }).sort({ date: 1 });

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Daily Register - ${batch?.batchNumber || "Flock"}</title>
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
  <h4>Flock: ${batch?.batchNumber || ""} | Shed: ${(batch?.shedId as any)?.name || "Shed"} | Placed: ${batch?.chicksPlaced || 0} chicks</h4>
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
        <td class="text-center">${r.ageInDays}</td>
        <td>${r.openingFeedStockBags ?? 0}</td>
        <td>${r.feedUsedDayShiftBags ?? 0}</td>
        <td>${r.feedUsedNightShiftBags ?? 0}</td>
        <td><strong>${r.feedUsed24hBags || r.feedUsedBags || 0}</strong></td>
        <td>${r.cumulativeFeedBags ?? 0}</td>
        <td>${r.closingFeedStockBags ?? 0}</td>
        <td>${r.openingBirds ?? ""}</td>
        <td>${r.mortalityDayShift ?? 0}</td>
        <td>${r.mortalityNightShift ?? 0}</td>
        <td><strong>${r.mortality24h || r.mortalityCount || 0}</strong></td>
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
        <td><strong>${w.trueFcr}</strong></td>
        <td><em>${w.farmMethodFcr}</em></td>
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
  static convertToCSV(data: any[]): string {
    if (!data || data.length === 0) return "";
    const headers = Object.keys(data[0]);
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
