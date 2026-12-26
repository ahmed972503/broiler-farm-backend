import {
  DailyRecord,
  WeightRecord,
  VaccinationTask,
  MedicineRecord,
  DailyMedicineSheet,
  FeedIssue,
  FeedTransfer,
  Expense,
  Attendance,
  AuditLog,
  FeedStock,
  Batch,
  Sale,
  Shed,
  DailyKharchaEntry,
} from "../models";
import {
  SyncPacketInput,
  SyncItemResult,
  bagsToKg,
  calculateDailyRecordSummary,
  calculateLiftingBirds,
  isFlockRecord,
  recordMortality,
} from "@broiler/shared";
import { logAuditEvent } from "./auditService";

export class SyncService {
  static async processSyncPacket(
    packet: SyncPacketInput,
    userId: string,
  ): Promise<SyncItemResult[]> {
    const results: SyncItemResult[] = [];

    for (const item of packet.items) {
      try {
        // 1. Idempotency Check: see if this clientMutationId was already processed
        const existingAudit = await AuditLog.findOne({
          action: "SYNC",
          "newState.clientMutationId": item.clientMutationId,
        });

        if (existingAudit) {
          // Payload-aware: same mutation id but changed payload is an
          // update (e.g. worker edited today's chooza entry), not a
          // duplicate — process it instead of silently dropping.
          const prev = { ...((existingAudit as any).newState || {}) };
          delete prev.clientMutationId;
          delete prev.clientTimestamp;
          const isSamePayload =
            JSON.stringify(prev) === JSON.stringify(item.payload || {});
          if (isSamePayload) {
            results.push({
              clientMutationId: item.clientMutationId,
              serverId: existingAudit.entityId,
              status: "synced",
              message: "Already processed idempotently",
            });
            continue;
          }
        }

        let serverId: string | undefined;

        // DELETE for every entity except DAILY_RECORD (which has
        // its own cascade below): previously these fell through to
        // create/update handlers — an EXPENSE delete failed amount
        // validation and a SALE delete created a sale — so the
        // offline queue never cleared. Delete is idempotent: a
        // missing row is already deleted, resolve as synced.
        if (item.action === "DELETE" && item.entityType !== "DAILY_RECORD") {
          const deleteModels: Record<string, any> = {
            WEIGHT_RECORD: WeightRecord,
            VACCINATION_TASK: VaccinationTask,
            MEDICINE_RECORD: MedicineRecord,
            DAILY_MEDICINE: DailyMedicineSheet,
            FEED_ISSUE: FeedIssue,
            FEED_TRANSFER: FeedTransfer,
            EXPENSE: Expense,
            ATTENDANCE: Attendance,
            SALE: Sale,
            KHARCHA: DailyKharchaEntry,
            DAILY_KHARCHA: DailyKharchaEntry,
          };
          const model = deleteModels[item.entityType];
          if (!model) throw new Error(`Unsupported entity type: ${item.entityType}`);
          const payload: any = item.payload || {};
          const targetId =
            payload.id || payload._id || payload.serverId || payload.taskId;
          if (targetId) await model.findByIdAndDelete(String(targetId));
          serverId = String(targetId || item.clientMutationId);
        } else switch (item.entityType) {
          case "DAILY_RECORD": {
            serverId = await this.handleDailyRecordSync(item, userId);
            break;
          }
          case "WEIGHT_RECORD": {
            serverId = await this.handleWeightRecordSync(item, userId);
            break;
          }
          case "VACCINATION_TASK": {
            serverId = await this.handleVaccinationTaskSync(item, userId);
            break;
          }
          case "MEDICINE_RECORD": {
            serverId = await this.handleMedicineRecordSync(item, userId);
            break;
          }
          case "DAILY_MEDICINE": {
            serverId = await this.handleDailyMedicineSheetSync(item, userId);
            break;
          }
          case "FEED_ISSUE": {
            serverId = await this.handleFeedIssueSync(item, userId);
            break;
          }
          case "FEED_TRANSFER": {
            serverId = await this.handleFeedTransferSync(item, userId);
            break;
          }
          case "EXPENSE": {
            serverId = await this.handleExpenseSync(item, userId);
            break;
          }
          case "ATTENDANCE": {
            serverId = await this.handleAttendanceSync(item, userId);
            break;
          }
          case "SALE": {
            serverId = await this.handleSaleSync(item, userId);
            break;
          }
          default:
            throw new Error(`Unsupported entity type: ${item.entityType}`);
        }

        // Record Audit log for sync item
        await logAuditEvent({
          entityType: item.entityType,
          entityId: serverId || item.clientMutationId,
          action: "SYNC",
          performedBy: userId,
          newState: {
            ...item.payload,
            clientMutationId: item.clientMutationId,
            clientTimestamp: item.clientTimestamp,
          },
        });

        results.push({
          clientMutationId: item.clientMutationId,
          serverId,
          status: "synced",
        });
      } catch (err: any) {
        /* istanbul ignore if */
        if (process.env.NODE_ENV !== "test") {
          console.error(`[Sync Item Error] ${item.clientMutationId}:`, err);
        }
        results.push({
          clientMutationId: item.clientMutationId,
          status: "error",
          message: err.message || "Failed to process sync mutation",
        });
      }
    }

    return results;
  }

