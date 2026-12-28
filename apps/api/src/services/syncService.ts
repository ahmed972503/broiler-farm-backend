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
  calculateDailyRecordSummary,
  calculateLiftingBirds,
  isFlockRecord,
  recordMortality,
  roundTo,
  farmTodayStr,
  flockDayNumber,
} from "@broiler/shared";
import { ensureBuyer } from "./buyerService";
import { logAuditEvent } from "./auditService";
import { deriveFeedStockDay, deriveOpeningBirds, adjustFeedStock } from "../utils/feedStock";

/** Key-order-insensitive JSON (Postgres JSONB reorders keys). */
export function canonicalJson(value: any): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`)
    .join(",")}}`;
}

function idOf(value: any): string {
  if (!value) return "";
  if (typeof value === "object") return String(value.id || value._id || "");
  return String(value);
}

/** Daily section emptiness: zero/absent values in every section field. */
export function dailySectionEmpty(record: any, section: "feed" | "chooza"): boolean {
  const n = (v: any) => Number(v) || 0;
  if (section === "feed") {
    return (
      n(record.feedUsedDayShiftBags) === 0 &&
      n(record.feedUsedNightShiftBags) === 0 &&
      n(record.feedUsedBags) === 0 &&
      n(record.feedReceivedBags) === 0 &&
      n(record.feedTransferredOutBags) === 0
      // openingFeedStockBags excluded: it is server-derived stock
      // presence (dispatch), not a user feed entry.
    );
  }
  return (
    n(record.mortalityDayShift) === 0 &&
    n(record.mortalityNightShift) === 0 &&
    n(record.mortalityCount) === 0 &&
    n(record.mortality24h) === 0 &&
    n(record.culls) === 0
  );
}


export interface SyncActor {
  id: string;
  role: string;
  assignedShedId?: string;
}

/** Entity types a worker may sync (own assigned shed only). */
export const WORKER_SYNC_ENTITIES = new Set([
  "DAILY_RECORD",
  "WEIGHT_RECORD",
  "VACCINATION_TASK",
  "MEDICINE_RECORD",
  "DAILY_MEDICINE",
  "KHARCHA",
  "DAILY_KHARCHA",
]);

/**
 * Pure authorization decision for one sync item.
 * candidateShedIds = every shed the item touches (payload shed,
 * payload batch's shed, existing target record's shed).
 * Returns an error message, or null when allowed.
 */
export function syncAuthorizationError(
  actor: SyncActor,
  entityType: string,
  candidateShedIds: string[],
): string | null {
  if (actor.role === "admin") return null;
  if (!WORKER_SYNC_ENTITIES.has(entityType)) {
    return `Forbidden: ${entityType} sync requires admin access`;
  }
  const assigned = String(actor.assignedShedId || "");
  if (!assigned) return "Forbidden: Worker has no assigned shed";
  if (candidateShedIds.length === 0) {
    return "Forbidden: shedId or batchId is required to authorize shed access";
  }
  if (candidateShedIds.some((id) => String(id) !== assigned)) {
    return "Forbidden: You are only authorized to access your assigned shed";
  }
  return null;
}

const SYNC_TARGET_MODELS: Record<string, any> = {};
function syncTargetModel(entityType: string): any {
  if (!Object.keys(SYNC_TARGET_MODELS).length) {
    Object.assign(SYNC_TARGET_MODELS, {
      DAILY_RECORD: DailyRecord,
      WEIGHT_RECORD: WeightRecord,
      VACCINATION_TASK: VaccinationTask,
      MEDICINE_RECORD: MedicineRecord,
      DAILY_MEDICINE: DailyMedicineSheet,
      KHARCHA: DailyKharchaEntry,
      DAILY_KHARCHA: DailyKharchaEntry,
    });
  }
  return SYNC_TARGET_MODELS[entityType];
}

/**
 * Backend enforcement for POST /api/sync (P0): resolve every shed
 * an item touches and reject worker items outside the assigned
 * shed or in admin-only domains. Throws with a clean message;
 * the per-item catch reports it as that item's sync error.
 */
