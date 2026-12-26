import { Response } from "express";
import {
  Shed,
  Batch,
  DailyRecord,
  Alert,
  VaccinationTask,
  FeedStock,
  FeedIssue,
  FeedPurchase,
  Expense,
  Sale,
  WeightRecord,
  DailyKharchaEntry,
} from "../models";
import { AuthRequest } from "../middleware/auth";
import {
  calculateMortalityPercent,
  calculateFCR,
  roundTo,
  summarizeFlock,
  sumExpenses,
  summarizeSales,
  summarizeFeedStock,
  summarizeFeedSupplierLedger,
  summarizeShedFeed,
  recordMortality,
  flockDayNumber,
  farmTodayStr,
  recordDateKey,
} from "@broiler/shared";
import { recomputeVaccinationDueDates } from "../services/vaccinationDueDates";

export class DashboardController {
  static async getAdminDashboard(
    _req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const todayStr = farmTodayStr();
      // Pending vaccination dueDates: repair legacy one-day-late
      // rows before the due/overdue query below reads them.
      await recomputeVaccinationDueDates({ status: "pending" });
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
        const d = new Date(Date.now() - i * 86400000);
        past7Dates.push(farmTodayStr(d));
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
        allFeedIssues,
        allFeedPurchases,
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
        sheds.length
          ? FeedIssue.find({
              shedId: {
                $in: sheds.map((s: any) => String(s._id || s.id || "")).filter(Boolean),
              },
            })
          : Promise.resolve([]),
        FeedPurchase.find(),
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
          const ageInDays =
            flockDayNumber(batch.placementDate, todayStr) ?? 1;

          const batchRecs = recordsByBatch.get(String(batch._id || batch.id)) || [];
          // No byDate pre-merge: guardrail dedupes/scopes itself.
          const shedRecs = (allDailyForSheds as any[]).filter(
            (r) => String(r.shedId?.id || r.shedId?._id || r.shedId || "") === String(shed._id || shed.id || ""),
          );
          const allRecords = [...batchRecs, ...shedRecs];
          const salesLiftedBirds = (allSales as any[])
            .filter((x) => String(x.batchId?.id || x.batchId?._id || x.batchId || "") === String(batch._id || batch.id))
            .reduce((sum, x) => sum + (Number(x.birdsSold) || 0), 0);
          // Guardrail: ONE shared flock summary (strict batch identity,
          // old-flock rows excluded) — same numbers as worker ledger.
          const summary = summarizeFlock(allRecords, {
            batchId: String(batch._id || batch.id),
            shedId: String(shed._id || shed.id || ""),
            placementDate: batch.placementDate,
            chicksPlaced: batch.chicksPlaced,
            ageInDays,
            todayStr,
            salesLiftedBirds,
          });
          const throughToday = summary.records;
          const cumulativeMortality = summary.totalMortality;
          const birdsRemaining = summary.liveBirds;
          const mortalityPercent = calculateMortalityPercent(
            batch.chicksPlaced,
            cumulativeMortality,
            false,
          );

          const todayRecord = throughToday.find(
            (r) => recordDateKey(r.date) === todayStr,
          );
          const latestWeightRecord = latestWeightByBatch.get(
            String(batch._id || batch.id),
          );

          const totalFeedConsumedKg = summary.totalFeedKg;
          const latestWeightGrams = latestWeightRecord?.averageWeightGrams || 0;
          const liveWeightKg = (birdsRemaining * latestWeightGrams) / 1000;
          const fcrEstimate = calculateFCR(totalFeedConsumedKg, liveWeightKg);

          currentBatchData = {
            batchId: String(batch._id || batch.id),
            batchNumber: batch.batchNumber,
            status: batch.status,
            ageInDays,
            chicksPlaced: batch.chicksPlaced,
            birdsRemaining,
            cumulativeMortality,
            totalBirdsSold: summary.totalLifted,
            salesExceedPlaced: summary.totalLifted > (Number(batch.chicksPlaced)||0),
            mortalityPercent,
            feedConsumedTodayKg: todayRecord
              ? Number(todayRecord.feedUsedKg) ||
                (Number(todayRecord.feedUsedBags) ||
                  (Number(todayRecord.feedUsedDayShiftBags) || 0) +
                    (Number(todayRecord.feedUsedNightShiftBags) || 0)) * 50
              : 0,
            latestAvgWeightGrams: latestWeightGrams,
            fcrEstimate,
            lastEntryTime: todayRecord
              ? (todayRecord.updatedAt || todayRecord.createdAt).toISOString()
              : undefined,
            feedRemainingBags: summarizeShedFeed(
              allFeedIssues as any[],
              allRecords,
              {
                batchId: String(batch._id || batch.id),
                shedId: String(shed._id || shed.id || ""),
                placementDate: batch.placementDate,
                chicksPlaced: batch.chicksPlaced,
                ageInDays,
                todayStr,
              },
            ).remainingBags,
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
          ...summarizeFeedStock(rawFeedStocks as any[]),
          reorderThresholdBags: Math.max(
            0,
            ...(rawFeedStocks as any[]).map(
              (st) => Number(st?.reorderThresholdBags) || 0,
            ),
          ),
        },
      ];
      const shedFeedStocks = shedCards.map((c: any) => ({
        shedId: c.shedId,
        shedName: c.shedName,
        remainingBags: c.currentBatch?.feedRemainingBags ?? 0,
      }));