  /**
   * Intelligently merges Day and Night shift records from different workers/devices
   * without overwriting earlier shifts!
   */

  /** Normalize any stored/incoming date to YYYY-MM-DD calendar key. */
  private static dateKey(value: any): string {
    const raw = String(value || "").trim();
    const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const months: Record<string, string> = {
      jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
      jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
    };
    const fmt = raw.match(/^(\d{1,2})[- ]([A-Za-z]{3,})[- ](\d{4})/);
    if (fmt && months[fmt[2].slice(0, 3).toLowerCase()]) {
      return `${fmt[3]}-${months[fmt[2].slice(0, 3).toLowerCase()]}-${fmt[1].padStart(2, "0")}`;
    }
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? raw.slice(0, 10) : parsed.toISOString().slice(0, 10);
  }

  /**
   * Worker entries belong to shed's active flock; re-point stale
   * batchId. Guardrail: an entry that cannot belong to the active
   * flock (dated before placement, or opening above placed — an
   * old-flock entry) is NEVER relinked to the new flock.
   */
  private static async resolveActiveBatch(payload: any): Promise<void> {
    if (!payload?.shedId) return;
    const activeBatch: any = await Batch.findOne({ shedId: payload.shedId, status: "active" });
    if (!activeBatch) return;
    const belongs = isFlockRecord(
      { ...payload, date: SyncService.dateKey(payload.date) },
      {
        shedId: payload.shedId,
        placementDate: activeBatch.placementDate,
        chicksPlaced: activeBatch.chicksPlaced,
      },
    );
    if (belongs) {
      payload.batchId = String(activeBatch._id || activeBatch.id);
    }
  }

  /** Recompute opening/closing chain for records after fromDateKey. Culls not deducted. */
  private static async cascadeBirdChain(batchId: string, fromDateKey: string): Promise<void> {
    const all = (await DailyRecord.find({ batchId })) as any[];
    const sorted = all
      .filter((r) => SyncService.dateKey(r.date) >= fromDateKey)
      .sort((a, b) => SyncService.dateKey(a.date).localeCompare(SyncService.dateKey(b.date)));
    let prevClosing: number | null = null;
    const prior = all
      .filter((r) => SyncService.dateKey(r.date) < fromDateKey)
      .sort((a, b) => SyncService.dateKey(b.date).localeCompare(SyncService.dateKey(a.date)))[0];
    if (prior) prevClosing = Number(prior.closingBirds) || null;
    for (const r of sorted) {
      if (prevClosing != null) r.openingBirds = prevClosing;
      const mort = recordMortality(r);
      const lifted = Number(r.liftedBirds) || 0;
      r.closingBirds = Math.max(0, (Number(r.openingBirds) || 0) - mort - lifted);
      r.remainingBirds = r.closingBirds;
      r.date = SyncService.dateKey(r.date);
      await r.save();
      prevClosing = r.closingBirds;
    }
  }

