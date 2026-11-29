import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiFetch, invalidateApiCache } from "../../../../api/client";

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

      // Sync with API
      const expDate = expenseState.editingExpense.date
        ? expenseState.editingExpense.date.split("T")[0]
        : new Date().toISOString().split("T")[0];

      apiFetch(`/api/expenses/${expId}`, {
        method: "PUT",
        body: JSON.stringify({
          category: expenseState.editExpCategory,
          amount: numAmt,
          description: updatedItem.description,
          paidTo: updatedItem.paidTo,
          paymentMethod: updatedItem.paymentMethod || "cash",
          date: expDate,
        }),
      }).catch((e: any) => console.warn("API update expense error", e));

      invalidateApiCache("/api/expenses");

      showToast({
        type: "success",
        title: tx("Expense Updated!", "Kharcha Update Ho Gaya!"),
        message: `Rs. ${numAmt.toLocaleString()} ${updatedItem.description}`,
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

  // Delete a Roz-Marra expense item
  const handleDeleteExpense = async (id: string) => {
    Alert.alert(
      tx("Delete Expense?", "Kharcha Khatam Karein?"),
      tx("Are you sure you want to remove this expense record?", "Kya aap waqayi yeh kharcha delete karna chahte hain?"),
      [
        { text: tx("Cancel", "Radd Karein"), style: "cancel" },
        {
          text: tx("Delete", "Delete"),
          style: "destructive",
          onPress: async () => {
            const filtered = expenseState.expensesList.filter(
              (e: any) => (e._id || e.id) !== id
            );
            expenseState.setExpensesList(filtered);
            await AsyncStorage.setItem(
              expenseState.STORAGE_KEY_OFFLINE_EXPENSES,
              JSON.stringify(filtered)
            );
            apiFetch(`/api/expenses/${id}`, { method: "DELETE" }).catch((e: any) =>
              console.warn(e)
            );
            invalidateApiCache("/api/expenses");
            showToast({
              type: "info",
              title: tx("Expense Removed", "Kharcha Khatam Ho Gaya"),
              message: tx("Record removed from ledger.", "Record khata se nikaal diya gaya."),
            });
          },
        },
      ]
    );
  };

  return {
    handleOpenEditExpense,
    handleUpdateExpense,
    handleDeleteExpense,
  };
}
