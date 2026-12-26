import {
  Alert,
  Batch,
  DailyRecord,
  VaccinationTask,
  FeedStock,
  InventoryItem,
  Sale,
  FarmSettings,
} from "../models";
import {
  AlertType,
  AlertSeverity,
  farmTodayStr,
  summarizeFlock,
  recordDateKey,
  recordMortality,
} from "@broiler/shared";
import { recomputeVaccinationDueDates } from "./vaccinationDueDates";

export class AlertService {
  /**
   * Helper to create an alert if an identical active (unresolved) alert does not already exist
   */
  static async raiseAlert(params: {
    type: AlertType;
    severity: AlertSeverity;
    title: string;
    message: string;
    shedId?: string;
    shedNumber?: number;
    batchId?: string;
    entityId?: string;
  }): Promise<void> {
    const existing = params.type === "missed_daily_entry"
      ? (await Alert.find({ type: params.type, isResolved: false })).find(
          (a: any) => {
            // Non-empty identity only: an alert with a blank id must
            // never match (and block) another shed's missing alert.
            const aBatch = String(a.batchId?.id || a.batchId?._id || a.batchId || "");
            const aShed = String(a.shedId?.id || a.shedId?._id || a.shedId || "");
            return (
              (!!aBatch && !!params.batchId && aBatch === String(params.batchId)) ||
              (!!aShed && !!params.shedId && aShed === String(params.shedId)) ||
              (a.shedNumber != null && params.shedNumber != null && Number(a.shedNumber) === Number(params.shedNumber))
            );
          },
        )
      : await Alert.findOne({
          type: params.type,
          ...(params.entityId
            ? { entityId: params.entityId }
            : { batchId: params.batchId, shedId: params.shedId }),
          isResolved: false,
        });

    if (existing) {
      existing.message = params.message;
      existing.severity = params.severity;
      await existing.save();
      return;
    }

    await Alert.create({
      ...params,
      isResolved: false,
      createdAt: new Date(),
    });
  }

