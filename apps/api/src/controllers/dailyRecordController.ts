import { Response } from "express";
import { DailyRecord, Batch, Shed, FarmSettings } from "../models";
import { AuthRequest } from "../middleware/auth";
import {
  bagsToKg,
  calculateDailyRecordSummary,
  recordDateKey,
  roundTo,
  HistoricalRegisterImportSchema,
} from "@broiler/shared";
import { logAuditEvent } from "../services/auditService";
import { AlertService } from "../services/alertService";

export class DailyRecordController {
  private static async workerShedForbidden(
    req: AuthRequest,
    record: any,
  ): Promise<boolean> {
    if (req.user?.role !== "worker") return false;
    const raw = req.user.assignedShedId as any;
    const workerShed = raw && typeof raw === "object" ? raw.id || raw._id : raw;
    let recordShed =
      record.shedId && typeof record.shedId === "object"
        ? record.shedId.id || record.shedId._id
        : record.shedId;
    if (!recordShed && record.batchId) {
      const batch = await Batch.findById(record.batchId).select("shedId");
      recordShed =
        batch?.shedId && typeof (batch as any).shedId === "object"
          ? (batch as any).shedId.id || (batch as any).shedId._id
          : batch?.shedId;
    }
    return !workerShed || String(recordShed) !== String(workerShed);
  }

