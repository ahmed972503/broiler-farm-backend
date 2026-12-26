import { Response } from "express";
import {
  DailyKharchaEntry,
  MedicineReceive,
  MedicineOut,
  Sale,
  BuyerPayment,
  Shed,
  Batch,
  FeedIssue,
  FeedTransfer,
  DailyRecord,
  Expense,
} from "../models";
import { AuthRequest } from "../middleware/auth";
import { logAuditEvent } from "../services/auditService";
import {
  buildBuyerKhataRows,
  buildKharchaRunningTotals,
  calculateMedicineSheetStock,
  roundTo,
  summarizeShedFeed,
  calculateFlockPnLCost,
  feedStockForDate,
  recordDateKey,
  flockDayNumber,
  farmTodayStr,
} from "@broiler/shared";
import { FeedController } from "./feedController";
import { listBuyerBalances } from "../services/buyerService";
import { recalculateBuyerSaleBalances } from "./saleController";
import { getPostgresPool } from "../config/postgres";
import { ensureJsonbTable } from "../config/neonModel";
import {
  backfillMedicineReceiveExpenses,
  deleteMedicineReceiveExpense,
  ensureMedicineReceiveExpense,
} from "../services/medicineReceiveExpense";

function idOf(v: any): string {
  if (!v) return "";
  if (typeof v === "object") return String(v.id || v._id || "");
  return String(v);
}

/** Placement day = Day 1 (shared guardrail; was ceil = off by one). */
function daysBetween(startISO: string, endISO: string): number {
  return flockDayNumber(startISO, endISO) ?? 0;
}

function workerShedId(req: AuthRequest): string | null {
  if (req.user?.role !== "worker") return null;
  const raw = req.user.assignedShedId;
  if (!raw) return null;
  if (typeof raw === "object") return String(raw.id || raw._id || "");
  return String(raw);
}