  /**
   * Runs the complete alert audit sweep across all active flocks and farm assets
   */
  static async runAlertSweep(): Promise<void> {
    const settings = (await FarmSettings.findOne()) || {
      alertThresholds: {
        mortalitySpikePercentDaily: 1.0,
        mortalitySpikePercent3Day: 2.0,
        weeklyMortalityAlertPercent: 3.0,
        stockShortageAlert: true,
        missedShiftEntryAlert: true,
        lowFeedStockBags: 20,
        medicineExpiryWarningDays: 30,
        paymentOverdueDays: 14,
      },
    };
    const thresholds = {
      mortalitySpikePercentDaily: 1.0,
      weeklyMortalityAlertPercent: 3.0,
      stockShortageAlert: true,
      missedShiftEntryAlert: true,
      lowFeedStockBags: 20,
      medicineExpiryWarningDays: 30,
      paymentOverdueDays: 14,
      ...((settings as any).alertThresholds || {}),
    };
    const todayStr = farmTodayStr();

    // 1. Check Active Batches for Missed Entries, Spikes, Weekly Mortality & Stock Shortages
    const activeBatches = await Batch.find({ status: "active" }).populate(
      "shedId",
    );
    // Same record set + shared summary the dashboard uses for its
    // TODAY LOGGED badge. Exact batchId+date lookup missed rows
    // saved with a stale batch tag / other date format, so the
    // alert said "missing" while dashboard said logged.
    const allDailyRecords: any[] = await DailyRecord.find({});
    for (const batch of activeBatches) {
      const shed = batch.shedId as any;

      // Check today's daily record
      const shedIdStr = ((batch.shedId as any)?._id || (batch.shedId as any)?.id || batch.shedId || "").toString();
      const flockSummary = summarizeFlock(allDailyRecords, {
        batchId: String(batch._id || (batch as any).id),
        shedId: shedIdStr,
        placementDate: batch.placementDate,
        chicksPlaced: batch.chicksPlaced,
        todayStr,
      });
      const todayRecord = flockSummary.records.find(
        (r) => recordDateKey(r.date) === todayStr,
      );

      if (!todayRecord) {
        // One alert per shed/day: the daily-missing alert covers
        // the whole day, so clear any missed-shift alert for the
        // same flock instead of showing both.
        await Alert.updateMany(
          {
            type: "missed_shift_entry",
            isResolved: false,
            $or: [
              { batchId: batch._id },
              ...(shedIdStr ? [{ shedId: shedIdStr }] : []),
              ...(shed?.shedNumber != null ? [{ shedNumber: shed.shedNumber }] : []),
            ],
          },
          { isResolved: true, resolvedAt: new Date() },
        );
        // Raise warning if missed entry (every active flock,
        // including Day 1 sheds placed today)
        await this.raiseAlert({
          type: "missed_daily_entry",
          severity: "warning",
          title: `Daily Record Missing: Shed ${shed?.shedNumber || ""}`,
          message: `Shed ${shed?.shedNumber || ""} (${batch.batchNumber}) has not submitted today's daily log.`,
          shedId: shed?._id || (batch.shedId as any),
          shedNumber: shed?.shedNumber,
          batchId: batch._id as any,
        });
      } else {
        // Resolve missed entry alert if record was created
        await Alert.updateMany(
          {
            type: "missed_daily_entry",
            isResolved: false,
            $or: [
              { batchId: batch._id },
              ...(shedIdStr ? [{ shedId: shedIdStr }] : []),
              ...(shed?.shedNumber != null ? [{ shedNumber: shed.shedNumber }] : []),
            ],
          },
          { isResolved: true, resolvedAt: new Date() },
        );

        // A. Check Mortality Spike on today's record (default: 1.0% of live birds per 24h)
        const liveBirds = todayRecord.openingBirds || batch.chicksPlaced;
        const dailyMortalityPercent =
          (recordMortality(todayRecord) / liveBirds) * 100;
        const spikeThreshold = thresholds.mortalitySpikePercentDaily || 1.0;

        const currentShedId = ((batch.shedId as any)?._id || (batch.shedId as any)?.id || batch.shedId || "").toString();

        if (dailyMortalityPercent >= spikeThreshold) {
          await this.raiseAlert({
            type: "mortality_spike",
            severity: "critical",
            title: `Critical Mortality Spike: Shed ${shed?.shedNumber || ""}`,
            message: `Mortality in Shed ${shed?.shedNumber} reached ${recordMortality(todayRecord)} birds (${dailyMortalityPercent.toFixed(2)}%) today. Immediate veterinary inspection required.`,
            shedId: currentShedId,
            shedNumber: shed?.shedNumber,
            batchId: batch._id as any,
          });
        } else {
          await Alert.updateMany(
            { type: "mortality_spike", batchId: batch._id, isResolved: false },
            { isResolved: true, resolvedAt: new Date() },
          );
        }

        // B. Check Weekly Mortality Alert (cumulative in past 7 days)
        const past7Records = await DailyRecord.find({
          batchId: batch._id,
        })
          .sort({ date: -1 })
          .limit(7);

        const past7Mortality = past7Records.reduce(
          (sum, r) => sum + (r.mortalityCount || 0),
          0,
        );
        const weeklyMortPercent = (past7Mortality / batch.chicksPlaced) * 100;
        const weeklyThreshold = thresholds.weeklyMortalityAlertPercent || 3.0;

        if (weeklyMortPercent >= weeklyThreshold) {
          await this.raiseAlert({
            type: "weekly_mortality_alert",
            severity: "warning",
            title: `High Weekly Mortality Alert: Shed ${shed?.shedNumber || ""}`,
            message: `7-day mortality in Shed ${shed?.shedNumber} reached ${past7Mortality} birds (${weeklyMortPercent.toFixed(2)}%). Investigate flock health.`,
            shedId: currentShedId,
            shedNumber: shed?.shedNumber,
            batchId: batch._id as any,
          });
        }

        // C. Check Shortage-in-Stock Alert
        if (todayRecord.hasFeedStockShortage) {
          await this.raiseAlert({
            type: "feed_shortage_alert",
            severity: "critical",
            title: `Feed Stock Shortage: Shed ${shed?.shedNumber || ""}`,
            message: `Daily stock reconciliation flagged a shortage of ${Math.abs(todayRecord.feedStockDiscrepancyBags)} bags in Shed ${shed?.shedNumber}. Physical stock does not match calculated balance.`,
            shedId: currentShedId,
            shedNumber: shed?.shedNumber,
            batchId: batch._id as any,
          });
        }

        // D. Check Day or Night Entry Missing Alert
        // 0 bags in one shift is valid (e.g. Day 1 chicks eat very little),
        // so only alert when no feed was logged for the whole day.
        const totalShiftFeedBags =
          (Number(todayRecord.feedUsedDayShiftBags) || 0) +
          (Number(todayRecord.feedUsedNightShiftBags) || 0) +
          (Number(todayRecord.feedUsedBags) || 0);
        if (
          thresholds.missedShiftEntryAlert &&
          todayRecord.shift !== "full" &&
          totalShiftFeedBags <= 0
        ) {
          const missingShift =
            todayRecord.shift === "night" ? "Day" : "Night";
          await this.raiseAlert({
            type: "missed_shift_entry",
            severity: "warning",
            title: `Missed ${missingShift} Shift Entry: Shed ${shed?.shedNumber || ""}`,
            message: `Shed ${shed?.shedNumber} is missing ${missingShift} shift log entries. Complete both Day and Night shift records.`,
            shedId: currentShedId,
            shedNumber: shed?.shedNumber,
            batchId: batch._id as any,
          });
        } else {
          // Entry exists for today: clear any stale missed-shift alert
          await Alert.updateMany(
            {
              type: "missed_shift_entry",
              batchId: batch._id,
              isResolved: false,
            },
            { isResolved: true, resolvedAt: new Date() },
          );
        }

      }
    }

    // 2. Check Overdue & Due Vaccination Tasks. Repair stored
    // dueDates first: a task stored one day late would otherwise
    // miss its real due day entirely.
    await recomputeVaccinationDueDates({ status: "pending" });
    const pendingVaccines = await VaccinationTask.find({
      dueDate: { $lte: todayStr },
      status: "pending",
    }).populate("shedId");

    for (const task of pendingVaccines) {
      const isOverdue = task.dueDate < todayStr;
      const shed = task.shedId as any;
      await this.raiseAlert({
        type: isOverdue ? "vaccine_overdue" : "vaccine_due",
        severity: isOverdue ? "critical" : "warning",
        title: isOverdue
          ? `Vaccine Overdue: ${task.vaccineName}`
          : `Vaccine Due Today: ${task.vaccineName}`,
        message: `Shed ${shed?.shedNumber || ""} requires ${task.vaccineName} (${task.route}). Due: ${task.dueDate}.`,
        shedId: ((task.shedId as any)?._id || (task.shedId as any)?.id || task.shedId || "").toString(),
        shedNumber: shed?.shedNumber,
        batchId: task.batchId,
      });
    }

    // 3. Check Low Feed Stock (single stock: total bags vs farm threshold)
    const allFeedStocks = await FeedStock.find({});
    const totalFeedBags = allFeedStocks.reduce(
      (sum, f) => sum + (Number(f.currentBags) || 0),
      0,
    );
    const lowFeedThreshold = Number(thresholds.lowFeedStockBags) || 20;
    if (totalFeedBags <= lowFeedThreshold) {
      await this.raiseAlert({
        type: "low_feed_stock",
        severity: totalFeedBags <= 5 ? "critical" : "warning",
        title: `Low Feed Stock`,
        message: `Feed stock is down to ${totalFeedBags} bags (Warning level: ${lowFeedThreshold} bags). Order fresh shipment.`,
        entityId: "feed-stock",
      });
    } else {
      await Alert.updateMany(
        { type: "low_feed_stock", isResolved: false },
        { isResolved: true, resolvedAt: new Date() },
      );
    }

    // 4. Check Medicine Expiry
    const expiryCutoff = new Date();
    expiryCutoff.setDate(
      expiryCutoff.getDate() + thresholds.medicineExpiryWarningDays,
    );
    const expiryCutoffStr = expiryCutoff.toISOString().split("T")[0];

    const expiringMeds = await InventoryItem.find({
      category: "medicine",
      expiryDate: { $ne: null, $lte: expiryCutoffStr },
    });
    const activeMedIds = new Set<string>();
    for (const med of expiringMeds) {
      if ((Number(med.quantity) || 0) <= 0) continue;
      activeMedIds.add(String((med as any)._id || (med as any).id));
      const isExpired = med.expiryDate! < todayStr;
      await this.raiseAlert({
        type: "medicine_near_expiry",
        severity: isExpired ? "critical" : "warning",
        title: isExpired
          ? `Medicine Expired: ${med.name}`
          : `Medicine Near Expiry: ${med.name}`,
        message: `${med.name} (${med.quantity} ${med.unit}) ${isExpired ? "has expired" : "expires"} on ${med.expiryDate}. Safe disposal or prompt usage required.`,
        entityId: String((med as any)._id || (med as any).id),
      });
    }
    for (const stale of await Alert.find({ type: "medicine_near_expiry", isResolved: false })) {
      if (!activeMedIds.has(String((stale as any).entityId || ""))) {
        stale.isResolved = true; stale.resolvedAt = new Date(); await stale.save();
      }
    }

    // 5. Check Overdue Buyer Receivables
    const overdueCutoff = new Date();
    overdueCutoff.setDate(
      overdueCutoff.getDate() - thresholds.paymentOverdueDays,
    );
    const overdueCutoffStr = overdueCutoff.toISOString().split("T")[0];

    const overdueSales = await Sale.find({
      paymentStatus: { $ne: "paid" },
      date: { $lte: overdueCutoffStr },
    });
    const activeSaleIds = new Set<string>();
    for (const sale of overdueSales) {
      if ((Number(sale.balanceAmount) || 0) <= 0) continue;
      activeSaleIds.add(String((sale as any)._id || (sale as any).id));
      await this.raiseAlert({
        type: "pending_payment",
        severity: "warning",
        title: `Payment Overdue: ${sale.buyerName}`,
        message: `${sale.buyerName} has an outstanding balance of PKR ${sale.balanceAmount.toLocaleString()} for sale on ${sale.date}.`,
        batchId: sale.batchId,
        entityId: String((sale as any)._id || (sale as any).id),
      });
    }
    for (const stale of await Alert.find({ type: "pending_payment", isResolved: false })) {
      if (!activeSaleIds.has(String((stale as any).entityId || ""))) {
        stale.isResolved = true; stale.resolvedAt = new Date(); await stale.save();
      }
    }
  }
}
