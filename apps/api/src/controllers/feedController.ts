import { Response } from "express";
import {
  FeedStock,
  FeedPurchase,
  FeedIssue,
  FeedTransfer,
  Expense,
  DailyRecord,
  Batch,
  Shed,
} from "../models";
import { AuthRequest } from "../middleware/auth";
import {
  bagsToKg,
  roundTo,
  calculateFeedPartyLedger,
  summarizeFeedPurchase,
  applyFeedPurchasePayment,
  summarizeFeedSupplierLedger,
  summarizeFeedReconciliation,
  farmTodayStr,
} from "@broiler/shared";

/** One serializer: Paid/Balance/status always from shared formula. */
function serializePurchase(purchase: any) {
  const raw =
    purchase?.toObject ? purchase.toObject() : { ...(purchase || {}) };
  const s = summarizeFeedPurchase(raw);
  return {
    ...raw,
    totalAmount: s.totalAmount,
    amountPaid: s.amountPaid,
    paidAmount: s.paidAmount,
    balanceAmount: s.balanceAmount,
    balance: s.balance,
    paymentStatus: s.paymentStatus,
    status: s.status,
    payments: Array.isArray(raw.payments) ? raw.payments : [],
  };
}
import { logAuditEvent } from "../services/auditService";
import { AlertService } from "../services/alertService";

