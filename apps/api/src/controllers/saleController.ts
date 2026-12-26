import { Response } from "express";
import { Sale, BuyerPayment, Batch, DailyRecord } from "../models";
import { AuthRequest } from "../middleware/auth";
import {
  roundTo,
  calculateLiftingBirds,
  reconcileLiftingConsistency,
  calculateBirdsRemaining,
  recordMortality,
} from "@broiler/shared";
import { logAuditEvent } from "../services/auditService";
import {
  buyerBalanceDue,
  ensureBuyer,
  listBuyerBalances,
  normalizeBuyerName,
} from "../services/buyerService";
import { AlertService } from "../services/alertService";

/** Deterministic row id from a client idempotency key. */
function deterministicId(prefix: string, clientMutationId: any): string {
  const clean = String(clientMutationId || "")
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, "_")
    .slice(0, 120);
  return clean ? `${prefix}_${clean}` : "";
}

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

      // Read-only: balances/lot numbers are maintained on sale
      // create/payment/delete. Recalculating + saving on every GET
      // made this endpoint take seconds.
      const sales = await Sale.find(query)
        .populate("batchId", "batchNumber")
        .populate("shedId", "name shedNumber")
        .populate("createdBy", "name username")
        .sort({ date: -1 });

      // Orphan lots (flock/khata entry gone) must never list here while
      // dashboard/reports already exclude them. A sale whose batch no
      // longer exists is an orphan; closed-flock sales keep their batch
      // record, so legitimate history still shows.
      const batches = (await Batch.find({})) as any[];
      const batchIds = new Set(
        batches.map((b) => String(b._id || b.id)).filter(Boolean),
      );
      const visible = (sales as any[]).filter((s) => {
        const bid = String(
          s.batchId?._id || s.batchId?.id || s.batchId || "",
        );
        return bid !== "" && batchIds.has(bid);
      });

      res.json({ success: true, data: visible });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  /** POST /sales/buyers — create (or return) a buyer master row. */
  static async createBuyer(req: AuthRequest, res: Response): Promise<void> {
    try {
      const buyerName = String(req.body?.buyerName || "").trim();
      const buyerPhone = String(req.body?.buyerPhone || "").trim();
      if (buyerName.length < 2) {
        res
          .status(400)
          .json({ success: false, error: "Buyer name is required" });
        return;
      }
      const { buyer, created } = await ensureBuyer(
        buyerName,
        buyerPhone,
        req.user?._id,
      );
      const { buyers } = await listBuyerBalances();
      const key = normalizeBuyerName(buyerName);
      const row =
        buyers.find((b) => normalizeBuyerName(b.buyerName) === key) || {
          id: String(buyer?._id || buyer?.id || ""),
          buyerName: buyer?.buyerName || buyerName,
          buyerPhone: buyer?.buyerPhone || buyerPhone,
          totalBilled: 0,
          totalPaid: 0,
          balanceDue: 0,
          balance: 0,
          owedToFarm: 0,
          lotsCount: 0,
        };
      res.status(created ? 201 : 200).json({
        success: true,
        data: { ...row, created },
        created,
      });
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
        clientMutationId,
      } = req.body;

      // Idempotent retry: same clientMutationId returns the sale
      // already created instead of a duplicate lot.
      const saleId = deterministicId("sale", clientMutationId);
      if (saleId) {
        const existing = await Sale.findById(saleId).catch(() => null);
        if (existing) {
          res.json({ success: true, data: existing, created: false });
          return;
        }
      }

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
      const paidAmount = roundTo(Number(amountPaid) || 0, 2);
      if (paidAmount < 0 || paidAmount > totalAmount) {
        res.status(400).json({
          success: false,
          error: `Amount paid Rs. ${paidAmount.toLocaleString("en-PK")} sale total Rs. ${totalAmount.toLocaleString("en-PK")} se zyada hai`,
          data: { totalAmount, amountPaid: paidAmount },
        });
        return;
      }
      const balanceAmount = roundTo(Math.max(0, totalAmount - paidAmount), 2);
      await ensureBuyer(buyerName, buyerPhone, req.user?._id);

      let paymentStatus: "paid" | "partial" | "pending" = "pending";
      if (balanceAmount === 0) {
        paymentStatus = "paid";
      } else if (paidAmount > 0) {
        paymentStatus = "partial";
      }

      const noteParts = [
        String(notes || "").trim(),
        extraAmount > 0
          ? `Extra: ${extraDesc || "Medicine/other"} (Rs ${extraAmount.toLocaleString("en-PK")})`
          : "",
      ].filter(Boolean);

      const sale = await Sale.create({
        ...(saleId ? { id: saleId } : {}),
        ...(clientMutationId ? { clientMutationId } : {}),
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
        amountPaid: paidAmount,
        balanceAmount,
        paymentStatus,
        vehicleNo,
        notes: noteParts.join(" · "),
        createdBy: req.user!._id,
      });

      // If initial payment was made, log a BuyerPayment
      if (paidAmount > 0) {
        const downPaymentId = deterministicId("pay_down", clientMutationId);
        const existingDown = downPaymentId
          ? await BuyerPayment.findById(downPaymentId).catch(() => null)
          : null;
        if (!existingDown) {
          await BuyerPayment.create({
            ...(downPaymentId ? { id: downPaymentId } : {}),
            ...(clientMutationId ? { clientMutationId } : {}),
            buyerName: buyerName.trim(),
            buyerPhone,
            saleId: sale._id,
            date,
            amount: paidAmount,
            paymentMethod: "cash",
            notes: `Down payment for Lifting Lot #${lotNumber}`,
            receivedBy: req.user!._id,
          });
        }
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

      const [dailyRecords, sales] = await Promise.all([
        DailyRecord.find({ batchId }),
        Sale.find({ batchId }),
      ]);
      const totalMortality = dailyRecords.reduce(
        (sum, r) => sum + recordMortality(r),
        0,
      );
      const totalCulls = dailyRecords.reduce(
        (sum, r) => sum + (r.culls || 0),
        0,
      );

      const totalLifted = sales.reduce((sum, s) => sum + (s.birdsSold || 0), 0);
      const totalWeightSoldKg = roundTo(
        sales.reduce((sum, s) => sum + s.totalLiveWeightKg, 0),
        2,
      );

      // Same formula everywhere: placed - mortality - lifted,
      // culls not deducted. Stored closingBirds may predate the rule.
      void totalCulls;
      const reportedRemaining = calculateBirdsRemaining(
        batch.chicksPlaced,
        totalMortality,
        totalCulls,
        totalLifted,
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
        clientMutationId,
      } = req.body;

      // Idempotent retry: same clientMutationId returns the
      // payment already recorded instead of double-counting cash.
      const paymentId = deterministicId("pay", clientMutationId);
      if (paymentId) {
        const existing = await BuyerPayment.findById(paymentId).catch(
          () => null,
        );
        if (existing) {
          res.json({ success: true, data: existing, created: false });
          return;
        }
      }

      const cleanName = String(buyerName || "").trim();
      const payAmount = roundTo(Number(amount) || 0, 2);
      if (!cleanName || payAmount <= 0) {
        res.status(400).json({
          success: false,
          error: "Buyer name and a positive payment amount are required",
        });
        return;
      }
      await ensureBuyer(cleanName, buyerPhone, req.user?._id);

      if (saleId) {
        const linkedSale: any = await Sale.findById(saleId).catch(
          () => null,
        );
        if (!linkedSale) {
          res
            .status(400)
            .json({ success: false, error: "Sale / lot not found" });
          return;
        }
        if (
          normalizeBuyerName(linkedSale.buyerName) !==
          normalizeBuyerName(cleanName)
        ) {
          res.status(400).json({
            success: false,
            error: "Ye lot is buyer ka nahi hai — payment sahi buyer ke naam par karein",
          });
          return;
        }
      }

      // Never take more than the buyer owes: an overpayment would
      // push the khata negative and hide a data-entry mistake.
      const balanceDue = await buyerBalanceDue(cleanName);
      if (payAmount > balanceDue) {
        res.status(400).json({
          success: false,
          error: `Payment Rs. ${payAmount.toLocaleString("en-PK")} buyer ke balance due Rs. ${balanceDue.toLocaleString("en-PK")} se zyada hai`,
          data: { balanceDue },
          balanceDue,
        });
        return;
      }

      const payment = await BuyerPayment.create({
        ...(paymentId ? { id: paymentId } : {}),
        ...(clientMutationId ? { clientMutationId } : {}),
        buyerName: cleanName,
        buyerPhone,
        saleId,
        date,
        amount: payAmount,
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
        buyerPhone,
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
      if (buyerPhone !== undefined) {
        sale.buyerPhone = String(buyerPhone || "").trim();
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
      const newTotalAmount = roundTo(liftingAmount + extraAmt, 2);
      // The buyer has already paid against this lot: shrinking the
      // total below the paid amount (or sending amountPaid above
      // the total) would corrupt the khata — reject, save nothing.
      const alreadyPaid = roundTo(Number(sale.amountPaid) || 0, 2);
      const requestedPaid =
        req.body.amountPaid !== undefined
          ? roundTo(Number(req.body.amountPaid) || 0, 2)
          : null;
      if (
        alreadyPaid > newTotalAmount ||
        (requestedPaid !== null &&
          (requestedPaid < 0 || requestedPaid > newTotalAmount))
      ) {
        res.status(400).json({
          success: false,
          error: `Sale total Rs. ${newTotalAmount.toLocaleString("en-PK")} already paid Rs. ${alreadyPaid.toLocaleString("en-PK")} se kam nahi ho sakta`,
          data: { totalAmount: newTotalAmount, amountPaid: alreadyPaid },
        });
        return;
      }
      sale.totalAmount = newTotalAmount;
      await ensureBuyer(
        String(sale.buyerName || ""),
        sale.buyerPhone,
        req.user?._id,
      );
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
      if (
        prevState.buyerName &&
        normalizeBuyerName(prevState.buyerName) !==
          normalizeBuyerName(sale.buyerName)
      ) {
        await recalculateBuyerSaleBalances(String(prevState.buyerName));
      }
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
      const target: any = await Sale.findById(req.params.id);
      if (!target) {
        res.status(404).json({ success: false, error: "Sale not found" });
        return;
      }

      // Cascade: deleting a Buyer Khata sale row must remove the linked
      // catching lot everywhere. The khata row and the Sales lot are the
      // same Sale record, but duplicate copies of the same lot (same
      // flock + lot # + buyer + weight + amount + date) have survived a
      // khata delete before and kept listing on Sales & Buyers while
      // dashboard/reports were already correct. Remove those copies too.
      const idOf = (v: any) =>
        String(v?._id || v?.id || v || "");
      const all = (await Sale.find({})) as any[];
      const linked = all.filter(
        (s) =>
          idOf(s) === idOf(target) ||
          (idOf(s.batchId) === idOf(target.batchId) &&
            Number(s.lotNumber || 0) === Number(target.lotNumber || 0) &&
            String(s.buyerName || "").trim().toLowerCase() ===
              String(target.buyerName || "").trim().toLowerCase() &&
            Number(s.totalLiveWeightKg || 0) ===
              Number(target.totalLiveWeightKg || 0) &&
            Number(s.totalAmount || 0) === Number(target.totalAmount || 0) &&
            String(s.date || "") === String(target.date || "")),
      );

      const deletedIds: string[] = [];
      for (const s of linked) {
        const gone = await Sale.findByIdAndDelete(idOf(s));
        if (gone) deletedIds.push(idOf(s));
      }

      // Payments are the buyer's money record: NEVER delete them with a
      // sale (e.g. the Rs 6,000,000 payment row stays in khata). Only
      // unlink them from the deleted lot so balances recompute cleanly.
      let paymentsPreserved = 0;
      for (const sid of deletedIds) {
        const pays = (await BuyerPayment.find({ saleId: sid })) as any[];
        for (const p of pays) {
          p.saleId = undefined;
          if (p.save) await p.save();
          paymentsPreserved += 1;
        }
      }
      await recalculateBuyerSaleBalances(String(target.buyerName || ""));

      logAuditEvent({
        entityType: "Sale",
        entityId: String(target._id || target.id),
        action: "DELETE",
        performedBy: req.user!._id,
        previousState: target.toObject ? target.toObject() : target,
      });

      // `data` must be present: the app cache invalidates /api/sales on
      // mutation success, and a data-less response left the deleted lot
      // in the persistent cache, resurrecting it on Sales & Buyers.
      res.json({
        success: true,
        message: "Sale deleted",
        data: { id: idOf(target), deletedIds, paymentsPreserved },
      });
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

      res.json({
        success: true,
        message: "Payment deleted",
        data: { id: String(payment._id || payment.id) },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
}
