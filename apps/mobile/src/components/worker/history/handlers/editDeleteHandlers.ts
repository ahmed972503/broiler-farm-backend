import { useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiFetch, invalidateApiCache, API_BASE_URL } from "../../../../api/client";
import { OfflineStore } from "../../../../db/offlineStore";
import { useAuthStore } from "../../../../store/useAuthStore";
import { useSyncStore, syncAndConfirm } from "../../../../store/useSyncStore";
import { expenseItemId, isLocalExpenseId } from "../../../../utils/expenseIds";
import type { DeleteTarget } from "../../today/types";

export interface UseEditDeleteHandlersProps {
  expenseState: any;
  token?: string | null;
  tx: (en: string, ur: string) => string;
  showToast: (options: any) => void;
  API_BASE_URL?: string;
  loadExpensesData?: () => Promise<void>;
}

export function useEditDeleteHandlers({
  expenseState,
  token,
  tx,
  showToast,
  API_BASE_URL,
  loadExpensesData,
}: UseEditDeleteHandlersProps) {
  // Shared delete-confirmation modal state (reuses the Today tab's modal).
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const queueExpense = async (
    action: "UPDATE" | "DELETE",
    payload: any,
    mutationId: string,
  ): Promise<"synced" | "pending"> => {
    const queued = await OfflineStore.enqueueMutation(
      "EXPENSE",
      action,
      payload,
      mutationId,
    );
    const { token: authToken, user } = useAuthStore.getState();
    return syncAndConfirm(
      useSyncStore.getState().syncWithServer,
      API_BASE_URL || "",
      authToken || token,
      user?.id,
      queued.clientMutationId,
    );
  };

  // Open Edit Expense Modal
  const handleOpenEditExpense = (item: any) => {
    expenseState.setEditingExpense(item);
    expenseState.setEditExpAmount(String(item.amount || ""));
    expenseState.setEditExpDesc(item.description || "");
    expenseState.setEditExpPaidTo(item.paidTo || "");
    expenseState.setEditExpCategory(item.category || "food_tea");
  };

  // Save Updated Expense
  const handleUpdateExpense = async () => {
    if (!expenseState.editingExpense) return;
    const numAmt = parseFloat(expenseState.editExpAmount);
    if (isNaN(numAmt) || numAmt <= 0) {
      showToast({
        type: "warning",
        title: tx("Enter Valid Amount", "Sahi Raqam Darj Karein"),
        message: tx("Amount must be greater than 0.", "Raqam 0 se zyada honi chahiye."),
      });
      return;
    }

    expenseState.setEditSubmitting(true);
    const expId = expenseState.editingExpense._id || expenseState.editingExpense.id;
    const updatedItem = {
      ...expenseState.editingExpense,
      category: expenseState.editExpCategory,
      amount: numAmt,
      description: expenseState.editExpDesc.trim() || expenseState.editingExpense.description,
      paidTo: expenseState.editExpPaidTo.trim() || expenseState.editingExpense.paidTo,
    };

    try {
      const updatedList = expenseState.expensesList.map((e: any) =>
        (e._id || e.id) === expId ? updatedItem : e
      );
      expenseState.setExpensesList(updatedList);
      await AsyncStorage.setItem(
        expenseState.STORAGE_KEY_OFFLINE_EXPENSES,
        JSON.stringify(updatedList)
      );

      // Queue an EXPENSE UPDATE (compaction merges it into a still-
      // pending CREATE, so the old amount never reaches the server)
      // and await the sync outcome for an honest toast. A local-only
      // exp-<ts> id is the CREATE's mutation id, not a server row.
      const expDate = expenseState.editingExpense.date
        ? String(expenseState.editingExpense.date).split("T")[0]
        : new Date().toISOString().split("T")[0];
      const serverId =
        expenseState.editingExpense.serverId ||
        (!isLocalExpenseId(String(expId)) ? String(expId) : null);
      const syncState = await queueExpense(
        "UPDATE",
        {
          id: serverId || expId,
          serverId: serverId || undefined,
          category: expenseState.editExpCategory,
          amount: numAmt,
          description: updatedItem.description,
          paidTo: updatedItem.paidTo,
          paymentMethod: updatedItem.paymentMethod || "cash",
          date: expDate,
          batchId: updatedItem.batchId || null,
        },
        serverId ? `expense_update_${serverId}` : String(expId),
      );

      invalidateApiCache("/api/expenses");

      showToast({
        type: syncState === "synced" ? "success" : "warning",
        title: tx("Expense Updated!", "Kharcha Update Ho Gaya!"),
        message: `Rs. ${numAmt.toLocaleString()} ${updatedItem.description}${syncState === "synced" ? "" : " — sync pending hai"}`,
      });

      expenseState.setEditingExpense(null);
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Update Failed",
        message: err.message || "Failed to update expense",
      });
    } finally {
      expenseState.setEditSubmitting(false);
    }
  };

  // Delete flow: the row's trash button only OPENS the shared confirmation
  // modal; the actual delete runs from handleConfirmDeleteExpense below.
  const handleDeleteExpense = (item: any) => {
    const itemId = expenseItemId(item);
    const description = item?.description || "-";
    const amount = Number(item?.amount) || 0;
    const date = item?.formattedDate ||
      (item?.date ? String(item.date).slice(0, 10) : "-");

    const target: DeleteTarget = {
      id: itemId,
      type: "expense",
      title: tx("Delete Expense?", "Kharcha Delete Karein?"),
      subtitle: tx(
        `${description} • Paid to: ${item?.paidTo || "-"} • Rs. ${amount.toLocaleString()} • ${date}`,
        `${description} • Ada kiye: ${item?.paidTo || "-"} • Rs. ${amount.toLocaleString()} • ${date}`
      ),
    };
    // Keep the resolved row on the target for the confirm step.
    (target as any).item = item;
    setDeleteTarget(target);
  };

  const handleConfirmDeleteExpense = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    const item = (deleteTarget as any).item as any;
    setDeleteTarget(null);

    const filtered = expenseState.expensesList.filter(
      (e: any) => expenseItemId(e) !== id
    );
    expenseState.setExpensesList(filtered);
    await AsyncStorage.setItem(
      expenseState.STORAGE_KEY_OFFLINE_EXPENSES,
      JSON.stringify(filtered)
    );

    // Tombstone every ID we know for this row so a later server refresh
    // cannot bring it back.
    const idsToRemove = Array.from(
      new Set([id, item?._id, item?.id, item?.serverId].filter(Boolean))
    ) as string[];
    if (expenseState.markExpenseDeleted) {
      await expenseState.markExpenseDeleted(idsToRemove);
    }
    if (expenseState.setHiddenExpenseIds) {
      expenseState.setHiddenExpenseIds(
        (expenseState.hiddenExpenseIds || []).filter(
          (hiddenId: string) => !idsToRemove.includes(hiddenId)
        )
      );
    }

    // Cancel any still-pending CREATE/UPDATE for this expense first,
    // so a later sync cannot resurrect the deleted row. Then queue a
    // DELETE when a server row may exist and await its outcome.
    const serverId = item?.serverId || (!isLocalExpenseId(id) ? id : null);
    await OfflineStore.cancelPendingMutations("EXPENSE", idsToRemove);
    let serverError = false;
    let deletePending = false;
    if (serverId) {
      const syncState = await queueExpense(
        "DELETE",
        { id: serverId, serverId },
        `expense_delete_${serverId}`,
      );
      deletePending = syncState !== "synced";
      serverError = deletePending;
      invalidateApiCache("/api/expenses");
    }

    showToast(
      serverError
        ? {
            type: "warning",
            title: tx("Removed on this device", "Is device se hata diya gaya"),
            message: tx(
              "Removed on this device — delete sync pending hai, online hone par server se bhi delete hoga.",
              "Is device se hata diya — delete sync pending hai, online hone par server se bhi delete hoga."
            ),
          }
        : {
            type: "info",
            title: tx("Expense Removed", "Kharcha Khatam Ho Gaya"),
            message: tx(
              "Record removed from ledger.",
              "Record khata se nikaal diya gaya."
            ),
          }
    );
  };

  return {
    handleOpenEditExpense,
    handleUpdateExpense,
    handleDeleteExpense,
    handleConfirmDeleteExpense,
    deleteTarget,
    setDeleteTarget,
  };
}
