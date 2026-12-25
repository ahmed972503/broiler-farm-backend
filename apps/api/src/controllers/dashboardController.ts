import { Response } from "express";
import {
  Shed,
  Batch,
  DailyRecord,
  Alert,
  VaccinationTask,
  FeedStock,
  Expense,
  Sale,
  WeightRecord,
  DailyKharchaEntry,
} from "../models";
import { AuthRequest } from "../middleware/auth";
import {
  calculateBirdsRemaining,
  calculateMortalityPercent,
  calculateFCR,
  roundTo,
} from "@broiler/shared";
import { filterFlockRecords, recordMortality } from "../utils/flockRecords";

export class DashboardController {
  static async getAdminDashboard(
    _req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const todayStr = new Date().toISOString().split("T")[0];
      const sheds = await Shed.find()
        .populate("assignedWorkerId", "name phone")
        .sort({ shedNumber: 1 });

      // Batch-load batches / daily records / weights (avoid per-shed N+1)
      const batchIds = sheds
        .map((s: any) =>
          String(s.currentBatchId?.id || s.currentBatchId?._id || s.currentBatchId || ""),
        )
        .filter(Boolean);

      // 7-day trend dates (needed before the parallel fetch below)
      const past7Dates: string[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        past7Dates.push(d.toISOString().split("T")[0]);
      }

      // All independent queries in ONE parallel round-trip.
      // Previously alerts/vaccinations/stock/expenses/sales/trend ran
      // sequentially after the batch queries (~9 DB round-trips total).
      const [
        batches,
        allDailyForBatches,
        allDailyForSheds,
        allWeights,
        alerts,
        pendingVaccinations,
        rawFeedStocks,
        allExpenses,
        allKharcha,
        activeBatches,
        allSales,
        trendRecords,
      ] = await Promise.all([
        batchIds.length
          ? Batch.find({ id: { $in: batchIds } })
          : Promise.resolve([]),
        batchIds.length
          ? DailyRecord.find({ batchId: { $in: batchIds } })
          : Promise.resolve([]),
        sheds.length
          ? DailyRecord.find({
              shedId: {
                $in: sheds.map((s: any) => String(s._id || s.id || "")).filter(Boolean),
              },
            })
          : Promise.resolve([]),
        batchIds.length
          ? WeightRecord.find({ batchId: { $in: batchIds } }).sort({
              ageInDays: -1,
            })
          : Promise.resolve([]),
        Alert.find({ isResolved: false }).sort({
          severity: 1,
          createdAt: -1,
        }),
        VaccinationTask.find({
          status: "pending",
          dueDate: { $lte: todayStr },
        })
          .populate("shedId", "name shedNumber")
          .sort({ dueDate: 1 }),
        FeedStock.find(),
        Expense.find(),
        DailyKharchaEntry.find(),
        Batch.find({ status: "active" }),
        Sale.find(),
        DailyRecord.find({ date: { $in: past7Dates } }),
      ]);

      const batchMap = new Map(
        [...(batches as any[]), ...(activeBatches as any[])].map((b) => [
          String(b._id || b.id),
          b,
        ]),
      );
      // Fallback: shed.currentBatchId can be stale/missing while an active
      // batch exists for the shed (worker screens resolve it this way).
      const activeBatchByShed = new Map<string, any>();
      for (const b of activeBatches as any[]) {
        const sid = String(b.shedId?.id || b.shedId?._id || b.shedId || "");
        if (sid && !activeBatchByShed.has(sid)) activeBatchByShed.set(sid, b);
      }
      const recordsByBatch = new Map<string, any[]>();
      for (const r of allDailyForBatches as any[]) {
        const key = String(r.batchId?.id || r.batchId?._id || r.batchId || "");
        if (!recordsByBatch.has(key)) recordsByBatch.set(key, []);
        recordsByBatch.get(key)!.push(r);
      }
      const latestWeightByBatch = new Map<string, any>();
      for (const w of allWeights as any[]) {
        const key = String(w.batchId?.id || w.batchId?._id || w.batchId || "");
        if (!latestWeightByBatch.has(key)) latestWeightByBatch.set(key, w);
      }

      const shedCards = sheds.map((shed: any) => {
        let currentBatchData = null;
        const bid = String(
          shed.currentBatchId?.id ||
            shed.currentBatchId?._id ||
            shed.currentBatchId ||
            "",
        );
        const batch =
          (bid ? batchMap.get(bid) : null) ||
          activeBatchByShed.get(String(shed._id || shed.id || "")) ||
          null;

        if (batch) {
          const placement = new Date(batch.placementDate);
          const today = new Date();
          const ageInDays = Math.max(
            1,
            Math.floor(
              (today.getTime() - placement.getTime()) / (1000 * 60 * 60 * 24),
            ) + 1,
          );

          const batchRecs = recordsByBatch.get(String(batch._id || batch.id)) || [];
          const placeKey = String(batch.placementDate || "").slice(0, 10);
          const byDate = new Map<string, any>();
          for (const r of allDailyForSheds as any[]) {
            const rs = String(r.shedId?.id || r.shedId?._id || r.shedId || "");
            const k = String(r.date || "").slice(0, 10);
            if (rs === String(shed._id || shed.id || "") && k && (!placeKey || k >= placeKey)) byDate.set(k, r);
          }
          for (const r of batchRecs) byDate.set(String(r.date || "").slice(0, 10), r);
          const allRecords = [...byDate.values()];
          const throughToday = filterFlockRecords(allRecords, {
            placementDate: batch.placementDate,
            chicksPlaced: batch.chicksPlaced,
            ageInDays,
            todayStr,
          });
          const cumulativeMortality = throughToday.reduce(
            (sum, r) =>
              sum + recordMortality(r),
            0,
          );
          const cumulativeCulls = throughToday.reduce(
            (sum, r) => sum + (r.culls || 0),
            0,
          );
          const totalLifted = throughToday.reduce(
            (sum: number, r: any) => sum + (Number(r.liftedBirds) || 0),
            0,
          );
          // Same formula as worker: placed - mortality - lifted,
          // culls not deducted.
          const birdsRemaining = calculateBirdsRemaining(
            batch.chicksPlaced,
            cumulativeMortality,
            cumulativeCulls,
            totalLifted,
          );
          const mortalityPercent = calculateMortalityPercent(
            batch.chicksPlaced,
            cumulativeMortality,
            false,
          );

          const todayRecord = throughToday.find((r) => r.date === todayStr);
          const latestWeightRecord = latestWeightByBatch.get(
            String(batch._id || batch.id),
          );

          const totalFeedConsumedKg = throughToday.reduce(
            (sum, r) => sum + (r.feedUsedKg || 0),
            0,
          );
          const latestWeightGrams = latestWeightRecord?.averageWeightGrams || 0;
          const liveWeightKg = (birdsRemaining * latestWeightGrams) / 1000;
          const fcrEstimate = calculateFCR(totalFeedConsumedKg, liveWeightKg);

          currentBatchData = {
            batchId: String(batch._id || batch.id),
            batchNumber: batch.batchNumber,
            ageInDays,
            chicksPlaced: batch.chicksPlaced,
            birdsRemaining,
            cumulativeMortality,
            mortalityPercent,
            feedConsumedTodayKg: todayRecord ? todayRecord.feedUsedKg : 0,
            latestAvgWeightGrams: latestWeightGrams,
            fcrEstimate,
            lastEntryTime: todayRecord
              ? (todayRecord.updatedAt || todayRecord.createdAt).toISOString()
              : undefined,
            hasEntryToday: !!todayRecord,
            missingEntryWarning: !todayRecord,
          };
        }

        return {
          shedId: String(shed._id || shed.id),
          shedName: shed.name,
          shedNumber: shed.shedNumber,
          status: shed.status,
          workerName: (shed.assignedWorkerId as any)?.name || "Admin",
          currentBatch: currentBatchData,
        };
      });

      // Feed Stock Status (fetched in parallel above)
      const feedStocks = [
        {
          feedType: "feed",
          currentBags: rawFeedStocks.reduce(
            (sum, st) => sum + (Number(st.currentBags) || 0),
            0,
          ),
          currentKg: rawFeedStocks.reduce(
            (sum, st) => sum + (Number(st.currentKg) || 0),
            0,
          ),
        },
      ];

      // Financial Quick Summary (fetched in parallel above)
      // Expenses live in TWO places: admin Expense records AND daily
      // kharcha entries (worker/sheets). Dashboard must count both,
      // otherwise it shows Rs 0 while kharcha exists.
      const totalExpenses =
        allExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0) +
        (allKharcha as any[]).reduce(
          (sum, e) => sum + (Number(e.amount) || 0),
          0,
        );

