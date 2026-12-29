import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  Alert,
  useWindowDimensions,
} from "react-native";
import { useTheme, brandColors } from "../../../src/theme";
import {
  Card,
  Badge,
  Button,
  Input,
  StatCard,
  showToast,
  LoadingScreen,
  FormModal,
  DatePickerField,
  addDaysToISO,
  getTodayISO,
} from "../../../src/components/ui";
import {
  apiFetch,
  getCachedApiData,
  // subscribeToApiCache, // Feed Balance card commented out 2026-12-29
  beginPullRefresh,
} from "../../../src/api/client";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { showDialog } from "../../../src/components/ui/AppDialog";
import Pagination, { paginate } from "../../../src/components/Pagination";
import {
  summarizeFeedStock,
  summarizeFeedPurchase,
  summarizeFeedSupplierLedger,
  farmTodayStr,
} from "@broiler/shared";

function formatDatePart(record: { date?: string; createdAt?: string | Date }) {
  const datePart = String(record.date || "").slice(0, 10);
  if (datePart) return datePart;
  if (!record.createdAt) return "—";
  const recorded = new Date(record.createdAt);
  if (Number.isNaN(recorded.getTime())) return "—";
  return recorded.toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
}

function formatTimePart(record: { createdAt?: string | Date }) {
  if (!record.createdAt) return "—";
  const recorded = new Date(record.createdAt);
  if (Number.isNaN(recorded.getTime())) return "—";
  return recorded.toLocaleTimeString("en-PK", {
    timeZone: "Asia/Karachi",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

// Feed history tables: fixed column widths shared by header and cells so
// they always line up. flexGrow = width lets columns stretch proportionally
// on wide screens; flexShrink 0 keeps the exact widths on a phone, where
// the table scrolls horizontally starting from the leftmost column.
const PURCHASE_COLS = {
  supplier: 124,
  date: 100,
  time: 72,
  type: 60,
  bags: 84,
  total: 104,
  paid: 104,
  balance: 104,
  status: 124,
};
// +12 = header/row horizontal padding (6 each side)
const PURCHASE_TABLE_WIDTH = Object.values(PURCHASE_COLS).reduce((a, b) => a + b, 0) + 12;
const DISPATCH_COLS = {
  shed: 76,
  date: 100,
  time: 72,
  type: 60,
  bags: 92,
  status: 76,
};
const DISPATCH_TABLE_WIDTH = Object.values(DISPATCH_COLS).reduce((a, b) => a + b, 0) + 12;

function tableCell(
  width: number,
  align: "flex-start" | "center" | "flex-end",
) {
  return {
    width,
    flexBasis: width,
    flexGrow: width,
    flexShrink: 0,
    paddingHorizontal: 6,
    alignItems: align,
    justifyContent: "center" as const,
  };
}

export default function FeedManagementScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { width } = useWindowDimensions();
  const isMobile = width < 600;
  const isTablet = width >= 600 && width < 1024;
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const cachedStock = getCachedApiData("/api/feed/stock");
  const [stocks, setStocks] = useState<any[]>(cachedStock || []);
  // Reconciliation totals are NEVER seeded from the local cache:
  // a pre-fix cached payload (Issued 200 / Used 4 / Remaining 196)
  // rendered instantly while the fresh server answer took 2-3.5s,
  // so the card showed stale local numbers as authentic
  // (2026-12-27). Fresh server response only, loading until then.
  // Feed Balance — Current Flocks card commented out 2026-12-29
  // (owner request, restore only when he says). State, fetch and
  // card JSX below are preserved commented; nothing deleted.
  // const [reconciliation, setReconciliation] = useState<any>(null);
  // const [reconLoading, setReconLoading] = useState(true);
  // const [reconError, setReconError] = useState<string | null>(null);
  const [sheds, setSheds] = useState<any[]>(getCachedApiData("/api/sheds") || []);
  const [purchases, setPurchases] = useState<any[]>(
    getCachedApiData("/api/feed/purchases") || [],
  );
  const [issues, setIssues] = useState<any[]>(
    getCachedApiData("/api/feed/issues") || [],
  );
  // Pagination (20 rows/page) for the two long history lists.
  // Totals/summary cards always use the FULL lists below.
  const [purchasePage, setPurchasePage] = useState(1);
  const [issuePage, setIssuePage] = useState(1);
  const [loading, setLoading] = useState(!cachedStock);
  const [refreshing, setRefreshing] = useState(false);

  // Purchase modal/form
  const [showPurchaseForm, setShowPurchaseForm] = useState(false);
  const [supplier, setSupplier] = useState("National Feeds Ltd");
  const purchaseFeedType = "feed";
  const [purchaseBags, setPurchaseBags] = useState("100");
  const [ratePerBag, setRatePerBag] = useState("4200");
  const [amountPaid, setAmountPaid] = useState("420000");
  const [submittingPurchase, setSubmittingPurchase] = useState(false);

  // Issue modal/form
  const [showIssueForm, setShowIssueForm] = useState(false);
  const [issueShedId, setIssueShedId] = useState("");
  const issueFeedType = "feed";
  const [issueBags, setIssueBags] = useState("10");
  const [submittingIssue, setSubmittingIssue] = useState(false);

  // Record Payment popup (PARTIAL / PENDING purchases)
  const [paymentPurchase, setPaymentPurchase] = useState<any>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(farmTodayStr());
  const [paymentMethod, setPaymentMethod] = useState<
    "cash" | "bank_transfer" | "check" | "other"
  >("cash");
  const [paymentNote, setPaymentNote] = useState("");
  const [submittingPayment, setSubmittingPayment] = useState(false);

  const purchasesPage = paginate(purchases, purchasePage, 20);
  const issuesPage = paginate(issues, issuePage, 20);

  const loadData = async () => {
    // // Reconciliation applies the moment ITS response lands — it
    // // must not wait behind the slowest sibling fetch in
    // // Promise.all while a stale card sits on screen.
    // setReconLoading(true);
    // apiFetch("/api/feed/reconciliation", { forceRefresh: true })
    //   .then((reconRes: any) => {
    //     if (reconRes.success && reconRes.data) {
    //       setReconciliation(reconRes.data);
    //       setReconError(null);
    //     } else {
    //       setReconError(
    //         reconRes.error || "Reconciliation server se nahi aaya",
    //       );
    //     }
    //   })
    //   .catch((err: any) =>
    //     setReconError(err?.message || "Reconciliation server se nahi aaya"),
    //   )
    //   .finally(() => setReconLoading(false));
    try {
      const [stockRes, shedRes, purchasesRes, issuesRes] =
        await Promise.all([
          apiFetch("/api/feed/stock"),
          apiFetch("/api/sheds"),
          apiFetch("/api/feed/purchases"),
          apiFetch("/api/feed/issues"),
        ]);

      if (stockRes.success && Array.isArray(stockRes.data)) {
        setStocks(
          stockRes.data.map((s: any) => ({
            ...s,
            currentBags: Number(s.currentBags) || 0,
            reorderThresholdBags: Number(s.reorderThresholdBags) || 20,
          })),
        );
      }
      if (shedRes.success && shedRes.data) {
        setSheds(shedRes.data);
        if (!issueShedId && shedRes.data.length > 0) {
          setIssueShedId(shedRes.data[0]._id || shedRes.data[0].id);
        }
      }
      if (purchasesRes.success && purchasesRes.data) {
        setPurchases(purchasesRes.data);
      }
      if (issuesRes.success && issuesRes.data) {
        setIssues(issuesRes.data);
      }
    } catch (err) {
      console.warn(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
    // const unsub = subscribeToApiCache("/api/feed/reconciliation", (data) => {
    //   if (data) setReconciliation(data);
    // });
    // return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreatePurchase = async () => {
    const bags = parseInt(purchaseBags, 10);
    const rate = parseFloat(ratePerBag);
    const paid = parseFloat(amountPaid) || 0;
    const totalAmount = bags * rate;

    if (isNaN(bags) || bags <= 0) {
      showToast({
        type: "warning",
        title: tx("Invalid Bags", "Bags Ki Tadaad Ghalat Hai"),
        message: tx("Please enter a valid number of bags.", "Borian ki sahi tadaad darj karein."),
      });
      return;
    }

    if (isNaN(rate) || rate <= 0) {
      showToast({
        type: "warning",
        title: tx("Invalid Rate", "Rate Ghalat Hai"),
        message: tx("Please enter a valid rate per bag.", "Khorak ka rate sahi darj karein."),
      });
      return;
    }

    // Optimistic update: stock changes on screen instantly,
    // server confirmation happens in the background.
    const prevStocks = stocks;
    const prevPurchases = purchases;
    setStocks((prev) =>
      prev.length
        ? prev.map((st, i) =>
            i === 0
              ? {
                  ...st,
                  currentBags: (Number(st.currentBags) || 0) + bags,
                }
              : st,
          )
        : [{ feedType: "feed", currentBags: bags }],
    );
    setPurchases((prev) => [
      {
        _id: `temp-${Date.now()}`,
        supplier: supplier.trim(),
        date: new Date().toISOString().split("T")[0],
        createdAt: new Date().toISOString(),
        bags,
        ratePerBag: rate,
        totalAmount,
        amountPaid: paid,
        paymentStatus:
          paid >= totalAmount ? "paid" : paid > 0 ? "partial" : "pending",
      },
      ...prev,
    ]);
    setShowPurchaseForm(false);
    setPurchasePage(1);
    setSubmittingPurchase(true);
    try {
      const res: any = await apiFetch("/api/feed/purchases", {
        method: "POST",
        body: JSON.stringify({
          supplier: supplier.trim(),
          date: new Date().toISOString().split("T")[0],
          feedType: purchaseFeedType,
          bags,
          ratePerBag: rate,
          amountPaid: paid,
          paymentStatus:
            paid >= totalAmount ? "paid" : paid > 0 ? "partial" : "pending",
        }),
      });

      if (res.success) {
        showToast({
          type: "success",
          title: tx("Feed Purchase Recorded", "Khorak Ki Khareedari Darj Ho Gayi"),
          message: tx(
            `${bags} bags of ${purchaseFeedType} added to warehouse stock.`,
            `${bags} borian ${purchaseFeedType} feed stock mein shamil kar di gayin.`
          ),
        });
        showDialog(
          tx("Feed Purchase Recorded", "Khorak Ki Khareedari Darj Ho Gayi"),
          tx(
            `${bags} bags of ${purchaseFeedType} feed added to warehouse stock and expense logged.`,
            `${bags} borian ${purchaseFeedType} feed warehouse stock mein shamil ho gayi hain aur kharcha darj ho gya hai.`
          )
        );
        // Confirm with server stock; refresh the rest silently
        if (res.stock) {
          setStocks((prev) =>
            prev.map((st, i) =>
              i === 0
                ? {
                    ...st,
                    currentBags: Number(res.stock.currentBags) || 0,
                  }
                : st,
            ),
          );
        }
        loadData();
      } else {
        setStocks(prevStocks);
        setPurchases(prevPurchases);
        showToast({
          type: "error",
          title: tx("Purchase Error", "Khareedari Error"),
          message: res.error || tx("Failed to record purchase", "Purchase save nahi ho saki"),
        });
        showDialog("Error", res.error || "Failed to record purchase");
      }
    } catch (err: any) {
      setStocks(prevStocks);
      setPurchases(prevPurchases);
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      showDialog("Error", err.message);
    } finally {
      setSubmittingPurchase(false);
    }
  };

  const openRecordPayment = (purchase: any) => {
    const summary = summarizeFeedPurchase(purchase);
    if (summary.balanceAmount <= 0) return;
    setPaymentPurchase(purchase);
    setPaymentAmount(String(summary.balanceAmount));
    setPaymentDate(farmTodayStr());
    setPaymentMethod("cash");
    setPaymentNote("");
  };

  const handleRecordPayment = async () => {
    if (!paymentPurchase || submittingPayment) return;
    const summary = summarizeFeedPurchase(paymentPurchase);
    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      showToast({
        type: "warning",
        title: tx("Invalid Amount", "Raqam Ghalat Hai"),
        message: tx("Enter a payment amount greater than 0.", "0 se zyada raqam darj karein."),
      });
      return;
    }
    if (amount > summary.balanceAmount) {
      showToast({
        type: "warning",
        title: tx("Amount Exceeds Balance", "Raqam Balance Se Zyada Hai"),
        message: tx(
          `Balance is Rs. ${summary.balanceAmount.toLocaleString()} — payment cannot be more.`,
          `Balance Rs. ${summary.balanceAmount.toLocaleString()} hai — is se zyada payment nahi ho sakti.`,
        ),
      });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate.trim())) {
      showToast({
        type: "warning",
        title: tx("Invalid Date", "Tareekh Ghalat Hai"),
        message: tx("Use YYYY-MM-DD.", "YYYY-MM-DD format use karein."),
      });
      return;
    }
    setSubmittingPayment(true);
    try {
      const id = paymentPurchase._id || paymentPurchase.id;
      const res: any = await apiFetch(`/api/feed/purchases/${id}/payments`, {
        method: "POST",
        body: JSON.stringify({
          amount,
          paidAmount: amount,
          date: paymentDate.trim(),
          paymentMethod,
          method: paymentMethod,
          notes: paymentNote.trim(),
          note: paymentNote.trim(),
        }),
      });
      if (res.success && res.data) {
        setPurchases((prev) =>
          prev.map((row) =>
            String(row._id || row.id) === String(id) ? res.data : row,
          ),
        );
        setPaymentPurchase(null);
        showToast({
          type: "success",
          title: tx("Payment Recorded", "Payment Darj Ho Gayi"),
          message:
            res.data.status === "PAID" || res.data.paymentStatus === "paid"
              ? tx("Purchase is now fully PAID.", "Khareedari ab mukammal PAID hai.")
              : tx(
                  `Balance left: Rs. ${Number(res.data.balanceAmount || 0).toLocaleString()}`,
                  `Baqi balance: Rs. ${Number(res.data.balanceAmount || 0).toLocaleString()}`,
                ),
        });
        loadData();
      } else {
        showToast({
          type: "error",
          title: tx("Payment Error", "Payment Error"),
          message: res.error || tx("Failed to record payment", "Payment save nahi ho saki"),
        });
        showDialog("Error", res.error || "Failed to record payment");
      }
    } catch (err: any) {
      showToast({ type: "error", title: "Error", message: err.message });
      showDialog("Error", err.message);
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleIssueFeed = async () => {
    const selectedShed = sheds.find(
      (s) => (s._id || s.id) === issueShedId
    );

    if (
      !selectedShed?.currentBatch?._id &&
      !selectedShed?.currentBatch?.id &&
      !selectedShed?.currentBatchId
    ) {
      showToast({
        type: "warning",
        title: tx("No Active Flock", "Koi Active Flock Nahi"),
        message: tx(
          "Selected shed has no active flock. Please place a flock first.",
          "Muntakhib shed mein koi active flock mojood nahi hai. Pehle flock place karein."
        ),
      });
      showDialog(
        tx("No Active Flock", "Koi Active Flock Nahi"),
        tx("Selected shed has no active flock.", "Muntakhib shed mein koi active flock nahi hai.")
      );
      return;
    }

    const currentTypeStock = summarizeFeedStock(stocks);
    const availableBags = currentTypeStock?.currentBags || 0;
    const requestedBags = parseFloat(issueBags) || 0;

    if (requestedBags <= 0 || isNaN(requestedBags)) {
      showToast({
        type: "warning",
        title: tx("Invalid Bags", "Bags Ki Tadaad"),
        message: tx("Please enter a valid number of bags to transfer.", "Borian ki sahi tadaad darj karein."),
      });
      return;
    }

    // STRICT STOCK RESTRICTION: Block issuance if warehouse does not have sufficient bags
    if (availableBags < requestedBags) {
      showToast({
        type: "error",
        title: tx("Insufficient Feed Stock", "Stock Mein Khorak Nahi Hai!"),
        message: tx(
          `Warehouse has only ${availableBags} bags of ${issueFeedType}. Please purchase feed delivery first.`,
          `Warehouse mein sirf ${availableBags} bags (${issueFeedType}) mojood hain. Pehle feed purchase karein phir shed ko transfer hogi.`
        ),
      });
      showDialog(
        tx("Insufficient Stock", "Khorak Ka Stock Kam Hai"),
        tx(
          `Warehouse currently only has ${availableBags} bags of ${issueFeedType} feed, but you are transferring ${requestedBags} bags.\n\nPlease record a feed purchase delivery first before dispatching feed to sheds.`,
          `Warehouse mein is waqt sirf ${availableBags} bags (${issueFeedType}) mojood hain jabke aap ${requestedBags} transfer kar rahe hain.\n\nPehle feed purchase delivery darj karein, phir feed transfer hogi.`
        )
      );
      return;
    }

    // Optimistic update: deduct stock on screen instantly
    const prevStocksIssue = stocks;
    setStocks((prev) =>
      prev.map((st, i) =>
        i === 0
          ? {
              ...st,
              currentBags: Math.max(
                0,
                (Number(st.currentBags) || 0) - requestedBags,
              ),
            }
          : st,
      ),
    );
    setShowIssueForm(false);

    setSubmittingIssue(true);
    try {
      const res: any = await apiFetch("/api/feed/issues", {
        method: "POST",
        body: JSON.stringify({
          date: new Date().toISOString().split("T")[0],
          shedId: issueShedId,
          batchId:
            selectedShed.currentBatch?._id ||
            selectedShed.currentBatch?.id ||
            selectedShed.currentBatchId,
          feedType: issueFeedType,
          bags: requestedBags,
        }),
      });

      if (res.success) {
        showToast({
          type: "success",
          title: tx("Feed Dispatched!", "Khorak Shed Ko Transfer Ho Gayi!"),
          message: tx(
            `${requestedBags} bags dispatched to ${selectedShed.name}.`,
            `${requestedBags} borian ${selectedShed.name} ko bhej di gayin.`
          ),
        });
        showDialog(
          tx("Feed Dispatched", "Khorak Transfer Ho Gayi"),
          tx(
            `${requestedBags} bags of ${issueFeedType} feed transferred to ${selectedShed.name} and deducted from warehouse stock.`,
            `${requestedBags} borian (${issueFeedType}) ${selectedShed.name} ko transfer ho gayin aur warehouse stock se minus ho gayin.`
          )
        );
        if (res.stock) {
          setStocks((prev) =>
            prev.map((st, i) =>
              i === 0
                ? {
                    ...st,
                    currentBags: Number(res.stock.currentBags) || 0,
                  }
                : st,
            ),
          );
        }
        setIssuePage(1);
        loadData();
      } else {
        setStocks(prevStocksIssue);
        showToast({
          type: "error",
          title: tx("Transfer Failed", "Feed Transfer Fail"),
          message: res.error || tx("Failed to issue feed", "Feed transfer nahi ho saki"),
        });
        showDialog("Error", res.error || "Failed to issue feed");
      }
    } catch (err: any) {
      setStocks(prevStocksIssue);
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      showDialog("Error", err.message);
    } finally {
      setSubmittingIssue(false);
    }
  };

  const currentAvailableForIssue = summarizeFeedStock(stocks).currentBags;

  if (loading && stocks.length === 0) {
    return (
      <LoadingScreen
        message={tx("Loading Feed Inventory & Stock...", "Khorak Ka Stock Load Ho Raha Hai...")}
        subMessage={tx(
          "Calculating silo stock, consumption and reconciliation...",
          "Warehouse stock, deliveries aur khapat ka hisab..."
        )}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        {
          padding: spacing.base,
          maxWidth: 1000,
          alignSelf: "center",
          width: "100%",
        },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            beginPullRefresh(); // pull = server-fresh, bypass 3-min cache
            loadData();
          }}
          colors={[colors.primary]}
        />
      }
    >
      {/* 1. Header Row */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Text
            style={{
              color: colors.text,
              fontSize: typography.sizes.xl,
              fontWeight: typography.weights.heavy,
            }}
          >
            {tx("Feed Management", "Khorak Ka Stock")}
          </Text>

        </View>

        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8,
            marginTop: 8,
            width: isMobile ? "100%" : "auto",
          }}
        >
          <Button
            title={tx("+ Purchase Delivery", "+ Khorak Khareedari")}
            size="sm"
            onPress={() => setShowPurchaseForm(true)}
            style={{ flex: isMobile ? 1 : undefined }}
          />
          <Button
            title={tx("Issue to Shed", "Shed Ko Feed Bhejein")}
            variant="secondary"
            size="sm"
            onPress={() => setShowIssueForm(true)}
            style={{ flex: isMobile ? 1 : undefined }}
          />
        </View>
      </View>

      {/* 2. Purchase Form (Delivery Form) */}
      <FormModal
        visible={showPurchaseForm}
        title={tx("Record Supplier Feed Delivery", "Khorak Ki Khareedari Darj Karein")}
        onClose={() => setShowPurchaseForm(false)}
      >

          <Input
            label={tx("Supplier / Mill Name", "Mill / Supplier Ka Naam")}
            value={supplier}
            onChangeText={setSupplier}
            placeholder="e.g. National Feeds Ltd"
          />


          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Input
                label={tx("Bags Delivered", "Bags Ki Tadaad")}
                value={purchaseBags}
                onChangeText={setPurchaseBags}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label={tx("Rate Per Bag (PKR)", "Rate Fi Bag (PKR)")}
                value={ratePerBag}
                onChangeText={setRatePerBag}
                keyboardType="decimal-pad"
              />
            </View>
          </View>

          <Input
            label={tx("Amount Paid (PKR)", "Ada Shuda Raqam (PKR)")}
            value={amountPaid}
            onChangeText={setAmountPaid}
            keyboardType="decimal-pad"
          />

          <View
            style={{
              backgroundColor: colors.surface,
              padding: 10,
              borderRadius: 8,
              marginBottom: 14,
              flexDirection: "row",
              justifyContent: "space-between",
            }}
          >
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
              {tx("Total Purchase Cost:", "Kul Khareedari Raqam:")}
            </Text>
            <Text style={{ color: colors.primary, fontSize: 14, fontWeight: "800" }}>
              PKR {((parseInt(purchaseBags, 10) || 0) * (parseFloat(ratePerBag) || 0)).toLocaleString()}
            </Text>
          </View>

          <Button
            title={tx("Save Delivery & Update Stock", "Khareedari Mahfooz Karein")}
            onPress={handleCreatePurchase}
            loading={submittingPurchase}
          />
      </FormModal>

      {/* 3. Issue Form (Dispatch to Shed) */}
      <FormModal
        visible={showIssueForm}
        title={tx("Dispatch Feed to Shed", "Shed Ko Khorak Bhejein")}
        onClose={() => setShowIssueForm(false)}
      >

          {/* Shed Selector */}
          <Text
            style={{
              color: colors.text,
              fontSize: 13,
              fontWeight: "600",
              marginBottom: 6,
            }}
          >
            {tx("Select Shed:", "Shed Muntakhib Karein:")}
          </Text>
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 12 }}
          >
            {sheds.map((s) => {
              const shedId = s._id || s.id;
              const isSelected = issueShedId === shedId;
              const hasActive = s.currentBatch || s.currentBatchId;
              return (
                <TouchableOpacity
                  key={shedId}
                  onPress={() => setIssueShedId(shedId)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: isSelected ? colors.secondary : colors.surface,
                      borderColor: isSelected ? colors.secondary : colors.border,
                      opacity: hasActive ? 1 : 0.6,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: isSelected ? colors.white : colors.text,
                      fontSize: 12,
                      fontWeight: "700",
                    }}
                  >
                    {s.name} {hasActive ? "" : tx("(No Flock)", "(Flock Nahi)")}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>


          {/* LIVE STOCK BADGE / WARNING BANNER */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              padding: 10,
              borderRadius: 8,
              backgroundColor:
                currentAvailableForIssue >= (parseFloat(issueBags) || 0) &&
                  currentAvailableForIssue > 0
                  ? brandColors.primaryLightAlphaHex15
                  : "#EF444415",
              borderWidth: 1,
              borderColor:
                currentAvailableForIssue >= (parseFloat(issueBags) || 0) &&
                  currentAvailableForIssue > 0
                  ? brandColors.primaryLightAlphaHex40
                  : "#EF444440",
              marginBottom: 12,
            }}
          >
            <Ionicons
              name={
                currentAvailableForIssue >= (parseFloat(issueBags) || 0) &&
                  currentAvailableForIssue > 0
                  ? "checkmark-circle-outline"
                  : "alert-circle-outline"
              }
              size={18}
              color={
                currentAvailableForIssue >= (parseFloat(issueBags) || 0) &&
                  currentAvailableForIssue > 0
                  ? brandColors.primaryLight
                  : colors.danger
              }
            />
            <Text
              style={{
                fontSize: 13,
                fontWeight: "600",
                color:
                  currentAvailableForIssue >= (parseFloat(issueBags) || 0) &&
                    currentAvailableForIssue > 0
                    ? colors.text
                    : colors.danger,
              }}
            >
              {tx("Warehouse Available Stock:", "Warehouse Mein Mojood Stock:")}{" "}
              <Text style={{ fontWeight: "800" }}>
                {currentAvailableForIssue} {tx("Bags", "Borian")}
              </Text>{" "}
              ({issueFeedType.toUpperCase()})
            </Text>
          </View>

          <Input
            label={tx("Bags to Dispatch", "Bheji Janay Wali Borian")}
            value={issueBags}
            onChangeText={setIssueBags}
            keyboardType="decimal-pad"
          />

          <Button
            title={tx("Dispatch Feed to Shed", "Shed Ko Feed Transfer Karein")}
            variant="secondary"
            onPress={handleIssueFeed}
            loading={submittingIssue}
          />
      </FormModal>

      {/* Record Payment popup: PARTIAL/PENDING supplier khata */}
      <FormModal
        visible={!!paymentPurchase}
        title={tx("Record Payment", "Payment Darj Karein")}
        onClose={() => setPaymentPurchase(null)}
      >
        {paymentPurchase ? (
          <>
            <View
              style={{
                backgroundColor: colors.surface,
                padding: 10,
                borderRadius: 8,
                marginBottom: 14,
              }}
            >
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: "800" }}>
                {paymentPurchase.supplier || tx("Feed Mill", "Feed Mill")}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 4 }}>
                {tx("Total", "Kul")}: Rs.{" "}
                {summarizeFeedPurchase(paymentPurchase).totalAmount.toLocaleString()}
                {"  •  "}
                {tx("Paid", "Ada Shuda")}: Rs.{" "}
                {summarizeFeedPurchase(paymentPurchase).paidAmount.toLocaleString()}
                {"  •  "}
                {tx("Balance", "Baqi")}: Rs.{" "}
                {summarizeFeedPurchase(paymentPurchase).balanceAmount.toLocaleString()}
              </Text>
            </View>

            <Input
              label={tx("Payment Amount (PKR)", "Payment Raqam (PKR)")}
              value={paymentAmount}
              onChangeText={setPaymentAmount}
              keyboardType="decimal-pad"
              helperText={tx(
                `Maximum Rs. ${summarizeFeedPurchase(paymentPurchase).balanceAmount.toLocaleString()} (remaining balance)`,
                `Zyada se zyada Rs. ${summarizeFeedPurchase(paymentPurchase).balanceAmount.toLocaleString()} (baqi balance)`,
              )}
            />
            <DatePickerField
              label={tx("Payment Date", "Payment Tareekh")}
              value={paymentDate}
              onChangeDate={setPaymentDate}
              quickPresets={[
                { label: tx("Today (Aaj)", "Aaj"), iso: getTodayISO() },
                { label: tx("Yesterday", "Kal"), iso: addDaysToISO(getTodayISO(), -1) },
              ]}
            />

            {/* COMMENTED OUT (owner request 2026-12-29): Payment Method chips hidden from Record Payment form, nothing deleted. Save keeps default paymentMethod "cash".
            <Text
              style={{
                color: colors.text,
                fontSize: 13,
                fontWeight: "600",
                marginBottom: 6,
              }}
            >
              {tx("Payment Method:", "Payment Ka Tareeqa:")}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
              {(
                [
                  ["cash", tx("Cash", "Cash")],
                  ["bank_transfer", tx("Bank Transfer", "Bank Transfer")],
                  ["check", tx("Cheque", "Cheque")],
                  ["other", tx("Other", "Deegar")],
                ] as const
              ).map(([value, label]) => (
                <TouchableOpacity
                  key={value}
                  onPress={() => setPaymentMethod(value)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor:
                        paymentMethod === value ? colors.primary : colors.surface,
                      borderColor:
                        paymentMethod === value ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: paymentMethod === value ? colors.white : colors.text,
                      fontSize: 12,
                      fontWeight: "700",
                    }}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            */}

            <Input
              label={tx("Note (optional)", "Note (ikhtiyari)")}
              value={paymentNote}
              onChangeText={setPaymentNote}
              placeholder={tx("e.g. Bank transfer ref", "masalan bank transfer ref")}
            />

            <Button
              title={tx("Save Payment", "Payment Mahfooz Karein")}
              onPress={handleRecordPayment}
              loading={submittingPayment}
              disabled={submittingPayment}
            />
          </>
        ) : null}
      </FormModal>

      {/* 4. Current Warehouse Stocks */}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.md, marginBottom: 8 }}>
        <Text
          style={{
            color: colors.text,
            fontSize: typography.sizes.lg,
            fontWeight: typography.weights.bold,
          }}
        >
          {tx("Warehouse Feed Stock Levels", "Warehouse Feed Stock")}
        </Text>
      </View>

      {stocks.length === 0 ? (
        <Card elevated style={{ alignItems: "center", padding: 20, marginBottom: 8 }}>
          <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: "center" }}>
            {tx(
              "No warehouse stock yet. Add a purchase delivery above.",
              "Warehouse stock abhi khali hai. Upar se purchase add karo.",
            )}
          </Text>
        </Card>
      ) : (
        <View style={styles.gridRow}>
          {stocks.map((s) => {
            const bags = Number(s.currentBags) || 0;
            const threshold = Number(s.reorderThresholdBags) || 20;
            const isLow = bags <= threshold;
            return (
              <View
                key={s.feedType || s._id || s.id}
                style={{
                  width: isMobile ? "100%" : isTablet ? "50%" : "33.333%",
                  padding: 4,
                }}
              >
                <StatCard
                  title="FEED"
                  value={`${bags} ${tx("bags", "borian")}`}
                  subtitle={`${tx("Threshold", "Had")}: ${threshold} ${tx("bags", "borian")}`}
                  badgeLabel={
                    isLow
                      ? tx("LOW STOCK", "STOCK KAM")
                      : tx("AVAILABLE", "MOJOOD")
                  }
                  badgeVariant={isLow ? "danger" : "success"}
                />
              </View>
            );
          })}
        </View>
      )}

      {/* 5. ITEMIZIED FEED PURCHASES HISTORY */}
      <View style={{ marginTop: spacing.lg }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons name="receipt-outline" size={20} color={colors.primary} />
            <Text
              style={{
                color: colors.text,
                fontSize: typography.sizes.base,
                fontWeight: typography.weights.bold,
              }}
            >
              {tx("Recent Feed Purchases", "Khorak Ki Khareedari Ka Record")}
            </Text>
          </View>
          <Badge
            label={`${purchases.length} ${tx("Purchases", "Khareedari")}`}
            variant="neutral"
          />
        </View>

        {purchases.length > 0 ? (
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 12,
              backgroundColor: colors.surface,
              padding: 10,
              borderRadius: 8,
              marginBottom: 10,
            }}
          >
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
              {tx("Supplier Khata — Paid", "Supplier Khata — Ada Shuda")}:{" "}
              <Text style={{ color: colors.text, fontWeight: "800" }}>
                Rs. {summarizeFeedSupplierLedger(purchases).paidAmount.toLocaleString()}
              </Text>
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
              {tx("Balance Payable", "Baqi Dena")}:{" "}
              <Text style={{ color: colors.primary, fontWeight: "800" }}>
                Rs. {summarizeFeedSupplierLedger(purchases).balanceAmount.toLocaleString()}
              </Text>
            </Text>
          </View>
        ) : null}

        {purchases.length === 0 ? (
          <Card elevated style={{ alignItems: "center", padding: 24 }}>
            <Ionicons name="cart-outline" size={32} color={colors.textMuted} style={{ marginBottom: 8 }} />
            <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: "center" }}>
              {tx(
                "No feed purchases recorded yet.\nClick '+ Purchase Delivery' above to record stock arrival.",
                "Khorak ki khareedari ka koi record nahi mila.\nUpar '+ Khorak Khareedari' par click kar ke pehli delivery darj karein."
              )}
            </Text>
          </Card>
        ) : (
          <Card elevated style={{ padding: 0, overflow: "hidden" }}>
            <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ minWidth: "100%" }}>
              <View style={{ minWidth: PURCHASE_TABLE_WIDTH, width: "100%" }}>
                <View style={[styles.tableHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
                  <View style={{ ...tableCell(PURCHASE_COLS.supplier, "flex-start") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "left" }}>
                    {tx("Supplier", "Mill")}
                    </Text>
                  </View>
                  <View style={{ ...tableCell(PURCHASE_COLS.date, "center") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "center" }}>
                    {tx("Date", "Tareekh")}
                    </Text>
                  </View>
                  <View style={{ ...tableCell(PURCHASE_COLS.time, "center") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "center" }}>
                    {tx("Time", "Waqt")}
                    </Text>
                  </View>
                  <View style={{ ...tableCell(PURCHASE_COLS.type, "center") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "center" }}>
                    {tx("Feed Type", "Qisam")}
                    </Text>
                  </View>
                  <View style={{ ...tableCell(PURCHASE_COLS.bags, "center") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "center" }}>
                    {tx("Bags / Rate", "Borian / Rate")}
                    </Text>
                  </View>
                  <View style={{ ...tableCell(PURCHASE_COLS.total, "flex-end") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "right" }}>
                    {tx("Total Amount", "Kul Raqam")}
                    </Text>
                  </View>
                  <View style={{ ...tableCell(PURCHASE_COLS.paid, "flex-end") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "right" }}>
                    {tx("Paid", "Ada")}
                    </Text>
                  </View>
                  <View style={{ ...tableCell(PURCHASE_COLS.balance, "flex-end") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "right" }}>
                    {tx("Balance", "Baqi")}
                    </Text>
                  </View>
                  <View style={{ ...tableCell(PURCHASE_COLS.status, "center") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "center" }}>
                    {tx("Status", "Halat")}
                    </Text>
                  </View>
                </View>

                {purchasesPage.items.map((p, pageIdx) => {
                  const idx = purchasesPage.startIndex + pageIdx;
                  const pay = summarizeFeedPurchase(p);
                  return (
                  <View
                    key={p._id || p.id || idx}
                    style={[
                      styles.tableRow,
                      {
                        borderBottomColor: colors.border,
                        backgroundColor: idx % 2 === 0 ? "transparent" : `${colors.surface}40`,
                      },
                    ]}
                  >
                    <View style={{ ...tableCell(PURCHASE_COLS.supplier, "flex-start") }}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text }} numberOfLines={2}>
                        {p.supplier || tx("Feed Mill", "Feed Mill")}
                      </Text>
                    </View>

                    <View style={{ ...tableCell(PURCHASE_COLS.date, "center") }}>
                      <Text style={{ fontSize: 13, color: colors.text, textAlign: "center" }}>
                        {formatDatePart(p)}
                      </Text>
                    </View>

                    <View style={{ ...tableCell(PURCHASE_COLS.time, "center") }}>
                      <Text style={{ fontSize: 13, color: colors.text, textAlign: "center" }}>
                        {formatTimePart(p)}
                      </Text>
                    </View>

                    <View style={{ ...tableCell(PURCHASE_COLS.type, "center") }}>
                      <Badge
                        size="sm"
                        label="FEED"
                        variant="neutral"
                        style={{ alignSelf: "center" }}
                      />
                    </View>

                    <View style={{ ...tableCell(PURCHASE_COLS.bags, "center") }}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text, textAlign: "center" }}>
                        {p.bags} {tx("bags", "borian")}
                      </Text>
                      <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 1, textAlign: "center" }}>
                        @ Rs. {Number(p.ratePerBag || 0).toLocaleString()}
                      </Text>
                    </View>

                    <View style={{ ...tableCell(PURCHASE_COLS.total, "flex-end") }}>
                      <Text style={{ fontSize: 13, fontWeight: "800", color: colors.primary, textAlign: "right" }}>
                        Rs. {pay.totalAmount.toLocaleString()}
                      </Text>
                    </View>

                    <View style={{ ...tableCell(PURCHASE_COLS.paid, "flex-end") }}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text, textAlign: "right" }}>
                        Rs. {pay.paidAmount.toLocaleString()}
                      </Text>
                    </View>

                    <View style={{ ...tableCell(PURCHASE_COLS.balance, "flex-end") }}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: pay.balanceAmount > 0 ? colors.danger : colors.textMuted, textAlign: "right" }}>
                        Rs. {pay.balanceAmount.toLocaleString()}
                      </Text>
                    </View>

                    <View style={{ ...tableCell(PURCHASE_COLS.status, "center"), gap: 6, paddingVertical: 6 }}>
                      <Badge
                        size="sm"
                        label={pay.status}
                        variant={pay.paymentStatus === "paid" ? "success" : "warning"}
                        style={{ alignSelf: "center" }}
                      />
                      {pay.balanceAmount > 0 ? (
                        <Button
                          title={tx("Record Payment", "Payment Darj Karein")}
                          size="sm"
                          onPress={() => openRecordPayment(p)}
                        />
                      ) : null}
                    </View>
                  </View>
                  );
                })}
              </View>
            </ScrollView>
            <Pagination
              page={purchasesPage.page}
              totalItems={purchases.length}
              pageSize={20}
              onPageChange={setPurchasePage}
              isUrdu={isUrdu}
            />
          </Card>
        )}
      </View>

      {/* 6. ITEMIZED SHED FEED DISPATCHES & TRANSFERS */}
      <View style={{ marginTop: spacing.lg }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons name="swap-horizontal-outline" size={20} color={colors.secondary} />
            <Text
              style={{
                color: colors.text,
                fontSize: typography.sizes.base,
                fontWeight: typography.weights.bold,
              }}
            >
              {tx("Shed Feed Dispatches & Transfers", "Sheds Ko Khorak Ki Supply Ka Record")}
            </Text>
          </View>
          <Badge
            label={`${issues.length} ${tx("Transfers", "Transfers")}`}
            variant="neutral"
          />
        </View>

        {issues.length === 0 ? (
          <Card elevated style={{ alignItems: "center", padding: 24 }}>
            <Ionicons name="file-tray-outline" size={32} color={colors.textMuted} style={{ marginBottom: 8 }} />
            <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: "center" }}>
              {tx(
                "No feed transfers recorded yet.\nClick 'Issue to Shed' above to dispatch feed from warehouse to sheds.",
                "Sheds ko feed transfer ka koi record nahi mila.\nUpar 'Shed Ko Feed Bhejein' par click kar ke khorak dispatch karein."
              )}
            </Text>
          </Card>
        ) : (
          <Card elevated style={{ padding: 0, overflow: "hidden" }}>
            <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ minWidth: "100%" }}>
              <View style={{ minWidth: DISPATCH_TABLE_WIDTH, width: "100%" }}>
                <View style={[styles.tableHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
                  <View style={{ ...tableCell(DISPATCH_COLS.shed, "flex-start") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "left" }}>
                    {tx("Shed", "Shed")}
                    </Text>
                  </View>
                  <View style={{ ...tableCell(DISPATCH_COLS.date, "center") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "center" }}>
                    {tx("Date", "Tareekh")}
                    </Text>
                  </View>
                  <View style={{ ...tableCell(DISPATCH_COLS.time, "center") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "center" }}>
                    {tx("Time", "Waqt")}
                    </Text>
                  </View>
                  <View style={{ ...tableCell(DISPATCH_COLS.type, "center") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "center" }}>
                    {tx("Feed Type", "Qisam")}
                    </Text>
                  </View>
                  <View style={{ ...tableCell(DISPATCH_COLS.bags, "center") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "center" }}>
                    {tx("Dispatched Bags", "Bheji Gayi Borian")}
                    </Text>
                  </View>
                  <View style={{ ...tableCell(DISPATCH_COLS.status, "center") }}>
                    <Text style={{ ...styles.colHeader, color: colors.textSecondary, textAlign: "center" }}>
                    {tx("Status", "Halat")}
                    </Text>
                  </View>
                </View>

                {issuesPage.items.map((i, pageIdx) => {
                  const idx = issuesPage.startIndex + pageIdx;
                  const shedName =
                    i.shedId?.name ||
                    (typeof i.shedId === "string" ? i.shedId : "Shed");
                  return (
                    <View
                      key={i._id || i.id || idx}
                      style={[
                        styles.tableRow,
                        {
                          borderBottomColor: colors.border,
                          backgroundColor: idx % 2 === 0 ? "transparent" : `${colors.surface}40`,
                        },
                      ]}
                    >
                      <View style={{ ...tableCell(DISPATCH_COLS.shed, "flex-start") }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text }} numberOfLines={2}>
                          {shedName}
                        </Text>
                      </View>

                      <View style={{ ...tableCell(DISPATCH_COLS.date, "center") }}>
                        <Text style={{ fontSize: 13, color: colors.text, textAlign: "center" }}>
                          {formatDatePart(i)}
                        </Text>
                      </View>

                      <View style={{ ...tableCell(DISPATCH_COLS.time, "center") }}>
                        <Text style={{ fontSize: 13, color: colors.text, textAlign: "center" }}>
                          {formatTimePart(i)}
                        </Text>
                      </View>

                      <View style={{ ...tableCell(DISPATCH_COLS.type, "center") }}>
                        <Badge
                          size="sm"
                          label="FEED"
                          variant="neutral"
                          style={{ alignSelf: "center" }}
                        />
                      </View>

                      <View style={{ ...tableCell(DISPATCH_COLS.bags, "center") }}>
                        <Text style={{ fontSize: 14, fontWeight: "800", color: colors.secondary, textAlign: "center" }}>
                          {i.bags} {tx("bags", "borian")}
                        </Text>
                      </View>

                      <View style={{ ...tableCell(DISPATCH_COLS.status, "center") }}>
                        <Badge
                          size="sm"
                          label={tx("SENT", "BHEJ DIYA")}
                          variant="success"
                          style={{ alignSelf: "center" }}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
            <Pagination
              page={issuesPage.page}
              totalItems={issues.length}
              pageSize={20}
              onPageChange={setIssuePage}
              isUrdu={isUrdu}
            />
          </Card>
        )}
      </View>

      {/*
      7. Feed Balance — Current Flocks (fresh server only) — COMMENTED OUT 2026-12-29, restore only when owner says
      <Card elevated style={{ marginTop: spacing.lg }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <Ionicons name="git-compare-outline" size={20} color={colors.primary} />
            <Text
              style={{
                color: colors.text,
                fontSize: typography.sizes.base,
                fontWeight: typography.weights.bold,
              }}
            >
              {tx("Feed Balance — Current Flocks", "Feed Balance — Current Flocks")}
            </Text>
            {reconLoading && reconciliation ? (
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                {tx("updating…", "update ho raha hai…")}
              </Text>
            ) : null}
          </View>

          {!reconciliation ? (
            <Text style={{ color: colors.textSecondary }}>
              {reconLoading
                ? tx(
                    "Loading from server…",
                    "Server se hisaab aa raha hai…",
                  )
                : tx(
                    `Could not load: ${reconError || "unknown error"}`,
                    `Load nahi hua: ${reconError || "unknown error"}`,
                  )}
            </Text>
          ) : (
            <>

          <View style={styles.reconRow}>
            <Text style={{ color: colors.textSecondary }}>
              {tx("Issued to sheds:", "Sheds ko issue:")}
            </Text>
            <Text style={{ color: colors.text, fontWeight: "700" }}>
              {reconciliation.totalIssuedBags ?? 0} {tx("bags", "borian")}
            </Text>
          </View>

          <View style={styles.reconRow}>
            <Text style={{ color: colors.textSecondary }}>
              {tx("Used:", "Use:")}
            </Text>
            <Text style={{ color: colors.text, fontWeight: "700" }}>
              {reconciliation.totalConsumedBags ?? 0} {tx("bags", "borian")}
            </Text>
          </View>

          <View style={styles.reconRow}>
            <Text style={{ color: colors.textSecondary }}>
              {tx("Transferred out:", "Transfer out:")}
            </Text>
            <Text style={{ color: colors.text, fontWeight: "700" }}>
              {reconciliation.totalTransferredOutBags ?? 0}{" "}
              {tx("bags", "borian")}
            </Text>
          </View>

          <View
            style={[
              styles.reconRow,
              {
                borderTopWidth: 1,
                borderTopColor: colors.border,
                paddingTop: 8,
                marginTop: 4,
              },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: "700" }}>
              {tx("Remaining in sheds:", "Sheds mein baqi:")}
            </Text>
            <Text style={{ color: colors.primary, fontWeight: "800" }}>
              {reconciliation.remainingInShedsBags ??
                (Number(reconciliation.totalIssuedBags) || 0) -
                  (Number(reconciliation.totalConsumedBags) || 0) -
                  (Number(reconciliation.totalTransferredOutBags) || 0)}{" "}
              {tx("bags", "borian")}
            </Text>
          </View>

          <View style={styles.reconRow}>
            <Text style={{ color: colors.textSecondary }}>
              {tx(
                "Warehouse balance (all-time):",
                "Warehouse balance (all-time):",
              )}
            </Text>
            <Text style={{ color: colors.text, fontWeight: "700" }}>
              {reconciliation.warehouseBalanceBags ?? "—"}{" "}
              {tx("bags", "borian")}
            </Text>
          </View>

          {Array.isArray(reconciliation.byShed) &&
          reconciliation.byShed.length > 0 ? (
            <View style={{ marginTop: 8 }}>
              {reconciliation.byShed.map((row: any) => (
                <View key={row.shedId || row.shedName} style={styles.reconRow}>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    {row.shedName}
                  </Text>
                  <Text style={{ color: colors.text, fontSize: 12 }}>
                    {row.issuedBags ?? 0} − {row.usedBags ?? 0} −{" "}
                    {row.transferredOutBags ?? 0} ={" "}
                    <Text style={{ fontWeight: "700" }}>
                      {row.remainingBags ?? 0} {tx("bags", "borian")}
                    </Text>
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
            </>
          )}
      </Card>
      */}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    marginBottom: 8,
  },
  gridRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -4,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginRight: 6,
    marginBottom: 6,
  },
  reconRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginVertical: 4,
  },
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
  },
  colHeader: {
    width: "100%",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
  },
});
