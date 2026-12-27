import { Response } from "express";
import { DailyRecord, Batch, Shed, FarmSettings } from "../models";
import { AuthRequest } from "../middleware/auth";
import {
  bagsToKg,
  calculateDailyRecordSummary,
  recordDateKey,
  recordMortality,
  summarizeFlock,
  farmTodayStr,
  flockDayNumber,
  overlayDayNumbers,
  roundTo,
  HistoricalRegisterImportSchema,
} from "@broiler/shared";
import { dailySectionEmpty } from "../services/syncService";
import { logAuditEvent } from "../services/auditService";
import { AlertService } from "../services/alertService";
import {
  deriveFeedStockDay,
  deriveOpeningBirds,
  overlayRecordsFeedStock,
} from "../utils/feedStock";

export class DailyRecordController {
  /**
   * Which sections a payload may touch. Explicit entrySection wins;
   * absent it, only nonzero sections apply — a payload carrying the
   * other section as schema-default zeroes must not wipe it.
   */
  private static sectionScope(body: any): { feed: boolean; chooza: boolean } {
    if (body?.entrySection === "feed") return { feed: true, chooza: false };
    if (body?.entrySection === "chooza") return { feed: false, chooza: true };
    if (body?.entrySection === "full") return { feed: true, chooza: true };
    const n = (v: any) => Number(v) || 0;
    return {
      feed:
        n(body?.feedUsedDayShiftBags) > 0 ||
        n(body?.feedUsedNightShiftBags) > 0 ||
        n(body?.feedUsedBags) > 0 ||
        n(body?.feedReceivedBags) > 0 ||
        n(body?.feedTransferredOutBags) > 0,
      chooza:
        n(body?.mortalityDayShift) > 0 ||
        n(body?.mortalityNightShift) > 0 ||
        n(body?.mortalityCount) > 0 ||
        n(body?.culls) > 0,
    };
  }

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