export class FeedController {
  static async getStock(_req: AuthRequest, res: Response): Promise<void> {
    try {
      const stocks = await FeedStock.find();
      // Single feed stock: aggregate any legacy starter/grower/finisher rows.
      const totalBags = stocks.reduce((sum, st) => sum + (Number(st.currentBags) || 0), 0);
      const totalKg = stocks.reduce((sum, st) => sum + (Number(st.currentKg) || 0), 0);
      res.json({
        success: true,
        data: [
          {
            feedType: "feed",
            currentBags: totalBags,
            currentKg: totalKg,
            reorderThresholdBags: stocks[0]?.reorderThresholdBags ?? 20,
            bagWeightKg: stocks[0]?.bagWeightKg ?? 50,
          },
        ],
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createPurchase(req: AuthRequest, res: Response): Promise<void> {
    try {
      const {
        supplier,
        date,
        invoiceNo,
        bags,
        bagWeightKg = 50,
        ratePerBag,
        amountPaid = 0,
        notes,
      } = req.body;
      const feedType = "feed";
      const totalKg = bagsToKg(bags, bagWeightKg);
      const totalAmount = roundTo(bags * ratePerBag, 2);
      // Status/Paid/Balance derive from amounts (shared formula), so a
      // mismatched client paymentStatus can never store PARTIAL on a
      // fully-paid purchase (or PAID with a balance still owing).
      const summary = summarizeFeedPurchase({ totalAmount, amountPaid });
      const balanceAmount = summary.balanceAmount;

      const purchase = await FeedPurchase.create({
        supplier,
        date,
        invoiceNo,
        feedType,
        bags,
        bagWeightKg,
        totalKg,
        ratePerBag,
        totalAmount,
        paymentStatus: summary.paymentStatus,
        amountPaid: summary.amountPaid,
        paidAmount: summary.paidAmount,
        balanceAmount,
        status: summary.status,
        payments:
          summary.amountPaid > 0
            ? [
                {
                  amount: summary.amountPaid,
                  date,
                  paymentMethod: "cash",
                  notes: "Initial payment at purchase",
                  recordedBy: String(req.user!._id),
                  createdAt: new Date().toISOString(),
                },
              ]
            : [],
        notes,
      });

      // Update FeedStock
      const updatedStock = await FeedStock.findOneAndUpdate(
        { feedType },
        {
          $inc: { currentBags: bags, currentKg: totalKg },
          $set: { bagWeightKg, lastUpdated: new Date() },
        },
        { upsert: true, new: true },
      );

      // ONE expense for the FULL purchase total, logged once here.
      // Later supplier payments (recordPurchasePayment) must NOT add
      // another expense, or expenses/dashboard double-count the feed.
      // Expense + audit are independent: run in parallel to save a DB round-trip
      await Promise.all([
        Expense.create({
        category: "feed",
        amount: totalAmount,
        date,
        description: `Feed purchase: ${bags} bags from ${supplier}`,
        paymentMethod: summary.paymentStatus === "paid" ? "cash" : "bank_transfer",
        paidTo: supplier,
        receiptNo: invoiceNo,
          createdBy: req.user!._id,
        }),
        logAuditEvent({
          entityType: "FeedPurchase",
          entityId: purchase._id.toString(),
          action: "CREATE",
          performedBy: req.user!._id,
          newState: purchase.toObject(),
        }),
      ]);

      AlertService.runAlertSweep().catch((e) =>
        console.error("Alert sweep error", e),
      );

      res.status(201).json({
        success: true,
        data: serializePurchase(purchase),
        stock: updatedStock
          ? {
              feedType,
              currentBags: Number(updatedStock.currentBags) || 0,
              currentKg: Number(updatedStock.currentKg) || 0,
            }
          : undefined,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createIssue(req: AuthRequest, res: Response): Promise<void> {
    try {
      const {
        date,
        shedId,
        batchId,
        bags,
        bagWeightKg = 50,
        issuedTo,
        notes,
      } = req.body;

      const batch = await Batch.findById(batchId);
      if (!batch || batch.status === "closed") {
        res.status(400).json({
          success: false,
          error: "Active batch is required for feed issuance",
        });
        return;
      }

      const feedType = "feed";
      // Stock check against total feed (legacy type rows included)
      const allStocks = await FeedStock.find();
      const availableBags = allStocks.reduce(
        (sum, st) => sum + (Number(st.currentBags) || 0),
        0,
      );
      if (availableBags < bags) {
        res.status(400).json({
          success: false,
          error: `Warehouse mein feed ke sirf ${availableBags} bags mojood hain! Aap ${bags} bags transfer kar rahe hain. Pehle feed purchase delivery darj karein phir shed ko transfer hogi.`,
        });
        return;
      }

      const totalKg = bagsToKg(bags, bagWeightKg);

      const issue = await FeedIssue.create({
        date,
        shedId,
        batchId,
        feedType,
        bags,
        bagWeightKg,
        totalKg,
        issuedTo,
        issuedBy: req.user!._id,
        notes,
      });

      // Deduct from stock
      const updatedStock = await FeedStock.findOneAndUpdate(
        { feedType },
        {
          $inc: { currentBags: -bags, currentKg: -totalKg },
          $set: { lastUpdated: new Date() },
        },
        { new: true },
      );

      await logAuditEvent({
        entityType: "FeedIssue",
        entityId: issue._id.toString(),
        action: "CREATE",
        performedBy: req.user!._id,
        newState: issue.toObject(),
      });

      AlertService.runAlertSweep().catch((e) =>
        console.error("Alert sweep error", e),
      );

      res.status(201).json({
        success: true,
        data: issue,
        stock: updatedStock
          ? {
              feedType,
              currentBags: Number(updatedStock.currentBags) || 0,
              currentKg: Number(updatedStock.currentKg) || 0,
            }
          : undefined,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Feed reconciliation for the CURRENT active flocks only, via
   * the shared summarizeFeedReconciliation (summarizeShedFeed per
   * shed) — the old version summed every issue/record ever, so
   * old flocks made issued/consumed disagree with shed remaining
   * (200/4/196 vs current-flock 50/8/42, 2026-12-27). ?batchId
   * scopes to that single flock. Warehouse balance is the one
   * all-time figure: purchased - all-time issued - manual out.
   * Remaining bags sitting in sheds are explained stock, not a
   * discrepancy: discrepancy = remaining, status "balanced".
   */
  static async getReconciliation(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const batchId = req.query.batchId
        ? String(req.query.batchId)
        : "";
      const asOf = farmTodayStr();
      const idOf = (v: any) => String(v?._id || v?.id || v || "");

      // One parallel round-trip: sequential sheds->issues/records
      // made this endpoint take 2-3.5s, long enough for the card
      // to be read off its stale cached payload.
      const [sheds, batches, issues, records, purchases, transfers] =
        await Promise.all([
          Shed.find({}),
          Batch.find({}),
          FeedIssue.find({}),
          DailyRecord.find({}),
          FeedPurchase.find({}),
          FeedTransfer.find({ type: "transfer_out" }),
        ]);
      const batchById = new Map(
        (batches as any[]).map((b) => [idOf(b), b]),
      );
      // Same active-flock resolution as Dashboard: a stale/closed
      // currentBatchId pointer falls back to the shed's active
      // batch, so both surfaces scope to the same flock.
      const activeBatchByShed = new Map<string, any>();
      for (const b of batches as any[]) {
        if (b.status === "closed") continue;
        const sid = idOf(b.shedId);
        if (sid && !activeBatchByShed.has(sid)) {
          activeBatchByShed.set(sid, b);
        }
      }

      let scopes: Array<{ shed: any; batch: any }> = [];
      if (batchId) {
        const batch = batchById.get(batchId);
        if (!batch) {
          res
            .status(404)
            .json({ success: false, error: "Batch / flock not found" });
          return;
        }
        const shed =
          (sheds as any[]).find((sh) => idOf(sh) === idOf(batch.shedId)) ||
          null;
        scopes = [{ shed, batch }];
      } else {
        scopes = (sheds as any[])
          .map((sh) => {
            const pointed = batchById.get(idOf(sh.currentBatchId));
            const batch =
              pointed && pointed.status !== "closed"
                ? pointed
                : activeBatchByShed.get(idOf(sh)) || pointed || null;
            return { shed: sh, batch };
          })
          .filter((sc) => sc.batch);
      }

      const shedIds = new Set(
        scopes
          .map((sc) => idOf(sc.shed) || idOf(sc.batch?.shedId))
          .filter(Boolean),
      );
      // Records stay shed-scoped exactly as the old query; issues
      // stay whole because the warehouse figure is all-time and
      // summarizeShedFeed filters per shed+flock.
      const scopedRecords = (records as any[]).filter((r) =>
        shedIds.has(idOf(r.shedId)),
      );
      const recon = summarizeFeedReconciliation(
        scopes.map(({ shed, batch }) => ({
          shedId: idOf(shed) || idOf(batch.shedId),
          shedName: shed?.name || "Shed",
          batchId: idOf(batch),
          batchNumber: batch.batchNumber || null,
          placementDate: batch.placementDate,
          chicksPlaced: batch.chicksPlaced,
        })),
        issues as any[],
        scopedRecords,
        {
          todayStr: asOf,
          purchasedBags: (purchases as any[]).reduce(
            (sum, p) => sum + (Number(p.bags) || 0),
            0,
          ),
          manualTransferOutBags: (transfers as any[]).reduce(
            (sum, t) => sum + (Number(t.bags) || 0),
            0,
          ),
        },
      );

      res.json({
        success: true,
        data: {
          scope: batchId ? "single-flock" : "current-flocks",
          ...(batchId ? { batchId } : {}),
          asOf,
          totalIssuedBags: recon.totalIssuedBags,
          totalIssuedKg: recon.totalIssuedKg,
          totalConsumedBags: recon.totalConsumedBags,
          totalConsumedKg: recon.totalConsumedKg,
          totalTransferredOutBags: recon.totalTransferredOutBags,
          remainingInShedsBags: recon.remainingInShedsBags,
          remainingInShedsKg: recon.remainingInShedsKg,
          purchasedBags: recon.purchasedBags,
          allTimeIssuedBags: recon.allTimeIssuedBags,
          manualTransferOutBags: recon.manualTransferOutBags,
          warehouseBalanceBags: recon.warehouseBalanceBags,
          discrepancyBags: recon.remainingInShedsBags,
          discrepancyKg: recon.remainingInShedsKg,
          status: "balanced",
          byShed: recon.byShed,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createTransfer(req: AuthRequest, res: Response): Promise<void> {
    try {
      const {
        date,
        partyName,
        type,
        brand,
        bags,
        bagWeightKg = 50,
        notes,
      } = req.body;

      const feedType = "feed";
      if (type === "transfer_out") {
        // A shed is not a party: feed to a shed goes through
        // dispatch (FeedIssue) and already shows in Feed Out.
        // A manual transfer_out naming the shed would deduct the
        // same bags a second time.
        const partyKey = String(partyName || "")
          .trim()
          .replace(/\s+/g, " ")
          .toLowerCase();
        const sheds = await Shed.find({});
        const shedMatch = (sheds as any[]).find(
          (sh) =>
            String(sh.name || "")
              .trim()
              .replace(/\s+/g, " ")
              .toLowerCase() === partyKey,
        );
        if (shedMatch) {
          res.status(400).json({
            success: false,
            error: `"${shedMatch.name}" ek shed hai, party nahi — shed ko feed dispatch se jati hai aur Feed Out mein khud show hoti hai. Manual entry karne se bags double deduct ho jayenge, is liye ye entry nahi ho sakti.`,
          });
          return;
        }
      }
      if (type === "transfer_out") {
        const allStocks = await FeedStock.find();
        const availableBags = allStocks.reduce(
          (sum, st) => sum + (Number(st.currentBags) || 0),
          0,
        );
        if (availableBags < bags) {
          res.status(400).json({
            success: false,
            error: `Warehouse mein feed ke sirf ${availableBags} bags mojood hain! Transfer out ke liye stock na-kafi hai. Pehle feed purchase karein.`,
          });
          return;
        }
      }

      const transfer = await FeedTransfer.create({
        date,
        partyName: partyName.trim(),
        type,
        brand,
        feedType,
        bags,
        bagWeightKg,
        notes,
        recordedBy: req.user!._id,
      });

      // Stock adjustment: transfer_in adds bags, transfer_out removes bags
      const multiplier = type === "transfer_in" ? 1 : -1;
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

      await logAuditEvent({
        entityType: "FeedTransfer",
        entityId: transfer._id.toString(),
        action: "CREATE",
        performedBy: req.user!._id,
        newState: transfer.toObject(),
      });

      AlertService.runAlertSweep().catch((e) => {
        if (process.env.NODE_ENV !== "test")
          console.error("Alert sweep error", e);
      });

      res.status(201).json({ success: true, data: transfer });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getTransfers(req: AuthRequest, res: Response): Promise<void> {
    try {
      const query: any = {};
      if (req.query.partyName) query.partyName = req.query.partyName;
      if (req.query.type) query.type = req.query.type;
      if (req.user?.role === "worker" && req.user.assignedShedId) {
        query.shedId = req.user.assignedShedId;
      } else if (req.query.shedId) {
        query.shedId = req.query.shedId;
      }

      const transfers = await FeedTransfer.find(query)
        .populate("recordedBy", "name username")
        .sort({ date: -1 });

      res.json({ success: true, data: transfers });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getPartyLedger(_req: AuthRequest, res: Response): Promise<void> {
    try {
      const transfers = await FeedTransfer.find().sort({ date: -1 });
      const ledger = calculateFeedPartyLedger(
        transfers.map((t) => ({
          partyName: t.partyName,
          type: t.type,
          bags: t.bags,
        })),
      );
      res.json({ success: true, data: ledger });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /**
   * Record a payment against a PARTIAL/PENDING feed purchase.
   * Updates paidAmount/amountPaid, balance and status (PAID when the
   * balance reaches 0) and appends to payments[] — the supplier
   * khata. Deliberately creates NO new Expense: the full purchase
   * total was already expensed at purchase time, so expenses and
   * dashboard totals stay correct with no double count; only the
   * payable (balance) goes down.
   */
  static async recordPurchasePayment(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const purchase: any = await FeedPurchase.findById(req.params.id);
      if (!purchase) {
        res.status(404).json({ success: false, error: "Feed purchase not found" });
        return;
      }
      const amount = Number(req.body?.amount ?? req.body?.paidAmount) || 0;
      const result = applyFeedPurchasePayment(purchase, amount);
      if (!result.ok) {
        res.status(400).json({
          success: false,
          error: result.error,
          data: serializePurchase(purchase),
        });
        return;
      }
      const payment = {
        amount: result.paymentAmount,
        date: req.body?.date || farmTodayStr(),
        paymentMethod: req.body?.paymentMethod || req.body?.method || "cash",
        notes: String(req.body?.notes ?? req.body?.note ?? "").trim(),
        recordedBy: String(req.user!._id),
        createdAt: new Date().toISOString(),
      };
      purchase.amountPaid = result.amountPaid;
      purchase.paidAmount = result.paidAmount;
      purchase.balanceAmount = result.balanceAmount;
      purchase.paymentStatus = result.paymentStatus;
      purchase.status = result.status;
      purchase.payments = [
        ...(Array.isArray(purchase.payments) ? purchase.payments : []),
        payment,
      ];
      await purchase.save();
      await logAuditEvent({
        entityType: "FeedPurchase",
        entityId: purchase._id.toString(),
        action: "UPDATE",
        performedBy: req.user!._id,
        newState: { payment, ...serializePurchase(purchase) },
      });
      res.json({
        success: true,
        data: serializePurchase(purchase),
        payment,
        message:
          result.status === "PAID"
            ? "Payment recorded — purchase fully PAID"
            : "Payment recorded — balance updated",
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getPurchases(_req: AuthRequest, res: Response): Promise<void> {
    try {
      const purchases = await FeedPurchase.find().sort({ date: -1, createdAt: -1 });
      const data = purchases.map(serializePurchase);
      // Supplier khata totals from the same rows/formula as the list.
      const supplierLedger = summarizeFeedSupplierLedger(data);
      res.json({
        success: true,
        data,
        totalBags: roundTo(
          data.reduce((sum: number, p: any) => sum + (Number(p.bags) || 0), 0),
          2,
        ),
        supplierLedger,
        totalAmount: supplierLedger.totalAmount,
        paidAmount: supplierLedger.paidAmount,
        balanceAmount: supplierLedger.balanceAmount,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getIssues(req: AuthRequest, res: Response): Promise<void> {
    try {
      const query: any = {};
      if (req.user?.role === "worker" && req.user.assignedShedId) {
        query.shedId = req.user.assignedShedId;
      } else if (req.query.shedId) {
        query.shedId = req.query.shedId;
      }

      // Single populate pass is batched in neonModel; avoid double-await waterfalls
      const issues = await FeedIssue.find(query)
        .populate("shedId", "name shedNumber")
        .populate("batchId", "batchNumber")
        .sort({ date: -1 });
      res.json({ success: true, data: issues });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
}
