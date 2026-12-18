import { Response } from "express";
import { Sale, BuyerPayment, Batch, DailyRecord } from "../models";
import { AuthRequest } from "../middleware/auth";
import {
  roundTo,
  calculateLiftingBirds,
  reconcileLiftingConsistency,
} from "@broiler/shared";
import { logAuditEvent } from "../services/auditService";
import { AlertService } from "../services/alertService";

/**
 * Keep Sale.amountPaid / balanceAmount in sync with Buyer Khata payments.
 * Payments linked to a saleId apply first; unallocated payments fill oldest open sales (FIFO).
 */
/** Re-number lots chronologically within each batch when duplicates exist. */
async function ensureUniqueLotNumbers(sales: any[]): Promise<void> {
  const batchIds = Array.from(
    new Set(
      sales
        .map((s) =>
          String(s.batchId?._id || s.batchId?.id || s.batchId || ""),
        )
        .filter(Boolean),
    ),
  );
  if (!batchIds.length) return;

  for (const bid of batchIds) {
    const batchSales = (await Sale.find({ batchId: bid })) as any[];
    if (batchSales.length < 2) continue;

    const lots = batchSales.map((s) => Number(s.lotNumber) || 1);
    const hasDup = lots.length !== new Set(lots).size;
    if (!hasDup) continue;

    const ordered = [...batchSales].sort((a, b) => {
      const d = String(a.date || "").localeCompare(String(b.date || ""));
      if (d !== 0) return d;
      return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
    });

    for (let i = 0; i < ordered.length; i++) {
      const next = i + 1;
      if (Number(ordered[i].lotNumber) !== next) {
        ordered[i].lotNumber = next;
        await ordered[i].save();
      }
    }
  }
}

export async function recalculateBuyerSaleBalances(
  buyerName: string,
): Promise<void> {
  const name = String(buyerName || "").trim();
  if (!name) return;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const nameRe = new RegExp(`^${escaped}$`, "i");

  const sales = (await Sale.find({ buyerName: nameRe }).sort({
    date: 1,
    createdAt: 1,
  })) as any[];
  if (!sales.length) return;

  const payments = (await BuyerPayment.find({ buyerName: nameRe })) as any[];
  const paidBySale = new Map<string, number>();
  let unallocated = 0;

  for (const p of payments) {
    const amt = Number(p.amount) || 0;
    if (!amt) continue;
    const sid = p.saleId ? String(p.saleId._id || p.saleId.id || p.saleId) : "";
    if (sid) {
      paidBySale.set(sid, (paidBySale.get(sid) || 0) + amt);
    } else {
      unallocated += amt;
    }
  }

  for (const sale of sales) {
    const sid = String(sale._id || sale.id);
    let paid = paidBySale.get(sid) || 0;
    const total = Number(sale.totalAmount) || 0;
    const remaining = Math.max(0, total - paid);
    const take = Math.min(remaining, unallocated);
    paid += take;
    unallocated = roundTo(unallocated - take, 2);

    sale.amountPaid = roundTo(paid, 2);
    sale.balanceAmount = roundTo(Math.max(0, total - paid), 2);
    sale.paymentStatus =
      sale.balanceAmount === 0
        ? "paid"
        : paid > 0
          ? "partial"
          : "pending";
    await sale.save();
  }
}