  /**
   * Day labels are derived on read from each record's OWN flock
   * placement date (overlayDayNumbers), never the stored label:
   * placement corrected 20->21 Dec left COBB-02's 25-Dec row at
   * stored D6 instead of Day 5 on Daily Records / shed register.
   */
  private static async overlayDay(records: any[]): Promise<any[]> {
    const ids = [
      ...new Set(
        (records || [])
          .map((r) => String(r?.batchId?.id || r?.batchId?._id || r?.batchId || ""))
          .filter(Boolean),
      ),
    ];
    const batches: any[] = ids.length
      ? await Batch.find({ id: { $in: ids } }).catch(() => [])
      : [];
    const placementById = new Map(
      batches.map((b) => [String(b._id || b.id), b.placementDate]),
    );
    // Feed counted in bags only: legacy stored kg never leaves API.
    return overlayDayNumbers(records, (r: any) =>
      r?.placementDate ||
      placementById.get(String(r?.batchId?.id || r?.batchId?._id || r?.batchId || "")),
    ).map((r: any) => {
      const { feedUsedKg: _legacyKg, ...rest } = r || {};
      return rest;
    });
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

      if (req.query.scope === "current" && req.user?.role !== "worker") {
        // Flock-scoped like the dashboard: each shed's current flock
        // (currentBatchId first, else active batch), summarizeFlock
        // dedupe/window. Old-flock rows are excluded from the list
        // and total, and reported as excludedCount so the page can
        // label them instead of silently disagreeing with dashboard.
        const sheds: any[] = await Shed.find();
        const activeBatches: any[] = await Batch.find({ status: "active" });
        const allRecords: any[] = await DailyRecord.find({});
        const scoped: any[] = [];
        const seen = new Set<string>();
        for (const shed of sheds) {
          const shedId = String(shed._id || shed.id || "");
          const currentId = String(
            shed.currentBatchId?.id || shed.currentBatchId?._id || shed.currentBatchId || "",
          );
          let batch: any = currentId
            ? await Batch.findById(currentId).catch(() => null)
            : null;
          if (!batch || batch.status === "closed") {
            batch =
              activeBatches.find(
                (b) =>
                  String(b.shedId?.id || b.shedId?._id || b.shedId || "") === shedId,
              ) || null;
          }
          if (!batch) continue;
          const summary = summarizeFlock(allRecords, {
            batchId: String(batch._id || batch.id),
            shedId,
            placementDate: batch.placementDate,
            chicksPlaced: batch.chicksPlaced,
            todayStr: farmTodayStr(),
          });
          let cumMort = 0;
          let cumLifted = 0;
          for (const r of summary.records) {
            cumMort += recordMortality(r);
            cumLifted += Number(r.liftedBirds) || 0;
            const key = String(r._id || r.id || `${r.batchId}_${r.date}`);
            if (!seen.has(key)) {
              seen.add(key);
              // Live recomputed from placed, never stored closingBirds
              // (stale old-flock chain showed 5980 on a 5000 flock).
              const live = Math.max(
                0,
                (Number(batch.chicksPlaced) || 0) - cumMort - cumLifted,
              );
              scoped.push({
                ...(r.toObject ? r.toObject() : r),
                // Shed/flock identity for the register column + edit
                // header: rows from different sheds must be tellable
                // apart, never anonymous.
                shedId,
                shedName: shed.name || `Shed ${shed.shedNumber ?? ""}`.trim(),
                shedNumber: shed.shedNumber,
                batchId: String(batch._id || batch.id),
                flockNumber: batch.batchNumber,
                batchNumber: batch.batchNumber,
                placementDate: batch.placementDate,
                closingBirds: live,
                liveBirds: live,
                cumulativeMortality: cumMort,
              });
            }
          }
        }
        scoped.sort((a, b) =>
          String(b.date).localeCompare(String(a.date)),
        );
        // Authentic opening/closing from server ledger, never the
        // stored client-sent value (Shed 3 stored opening 0 vs 20 issued).
        const scopedAuthentic = await DailyRecordController.overlayDay(
          await overlayRecordsFeedStock(scoped),
        );
        res.json({
          success: true,
          data: scopedAuthentic,
          scope: "current",
          excludedCount: Math.max(0, (records as any[]).length - scoped.length),
          totalMortality: scopedAuthentic.reduce(
            (sum, r) => sum + recordMortality(r),
            0,
          ),
        });
        return;
      }

      res.json({
        success: true,
        data: await DailyRecordController.overlayDay(
          await overlayRecordsFeedStock(records as any[]),
        ),
      });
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

      res.json({
        success: true,
        data: record
          ? (await DailyRecordController.overlayDay(
              await overlayRecordsFeedStock([record]),
            ))[0]
          : record,
      });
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
        const scope = DailyRecordController.sectionScope(req.body);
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
          scope.feed && dayShiftSave,
        );
        const mergedNightFeed = pick(
          req.body.feedUsedNightShiftBags,
          existing.feedUsedNightShiftBags,
          scope.feed && nightShiftSave,
        );
        const mergedDayMort = pick(
          req.body.mortalityDayShift,
          existing.mortalityDayShift,
          scope.chooza && dayShiftSave,
        );
        const mergedNightMort = pick(
          req.body.mortalityNightShift,
          existing.mortalityNightShift,
          scope.chooza && nightShiftSave,
        );
        // Opening/closing stock: server-derived ONLY (owner rule
        // 2026-12-26). Client-sent opening (mobile local number)
        // is ignored; dispatch + daily records decide via ledger.
        const feedReceivedBags =
          scope.feed && Number(req.body.feedReceivedBags) > 0
            ? req.body.feedReceivedBags
            : existing.feedReceivedBags;
        const feedTransferredOutBags =
          scope.feed && Number(req.body.feedTransferredOutBags) > 0
            ? req.body.feedTransferredOutBags
            : existing.feedTransferredOutBags;
        // Opening birds server-derived (placed - prior mortality/
        // lifted); client openingBirds double-subtracted on edit.
        const openingBirds = await deriveOpeningBirds({
          batch,
          shedId: String(existing.shedId?.id || existing.shedId?._id || existing.shedId || req.body.shedId || ""),
          date: req.body.date,
        });
        const feedDayStock = await deriveFeedStockDay({
          batch,
          shedId: String(
            existing.shedId?.id || existing.shedId?._id || existing.shedId ||
              req.body.shedId || (batch.shedId as any)?.id || (batch.shedId as any)?._id ||
              batch.shedId || "",
          ),
          date: req.body.date,
          candidate: {
            feedUsedDayShiftBags: mergedDayFeed,
            feedUsedNightShiftBags: mergedNightFeed,
            feedReceivedBags,
            feedTransferredOutBags,
            openingBirds,
          },
        });
        const openingFeedStockBags = feedDayStock.sfOpen;