  private static async handleDailyRecordSync(
    item: any,
    userId: string,
  ): Promise<string> {
    const payload = item.payload;
    // DELETE was previously ignored: it fell through to create/merge,
    // resurrecting the row the worker deleted. Entries are never
    // locked: records delete by id or shed+date.
    if (item.action === "DELETE") {
      let target: any = null;
      const targetId = payload.id || payload._id;
      if (targetId && !String(targetId).startsWith("daily_")) {
        target = await DailyRecord.findById(targetId);
      }
      if (!target && payload.shedId && payload.date) {
        const shedRecords = (await DailyRecord.find({
          shedId: payload.shedId,
        })) as any[];
        target =
          shedRecords.find(
            (r) =>
              SyncService.dateKey(r.date) ===
              SyncService.dateKey(payload.date),
          ) || null;
      }
      if (!target && payload.date) {
        // Queued deletes may carry only {id: localId, date}: fall
        // back to the unique row on that calendar date (scoped by
        // batch/shed when present). Ambiguous => delete nothing.
        const all = (await DailyRecord.find(
          payload.batchId
            ? { batchId: payload.batchId }
            : payload.shedId
              ? { shedId: payload.shedId }
              : {},
        )) as any[];
        const matches = all.filter(
          (r) =>
            SyncService.dateKey(r.date) === SyncService.dateKey(payload.date),
        );
        if (matches.length === 1) target = matches[0];
      }
      if (!target) return String(targetId || payload.date || "deleted");
      const deletedId = String(target._id || target.id);
      const deletedBatchId = String(
        target.batchId?.id || target.batchId?._id || target.batchId || "",
      );
      const deletedDate = SyncService.dateKey(target.date);
      await DailyRecord.findByIdAndDelete(deletedId);
      if (deletedBatchId && deletedDate) {
        await SyncService.cascadeBirdChain(deletedBatchId, deletedDate);
      }
      return deletedId;
    }
    let batch = payload.batchId
      ? await Batch.findById(payload.batchId)
      : null;
    if (payload.shedId) {
      // Worker entries always belong to the shed's CURRENT flock. A
      // stale-but-existing batchId (previous flock) must not keep the
      // entry on the old batch, or it vanishes from the new ledger.
      const activeBatch = await Batch.findOne({
        shedId: payload.shedId,
        status: "active",
      });
      const belongsToActive =
        activeBatch &&
        isFlockRecord(
          { ...payload, date: SyncService.dateKey(payload.date) },
          {
            shedId: payload.shedId,
            placementDate: (activeBatch as any).placementDate,
            chicksPlaced: (activeBatch as any).chicksPlaced,
          },
        );
      if (
        activeBatch &&
        belongsToActive &&
        String((activeBatch as any)._id || (activeBatch as any).id) !==
          String(payload.batchId || "")
      ) {
        batch = activeBatch;
        payload.batchId = String(
          (activeBatch as any)._id || (activeBatch as any).id,
        );
      }
    }
    if (!batch && payload.shedId) {
      // Stale/missing batchId (e.g. admin created a new batch after
      // worker app loaded): resolve the shed's active batch.
      batch = await Batch.findOne({
        shedId: payload.shedId,
        status: "active",
      });
      if (!batch) {
        const shed: any = await Shed.findById(payload.shedId);
        const currentBatchId =
          shed?.currentBatchId?.id ||
          shed?.currentBatchId?._id ||
          shed?.currentBatchId;
        if (currentBatchId) batch = await Batch.findById(currentBatchId);
      }
      if (batch) payload.batchId = String((batch as any)._id || (batch as any).id);
    }
    if (!batch) throw new Error("Associated batch not found");

    // ONE entry per flock day: normalize date, then match every stored
    // record for this batch+calendar date regardless of stored format
    // (ISO datetime vs YYYY-MM-DD vs "21-Dec-2026" caused duplicates).
    payload.date = SyncService.dateKey(payload.date);
    const batchRecords = (await DailyRecord.find({
      batchId: payload.batchId,
    })) as any[];
    const sameDay = batchRecords.filter(
      (r) => SyncService.dateKey(r.date) === payload.date,
    );
    if (payload.id || payload._id) {
      const byId = await DailyRecord.findById(payload.id || payload._id);
      if (byId && !sameDay.some((r) => String(r._id || r.id) === String(byId._id || byId.id))) {
        byId.batchId = payload.batchId;
        sameDay.push(byId);
      }
    }
    let record: any = null;
    if (sameDay.length > 0) {
      // Keep most complete/latest, merge max per-shift values, delete extras.
      const score = (r: any) =>
        (Number(r.mortalityDayShift) || 0) + (Number(r.mortalityNightShift) || 0) +
        (Number(r.feedUsedDayShiftBags) || 0) + (Number(r.feedUsedNightShiftBags) || 0);
      sameDay.sort((a, b) => score(b) - score(a) ||
        String(b.updatedAt || b.clientUpdatedAt || "").localeCompare(String(a.updatedAt || a.clientUpdatedAt || "")));
      record = sameDay[0];
      for (const dup of sameDay.slice(1)) {
        for (const f of ["mortalityDayShift","mortalityNightShift","feedUsedDayShiftBags","feedUsedNightShiftBags","liftedBirds"]) {
          record[f] = Math.max(Number(record[f]) || 0, Number(dup[f]) || 0);
        }
        await DailyRecord.findByIdAndDelete(dup._id || dup.id);
      }
      record.batchId = payload.batchId;
      record.date = payload.date;
      if (batch.placementDate) {
        record.ageInDays = Math.max(1, Math.floor((new Date(payload.date).getTime() - new Date(SyncService.dateKey(batch.placementDate)).getTime()) / 86400000) + 1);
        record.dayNumber = record.ageInDays;
      }
    }

    if (!record) {
      // First entry for this date
      let feedDay = payload.feedUsedDayShiftBags || 0;
      let feedNight = payload.feedUsedNightShiftBags || 0;
      let mortDay = payload.mortalityDayShift || 0;
      let mortNight = payload.mortalityNightShift || 0;

      if (
        feedDay === 0 &&
        feedNight === 0 &&
        payload.feedUsedBags &&
        payload.feedUsedBags > 0
      ) {
        if (payload.shift === "night") {
          feedNight = payload.feedUsedBags;
        } else {
          feedDay = payload.feedUsedBags;
        }
      }

      if (
        mortDay === 0 &&
        mortNight === 0 &&
        payload.mortalityCount &&
        payload.mortalityCount > 0
      ) {
        if (payload.shift === "night") {
          mortNight = payload.mortalityCount;
        } else {
          mortDay = payload.mortalityCount;
        }
      }

      const summary = calculateDailyRecordSummary({
        openingFeedStockBags: payload.openingFeedStockBags || 0,
        feedUsedDayShiftBags: feedDay,
        feedUsedNightShiftBags: feedNight,
        feedReceivedBags: payload.feedReceivedBags || 0,
        feedTransferredOutBags: payload.feedTransferredOutBags || 0,
        reportedClosingFeedStockBags: payload.closingFeedStockBags,
        openingBirds:
          batchRecords
            .filter((r) => SyncService.dateKey(r.date) < payload.date)
            .sort((a, b) => SyncService.dateKey(b.date).localeCompare(SyncService.dateKey(a.date)))[0]
            ?.closingBirds || payload.openingBirds || batch.chicksPlaced,
        mortalityDayShift: mortDay,
        mortalityNightShift: mortNight,
        culls: payload.culls || 0,
        liftedBirds: payload.liftedBirds || 0,
      });

      const ageInDays = batch.placementDate
        ? Math.max(
            1,
            Math.floor(
              (new Date(payload.date).getTime() -
                new Date(SyncService.dateKey(batch.placementDate)).getTime()) /
                (1000 * 60 * 60 * 24),
            ) + 1,
          )
        : payload.ageInDays !== undefined
          ? payload.ageInDays
          : Math.max(
              1,
              Math.floor(
                (new Date(payload.date).getTime() -
                  new Date(batch.placementDate).getTime()) /
                  (1000 * 60 * 60 * 24),
              ) + 1,
            );

      // Water/temperature tracking and the register E.S column were
      // removed entirely; strip those legacy keys so old app versions
      // cannot re-write them into JSONB.
      const {
        waterLiters: _legacyWaterLiters,
        minTemp: _legacyMinTemp,
        maxTemp: _legacyMaxTemp,
        customColumnES: _legacyCustomColumnES,
        esColumnValue: _legacyEsColumnValue,
        entrySection: _entrySection,
        isLocked: _ignoredIsLocked,
        choozaLockedAt: _ignoredChoozaLockedAt,
        feedDayLockedAt: _ignoredFeedDayLockedAt,
        feedNightLockedAt: _ignoredFeedNightLockedAt,
        ...dailyPayload
      } = payload;
      record = await DailyRecord.create({
        ...dailyPayload,
        ageInDays,
        feedType: "feed",
        culls: payload.culls || 0,
        feedUsedDayShiftBags: feedDay,
        feedUsedNightShiftBags: feedNight,
        feedUsed24hBags: summary.feedUsed24hBags,
        feedUsedBags: summary.feedUsed24hBags,
        feedUsedKg:
          payload.feedUsedKg !== undefined
            ? payload.feedUsedKg
            : summary.feedUsedKg,
        closingFeedStockBags: summary.closingFeedStockBags,
        feedStockDiscrepancyBags: summary.feedStockDiscrepancyBags,
        hasFeedStockShortage: summary.hasFeedStockShortage,
        mortalityDayShift: mortDay,
        mortalityNightShift: mortNight,
        mortality24h: summary.mortality24h,
        mortalityCount: summary.mortality24h,
        openingBirds: payload.openingBirds,
        closingBirds: summary.closingBirds,
        // Entries are never locked: no section markers, ever.
        isLocked: false,
        choozaLockedAt: null,
        feedDayLockedAt: null,
        feedNightLockedAt: null,
        createdBy: userId,
        clientUpdatedAt: item.clientTimestamp,
      });
    } else {
      // Entries are never locked (owner rule): a later save the same
      // day updates the same row, including zeroes from an edit.
      // Section scope: a feed save does not touch mortality and vice
      // versa; a Day-shift save does not wipe Night values and vice
      // versa (Daily Entry sends the other shift as 0).
      const isChoozaSave =
        payload.entrySection === "chooza" ||
        (payload.entrySection === undefined &&
          (payload.mortalityDayShift !== undefined ||
            payload.mortalityNightShift !== undefined));
      const isFeedSave =
        payload.entrySection === "feed" ||
        (payload.entrySection === undefined &&
          (payload.feedUsedDayShiftBags !== undefined ||
            payload.feedUsedNightShiftBags !== undefined));
      const dayShiftSave = payload.shift !== "night";
      const nightShiftSave = payload.shift !== "day";

      let mergedDayFeed = record.feedUsedDayShiftBags || 0;
      let mergedNightFeed = record.feedUsedNightShiftBags || 0;
      let mergedDayMort = record.mortalityDayShift || 0;
      let mergedNightMort = record.mortalityNightShift || 0;

      if (isFeedSave && dayShiftSave && payload.feedUsedDayShiftBags !== undefined) {
        mergedDayFeed = payload.feedUsedDayShiftBags;
      } else if (
        isFeedSave && dayShiftSave &&
        payload.feedUsedBags !== undefined &&
        payload.feedUsedDayShiftBags === undefined &&
        payload.feedUsedNightShiftBags === undefined
      ) {
        mergedDayFeed = payload.feedUsedBags;
      }

      if (isFeedSave && nightShiftSave && payload.feedUsedNightShiftBags !== undefined) {
        mergedNightFeed = payload.feedUsedNightShiftBags;
      } else if (
        isFeedSave && payload.shift === "night" &&
        payload.feedUsedBags !== undefined &&
        payload.feedUsedNightShiftBags === undefined
      ) {
        mergedNightFeed = payload.feedUsedBags;
      }

      if (isChoozaSave && dayShiftSave && payload.mortalityDayShift !== undefined) {
        mergedDayMort = payload.mortalityDayShift;
      } else if (
        isChoozaSave && dayShiftSave &&
        payload.mortalityCount !== undefined &&
        payload.mortalityDayShift === undefined &&
        payload.mortalityNightShift === undefined
      ) {
        mergedDayMort = payload.mortalityCount;
      }

      if (isChoozaSave && nightShiftSave && payload.mortalityNightShift !== undefined) {
        mergedNightMort = payload.mortalityNightShift;
      } else if (
        isChoozaSave && payload.shift === "night" &&
        payload.mortalityCount !== undefined &&
        payload.mortalityNightShift === undefined
      ) {
        mergedNightMort = payload.mortalityCount;
      }

      // Effective stock fields: a section/shift save that does not
      // carry a field keeps the stored value. Stock IN recorded via
      // Today must not be wiped by a Daily Entry save sending 0.
      const openingFeedStockBags =
        isFeedSave && dayShiftSave && payload.openingFeedStockBags !== undefined
          ? payload.openingFeedStockBags
          : record.openingFeedStockBags;
      const feedReceivedBags =
        isFeedSave &&
        payload.feedReceivedBags !== undefined &&
        (payload.entrySection === "feed" || payload.feedReceivedBags > 0)
          ? payload.feedReceivedBags
          : record.feedReceivedBags;
      const feedTransferredOutBags =
        isFeedSave &&
        payload.feedTransferredOutBags !== undefined &&
        (payload.entrySection === "feed" || payload.feedTransferredOutBags > 0)
          ? payload.feedTransferredOutBags
          : record.feedTransferredOutBags;
      const openingBirds =
        isChoozaSave && dayShiftSave && payload.openingBirds !== undefined
          ? payload.openingBirds
          : record.openingBirds || batch.chicksPlaced;
      const culls =
        isChoozaSave &&
        payload.culls !== undefined &&
        (payload.culls > 0 || !payload.shift || payload.shift === "full")
          ? payload.culls
          : record.culls;

      const summary = calculateDailyRecordSummary({
        openingFeedStockBags,
        feedUsedDayShiftBags: mergedDayFeed,
        feedUsedNightShiftBags: mergedNightFeed,
        feedReceivedBags,
        feedTransferredOutBags,
        openingBirds,
        mortalityDayShift: mergedDayMort,
        mortalityNightShift: mergedNightMort,
        culls,
        liftedBirds:
          payload.liftedBirds !== undefined
            ? payload.liftedBirds
            : record.liftedBirds,
      });

      // Update merged record
      record.openingFeedStockBags = openingFeedStockBags;
      record.feedReceivedBags = feedReceivedBags;
      record.feedTransferredOutBags = feedTransferredOutBags;
      record.openingBirds = openingBirds;
      record.feedUsedDayShiftBags = mergedDayFeed;
      record.feedUsedNightShiftBags = mergedNightFeed;
      record.feedUsed24hBags = summary.feedUsed24hBags;
      record.feedUsedBags = summary.feedUsed24hBags;
      record.feedUsedKg =
        payload.feedUsedKg !== undefined && isFeedSave
          ? payload.feedUsedKg
          : summary.feedUsedKg;
      record.closingFeedStockBags = summary.closingFeedStockBags;
      record.feedStockDiscrepancyBags = summary.feedStockDiscrepancyBags;
      record.hasFeedStockShortage = summary.hasFeedStockShortage;
      record.mortalityDayShift = mergedDayMort;
      record.mortalityNightShift = mergedNightMort;
      record.mortality24h = summary.mortality24h;
      record.mortalityCount = summary.mortality24h;
      record.closingBirds = summary.closingBirds;
      record.culls = culls;
      // Legacy lock markers never block again; clear them on save.
      record.isLocked = false;
      record.choozaLockedAt = null;
      record.feedDayLockedAt = null;
      record.feedNightLockedAt = null;

      if (payload.mortalityDayCause)
        record.mortalityDayCause = payload.mortalityDayCause;
      if (payload.mortalityNightCause)
        record.mortalityNightCause = payload.mortalityNightCause;
      if (isFeedSave && payload.feedRemarks !== undefined)
        record.feedRemarks = payload.feedRemarks;
      if (isChoozaSave && payload.deathReason)
        record.deathReason = payload.deathReason;
      if (payload.litterCondition)
        record.litterCondition = payload.litterCondition;
      if (payload.notes) record.notes = payload.notes;

      record.shift =
        mergedDayFeed > 0 && mergedNightFeed > 0
          ? "full"
          : payload.shift || record.shift;
      record.updatedBy = userId;
      record.clientUpdatedAt = item.clientTimestamp;

      await record.save();
    }
    await SyncService.cascadeBirdChain(String(payload.batchId), payload.date);
    return record!._id.toString();
  }

