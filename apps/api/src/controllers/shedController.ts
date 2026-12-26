import { Response } from "express";
import { Shed, Batch, DailyRecord, FeedIssue, Sale } from "../models";
import { AuthRequest } from "../middleware/auth";
import { logAuditEvent } from "../services/auditService";
import { NeonShedRepository } from "../config/postgres";
import { summarizeFlock, summarizeShedFeed, flockDayNumber, farmTodayStr } from "../utils/flockRecords";

export class ShedController {
  static async getAllSheds(req: AuthRequest, res: Response): Promise<void> {
    try {
      // findAll filters by worker USER id (not shed id)
      const workerId =
        req.user?.role === "worker"
          ? String(req.user.id || req.user._id || "")
          : undefined;

      const neonSheds = await NeonShedRepository.findAll(
        workerId || undefined,
      );
      const todayStr = farmTodayStr();

      const batchIds = neonSheds
        .map((s) => String(s.currentBatchId || ""))
        .filter(Boolean);

      const shedIds = neonSheds.map((s) => String(s.id || (s as any)._id || "")).filter(Boolean);
      // Same sources as dashboard: active batches too (currentBatchId
      // can be stale/closed while the active flock runs — sheds page
      // showed placed/mort 0 for a flock dashboard counted), and the
      // full record set so summarizeFlock scopes identically.
      const [batches, activeBatches, allRecords, allIssues, allSales] =
        await Promise.all([
          batchIds.length
            ? Batch.find({ id: { $in: batchIds } })
            : Promise.resolve([]),
          Batch.find({ status: "active" }),
          DailyRecord.find({}),
          FeedIssue.find({}),
          Sale.find({}),
        ]);
      const activeBatchByShed = new Map<string, any>();
      for (const b of activeBatches as any[]) {
        const sid = String(b.shedId?.id || b.shedId?._id || b.shedId || "");
        if (sid && !activeBatchByShed.has(sid)) activeBatchByShed.set(sid, b);
      }

      const batchMap = new Map(
        [...(batches as any[]), ...(activeBatches as any[])].map((b) => [
          String(b._id || b.id),
          b,
        ]),
      );

      const enrichedSheds = neonSheds.map((shed) => {
        let currentBatchInfo = null;
        const bid = String(shed.currentBatchId || "");
        const pointed = bid ? batchMap.get(bid) : null;
        const batch =
          pointed && pointed.status !== "closed"
            ? pointed
            : activeBatchByShed.get(
                String(shed.id || (shed as any)._id || ""),
              ) || pointed;
        if (batch) {
          const ageInDays = flockDayNumber(batch.placementDate, todayStr) ?? 1;

          const records = allRecords as any[];
          const salesLiftedBirds = (allSales as any[])
            .filter((x) => String(x.batchId?.id || x.batchId?._id || x.batchId || "") === String(batch._id || batch.id))
            .reduce((sum, x) => sum + (Number(x.birdsSold) || 0), 0);
          // Only count through "today" so Day N matches Day-1→N ledger (ignore future seed rows)
          const summary = summarizeFlock(records, {
            batchId: String(batch._id || batch.id),
            shedId: String(shed.id || (shed as any)._id || ""),
            placementDate: batch.placementDate,
            chicksPlaced: batch.chicksPlaced,
            ageInDays,
            todayStr,
            salesLiftedBirds,
          });
          const throughToday = summary.records;
          const totalMortality = summary.totalMortality;
          const birdsRemaining = summary.liveBirds;
          const todayRecord = throughToday.find(
            (r: any) => String(r.date || "").slice(0, 10) === todayStr,
          );

          currentBatchInfo = {
            id: batch._id || batch.id,
            batchNumber: batch.batchNumber,
            ageInDays,
            chicksPlaced: batch.chicksPlaced,
            birdsRemaining,
            cumulativeMortality: totalMortality,
            totalBirdsSold: summary.totalLifted,
            salesExceedPlaced: summary.totalLifted > (Number(batch.chicksPlaced)||0),
            hasEntryToday: !!todayRecord,
            todayFeedBags: todayRecord
              ? Number(todayRecord.feedUsedBags) ||
                (Number(todayRecord.feedUsedDayShiftBags) || 0) +
                  (Number(todayRecord.feedUsedNightShiftBags) || 0)
              : 0,
            feedConsumedTodayKg: todayRecord
              ? Number(todayRecord.feedUsedKg) ||
                (Number(todayRecord.feedUsedBags) ||
                  (Number(todayRecord.feedUsedDayShiftBags) || 0) +
                    (Number(todayRecord.feedUsedNightShiftBags) || 0)) * 50
              : 0,
            // Guardrail: issued bags are shed stock (shared formula).
            feedRemainingBags: summarizeShedFeed(allIssues as any[], records, {
              batchId: String(batch._id || batch.id),
              shedId: String(shed.id || (shed as any)._id || ""),
              placementDate: batch.placementDate,
              chicksPlaced: batch.chicksPlaced,
              ageInDays,
              todayStr,
            }).remainingBags,
          };
        }

        return {
          ...shed,
          currentBatch: currentBatchInfo,
        };
      });

      res.json({ success: true, data: enrichedSheds });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getShedById(req: AuthRequest, res: Response): Promise<void> {
    try {
      const neonShed = await NeonShedRepository.findById(req.params.id);
      if (neonShed) {
        let activeBatch: any = null;
        {
          let batch: any = neonShed.currentBatchId
            ? await Batch.findById(neonShed.currentBatchId).catch(() => null)
            : null;
          if (!batch || batch.status === "closed") {
            const actives: any[] = await Batch.find({ status: "active" });
            batch =
              actives.find(
                (b) =>
                  String(b.shedId?.id || b.shedId?._id || b.shedId || "") ===
                  String(req.params.id),
              ) || batch;
          }
          if (batch) {
            const ageInDays =
              flockDayNumber(batch.placementDate, farmTodayStr()) ?? 1;
            // Full set, summarizeFlock scopes — identical to dashboard.
            const records: any[] = await DailyRecord.find({});
            const batchSales = await Sale.find({ batchId: batch._id || batch.id });
            const salesLiftedBirds = (batchSales as any[]).reduce(
              (sum, x) => sum + (Number(x.birdsSold) || 0), 0,
            );
            const todayStr = farmTodayStr();
            // Day 1 → today only (same window worker Today ledger uses)
            const summary = summarizeFlock(records, {
              batchId: String(batch._id || batch.id),
              shedId: req.params.id,
              placementDate: batch.placementDate,
              chicksPlaced: batch.chicksPlaced,
              ageInDays,
              todayStr,
              salesLiftedBirds,
            });
            const totalMortality = summary.totalMortality;
            const birdsRemaining = summary.liveBirds;
            const feedIssues = await FeedIssue.find({ shedId: req.params.id });
            const feedSummary = summarizeShedFeed(feedIssues as any[], records, {
              batchId: String(batch._id || batch.id),
              shedId: req.params.id,
              placementDate: batch.placementDate,
              chicksPlaced: batch.chicksPlaced,
              ageInDays,
              todayStr,
            });
            const batchObj = typeof batch.toObject === "function" ? batch.toObject() : batch;
            activeBatch = {
              ...batchObj,
              ageInDays,
              birdsRemaining,
              cumulativeMortality: totalMortality,
              totalBirdsSold: summary.totalLifted,
              salesExceedPlaced: summary.totalLifted > (Number(batch.chicksPlaced)||0),
              feedRemainingBags: feedSummary.remainingBags,
              feedIssuedBags: feedSummary.issuedBags,
              feedUsedBags: feedSummary.usedBags,
              feedLedger: feedSummary.ledger,
            };
          }
        }
        res.json({
          success: true,
          data: {
            ...neonShed,
            activeBatch,
          },
        });
        return;
      }

      res.status(404).json({ success: false, error: "Shed not found" });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createShed(req: AuthRequest, res: Response): Promise<void> {
    try {
      const neonShed = await NeonShedRepository.create(req.body);
      res.status(201).json({ success: true, data: neonShed });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async updateShed(req: AuthRequest, res: Response): Promise<void> {
    try {
      const updatedNeon = await NeonShedRepository.update(req.params.id, req.body);
      if (updatedNeon) {
        res.json({ success: true, data: updatedNeon });
        return;
      }
      res.status(404).json({ success: false, error: "Shed not found" });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async deleteShed(req: AuthRequest, res: Response): Promise<void> {
    try {
      const shedId = req.params.id;
      const neonShed = await NeonShedRepository.findById(shedId);

      if (!neonShed) {
        res.status(404).json({ success: false, error: "Shed not found" });
        return;
      }

      // 1. Strict Constraint: Check if shed has an active batch in currentBatchId
      if (neonShed.currentBatchId) {
        const batch = await Batch.findById(neonShed.currentBatchId);
        if (batch && batch.status === "active") {
          res.status(400).json({
            success: false,
            error: `Cannot delete ${neonShed.name}. An active flock (${batch.batchNumber || "Flock"}) is currently running in this shed. You must harvest or close the flock first.`,
          });
          return;
        }
      }

      // 2. Strict Constraint: Check if any Batch has status 'active' for this shed
      const activeBatch = await Batch.findOne({
        shedId: neonShed.id,
        status: "active",
      });
      if (activeBatch) {
        res.status(400).json({
          success: false,
          error: `Cannot delete ${neonShed.name}. An active batch (${activeBatch.batchNumber}) is in progress on this shed. Please close or harvest it before deleting.`,
        });
        return;
      }

      // Safe to delete: Delete from Neon Postgres
      await NeonShedRepository.delete(shedId);

      // Clean up in Mongo mock if present
      try {
        await Shed.findByIdAndDelete(shedId);
      } catch {
        // ignore
      }

      // Log Audit Event (fire-and-forget)
      if (req.user) {
        logAuditEvent({
          performedBy: req.user.id || req.user._id?.toString() || "admin",
          action: "DELETE",
          entityType: "SHED",
          entityId: shedId,
          previousState: { shedName: neonShed.name, capacity: neonShed.capacity },
        });
      }

      res.json({
        success: true,
        message: `${neonShed.name} has been deleted successfully.`,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
}
