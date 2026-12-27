import {
  Batch,
  Shed,
  DailyRecord,
  WeightRecord,
  Sale,
  Expense,
  VaccinationTemplate,
  VaccinationTask,
  IBatch,
  DailyKharchaEntry,
} from "../models";
import {
  calculateBirdsRemaining,
  calculateMortalityPercent,
  calculateFCR,
  calculateCostPerKg,
  calculateBatchProfit,
  calculateLivabilityPercent,
  calculateEPEF,
  roundTo,
  sumExpenses,
  summarizeSales,
  BatchCloseSummary,
} from "@broiler/shared";
import { logAuditEvent } from "./auditService";
import { summarizeFlock, flockDayNumber, vaccinationDueDate } from "../utils/flockRecords";
import { recomputeVaccinationDueDates } from "./vaccinationDueDates";

export class BatchService {
  /**
   * Creates a new flock batch, verifies shed availability, and seeds vaccination tasks
   */
  static async createBatch(params: {
    batchNumber: string;
    shedId: string;
    chicksPlaced: number;
    placementDate: string;
    expectedCloseDate: string;
    supplier: string;
    breed: string;
    chickRate: number;
    userId: string;
  }): Promise<IBatch> {
    const shed = await Shed.findById(params.shedId);
    if (!shed) {
      throw new Error("Specified shed does not exist");
    }

    // Verify no currently active batch exists for this shed
    const activeBatch = await Batch.findOne({
      shedId: params.shedId,
      status: "active",
    });
    if (activeBatch) {
      throw new Error(
        `Shed ${shed.shedNumber} already has an active flock (${activeBatch.batchNumber}). Please close it before placing new chicks.`,
      );
    }

    const initialCost = roundTo(params.chicksPlaced * params.chickRate, 2);

    const batch = await Batch.create({
      batchNumber: params.batchNumber,
      shedId: params.shedId,
      chicksPlaced: params.chicksPlaced,
      placementDate: params.placementDate,
      expectedCloseDate: params.expectedCloseDate,
      supplier: params.supplier,
      breed: params.breed || "Cobb 500",
      chickRate: params.chickRate,
      initialCost,
      status: "active",
    });

    // Update shed status and active pointer
    shed.status = "active";
    shed.currentBatchId = batch._id as any;
    await shed.save();

    // Auto-generate vaccination tasks from standard template
    const template =
      (await VaccinationTemplate.findOne({ isDefault: true })) ||
      (await VaccinationTemplate.findOne());
    if (template && template.schedule && template.schedule.length > 0) {
      const tasksToCreate = template.schedule.map((item) => {
        return {
          batchId: batch._id,
          shedId: batch.shedId,
          ageInDays: item.ageInDays,
          // Placement = Day 1: due = placement + (age - 1), never +age.
          dueDate:
            vaccinationDueDate(params.placementDate, item.ageInDays) ||
            String(params.placementDate).slice(0, 10),
          vaccineName: item.vaccineName,
          route: item.route,
          status: "pending",
          notes: item.notes || "",
        };
      });
      await VaccinationTask.insertMany(tasksToCreate);
    }

    // Record initial chick expense automatically
    await Expense.create({
      batchId: batch._id,
      category: "chicks",
      amount: initialCost,
      date: params.placementDate,
      description: `Chick placement purchase: ${params.chicksPlaced} chicks @ PKR ${params.chickRate} from ${params.supplier}`,
      paymentMethod: "cash",
      paidTo: params.supplier,
      createdBy: params.userId,
    });

    await logAuditEvent({
      entityType: "Batch",
      entityId: batch._id.toString(),
      action: "CREATE",
      performedBy: params.userId,
      newState: batch.toObject(),
    });

    return batch;
  }

