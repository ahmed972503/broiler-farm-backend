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
} from "../../../src/api/client";
import { calculateLiftingBirds, summarizeSales } from "@broiler/shared";
import { useTranslation } from "react-i18next";
import { showDialog } from "../../../src/components/ui/AppDialog";

export default function SalesScreen() {
  const { colors, typography, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const cachedSales = getCachedApiData("/api/sales");
  const [sales, setSales] = useState<any[]>(cachedSales || []);
  const [sheds, setSheds] = useState<any[]>(getCachedApiData("/api/sheds") || []);
  const [loading, setLoading] = useState(!cachedSales);
  const [refreshing, setRefreshing] = useState(false);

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
  const [totalLiveWeightKg, setTotalLiveWeightKg] = useState("3475");
  const [averageWeightKg, setAverageWeightKg] = useState("2.25");
  const [isManualOverride, setIsManualOverride] = useState(false);
  const [overrideBirdCount, setOverrideBirdCount] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [ratePerKg, setRatePerKg] = useState("380"); // Manually editable
  const [amountPaid, setAmountPaid] = useState("1000000");
  const [vehicleNo, setVehicleNo] = useState("");
  const [submittingSale, setSubmittingSale] = useState(false);

  // Payment installment modal
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentSaleId, setPaymentSaleId] = useState("");
  const [payBuyerName, setPayBuyerName] = useState("");
  const [payAmount, setPayAmount] = useState("");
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

  const loadData = async () => {
    try {
      // Force fresh: a deleted khata sale must never reappear here from
      // the persistent cache as an orphan lot.
      const [salesRes, shedRes] = await Promise.all([
        apiFetch("/api/sales", { forceRefresh: true }),
        apiFetch("/api/sheds"),
      ]);
      if (salesRes.success && salesRes.data) setSales(salesRes.data);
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
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDeleteSale = (sale: any) => {
    showDialog(
      tx("Delete this lot?", "Ye lot delete karein?"),
      `Lot #${sale.lotNumber || "—"} • ${sale.buyerName} • ${sale.totalLiveWeightKg} kg • Rs. ${Number(sale.totalAmount || 0).toLocaleString()}\n${tx(
        "Sale/khata entry delete ho jayegi. Buyer payment rows delete nahi hongi.",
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
    if (!buyerName.trim()) {
      showToast({
        type: "warning",
        title: "Required Field",
        message: "Buyer name is required.",
      });
      showDialog("Required", "Buyer name is required.");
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

  const handleRecordPayment = async () => {
    if (!payAmount || parseFloat(payAmount) <= 0) {
      showToast({
        type: "warning",
        title: "Required Amount",
        message: "Please enter valid payment amount.",
      });
      showDialog("Required", "Please enter valid payment amount.");
      return;
    }

    setSubmittingPay(true);
    try {
      const res = await apiFetch("/api/sales/payment", {
        method: "POST",
        body: JSON.stringify({
          saleId: paymentSaleId,
          buyerName: payBuyerName,
          date: new Date().toISOString().split("T")[0],
          amount: parseFloat(payAmount),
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
            loadData();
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
            setLotNumber(nextLotForShed(selectedShedId));
            setShowSaleForm(true);
          }}
        />
      </View>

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

          <Input
            testID="buyer-phone-input"
            label="Buyer Phone"
            placeholder="0300-1234567"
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
                placeholder={liftingCalc.calculatedBirds.toString()}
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
            placeholder="e.g. LES-1234"
            value={vehicleNo}
            onChangeText={setVehicleNo}
          />

          <Button
            testID="submit-sale-btn"
            title="Confirm Catching Lot Sale"
            onPress={handleCreateSale}
            loading={submittingSale}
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
            {tx("Buyer total due (Khata)", "Buyer total baqi (Khata)")}: Rs.{" "}
            {summarizeSales(
              sales.filter(
                (s) =>
                  String(s.buyerName || "").toLowerCase() ===
                  String(payBuyerName || "").toLowerCase(),
              ),
            ).receivables.toLocaleString()}
          </Text>

          <Input
            label="Payment Amount (PKR)"
            placeholder="e.g. 500000"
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
        Recent Catching Lots & Invoices ({sales.length})
      </Text>

      {sales.map((sale) => (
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
                    setPaymentSaleId(sale._id);
                    setPayBuyerName(sale.buyerName);
                    setPayAmount(sale.balanceAmount.toString());
                    setShowPaymentModal(true);
                  }}
                />
              </View>
            )}
          </View>
        </Card>
      ))}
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