      // Financial Quick Summary (fetched in parallel above)
      // Expenses live in TWO places: admin Expense records AND daily
      // kharcha entries (worker/sheets). Dashboard must count both,
      // otherwise it shows Rs 0 while kharcha exists.
      const totalExpenses = sumExpenses(
        allExpenses as any[],
        allKharcha as any[],
      );

      const salesSummary = summarizeSales(allSales as any[]);
      const totalSalesRevenue = salesSummary.revenue;
      const totalCashReceived = salesSummary.cashReceived;
      const outstandingReceivables = salesSummary.receivables;
      const netFarmProfit = roundTo(totalSalesRevenue - totalExpenses, 2);
      // Supplier khata payable: unpaid feed balance. NOT added to
      // totalExpenses — the full purchase total is already expensed
      // at purchase time; this only shows what is still owed, so
      // recording a payment lowers payable without double-counting.
      const feedSupplier = summarizeFeedSupplierLedger(
        allFeedPurchases as any[],
      );

      // 7-Day Trend Charts Data (fetched in parallel above)
      const activeBatchIds = new Set(
        (activeBatches as any[]).map((b) => String(b._id || b.id)),
      );
      const trendData = past7Dates.map((date) => {
        const seen = new Set<string>();
        const dayRecords = (trendRecords as any[]).filter((r) => {
          if (String(r.date || "").slice(0, 10) !== date) return false;
          const bid = String(r.batchId?.id || r.batchId?._id || r.batchId || "");
          if (activeBatchIds.size && bid && !activeBatchIds.has(bid)) return false;
          const key = `${bid}|${String(r.shedId?.id || r.shedId?._id || r.shedId || "")}|${date}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        const mortalityCount = dayRecords.reduce(
          (sum, r) => sum + recordMortality(r),
          0,
        );
        const feedUsedKg = dayRecords.reduce(
          (sum, r) =>
            sum +
            (Number(r.feedUsedKg) ||
              (Number(r.feedUsedBags) ||
                (Number(r.feedUsedDayShiftBags) || 0) +
                  (Number(r.feedUsedNightShiftBags) || 0)) * 50),
          0,
        );
        return {
          date,
          mortalityCount,
          feedUsedKg: roundTo(feedUsedKg, 1),
        };
      });

      // Stale missed-entry alerts: if the shed card itself says
      // TODAY LOGGED, the "Daily Record Missing" alert must not
      // show (sweep may not have run since the entry was saved).
      // Reconcile missed-entry alerts against the shed cards
      // themselves (single source of truth): logged sheds never
      // show the alert, every missing active flock shows exactly
      // one, even if the sweep has not run since placement/entry.
      const idOf = (v:any)=>String(v?.id||v?._id||v||"");
      const loggedCards = shedCards.filter((c:any)=>c.currentBatch?.hasEntryToday);
      // Every active flock with no entry today — including Day 1
      // sheds placed today — gets a missing-entry alert.
      const missingCards = shedCards.filter((c:any)=>c.currentBatch && c.currentBatch.status==="active" && !c.currentBatch.hasEntryToday);
      const loggedBatchIds = new Set(loggedCards.map((c:any)=>String(c.currentBatch.batchId)));
      const loggedShedIds = new Set(loggedCards.map((c:any)=>String(c.shedId)));
      const loggedShedNumbers = new Set(loggedCards.map((c:any)=>Number(c.shedNumber)));
      const alertMatchesCard = (a:any,c:any)=>
        idOf(a.batchId)===String(c.currentBatch.batchId) ||
        idOf(a.shedId)===String(c.shedId) ||
        (a.shedNumber!=null && Number(a.shedNumber)===Number(c.shedNumber));
      const staleAlertIds = (alerts as any[])
        .filter((a:any)=>
          // Logged shed: daily-missing alert is stale.
          (a.type==="missed_daily_entry" && (loggedBatchIds.has(idOf(a.batchId)) || loggedShedIds.has(idOf(a.shedId)) || (a.shedNumber!=null && loggedShedNumbers.has(Number(a.shedNumber))))) ||
          // Missing shed: one alert only — the daily-missing alert
          // covers the whole day, so a missed-shift alert for the
          // same shed/day is a duplicate and is resolved.
          (a.type==="missed_shift_entry" && missingCards.some((c:any)=>alertMatchesCard(a,c))))
        .map((a:any)=>String(a._id||a.id)).filter(Boolean);
      if (staleAlertIds.length) {
        await Alert.updateMany({ id: { $in: staleAlertIds } }, { isResolved: true, resolvedAt: new Date() }).catch(()=>{});
      }
      let liveAlerts = (alerts as any[]).filter((a:any)=>!staleAlertIds.includes(String(a._id||a.id)));
      // Dedupe missed-entry alerts: one per missing shed, and at
      // most one missed-shift alert per shed (never alongside the
      // daily-missing alert for the same shed/day).
      const seenMissing = new Set<string>();
      const seenShift = new Set<string>();
      liveAlerts = liveAlerts.filter((a:any)=>{
        if (a.type==="missed_shift_entry") {
          if (missingCards.some((c:any)=>alertMatchesCard(a,c))) return false;
          const key = idOf(a.shedId) || String(a.shedNumber ?? "") || idOf(a.batchId);
          if (key && seenShift.has(key)) return false;
          if (key) seenShift.add(key);
          return true;
        }
        if (a.type!=="missed_daily_entry") return true;
        const card = missingCards.find((c:any)=>alertMatchesCard(a,c));
        if (!card) return false; // flock no longer missing/active
        const key = String(card.shedId);
        if (seenMissing.has(key)) return false;
        seenMissing.add(key);
        return true;
      });
      // Create alerts for missing sheds that have none yet.
      const cardsWithoutAlert = missingCards.filter((c:any)=>!seenMissing.has(String(c.shedId)));
      if (cardsWithoutAlert.length) {
        const { AlertService } = await import("../services/alertService");
        for (const c of cardsWithoutAlert) {
          await AlertService.raiseAlert({
            type: "missed_daily_entry" as any,
            severity: "warning" as any,
            title: `Daily Record Missing: Shed ${c.shedNumber}`,
            message: `Shed ${c.shedNumber} (${c.currentBatch.batchNumber}) has not submitted today's daily log.`,
            shedId: String(c.shedId),
            shedNumber: c.shedNumber,
            batchId: String(c.currentBatch.batchId),
          }).catch(()=>{});
        }
        const fresh = await Alert.find({ isResolved: false }).sort({ severity: 1, createdAt: -1 }).catch(()=>liveAlerts);
        const seen2 = new Set<string>();
        const seenShift2 = new Set<string>();
        liveAlerts = (fresh as any[]).filter((a:any)=>{
          if (a.type==="missed_shift_entry") {
            if (missingCards.some((c:any)=>alertMatchesCard(a,c))) return false;
            const key = idOf(a.shedId) || String(a.shedNumber ?? "") || idOf(a.batchId);
            if (key && seenShift2.has(key)) return false;
            if (key) seenShift2.add(key);
            return true;
          }
          if (a.type!=="missed_daily_entry") return true;
          const card = missingCards.find((c:any)=>alertMatchesCard(a,c));
          if (!card || seen2.has(String(card.shedId))) return false;
          seen2.add(String(card.shedId));
          return true;
        });
      }
      res.json({
        success: true,
        data: {
          sheds: shedCards,
          alerts: {
            total: liveAlerts.length,
            criticalCount: liveAlerts.filter((a) => a.severity === "critical")
              .length,
            warningCount: liveAlerts.filter((a) => a.severity === "warning").length,
            list: liveAlerts,
          },
          pendingVaccinations,
          feedStocks,
          shedFeedStocks,
          financials: {
            totalExpenses: roundTo(totalExpenses, 2),
            totalSalesRevenue: roundTo(totalSalesRevenue, 2),
            totalCashReceived: roundTo(totalCashReceived, 2),
            outstandingReceivables: roundTo(outstandingReceivables, 2),
            feedSupplierPayable: feedSupplier.balanceAmount,
            feedPaidAmount: feedSupplier.paidAmount,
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