  /**
   * Updates an existing flock batch details (e.g. chicks count, rate, dates, breed, supplier)
   * and synchronizes the associated chick purchase expense and audit log.
   */
  static async updateBatch(params: {
    batchId: string;
    batchNumber?: string;
    shedId?: string;
    chicksPlaced?: number;
    placementDate?: string;
    expectedCloseDate?: string;
    supplier?: string;
    breed?: string;
    chickRate?: number;
    userId: string;
  }): Promise<IBatch> {
    const batch = await Batch.findById(params.batchId);
    if (!batch) {
      throw new Error("Flock batch not found");
    }

    const oldState = batch.toObject();

    if (params.batchNumber) batch.batchNumber = params.batchNumber.trim();
    if (params.chicksPlaced && params.chicksPlaced > 0) batch.chicksPlaced = params.chicksPlaced;
    if (params.placementDate) batch.placementDate = params.placementDate;
    if (params.expectedCloseDate) batch.expectedCloseDate = params.expectedCloseDate;
    if (params.supplier) batch.supplier = params.supplier.trim();
    if (params.breed) batch.breed = params.breed.trim();
    if (params.chickRate !== undefined && params.chickRate >= 0) batch.chickRate = params.chickRate;

    // Recalculate initial cost
    batch.initialCost = roundTo(batch.chicksPlaced * batch.chickRate, 2);

    await batch.save();

    // Placement date corrected (e.g. batch created a day before birds
    // actually placed): relabel every daily record's flock day. This is
    // a label recompute only, entry lock does not block it.
    if (
      params.placementDate &&
      String(oldState.placementDate || "").slice(0, 10) !==
        String(params.placementDate).slice(0, 10)
    ) {
      const records = await DailyRecord.find({ batchId: batch._id });
      for (const record of records as any[]) {
        const day = flockDayNumber(params.placementDate, record.date);
        if (day == null) continue;
        if (record.ageInDays !== day || record.dayNumber !== day) {
          record.ageInDays = day;
          record.dayNumber = day;
          await record.save();
        }
      }
      const weightRecords = await WeightRecord.find({ batchId: batch._id });
      for (const record of weightRecords as any[]) {
        const day = flockDayNumber(params.placementDate, record.date);
        if (day != null && record.ageInDays !== day) {
          record.ageInDays = day;
          await record.save();
        }
      }
    }

    // Vaccination tasks shift with the placement date (audit
    // 2026-12-21: they did not). Recompute from the saved placement
    // whenever a placement date is supplied, which also repairs
    // legacy tasks stored one day late.
    if (params.placementDate) {
      await recomputeVaccinationDueDates({ batchId: batch._id });
    }

    // Also update associated chicks expense if exists
    await Expense.findOneAndUpdate(
      { batchId: batch._id, category: "chicks" },
      {
        amount: batch.initialCost,
        date: batch.placementDate,
        paidTo: batch.supplier,
        description: `Chick placement purchase: ${batch.chicksPlaced} chicks @ PKR ${batch.chickRate} from ${batch.supplier}`,
      }
    );

    // Audit log
    logAuditEvent({
      entityType: "Batch",
      entityId: batch._id.toString(),
      action: "UPDATE",
      performedBy: params.userId,
      previousState: oldState,
      newState: batch.toObject(),
    });

    return batch;
  }