      const totalSalesRevenue = allSales.reduce(
        (sum, s) => sum + (Number(s.totalAmount) || 0),
        0,
      );
      const totalCashReceived = allSales.reduce(
        (sum, s) => sum + (Number(s.amountPaid) || 0),
        0,
      );
      const outstandingReceivables = allSales.reduce(
        (sum, s) => sum + (Number(s.balanceAmount) || 0),
        0,
      );
      const netFarmProfit = roundTo(totalSalesRevenue - totalExpenses, 2);

      // 7-Day Trend Charts Data (fetched in parallel above)
      const trendData = past7Dates.map((date) => {
        const dayRecords = trendRecords.filter((r) => r.date === date);
        const mortalityCount = dayRecords.reduce(
          (sum, r) => sum + r.mortalityCount,
          0,
        );
        const feedUsedKg = dayRecords.reduce((sum, r) => sum + r.feedUsedKg, 0);
        return {
          date,
          mortalityCount,
          feedUsedKg: roundTo(feedUsedKg, 1),
        };
      });

      res.json({
        success: true,
        data: {
          sheds: shedCards,
          alerts: {
            total: alerts.length,
            criticalCount: alerts.filter((a) => a.severity === "critical")
              .length,
            warningCount: alerts.filter((a) => a.severity === "warning").length,
            list: alerts,
          },
          pendingVaccinations,
          feedStocks,
          financials: {
            totalExpenses: roundTo(totalExpenses, 2),
            totalSalesRevenue: roundTo(totalSalesRevenue, 2),
            totalCashReceived: roundTo(totalCashReceived, 2),
            outstandingReceivables: roundTo(outstandingReceivables, 2),
            netFarmProfit,
          },
          trends: trendData,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
}
