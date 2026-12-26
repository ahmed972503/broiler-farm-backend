import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { invalidateApiCache } from "../../../../api/client";
import { showDialog } from "../../../ui/AppDialog";
import { isRealShedId } from "../../../../utils/shedHelper";
import { syncAndConfirm } from "../../../../store/useSyncStore";

export interface UseSaveHandlersProps {
  feedState: any;
  expenseState: any;
  token?: string | null;
  user?: any;
  tx: (en: string, ur: string) => string;
  showToast: (options: any) => void;
  API_BASE_URL: string;
  OfflineStore: any;
  syncWithServer: (baseUrl: string, token: string, userId: string) => Promise<any>;
  assignedShedId?: string;
  isShed1?: boolean;
}

export function useSaveHandlers({
  feedState,
  expenseState,
  token,
  user,
  tx,
  showToast,
  API_BASE_URL,
  OfflineStore,
  syncWithServer,
  assignedShedId = "",
  isShed1 = true,
}: UseSaveHandlersProps) {
  // Save Feed Transaction (Stock IN or Stock OUT)
  const handleSaveTransaction = async () => {
    const numBags = parseInt(feedState.bagCount, 10);
    if (!feedState.partyName.trim() || !numBags || numBags <= 0) {
      showToast({
        type: "warning",
        title: "Tafseel Darj Karein",
        message: "Party ka naam aur borian darj karein.",
      });
      showDialog("Required", "Party ka naam aur borian darj karein.");
      return;
    }

    feedState.setSubmitting(true);
    const todayStr = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    try {
      if (feedState.transType === "in") {
        const newIn = {
          id: `in-${Date.now()}`,
          date: todayStr,
          millParty: feedState.partyName.trim(),
          bags: numBags,
          vehicleNo: feedState.transRemarks.trim() || "Local Transport",
          receivedBy: user?.name || (isShed1 ? "Bashir Ahmed" : "Ahmed Two"),
        };
        const updated = [newIn, ...feedState.feedInList];
        feedState.setFeedInList(updated);
        await AsyncStorage.setItem(feedState.STORAGE_KEY_FEED_IN, JSON.stringify(updated));
        const newStock = feedState.availableStockBags + numBags;
        feedState.setAvailableStockBags(newStock);
        await AsyncStorage.setItem(feedState.STORAGE_KEY_CLOSING_STOCK, `${newStock}`);
      } else {
        const newOut = {
          id: `out-${Date.now()}`,
          date: todayStr,
          recipientParty: feedState.partyName.trim(),
          bags: numBags,
          reason: feedState.transRemarks.trim() || "Farm Transfer",
        };
        const updated = [newOut, ...feedState.feedOutList];
        feedState.setFeedOutList(updated);
        await AsyncStorage.setItem(feedState.STORAGE_KEY_FEED_OUT, JSON.stringify(updated));
        const newStock = Math.max(0, feedState.availableStockBags - numBags);
        feedState.setAvailableStockBags(newStock);
        await AsyncStorage.setItem(feedState.STORAGE_KEY_CLOSING_STOCK, `${newStock}`);
      }

      if (!isRealShedId(assignedShedId)) {
        throw new Error(
          "Shed load nahi hua — entry save nahi hui, dobara try karein",
        );
      }
      const queuedTransfer = await OfflineStore.enqueueMutation("FEED_TRANSFER", "CREATE", {
        type: feedState.transType === "in" ? "transfer_in" : "transfer_out",
        partyName: feedState.partyName.trim(),
        feedType: "feed",
        brand: "Star Feed",
        bags: numBags,
        bagWeightKg: 50,
        date: new Date().toISOString().split("T")[0],
        notes:
          feedState.transRemarks.trim() ||
          (feedState.transType === "in" ? "Shed Stock IN" : "Shed Transfer OUT"),
        shedId: assignedShedId,
      });

      const transferSyncState = await syncAndConfirm(
        syncWithServer,
        API_BASE_URL,
        token,
        user?.id,
        queuedTransfer.clientMutationId,
      );

      showToast({
        type: transferSyncState === "synced" ? "success" : "warning",
        title: tx("Feed Transaction Saved!", "Feed Transaction Mehfooz!"),
        message: tx(
          `${numBags} bags recorded in ${feedState.transType === "in" ? "Feed In" : "Feed Out"}.${transferSyncState === "synced" ? " Server par sync ho gaya." : " Sync pending hai."}`,
          `${numBags} borian ${feedState.transType === "in" ? "Aamad" : "Rawangi"} mein darj ho gayi hain.${transferSyncState === "synced" ? " Server par sync ho gaya." : " Sync pending hai."}`
        ),
      });

      showDialog(
        tx("Saved!", "Mehfooz Ho Gaya!"),
        tx(
          `${numBags} bags recorded in ${feedState.transType === "in" ? "Feed In" : "Feed Out"}.`,
          `${numBags} borian ${feedState.transType === "in" ? "Aamad" : "Rawangi"} mein darj ho gayi hain.`
        ),
      );
      feedState.setShowAddModal(false);
      feedState.setPartyName("");
      feedState.setBagCount("");
      feedState.setTransRemarks("");
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Save Failed",
        message: err.message || "Failed to save transaction",
      });
      showDialog("Error", err.message || "Failed to save transaction");
    } finally {
      feedState.setSubmitting(false);
    }
  };

  // Save new Roz-Marra Petty Cash expense (Chai, Khana, Diesel, Safai, etc.)
  // Workers cannot POST /api/expenses (admin-only). Persist locally + enqueue
  // EXPENSE on OfflineStore; authenticated /api/sync delivers it with idempotency.
  const handleSaveExpense = async () => {
    const numAmt = parseFloat(expenseState.expAmount);
    if (isNaN(numAmt) || numAmt <= 0) {
      showToast({
        type: "warning",
        title: tx("Enter Valid Amount", "Sahi Raqam Darj Karein"),
        message: tx("Amount must be greater than 0.", "Raqam 0 se zyada honi chahiye."),
      });
      showDialog("Required", "Raqam (Rs.) darj karein.");
      return;
    }

    expenseState.setExpSubmitting(true);
    const todayISO = new Date().toISOString().split("T")[0];
    const todayFormatted = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    const localId = `exp-${Date.now()}`;
    const description =
      expenseState.expDesc.trim() ||
      tx("Daily farm petty expense", "Roz-marra farm kharcha");
    const paidTo =
      expenseState.expPaidTo.trim() ||
      user?.name ||
      (isShed1 ? "Bashir Ahmed (Worker)" : "Worker");

    const newExpItem = {
      _id: localId,
      id: localId,
      category: expenseState.expCategory,
      amount: numAmt,
      description,
      paidTo,
      paymentMethod: "cash" as const,
      date: todayISO,
      formattedDate: todayFormatted,
      loggedBy: user?.name || (isShed1 ? "Bashir Ahmed" : "Worker"),
      batchId: expenseState.expBatchId || null,
      flockLabel: expenseState.expFlockLabel || "",
      pendingSync: true,
      clientMutationId: localId,
    };

    try {
      const updated = [newExpItem, ...expenseState.expensesList];
      expenseState.setExpensesList(updated);
      await AsyncStorage.setItem(
        expenseState.STORAGE_KEY_OFFLINE_EXPENSES,
        JSON.stringify(updated),
      );

      // Stable idempotency key = local expense id (survives retry / restart)
      await OfflineStore.enqueueMutation(
        "EXPENSE",
        "CREATE",
        {
          category: expenseState.expCategory,
          amount: numAmt,
          description,
          paidTo,
          paymentMethod: "cash",
          date: todayISO,
          batchId: expenseState.expBatchId || null,
          flockLabel: expenseState.expFlockLabel || undefined,
          id: localId,
        },
        localId,
      );

      let syncedToServer = false;
      if (token && user?.id) {
        try {
          const ok = await syncWithServer(API_BASE_URL, token, user.id);
          if (ok) {
            // Prefer sync results for serverId mapping (workers lack /api/expenses)
            try {
              const { useSyncStore } = require("../../../../store/useSyncStore");
              const results = useSyncStore.getState().lastSyncResults || [];
              const match = results.find(
                (r: any) =>
                  r.clientMutationId === localId &&
                  (r.status === "synced" ||
                    r.status === "duplicate" ||
                    r.status === "conflict") &&
                  r.serverId,
              );
              if (match?.serverId && expenseState.applyServerExpenseId) {
                await expenseState.applyServerExpenseId(
                  localId,
                  match.serverId,
                  updated,
                );
                syncedToServer = true;
              } else {
                // Mutation cleared from queue ⇒ accepted; keep local id until remap
                const stillQueued = (await OfflineStore.getQueue()).some(
                  (q: any) => q.clientMutationId === localId,
                );
                syncedToServer = !stillQueued;
              }
            } catch {
              syncedToServer = ok;
            }
          }
        } catch (e) {
          console.warn("Expense sync deferred (offline or server error)", e);
        }
      }

      if (syncedToServer) {
        const cleared = updated.map((e: any) =>
          e._id === localId || e.id === localId
            ? { ...e, pendingSync: false }
            : e,
        );
        expenseState.setExpensesList(cleared);
        await AsyncStorage.setItem(
          expenseState.STORAGE_KEY_OFFLINE_EXPENSES,
          JSON.stringify(cleared),
        );
      }

      invalidateApiCache("/api/expenses");

      showToast({
        type: "success",
        title: syncedToServer
          ? tx("Expense Recorded!", "Kharcha Darj Ho Gaya!")
          : tx("Saved offline — will sync", "Offline mehfooz — baad mein sync"),
        message: `Rs. ${numAmt.toLocaleString()} ${description}`,
      });

      showDialog(
        tx("Saved!", "Mehfooz Ho Gaya!"),
        syncedToServer
          ? tx(
              `Rs. ${numAmt.toLocaleString()} recorded in Roz-Marra Khata.`,
              `Rs. ${numAmt.toLocaleString()} Roz-Marra Khata mein mehfooz ho gaye.`,
            )
          : tx(
              `Rs. ${numAmt.toLocaleString()} saved on device. Will sync when online.`,
              `Rs. ${numAmt.toLocaleString()} device pe mehfooz. Online hone par sync hoga.`,
            ),
      );

      expenseState.setShowExpenseModal(false);
      expenseState.setExpAmount("");
      expenseState.setExpDesc("");
      expenseState.setExpPaidTo("");
      expenseState.setExpCategory("food_tea");
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Save Failed",
        message: err.message || "Failed to save expense",
      });
      showDialog("Error", err.message || "Failed to save expense");
    } finally {
      expenseState.setExpSubmitting(false);
    }
  };

  return {
    handleSaveTransaction,
    handleSaveExpense,
  };
}