  static async getDailyRecords(req: AuthRequest, res: Response): Promise<void> {
    try {
      const query: any = {};
      if (req.query.batchId) query.batchId = req.query.batchId;
      if (req.query.shedId) query.shedId = req.query.shedId;
      if (req.query.date) query.date = req.query.date;

      // Restrict worker to assigned shed (assignedShedId may be populated object)
      if (req.user?.role === "worker") {
        const rawShed = req.user.assignedShedId as any;
        const workerShedId =
          rawShed && typeof rawShed === "object"
            ? rawShed.id || rawShed._id || null
            : rawShed || null;
        if (!workerShedId) {
          res.json({ success: true, data: [] });
          return;
        }
        query.shedId = String(workerShedId);
      }

      const records = await DailyRecord.find(query)
        .populate("createdBy", "name username")
        .sort({ date: -1 });

      res.json({ success: true, data: records });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getTodayRecord(req: AuthRequest, res: Response): Promise<void> {
    try {
      const todayStr = new Date().toISOString().split("T")[0];
      const rawAssigned = req.user?.assignedShedId as any;
      const assignedId =
        rawAssigned && typeof rawAssigned === "object"
          ? rawAssigned.id || rawAssigned._id
          : rawAssigned;
      const shedId = req.params.shedId || (assignedId ? String(assignedId) : undefined);
      if (!shedId) {
        res.status(400).json({ success: false, error: "Shed ID required" });
        return;
      }

      const shed = await Shed.findById(shedId);
      if (!shed || !shed.currentBatchId) {
        res.json({
          success: true,
          data: null,
          message: "No active flock in shed",
        });
        return;
      }

      const record = await DailyRecord.findOne({
        batchId: shed.currentBatchId,
        date: todayStr,
      }).populate("createdBy", "name username");

      res.json({ success: true, data: record });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createDailyRecord(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const batch = await Batch.findById(req.body.batchId);
      if (!batch) {
        res.status(404).json({ success: false, error: "Batch not found" });
        return;
      }
      if (batch.status === "closed") {
        res.status(400).json({
          success: false,
          error: "Cannot add daily records to a closed batch",
        });
        return;
      }

      // Worker boundary check (assignedShedId may be populated object)
      if (req.user?.role === "worker") {
        const raw = req.user.assignedShedId as any;
        const workerShed =
          raw && typeof raw === "object" ? raw.id || raw._id : raw;
        const batchShed =
          batch.shedId && typeof batch.shedId === "object"
            ? (batch.shedId as any).id || (batch.shedId as any)._id
            : batch.shedId;
        if (String(batchShed) !== String(workerShed)) {
          res.status(403).json({
            success: false,
            error: "Forbidden: You can only log records for your assigned shed",
          });
          return;
        }
      }

      // Normalize to YYYY-MM-DD so same calendar day cannot duplicate
      // under ISO vs "26-Dec-2026" formats; match in code too.
      if (req.body.date) req.body.date = recordDateKey(req.body.date);
      const batchRecords = (await DailyRecord.find({ batchId: batch._id })) as any[];
      const existing = batchRecords.find(
        (r) => recordDateKey(r.date) === req.body.date,
      );

      // One entry per flock day, never locked: re-saving the same
      // date updates the same row (no 409, no duplicate). A Day-shift
      // save does not wipe Night values and vice versa; a full save
      // overwrites both shifts, including zeroes.
      if (existing) {
        const dayShiftSave = req.body.shift !== "night";
        const nightShiftSave = req.body.shift !== "day";
        const pick = (
          bodyVal: any,
          existingVal: any,
          applies: boolean,
        ) => (applies && bodyVal !== undefined ? bodyVal : existingVal || 0);
        const mergedDayFeed = pick(
          req.body.feedUsedDayShiftBags,
          existing.feedUsedDayShiftBags,
          dayShiftSave,
        );
        const mergedNightFeed = pick(
          req.body.feedUsedNightShiftBags,
          existing.feedUsedNightShiftBags,
          nightShiftSave,
        );
        const mergedDayMort = pick(
          req.body.mortalityDayShift,
          existing.mortalityDayShift,
          dayShiftSave,
        );
        const mergedNightMort = pick(
          req.body.mortalityNightShift,
          existing.mortalityNightShift,
          nightShiftSave,
        );
        // Schema defaults fill omitted numbers with 0, so a zero
        // here must not wipe stored stock-in/opening values.
        const openingFeedStockBags =
          dayShiftSave && Number(req.body.openingFeedStockBags) > 0
            ? req.body.openingFeedStockBags
            : existing.openingFeedStockBags;
        const feedReceivedBags =
          Number(req.body.feedReceivedBags) > 0
            ? req.body.feedReceivedBags
            : existing.feedReceivedBags;
        const feedTransferredOutBags =
          Number(req.body.feedTransferredOutBags) > 0
            ? req.body.feedTransferredOutBags
            : existing.feedTransferredOutBags;
        const openingBirds =
          req.body.openingBirds !== undefined && dayShiftSave
            ? req.body.openingBirds
            : existing.openingBirds || batch.chicksPlaced;

        const summary = calculateDailyRecordSummary({
          openingFeedStockBags,
          feedUsedDayShiftBags: mergedDayFeed,
          feedUsedNightShiftBags: mergedNightFeed,
          feedReceivedBags,
          feedTransferredOutBags,
          openingBirds,
          mortalityDayShift: mergedDayMort,
          mortalityNightShift: mergedNightMort,
          culls:
            Number(req.body.culls) > 0 || req.body.shift === "full"
              ? req.body.culls
              : existing.culls,
          liftedBirds:
            req.body.liftedBirds !== undefined
              ? req.body.liftedBirds
              : existing.liftedBirds,
        });

        existing.date = req.body.date;
        existing.openingFeedStockBags = openingFeedStockBags;
        existing.feedReceivedBags = feedReceivedBags;
        existing.feedTransferredOutBags = feedTransferredOutBags;
        existing.openingBirds = openingBirds;
        existing.feedUsedDayShiftBags = mergedDayFeed;
        existing.feedUsedNightShiftBags = mergedNightFeed;
        existing.feedUsed24hBags = summary.feedUsed24hBags;
        existing.feedUsedBags = summary.feedUsed24hBags;
        existing.feedUsedKg = summary.feedUsedKg;
        existing.closingFeedStockBags = summary.closingFeedStockBags;
        existing.feedStockDiscrepancyBags = summary.feedStockDiscrepancyBags;
        existing.hasFeedStockShortage = summary.hasFeedStockShortage;
        existing.mortalityDayShift = mergedDayMort;
        existing.mortalityNightShift = mergedNightMort;
        existing.mortality24h = summary.mortality24h;
        existing.mortalityCount = summary.mortality24h;
        existing.closingBirds = summary.closingBirds;
        if (Number(req.body.culls) > 0 || req.body.shift === "full")
          existing.culls = req.body.culls;
        existing.isLocked = false;
        existing.choozaLockedAt = null;
        existing.feedDayLockedAt = null;
        existing.feedNightLockedAt = null;
        existing.shift =
          mergedDayFeed > 0 && mergedNightFeed > 0
            ? "full"
            : req.body.shift || existing.shift;
        existing.updatedBy = req.user!._id;

        if (req.body.mortalityDayCause)
          existing.mortalityDayCause = req.body.mortalityDayCause;
        if (req.body.mortalityNightCause)
          existing.mortalityNightCause = req.body.mortalityNightCause;
        if (req.body.feedRemarks) existing.feedRemarks = req.body.feedRemarks;
        if (req.body.deathReason) existing.deathReason = req.body.deathReason;
        if (req.body.notes) existing.notes = req.body.notes;

        await existing.save();

        await logAuditEvent({
          entityType: "DailyRecord",
          entityId: existing._id.toString(),
          action: "UPDATE",
          performedBy: req.user!._id,
          newState: existing.toObject(),
        });

        res.json({
          success: true,
          data: existing,
          message: "Same-day entry updated (one entry per flock day)",
        });
        return;
      }

      // Calculate age in days
      const placementDate = new Date(batch.placementDate);
      const recordDate = new Date(req.body.date);
      const diffTime = recordDate.getTime() - placementDate.getTime();
      const ageInDays = Math.max(
        1,
        Math.floor(diffTime / (1000 * 60 * 60 * 24)) + 1,
      );

      // Prior day cumulative totals
      const priorDayRecord = await DailyRecord.findOne({
        batchId: batch._id,
        date: { $lt: req.body.date },
      }).sort({ date: -1 });

      const prevCumFeed = priorDayRecord?.cumulativeFeedBags || 0;
      const prevCumMort = priorDayRecord?.cumulativeMortality || 0;
      const openingBirds =
        priorDayRecord?.closingBirds ||
        req.body.openingBirds ||
        batch.chicksPlaced;

      let feedDay = req.body.feedUsedDayShiftBags || 0;
      let feedNight = req.body.feedUsedNightShiftBags || 0;
      let mortDay = req.body.mortalityDayShift || 0;
      let mortNight = req.body.mortalityNightShift || 0;

      if (
        feedDay === 0 &&
        feedNight === 0 &&
        req.body.feedUsedBags &&
        req.body.feedUsedBags > 0
      ) {
        if (req.body.shift === "night") {
          feedNight = req.body.feedUsedBags;
        } else {
          feedDay = req.body.feedUsedBags;
        }
      }

      if (
        mortDay === 0 &&
        mortNight === 0 &&
        req.body.mortalityCount &&
        req.body.mortalityCount > 0
      ) {
        if (req.body.shift === "night") {
          mortNight = req.body.mortalityCount;
        } else {
          mortDay = req.body.mortalityCount;
        }
      }

      const summary = calculateDailyRecordSummary({
        openingFeedStockBags: req.body.openingFeedStockBags || 0,
        feedUsedDayShiftBags: feedDay,
        feedUsedNightShiftBags: feedNight,
        feedReceivedBags: req.body.feedReceivedBags || 0,
        feedTransferredOutBags: req.body.feedTransferredOutBags || 0,
        previousCumulativeFeedBags: prevCumFeed,
        reportedClosingFeedStockBags: req.body.closingFeedStockBags,
        openingBirds,
        mortalityDayShift: mortDay,
        mortalityNightShift: mortNight,
        previousCumulativeMortality: prevCumMort,
        culls: req.body.culls || 0,
        liftedBirds: req.body.liftedBirds || 0,
      });

      // Entries are never locked (owner rule), past dates included.
      const {
        customColumnES: _legacyCustomColumnES,
        esColumnValue: _legacyEsColumnValue,
        isLocked: _ignoredIsLocked,
        choozaLockedAt: _ignoredChoozaLockedAt,
        feedDayLockedAt: _ignoredFeedDayLockedAt,
        feedNightLockedAt: _ignoredFeedNightLockedAt,
        ...dailyBody
      } = req.body;
      const record = await DailyRecord.create({
        ...dailyBody,
        ageInDays,
        openingBirds,
        feedUsedDayShiftBags: feedDay,
        feedUsedNightShiftBags: feedNight,
        feedUsed24hBags: summary.feedUsed24hBags,
        feedUsedBags: summary.feedUsed24hBags,
        feedUsedKg:
          req.body.feedUsedKg !== undefined
            ? req.body.feedUsedKg
            : summary.feedUsedKg,
        cumulativeFeedBags: summary.cumulativeFeedBags,
        closingFeedStockBags: summary.closingFeedStockBags,
        feedStockDiscrepancyBags: summary.feedStockDiscrepancyBags,
        hasFeedStockShortage: summary.hasFeedStockShortage,
        mortalityDayShift: mortDay,
        mortalityNightShift: mortNight,
        mortality24h: summary.mortality24h,
        mortalityCount: summary.mortality24h,
        cumulativeMortality: summary.cumulativeMortality,
        closingBirds: summary.closingBirds,
        isLocked: false,
        choozaLockedAt: null,
        feedDayLockedAt: null,
        feedNightLockedAt: null,
        createdBy: req.user!._id,
      });

      await logAuditEvent({
        entityType: "DailyRecord",
        entityId: record._id.toString(),
        action: "CREATE",
        performedBy: req.user!._id,
        newState: record.toObject(),
      });

      // Background alert sweep trigger
      AlertService.runAlertSweep().catch((e) => {
        if (process.env.NODE_ENV !== "test")
          console.error("Alert sweep error", e);
      });

      res.status(201).json({ success: true, data: record });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async updateDailyRecord(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const record = await DailyRecord.findById(req.params.id);
      if (!record) {
        res
          .status(404)
          .json({ success: false, error: "Daily record not found" });
        return;
      }

      // Defense-in-depth: workers may only update records for their assigned shed
      if (req.user?.role === "worker") {
        const raw = req.user.assignedShedId as any;
        const workerShed =
          raw && typeof raw === "object" ? raw.id || raw._id : raw;
        let recordShed =
          record.shedId && typeof (record as any).shedId === "object"
            ? (record as any).shedId.id || (record as any).shedId._id
            : record.shedId;
        if (!recordShed && record.batchId) {
          const batch = await Batch.findById(record.batchId).select("shedId");
          recordShed =
            batch?.shedId && typeof (batch as any).shedId === "object"
              ? (batch as any).shedId.id || (batch as any).shedId._id
              : batch?.shedId;
        }
        if (!workerShed || String(recordShed) !== String(workerShed)) {
          res.status(403).json({
            success: false,
            error:
              "Forbidden: You can only modify daily records for your assigned shed",
          });
          return;
        }
      }

      // Entries are never locked (owner rule): legacy isLocked /
      // section markers on the row do not block editing; they are
      // cleared on save below. Shed ownership above still applies.

      const previousState = record.toObject();

      let feedDay = record.feedUsedDayShiftBags || 0;
      let feedNight = record.feedUsedNightShiftBags || 0;
      let mortDay = record.mortalityDayShift || 0;
      let mortNight = record.mortalityNightShift || 0;

      if (req.body.feedUsedDayShiftBags !== undefined) {
        feedDay = req.body.feedUsedDayShiftBags;
      } else if (req.body.shift === "day") {
        feedDay = req.body.feedUsedBags || 0;
      } else if (req.body.shift === "night") {
        // do not overwrite day
      } else if (
        req.body.feedUsedBags !== undefined &&
        req.body.feedUsedNightShiftBags === undefined
      ) {
        if (feedNight === 0) {
          feedDay = req.body.feedUsedBags;
        } else {
          feedDay = Math.max(0, req.body.feedUsedBags - feedNight);
        }
      }

      if (req.body.feedUsedNightShiftBags !== undefined) {
        feedNight = req.body.feedUsedNightShiftBags;
      } else if (req.body.shift === "night") {
        feedNight = req.body.feedUsedBags || 0;
      }

      if (req.body.mortalityDayShift !== undefined) {
        mortDay = req.body.mortalityDayShift;
      } else if (req.body.shift === "day") {
        mortDay = req.body.mortalityCount || 0;
      } else if (req.body.shift === "night") {
        // do not overwrite day
      } else if (
        req.body.mortalityCount !== undefined &&
        req.body.mortalityNightShift === undefined
      ) {
        if (mortNight === 0) {
          mortDay = req.body.mortalityCount;
        } else {
          mortDay = Math.max(0, req.body.mortalityCount - mortNight);
        }
      }

      if (req.body.mortalityNightShift !== undefined) {
        mortNight = req.body.mortalityNightShift;
      } else if (req.body.shift === "night") {
        mortNight = req.body.mortalityCount || 0;
      }

      const summary = calculateDailyRecordSummary({
        openingFeedStockBags:
          req.body.openingFeedStockBags !== undefined
            ? req.body.openingFeedStockBags
            : record.openingFeedStockBags,
        feedUsedDayShiftBags: feedDay,
        feedUsedNightShiftBags: feedNight,
        feedReceivedBags:
          req.body.feedReceivedBags !== undefined
            ? req.body.feedReceivedBags
            : record.feedReceivedBags,
        feedTransferredOutBags:
          req.body.feedTransferredOutBags !== undefined
            ? req.body.feedTransferredOutBags
            : record.feedTransferredOutBags,
        reportedClosingFeedStockBags:
          req.body.closingFeedStockBags !== undefined
            ? req.body.closingFeedStockBags
            : record.closingFeedStockBags,
        openingBirds:
          req.body.openingBirds !== undefined
            ? req.body.openingBirds
            : record.openingBirds || 0,
        mortalityDayShift: mortDay,
        mortalityNightShift: mortNight,
        culls: req.body.culls !== undefined ? req.body.culls : record.culls,
        liftedBirds:
          req.body.liftedBirds !== undefined
            ? req.body.liftedBirds
            : record.liftedBirds,
      });

      const {
        id: _idField,
        _id: _mongoId,
        batchId: _batchId,
        shedId: _shedId,
        date: _date,
        isLocked: _isLocked,
        choozaLockedAt: _choozaLockedAt,
        feedDayLockedAt: _feedDayLockedAt,
        feedNightLockedAt: _feedNightLockedAt,
        createdBy: _createdBy,
        ...safeBody
      } = req.body || {};
      Object.assign(record, safeBody, {
        feedUsedDayShiftBags: feedDay,
        feedUsedNightShiftBags: feedNight,
        feedUsed24hBags: summary.feedUsed24hBags,
        feedUsedBags: summary.feedUsed24hBags,
        feedUsedKg:
          req.body.feedUsedKg !== undefined
            ? req.body.feedUsedKg
            : summary.feedUsedKg,
        closingFeedStockBags: summary.closingFeedStockBags,
        feedStockDiscrepancyBags: summary.feedStockDiscrepancyBags,
        hasFeedStockShortage: summary.hasFeedStockShortage,
        mortalityDayShift: mortDay,
        mortalityNightShift: mortNight,
        mortality24h: summary.mortality24h,
        mortalityCount: summary.mortality24h,
        closingBirds: summary.closingBirds,
        isLocked: false,
        choozaLockedAt: null,
        feedDayLockedAt: null,
        feedNightLockedAt: null,
        updatedBy: req.user!._id,
      });

      await record.save();

      await logAuditEvent({
        entityType: "DailyRecord",
        entityId: record._id.toString(),
        action: "UPDATE",
        performedBy: req.user!._id,
        previousState,
        newState: record.toObject(),
      });

      AlertService.runAlertSweep().catch((e) => {
        if (process.env.NODE_ENV !== "test") {
          console.error("Alert sweep error", e);
        }
      });

      res.json({ success: true, data: record });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * DELETE /api/daily-records/:id — entries are never locked, so any
   * record can be deleted by its shed's worker or an admin.
   */
  static async deleteDailyRecord(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const record = await DailyRecord.findById(req.params.id);
      if (!record) {
        res
          .status(404)
          .json({ success: false, error: "Daily record not found" });
        return;
      }
      if (await DailyRecordController.workerShedForbidden(req, record)) {
        res.status(403).json({
          success: false,
          error:
            "Forbidden: You can only modify daily records for your assigned shed",
        });
        return;
      }
      const previousState =
        typeof (record as any).toObject === "function"
          ? (record as any).toObject()
          : { ...record };
      await DailyRecord.findByIdAndDelete(req.params.id);
      await logAuditEvent({
        entityType: "DailyRecord",
        entityId: String(req.params.id),
        action: "DELETE",
        performedBy: req.user!._id,
        previousState,
        newState: { deleted: true },
      });
      res.json({ success: true, data: { id: req.params.id, deleted: true } });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async unlockDailyRecord(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const record = await DailyRecord.findById(req.params.id);
      if (!record) {
        res
          .status(404)
          .json({ success: false, error: "Daily record not found" });
        return;
      }

      record.isLocked = false;
      record.choozaLockedAt = null;
      record.feedDayLockedAt = null;
      record.feedNightLockedAt = null;
      await record.save();

      await logAuditEvent({
        entityType: "DailyRecord",
        entityId: record._id.toString(),
        action: "UNLOCK",
        performedBy: req.user!._id,
        newState: { reason: req.body.reason || "Admin unlocked" },
      });

      res.json({
        success: true,
        message: "Record unlocked successfully",
        data: record,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Historical CSV Import for past register rows with validation & error report
   */
  static async importHistoricalRegister(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const parsed = HistoricalRegisterImportSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: "Validation failed on historical import payload",
          details: parsed.error.errors,
        });
        return;
      }

      const { batchId, shedId, rows } = parsed.data;
      const batch = await Batch.findById(batchId);
      if (!batch) {
        res.status(404).json({ success: false, error: "Batch not found" });
        return;
      }

      const errors: Array<{ row: number; date: string; message: string }> = [];
      let successCount = 0;
      let runningCumFeed = 0;
      let runningCumMort = 0;
      let currentBirds = batch.chicksPlaced;

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        try {
          const feed24h = row.feedUsedDayShiftBags + row.feedUsedNightShiftBags;
          const mort24h = row.mortalityDayShift + row.mortalityNightShift;
          runningCumFeed = roundTo(runningCumFeed + feed24h, 2);
          runningCumMort += mort24h;
          currentBirds = Math.max(
            0,
            currentBirds - mort24h - (row.liftedBirds || 0), // culls not deducted
          );

          const summary = calculateDailyRecordSummary({
            openingFeedStockBags: row.openingFeedStockBags,
            feedUsedDayShiftBags: row.feedUsedDayShiftBags,
            feedUsedNightShiftBags: row.feedUsedNightShiftBags,
            feedReceivedBags: row.feedReceivedBags,
            feedTransferredOutBags: row.feedTransferredOutBags,
            reportedClosingFeedStockBags: row.closingFeedStockBags,
            openingBirds: row.openingBirds || currentBirds + mort24h,
            mortalityDayShift: row.mortalityDayShift,
            mortalityNightShift: row.mortalityNightShift,
            culls: row.culls,
            liftedBirds: row.liftedBirds,
          });

          await DailyRecord.findOneAndUpdate(
            { batchId, date: row.date },
            {
              batchId,
              shedId,
              date: row.date,
              ageInDays: row.dayNumber || i + 1,
              openingFeedStockBags: row.openingFeedStockBags,
              openingBirds: row.openingBirds || currentBirds + mort24h,
              feedUsedDayShiftBags: row.feedUsedDayShiftBags,
              feedUsedNightShiftBags: row.feedUsedNightShiftBags,
              feedUsed24hBags: summary.feedUsed24hBags,
              feedUsedBags: summary.feedUsed24hBags,
              feedUsedKg: summary.feedUsedKg,
              feedReceivedBags: row.feedReceivedBags,
              feedTransferredOutBags: row.feedTransferredOutBags,
              cumulativeFeedBags: runningCumFeed,
              closingFeedStockBags: summary.closingFeedStockBags,
              feedStockDiscrepancyBags: summary.feedStockDiscrepancyBags,
              hasFeedStockShortage: summary.hasFeedStockShortage,
              feedRemarks: row.feedRemarks || "",
              mortalityDayShift: row.mortalityDayShift,
              mortalityNightShift: row.mortalityNightShift,
              mortality24h: summary.mortality24h,
              mortalityCount: summary.mortality24h,
              cumulativeMortality: runningCumMort,
              closingBirds: currentBirds,
              culls: row.culls || 0,
              liftedBirds: row.liftedBirds || 0,
              createdBy: req.user!._id,
              isLocked: false, // entries are never locked
              choozaLockedAt: null,
              feedDayLockedAt: null,
              feedNightLockedAt: null,
            },
            { upsert: true, new: true },
          );
          successCount++;
        } catch (rowErr: any) {
          errors.push({
            row: i + 1,
            date: row.date,
            message: rowErr.message || "Failed to import row",
          });
        }
      }

      await logAuditEvent({
        entityType: "DailyRecord",
        entityId: batchId,
        action: "CREATE",
        performedBy: req.user!._id,
        newState: { importedRows: successCount, errorsCount: errors.length },
      });

      res.json({
        success: errors.length === 0,
        importedCount: successCount,
        errorsCount: errors.length,
        errors,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
}