  private static async handleWeightRecordSync(
    item: any,
    userId: string,
  ): Promise<string> {
    const payload = item.payload;
    await SyncService.resolveActiveBatch(payload);
    const target =
      payload.targetWeightGrams !== undefined ? payload.targetWeightGrams : 0;
    const deviation =
      payload.deviationGrams !== undefined ? payload.deviationGrams : 0;
    const ageInDays = payload.ageInDays !== undefined ? payload.ageInDays : 1;
    let record = payload.id ? await WeightRecord.findById(payload.id) : null;
    if (!record) {
      record = await WeightRecord.create({
        ...payload,
        ageInDays,
        targetWeightGrams: target,
        deviationGrams: deviation,
        createdBy: userId,
        clientUpdatedAt: item.clientTimestamp,
      });
    } else {
      Object.assign(record, payload, { clientUpdatedAt: item.clientTimestamp });
      await record.save();
    }
    return record!._id.toString();
  }

  private static async handleVaccinationTaskSync(
    item: any,
    userId: string,
  ): Promise<string> {
    const payload = item.payload;
    // Legacy queued medicine-register entries were enqueued as
    // VACCINATION_TASK CREATE with medicineDetails and no taskId.
    // Save them as medicine records so the queue clears and no
    // medicine data is lost.
    if (
      !payload.taskId &&
      !payload.id &&
      (payload.medicineDetails || payload.medicineName)
    ) {
      return this.handleMedicineRecordSync(item, userId);
    }
    const task = await VaccinationTask.findById(payload.taskId || payload.id);
    // Task already deleted (e.g. flock closed / schedule rebuilt):
    // nothing left to complete — resolve as synced so the offline
    // queue clears instead of looping on "task not found" forever.
    if (!task) return String(payload.taskId || payload.id || item.clientMutationId);

    task.status = payload.status || "completed";
    task.completedAt =
      payload.completedAt || new Date().toISOString().split("T")[0];
    task.completedBy = userId;
    task.notes = payload.notes || task.notes;
    task.clientUpdatedAt = item.clientTimestamp;
    await task.save();
    return task._id.toString();
  }

