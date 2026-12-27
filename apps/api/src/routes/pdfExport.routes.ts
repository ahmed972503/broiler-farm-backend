import { Router } from "express";
import { PdfExportController } from "../controllers/pdfExportController";
import { authenticate } from "../middleware/auth";

const router = Router();
router.post("/", authenticate, PdfExportController.create);
router.get("/download", PdfExportController.download);
export default router;