        const summary = calculateDailyRecordSummary({
          openingFeedStockBags,
          feedUsedDayShiftBags: mergedDayFeed,
          feedUsedNightShiftBags: mergedNightFeed,
          // Derived inbound delta, not raw Stock IN: a worker Stock
          // IN duplicating admin dispatch must not double-count.
          feedReceivedBags: feedDayStock.stockInBags,
          feedTransferredOutBags,
          openingBirds,
          mortalityDayShift: mergedDayMort,
          mortalityNightShift: mergedNightMort,
          culls:
            scope.chooza &&
            (Number(req.body.culls) > 0 || req.body.shift === "full" || req.body.entrySection === "chooza" || req.body.entrySection === "full")
              ? req.body.culls
              : existing.culls,
          liftedBirds:
            req.body.liftedBirds !== undefined
              ? req.body.liftedBirds
              : existing.liftedBirds,
        });

        existing.date = req.body.date;
        // Day label server-derived from placement, client label ignored.
        const sameDayAge = flockDayNumber(batch.placementDate, req.body.date);
        if (sameDayAge != null) {
          existing.ageInDays = sameDayAge;
          existing.dayNumber = sameDayAge;
        }
        existing.openingFeedStockBags = openingFeedStockBags;
        existing.feedReceivedBags = feedReceivedBags;
        existing.feedTransferredOutBags = feedTransferredOutBags;
        existing.openingBirds = openingBirds;
        existing.feedUsedDayShiftBags = mergedDayFeed;
        existing.feedUsedNightShiftBags = mergedNightFeed;
        existing.feedUsed24hBags = summary.feedUsed24hBags;
        existing.feedUsedBags = summary.feedUsed24hBags;
        existing.feedUsedKg = 0; // bags-only: legacy kg column dormant
        existing.closingFeedStockBags = feedDayStock.sfClose;
        existing.feedStockDiscrepancyBags = 0;
        existing.hasFeedStockShortage = summary.hasFeedStockShortage;
        existing.mortalityDayShift = mergedDayMort;
        existing.mortalityNightShift = mergedNightMort;
        existing.mortality24h = summary.mortality24h;
        existing.mortalityCount = summary.mortality24h;
        existing.closingBirds = summary.closingBirds;
        if (
          scope.chooza &&
          (Number(req.body.culls) > 0 || req.body.shift === "full" || req.body.entrySection === "chooza" || req.body.entrySection === "full")
        )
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
          data: (await DailyRecordController.overlayDay(
            await overlayRecordsFeedStock([existing]),
          ))[0],
          message: "Same-day entry updated (one entry per flock day)",
        });
        return;
      }

      // Day label: shared placement derivation, client label ignored.
      const ageInDays = flockDayNumber(batch.placementDate, req.body.date) ?? 1;

      // Prior day cumulative totals
      const priorDayRecord = await DailyRecord.findOne({
        batchId: batch._id,
        date: { $lt: req.body.date },
      }).sort({ date: -1 });

      const prevCumFeed = priorDayRecord?.cumulativeFeedBags || 0;
      const prevCumMort = priorDayRecord?.cumulativeMortality || 0;
      const openingBirds = await deriveOpeningBirds({
        batch,
        shedId: String(req.body.shedId || (batch.shedId as any)?.id || (batch.shedId as any)?._id || batch.shedId || ""),
        date: req.body.date,
      });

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

      // Server-derived opening/closing ONLY; payload opening/closing
      // (mobile local numbers) are ignored (owner rule 2026-12-26).
      const feedDayStock = await deriveFeedStockDay({
        batch,
        shedId: String(
          req.body.shedId || (batch.shedId as any)?.id || (batch.shedId as any)?._id ||
            batch.shedId || "",
        ),
        date: req.body.date,
        candidate: {
          feedUsedDayShiftBags: feedDay,
          feedUsedNightShiftBags: feedNight,
          feedReceivedBags: req.body.feedReceivedBags || 0,
          feedTransferredOutBags: req.body.feedTransferredOutBags || 0,
          openingBirds,
        },
      });
      const summary = calculateDailyRecordSummary({
        openingFeedStockBags: feedDayStock.sfOpen,
        feedUsedDayShiftBags: feedDay,
        feedUsedNightShiftBags: feedNight,
        feedReceivedBags: feedDayStock.stockInBags,
        feedTransferredOutBags: req.body.feedTransferredOutBags || 0,
        previousCumulativeFeedBags: prevCumFeed,
        openingBirds,
        mortalityDayShift: mortDay,
        mortalityNightShift: mortNight,
        previousCumulativeMortality: prevCumMort,
        culls: req.body.culls || 0,
        liftedBirds: req.body.liftedBirds || 0,
      });

      // Entries are never locked (owner rule), past dates included.
      const {
        openingFeedStockBags: _clientOpeningFeedStockBags,
        closingFeedStockBags: _clientClosingFeedStockBags,
        customColumnES: _legacyCustomColumnES,
        esColumnValue: _legacyEsColumnValue,
        // Water/temperature removed totally (owner rule): strip legacy
        // keys so old app versions cannot re-write them.
        waterLiters: _legacyWaterLiters,
        waterUsed: _legacyWaterUsed,
        minTemp: _legacyMinTemp,
        maxTemp: _legacyMaxTemp,
        temperature: _legacyTemperature,
        isLocked: _ignoredIsLocked,
        choozaLockedAt: _ignoredChoozaLockedAt,
        feedDayLockedAt: _ignoredFeedDayLockedAt,
        feedNightLockedAt: _ignoredFeedNightLockedAt,
        entrySection: _entrySection,
        ...dailyBody
      } = req.body;
      const record = await DailyRecord.create({
        ...dailyBody,
        ageInDays,
        dayNumber: ageInDays,
        openingBirds,
        feedUsedDayShiftBags: feedDay,
        feedUsedNightShiftBags: feedNight,
        feedUsed24hBags: summary.feedUsed24hBags,
        feedUsedBags: summary.feedUsed24hBags,
        cumulativeFeedBags: summary.cumulativeFeedBags,
        openingFeedStockBags: feedDayStock.sfOpen,
        closingFeedStockBags: feedDayStock.sfClose,
        feedStockDiscrepancyBags: 0,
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

      res.status(201).json({
        success: true,
        data: (await DailyRecordController.overlayDay(
          await overlayRecordsFeedStock([record]),
        ))[0],
      });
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
      const scope = DailyRecordController.sectionScope(req.body);

      let feedDay = record.feedUsedDayShiftBags || 0;
      let feedNight = record.feedUsedNightShiftBags || 0;
      let mortDay = record.mortalityDayShift || 0;
      let mortNight = record.mortalityNightShift || 0;

      if (!scope.feed) {
        // counterpart section: keep stored feed untouched
      } else if (req.body.feedUsedDayShiftBags !== undefined) {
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

      if (!scope.feed) {
      } else if (req.body.feedUsedNightShiftBags !== undefined) {
        feedNight = req.body.feedUsedNightShiftBags;
      } else if (req.body.shift === "night") {
        feedNight = req.body.feedUsedBags || 0;
      }

      if (!scope.chooza) {
      } else if (req.body.mortalityDayShift !== undefined) {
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

      if (!scope.chooza) {
      } else if (req.body.mortalityNightShift !== undefined) {
        mortNight = req.body.mortalityNightShift;
      } else if (req.body.shift === "night") {
        mortNight = req.body.mortalityCount || 0;
      }

      // Server-derived opening/closing ONLY (owner rule 2026-12-26):
      // payload/stored opening is never trusted.
      const updateBatch: any = record.batchId
        ? await Batch.findById(record.batchId).catch(() => null)
        : null;
      const effectiveReceived =
        scope.feed && req.body.feedReceivedBags !== undefined
          ? req.body.feedReceivedBags
          : record.feedReceivedBags;
      const effectiveTransferredOut =
        scope.feed && req.body.feedTransferredOutBags !== undefined
          ? req.body.feedTransferredOutBags
          : record.feedTransferredOutBags;
      const derivedOpeningBirds = updateBatch
        ? await deriveOpeningBirds({
            batch: updateBatch,
            shedId: String((record.shedId as any)?.id || (record.shedId as any)?._id || record.shedId || ""),
            date: recordDateKey(record.date),
          })
        : record.openingBirds || 0;
      const feedDayStock = await deriveFeedStockDay({
        batch: updateBatch || { _id: record.batchId },
        shedId: String(
          (record.shedId as any)?.id || (record.shedId as any)?._id || record.shedId || "",
        ),
        date: recordDateKey(record.date),
        candidate: {
          feedUsedDayShiftBags: feedDay,
          feedUsedNightShiftBags: feedNight,
          feedReceivedBags: effectiveReceived,
          feedTransferredOutBags: effectiveTransferredOut,
          openingBirds: record.openingBirds,
        },
      });
      const summary = calculateDailyRecordSummary({
        openingFeedStockBags: feedDayStock.sfOpen,
        feedUsedDayShiftBags: feedDay,
        feedUsedNightShiftBags: feedNight,
        feedReceivedBags: feedDayStock.stockInBags,
        feedTransferredOutBags: effectiveTransferredOut,
        openingBirds: derivedOpeningBirds,
        mortalityDayShift: mortDay,
        mortalityNightShift: mortNight,
        culls: scope.chooza && req.body.culls !== undefined ? req.body.culls : record.culls,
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
        entrySection: _entrySection,
        ...restBody
      } = req.body || {};
      const safeBody: any = { ...restBody };
      // Opening/closing are server-derived; never store client values.
      delete safeBody.openingFeedStockBags;
      delete safeBody.closingFeedStockBags;
      delete safeBody.openingBirds;
      delete safeBody.closingBirds;
      // Day label is server-derived from placement; a client-sent
      // ageInDays/dayNumber must never overwrite the derived label.
      delete safeBody.ageInDays;
      delete safeBody.dayNumber;
      const derivedAge = flockDayNumber(
        updateBatch?.placementDate,
        recordDateKey(record.date),
      );
      if (derivedAge != null) {
        record.ageInDays = derivedAge;
        record.dayNumber = derivedAge;
      }
      // Water/temperature removed totally: never store legacy keys.
      for (const f of ["waterLiters", "waterUsed", "minTemp", "maxTemp", "temperature"])
        delete safeBody[f];
      if (!scope.feed) {
        for (const f of [
          "openingFeedStockBags","feedUsedDayShiftBags","feedUsedNightShiftBags",
          "feedUsedBags","feedReceivedBags","feedTransferredOutBags",
          "closingFeedStockBags","feedRemarks",
        ]) delete safeBody[f];
      }
      if (!scope.chooza) {
        for (const f of [
          "mortalityDayShift","mortalityNightShift","mortalityCount",
          "mortalityDayCause","mortalityNightCause","mortalityCause",
          "culls","openingBirds","deathReason",
        ]) delete safeBody[f];
      }
      Object.assign(record, safeBody, {
        feedUsedDayShiftBags: feedDay,
        feedUsedNightShiftBags: feedNight,
        feedUsed24hBags: summary.feedUsed24hBags,
        feedUsedBags: summary.feedUsed24hBags,
        openingFeedStockBags: feedDayStock.sfOpen,
        closingFeedStockBags: feedDayStock.sfClose,
        feedStockDiscrepancyBags: 0,
        hasFeedStockShortage: summary.hasFeedStockShortage,
        mortalityDayShift: mortDay,
        mortalityNightShift: mortNight,
        mortality24h: summary.mortality24h,
        mortalityCount: summary.mortality24h,
        culls: scope.chooza && req.body.culls !== undefined ? req.body.culls : record.culls,
        openingBirds: derivedOpeningBirds,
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

      res.json({
        success: true,
        data: (await DailyRecordController.overlayDay(
          await overlayRecordsFeedStock([record]),
        ))[0],
      });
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
      const record: any = await DailyRecord.findById(req.params.id);
      if (!record) {
        // Idempotent delete: already gone is success, not 404.
        res.json({
          success: true,
          data: { id: req.params.id, deleted: true, alreadyDeleted: true },
        });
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
        typeof record.toObject === "function"
          ? record.toObject()
          : { ...record };
      const sectionRaw = String(
        (req.query as any)?.section || req.body?.entrySection || "",
      );
      const section =
        sectionRaw === "feed" || sectionRaw === "chooza" ? sectionRaw : null;
      if (section) {
        if (section === "feed") {
          record.feedUsedDayShiftBags = 0;
          record.feedUsedNightShiftBags = 0;
          record.feedUsed24hBags = 0;
          record.feedUsedBags = 0;
          record.feedUsedKg = 0;
          record.feedReceivedBags = 0;
          record.feedTransferredOutBags = 0;
          record.openingFeedStockBags = 0;
          record.closingFeedStockBags = 0;
          record.feedRemarks = "-";
        } else {
          record.mortalityDayShift = 0;
          record.mortalityNightShift = 0;
          record.mortality24h = 0;
          record.mortalityCount = 0;
          record.culls = 0;
          record.deathReason = "Normal";
        }
        const other = section === "feed" ? "chooza" : "feed";
        if (dailySectionEmpty(record, other)) {
          await DailyRecord.findByIdAndDelete(req.params.id);
          res.json({
            success: true,
            data: { id: req.params.id, deleted: true, section },
          });
        } else {
          const mort = recordMortality(record);
          if (Number(record.openingBirds) > 0) {
            record.closingBirds = Math.max(
              0,
              Number(record.openingBirds) - mort - (Number(record.liftedBirds) || 0),
            );
            record.remainingBirds = record.closingBirds;
          }
          await record.save();
          res.json({
            success: true,
            data: { id: req.params.id, deleted: false, section, record },
          });
        }
      } else {
        await DailyRecord.findByIdAndDelete(req.params.id);
        res.json({ success: true, data: { id: req.params.id, deleted: true } });
      }
      await logAuditEvent({
        entityType: "DailyRecord",
        entityId: String(req.params.id),
        action: "DELETE",
        performedBy: req.user!._id,
        previousState,
        newState: { deleted: true, section },
      });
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
          const importOpeningBirds = currentBirds;
          currentBirds = Math.max(
            0,
            currentBirds - mort24h - (row.liftedBirds || 0), // culls not deducted
          );

          // Opening/closing derived from server ledger like every
          // other write path; imported opening/closing not stored.
          const feedDayStock = await deriveFeedStockDay({
            batch,
            shedId,
            date: row.date,
            candidate: {
              feedUsedDayShiftBags: row.feedUsedDayShiftBags,
              feedUsedNightShiftBags: row.feedUsedNightShiftBags,
              feedReceivedBags: row.feedReceivedBags,
              feedTransferredOutBags: row.feedTransferredOutBags,
              openingBirds: importOpeningBirds,
            },
          });
          const summary = calculateDailyRecordSummary({
            openingFeedStockBags: feedDayStock.sfOpen,
            feedUsedDayShiftBags: row.feedUsedDayShiftBags,
            feedUsedNightShiftBags: row.feedUsedNightShiftBags,
            feedReceivedBags: feedDayStock.stockInBags,
            feedTransferredOutBags: row.feedTransferredOutBags,
            openingBirds: importOpeningBirds,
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
              ageInDays: flockDayNumber(batch.placementDate, row.date) ?? 1,
              dayNumber: flockDayNumber(batch.placementDate, row.date) ?? 1,
              openingFeedStockBags: feedDayStock.sfOpen,
              openingBirds: importOpeningBirds,
              feedUsedDayShiftBags: row.feedUsedDayShiftBags,
              feedUsedNightShiftBags: row.feedUsedNightShiftBags,
              feedUsed24hBags: summary.feedUsed24hBags,
              feedUsedBags: summary.feedUsed24hBags,
              feedReceivedBags: row.feedReceivedBags,
              feedTransferredOutBags: row.feedTransferredOutBags,
              cumulativeFeedBags: runningCumFeed,
              closingFeedStockBags: feedDayStock.sfClose,
              feedStockDiscrepancyBags: 0,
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
