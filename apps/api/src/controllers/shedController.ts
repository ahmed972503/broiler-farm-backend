import { Response } from "express";
import { Shed, Batch, DailyRecord } from "../models";
import { AuthRequest } from "../middleware/auth";
import { logAuditEvent } from "../services/auditService";
import { NeonShedRepository } from "../config/postgres";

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
      const todayStr = new Date().toISOString().split("T")[0];

      const batchIds = neonSheds
        .map((s) => String(s.currentBatchId || ""))
        .filter(Boolean);

      const shedIds = neonSheds.map((s) => String(s.id || (s as any)._id || "")).filter(Boolean);
      const [batches, allRecords, shedRecords] = await Promise.all([
        batchIds.length
          ? Batch.find({ id: { $in: batchIds } })
          : Promise.resolve([]),
        batchIds.length
          ? DailyRecord.find({ batchId: { $in: batchIds } })
          : Promise.resolve([]),
        shedIds.length
          ? DailyRecord.find({ shedId: { $in: shedIds } })
          : Promise.resolve([]),
      ]);

      const batchMap = new Map(
        (batches as any[]).map((b) => [String(b._id || b.id), b]),
      );
      const recordsByBatch = new Map<string, any[]>();
      for (const r of allRecords as any[]) {
        const key = String(r.batchId?.id || r.batchId?._id || r.batchId || "");
        if (!recordsByBatch.has(key)) recordsByBatch.set(key, []);
        recordsByBatch.get(key)!.push(r);
      }

      const enrichedSheds = neonSheds.map((shed) => {
        let currentBatchInfo = null;
        const bid = String(shed.currentBatchId || "");
        const batch = bid ? batchMap.get(bid) : null;
        if (batch) {
          const placement = new Date(batch.placementDate);
          const today = new Date();
          const ageInDays = Math.max(
            1,
            Math.floor(
              (today.getTime() - placement.getTime()) / (1000 * 60 * 60 * 24),
            ) + 1,
          );

          const batchRecs =
            recordsByBatch.get(String(batch._id || batch.id)) || [];
          const placeKey = String(batch.placementDate || "").slice(0, 10);
          const byDate = new Map<string, any>();
          for (const r of shedRecords as any[]) {
            const rs = String(r.shedId?.id || r.shedId?._id || r.shedId || "");
            const k = String(r.date || "").slice(0, 10);
            if (rs === String(shed.id || (shed as any)._id || "") && k && (!placeKey || k >= placeKey)) byDate.set(k, r);
          }
          for (const r of batchRecs) byDate.set(String(r.date || "").slice(0, 10), r);
          const records = [...byDate.values()];
          // Only count through "today" so Day N matches Day-1→N ledger (ignore future seed rows)
          const throughToday = records.filter(
            (r: any) =>
              String(r.date || "").slice(0, 10) <= todayStr &&
              // Ignore pre-filled register rows beyond the flock's
              // current age (e.g. Din 13-18 rows while flock is Din 12);
              // worker ledger applies the same window.
              (r.ageInDays == null || Number(r.ageInDays) <= ageInDays),
          );
          const totalMortality = throughToday.reduce(
            (sum: number, r: any) =>
              sum + (Number(r.mortalityCount) || Number(r.mortality24h) || 0),
            0,
          );
          const totalLifted = throughToday.reduce(
            (sum: number, r: any) => sum + (Number(r.liftedBirds) || 0),
            0,
          );
          // Same formula as worker: placed - mortality - lifted.
          // Culls are not deducted, and stored closingBirds from before
          // this rule may already have culls deducted, so compute here.
          const birdsRemaining = Math.max(
            0,
            (batch.chicksPlaced || 0) - totalMortality - totalLifted,
          );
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
            hasEntryToday: !!todayRecord,
            todayFeedBags: todayRecord ? todayRecord.feedUsedBags : 0,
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
        if (neonShed.currentBatchId) {
          const batch = await Batch.findById(neonShed.currentBatchId);
          if (batch) {
            const placement = new Date(batch.placementDate);
            const today = new Date();
            const ageInDays = Math.max(
              1,
              Math.floor(
                (today.getTime() - placement.getTime()) / (1000 * 60 * 60 * 24),
              ) + 1,
            );
            const batchRecords = await DailyRecord.find({ batchId: batch._id || batch.id });
            // Include shed records dated on/after placement even if
            // saved under stale/null batchId — Daily register shows
            // them, live birds must count them too.
            const shedRecords = await DailyRecord.find({ shedId: req.params.id });
            const placeKey = String(batch.placementDate || "").slice(0, 10);
            const byDate = new Map<string, any>();
            for (const r of shedRecords as any[]) {
              const k = String(r.date || "").slice(0, 10);
              if (k && (!placeKey || k >= placeKey)) byDate.set(k, r);
            }
            for (const r of batchRecords as any[]) {
              byDate.set(String(r.date || "").slice(0, 10), r);
            }
            const records = [...byDate.values()];
            const todayStr = new Date().toISOString().slice(0, 10);
            // Day 1 → today only (same window worker Today ledger uses)
            const throughToday = records.filter(
              (r: any) =>
                String(r.date || "").slice(0, 10) <= todayStr &&
                (r.ageInDays == null || Number(r.ageInDays) <= ageInDays),
            );
            const totalMortality = throughToday.reduce(
              (sum: number, r: any) =>
                sum + (Number(r.mortalityCount) || Number(r.mortality24h) || 0),
              0,
            );
            const totalLifted = throughToday.reduce(
              (sum: number, r: any) => sum + (Number(r.liftedBirds) || 0),
              0,
            );
            // Same formula as worker: placed - mortality - lifted,
            // culls not deducted (see list handler).
            const birdsRemaining = Math.max(
              0,
              (batch.chicksPlaced || 0) - totalMortality - totalLifted,
            );
            const batchObj = typeof batch.toObject === "function" ? batch.toObject() : batch;
            activeBatch = {
              ...batchObj,
              ageInDays,
              birdsRemaining,
              cumulativeMortality: totalMortality,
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
