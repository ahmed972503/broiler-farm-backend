import { Response } from "express";
import {
  FeedStock,
  FeedPurchase,
  FeedIssue,
  FeedTransfer,
  Expense,
  DailyRecord,
  Batch,
} from "../models";
import { AuthRequest } from "../middleware/auth";
import { bagsToKg, roundTo, calculateFeedPartyLedger } from "@broiler/shared";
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
        paymentStatus = "pending",
        amountPaid = 0,
        notes,
      } = req.body;
      const feedType = "feed";
      const totalKg = bagsToKg(bags, bagWeightKg);
      const totalAmount = roundTo(bags * ratePerBag, 2);
      const balanceAmount = roundTo(Math.max(0, totalAmount - amountPaid), 2);

      const purchase = await FeedPurchase.create({
        supplier,
        date,
        invoiceNo,
        bags,
        bagWeightKg,
        totalKg,
        ratePerBag,
        totalAmount,
        paymentStatus,
        amountPaid,
        balanceAmount,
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

      // Expense + audit are independent: run in parallel to save a DB round-trip
      await Promise.all([
        Expense.create({
        category: "feed",
        amount: totalAmount,
        date,
        description: `Feed purchase: ${bags} bags from ${supplier}`,
        paymentMethod: paymentStatus === "paid" ? "cash" : "bank_transfer",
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
        data: purchase,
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

  static async getReconciliation(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const batchId = req.query.batchId as string;
      const query: any = {};
      if (batchId) query.batchId = batchId;

      const issues = await FeedIssue.find(query);
      const dailyRecords = await DailyRecord.find(query);

      const totalIssuedBags = issues.reduce((sum, i) => sum + i.bags, 0);
      const totalIssuedKg = issues.reduce((sum, i) => sum + i.totalKg, 0);

      const totalConsumedBags = dailyRecords.reduce(
        (sum, r) => sum + r.feedUsedBags,
        0,
      );
      const totalConsumedKg = dailyRecords.reduce(
        (sum, r) => sum + r.feedUsedKg,
        0,
      );

      const discrepancyBags = roundTo(totalIssuedBags - totalConsumedBags, 1);
      const discrepancyKg = roundTo(totalIssuedKg - totalConsumedKg, 1);

      res.json({
        success: true,
        data: {
          totalIssuedBags: roundTo(totalIssuedBags, 1),
          totalIssuedKg: roundTo(totalIssuedKg, 1),
          totalConsumedBags: roundTo(totalConsumedBags, 1),
          totalConsumedKg: roundTo(totalConsumedKg, 1),
          discrepancyBags,
          discrepancyKg,
          status:
            Math.abs(discrepancyBags) <= 2
              ? "balanced"
              : "discrepancy_detected",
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

  static async getPurchases(_req: AuthRequest, res: Response): Promise<void> {
    try {
      const purchases = await FeedPurchase.find().sort({ date: -1, createdAt: -1 });
      res.json({ success: true, data: purchases });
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
