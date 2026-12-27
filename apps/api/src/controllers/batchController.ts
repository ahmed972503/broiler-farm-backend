import { Response } from "express";
import { Batch, DailyRecord, Sale } from "../models";
import { summarizeFlock, farmTodayStr, flockDayNumber } from "@broiler/shared";
import { AuthRequest } from "../middleware/auth";
import { BatchService } from "../services/batchService";

export class BatchController {
  static async getAllBatches(req: AuthRequest, res: Response): Promise<void> {
    try {
      const query: any = {};
      if (req.user?.role === "worker") {
        if (!req.user.assignedShedId) {
          res.json({ success: true, data: [] });
          return;
        }
        query.shedId = req.user.assignedShedId;
      }
      if (req.query.status) {
        query.status = req.query.status;
      }
      if (req.query.shedId && req.user?.role !== "worker") {
        query.shedId = req.query.shedId;
      }

      const batches = await Batch.find(query)
        .populate("shedId", "name shedNumber")
        .sort({ createdAt: -1 });
      // Same shared flock summary as dashboard/reports on every flock:
      // placed/live/mortality/sold/age can never disagree by page.
      const ids = (batches as any[]).map((b) => String(b._id || b.id));
      const [allRecs, allSales] = await Promise.all([
        DailyRecord.find({}),
        ids.length ? Sale.find({ batchId: { $in: ids } }) : Promise.resolve([]),
      ]);
      const enriched = (batches as any[]).map((b) => {
        const obj = b.toObject ? b.toObject() : b;
        const shedId = String(obj.shedId?.id || obj.shedId?._id || obj.shedId || "");
        const sold = (allSales as any[])
          .filter((x) => String(x.batchId?.id || x.batchId?._id || x.batchId || "") === String(obj._id || obj.id))
          .reduce((sum, x) => sum + (Number(x.birdsSold) || 0), 0);
        const summary = summarizeFlock(allRecs as any[], {
          batchId: String(obj._id || obj.id),
          shedId: shedId || undefined,
          placementDate: obj.placementDate,
          chicksPlaced: obj.chicksPlaced,
          todayStr: farmTodayStr(),
          salesLiftedBirds: sold,
        });
        return {
          ...obj,
          ageInDays: flockDayNumber(obj.placementDate, farmTodayStr()) ?? obj.ageInDays,
          birdsRemaining: summary.liveBirds,
          cumulativeMortality: summary.totalMortality,
          totalBirdsSold: summary.totalLifted,
          salesExceedPlaced: summary.totalLifted > (Number(obj.chicksPlaced) || 0),
        };
      });
      res.json({ success: true, data: enriched });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getBatchById(req: AuthRequest, res: Response): Promise<void> {
    try {
      const batch = await Batch.findById(req.params.id).populate(
        "shedId",
        "name shedNumber capacity",
      );
      if (!batch) {
        res.status(404).json({ success: false, error: "Batch not found" });
        return;
      }

      // Worker permission check
      const shedIdStr = (
        (batch.shedId as any)?._id ||
        (batch.shedId as any)?.id ||
        batch.shedId ||
        ""
      ).toString();
      if (
        req.user?.role === "worker" &&
        shedIdStr !== req.user.assignedShedId?.toString()
      ) {
        res.status(403).json({
          success: false,
          error: "Forbidden: You do not have access to this flock",
        });
        return;
      }

      res.json({ success: true, data: batch });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createBatch(req: AuthRequest, res: Response): Promise<void> {
    try {
      const batch = await BatchService.createBatch({
        ...req.body,
        userId: req.user!._id.toString(),
      });
      res.status(201).json({ success: true, data: batch });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  }

  static async updateBatch(req: AuthRequest, res: Response): Promise<void> {
    try {
      const batch = await BatchService.updateBatch({
        batchId: req.params.id,
        ...req.body,
        userId: req.user!._id.toString(),
      });
      res.json({ success: true, data: batch });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  }

  static async closeBatch(req: AuthRequest, res: Response): Promise<void> {
    try {
      const batch = await BatchService.closeBatch({
        batchId: req.params.id,
        closedAt: req.body.closedAt,
        finalMortalityAdjustment: req.body.finalMortalityAdjustment,
        finalCullsAdjustment: req.body.finalCullsAdjustment,
        notes: req.body.notes,
        userId: req.user!._id.toString(),
      });
      res.json({ success: true, data: batch });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  }
}
