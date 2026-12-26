import { Router } from "express";
import { ReportController } from "../controllers/reportController";
import { authenticate } from "../middleware/auth";
import { requireAdmin } from "../middleware/rbac";

const router = Router();

router.use(authenticate, requireAdmin);

router.get("/batch/:id", ReportController.getBatchReport);
router.get("/batch/:id/csv", ReportController.getBatchCSV);
router.get("/weekly-summary/:batchId", ReportController.getWeeklySummary);
router.get(
  "/daily-register/:batchId",
  ReportController.getDailyRegister,
);
router.get(
  "/daily-register/:batchId/csv",
  ReportController.exportDailyRegisterCSV,
);
router.get(
  "/weekly-summary/:batchId/csv",
  ReportController.exportWeeklySummaryCSV,
);
router.get(
  "/daily-register/:batchId/html",
  ReportController.exportDailyRegisterHTML,
);
router.get(
  "/weekly-summary/:batchId/html",
  ReportController.exportWeeklySummaryHTML,
);
router.get("/feed-party-ledger", ReportController.getFeedPartyLedger);
router.get(
  "/feed-party-ledger/csv",
  ReportController.exportFeedPartyLedgerCSV,
);
router.get("/sheds", ReportController.getShedComparison);
router.get("/sheds/csv", ReportController.exportShedComparisonCSV);
// Aliases: some clients call shed-comparison by name
router.get("/shed-comparison", ReportController.getShedComparison);
router.get("/shed-comparison/csv", ReportController.exportShedComparisonCSV);
router.get("/feed", ReportController.getFeedReport);
router.get("/feed/csv", ReportController.exportFeedReportCSV);
router.get("/expenses", ReportController.getExpenseReport);
router.get("/sales", ReportController.getSalesLedgerReport);
router.get("/sales/csv", ReportController.exportSalesLedgerCSV);
router.get("/wages", ReportController.getWagesReport);

export default router;
