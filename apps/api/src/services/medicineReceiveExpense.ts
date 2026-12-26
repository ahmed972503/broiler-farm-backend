import { Expense, MedicineReceive } from "../models";
import { roundTo } from "@broiler/shared";

function idOf(v: any): string {
  if (!v) return "";
  if (typeof v === "object") return String(v.id || v._id || "");
  return String(v);
}

export function medicineReceiveReceiptNo(receiveId: string): string {
  return `medicine-receive:${receiveId}`;
}

function receiveExpenseDescription(row: any): string {
  const name = String(row.medicineName || "Medicine").trim();
  const qty = Number(row.quantity) || 0;
  const unit = String(row.unit || "").trim();
  const supplier = String(row.supplier || "").trim();
  const qtyLabel = unit ? `${qty} ${unit}` : String(qty);
  return supplier
    ? `Medicine receive: ${name} · ${qtyLabel} from ${supplier}`
    : `Medicine receive: ${name} · ${qtyLabel}`;
}

/** Post (or reuse) a Medicine expense for a stock receive. Amount 0 skips. */
export async function ensureMedicineReceiveExpense(
  row: any,
  fallbackUserId?: string,
): Promise<any | null> {
  const amount = roundTo(Number(row?.amount) || 0, 2);
  if (amount <= 0) return null;

  const receiveId = idOf(row);
  if (!receiveId) return null;
  const receiptNo = medicineReceiveReceiptNo(receiveId);

  if (row.expenseId) {
    const byId = await Expense.findById(row.expenseId);
    if (byId) return byId;
  }

  const existing = await Expense.findOne({ receiptNo });
  if (existing) {
    if (String(row.expenseId || "") !== idOf(existing)) {
      await MedicineReceive.findByIdAndUpdate(receiveId, {
        expenseId: idOf(existing),
      });
    }
    return existing;
  }

  const createdBy = row.createdBy || fallbackUserId;
  if (!createdBy) return null;

  const expense = await Expense.create({
    category: "medicine",
    amount,
    date: row.date,
    description: receiveExpenseDescription(row),
    paymentMethod: "cash",
    paidTo: String(row.supplier || "").trim(),
    receiptNo,
    createdBy,
  });

  await MedicineReceive.findByIdAndUpdate(receiveId, {
    expenseId: idOf(expense),
  });
  return expense;
}

/** Heal older receives that were saved before expenses were posted. */
export async function backfillMedicineReceiveExpenses(
  fallbackUserId?: string,
): Promise<void> {
  const rows = await MedicineReceive.find({});
  for (const row of rows as any[]) {
    await ensureMedicineReceiveExpense(row, fallbackUserId);
  }
}

export async function deleteMedicineReceiveExpense(row: any): Promise<void> {
  const receiveId = idOf(row);
  const ids = new Set<string>();
  if (row?.expenseId) ids.add(String(row.expenseId));

  if (receiveId) {
    const linked = await Expense.findOne({
      receiptNo: medicineReceiveReceiptNo(receiveId),
    });
    if (linked) ids.add(idOf(linked));
  }

  for (const expenseId of ids) {
    if (expenseId) await Expense.findByIdAndDelete(expenseId);
  }
}
