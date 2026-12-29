import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Switch,
} from "react-native";
import { useTheme } from "../../../src/theme";
import { Card, Badge, Button, Input, showToast, LoadingScreen, FormModal } from "../../../src/components/ui";
import {
  apiFetch,
  getCachedApiData,
  subscribeToApiCache,
  invalidateApiCache,
  beginPullRefresh,
} from "../../../src/api/client";
import { calculateLiftingBirds, summarizeSales } from "@broiler/shared";
import { useTranslation } from "react-i18next";
import { useRouter } from "expo-router";
import { showDialog } from "../../../src/components/ui/AppDialog";
import { LoadMoreFooter, useVisibleCount } from "../../../src/components/LoadMore";

export default function SalesScreen() {
  const { colors, typography, spacing } = useTheme();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const cachedSales = getCachedApiData("/api/sales");
  const [sales, setSales] = useState<any[]>(cachedSales || []);
  const [sheds, setSheds] = useState<any[]>(getCachedApiData("/api/sheds") || []);
  const [loading, setLoading] = useState(!cachedSales);
  // Buyers + headline summary come from the sheets buyers endpoint so a
  // buyer with zero lots (e.g. just added) still appears here.
  const [buyers, setBuyers] = useState<any[]>([]);
  const [buyersSummary, setBuyersSummary] = useState<any>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "partial" | "paid"
  >("all");
  const [showBuyerForm, setShowBuyerForm] = useState(false);
  const [newBuyerName, setNewBuyerName] = useState("");
  const [newBuyerPhone, setNewBuyerPhone] = useState("");
  const [submittingBuyer, setSubmittingBuyer] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const buyersPage = useVisibleCount([search]);
  const salesPage = useVisibleCount([search, statusFilter]);

  // Lifting consistency state
  const [consistencyData, setConsistencyData] = useState<any>(null);

  // New Sale Form
  const nextLotForShed = (shedId: string) => {
    const shed = sheds.find((s) => s._id === shedId);
    const batchId =
      shed?.currentBatch?._id || shed?.currentBatchId || "";
    if (!batchId) return "1";
    const max = sales
      .filter(
        (s) =>
          String(s.batchId?._id || s.batchId?.id || s.batchId || "") ===
          String(batchId),
      )
      .reduce((m, s) => Math.max(m, Number(s.lotNumber) || 0), 0);
    return String(max + 1);
  };

  const [showSaleForm, setShowSaleForm] = useState(false);
  const [selectedShedId, setSelectedShedId] = useState("");
  const [lotNumber, setLotNumber] = useState("1");
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [totalLiveWeightKg, setTotalLiveWeightKg] = useState("");
  const [averageWeightKg, setAverageWeightKg] = useState("");
  const [isManualOverride, setIsManualOverride] = useState(false);
  const [overrideBirdCount, setOverrideBirdCount] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [ratePerKg, setRatePerKg] = useState(""); // Manually editable
  const [amountPaid, setAmountPaid] = useState("");
  const [vehicleNo, setVehicleNo] = useState("");
  const [submittingSale, setSubmittingSale] = useState(false);

  // Payment installment modal
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentSaleId, setPaymentSaleId] = useState("");
  const [payBuyerName, setPayBuyerName] = useState("");
  const [payAmount, setPayAmount] = useState("");
  // Balance cap for the open payment modal (lot balance or buyer
  // balanceDue); null = unknown, server still caps.
  const [payBalanceDue, setPayBalanceDue] = useState<number | null>(null);
  const [submittingPay, setSubmittingPay] = useState(false);

  // Real-time calculated birds using shared formula
  const numTotalWeight = parseFloat(totalLiveWeightKg) || 0;
  const numAvgWeight = parseFloat(averageWeightKg) || 0;
  const liftingCalc = calculateLiftingBirds(
    numTotalWeight,
    numAvgWeight,
    isManualOverride ? parseInt(overrideBirdCount, 10) || 0 : undefined,
    overrideReason,
  );
  const finalBirdsSold = liftingCalc.birds;
  const totalCalculatedAmount = numTotalWeight * (parseFloat(ratePerKg) || 0);

  const resetSaleForm = () => {
    setBuyerName("");
    setBuyerPhone("");
    setTotalLiveWeightKg("");
    setAverageWeightKg("");
    setIsManualOverride(false);
    setOverrideBirdCount("");
    setOverrideReason("");
    setRatePerKg("");
    setAmountPaid("");
    setVehicleNo("");
    setLotNumber(nextLotForShed(selectedShedId));
  };

  const saleError = (() => {
    if (buyerName.trim().length < 2)
      return tx("Buyer name is required (at least 2 characters)", "Buyer naam zaroori hai (kam az kam 2 harf)");
    if (!(numTotalWeight > 0)) return tx("Total weight must be greater than 0", "Total weight 0 se zyada ho");
    if (!((parseFloat(ratePerKg) || 0) > 0))
      return tx("Rate per kg must be greater than 0", "Rate per kg 0 se zyada ho");
    if (isManualOverride) {
      if (!((parseInt(overrideBirdCount, 10) || 0) > 0))
        return tx("Bird count must be greater than 0", "Bird count 0 se zyada ho");
    } else if (!(numAvgWeight > 0) || !(finalBirdsSold > 0)) {
      return tx("Average weight is required", "Average weight zaroori hai");
    }
    if ((parseFloat(amountPaid) || 0) > totalCalculatedAmount)
      return tx("Paid amount cannot exceed the total", "Paid raqam total se zyada nahi ho sakti");
    if ((parseFloat(amountPaid) || 0) < 0)
      return tx("Paid amount is invalid", "Paid raqam ghalat hai");
    return null;
  })();

  const loadData = async (force = false) => {
    try {
      // Cache-first on visit; pull-refresh forces. Own mutations
      // invalidate sales/sheets cache, so a deleted khata sale
      // cannot reappear from cache after our own delete.
      const [salesRes, shedRes, buyersRes] = await Promise.all([
        apiFetch("/api/sales", { forceRefresh: force }),
        apiFetch("/api/sheds"),
        apiFetch("/api/sheets/buyers", { forceRefresh: force }),
      ]);
      if (salesRes.success && salesRes.data) setSales(salesRes.data);
      if (buyersRes.success) {
        setBuyers(buyersRes.data || []);
        if ((buyersRes as any).summary)
          setBuyersSummary((buyersRes as any).summary);
      }
      if (shedRes.success && shedRes.data) {
        setSheds(shedRes.data);
        const activeShed = shedRes.data[0];
        if (!selectedShedId && activeShed) {
          setSelectedShedId(activeShed._id);
          const bId = activeShed.currentBatch?._id || activeShed.currentBatchId;
          if (bId) fetchConsistency(bId);
        }
      }
    } catch (err) {
      console.warn(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchConsistency = async (batchId: string) => {
    try {
      const res = await apiFetch(`/api/sales/consistency/${batchId}`);
      if (res.success && res.data) {
        setConsistencyData(res.data);
      }
    } catch (e) {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
    // Background revalidation / khata delete updates the cache; reflect
    // it here instead of keeping the stale lot list on screen.
    const unsub = subscribeToApiCache("/api/sales", (data) => {
      if (Array.isArray(data)) setSales(data);
    });
    const unsubBuyers = subscribeToApiCache(
      "/api/sheets/buyers",
      (data, extras) => {
        if (Array.isArray(data)) setBuyers(data);
        if (extras?.summary) setBuyersSummary(extras.summary);
      },
    );
    return () => {
      unsub();
      unsubBuyers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDeleteSale = (sale: any) => {
    showDialog(
      tx("Delete this lot?", "Ye lot delete karein?"),
      `Lot #${sale.lotNumber || "—"} • ${sale.buyerName} • ${sale.totalLiveWeightKg} kg • Rs. ${Number(sale.totalAmount || 0).toLocaleString()}\n${tx(
        "The sale/khata entry will be deleted. Buyer payment rows will not be deleted.",
        "Sale/khata entry delete ho jayegi. Buyer payment rows delete nahi hongi.",
      )}`,
      [
        { text: tx("Cancel", "Cancel"), style: "cancel" },
        {
          text: tx("Delete", "Delete"),
          style: "destructive",
          onPress: async () => {
            const prev = sales;
            setSales((cur) =>
              cur.filter((s) => String(s._id || s.id) !== String(sale._id || sale.id)),
            );
            const res = await apiFetch(
              `/api/sales/${encodeURIComponent(sale._id || sale.id)}`,
              { method: "DELETE" },
            );
            if (res.success) {
              invalidateApiCache("/api/sales");
              invalidateApiCache("/api/sheets");
              invalidateApiCache("/api/dashboard");
              invalidateApiCache("/api/batches");
              invalidateApiCache("/api/reports");
              showToast({
                type: "success",
                title: tx("Lot deleted", "Lot delete ho gaya"),
              });
              loadData();
            } else {
              setSales(prev);
              showToast({
                type: "error",
                title: res.error || "Delete failed",
              });
            }
          },
        },
      ],
    );
  };

  // Keep Lot # at next lot for selected shed as data loads
  // (only while form closed, so manual edits are not overwritten)
  useEffect(() => {
    if (!showSaleForm && selectedShedId) {
      setLotNumber(nextLotForShed(selectedShedId));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sales, sheds, selectedShedId, showSaleForm]);

  const handleSelectShed = (shedId: string) => {
    setSelectedShedId(shedId);
    setLotNumber(nextLotForShed(shedId));
    const shed = sheds.find((s) => s._id === shedId);
    const bId = shed?.currentBatch?._id || shed?.currentBatchId;
    if (bId) fetchConsistency(bId);
  };

  const handleCreateSale = async () => {
    const shed = sheds.find((s) => s._id === selectedShedId);
    const batchId = shed?.currentBatch?._id || shed?.currentBatchId;
    if (!batchId) {
      showToast({
        type: "error",
        title: "No Active Batch",
        message: "Selected shed has no active batch to lift birds from.",
      });
      showDialog(
        "Error",
        "Selected shed has no active batch to lift birds from.",
      );
      return;
    }
    if (saleError) {
      showToast({ type: "warning", title: saleError });
      showDialog(tx("Please check", "Check karein"), saleError);
      return;
    }

    setSubmittingSale(true);
    try {
      const res = await apiFetch("/api/sales", {
        method: "POST",
        body: JSON.stringify({
          batchId,
          shedId: selectedShedId,
          lotNumber: parseInt(lotNumber, 10) || 1,
          buyerName: buyerName.trim(),
          buyerPhone: buyerPhone.trim(),
          date: new Date().toISOString().split("T")[0],
          totalLiveWeightKg: numTotalWeight,
          averageWeightKg: numAvgWeight,
          birdsSold: finalBirdsSold,
          isManualBirdCountOverride: isManualOverride,
          overrideReason: isManualOverride ? overrideReason.trim() : undefined,
          ratePerKg: parseFloat(ratePerKg),
          amountPaid: parseFloat(amountPaid) || 0,
          vehicleNo: vehicleNo.trim(),
        }),
      });

      if (res.success) {
        showToast({
          type: "success",
          title: "Sale Invoiced!",
          message: `Lot #${lotNumber} recorded for ${finalBirdsSold} birds (${numTotalWeight} kg).`,
        });
        showDialog(
          "Sale Invoiced",
          `Lot #${lotNumber} recorded for ${finalBirdsSold} birds (${numTotalWeight} kg).`,
        );
        setShowSaleForm(false);
        resetSaleForm();
        loadData();
        fetchConsistency(batchId);
      } else {
        showToast({
          type: "error",
          title: "Save Failed",
          message: res.error || "Failed to save sale",
        });
        showDialog("Error", res.error || "Failed to save sale");
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      showDialog("Error", err.message);
    } finally {
      setSubmittingSale(false);
    }
  };

  const handleAddBuyer = async () => {
    const name = newBuyerName.trim();
    if (name.length < 2) {
      showToast({
        type: "warning",
        title: tx("Buyer name is required", "Buyer naam zaroori hai"),
      });
      return;
    }
    setSubmittingBuyer(true);
    try {
      const res: any = await apiFetch("/api/sales/buyers", {
        method: "POST",
        body: JSON.stringify({
          buyerName: name,
          buyerPhone: newBuyerPhone.trim(),
        }),
      });
      if (res.success) {
        showToast({
          type: res.created === false ? "warning" : "success",
          title:
            res.created === false
              ? tx("This buyer already exists", "Ye buyer pehle se hai")
              : tx("Buyer added", "Buyer add ho gaya"),
        });
        setShowBuyerForm(false);
        setNewBuyerName("");
        setNewBuyerPhone("");
        loadData();
      } else {
        showToast({ type: "error", title: res.error || "Failed" });
      }
    } finally {
      setSubmittingBuyer(false);
    }
  };

  const openBuyerPayment = (buyer: any) => {
    const due = Number(buyer.balanceDue ?? buyer.owedToFarm ?? 0);
    setPaymentSaleId("");
    setPayBuyerName(buyer.buyerName);
    setPayBalanceDue(due);
    setPayAmount(due > 0 ? String(due) : "");
    setShowPaymentModal(true);
  };

  const handleRecordPayment = async () => {
    const amt = parseFloat(payAmount);
    if (!amt || amt <= 0) {
      showToast({
        type: "warning",
        title: "Required Amount",
        message: "Please enter valid payment amount.",
      });
      showDialog("Required", "Please enter valid payment amount.");
      return;
    }
    if (payBalanceDue != null && amt > payBalanceDue) {
      const msg = tx(
        `Payment cannot exceed the balance of Rs. ${payBalanceDue.toLocaleString()}`,
        `Payment balance Rs. ${payBalanceDue.toLocaleString()} se zyada nahi ho sakti`,
      );
      showToast({ type: "warning", title: msg });
      showDialog(tx("Amount too high", "Zyada raqam"), msg);
      return;
    }

    setSubmittingPay(true);
    try {
      const res = await apiFetch("/api/sales/payment", {
        method: "POST",
        body: JSON.stringify({
          // Buyer-level payment has no saleId; lot payment keeps it.
          ...(paymentSaleId ? { saleId: paymentSaleId } : {}),
          buyerName: payBuyerName,
          date: new Date().toISOString().split("T")[0],
          amount: amt,
          paymentMethod: "cash",
        }),
      });

      if (res.success) {
        showToast({
          type: "success",
          title: "Payment Logged!",
          message: "Buyer payment received and balance reduced.",
        });
        showDialog(
          "Payment Logged",
          "Buyer payment received and balance reduced.",
        );
        setShowPaymentModal(false);
        setPayAmount("");
        setPayBalanceDue(null);
        loadData();
      } else {
        showToast({
          type: "error",
          title: "Payment Error",
          message: res.error || "Failed to record payment",
        });
        showDialog("Error", res.error || "Failed to record payment");
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      showDialog("Error", err.message);
    } finally {
      setSubmittingPay(false);
    }
  };

  if (loading && sales.length === 0) {
    return (
      <LoadingScreen
        message={tx("Loading Sales & Lifting Records...", "Lifting Aur Sales Ka Record Load Ho Raha Hai...")}
        subMessage={tx("Fetching buyer payments, consistency checks and lifting logs", "Kharidar ki adayigi, wazan aur lifting ka hisab...")}
      />
    );
  }

  const q = search.trim().toLowerCase();
  const filteredBuyers = buyers.filter(
    (b) =>
      !q ||
      String(b.buyerName || "").toLowerCase().includes(q) ||
      String(b.buyerPhone || "").toLowerCase().includes(q),
  );
  const filteredSales = sales.filter((sale) => {
    if (
      statusFilter !== "all" &&
      String(sale.paymentStatus || "pending") !== statusFilter
    )
      return false;
    if (!q) return true;
    return [sale.buyerName, sale.buyerPhone, sale.lotNumber, sale.vehicleNo, sale.date]
      .map((v) => String(v ?? "").toLowerCase())
      .some((v) => v.includes(q));
  });
  const totals = {
    lotsCount: buyersSummary?.lotsCount ?? sales.length,
    revenue:
      buyersSummary?.revenue ??
      sales.reduce((a, x) => a + (Number(x.totalAmount) || 0), 0),
    cashReceived:
      buyersSummary?.cashReceived ??
      sales.reduce((a, x) => a + (Number(x.amountPaid) || 0), 0),
    receivables:
      buyersSummary?.receivables ??
      Math.max(
        0,
        sales.reduce((a, x) => a + (Number(x.totalAmount) || 0), 0) -
          sales.reduce((a, x) => a + (Number(x.amountPaid) || 0), 0),
      ),
  };
  const buyerSuggestions = buyers
    .filter(
      (b) =>
        !buyerName.trim() ||
        String(b.buyerName || "")
          .toLowerCase()
          .includes(buyerName.trim().toLowerCase()),
    )
    .slice(0, 8);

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
            loadData(true);
          }}
          colors={[colors.primary]}
        />
      }
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Text
            style={{
              color: colors.text,
              fontSize: typography.sizes.xl,
              fontWeight: typography.weights.heavy,
            }}
          >
            {tx("Bird Catching & Lifting Notes", "Gari Bharai & Sale")}
          </Text>
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: typography.sizes.sm,
            }}
          >
            {tx(
              "Partial lifting lots, auto-calculated bird counts, and consistency reconciliation",
              "Choozon ki farokht, wazan aur gari bharai ka mukammal hisab"
            )}
          </Text>
        </View>

        <Button
          testID="new-sale-toggle-btn"
          title="+ New Catching Lot"
          size="sm"
          onPress={() => {
            resetSaleForm();
            setShowSaleForm(true);
          }}
        />
      </View>

      <Card elevated style={{ marginVertical: spacing.sm }}>
        <View style={styles.reconGrid}>
          <View style={styles.reconCell}>
            <Text style={styles.reconVal}>{totals.lotsCount}</Text>
            <Text style={styles.reconLbl}>{tx("Lots", "Lots")}</Text>
          </View>
          <View style={styles.reconCell}>
            <Text style={styles.reconVal}>
              Rs. {Number(totals.revenue || 0).toLocaleString()}
            </Text>
            <Text style={styles.reconLbl}>{tx("Revenue", "Revenue")}</Text>
          </View>
          <View style={styles.reconCell}>
            <Text style={[styles.reconVal, { color: colors.primary }]}>
              Rs. {Number(totals.cashReceived || 0).toLocaleString()}
            </Text>
            <Text style={styles.reconLbl}>
              {tx("Cash received", "Cash wasool")}
            </Text>
          </View>
          <View style={styles.reconCell}>
            <Text style={[styles.reconVal, { color: colors.danger }]}>
              Rs. {Number(totals.receivables || 0).toLocaleString()}
            </Text>
            <Text style={styles.reconLbl}>
              {tx("Receivables", "Baqaya (lene hain)")}
            </Text>
          </View>
        </View>
      </Card>

      <Input
        label={tx("Search", "Search")}
        placeholder={tx(
          "Buyer, phone, lot, vehicle, date…",
          "Buyer, phone, lot, gaari, tareekh…",
        )}
        value={search}
        onChangeText={setSearch}
      />

      {/* Buyers (including zero-lot buyers) */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          marginVertical: 8,
        }}
      >
        <Text
          style={{
            color: colors.text,
            fontSize: typography.sizes.md,
            fontWeight: typography.weights.bold,
          }}
        >
          {tx("Buyers", "Buyers")} ({filteredBuyers.length})
        </Text>
        <Button
          title={tx("+ Add Buyer", "+ Buyer Add")}
          size="sm"
          variant="outline"
          onPress={() => setShowBuyerForm(true)}
        />
      </View>

      {filteredBuyers.length === 0 ? (
        <Text style={{ color: colors.textMuted, marginBottom: 8 }}>
          {q
            ? tx("No buyer found for this search", "Search se koi buyer nahi mila")
            : tx("No buyers yet — add the first with Add Buyer", "Abhi koi buyer nahi — Add Buyer se pehla add karein")}
        </Text>
      ) : null}

      {filteredBuyers.slice(0, buyersPage.visibleCount).map((b) => {
        const due = Number(b.balanceDue ?? b.owedToFarm ?? 0);
        return (
          <Card
            key={b.id || b.buyerName}
            elevated
            style={{ marginVertical: 6 }}
          >
            <Text
              style={{ color: colors.text, fontWeight: "700", fontSize: 15 }}
            >
              {b.buyerName}
              {b.buyerPhone ? (
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  {"  "}
                  {b.buyerPhone}
                </Text>
              ) : null}
            </Text>
            <Text
              style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}
            >
              Billed Rs. {Number(b.totalBilled || 0).toLocaleString()} · Paid
              Rs. {Number(b.totalPaid || 0).toLocaleString()} ·{" "}
              <Text
                style={{
                  color: due > 0 ? colors.danger : colors.textSecondary,
                  fontWeight: "700",
                }}
              >
                Balance Rs. {due.toLocaleString()}
              </Text>
              {b.lotsCount != null ? ` · ${b.lotsCount} lots` : ""}
            </Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              <Button
                title={tx("Receive Payment", "Payment Wasool")}
                variant="outline"
                size="sm"
                disabled={due <= 0}
                onPress={() => openBuyerPayment(b)}
                style={{ flex: 1 }}
              />
              <Button
                title={tx("Khata", "Khata")}
                variant="outline"
                size="sm"
                onPress={() =>
                  router.push(
                    `/(admin)/sheets/buyer-khata?buyer=${encodeURIComponent(b.buyerName)}` as any,
                  )
                }
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        );
      })}
      <LoadMoreFooter shown={Math.min(buyersPage.visibleCount, filteredBuyers.length)} total={filteredBuyers.length} onLoadMore={buyersPage.loadMore} />

      <FormModal
        visible={showBuyerForm}
        title={tx("Add Buyer", "Buyer Add")}
        onClose={() => setShowBuyerForm(false)}
      >
        <Input
          label={tx("Buyer / Dealer Name", "Buyer ka naam")}
          placeholder="e.g. Ali"
          value={newBuyerName}
          onChangeText={setNewBuyerName}
        />
        <Input
          label={tx("Buyer Phone", "Buyer phone")}
          value={newBuyerPhone}
          onChangeText={setNewBuyerPhone}
          keyboardType="phone-pad"
        />
        <Button
          title={tx("Add Buyer", "Buyer Add")}
          onPress={handleAddBuyer}
          loading={submittingBuyer}
          disabled={newBuyerName.trim().length < 2 || submittingBuyer}
        />
      </FormModal>

      {/* Flock Reconciliation & Consistency Card */}
      {consistencyData && (
        <Card
          elevated
          testID="lifting-consistency-card"
          style={{
            marginVertical: spacing.sm,
            borderColor: consistencyData.isConsistent
              ? colors.primary
              : colors.warning,
            borderWidth: 1.5,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Text
              style={{ fontWeight: "700", color: colors.text, fontSize: 14 }}
            >
              Flock Lifting Reconciliation ({consistencyData.batchNumber})
            </Text>
            <Badge
              testID="consistency-status-badge"
              label={
                consistencyData.isConsistent ? "RECONCILED" : "DISCREPANCY"
              }
              variant={consistencyData.isConsistent ? "success" : "warning"}
              size="sm"
            />
          </View>

          <View style={styles.reconGrid}>
            <View style={styles.reconCell}>
              <Text style={styles.reconVal}>
                {consistencyData.chicksPlaced?.toLocaleString()}
              </Text>
              <Text style={styles.reconLbl}>Placed</Text>
            </View>
            <View style={styles.reconCell}>
              <Text style={[styles.reconVal, { color: colors.danger }]}>
                -{consistencyData.totalMortality}
              </Text>
              <Text style={styles.reconLbl}>Mortality</Text>
            </View>
            <View style={styles.reconCell}>
              <Text style={[styles.reconVal, { color: colors.primary }]}>
                -{consistencyData.totalLifted}
              </Text>
              <Text style={styles.reconLbl}>Total Lifted</Text>
            </View>
            <View style={styles.reconCell}>
              <Text style={[styles.reconVal, { color: colors.text }]}>
                ={consistencyData.reportedRemaining}
              </Text>
              <Text style={styles.reconLbl}>Remaining</Text>
            </View>
          </View>

          {consistencyData.warning && (
            <Text
              testID="lifting-warning-text"
              style={{
                color: colors.warning,
                fontSize: 12,
                marginTop: 6,
                fontStyle: "italic",
              }}
            >
              {consistencyData.warning}
            </Text>
          )}
        </Card>
      )}

      {/* Sale / Lifting Form (pop-up) */}
      <FormModal
        visible={showSaleForm}
        title="Record Catching (Lifting) Lot"
        onClose={() => setShowSaleForm(false)}
      >
        <View testID="lifting-sale-form">
          <Text
            style={{
              color: colors.text,
              fontSize: 12,
              fontWeight: "600",
              marginBottom: 6,
            }}
          >
            Select Shed to Lift From:
          </Text>
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 10 }}
          >
            {sheds.map((s) => (
              <TouchableOpacity
                key={s._id}
                onPress={() => handleSelectShed(s._id)}
                testID={`select-shed-${s._id}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor:
                      selectedShedId === s._id
                        ? colors.primary
                        : colors.surface,
                    borderColor:
                      selectedShedId === s._id ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color:
                      selectedShedId === s._id ? colors.white : colors.text,
                    fontSize: 12,
                    fontWeight: "600",
                  }}
                >
                  {s.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View
            style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}
          >
            <View style={{ flex: 1, minWidth: 90 }}>
              <Input
                testID="lot-number-input"
                label="Lot #"
                value={lotNumber}
                onChangeText={setLotNumber}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 2, minWidth: 180 }}>
              <Input
                testID="buyer-name-input"
                label="Buyer / Dealer Name"
                placeholder="e.g. Haji Aslam Chicken Merchant"
                value={buyerName}
                onChangeText={setBuyerName}
              />
            </View>
          </View>

          {buyerSuggestions.length > 0 ? (
            <View
              style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 10 }}
            >
              {buyerSuggestions.map((b) => (
                <TouchableOpacity
                  key={b.id || b.buyerName}
                  onPress={() => {
                    setBuyerName(b.buyerName);
                    if (b.buyerPhone) setBuyerPhone(b.buyerPhone);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor:
                        buyerName === b.buyerName
                          ? colors.primary
                          : colors.surface,
                      borderColor:
                        buyerName === b.buyerName
                          ? colors.primary
                          : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color:
                        buyerName === b.buyerName ? colors.white : colors.text,
                      fontSize: 12,
                      fontWeight: "600",
                    }}
                  >
                    {b.buyerName}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          <Input
            testID="buyer-phone-input"
            label="Buyer Phone"
            value={buyerPhone}
            onChangeText={setBuyerPhone}
            keyboardType="phone-pad"
          />

          {/* Catching Auto-computation Fields: Total Weight & Avg Weight */}
          <View
            style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}
          >
            <View style={{ flex: 1, minWidth: 140 }}>
              <Input
                testID="total-weight-input"
                label="Total Live Weight (kg)"
                value={totalLiveWeightKg}
                onChangeText={setTotalLiveWeightKg}
                keyboardType="decimal-pad"
                suffix="kg"
              />
            </View>
            <View style={{ flex: 1, minWidth: 140 }}>
              <Input
                testID="avg-weight-input"
                label="Average Weight (kg)"
                value={averageWeightKg}
                onChangeText={setAverageWeightKg}
                keyboardType="decimal-pad"
                suffix="kg/bird"
              />
            </View>
          </View>

          {/* Auto Computed Birds Badge */}
          <View
            style={[styles.autoBirdsCard, { backgroundColor: colors.surface }]}
          >
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
              Computed Birds = Total Weight / Avg Weight:
            </Text>
            <Text
              testID="computed-birds-text"
              style={{
                color: colors.primary,
                fontSize: 20,
                fontWeight: "800",
                marginTop: 2,
              }}
            >
              {liftingCalc.calculatedBirds} birds
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>
              {numTotalWeight} kg ÷ {numAvgWeight} kg ={" "}
              {liftingCalc.calculatedBirds} birds
            </Text>
          </View>

          {/* Manual Override Option */}
          <View style={styles.overrideRow}>
            <Text
              style={{ color: colors.text, fontWeight: "600", fontSize: 13 }}
            >
              Manually override bird count?
            </Text>
            <Switch
              testID="override-switch"
              value={isManualOverride}
              onValueChange={setIsManualOverride}
            />
          </View>

          {isManualOverride && (
            <View style={{ marginBottom: 6 }}>
              <Input
                testID="override-count-input"
                label="Verified Bird Count"
                value={overrideBirdCount}
                onChangeText={setOverrideBirdCount}
                keyboardType="numeric"
                suffix="birds"
              />
              <Input
                testID="override-reason-input"
                label="Reason for Override"
                placeholder="e.g. Coop head count verified by weighbridge supervisor"
                value={overrideReason}
                onChangeText={setOverrideReason}
              />
            </View>
          )}

          <Input
            testID="rate-per-kg-input"
            label="Rate Per Kg (PKR - Manually Editable)"
            value={ratePerKg}
            onChangeText={setRatePerKg}
            keyboardType="decimal-pad"
            suffix="Rs./kg"
          />

          <View
            style={[
              styles.invoicePreview,
              {
                backgroundColor: colors.surface,
                borderRadius: 8,
                padding: 10,
                marginVertical: 6,
              },
            ]}
          >
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              Total Invoiced Amount ({finalBirdsSold} birds @ Rs. {ratePerKg}
              /kg):
            </Text>
            <Text
              testID="total-invoice-amount-text"
              style={{ color: colors.primary, fontSize: 20, fontWeight: "800" }}
            >
              Rs. {totalCalculatedAmount.toLocaleString()}
            </Text>
          </View>

          <Input
            testID="amount-paid-input"
            label="Amount Paid Upfront"
            value={amountPaid}
            onChangeText={setAmountPaid}
            keyboardType="decimal-pad"
            suffix="Rs."
          />
          <Input
            testID="vehicle-no-input"
            label={tx("Vehicle Number", "Gaari Ka Number")}
            value={vehicleNo}
            onChangeText={setVehicleNo}
          />

          {saleError ? (
            <Text
              style={{ color: colors.danger, fontSize: 12, marginBottom: 8 }}
            >
              {saleError}
            </Text>
          ) : null}
          <Button
            testID="submit-sale-btn"
            title="Confirm Catching Lot Sale"
            onPress={handleCreateSale}
            loading={submittingSale}
            disabled={Boolean(saleError) || submittingSale}
          />
        </View>
      </FormModal>

      {/* Payment Installment Form (pop-up) */}
      <FormModal
        visible={showPaymentModal}
        title="Record Buyer Installment Payment"
        onClose={() => setShowPaymentModal(false)}
      >
        <View testID="payment-modal">
          <Text style={{ color: colors.text, fontSize: 13, marginBottom: 4 }}>
            Buyer: <Text style={{ fontWeight: "700" }}>{payBuyerName}</Text>
          </Text>
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: 12,
              marginBottom: 8,
            }}
          >
            {tx("Balance due", "Baqaya")}: Rs.{" "}
            {(payBalanceDue ??
              summarizeSales(
                sales.filter(
                  (s) =>
                    String(s.buyerName || "").toLowerCase() ===
                    String(payBuyerName || "").toLowerCase(),
                ),
              ).receivables
            ).toLocaleString()}
          </Text>

          <Input
            label="Payment Amount (PKR)"
            value={payAmount}
            onChangeText={setPayAmount}
            keyboardType="decimal-pad"
            suffix="Rs."
          />

          <View style={{ flexDirection: "row", marginTop: 8 }}>
            <Button
              title="Cancel"
              variant="outline"
              size="sm"
              onPress={() => setShowPaymentModal(false)}
              style={{ flex: 1, marginRight: 6 }}
            />
            <Button
              title="Save Payment"
              size="sm"
              onPress={handleRecordPayment}
              loading={submittingPay}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </FormModal>

      {/* Sales Invoices List */}
      <Text
        style={{
          color: colors.text,
          fontSize: typography.sizes.md,
          fontWeight: typography.weights.bold,
          marginVertical: 8,
        }}
      >
        Recent Catching Lots & Invoices ({filteredSales.length}
        {filteredSales.length !== sales.length ? ` / ${sales.length}` : ""})
      </Text>

      <View style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 4 }}>
        {(["all", "pending", "partial", "paid"] as const).map((f) => (
          <TouchableOpacity
            key={f}
            onPress={() => setStatusFilter(f)}
            style={[
              styles.chip,
              {
                backgroundColor:
                  statusFilter === f ? colors.primary : colors.surface,
                borderColor:
                  statusFilter === f ? colors.primary : colors.border,
              },
            ]}
          >
            <Text
              style={{
                color: statusFilter === f ? colors.white : colors.text,
                fontSize: 12,
                fontWeight: "600",
                textTransform: "capitalize",
              }}
            >
              {f}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {filteredSales.length === 0 ? (
        <Text style={{ color: colors.textMuted, marginVertical: 8 }}>
          {sales.length === 0
            ? tx("No catching lots yet", "Abhi koi catching lot nahi")
            : tx("No lot found for this search/filter", "Search/filter se koi lot nahi mila")}
        </Text>
      ) : null}

      {filteredSales.slice(0, salesPage.visibleCount).map((sale) => (
        <Card key={sale._id} elevated style={{ marginVertical: 6 }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <View>
              <Text
                style={{
                  color: colors.text,
                  fontWeight: "700",
                  fontSize: 15,
                }}
              >
                Lot #{sale.lotNumber || "—"} • {sale.buyerName}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                {sale.date} • Shed: {sale.shedId?.name || "Shed"}
              </Text>
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Badge
                label={(sale.paymentStatus || "pending").toUpperCase()}
                variant={
                  sale.paymentStatus === "paid"
                    ? "success"
                    : sale.paymentStatus === "partial"
                      ? "warning"
                      : "danger"
                }
                size="sm"
              />
              <Button
                title={tx("Delete", "Delete")}
                variant="outline"
                size="sm"
                onPress={() => handleDeleteSale(sale)}
              />
            </View>
          </View>

          <View style={styles.metricsRow}>
            <View style={styles.metricItem}>
              <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                Live Weight
              </Text>
              <Text
                style={{
                  color: colors.text,
                  fontWeight: "700",
                  fontSize: 14,
                }}
              >
                {sale.totalLiveWeightKg} kg
              </Text>
            </View>

            <View style={styles.metricItem}>
              <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                Rate / kg
              </Text>
              <Text
                style={{
                  color: colors.text,
                  fontWeight: "700",
                  fontSize: 14,
                }}
              >
                Rs. {sale.ratePerKg}
              </Text>
            </View>
          </View>

          <View
            style={[styles.invoiceDetails, { borderTopColor: colors.border }]}
          >
            <View
              style={{ flexDirection: "row", justifyContent: "space-between" }}
            >
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                Invoiced: Rs. {sale.totalAmount?.toLocaleString()}
              </Text>
              <Text
                style={{
                  color: colors.success,
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                Paid: Rs. {sale.amountPaid?.toLocaleString() || "0"}
              </Text>
            </View>

            {sale.balanceAmount > 0 && (
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: 4,
                }}
              >
                <Text
                  style={{
                    color: colors.danger,
                    fontWeight: "700",
                    fontSize: 13,
                  }}
                >
                  Balance Due: Rs. {sale.balanceAmount?.toLocaleString()}
                </Text>

                <Button
                  title="Receive Payment"
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    setPaymentSaleId(sale._id || sale.id);
                    setPayBuyerName(sale.buyerName);
                    setPayBalanceDue(Number(sale.balanceAmount) || 0);
                    setPayAmount(sale.balanceAmount.toString());
                    setShowPaymentModal(true);
                  }}
                />
              </View>
            )}
          </View>
        </Card>
      ))}
      <LoadMoreFooter shown={Math.min(salesPage.visibleCount, filteredSales.length)} total={filteredSales.length} onLoadMore={salesPage.loadMore} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 60,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 8,
  },
  reconGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  reconCell: {
    alignItems: "center",
  },
  reconVal: {
    fontWeight: "800",
    fontSize: 15,
  },
  reconLbl: {
    fontSize: 10,
    color: "#6B7280",
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    marginRight: 8,
    marginBottom: 6,
  },
  autoBirdsCard: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    marginVertical: 6,
  },
  overrideRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginVertical: 6,
    paddingHorizontal: 4,
  },
  invoicePreview: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
  },
  metricsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
    paddingTop: 8,
  },
  metricItem: {
    alignItems: "center",
    flex: 1,
  },
  invoiceDetails: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
  },
});