export class SheetsController {
  // ---- §4 Blank Kharcha ----
  static async listKharcha(req: AuthRequest, res: Response): Promise<void> {
    try {
      const p = getPostgresPool();
      let batchId = req.query.batchId ? String(req.query.batchId) : "";
      const startDate = req.query.startDate
        ? String(req.query.startDate)
        : "";
      const endDate = req.query.endDate ? String(req.query.endDate) : "";
      const wShed = workerShedId(req);

      // Worker + specific flock: verify shed ownership with 1 indexed lookup.
      // Closed flock requests resolve to the shed's current active flock.
      if (wShed && batchId) {
        await ensureJsonbTable("batches");
        if (p) {
          const own = await p.query(
            `SELECT data->>'status' AS status
             FROM batches
             WHERE id = $1 AND data->>'shedId' = $2
             LIMIT 1`,
            [batchId, wShed],
          );
          if (own.rows.length === 0) {
            res.json({ success: true, data: [], grandTotal: 0 });
            return;
          }
          if (own.rows[0].status && own.rows[0].status !== "active") {
            const active = await p.query(
              `SELECT id FROM batches
               WHERE data->>'shedId' = $1 AND data->>'status' = 'active'
               ORDER BY data->>'placementDate' DESC
               LIMIT 1`,
              [wShed],
            );
            if (active.rows[0]?.id) batchId = String(active.rows[0].id);
          }
        }
      } else if (wShed && !batchId && p) {
        await ensureJsonbTable("batches");
        const active = await p.query(
          `SELECT id FROM batches
           WHERE data->>'shedId' = $1 AND data->>'status' = 'active'
           ORDER BY data->>'placementDate' DESC
           LIMIT 1`,
          [wShed],
        );
        if (active.rows[0]?.id) batchId = String(active.rows[0].id);
      }

      // Fast path: raw SQL when we have a concrete batchId
      if (p && batchId) {
        await ensureJsonbTable("daily_kharcha_entries");
        const params: any[] = [batchId];
        let dateClause = "";
        if (startDate && endDate) {
          params.push(startDate, endDate);
          dateClause = ` AND data->>'date' >= $2 AND data->>'date' <= $3`;
        }
        const result = await p.query(
          `SELECT id, data, created_at as "createdAt", updated_at as "updatedAt"
           FROM daily_kharcha_entries
           WHERE data->>'batchId' = $1${dateClause}
           ORDER BY data->>'date' ASC, created_at ASC`,
          params,
        );
        const entries = result.rows.map((r: any) => ({
          id: r.id,
          _id: r.id,
          ...r.data,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        }));
        const { rows: runningMeta, grandTotal } = buildKharchaRunningTotals(
          entries.map((e: any) => ({ amount: e.amount, date: e.date })),
        );
        const data = entries.map((e: any, i: number) => ({
          ...e,
          runningTotal: runningMeta[i]?.runningTotal ?? 0,
        }));
        res.json({ success: true, data, grandTotal });
        return;
      }

      // Admin (or worker without batchId): model path with shed scoping
      const query: any = {};
      if (batchId) query.batchId = batchId;
      if (startDate && endDate) {
        query.date = { $gte: startDate, $lte: endDate };
      }
      if (wShed) {
        const shedBatches = await Batch.find({ shedId: wShed });
        const allowed = new Set(
          (shedBatches as any[]).map((b) => idOf(b)).filter(Boolean),
        );
        if (!query.batchId) {
          query.batchId = { $in: Array.from(allowed) };
        }
      }

      const entries = await DailyKharchaEntry.find(query).sort({ date: 1 });
      const { rows: runningMeta, grandTotal } = buildKharchaRunningTotals(
        entries.map((e: any) => ({ amount: e.amount, date: e.date })),
      );
      const data = entries.map((e: any, i: number) => {
        const base = typeof e.toObject === "function" ? e.toObject() : e;
        return {
          ...base,
          runningTotal: runningMeta[i]?.runningTotal ?? 0,
        };
      });
      res.json({ success: true, data, grandTotal });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createKharcha(req: AuthRequest, res: Response): Promise<void> {
    try {
      const batchId = String(req.body.batchId || "");
      const batch = await Batch.findById(batchId);
      if (!batch) {
        res.status(400).json({ success: false, error: "Flock / batch not found" });
        return;
      }

      const wShed = workerShedId(req);
      if (wShed && idOf((batch as any).shedId) !== wShed) {
        res.status(403).json({
          success: false,
          error: "Worker sirf apni shed ke flock pe kharcha daal sakta hai",
        });
        return;
      }

      const entry = await DailyKharchaEntry.create({
        ...req.body,
        createdBy: req.user!._id,
      });
      logAuditEvent({
        entityType: "DailyKharchaEntry",
        entityId: entry._id.toString(),
        action: "CREATE",
        performedBy: req.user!._id,
        newState: entry.toObject(),
      });
      res.status(201).json({ success: true, data: entry });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async updateKharcha(req: AuthRequest, res: Response): Promise<void> {
    try {
      const existing = await DailyKharchaEntry.findById(req.params.id);
      if (!existing) {
        res.status(404).json({ success: false, error: "Kharcha entry not found" });
        return;
      }

      const wShed = workerShedId(req);
      if (wShed) {
        const batch = await Batch.findById(idOf((existing as any).batchId));
        if (!batch || idOf((batch as any).shedId) !== wShed) {
          res.status(403).json({ success: false, error: "Forbidden" });
          return;
        }
      }

      const patch: Record<string, unknown> = {};
      if (req.body.date != null) {
        const date = String(req.body.date);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          res.status(400).json({ success: false, error: "Date format YYYY-MM-DD" });
          return;
        }
        patch.date = date;
      }
      if (req.body.description != null) {
        const description = String(req.body.description).trim();
        if (!description) {
          res.status(400).json({ success: false, error: "Description is required" });
          return;
        }
        patch.description = description;
      }
      if (req.body.amount != null) {
        const amount = Number(req.body.amount);
        if (!Number.isFinite(amount) || amount <= 0) {
          res.status(400).json({ success: false, error: "Amount must be positive" });
          return;
        }
        patch.amount = amount;
      }
      if (Object.keys(patch).length === 0) {
        res.status(400).json({ success: false, error: "Nothing to update" });
        return;
      }

      const entry = await DailyKharchaEntry.findByIdAndUpdate(
        req.params.id,
        patch,
        { new: true, runValidators: true },
      );
      res.json({ success: true, data: entry });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async deleteKharcha(req: AuthRequest, res: Response): Promise<void> {
    try {
      const entry = await DailyKharchaEntry.findById(req.params.id);
      if (!entry) {
        res.status(404).json({ success: false, error: "Kharcha entry not found" });
        return;
      }
      const wShed = workerShedId(req);
      if (wShed) {
        const batch = await Batch.findById(idOf((entry as any).batchId));
        if (!batch || idOf((batch as any).shedId) !== wShed) {
          res.status(403).json({ success: false, error: "Forbidden" });
          return;
        }
      }
      await DailyKharchaEntry.findByIdAndDelete(req.params.id);
      res.json({ success: true, message: "Deleted" });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  // ---- §2 Medicine Receive ----
  static async listMedicineReceive(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      await backfillMedicineReceiveExpenses(req.user?._id);
      const data = await MedicineReceive.find({}).sort({ date: -1 });
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createMedicineReceive(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const row = await MedicineReceive.create({
        ...req.body,
        createdBy: req.user!._id,
      });
      await ensureMedicineReceiveExpense(row, req.user!._id);
      const saved = (await MedicineReceive.findById(row._id)) || row;
      logAuditEvent({
        entityType: "MedicineReceive",
        entityId: row._id.toString(),
        action: "CREATE",
        performedBy: req.user!._id,
        newState: saved.toObject ? saved.toObject() : saved,
      });
      res.status(201).json({ success: true, data: saved });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async deleteMedicineReceive(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const row = await MedicineReceive.findById(req.params.id);
      if (!row) {
        res.status(404).json({ success: false, error: "Not found" });
        return;
      }
      await deleteMedicineReceiveExpense(row);
      await MedicineReceive.findByIdAndDelete(req.params.id);
      res.json({ success: true, message: "Deleted" });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  // ---- §2 Medicine Out ----
  static async listMedicineOut(req: AuthRequest, res: Response): Promise<void> {
    try {
      const data = await MedicineOut.find({}).sort({ date: -1 });
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createMedicineOut(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const row = await MedicineOut.create({
        ...req.body,
        chargedTo: req.body.chargedTo || req.body.destinationFarm,
        createdBy: req.user!._id,
      });
      logAuditEvent({
        entityType: "MedicineOut",
        entityId: row._id.toString(),
        action: "CREATE",
        performedBy: req.user!._id,
        newState: row.toObject(),
      });
      res.status(201).json({ success: true, data: row });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async deleteMedicineOut(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const row = await MedicineOut.findByIdAndDelete(req.params.id);
      if (!row) {
        res.status(404).json({ success: false, error: "Not found" });
        return;
      }
      res.json({ success: true, message: "Deleted" });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async medicineStockSummary(
    _req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const receives = await MedicineReceive.find({});
      const outs = await MedicineOut.find({});
      const stock = calculateMedicineSheetStock(
        receives.map((r: any) => ({
          medicineName: r.medicineName,
          quantity: r.quantity,
          unit: r.unit,
        })),
        outs.map((o: any) => ({
          medicineName: o.medicineName,
          quantity: o.quantity,
          unit: o.unit,
        })),
      );
      res.json({ success: true, data: stock });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  // ---- §1 Buyer Cash Khata (read-model; does not change sales screen) ----
  static async listBuyers(_req: AuthRequest, res: Response): Promise<void> {
    try {
      // One buyer source: master rows (incl. zero-row buyers) +
      // visible sales + payments, via buyerService/summarizeBuyers.
      // The old inline SQL counted orphan sales GET /sales excludes
      // and had no row for a buyer with no sale yet.
      const { buyers, summary } = await listBuyerBalances();
      res.json({ success: true, data: buyers, summary });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getBuyerKhata(req: AuthRequest, res: Response): Promise<void> {
    try {
      const buyerName = decodeURIComponent(req.params.buyerName || "");
      const openingBalance = Number(req.query.openingBalance) || 0;
      const escaped = buyerName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      // Keep Sale balances aligned with Khata payments (Sales Receive ↔ Khata baqi)
      await recalculateBuyerSaleBalances(buyerName);

      const sales = await Sale.find({
        buyerName: new RegExp(`^${escaped}$`, "i"),
      });
      const payments = await BuyerPayment.find({
        buyerName: new RegExp(`^${escaped}$`, "i"),
      });

      const source = [
        ...(sales as any[]).map((s) => ({
          id: String(s._id || s.id),
          date: s.date,
          kind: "sale" as const,
          batchId: s.batchId
            ? String((s.batchId as any)._id || (s.batchId as any).id || s.batchId)
            : undefined,
          createdAt: s.createdAt,
          description: s.notes || "Lifting / Sale",
          weight: s.totalLiveWeightKg,
          rate: s.ratePerKg,
          averageWeightKg: s.averageWeightKg,
          birdsSold: s.birdsSold,
          extraAmount: Number(s.extraAmount) || 0,
          extraDescription: s.extraDescription || "",
          liftingAmount: roundTo(
            (Number(s.totalLiveWeightKg) || 0) * (Number(s.ratePerKg) || 0),
            2,
          ),
          credit: s.totalAmount,
          debit: 0,
        })),
        ...(payments as any[]).map((p) => ({
          id: String(p._id || p.id),
          date: p.date,
          kind: "payment" as const,
          createdAt: p.createdAt,
          description: p.notes || `Paid ${p.paymentMethod || "Online"}`,
          weight: undefined,
          rate: undefined,
          debit: p.amount,
          credit: 0,
        })),
      ];

      const rows = buildBuyerKhataRows(source, openingBalance);
      const totalCredit = roundTo(
        rows.reduce((s, r) => s + (r.credit || 0), 0),
        2,
      );
      const totalDebit = roundTo(
        rows.reduce((s, r) => s + (r.debit || 0), 0),
        2,
      );
      const closingBalance =
        rows.length > 0 ? rows[rows.length - 1].balance : openingBalance;

      res.json({
        success: true,
        data: {
          buyerName,
          openingBalance,
          totalCredit,
          totalDebit,
          closingBalance,
          rows,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  // ---- §3 Feed bags sheets: reuse FeedController (no change to feed screen) ----
  static listFeedReceive = FeedController.getPurchases;
  static createFeedReceive = FeedController.createPurchase;
  static createFeedOut = FeedController.createTransfer;

  /**
   * Feed OUT sheet: admin dispatch to sheds (FeedIssue) and manual
   * transfer-out to parties (FeedTransfer) in ONE list. Dispatch
   * rows are read-only (source "dispatch", id "issue:<id>") — they
   * already deducted shed stock when issued, so a manual copy of
   * the same bags would double-deduct (createTransfer rejects a
   * shed name as party for the same reason).
   */
  static async listFeedOut(req: AuthRequest, res: Response): Promise<void> {
    try {
      const [issues, transfers, sheds, batches] = await Promise.all([
        FeedIssue.find({}),
        FeedTransfer.find({ type: "transfer_out" }),
        Shed.find({}),
        Batch.find({}),
      ]);
      const shedById = new Map(
        (sheds as any[]).map((sh) => [idOf(sh), sh]),
      );
      const batchById = new Map(
        (batches as any[]).map((b) => [idOf(b), b]),
      );

      const dispatchRows = (issues as any[]).map((i) => {
        const shedId = idOf(i.shedId);
        const batchId = idOf(i.batchId);
        const shed = shedById.get(shedId);
        const bags = Number(i.bags) || 0;
        const bagWeightKg = Number(i.bagWeightKg) || 50;
        const currentBatchId = idOf(shed?.currentBatchId);
        return {
          id: `issue:${idOf(i)}`,
          source: "dispatch" as const,
          type: "transfer_out" as const,
          date: i.date,
          partyName: shed?.name || "Shed",
          shedId: shedId || null,
          batchId: batchId || null,
          batchNumber: batchById.get(batchId)?.batchNumber || null,
          bags: roundTo(bags, 2),
          bagWeightKg,
          totalKg: roundTo(Number(i.totalKg) || bags * bagWeightKg, 2),
          feedType: "feed" as const,
          brand: i.brand || "",
          notes: i.notes || "",
          readOnly: true,
          isCurrentFlock: Boolean(
            batchId && currentBatchId && batchId === currentBatchId,
          ),
          createdAt: i.createdAt,
        };
      });

      const manualRows = (transfers as any[]).map((t) => {
        const raw =
          typeof t.toObject === "function" ? t.toObject() : { ...t };
        const bags = Number(raw.bags) || 0;
        const bagWeightKg = Number(raw.bagWeightKg) || 50;
        return {
          ...raw,
          id: idOf(raw),
          source: "manual" as const,
          type: "transfer_out" as const,
          partyName: raw.partyName,
          shedId: idOf(raw.shedId) || null,
          batchId: idOf(raw.batchId) || null,
          batchNumber: raw.batchNumber || null,
          bags: roundTo(bags, 2),
          bagWeightKg,
          totalKg: roundTo(Number(raw.totalKg) || bags * bagWeightKg, 2),
          feedType: raw.feedType || "feed",
          readOnly: false,
          isCurrentFlock: false,
        };
      });

      const data = [...dispatchRows, ...manualRows].sort((a, b) => {
        const d = String(b.date || "").localeCompare(String(a.date || ""));
        if (d !== 0) return d;
        return String(b.createdAt || "").localeCompare(
          String(a.createdAt || ""),
        );
      });

      const dispatchBagsAllTime = roundTo(
        dispatchRows.reduce((sum, r) => sum + r.bags, 0),
        2,
      );
      const dispatchBagsCurrentFlocks = roundTo(
        dispatchRows
          .filter((r) => r.isCurrentFlock)
          .reduce((sum, r) => sum + r.bags, 0),
        2,
      );
      const manualOutBags = roundTo(
        manualRows.reduce((sum, r) => sum + r.bags, 0),
        2,
      );
      res.json({
        success: true,
        data,
        totals: {
          dispatchBagsCurrentFlocks,
          dispatchBagsAllTime,
          manualOutBags,
          totalOutBagsAllTime: roundTo(
            dispatchBagsAllTime + manualOutBags,
            2,
          ),
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  // ---- Shed-wise live feed stock (scoped SQL — no full-table download) ----
  static async getShedFeedStock(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const p = getPostgresPool();
      if (!p) {
        res.json({ success: true, data: [] });
        return;
      }

      const wShed = workerShedId(req);
      const shedRes = wShed
        ? await p.query(
            `SELECT id, name, shed_number as "shedNumber", status, current_batch_id as "currentBatchId"
             FROM sheds WHERE id = $1`,
            [wShed],
          )
        : await p.query(
            `SELECT id, name, shed_number as "shedNumber", status, current_batch_id as "currentBatchId"
             FROM sheds ORDER BY shed_number ASC`,
          );

      const scopedSheds = shedRes.rows;
      if (scopedSheds.length === 0) {
        res.json({ success: true, data: [] });
        return;
      }

      const shedIds = scopedSheds.map((s: any) => s.id);
      // Raw rows + shared summarizeShedFeed with flock window — same
      // remaining as dashboard/worker. SQL pre-aggregates counted
      // old-flock/future/duplicate rows and missed day+night feed.
      const batchIds = scopedSheds
        .map((x: any) => x.currentBatchId)
        .filter(Boolean);
      const [issues, records, batches] = await Promise.all([
        FeedIssue.find({ shedId: { $in: shedIds } }),
        DailyRecord.find({ shedId: { $in: shedIds } }),
        batchIds.length
          ? Batch.find({ id: { $in: batchIds } })
          : Promise.resolve([]),
      ]);
      const batchById = new Map(
        (batches as any[]).map((b) => [String(b._id || b.id), b]),
      );
      const todayStr = farmTodayStr();

      const data = scopedSheds.map((shed: any) => {
        const shedId = shed.id;
        const currentBatchId = shed.currentBatchId || null;
        const base = {
          shedId,
          shedName: shed.name,
          shedNumber: shed.shedNumber,
          status: shed.status,
          currentBatchId,
        };
        if (!currentBatchId) {
          // No flock: every number is 0. Summarizing without a
          // batchId counted old-flock dispatch/usage as if current.
          return {
            ...base,
            openingBags: 0,
            issuedBags: 0,
            receivedBags: 0,
            workerReceivedBags: 0,
            usedBags: 0,
            transferredOutBags: 0,
            remainingBags: 0,
            totalInBags: 0,
            totalOutBags: 0,
            availableBags: 0,
            receivedOnShed: 0,
            transferredOut: 0,
            estimatedRemainingBags: 0,
            latestClosingFeedStockBags: null,
            latestRecordDate: null,
            period: { from: null, to: todayStr, scope: "no-flock" },
            today: null,
          };
        }
        const batch = batchById.get(String(currentBatchId));
        const window = {
          batchId: currentBatchId,
          shedId,
          placementDate: batch?.placementDate,
          chicksPlaced: batch?.chicksPlaced,
          todayStr,
        };
        const summary = summarizeShedFeed(
          issues as any[],
          records as any[],
          window,
        );
        const flockRecs = (records as any[])
          .filter(
            (r) =>
              String(idOf(r.shedId)) === String(shedId) &&
              String(idOf(r.batchId)) === String(currentBatchId) &&
              recordDateKey(r.date) !== "" &&
              recordDateKey(r.date) <= todayStr,
          )
          .sort((a, b) =>
            recordDateKey(a.date).localeCompare(recordDateKey(b.date)),
          );
        const latest = flockRecs[flockRecs.length - 1];
        const lastLedger = summary.ledger[summary.ledger.length - 1];
        return {
          ...base,
          openingBags: summary.openingBags,
          issuedBags: summary.issuedBags,
          // receivedBags = inbound actually credited to the shed
          // (max of dispatch / worker stock-in); workerReceivedBags
          // is the worker-recorded stock-in alone.
          receivedBags: summary.inboundBags,
          workerReceivedBags: summary.receivedBags,
          usedBags: summary.usedBags,
          transferredOutBags: summary.transferredOutBags,
          remainingBags: summary.remainingBags,
          totalInBags: summary.totalInBags,
          totalOutBags: summary.totalOutBags,
          availableBags: summary.availableBags,
          receivedOnShed: summary.receivedBags,
          transferredOut: summary.transferredOutBags,
          estimatedRemainingBags: summary.remainingBags,
          // Ledger-derived closing, never stored client-sent value.
          latestClosingFeedStockBags: lastLedger
            ? lastLedger.sfClose
            : summary.remainingBags,
          latestRecordDate: latest?.date || null,
          period: {
            from:
              recordDateKey(batch?.placementDate) ||
              summary.ledger[0]?.date ||
              null,
            to: todayStr,
            scope: "current-flock",
          },
          today:
            summary.ledger.find((l: any) => l.date === todayStr) ||
            feedStockForDate(
              issues as any[],
              records as any[],
              window,
              todayStr,
            ),
        };
      });

      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /** One bundle for worker Kharcha tab — feed + flocks + kharcha in parallel. */
  static async workerOverview(req: AuthRequest, res: Response): Promise<void> {
    try {
      const wShed = workerShedId(req);
      if (!wShed) {
        res.status(403).json({
          success: false,
          error: "Worker shed required",
        });
        return;
      }

      const p = getPostgresPool();
      if (!p) {
        res.json({
          success: true,
          data: {
            shedFeed: null,
            flocks: [],
            batchId: "",
            kharcha: [],
            grandTotal: 0,
          },
        });
        return;
      }

      await Promise.all([
        ensureJsonbTable("batches"),
        ensureJsonbTable("feed_issues"),
        ensureJsonbTable("daily_records"),
        ensureJsonbTable("daily_kharcha_entries"),
      ]);

      const preferredBatch = req.query.batchId
        ? String(req.query.batchId)
        : "";

      // Raw issue/record rows + shared summarizeShedFeed below —
      // the old SQL aggregates summed only feedUsedBags (missing
      // day+night shift feed) and counted old-flock rows when the
      // shed had no current batch.
      const [shedRes, flocksRes, shedIssues, shedRecords, shedBatches] =
        await Promise.all([
          p.query(
            `SELECT id, name, shed_number as "shedNumber", status,
                    current_batch_id as "currentBatchId"
             FROM sheds WHERE id = $1`,
            [wShed],
          ),
          p.query(
            `SELECT b.id,
                    b.data->>'batchNumber' AS "batchNumber",
                    b.data->>'status' AS status,
                    b.data->>'placementDate' AS "placementDate",
                    b.data->>'expectedCloseDate' AS "expectedCloseDate",
                    s.name AS "shedName"
             FROM batches b
             LEFT JOIN sheds s ON s.id = b.data->>'shedId'
             WHERE b.data->>'shedId' = $1
             ORDER BY b.data->>'placementDate' DESC`,
            [wShed],
          ),
          FeedIssue.find({ shedId: wShed }),
          DailyRecord.find({ shedId: wShed }),
          Batch.find({ shedId: wShed }),
        ]);

      const today = farmTodayStr();
      const flocks = flocksRes.rows.map((b: any) => {
        const start = String(b.placementDate || "").slice(0, 10);
        const age = daysBetween(start, today);
        return {
          batchId: b.id,
          batchNumber: b.batchNumber,
          status: b.status,
          shedName: b.shedName || "—",
          placementDate: start,
          expectedCloseDate: String(b.expectedCloseDate || "").slice(0, 10),
          ageDays: age,
          label: `${b.batchNumber} · ${b.shedName || "Shed"} · Day ${age} (${b.status})`,
        };
      });

      const active = flocks.find((f: any) => f.status === "active");
      const batchId =
        (preferredBatch &&
        flocks.some((f: any) => f.batchId === preferredBatch)
          ? preferredBatch
          : null) ||
        active?.batchId ||
        flocks[0]?.batchId ||
        "";

      const shed = shedRes.rows[0];
      let shedFeed: any = null;
      if (shed) {
        const currentBatchId = shed.currentBatchId || null;
        const base = {
          shedId: shed.id,
          shedName: shed.name,
          shedNumber: shed.shedNumber,
          status: shed.status,
          currentBatchId,
        };
        if (!currentBatchId) {
          shedFeed = {
            ...base,
            openingBags: 0,
            issuedBags: 0,
            receivedBags: 0,
            workerReceivedBags: 0,
            usedBags: 0,
            transferredOutBags: 0,
            remainingBags: 0,
            totalInBags: 0,
            totalOutBags: 0,
            availableBags: 0,
            receivedOnShed: 0,
            transferredOut: 0,
            estimatedRemainingBags: 0,
            latestClosingFeedStockBags: null,
            latestRecordDate: null,
            period: { from: null, to: today, scope: "no-flock" },
            today: null,
          };
        } else {
          const batch = (shedBatches as any[]).find(
            (b) => idOf(b) === String(currentBatchId),
          );
          const window = {
            batchId: currentBatchId,
            shedId: shed.id,
            placementDate: batch?.placementDate,
            chicksPlaced: batch?.chicksPlaced,
            todayStr: today,
          };
          const summary = summarizeShedFeed(
            shedIssues as any[],
            shedRecords as any[],
            window,
          );
          const flockRecs = (shedRecords as any[])
            .filter(
              (r) =>
                String(idOf(r.batchId)) === String(currentBatchId) &&
                recordDateKey(r.date) !== "" &&
                recordDateKey(r.date) <= today,
            )
            .sort((a, b) =>
              recordDateKey(a.date).localeCompare(recordDateKey(b.date)),
            );
          const latest = flockRecs[flockRecs.length - 1];
          const lastLedger = summary.ledger[summary.ledger.length - 1];
          shedFeed = {
            ...base,
            openingBags: summary.openingBags,
            issuedBags: summary.issuedBags,
            receivedBags: summary.inboundBags,
            workerReceivedBags: summary.receivedBags,
            usedBags: summary.usedBags,
            transferredOutBags: summary.transferredOutBags,
            remainingBags: summary.remainingBags,
            totalInBags: summary.totalInBags,
            totalOutBags: summary.totalOutBags,
            availableBags: summary.availableBags,
            receivedOnShed: summary.receivedBags,
            transferredOut: summary.transferredOutBags,
            estimatedRemainingBags: summary.remainingBags,
            // Ledger-derived closing, never the stored client-sent
            // closing (owner rule 2026-12-26).
            latestClosingFeedStockBags: lastLedger
              ? lastLedger.sfClose
              : summary.remainingBags,
            latestRecordDate: latest?.date || null,
            period: {
              from:
                recordDateKey(batch?.placementDate) ||
                summary.ledger[0]?.date ||
                null,
              to: today,
              scope: "current-flock",
            },
            today:
              summary.ledger.find((l: any) => l.date === today) ||
              feedStockForDate(
                shedIssues as any[],
                shedRecords as any[],
                window,
                today,
              ),
          };
        }
      }

      let kharcha: any[] = [];
      let grandTotal = 0;
      if (batchId) {
        const khRes = await p.query(
          `SELECT id, data, created_at as "createdAt", updated_at as "updatedAt"
           FROM daily_kharcha_entries
           WHERE data->>'batchId' = $1
           ORDER BY data->>'date' ASC, created_at ASC`,
          [batchId],
        );
        const entries = khRes.rows.map((r: any) => ({
          id: r.id,
          _id: r.id,
          ...r.data,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        }));
        const built = buildKharchaRunningTotals(
          entries.map((e: any) => ({ amount: e.amount, date: e.date })),
        );
        grandTotal = built.grandTotal;
        kharcha = entries.map((e: any, i: number) => ({
          ...e,
          runningTotal: built.rows[i]?.runningTotal ?? 0,
        }));
      }

      res.json({
        success: true,
        data: { shedFeed, flocks, batchId, kharcha, grandTotal },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  // ---- Flock lifecycle + P&L (start / end / kharcha) ----
  static async getFlockPnL(_req: AuthRequest, res: Response): Promise<void> {
    try {
      const today = farmTodayStr();
      const [batches, kharchaAll, expensesAll, salesAll, paymentsAll, sheds] =
        await Promise.all([
          Batch.find({}).sort({ placementDate: -1 }),
          DailyKharchaEntry.find({}),
          Expense.find({}),
          Sale.find({}),
          BuyerPayment.find({}),
          Shed.find({}),
        ]);

      const shedName = new Map(
        (sheds as any[]).map((s) => [idOf(s), s.name as string]),
      );

      const kharchaByBatch = new Map<string, number>();
      for (const k of kharchaAll as any[]) {
        const bid = idOf(k.batchId);
        if (!bid) continue;
        kharchaByBatch.set(
          bid,
          (kharchaByBatch.get(bid) || 0) + (Number(k.amount) || 0),
        );
      }

      const expenseByBatch = new Map<string, number>();
      const chickExpenseByBatch = new Map<string, number>();
      for (const e of expensesAll as any[]) {
        const bid = idOf(e.batchId);
        if (!bid) continue;
        expenseByBatch.set(
          bid,
          (expenseByBatch.get(bid) || 0) + (Number(e.amount) || 0),
        );
        if (String(e.category || "").toLowerCase() === "chicks") {
          chickExpenseByBatch.set(
            bid,
            (chickExpenseByBatch.get(bid) || 0) + (Number(e.amount) || 0),
          );
        }
      }

      const salesByBatch = new Map<
        string,
        { revenue: number; paid: number; amountPaid: number }
      >();
      const saleIdToBatch = new Map<string, string>();
      // buyer → batchId → revenue (for allocating Khata payments without saleId)
      const buyerBatchRevenue = new Map<string, Map<string, number>>();

      for (const s of salesAll as any[]) {
        const bid = idOf(s.batchId);
        const sid = idOf(s);
        if (!bid) continue;
        if (sid) saleIdToBatch.set(sid, bid);
        const cur = salesByBatch.get(bid) || { revenue: 0, paid: 0, amountPaid: 0 };
        const amt = Number(s.totalAmount) || 0;
        cur.revenue += amt;
        cur.amountPaid += Number(s.amountPaid) || 0;
        salesByBatch.set(bid, cur);

        const buyer = String(s.buyerName || "")
          .trim()
          .toLowerCase();
        if (buyer && amt > 0) {
          const bm = buyerBatchRevenue.get(buyer) || new Map<string, number>();
          bm.set(bid, (bm.get(bid) || 0) + amt);
          buyerBatchRevenue.set(buyer, bm);
        }
      }

      // Include BuyerPayment rows (Khata بنام) — linked by saleId, else by buyer share
      for (const pay of paymentsAll as any[]) {
        const amount = Number(pay.amount) || 0;
        if (amount <= 0) continue;
        const linkedSaleId = idOf(pay.saleId);
        if (linkedSaleId && saleIdToBatch.has(linkedSaleId)) {
          const bid = saleIdToBatch.get(linkedSaleId)!;
          const cur = salesByBatch.get(bid) || { revenue: 0, paid: 0, amountPaid: 0 };
          cur.paid += amount;
          salesByBatch.set(bid, cur);
          continue;
        }
        const buyer = String(pay.buyerName || "")
          .trim()
          .toLowerCase();
        const bm = buyer ? buyerBatchRevenue.get(buyer) : undefined;
        if (!bm || bm.size === 0) continue;
        const totalRev = Array.from(bm.values()).reduce((a, b) => a + b, 0);
        if (totalRev <= 0) continue;
        for (const [bid, rev] of bm.entries()) {
          const share = (amount * rev) / totalRev;
          const cur = salesByBatch.get(bid) || { revenue: 0, paid: 0, amountPaid: 0 };
          cur.paid += share;
          salesByBatch.set(bid, cur);
        }
      }

      const data = (batches as any[]).map((b) => {
        const bid = idOf(b);
        const start = String(b.placementDate || "").slice(0, 10);
        const end =
          b.status === "closed"
            ? String(b.closedAt || b.closeSummary?.closedAt || "").slice(0, 10)
            : null;
        const ageDays = daysBetween(start, end || today);
        const blankKharcha = kharchaByBatch.get(bid) || 0;
        const categorizedExpenses = expenseByBatch.get(bid) || 0;
        const sales = salesByBatch.get(bid) || { revenue: 0, paid: 0, amountPaid: 0 };
        const close = b.closeSummary || null;
        const totalKharcha = roundTo(blankKharcha + categorizedExpenses, 2);
        const chickCost = Number(b.initialCost) || 0;
        // One shared cost split (calculateFlockPnLCost): chick cost
        // already sits in categorizedExpenses as a chicks expense,
        // only the missing part is added; a closed flock's stored
        // total wins when present.
        const { chickMissing, otherExpenses, totalCost } =
          calculateFlockPnLCost({
            blankKharcha,
            categorizedExpenses,
            chickExpense: chickExpenseByBatch.get(bid) || 0,
            chickCost,
            closeTotalCost:
              close && Number(close.totalBatchCost) > 0
                ? Number(close.totalBatchCost)
                : undefined,
          });
        const revenue = close
          ? Number(close.totalSalesRevenue) || sales.revenue
          : sales.revenue;
        const netProfit = close
          ? Number(close.netProfit)
          : roundTo(revenue - totalCost, 2);
        // amountPaid is derived from BuyerPayments; adding both double-
        // counted. Payments are source; amountPaid only as legacy floor.
        const salesPaid = roundTo(Math.max(sales.paid, sales.amountPaid), 2);

        return {
          batchId: bid,
          batchNumber: b.batchNumber,
          shedId: idOf(b.shedId),
          shedName: shedName.get(idOf(b.shedId)) || "—",
          status: b.status,
          placementDate: start,
          expectedCloseDate: String(b.expectedCloseDate || "").slice(0, 10),
          closedAt: end,
          ageDays,
          chicksPlaced: b.chicksPlaced,
          blankKharchaTotal: roundTo(blankKharcha, 2),
          categorizedExpenseTotal: roundTo(categorizedExpenses, 2),
          otherExpenses,
          chickMissing,
          totalKharcha,
          chickCost: roundTo(chickCost, 2),
          totalCost: roundTo(totalCost, 2),
          salesRevenue: roundTo(revenue, 2),
          salesPaid,
          salesOutstanding: roundTo(Math.max(0, revenue - salesPaid), 2),
          netProfit: roundTo(netProfit, 2),
          fcr: close?.fcr ?? null,
          closeSummary: close,
        };
      });

      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async listActiveFlocks(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const p = getPostgresPool();
      const wShed = workerShedId(req);

      if (p) {
        await ensureJsonbTable("batches");
        const result = wShed
          ? await p.query(
              `SELECT b.id,
                      b.data->>'batchNumber' AS "batchNumber",
                      b.data->>'shedId' AS "shedId",
                      b.data->>'status' AS status,
                      b.data->>'placementDate' AS "placementDate",
                      b.data->>'expectedCloseDate' AS "expectedCloseDate",
                      s.name AS "shedName"
               FROM batches b
               LEFT JOIN sheds s ON s.id = b.data->>'shedId'
               WHERE b.data->>'shedId' = $1
                 AND COALESCE(b.data->>'status', 'active') <> 'closed'
               ORDER BY b.data->>'placementDate' DESC`,
              [wShed],
            )
          : await p.query(
              `SELECT b.id,
                      b.data->>'batchNumber' AS "batchNumber",
                      b.data->>'shedId' AS "shedId",
                      b.data->>'status' AS status,
                      b.data->>'placementDate' AS "placementDate",
                      b.data->>'expectedCloseDate' AS "expectedCloseDate",
                      s.name AS "shedName"
               FROM batches b
               LEFT JOIN sheds s ON s.id = b.data->>'shedId'
               WHERE COALESCE(b.data->>'status', 'active') <> 'closed'
               ORDER BY b.data->>'placementDate' DESC`,
            );
        const today = farmTodayStr();
        const data = result.rows.map((b: any) => {
          const start = String(b.placementDate || "").slice(0, 10);
          const age = daysBetween(start, today);
          return {
            batchId: b.id,
            batchNumber: b.batchNumber,
            shedId: b.shedId || "",
            status: b.status,
            shedName: b.shedName || "—",
            placementDate: start,
            expectedCloseDate: String(b.expectedCloseDate || "").slice(0, 10),
            ageDays: age,
            label: `${b.batchNumber} · ${b.shedName || "Shed"} · Day ${age} (${b.status})`,
          };
        });
        res.json({ success: true, data });
        return;
      }

      const batchQuery: any = wShed
        ? { shedId: wShed, status: { $ne: "closed" } }
        : { status: { $ne: "closed" } };
      const [batches, sheds] = await Promise.all([
        Batch.find(batchQuery).sort({ placementDate: -1 }),
        Shed.find({}),
      ]);
      const shedName = new Map(
        (sheds as any[]).map((s) => [idOf(s), s.name as string]),
      );
      const today = farmTodayStr();
      const data = (batches as any[]).map((b) => {
        const start = String(b.placementDate || "").slice(0, 10);
        const shedId = idOf(b.shedId);
        return {
          batchId: idOf(b),
          batchNumber: b.batchNumber,
          shedId,
          status: b.status,
          shedName: shedName.get(shedId) || "—",
          placementDate: start,
          expectedCloseDate: String(b.expectedCloseDate || "").slice(0, 10),
          ageDays: daysBetween(start, today),
          label: `${b.batchNumber} · ${shedName.get(shedId) || "Shed"} · Day ${daysBetween(start, today)} (${b.status})`,
        };
      });
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
}