export class SaleController {
  static async getSales(req: AuthRequest, res: Response): Promise<void> {
    try {
      const query: any = {};
      if (req.query.batchId) query.batchId = req.query.batchId;
      if (req.query.shedId) query.shedId = req.query.shedId;
      if (req.query.buyerName) query.buyerName = req.query.buyerName;

      let sales = await Sale.find(query)
        .populate("batchId", "batchNumber")
        .populate("shedId", "name shedNumber")
        .populate("createdBy", "name username")
        .sort({ date: -1 });

      // Sync sale balances with Buyer Khata payments before returning
      const buyerNames = Array.from(
        new Set(
          (sales as any[])
            .map((s) => String(s.buyerName || "").trim())
            .filter(Boolean),
        ),
      );
      if (buyerNames.length) {
        await Promise.all(buyerNames.map((n) => recalculateBuyerSaleBalances(n)));
      }

      // Fix duplicate Lot #1 left by older Khata/Sales creates
      await ensureUniqueLotNumbers(sales as any[]);

      sales = await Sale.find(query)
        .populate("batchId", "batchNumber")
        .populate("shedId", "name shedNumber")
        .populate("createdBy", "name username")
        .sort({ date: -1 });

      res.json({ success: true, data: sales });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async createSale(req: AuthRequest, res: Response): Promise<void> {
    try {
      const {
        batchId,
        shedId,
        lotNumber: rawLotNumber,
        buyerName,
        buyerPhone,
        date,
        totalLiveWeightKg,
        averageWeightKg: inputAvgWeight,
        birdsSold: inputBirdsSold,
        isManualBirdCountOverride = false,
        overrideReason,
        ratePerKg,
        extraAmount: rawExtraAmount = 0,
        extraDescription = "",
        amountPaid = 0,
        vehicleNo,
        notes,
      } = req.body;

      const batch = await Batch.findById(batchId);
      if (!batch) {
        res.status(404).json({ success: false, error: "Batch not found" });
        return;
      }

      // Next lot # for this flock (Khata / Sales entries that omit lotNumber)
      const existingLots = (await Sale.find({ batchId })) as any[];
      const maxLot = existingLots.reduce(
        (m, s) => Math.max(m, Number(s.lotNumber) || 0),
        0,
      );
      const requestedLot = Number(rawLotNumber);
      const lotNumber =
        requestedLot > 0 && !existingLots.some((s) => Number(s.lotNumber) === requestedLot)
          ? requestedLot
          : maxLot + 1;

      let birdsSold = 0;
      let averageWeightKg = 0;
      let isOverridden = Boolean(isManualBirdCountOverride);
      let finalOverrideReason = overrideReason;

      if (inputAvgWeight && inputAvgWeight > 0) {
        averageWeightKg = Number(inputAvgWeight);
        const liftingCalc = calculateLiftingBirds(
          totalLiveWeightKg,
          averageWeightKg,
          isManualBirdCountOverride ? inputBirdsSold : undefined,
          overrideReason,
        );
        birdsSold = liftingCalc.birds;
        isOverridden = liftingCalc.isOverridden;
        finalOverrideReason = liftingCalc.overrideReason;
      } else if (inputBirdsSold && inputBirdsSold > 0) {
        birdsSold = Number(inputBirdsSold);
        averageWeightKg = roundTo(totalLiveWeightKg / birdsSold, 3);
      } else {
        res.status(400).json({
          success: false,
          error: "Either average weight (kg) or birds sold count is required",
        });
        return;
      }

      const extraAmount = Math.max(0, Number(rawExtraAmount) || 0);
      const extraDesc = String(extraDescription || "").trim();
      const liftingAmount = roundTo(totalLiveWeightKg * ratePerKg, 2);
      const totalAmount = roundTo(liftingAmount + extraAmount, 2);
      const balanceAmount = roundTo(Math.max(0, totalAmount - amountPaid), 2);

      let paymentStatus: "paid" | "partial" | "pending" = "pending";
      if (balanceAmount === 0) {
        paymentStatus = "paid";
      } else if (amountPaid > 0) {
        paymentStatus = "partial";
      }

      const noteParts = [
        String(notes || "").trim(),
        extraAmount > 0
          ? `Extra: ${extraDesc || "Medicine/other"} (Rs ${extraAmount.toLocaleString("en-PK")})`
          : "",
      ].filter(Boolean);

      const sale = await Sale.create({
        batchId,
        shedId,
        lotNumber,
        buyerName: buyerName.trim(),
        buyerPhone,
        date,
        birdsSold,
        isManualBirdCountOverride: isOverridden,
        overrideReason: finalOverrideReason || "",
        totalLiveWeightKg,
        averageWeightKg,
        ratePerKg,
        extraAmount,
        extraDescription: extraDesc,
        totalAmount,
        amountPaid,
        balanceAmount,
        paymentStatus,
        vehicleNo,
        notes: noteParts.join(" · "),
        createdBy: req.user!._id,
      });

      // If initial payment was made, log a BuyerPayment
      if (amountPaid > 0) {
        await BuyerPayment.create({
          buyerName: buyerName.trim(),
          buyerPhone,
          saleId: sale._id,
          date,
          amount: amountPaid,
          paymentMethod: "cash",
          notes: `Down payment for Lifting Lot #${lotNumber}`,
          receivedBy: req.user!._id,
        });
      }

      // Apply any unallocated Khata payments to this buyer’s open sales
      await recalculateBuyerSaleBalances(buyerName.trim());
      const syncedSale = (await Sale.findById(sale._id)) || sale;

      await logAuditEvent({
        entityType: "Sale",
        entityId: sale._id.toString(),
        action: "CREATE",
        performedBy: req.user!._id,
        newState: syncedSale.toObject ? syncedSale.toObject() : syncedSale,
      });

      AlertService.runAlertSweep().catch((e) => {
        if (process.env.NODE_ENV !== "test")
          console.error("Alert sweep error", e);
      });

      res.status(201).json({ success: true, data: syncedSale });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getLiftingConsistency(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const batchId = req.params.batchId || req.params.id;
      const batch = await Batch.findById(batchId);
      if (!batch) {
        res.status(404).json({ success: false, error: "Batch not found" });
        return;
      }

      const dailyRecords = await DailyRecord.find({ batchId });
      const totalMortality = dailyRecords.reduce(
        (sum, r) => sum + (r.mortality24h || r.mortalityCount || 0),
        0,
      );
      const totalCulls = dailyRecords.reduce(
        (sum, r) => sum + (r.culls || 0),
        0,
      );

      const sales = await Sale.find({ batchId });
      const totalLifted = sales.reduce((sum, s) => sum + (s.birdsSold || 0), 0);
      const totalWeightSoldKg = roundTo(
        sales.reduce((sum, s) => sum + s.totalLiveWeightKg, 0),
        2,
      );

      const latestRecord = await DailyRecord.findOne({ batchId }).sort({
        date: -1,
      });
      // Same formula everywhere: placed - mortality - lifted,
      // culls not deducted. Stored closingBirds may predate the rule.
      void totalCulls;
      void latestRecord;
      const reportedRemaining = Math.max(
        0,
        batch.chicksPlaced - totalMortality - totalLifted,
      );

      const reconciliation = reconcileLiftingConsistency(
        batch.chicksPlaced,
        totalMortality,
        totalLifted,
        reportedRemaining,
        10,
      );

      res.json({
        success: true,
        data: {
          batchNumber: batch.batchNumber,
          chicksPlaced: batch.chicksPlaced,
          totalMortality,
          totalCulls,
          totalLifted,
          totalWeightSoldKg,
          reportedRemaining,
          lotsCount: sales.length,
          ...reconciliation,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async recordBuyerPayment(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const {
        buyerName,
        buyerPhone,
        saleId,
        date,
        amount,
        paymentMethod = "cash",
        receiptNo,
        notes,
      } = req.body;

      const payment = await BuyerPayment.create({
        buyerName: buyerName.trim(),
        buyerPhone,
        saleId,
        date,
        amount,
        paymentMethod,
        receiptNo,
        notes,
        receivedBy: req.user!._id,
      });

      // Always rebuild sale balances from full payment ledger (Khata + Sales stay in sync)
      await recalculateBuyerSaleBalances(buyerName.trim());

      await logAuditEvent({
        entityType: "BuyerPayment",
        entityId: payment._id.toString(),
        action: "CREATE",
        performedBy: req.user!._id,
        newState: payment.toObject(),
      });

      AlertService.runAlertSweep().catch((e) => console.error(e));

      res.status(201).json({ success: true, data: payment });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async getBuyerLedger(req: AuthRequest, res: Response): Promise<void> {
    try {
      const buyerName = req.params.buyerName;
      const sales = await Sale.find({
        buyerName: new RegExp(`^${buyerName}$`, "i"),
      }).sort({ date: -1 });
      const payments = await BuyerPayment.find({
        buyerName: new RegExp(`^${buyerName}$`, "i"),
      }).sort({ date: -1 });

      const totalBilled = sales.reduce((sum, s) => sum + s.totalAmount, 0);
      const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0);
      const balance = roundTo(totalBilled - totalPaid, 2);

      res.json({
        success: true,
        data: {
          buyerName,
          totalBilled: roundTo(totalBilled, 2),
          totalPaid: roundTo(totalPaid, 2),
          balance,
          sales,
          payments,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async updateSale(req: AuthRequest, res: Response): Promise<void> {
    try {
      const sale = await Sale.findById(req.params.id);
      if (!sale) {
        res.status(404).json({ success: false, error: "Sale not found" });
        return;
      }

      const prevState = sale.toObject();
      const {
        batchId,
        shedId,
        buyerName,
        date,
        totalLiveWeightKg,
        ratePerKg,
        averageWeightKg,
        birdsSold,
        isManualBirdCountOverride,
        extraAmount: rawExtraAmount,
        extraDescription,
        notes,
      } = req.body;

      if (batchId !== undefined) sale.batchId = batchId;
      if (shedId !== undefined) sale.shedId = shedId;
      if (buyerName !== undefined && String(buyerName).trim()) {
        sale.buyerName = String(buyerName).trim();
      }
      if (date !== undefined) sale.date = date;
      if (notes !== undefined) sale.notes = notes;

      if (totalLiveWeightKg !== undefined) {
        const w = Number(totalLiveWeightKg);
        if (!w || w <= 0) {
          res.status(400).json({ success: false, error: "Invalid weight" });
          return;
        }
        sale.totalLiveWeightKg = w;
      }

      if (averageWeightKg !== undefined && Number(averageWeightKg) > 0) {
        sale.averageWeightKg = Number(averageWeightKg);
      }
      if (birdsSold !== undefined && Number(birdsSold) > 0) {
        sale.birdsSold = Math.round(Number(birdsSold));
        if (isManualBirdCountOverride !== undefined) {
          (sale as any).isManualBirdCountOverride = Boolean(
            isManualBirdCountOverride,
          );
        }
      } else if (
        sale.totalLiveWeightKg &&
        sale.averageWeightKg &&
        sale.averageWeightKg > 0
      ) {
        sale.birdsSold = Math.max(
          1,
          Math.round(sale.totalLiveWeightKg / sale.averageWeightKg),
        );
      }

      if (ratePerKg !== undefined) {
        const r = Number(ratePerKg);
        if (!r || r <= 0) {
          res.status(400).json({ success: false, error: "Invalid rate" });
          return;
        }
        sale.ratePerKg = r;
      }

      if (rawExtraAmount !== undefined) {
        (sale as any).extraAmount = Math.max(0, Number(rawExtraAmount) || 0);
      }
      if (extraDescription !== undefined) {
        (sale as any).extraDescription = String(extraDescription || "").trim();
      }

      const extraAmt = Math.max(0, Number((sale as any).extraAmount) || 0);
      const liftingAmount = roundTo(
        sale.totalLiveWeightKg * sale.ratePerKg,
        2,
      );
      sale.totalAmount = roundTo(liftingAmount + extraAmt, 2);
      sale.balanceAmount = roundTo(
        Math.max(0, sale.totalAmount - (sale.amountPaid || 0)),
        2,
      );
      if (sale.balanceAmount === 0) {
        sale.paymentStatus = "paid";
      } else if ((sale.amountPaid || 0) > 0) {
        sale.paymentStatus = "partial";
      } else {
        sale.paymentStatus = "pending";
      }

      await sale.save();
      await recalculateBuyerSaleBalances(String(sale.buyerName || ""));
      const syncedSale =
        (await Sale.findById(sale._id || sale.id)) || sale;

      logAuditEvent({
        entityType: "Sale",
        entityId: String(sale._id || sale.id),
        action: "UPDATE",
        performedBy: req.user!._id,
        previousState: prevState,
        newState: syncedSale.toObject ? syncedSale.toObject() : syncedSale,
      });

      res.json({ success: true, data: syncedSale });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async deleteSale(req: AuthRequest, res: Response): Promise<void> {
    try {
      const sale = await Sale.findByIdAndDelete(req.params.id);
      if (!sale) {
        res.status(404).json({ success: false, error: "Sale not found" });
        return;
      }

      logAuditEvent({
        entityType: "Sale",
        entityId: String(sale._id || sale.id),
        action: "DELETE",
        performedBy: req.user!._id,
        previousState: sale.toObject ? sale.toObject() : sale,
      });

      res.json({ success: true, message: "Sale deleted" });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async updateBuyerPayment(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const payment = await BuyerPayment.findById(req.params.id);
      if (!payment) {
        res.status(404).json({ success: false, error: "Payment not found" });
        return;
      }

      const prevState = payment.toObject();
      const { date, amount, paymentMethod, notes } = req.body;

      if (date !== undefined) payment.date = date;
      if (paymentMethod !== undefined) payment.paymentMethod = paymentMethod;
      if (notes !== undefined) payment.notes = notes;
      if (amount !== undefined) {
        const amt = Number(amount);
        if (!amt || amt <= 0) {
          res.status(400).json({ success: false, error: "Invalid amount" });
          return;
        }
        payment.amount = amt;
      }

      await payment.save();
      await recalculateBuyerSaleBalances(String(payment.buyerName || ""));

      logAuditEvent({
        entityType: "BuyerPayment",
        entityId: String(payment._id || payment.id),
        action: "UPDATE",
        performedBy: req.user!._id,
        previousState: prevState,
        newState: payment.toObject(),
      });

      res.json({ success: true, data: payment });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async deleteBuyerPayment(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const payment = await BuyerPayment.findByIdAndDelete(req.params.id);
      if (!payment) {
        res.status(404).json({ success: false, error: "Payment not found" });
        return;
      }

      await recalculateBuyerSaleBalances(String(payment.buyerName || ""));

      logAuditEvent({
        entityType: "BuyerPayment",
        entityId: String(payment._id || payment.id),
        action: "DELETE",
        performedBy: req.user!._id,
        previousState: payment.toObject ? payment.toObject() : payment,
      });

      res.json({ success: true, message: "Payment deleted" });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
}
