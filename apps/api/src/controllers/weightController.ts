import { Response } from "express";
import { WeightRecord, Batch } from "../models";
import { AuthRequest } from "../middleware/auth";
import { compareWithTargetWeight, flockDayNumber, overlayDayNumbers } from "@broiler/shared";
import { logAuditEvent } from "../services/auditService";

export class WeightController {
  static async getWeights(req: AuthRequest, res: Response): Promise<void> {
    try {
      const query: any = {};
      if (req.query.batchId) query.batchId = req.query.batchId;
      if (req.query.shedId) query.shedId = req.query.shedId;

      if (req.user?.role === "worker") {
        query.shedId = req.user.assignedShedId
          ? String(req.user.assignedShedId.id || req.user.assignedShedId._id || req.user.assignedShedId)
          : "__no_assigned_shed__";
      }

      const records = await WeightRecord.find(query).sort({ date: 1 });
      const batchIds = [
        ...new Set(
          (records as any[])
            .map((r) => String(r.batchId?.id || r.batchId?._id || r.batchId || ""))
            .filter(Boolean),
        ),
      ];
      const batches: any[] = batchIds.length
        ? await Batch.find({ id: { $in: batchIds } }).catch(() => [])
        : [];
      const placementById = new Map(
        batches.map((b) => [String(b._id || b.id), b.placementDate]),
      );
      const data = overlayDayNumbers(records as any[], (r: any) =>
        placementById.get(String(r.batchId?.id || r.batchId?._id || r.batchId || "")),
      ).sort((a: any, b: any) => (a.ageInDays ?? 0) - (b.ageInDays ?? 0));
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createWeight(req: AuthRequest, res: Response): Promise<void> {
    try {
      const batch = await Batch.findById(req.body.batchId);
      if (!batch) {
        res.status(404).json({ success: false, error: "Batch not found" });
        return;
      }

      if (req.user?.role === "worker") {
        const raw = req.user.assignedShedId as any;
        const workerShed =
          raw && typeof raw === "object" ? raw.id || raw._id : raw;
        const batchShed =
          batch.shedId && typeof (batch as any).shedId === "object"
            ? (batch as any).shedId.id || (batch as any).shedId._id
            : batch.shedId;
        const bodyShed = req.body.shedId;
        if (
          !workerShed ||
          String(batchShed) !== String(workerShed) ||
          (bodyShed && String(bodyShed) !== String(workerShed))
        ) {
          res.status(403).json({
            success: false,
            error:
              "Forbidden: You can only record weights for your assigned shed",
          });
          return;
        }
      }

      // Day label derived from placement + sample date, never client.
      const ageInDays =
        flockDayNumber(batch.placementDate, req.body.date) ??
        req.body.ageInDays;
      const comparison = compareWithTargetWeight(
        ageInDays,
        req.body.averageWeightGrams,
      );

      const record = await WeightRecord.create({
        ...req.body,
        ageInDays,
        targetWeightGrams: comparison.targetGrams,
        deviationGrams: comparison.deviationGrams,
        createdBy: req.user!._id,
      });

      await logAuditEvent({
        entityType: "WeightRecord",
        entityId: record._id.toString(),
        action: "CREATE",
        performedBy: req.user!._id,
        newState: record.toObject(),
      });

      res.status(201).json({
        success: true,
        data: {
          ...record.toObject(),
          performanceStatus: comparison.performanceStatus,
          deviationPercent: comparison.deviationPercent,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
}