  private static async handleMedicineRecordSync(
    item: any,
    userId: string,
  ): Promise<string> {
    const payload = { ...item.payload };
    const medicineName =
      payload.medicineName || payload.medicineDetails || "";
    // Resolve the shed's active flock when batchId is missing/stale
    // (legacy payloads sent "active-batch").
    let batch: any = null;
    if (payload.batchId && payload.batchId !== "active-batch") {
      try {
        batch = await Batch.findById(payload.batchId);
      } catch {
        batch = null;
      }
    }
    if (!batch && payload.shedId) {
      batch = await Batch.findOne({
        shedId: payload.shedId,
        status: "active",
      });
    }
    if (batch) payload.batchId = String(batch._id || batch.id);
    // Date: explicit date, else placement + dayNumber - 1, else loggedAt.
    let date = SyncService.dateKey(payload.date);
    if (!date && batch?.placementDate && payload.dayNumber) {
      const dt = new Date(
        `${String(batch.placementDate).slice(0, 10)}T00:00:00Z`,
      );
      dt.setUTCDate(dt.getUTCDate() + Math.max(0, Number(payload.dayNumber) - 1));
      date = dt.toISOString().slice(0, 10);
    }
    if (!date) date = SyncService.dateKey(payload.loggedAt) || new Date().toISOString().slice(0, 10);
    const fields = {
      ...payload,
      date,
      medicineName,
      medicineDetails: medicineName,
      dosage: payload.dosage || "As directed",
      route: payload.route || "drinking_water",
      reason: payload.reason || "Daily medicine register",
      withdrawalPeriodDays: payload.withdrawalPeriodDays || 0,
      administeredBy: payload.administeredBy || userId,
      clientUpdatedAt: item.clientTimestamp,
    };
    delete fields.loggedAt;
    // One register entry per flock-day: editing a day updates its row
    // instead of creating duplicates on every sync retry.
    const existing =
      payload.shedId && payload.batchId
        ? await MedicineRecord.findOne({
            shedId: payload.shedId,
            batchId: payload.batchId,
            date,
          })
        : null;
    if (existing) {
      Object.assign(existing, fields);
      await existing.save();
      return existing._id.toString();
    }
    const record = await MedicineRecord.create(fields);
    return record._id.toString();
  }

