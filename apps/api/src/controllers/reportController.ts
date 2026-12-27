import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import {
  ReportService,
  ReportNotFoundError,
  recordFeedBags,
} from "../services/reportService";
import { recordMortality } from "../utils/flockRecords";
import { farmTodayStr } from "@broiler/shared";

/** CSV filename: report + flock/entity + farm date, never generic. */
function csvFilename(base: string, entity?: string): string {
  const safe = String(entity || "")
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base}${safe ? `-${safe}` : ""}-${farmTodayStr()}.csv`;
}

/** Invalid/unknown batch id is a 404 JSON, never a 500. */
function sendReportError(res: Response, err: any): void {
  const status =
    err instanceof ReportNotFoundError ||
    err?.statusCode === 404 ||
    err?.message === "Batch not found"
      ? 404
      : 500;
  res.status(status).json({
    success: false,
    error: status === 404 ? "Batch not found" : err?.message || "Report failed",
  });
}

export class ReportController {
  static async getBatchReport(req: AuthRequest, res: Response): Promise<void> {
    try {
      const data = await ReportService.getBatchReport(req.params.id);
      res.json({ success: true, data });
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async getWeeklySummary(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const data = await ReportService.getWeeklySummaryReport(
        req.params.batchId || req.params.id,
      );
      res.json({ success: true, data });
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async getDailyRegister(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const batchId = req.params.batchId || req.params.id;
      const data = await ReportService.getDailyRegisterReport(batchId);
      res.json({ success: true, data });
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async exportDailyRegisterCSV(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const batchId = req.params.batchId || req.params.id;
      const csv = await ReportService.exportDailyRegisterCSV(batchId);
      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${csvFilename("daily-register", batchId)}"`,
      );
      res.send(csv);
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async exportWeeklySummaryCSV(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const batchId = req.params.batchId || req.params.id;
      const csv = await ReportService.exportWeeklySummaryCSV(batchId);
      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${csvFilename("weekly-summary", batchId)}"`,
      );
      res.send(csv);
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async exportDailyRegisterHTML(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const batchId = req.params.batchId || req.params.id;
      const html = await ReportService.generateDailyRegisterHTML(batchId);
      res.setHeader("Content-Type", "text/html");
      res.send(html);
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async exportWeeklySummaryHTML(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const batchId = req.params.batchId || req.params.id;
      const html = await ReportService.generateWeeklySummaryHTML(batchId);
      res.setHeader("Content-Type", "text/html");
      res.send(html);
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async getFeedPartyLedger(
    _req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const data = await ReportService.getFeedPartyLedgerReport();
      res.json({ success: true, data });
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async getBatchCSV(req: AuthRequest, res: Response): Promise<void> {
    try {
      const data = await ReportService.getBatchReport(req.params.id);
      // Rows are already strict flock scope from getBatchReport.
      // A flock with no daily rows (e.g. closed P&L) still gets a
      // header + summary row — never an empty/0-byte CSV.
      const rows = data.dailyRecords.length
        ? data.dailyRecords.map((r: any) => ({
            Date: r.date,
            AgeInDays: r.ageInDays ?? r.dayNumber ?? "",
            Mortality: recordMortality(r),
            Cause: r.mortalityCause || r.deathReason || "",
            Culls: r.culls ?? 0,
            FeedBags: recordFeedBags(r),
            FeedKg: r.feedUsedKg ?? recordFeedBags(r) * 50,
            FeedType: r.feedType || "feed",
            Litter: r.litterCondition || "",
          }))
        : [
            {
              Date: data.batch.placementDate || "",
              AgeInDays: "",
              Mortality: data.metrics.totalMortality,
              Cause: "",
              Culls: data.metrics.totalCulls,
              FeedBags: data.metrics.totalFeedBags,
              FeedKg: data.metrics.totalFeedKg,
              FeedType: "feed",
              Litter: "",
            },
          ];

      const csv = ReportService.convertToCSV(rows, [
        "Date", "AgeInDays", "Mortality", "Cause", "Culls",
        "FeedBags", "FeedKg", "FeedType", "Litter",
      ]);
      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${csvFilename("flock-report", data.batch.batchNumber)}"`,
      );
      res.send(csv);
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async getShedComparison(
    _req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const data = await ReportService.getShedComparisonReport();
      res.json({ success: true, data });
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async getFeedReport(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { startDate, endDate } = req.query as {
        startDate?: string;
        endDate?: string;
      };
      const data = await ReportService.getFeedReport(startDate, endDate);
      res.json({ success: true, data });
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async getExpenseReport(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const { batchId, startDate, endDate } = req.query as any;
      const data = await ReportService.getExpenseReport(
        batchId,
        startDate,
        endDate,
      );
      res.json({ success: true, data });
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async getSalesLedgerReport(
    _req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const data = await ReportService.getSalesLedgerReport();
      res.json({ success: true, data });
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  /** Shared CSV download response (header-only CSV when empty). */
  private static sendCSV(res: Response, filename: string, csv: string): void {
    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`,
    );
    res.send(csv);
  }

  static async exportShedComparisonCSV(
    _req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const csv = await ReportService.exportShedComparisonCSV();
      ReportController.sendCSV(res, csvFilename("shed-comparison"), csv);
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async exportFeedPartyLedgerCSV(
    _req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const csv = await ReportService.exportFeedPartyLedgerCSV();
      ReportController.sendCSV(res, csvFilename("feed-party-ledger"), csv);
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async exportFeedReportCSV(
    req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const { startDate, endDate } = req.query as {
        startDate?: string;
        endDate?: string;
      };
      const csv = await ReportService.exportFeedReportCSV(startDate, endDate);
      ReportController.sendCSV(res, csvFilename("feed-usage"), csv);
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async exportSalesLedgerCSV(
    _req: AuthRequest,
    res: Response,
  ): Promise<void> {
    try {
      const csv = await ReportService.exportSalesLedgerCSV();
      ReportController.sendCSV(res, csvFilename("lifting-ledger"), csv);
    } catch (err: any) {
      sendReportError(res, err);
    }
  }

  static async getWagesReport(req: AuthRequest, res: Response): Promise<void> {
    try {
      const monthStr =
        (req.query.month as string) || new Date().toISOString().substring(0, 7);
      const data = await ReportService.getStaffWagesReport(monthStr);
      res.json({ success: true, month: monthStr, data });
    } catch (err: any) {
      sendReportError(res, err);
    }
  }
}