export async function authorizeSyncItem(
  actor: SyncActor,
  item: any,
): Promise<void> {
  if (actor.role === "admin") return;
  const payload: any = item.payload || {};
  const candidates: string[] = [];
  const add = (v: any) => {
    const id = idOf(v);
    if (id) candidates.push(id);
  };
  add(payload.shedId);
  if (payload.batchId && payload.batchId !== "active-batch") {
    const batch: any = await Batch.findById(payload.batchId).catch(() => null);
    if (!batch) throw new Error("Batch not found");
    add(batch.shedId);
  }
  // Existing target record (update/delete by id) must also be own shed,
  // even when the payload claims the worker's own shedId.
  const targetId = payload.id || payload._id || payload.serverId || payload.taskId;
  const model = syncTargetModel(item.entityType);
  if (targetId && model) {
    const existing: any = await model.findById(String(targetId)).catch(() => null);
    if (existing) {
      add(existing.shedId);
      if (existing.batchId) {
        const b: any = await Batch.findById(idOf(existing.batchId)).catch(() => null);
        if (b) add(b.shedId);
      }
    }
  }
  const error = syncAuthorizationError(actor, item.entityType, candidates);
  if (error) throw new Error(error);
  // Bind canonical shed so handlers cannot drift to another shed.
  if (!payload.shedId && actor.assignedShedId) {
    payload.shedId = actor.assignedShedId;
  }
}

