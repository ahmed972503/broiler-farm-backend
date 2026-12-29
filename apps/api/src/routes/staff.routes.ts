import { Router } from "express";
import { StaffController } from "../controllers/staffController";
import { authenticate } from "../middleware/auth";
import { requireAdmin } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import {
  CreateStaffSchema,
  RecordAttendanceSchema,
  CreateStaffAdvanceSchema,
  CreateStaffSalaryPaymentSchema,
} from "@broiler/shared";

const router = Router();

router.use(authenticate, requireAdmin);

router.get("/", StaffController.getStaff);
// Admin-only via router.use(authenticate, requireAdmin) above.
router.get("/:id/history", StaffController.getStaffHistory);
router.post("/", validateBody(CreateStaffSchema), StaffController.createStaff);
router.put("/:id", StaffController.updateStaff);
router.delete("/:id", StaffController.deleteStaff);
router.post(
  "/attendance",
  validateBody(RecordAttendanceSchema),
  StaffController.recordAttendance,
);
router.get("/attendance", StaffController.getAttendance);
router.post(
  "/advances",
  validateBody(CreateStaffAdvanceSchema),
  StaffController.createAdvance,
);
router.post(
  "/salary-payments",
  validateBody(CreateStaffSalaryPaymentSchema),
  StaffController.createSalaryPayment,
);
router.delete(
  "/salary-payments/:id",
  StaffController.deleteSalaryPayment,
);
router.get("/wages", StaffController.getWageSummary);

export default router;
