import { Router } from "express";
import { SheetsController } from "../controllers/sheetsController";
import { authenticate } from "../middleware/auth";
import { requireAdmin } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import {
  CreateDailyKharchaSchema,
  CreateMedicineReceiveSchema,
  CreateMedicineOutSchema,
  CreateFeedPurchaseSchema,
  CreateFeedTransferSchema,
} from "@broiler/shared";

const router = Router();

router.use(authenticate);

// ---- Worker + Admin (farm floor needs) ----
router.get("/kharcha", SheetsController.listKharcha);
router.post(
  "/kharcha",
  validateBody(CreateDailyKharchaSchema),
  SheetsController.createKharcha,
);
router.put("/kharcha/:id", SheetsController.updateKharcha);
router.delete("/kharcha/:id", SheetsController.deleteKharcha);
router.get("/flocks", SheetsController.listActiveFlocks);
router.get("/shed-feed-stock", SheetsController.getShedFeedStock);
router.get("/worker-overview", SheetsController.workerOverview);

// ---- Admin only (finance / stock purchase) ----
router.use(requireAdmin);

router.get("/medicine-receive", SheetsController.listMedicineReceive);
router.post(
  "/medicine-receive",
  validateBody(CreateMedicineReceiveSchema),
  SheetsController.createMedicineReceive,
);
router.delete("/medicine-receive/:id", SheetsController.deleteMedicineReceive);

router.get("/medicine-out", SheetsController.listMedicineOut);
router.post(
  "/medicine-out",
  validateBody(CreateMedicineOutSchema),
  SheetsController.createMedicineOut,
);
router.delete("/medicine-out/:id", SheetsController.deleteMedicineOut);
router.get("/medicine-stock", SheetsController.medicineStockSummary);

router.get("/buyers", SheetsController.listBuyers);
router.get("/buyer-khata/:buyerName", SheetsController.getBuyerKhata);

router.get("/feed-receive", SheetsController.listFeedReceive);
router.post(
  "/feed-receive",
  validateBody(CreateFeedPurchaseSchema),
  SheetsController.createFeedReceive,
);
router.get("/feed-out", SheetsController.listFeedOut);
router.post(
  "/feed-out",
  validateBody(CreateFeedTransferSchema),
  SheetsController.createFeedOut,
);

router.get("/flock-pnl", SheetsController.getFlockPnL);

export default router;
