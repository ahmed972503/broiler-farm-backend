import { Router } from "express";
import { ExpenseController } from "../controllers/expenseController";
import { authenticate } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { CreateExpenseSchema } from "@broiler/shared";

const router = Router();

router.use(authenticate);

router.get("/", ExpenseController.getExpenses);
router.post(
  "/",
  validateBody(CreateExpenseSchema),
  ExpenseController.createExpense,
);
router.put("/:id", ExpenseController.updateExpense);
router.delete("/:id", ExpenseController.deleteExpense);

export default router;