  private static async handleDailyMedicineSheetSync(
    item: any,
    userId: string,
  ): Promise<string> {
    const payload = item.payload;
    let sheet = await DailyMedicineSheet.findOne({
      batchId: payload.batchId,
      date: payload.date,
    });

    if (!sheet) {
      sheet = await DailyMedicineSheet.create({
        ...payload,
        recordedBy: userId,
        clientUpdatedAt: item.clientTimestamp,
      });
    } else {
      sheet.items = payload.items || sheet.items;
      sheet.clientUpdatedAt = item.clientTimestamp;
      await sheet.save();
    }
    return sheet!._id.toString();
  }

  private static async handleFeedIssueSync(
    item: any,
    userId: string,
  ): Promise<string> {
    const payload = item.payload;
    const bagWeightKg = payload.bagWeightKg || 50;
    const totalKg = payload.totalKg || payload.bags * bagWeightKg;

    const issue = await FeedIssue.create({
      ...payload,
      feedType: "feed",
      bagWeightKg,
      totalKg,
      issuedBy: userId,
      clientUpdatedAt: item.clientTimestamp,
    });

    // Deduct from FeedStock
    await FeedStock.findOneAndUpdate(
      { feedType: "feed" },
      {
        $inc: { currentBags: -payload.bags, currentKg: -totalKg },
        $set: { lastUpdated: new Date() },
      },
    );

    return issue._id.toString();
  }