  /**
   * Closes a flock batch, calculating final FCR, Mortality, Costs, Sales, Profit, and EPEF
   */
  static async closeBatch(params: {
    batchId: string;
    closedAt: string;
    finalMortalityAdjustment?: number;
    finalCullsAdjustment?: number;
    notes?: string;
    userId: string;
  }): Promise<IBatch> {
    const batch = await Batch.findById(params.batchId);
    if (!batch) {
      throw new Error("Batch not found");
    }
    if (batch.status === "closed") {
      throw new Error("Batch is already closed");
    }

    const previousState = batch.toObject();

    // 1+2. Daily records + sales through shared guardrail (dedupe,
    // strict flock scope, one lifted source).
    const shedIdClose = String(
      (batch.shedId as any)?.id || (batch.shedId as any)?._id || batch.shedId || "",
    );
    const [batchRecs, shedRecs, sales] = await Promise.all([
      DailyRecord.find({ batchId: batch._id }),
      shedIdClose ? DailyRecord.find({ shedId: shedIdClose }) : Promise.resolve([]),
      Sale.find({ batchId: batch._id }),
    ]);
    const totalBirdsSold = sales.reduce(
      (sum, s) => sum + (Number(s.birdsSold) || 0), 0,
    );
    const flockSummary = summarizeFlock(
      [...(batchRecs as any[]), ...(shedRecs as any[])],
      {
        batchId: String(batch._id || (batch as any).id || ""),
        shedId: shedIdClose || undefined,
        placementDate: batch.placementDate,
        chicksPlaced: batch.chicksPlaced,
        todayStr: String(params.closedAt || "").slice(0, 10) || undefined,
        salesLiftedBirds: totalBirdsSold,
      },
    );
    const totalMortality =
      flockSummary.totalMortality + (params.finalMortalityAdjustment || 0);
    const totalCulls =
      flockSummary.totalCulls + (params.finalCullsAdjustment || 0);
    const totalFeedConsumedBags = flockSummary.totalFeedBags;
    const totalLiveWeightSoldKg = sales.reduce(
      (sum, s) => sum + s.totalLiveWeightKg,
      0,
    );
    const totalSalesRevenue = summarizeSales(sales as any[]).revenue;

    // 3. Gather all Batch Expenses
    const expenses = await Expense.find({ batchId: batch._id });
    const totalFeedCost = expenses
      .filter((e) => e.category === "feed")
      .reduce((sum, e) => sum + e.amount, 0);
    const totalMedicineCost = expenses
      .filter((e) => e.category === "medicine")
      .reduce((sum, e) => sum + e.amount, 0);
    const totalOtherExpenses = expenses
      .filter(
        (e) =>
          e.category !== "chicks" &&
          e.category !== "feed" &&
          e.category !== "medicine",
      )
      .reduce((sum, e) => sum + e.amount, 0);
    const kharcha = await DailyKharchaEntry.find({ batchId: batch._id });
    const totalBatchCost = sumExpenses(expenses as any[], kharcha as any[]);

    // 4. Calculate Final Age in Days
    const finalAgeDays =
      flockDayNumber(batch.placementDate, params.closedAt) ?? 1;

    // 5. Compute Business Metrics using pure formulas
    const birdsRemaining = calculateBirdsRemaining(
      batch.chicksPlaced,
      totalMortality,
      totalCulls,
      totalBirdsSold,
    );
    const mortalityRatePercent = calculateMortalityPercent(
      batch.chicksPlaced,
      totalMortality,
      false,
    );
    const livabilityPercent = calculateLivabilityPercent(
      batch.chicksPlaced,
      birdsRemaining,
      totalBirdsSold,
    );
    const averageLiveWeightSoldKg =
      totalBirdsSold > 0
        ? roundTo(totalLiveWeightSoldKg / totalBirdsSold, 3)
        : 0;
    const fcr = calculateFCR(totalFeedConsumedBags * 50, totalLiveWeightSoldKg);
    const costPerKgSold = calculateCostPerKg(
      totalBatchCost,
      totalLiveWeightSoldKg,
    );
    const netProfit = calculateBatchProfit(totalSalesRevenue, totalBatchCost);
    const epef = calculateEPEF(
      livabilityPercent,
      averageLiveWeightSoldKg,
      finalAgeDays,
      fcr,
    );

    const closeSummary: BatchCloseSummary = {
      closedAt: params.closedAt,
      finalAgeDays,
      birdsPlaced: batch.chicksPlaced,
      birdsRemaining,
      totalMortality,
      mortalityRatePercent,
      totalCulls,
      totalBirdsSold,
      totalLiveWeightSoldKg: roundTo(totalLiveWeightSoldKg, 2),
      averageLiveWeightSoldKg,
      totalFeedConsumedBags: roundTo(totalFeedConsumedBags, 2),
      fcr,
      totalChickCost: batch.initialCost,
      totalFeedCost: roundTo(totalFeedCost, 2),
      totalMedicineCost: roundTo(totalMedicineCost, 2),
      totalOtherExpenses: roundTo(totalOtherExpenses, 2),
      totalBatchCost: roundTo(totalBatchCost, 2),
      costPerKgSold,
      totalSalesRevenue: roundTo(totalSalesRevenue, 2),
      netProfit,
      livabilityPercent,
      epef,
      notes: params.notes || "",
    };

    batch.status = "closed";
    batch.closedAt = params.closedAt;
    batch.closeSummary = closeSummary;
    await batch.save();

    // Mark Shed as Cleaning
    const shed = await Shed.findById(batch.shedId);
    if (shed) {
      shed.status = "cleaning";
      shed.currentBatchId = null;
      await shed.save();
    }

    await logAuditEvent({
      entityType: "Batch",
      entityId: batch._id.toString(),
      action: "UPDATE",
      performedBy: params.userId,
      previousState,
      newState: batch.toObject(),
    });

    return batch;
  }
}
