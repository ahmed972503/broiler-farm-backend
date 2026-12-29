import { Router } from "express";
import { SettingsController } from "../controllers/settingsController";
import { authenticate } from "../middleware/auth";
import { requireAdmin } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import { UpdateFarmSettingsSchema } from "@broiler/shared";

const router = Router();

// Public farm-name only (login subtitle pre-auth); everything else authed.
router.get("/public/farm-name", SettingsController.getPublicFarmName);

router.use(authenticate);

router.get("/", SettingsController.getSettings);
router.put(
  "/",
  requireAdmin,
  validateBody(UpdateFarmSettingsSchema),
  SettingsController.updateSettings,
);

export default router;