  private static async handleFeedTransferSync(
    item: any,
    userId: string,
  ): Promise<string> {
    const payload = item.payload;
    const normalizedType =
      payload.type === "in"
        ? "transfer_in"
        : payload.type === "out"
          ? "transfer_out"
          : payload.type || "transfer_out";
    const partyName = (payload.partyName || payload.party || "Local Transfer").trim();
    const feedType = "feed";
    const brand = payload.brand || payload.feedBrand || "Star Feed";
    const bagWeightKg = payload.bagWeightKg || 50;
    const bags = Number(payload.bags) || 0;

    const transfer = await FeedTransfer.create({
      ...payload,
      type: normalizedType,
      partyName,
      feedType,
      brand,
      bags,
      bagWeightKg,
      notes: payload.notes ?? payload.remarks ?? "",
      recordedBy: userId,
      clientUpdatedAt: item.clientTimestamp,
    });

    // Adjust feed stock: transfer_in increases stock, transfer_out decreases stock
    const multiplier = normalizedType === "transfer_in" ? 1 : -1;
    const bagsDelta = bags * multiplier;
    const kgDelta = bagsDelta * bagWeightKg;

    await FeedStock.findOneAndUpdate(
      { feedType },
      {
        $inc: { currentBags: bagsDelta, currentKg: kgDelta },
        $set: { lastUpdated: new Date() },
      },
      { upsert: true, new: true },
    );

    return transfer._id.toString();
  }