export class RecordGoneError extends Error { code = "RECORD_GONE"; constructor(){super("Record server par nahi raha. Entry mehfooz hai, dobara check karein.");} }
/** Client IDs must never become server IDs on create. */
export function sanitizeCreatePayload(payload:any){const {id:_id,_id:__id,serverId:_serverId,taskId:_taskId,...rest}=payload||{};return rest;}
const RECORD_GONE_MODELS:Record<string,any>={};
async function assertServerRecordStillExists(item:any){
 if(item.action==="DELETE"||item.entityType==="VACCINATION_TASK")return;
 const serverId=item.payload?.serverId; if(!serverId)return;
 if(!Object.keys(RECORD_GONE_MODELS).length)Object.assign(RECORD_GONE_MODELS,{DAILY_RECORD:DailyRecord,WEIGHT_RECORD:WeightRecord,MEDICINE_RECORD:MedicineRecord,DAILY_MEDICINE:DailyMedicineSheet,FEED_ISSUE:FeedIssue,FEED_TRANSFER:FeedTransfer,EXPENSE:Expense,KHARCHA:DailyKharchaEntry,DAILY_KHARCHA:DailyKharchaEntry,SALE:Sale,ATTENDANCE:Attendance});
 const model=RECORD_GONE_MODELS[item.entityType]; if(!model)return;
 const existing=await model.findById(String(serverId)).catch(()=>null);
 if(!existing)throw new RecordGoneError();
}
export class SyncService {
  static async processSyncPacket(
    packet: SyncPacketInput,
    actorOrUserId: SyncActor | string,
  ): Promise<SyncItemResult[]> {
    // Legacy string callers are internal/admin paths; HTTP always
    // passes the authenticated actor for role/shed enforcement.
    const actor: SyncActor =
      typeof actorOrUserId === "string"
        ? { id: actorOrUserId, role: "admin" }
        : actorOrUserId;
    const userId = actor.id;
    const results: SyncItemResult[] = [];

    for (const item of packet.items) {
      try {
        await authorizeSyncItem(actor, item);
        // 1. Idempotency: same mutation id + same original payload
        // (canonical compare — JSONB reorders keys, and handlers
        // mutate item.payload, so the audit stores the ORIGINAL
        // payload snapshot) is a replay: return the stored result
        // without reprocessing. This is what makes a replayed
        // DELETE unable to kill a row recreated after the delete.
        const originalPayload = JSON.parse(
          JSON.stringify(item.payload || {}),
        );
        const existingAudit = await AuditLog.findOne({
          action: "SYNC",
          "newState.clientMutationId": item.clientMutationId,
        });

        if (existingAudit) {
          const prevState: any = (existingAudit as any).newState || {};
          const prevPayload =
            prevState.syncPayload !== undefined
              ? prevState.syncPayload
              : (() => {
                  const rest = { ...prevState };
                  delete rest.clientMutationId;
                  delete rest.clientTimestamp;
                  return rest;
                })();
          const prevEntity =
            prevState.syncEntityType || (existingAudit as any).entityType;
          const prevAction = prevState.syncAction;
          if (
            (prevEntity && prevEntity !== item.entityType) ||
            (prevAction && prevAction !== item.action)
          ) {
            throw new Error(
              "clientMutationId already used for a different mutation",
            );
          }
          const isSamePayload =
            canonicalJson(prevPayload) === canonicalJson(originalPayload);
          if (isSamePayload) {
            results.push({
              clientMutationId: item.clientMutationId,
              serverId: existingAudit.entityId,
              status: "synced",
              message: "Already processed idempotently",
            });
            continue;
          }
          // Changed payload under a deterministic id is an edit only
          // when it is newer than what was processed; an older replay
          // must not overwrite the newer edit.
          const prevTs = Date.parse(prevState.clientTimestamp || "");
          const itemTs = Date.parse(item.clientTimestamp || "");
          if (
            Number.isFinite(prevTs) &&
            Number.isFinite(itemTs) &&
            itemTs <= prevTs
          ) {
            results.push({
              clientMutationId: item.clientMutationId,
              serverId: existingAudit.entityId,
              status: "synced",
              message: "Stale replay ignored idempotently",
            });
            continue;
          }
        }

        await assertServerRecordStillExists(item);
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
          if (!targetId) {
            // No target: error, not a silent "synced" no-op that
            // clears the queue while the row remains.
            throw new Error(
              `${item.entityType} DELETE requires a target id`,
            );
          }
          await model.findByIdAndDelete(String(targetId));
          serverId = String(targetId);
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
          case "KHARCHA":
          case "DAILY_KHARCHA": {
            serverId = await this.handleKharchaSync(item, userId);
            break;
          }
          default:
            throw new Error(`Unsupported entity type: ${item.entityType}`);
        }

        // Awaited mutation guard: the idempotency record (with the
        // ORIGINAL payload, before handler mutation) must persist
        // before we report synced, or a replay reprocesses.
        await logAuditEvent(
          {
            entityType: item.entityType,
            entityId: serverId || item.clientMutationId,
            action: "SYNC",
            performedBy: userId,
            newState: {
              clientMutationId: item.clientMutationId,
              clientTimestamp: item.clientTimestamp,
              syncEntityType: item.entityType,
              syncAction: item.action,
              syncPayload: originalPayload,
            },
          },
          { throwOnError: true },
        );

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
          code: err.code,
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
  /**
   * The shed's CURRENT flock: shed.currentBatchId first (what the
   * dashboard reads), else the active batch for the shed. Returns
   * null when the shed has no current flock.
   */
  private static async currentFlockBatch(shedId: any): Promise<any | null> {
    if (!shedId) return null;
    const shed: any = await Shed.findById(shedId).catch(() => null);
    const currentBatchId = idOf(shed?.currentBatchId);
    if (currentBatchId) {
      const batch: any = await Batch.findById(currentBatchId).catch(
        () => null,
      );
      if (batch && batch.status !== "closed") return batch;
      if (batch && !shed) return batch;
      // currentBatchId points at a closed/missing batch: fall through
      // to the active batch rather than writing to the closed flock.
      if (batch && batch.status === "closed") {
        const active: any = await Batch.findOne({
          shedId,
          status: "active",
        });
        return active || null;
      }
    }
    return (await Batch.findOne({ shedId, status: "active" })) || null;
  }

  /**
   * Does this entry belong to the given flock? Date on/after
   * placement is the hard rule; openingBirds above placed alone no
   * longer parks a current-date entry on a closed batch (that split
   * chooza onto the old flock while feed landed on the active one).
   * A pre-placement date never relinks to the new flock.
   */
  private static belongsToFlock(payload: any, batch: any): boolean {
    if (!batch) return false;
    const date = SyncService.dateKey(payload?.date);
    const placement = SyncService.dateKey(batch.placementDate);
    if (placement && date && date < placement) return false;
    return true;
  }

  private static async resolveActiveBatch(payload: any): Promise<void> {
    if (!payload?.shedId) return;
    const current = await SyncService.currentFlockBatch(payload.shedId);
    if (!current) return;
    if (SyncService.belongsToFlock(payload, current)) {
      payload.batchId = idOf(current);
    }
  }

  /** Recompute opening/closing chain for records after fromDateKey. Culls not deducted. */
  private static async cascadeBirdChain(batchId: string, fromDateKey: string): Promise<void> {
    const all = (await DailyRecord.find({ batchId })) as any[];
    const sorted = all
      .filter((r) => SyncService.dateKey(r.date) >= fromDateKey)
      .sort((a, b) => SyncService.dateKey(a.date).localeCompare(SyncService.dateKey(b.date)));
    const batch: any = await Batch.findById(batchId).catch(() => null);
    let prevClosing: number | null = batch
      ? await deriveOpeningBirds({ batch, date: fromDateKey })
      : null;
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
      // Section delete zeroes only that section; the row is deleted
      // only when both sections are empty. No entrySection = whole
      // row. Target resolution never falls back to "whatever row is
      // on that date": a supplied server id that is gone is already
      // deleted (synced no-op), and a local daily_ id resolves only
      // within its exact shed+batch+date scope. A replayed delete is
      // stopped earlier by the idempotency guard, so it cannot kill
      // a row recreated after the original delete.
      const section =
        payload.entrySection === "feed" || payload.entrySection === "chooza"
          ? payload.entrySection
          : null;
      let target: any = null;
      const targetId = payload.id || payload._id;
      const isLocalId =
        !targetId ||
        String(targetId).startsWith("daily_") ||
        /^[fc]-\d+$/.test(String(targetId));
      if (!isLocalId) {
        target = await DailyRecord.findById(targetId);
        if (!target) return String(targetId); // already deleted
        // Never delete a different row than the id named: if the
        // payload also scopes shed/date, they must match.
        if (
          payload.date &&
          SyncService.dateKey(target.date) !==
            SyncService.dateKey(payload.date)
        ) {
          return String(targetId);
        }
      } else if (payload.shedId && payload.date) {
        const shedRecords = (await DailyRecord.find({
          shedId: payload.shedId,
        })) as any[];
        const matches = shedRecords.filter(
          (r) =>
            SyncService.dateKey(r.date) ===
              SyncService.dateKey(payload.date) &&
            (!payload.batchId ||
              idOf(r.batchId) === String(payload.batchId)),
        );
        // Ambiguous duplicates: only a section delete may proceed
        // against the row holding that section; whole delete of an
        // ambiguous local row deletes nothing rather than guessing.
        if (matches.length === 1) target = matches[0];
        else if (matches.length > 1 && section) {
          target =
            matches.find((r) => !dailySectionEmpty(r, section)) ||
            matches[0];
        }
      }
      if (!target) return String(targetId || payload.date || "deleted");
      const targetBatchId = idOf(target.batchId);
      const targetDate = SyncService.dateKey(target.date);
      const targetRowId = idOf(target);
      if (section) {
        if (section === "feed") {
          target.feedUsedDayShiftBags = 0;
          target.feedUsedNightShiftBags = 0;
          target.feedUsed24hBags = 0;
          target.feedUsedBags = 0;
          target.feedUsedKg = 0;
          target.feedReceivedBags = 0;
          target.feedTransferredOutBags = 0;
          target.openingFeedStockBags = 0;
          target.closingFeedStockBags = 0;
          target.feedRemarks = "-";
        } else {
          target.mortalityDayShift = 0;
          target.mortalityNightShift = 0;
          target.mortality24h = 0;
          target.mortalityCount = 0;
          target.culls = 0;
          target.mortalityDayCause = undefined;
          target.mortalityNightCause = undefined;
          target.deathReason = "Normal";
        }
        const other = section === "feed" ? "chooza" : "feed";
        if (dailySectionEmpty(target, other)) {
          await DailyRecord.findByIdAndDelete(targetRowId);
        } else {
          // Recompute closing birds from surviving section values.
          const mort = recordMortality(target);
          if (Number(target.openingBirds) > 0) {
            target.closingBirds = Math.max(
              0,
              Number(target.openingBirds) - mort - (Number(target.liftedBirds) || 0),
            );
            target.remainingBirds = target.closingBirds;
          }
          target.clientUpdatedAt = item.clientTimestamp;
          await target.save();
        }
      } else {
        await DailyRecord.findByIdAndDelete(targetRowId);
      }
      if (targetBatchId && targetDate) {
        await SyncService.cascadeBirdChain(targetBatchId, targetDate);
      }
      return targetRowId;
    }
    // Batch resolution, one rule for chooza and feed alike:
    // shed.currentBatchId (current flock) first, belongs-checked by
    // date. A stale/closed/missing payload batchId repoints to the
    // current flock when the entry date belongs to it; a
    // pre-placement (old-flock) entry stays on its own batch and is
    // never relinked. No unconditional active-batch assignment.
    let batch: any = null;
    const payloadBatch: any = payload.batchId
      ? await Batch.findById(payload.batchId).catch(() => null)
      : null;
    const currentBatch: any = payload.shedId
      ? await SyncService.currentFlockBatch(payload.shedId)
      : null;
    if (
      currentBatch &&
      SyncService.belongsToFlock(payload, currentBatch) &&
      (!payloadBatch ||
        payloadBatch.status === "closed" ||
        idOf(payloadBatch) !== idOf(currentBatch))
    ) {
      batch = currentBatch;
      if (
        Number(payload.openingBirds) > 0 &&
        Number(currentBatch.chicksPlaced) > 0 &&
        Number(payload.openingBirds) > Number(currentBatch.chicksPlaced)
      ) {
        payload.openingBirds = Number(currentBatch.chicksPlaced);
      }
    } else if (payloadBatch) {
      batch = payloadBatch;
    } else if (currentBatch && SyncService.belongsToFlock(payload, currentBatch)) {
      batch = currentBatch;
    }
    if (!batch) throw new Error("Associated batch not found");
    payload.batchId = idOf(batch);
    if (!payload.shedId && batch.shedId) payload.shedId = idOf(batch.shedId);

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
      // By-id only when that row already is this batch+date. A row
      // from another date/batch is never moved into this day.
      const byId = await DailyRecord.findById(payload.id || payload._id);
      if (
        byId &&
        SyncService.dateKey(byId.date) === payload.date &&
        idOf(byId.batchId) === String(payload.batchId) &&
        !sameDay.some((r) => idOf(r) === idOf(byId))
      ) {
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
      const mergedAge = flockDayNumber(batch.placementDate, payload.date);
      if (mergedAge != null) {
        record.ageInDays = mergedAge;
        record.dayNumber = mergedAge;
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

      const openingBirdsForSummary = await deriveOpeningBirds({
        batch,
        shedId: String(payload.shedId || ""),
        date: payload.date,
      });
      // Server-derived opening/closing ONLY (owner rule 2026-12-26):
      // a queued offline payload's opening (mobile local number) is
      // ignored; dispatch + daily records decide via the ledger.
      const feedDayStock = await deriveFeedStockDay({
        batch,
        shedId: String(payload.shedId || ""),
        date: payload.date,
        candidate: {
          feedUsedDayShiftBags: feedDay,
          feedUsedNightShiftBags: feedNight,
          feedReceivedBags: payload.feedReceivedBags || 0,
          feedTransferredOutBags: payload.feedTransferredOutBags || 0,
          openingBirds: openingBirdsForSummary,
        },
      });
      const summary = calculateDailyRecordSummary({
        openingFeedStockBags: feedDayStock.sfOpen,
        feedUsedDayShiftBags: feedDay,
        feedUsedNightShiftBags: feedNight,
        feedReceivedBags: feedDayStock.stockInBags,
        feedTransferredOutBags: payload.feedTransferredOutBags || 0,
        openingBirds: openingBirdsForSummary,
        mortalityDayShift: mortDay,
        mortalityNightShift: mortNight,
        culls: payload.culls || 0,
        liftedBirds: payload.liftedBirds || 0,
      });

      // Day label server-derived from placement; queued client
      // ageInDays/dayNumber never trusted.
      const ageInDays = flockDayNumber(batch.placementDate, payload.date) ?? 1;

      // Water/temperature tracking and the register E.S column were
      // removed entirely; strip those legacy keys so old app versions
      // cannot re-write them into JSONB.
      const {
        openingFeedStockBags: _clientOpeningFeedStockBags,
        closingFeedStockBags: _clientClosingFeedStockBags,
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
        ...sanitizeCreatePayload(dailyPayload),
        ageInDays,
        dayNumber: ageInDays,
        feedType: "feed",
        culls: payload.culls || 0,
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
        openingBirds: openingBirdsForSummary,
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
      // Zero-wipe guard: without an explicit entrySection, a
      // section is inferred ONLY from nonzero values. A full-record
      // payload carrying the other section as zeroes (Daily Entry /
      // old queue) must not wipe stored mortality/feed. Explicit
      // "full" (prefilled register edit) applies both, incl. zeroes.
      const choozaNonzero =
        (Number(payload.mortalityDayShift) || 0) > 0 ||
        (Number(payload.mortalityNightShift) || 0) > 0 ||
        (Number(payload.mortalityCount) || 0) > 0 ||
        (Number(payload.culls) || 0) > 0;
      const feedNonzero =
        (Number(payload.feedUsedDayShiftBags) || 0) > 0 ||
        (Number(payload.feedUsedNightShiftBags) || 0) > 0 ||
        (Number(payload.feedUsedBags) || 0) > 0 ||
        (Number(payload.feedReceivedBags) || 0) > 0 ||
        (Number(payload.feedTransferredOutBags) || 0) > 0;
      const isChoozaSave =
        payload.entrySection === "chooza" ||
        payload.entrySection === "full" ||
        (payload.entrySection === undefined && choozaNonzero);
      const isFeedSave =
        payload.entrySection === "feed" ||
        payload.entrySection === "full" ||
        (payload.entrySection === undefined && feedNonzero);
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
      // Opening/closing are server-derived ONLY (owner rule
      // 2026-12-26); payload opening is never trusted.
      const feedReceivedBags =
        isFeedSave &&
        payload.feedReceivedBags !== undefined &&
        (payload.entrySection === "feed" || payload.entrySection === "full" || payload.feedReceivedBags > 0)
          ? payload.feedReceivedBags
          : record.feedReceivedBags;
      const feedTransferredOutBags =
        isFeedSave &&
        payload.feedTransferredOutBags !== undefined &&
        (payload.entrySection === "feed" || payload.entrySection === "full" || payload.feedTransferredOutBags > 0)
          ? payload.feedTransferredOutBags
          : record.feedTransferredOutBags;
      const openingBirds = await deriveOpeningBirds({
        batch,
        shedId: String(payload.shedId || idOf(record.shedId) || ""),
        date: payload.date,
      });
      const culls =
        isChoozaSave &&
        payload.culls !== undefined &&
        (payload.culls > 0 || !payload.shift || payload.shift === "full")
          ? payload.culls
          : record.culls;

      const feedDayStock = await deriveFeedStockDay({
        batch,
        shedId: String(payload.shedId || idOf(record.shedId) || ""),
        date: payload.date,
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
        feedReceivedBags: feedDayStock.stockInBags,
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
      record.feedUsedKg = 0; // bags-only: legacy kg column dormant
      record.closingFeedStockBags = feedDayStock.sfClose;
      record.feedStockDiscrepancyBags = 0;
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
    // Weight day label derived from the flock's placement + sample
    // date; client-sent ageInDays is never trusted.
    const weightBatch: any = payload.batchId
      ? await Batch.findById(payload.batchId).catch(() => null)
      : null;
    const ageInDays =
      flockDayNumber(weightBatch?.placementDate, payload.date) ??
      (payload.ageInDays !== undefined ? payload.ageInDays : 1);
    let record = payload.id ? await WeightRecord.findById(payload.id) : null;
    if (!record) {
      record = await WeightRecord.create({
        ...sanitizeCreatePayload(payload),
        ageInDays,
        targetWeightGrams: target,
        deviationGrams: deviation,
        createdBy: userId,
        clientUpdatedAt: item.clientTimestamp,
      });
    } else {
      Object.assign(record, payload, {
        ageInDays,
        clientUpdatedAt: item.clientTimestamp,
      });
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
    if (payload.shedId) {
      const current = await SyncService.currentFlockBatch(payload.shedId);
      if (
        current &&
        SyncService.belongsToFlock(payload, current) &&
        (!batch || batch.status === "closed" || idOf(batch) !== idOf(current))
      ) {
        batch = current;
      }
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
    const record = await MedicineRecord.create(sanitizeCreatePayload(fields));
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
        ...sanitizeCreatePayload(payload),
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
    const payload = { ...item.payload };
    delete payload.bagWeightKg;
    delete payload.totalKg;
    const existingId = payload.id || payload._id || payload.serverId;
    if (item.action === "UPDATE") {
      if (!existingId) throw new Error("FEED_ISSUE UPDATE requires a target id");
      const existing: any = await FeedIssue.findById(existingId);
      if (!existing) throw new Error("Feed issue not found");
      const deltaBags = (Number(payload.bags) || 0) - (Number(existing.bags) || 0);
      Object.assign(existing, payload);
      delete existing.id;
      await existing.save();
      if (deltaBags !== 0) {
        await adjustFeedStock(-deltaBags);
      }
      return existing._id.toString();
    }
    if (existingId) {
      const existing: any = await FeedIssue.findById(existingId).catch(() => null);
      if (existing) return existing._id.toString();
    }

    const issue = await FeedIssue.create({
      ...sanitizeCreatePayload(payload),
      feedType: "feed",
      issuedBy: userId,
      clientUpdatedAt: item.clientTimestamp,
    });

    // Deduct from FeedStock
    await adjustFeedStock(-(Number(payload.bags) || 0));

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
    delete payload.bagWeightKg;
    delete payload.totalKg;
    const bags = Number(payload.bags) || 0;

    const existingTransferId = payload.id || payload._id || payload.serverId;
    if (item.action === "UPDATE") {
      if (!existingTransferId) throw new Error("FEED_TRANSFER UPDATE requires a target id");
      const existing: any = await FeedTransfer.findById(existingTransferId);
      if (!existing) throw new Error("Feed transfer not found");
      const oldDelta =
        (existing.type === "transfer_in" ? 1 : -1) * (Number(existing.bags) || 0);
      Object.assign(existing, payload, {
        type: normalizedType,
        partyName,
        feedType,
        brand,
        bags,
      });
      delete existing.id;
      await existing.save();
      const newDelta = (normalizedType === "transfer_in" ? 1 : -1) * bags;
      const diff = newDelta - oldDelta;
      if (diff !== 0) {
        await adjustFeedStock(diff);
      }
      return existing._id.toString();
    }
    if (existingTransferId) {
      const existing: any = await FeedTransfer.findById(existingTransferId).catch(() => null);
      if (existing) return existing._id.toString();
    }

    const transfer = await FeedTransfer.create({
      ...sanitizeCreatePayload(payload),
      type: normalizedType,
      partyName,
      feedType,
      brand,
      bags,
      notes: payload.notes ?? payload.remarks ?? "",
      recordedBy: userId,
      clientUpdatedAt: item.clientTimestamp,
    });

    // Adjust feed stock: transfer_in increases stock, transfer_out decreases stock
    const multiplier = normalizedType === "transfer_in" ? 1 : -1;
    const bagsDelta = bags * multiplier;

    await adjustFeedStock(bagsDelta);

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

    const existingId = payload.id || payload._id || payload.serverId;
    if (item.action === "UPDATE" && !existingId) {
      throw new Error("EXPENSE UPDATE requires a target id");
    }
    if (item.action === "UPDATE" && existingId) {
      const existing = await Expense.findById(existingId);
      if (!existing) throw new Error("Expense not found");
      Object.assign(existing, fields);
      await existing.save();
      return existing._id.toString();
    }

    if (existingId && !String(existingId).startsWith("exp-")) {
      const existing: any = await Expense.findById(existingId).catch(() => null);
      if (existing) return existing._id.toString();
    }
    const expense = await Expense.create({
      ...fields,
      createdBy: userId,
    });
    return expense._id.toString();
  }

  private static async handleKharchaSync(
    item: any,
    userId: string,
  ): Promise<string> {
    const payload = item.payload || {};
    const amount = Number(payload.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Kharcha amount must be a positive number");
    }
    const description = String(payload.description || "").trim();
    if (!description) throw new Error("Kharcha description is required");
    const date = SyncService.dateKey(payload.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error("Kharcha date must be YYYY-MM-DD");
    }
    let batchId = payload.batchId || null;
    if (batchId) {
      const batch: any = await Batch.findById(batchId).catch(() => null);
      if (!batch) {
        // Stale batch: resolve current flock only when the entry
        // belongs to it; otherwise error visibly, never guess.
        const current = payload.shedId
          ? await SyncService.currentFlockBatch(payload.shedId)
          : null;
        if (current && SyncService.belongsToFlock(payload, current)) {
          batchId = idOf(current);
        } else {
          throw new Error("Kharcha flock/batch not found");
        }
      }
    }
    const fields = {
      date,
      description,
      amount,
      batchId,
      notes: payload.notes || "",
    };
    const existingId = payload.id || payload._id || payload.serverId;
    if (item.action === "UPDATE") {
      if (!existingId) throw new Error("Kharcha UPDATE requires a target id");
      const existing: any = await DailyKharchaEntry.findById(existingId);
      if (!existing) throw new Error("Kharcha entry not found");
      Object.assign(existing, fields);
      await existing.save();
      return existing._id.toString();
    }
    if (existingId) {
      const existing: any = await DailyKharchaEntry.findById(
        existingId,
      ).catch(() => null);
      if (existing) return existing._id.toString();
    }
    const entry: any = await DailyKharchaEntry.create({
      ...fields,
      createdBy: userId,
    });
    return entry._id.toString();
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
        ...sanitizeCreatePayload(payload),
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
    const date = payload.date || payload.saleDate || farmTodayStr();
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
    // Server recomputes the total whenever weight x rate is present;
    // a client-sent totalAmount is never trusted unchecked.
    const weightKg = Number(payload.totalLiveWeightKg) || 0;
    const ratePerKg = Number(payload.ratePerKg) || 0;
    const extraAmount = Math.max(0, Number(payload.extraAmount) || 0);
    const totalAmount =
      weightKg > 0 && ratePerKg > 0
        ? roundTo(weightKg * ratePerKg + extraAmount, 2)
        : roundTo(Number(payload.totalAmount) || 0, 2);
    const amountPaid = roundTo(Number(payload.amountPaid) || 0, 2);
    if (amountPaid < 0 || amountPaid > totalAmount) {
      // Reject this mutation (sync error result) rather than clamp:
      // silently changing cash received would corrupt the khata.
      throw new Error(
        `Amount paid Rs. ${amountPaid.toLocaleString("en-PK")} exceeds sale total Rs. ${totalAmount.toLocaleString("en-PK")}`,
      );
    }
    const balanceAmount = roundTo(Math.max(0, totalAmount - amountPaid), 2);
    const paymentStatus =
      balanceAmount === 0 ? "paid" : amountPaid > 0 ? "partial" : "pending";
    const buyerName = String(payload.buyerName || "").trim();
    await ensureBuyer(buyerName, payload.buyerPhone, userId);

    const computed = {
      date,
      buyerName,
      averageWeightKg,
      birdsSold,
      extraAmount,
      totalAmount,
      amountPaid,
      balanceAmount,
      paymentStatus,
      isManualBirdCountOverride: liftingCalc.isOverridden,
      overrideReason: liftingCalc.overrideReason || payload.overrideReason,
    };

    const existingSaleId = payload.id || payload._id || payload.serverId;
    if (item.action === "UPDATE") {
      if (!existingSaleId) throw new Error("SALE UPDATE requires a target id");
      const existing: any = await Sale.findById(existingSaleId);
      if (!existing) throw new Error("Sale not found");
      Object.assign(existing, payload, computed);
      delete existing.id;
      await existing.save();
      return existing._id.toString();
    }
    if (existingSaleId) {
      const existing: any = await Sale.findById(existingSaleId).catch(() => null);
      if (existing) return existing._id.toString();
    }

    const sale = await Sale.create({
      ...sanitizeCreatePayload(payload),
      ...computed,
      createdBy: userId,
    });

    return sale._id.toString();
  }
}
