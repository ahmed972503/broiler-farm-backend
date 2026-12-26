import { Router } from "express";
import { SaleController } from "../controllers/saleController";
import { authenticate } from "../middleware/auth";
import { requireAdmin } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import {
  CreateSaleSchema,
  CreateBuyerPaymentSchema,
  CreateBuyerSchema,
} from "@broiler/shared";

const router = Router();

router.use(authenticate, requireAdmin);

router.get("/", SaleController.getSales);
router.post("/", validateBody(CreateSaleSchema), SaleController.createSale);
router.post(
  "/buyers",
  validateBody(CreateBuyerSchema),
  SaleController.createBuyer,
);
router.put("/:id", SaleController.updateSale);
router.delete("/:id", SaleController.deleteSale);
router.post(
  "/payment",
  validateBody(CreateBuyerPaymentSchema),
  SaleController.recordBuyerPayment,
);
router.put("/payment/:id", SaleController.updateBuyerPayment);
router.delete("/payment/:id", SaleController.deleteBuyerPayment);
router.get("/ledger/:buyerName", SaleController.getBuyerLedger);
router.get("/consistency/:batchId", SaleController.getLiftingConsistency);

export default router;