  private static async handleExpenseSync(
    item: any,
    userId: string,
  ): Promise<string> {
    const payload = item.payload || {};
    const amount = Number(payload.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Expense amount must be a positive number");
    }
    if (!payload.category) {
      throw new Error("Expense category is required");
    }
    if (
      !payload.date ||
      !/^\d{4}-\d{2}-\d{2}$/.test(String(payload.date))
    ) {
      throw new Error("Expense date must be YYYY-MM-DD");
    }
    const description = String(payload.description || "").trim();
    if (description.length < 2) {
      throw new Error("Expense description is required");
    }

    let batchId = payload.batchId ?? null;
    if (batchId === "" || batchId === undefined) batchId = null;

    const fields = {
      batchId,
      category: payload.category,
      amount,
      date: String(payload.date),
      description,
      receiptNo: payload.receiptNo || "",
      paymentMethod: payload.paymentMethod || "cash",
      paidTo: payload.paidTo || "",
    };

    // Prefer update when client already knows a server id
    const existingId = payload.id || payload._id || payload.serverId;
    if (item.action === "UPDATE" && existingId) {
      const existing = await Expense.findById(existingId);
      if (!existing) throw new Error("Expense not found");
      Object.assign(existing, fields);
      await existing.save();
      return existing._id.toString();
    }

    const expense = await Expense.create({
      ...fields,
      createdBy: userId,
    });
    return expense._id.toString();
  }

  private static async handleAttendanceSync(
    item: any,
    userId: string,
  ): Promise<string> {
    const payload = item.payload;
    let record = await Attendance.findOne({
      staffId: payload.staffId,
      date: payload.date,
    });
    if (!record) {
      record = await Attendance.create({
        ...payload,
        recordedBy: userId,
        clientUpdatedAt: item.clientTimestamp,
      });
    } else {
      Object.assign(record, payload, { clientUpdatedAt: item.clientTimestamp });
      await record.save();
    }
    return record!._id.toString();
  }

  private static async handleSaleSync(
    item: any,
    userId: string,
  ): Promise<string> {
    const payload = item.payload;
    const date =
      payload.date ||
      payload.saleDate ||
      new Date().toISOString().split("T")[0];
    const averageWeightKg =
      payload.averageWeightKg ||
      (payload.birdsSold ? payload.totalLiveWeightKg / payload.birdsSold : 2.0);
    const liftingCalc = calculateLiftingBirds(
      payload.totalLiveWeightKg,
      averageWeightKg,
      payload.isManualBirdCountOverride ? payload.birdsSold : undefined,
      payload.overrideReason,
    );

    const birdsSold = payload.birdsSold || liftingCalc.birds;
    const totalAmount =
      payload.totalAmount || payload.totalLiveWeightKg * payload.ratePerKg;
    const amountPaid = payload.amountPaid || 0;
    const balanceAmount = totalAmount - amountPaid;

    const sale = await Sale.create({
      ...payload,
      date,
      averageWeightKg,
      birdsSold,
      totalAmount,
      balanceAmount,
      isManualBirdCountOverride: liftingCalc.isOverridden,
      overrideReason: liftingCalc.overrideReason || payload.overrideReason,
      createdBy: userId,
    });

    return sale._id.toString();
  }
}
