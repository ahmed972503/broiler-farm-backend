import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  Alert,
  Modal,
  TouchableOpacity,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTheme } from "../../../src/theme";
import {
  Card,
  Badge,
  Button,
  Input,
  StatCard,
  showToast,
  DatePickerField,
  addDaysToISO,
  getTodayISO,
  LoadingScreen,
} from "../../../src/components/ui";
import { apiFetch, getCachedApiData } from "../../../src/api/client";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

export default function BatchDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);
  const router = useRouter();

  const cachedBatch = getCachedApiData(`/api/batches/${id}`);
  const [batch, setBatch] = useState<any>(cachedBatch);
  const [loading, setLoading] = useState(!cachedBatch);
  const [refreshing, setRefreshing] = useState(false);

  // Edit batch modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editBatchNumber, setEditBatchNumber] = useState("");
  const [editChicksPlaced, setEditChicksPlaced] = useState("");
  const [editChickRate, setEditChickRate] = useState("");
  const [editPlacementDate, setEditPlacementDate] = useState("");
  const [editExpectedCloseDate, setEditExpectedCloseDate] = useState("");
  const [editSupplier, setEditSupplier] = useState("");
  const [editBreed, setEditBreed] = useState("Cobb 500");
  const [savingEdit, setSavingEdit] = useState(false);

  // Close batch modal state
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [closeDate, setCloseDate] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [finalMortalityAdj, setFinalMortalityAdj] = useState("0");
  const [finalCullsAdj, setFinalCullsAdj] = useState("0");
  const [closeNotes, setCloseNotes] = useState("Flock lifted and completed");
  const [closing, setClosing] = useState(false);

  const loadBatch = async () => {
    try {
      const res = await apiFetch(`/api/batches/${id}`);
      if (res.success && res.data) {
        setBatch(res.data);
      }
    } catch (err) {
      console.warn(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadBatch();
  }, [id]);

  const handleOpenEditModal = () => {
    if (!batch) return;
    setEditBatchNumber(batch.batchNumber || "");
    setEditChicksPlaced(String(batch.chicksPlaced || ""));
    setEditChickRate(String(batch.chickRate || ""));
    const pDate = batch.placementDate
      ? String(batch.placementDate).split("T")[0]
      : getTodayISO();
    const cDate = batch.expectedCloseDate
      ? String(batch.expectedCloseDate).split("T")[0]
      : addDaysToISO(pDate, 42);
    setEditPlacementDate(pDate);
    setEditExpectedCloseDate(cDate);
    setEditSupplier(batch.supplier || "");
    setEditBreed(batch.breed || "Cobb 500");
    setShowEditModal(true);
  };

  const handleSaveEditBatch = async () => {
    if (!editBatchNumber.trim()) {
      Alert.alert(
        "Error",
        tx("Please enter batch number", "Flock number darj karein"),
      );
      return;
    }
    const chicks = parseInt(editChicksPlaced, 10);
    if (isNaN(chicks) || chicks <= 0) {
      Alert.alert(
        "Error",
        tx("Please enter valid chicks count", "Choozon ki sahi tadaad darj karein"),
      );
      return;
    }
    const rate = parseFloat(editChickRate);
    if (isNaN(rate) || rate < 0) {
      Alert.alert(
        "Error",
        tx("Please enter valid chick rate", "Choozay ka rate sahi darj karein"),
      );
      return;
    }

    setSavingEdit(true);
    try {
      const res = await apiFetch(`/api/batches/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          batchNumber: editBatchNumber.trim(),
          chicksPlaced: chicks,
          chickRate: rate,
          placementDate: editPlacementDate,
          expectedCloseDate: editExpectedCloseDate,
          supplier: editSupplier.trim(),
          breed: editBreed.trim(),
        }),
      });

      if (res.success && res.data) {
        showToast({
          type: "success",
          title: tx("Flock Updated", "Flock Mahfooz Ho Gya"),
          message: tx(
            "Flock details updated successfully",
            "Flock ki maloomat tabdeel ho chuki hain",
          ),
        });
        Alert.alert(
          tx("Success", "Kamyabi"),
          tx(
            "Flock details updated successfully!",
            "Flock ki maloomat kamyabi se tabdeel ho chuki hain!",
          ),
        );
        setBatch(res.data);
        setShowEditModal(false);
      } else {
        Alert.alert("Error", res.error || "Failed to update flock");
      }
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to update flock");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCloseBatch = async () => {
    setClosing(true);
    try {
      const res = await apiFetch(`/api/batches/${id}/close`, {
        method: "POST",
        body: JSON.stringify({
          closedAt: closeDate,
          finalMortalityAdjustment: parseInt(finalMortalityAdj, 10) || 0,
          finalCullsAdjustment: parseInt(finalCullsAdj, 10) || 0,
          notes: closeNotes,
        }),
      });

      if (res.success && res.data) {
        showToast({
          type: "success",
          title: "Batch Closed!",
          message: "Final FCR, production costs, and net profit calculated.",
        });
        Alert.alert(
          "Batch Closed!",
          "Final FCR, production costs, and net profit calculated.",
        );
        setBatch(res.data);
        setShowCloseModal(false);
      } else {
        showToast({
          type: "error",
          title: "Close Error",
          message: res.error || "Failed to close batch",
        });
        Alert.alert("Error", res.error || "Failed to close batch");
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      Alert.alert("Error", err.message);
    } finally {
      setClosing(false);
    }
  };

  const summary = batch?.closeSummary;

  if (loading && !batch) {
    return (
      <LoadingScreen
        message={tx("Loading Flock Details...", "Flock Ki Maloomat Load Ho Rahi Hain...")}
        subMessage={tx("Fetching breed, placement and performance data", "Nasal, choozon aur performance ka record...")}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.container, { padding: spacing.base }]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadBatch();
          }}
          colors={[colors.primary]}
        />
      }
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12,
        }}
      >
        <View style={{ flex: 1, marginRight: 8 }}>
          <Text
            style={{
              color: colors.text,
              fontSize: typography.sizes.xl,
              fontWeight: typography.weights.heavy,
            }}
          >
            {batch?.batchNumber || "Flock Details"}
          </Text>
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: typography.sizes.sm,
            }}
          >
            {batch?.shedId?.name || "Shed"} • Placed:{" "}
            {batch?.chicksPlaced?.toLocaleString()} ({batch?.breed})
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {batch?.status === "active" && (
            <TouchableOpacity
              onPress={handleOpenEditModal}
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: colors.primary,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: borderRadius.md,
              }}
            >
              <Ionicons
                name="pencil"
                size={14}
                color={colors.white}
                style={{ marginRight: 4 }}
              />
              <Text
                style={{
                  color: colors.white,
                  fontWeight: "700",
                  fontSize: 12,
                }}
              >
                {tx("Edit Flock", "Tafseel Tabdeel")}
              </Text>
            </TouchableOpacity>
          )}

          <Badge
            label={batch?.status?.toUpperCase() || "ACTIVE"}
            variant={batch?.status === "active" ? "success" : "neutral"}
          />
        </View>
      </View>

      {/* Flock Placement Details Card */}
      <Card elevated style={{ marginBottom: spacing.md }}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 10,
          }}
        >
          <Text
            style={{
              color: colors.text,
              fontWeight: "700",
              fontSize: 15,
            }}
          >
            {tx("Flock Placement Information", "Flock Ki Bunyadi Maloomat")}
          </Text>
          {batch?.status === "active" && (
            <TouchableOpacity
              onPress={handleOpenEditModal}
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingVertical: 2,
                paddingHorizontal: 8,
                backgroundColor: colors.surface,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              <Ionicons name="create-outline" size={14} color={colors.primary} />
              <Text
                style={{
                  color: colors.primary,
                  fontSize: 12,
                  fontWeight: "600",
                  marginLeft: 4,
                }}
              >
                {tx("Edit", "Tabdeel")}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.breakdownRow}>
          <Text style={{ color: colors.textSecondary }}>{tx("Shed", "Shed")}:</Text>
          <Text style={{ color: colors.text, fontWeight: "600" }}>
            {batch?.shedId?.name || "Shed"}
          </Text>
        </View>

        <View style={styles.breakdownRow}>
          <Text style={{ color: colors.textSecondary }}>{tx("Breed", "Nasal / Breed")}:</Text>
          <Text style={{ color: colors.text, fontWeight: "600" }}>
            {batch?.breed || "Cobb 500"}
          </Text>
        </View>

        <View style={styles.breakdownRow}>
          <Text style={{ color: colors.textSecondary }}>{tx("Supplier / Hatchery", "Hatchery / Supplier")}:</Text>
          <Text style={{ color: colors.text, fontWeight: "600" }}>
            {batch?.supplier || "N/A"}
          </Text>
        </View>

        <View style={styles.breakdownRow}>
          <Text style={{ color: colors.textSecondary }}>{tx("Chicks Placed", "Kul Choozay")}:</Text>
          <Text style={{ color: colors.text, fontWeight: "700" }}>
            {batch?.chicksPlaced?.toLocaleString()} birds
          </Text>
        </View>

        <View style={styles.breakdownRow}>
          <Text style={{ color: colors.textSecondary }}>{tx("Chick Rate", "Choozay Ka Rate")}:</Text>
          <Text style={{ color: colors.text, fontWeight: "600" }}>
            Rs. {batch?.chickRate || 0}
          </Text>
        </View>

        <View style={styles.breakdownRow}>
          <Text style={{ color: colors.textSecondary }}>{tx("Total Chick Cost", "Kul Choozon Ka Kharcha")}:</Text>
          <Text style={{ color: colors.primary, fontWeight: "700" }}>
            Rs. {(batch?.initialCost || (batch?.chicksPlaced * (batch?.chickRate || 0)) || 0).toLocaleString()}
          </Text>
        </View>

        <View style={styles.breakdownRow}>
          <Text style={{ color: colors.textSecondary }}>{tx("Placement Date", "Shuru Tareekh")}:</Text>
          <Text style={{ color: colors.text, fontWeight: "600" }}>
            {batch?.placementDate ? String(batch.placementDate).split("T")[0] : "N/A"}
          </Text>
        </View>

        <View style={styles.breakdownRow}>
          <Text style={{ color: colors.textSecondary }}>{tx("Expected Close Date", "Mutawaqqa Khatam Tareekh")}:</Text>
          <Text style={{ color: colors.text, fontWeight: "600" }}>
            {batch?.expectedCloseDate ? String(batch.expectedCloseDate).split("T")[0] : "N/A"}
          </Text>
        </View>
      </Card>

      {/* If Closed, display Final Performance Summary */}
      {summary ? (
        <View style={{ marginBottom: spacing.lg }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginBottom: 8,
            }}
          >
            <Ionicons
              name="ribbon-outline"
              size={22}
              color={colors.primary}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{
                color: colors.primary,
                fontSize: typography.sizes.lg,
                fontWeight: typography.weights.bold,
              }}
            >
              Harvest Performance Summary
            </Text>
          </View>

          <View style={styles.gridRow}>
            <View style={styles.gridCol2}>
              <StatCard
                title="Feed Conversion (FCR)"
                value={summary.fcr}
                subtitle={`${summary.totalFeedConsumedKg?.toLocaleString()} kg consumed`}
                badgeLabel="FCR"
                badgeVariant="success"
              />
            </View>
            <View style={styles.gridCol2}>
              <StatCard
                title="Net Profit"
                value={`Rs. ${(summary.netProfit || 0).toLocaleString()}`}
                subtitle={`Revenue Rs. ${(summary.totalSalesRevenue || 0).toLocaleString()}`}
                badgeLabel="Profit"
                badgeVariant={summary.netProfit >= 0 ? "success" : "danger"}
              />
            </View>
          </View>

          <View style={[styles.gridRow, { marginTop: 8 }]}>
            <View style={styles.gridCol3}>
              <StatCard
                title="Production Cost / kg"
                value={`Rs. ${summary.costPerKgSold}`}
                subtitle="Cost per kg live"
              />
            </View>
            <View style={styles.gridCol3}>
              <StatCard
                title="EPEF Index"
                value={summary.epef}
                subtitle="European efficiency"
                badgeLabel="EPEF"
                badgeVariant="info"
              />
            </View>
            <View style={styles.gridCol3}>
              <StatCard
                title="Livability %"
                value={`${summary.livabilityPercent}%`}
                subtitle={`${summary.totalBirdsSold} birds sold`}
              />
            </View>
          </View>

          <Card elevated style={{ marginTop: spacing.md }}>
            <Text
              style={{
                color: colors.text,
                fontWeight: "700",
                fontSize: 15,
                marginBottom: 8,
              }}
            >
              Financial Breakdown
            </Text>
            <View style={styles.breakdownRow}>
              <Text style={{ color: colors.textSecondary }}>
                Chick Purchase Cost:
              </Text>
              <Text style={{ color: colors.text, fontWeight: "600" }}>
                Rs. {summary.totalChickCost?.toLocaleString()}
              </Text>
            </View>
            <View style={styles.breakdownRow}>
              <Text style={{ color: colors.textSecondary }}>Feed Cost:</Text>
              <Text style={{ color: colors.text, fontWeight: "600" }}>
                Rs. {summary.totalFeedCost?.toLocaleString()}
              </Text>
            </View>
            <View style={styles.breakdownRow}>
              <Text style={{ color: colors.textSecondary }}>
                Medicines & Vaccines:
              </Text>
              <Text style={{ color: colors.text, fontWeight: "600" }}>
                Rs. {summary.totalMedicineCost?.toLocaleString()}
              </Text>
            </View>
            <View style={styles.breakdownRow}>
              <Text style={{ color: colors.textSecondary }}>
                Other Expenses:
              </Text>
              <Text style={{ color: colors.text, fontWeight: "600" }}>
                Rs. {summary.totalOtherExpenses?.toLocaleString()}
              </Text>
            </View>
            <View
              style={[
                styles.breakdownRow,
                {
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                  paddingTop: 6,
                  marginTop: 4,
                },
              ]}
            >
              <Text style={{ color: colors.text, fontWeight: "700" }}>
                Total Batch Cost:
              </Text>
              <Text style={{ color: colors.danger, fontWeight: "700" }}>
                Rs. {summary.totalBatchCost?.toLocaleString()}
              </Text>
            </View>
          </Card>
        </View>
      ) : null}

      {/* Active Flock Actions */}
      {batch?.status === "active" ? (
        <Card elevated>
          <Text
            style={{
              color: colors.text,
              fontWeight: "700",
              fontSize: 16,
              marginBottom: 4,
            }}
          >
            Flock Lifecycle Actions
          </Text>
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: 13,
              marginBottom: 14,
            }}
          >
            Harvest flock, compute final FCR, cost per kg, and net profit.
          </Text>

          {!showCloseModal ? (
            <Button
              title={tx("Harvest & Close Flock", "Flock Harvest Aur Mukammal Karein")}
              variant="danger"
              size="lg"
              onPress={() => setShowCloseModal(true)}
            />
          ) : (
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: colors.border,
                paddingTop: 14,
              }}
            >
              <Text
                style={{
                  color: colors.danger,
                  fontWeight: "700",
                  fontSize: 14,
                  marginBottom: 8,
                }}
              >
                Confirm Batch Closure & Harvest
              </Text>
              <DatePickerField
                label={tx("Harvest / Close Date", "Flock Harvest / Khatam Tareekh")}
                value={closeDate}
                onChangeDate={setCloseDate}
              />
              <Input
                label="Final Mortality Adjustment (Birds)"
                value={finalMortalityAdj}
                onChangeText={setFinalMortalityAdj}
                keyboardType="numeric"
              />
              <Input
                label="Final Culls Adjustment (Birds)"
                value={finalCullsAdj}
                onChangeText={setFinalCullsAdj}
                keyboardType="numeric"
              />
              <Input
                label="Harvest Notes"
                value={closeNotes}
                onChangeText={setCloseNotes}
              />

              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  marginTop: 10,
                }}
              >
                <Button
                  title="Cancel"
                  variant="outline"
                  onPress={() => setShowCloseModal(false)}
                  style={{ flex: 0.48 }}
                />
                <Button
                  title="Confirm Close"
                  variant="danger"
                  loading={closing}
                  onPress={handleCloseBatch}
                  style={{ flex: 0.48 }}
                />
              </View>
            </View>
          )}
        </Card>
      ) : null}

      {/* Edit Flock Modal */}
      <Modal
        visible={showEditModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowEditModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContent,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                maxWidth: 600,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <View>
                <Text
                  style={{
                    color: colors.text,
                    fontSize: typography.sizes.lg,
                    fontWeight: typography.weights.bold,
                  }}
                >
                  {tx("Edit Flock Details", "Flock Ki Maloomat Tabdeel Karein")}
                </Text>
                <Text
                  style={{
                    color: colors.textSecondary,
                    fontSize: typography.sizes.xs,
                  }}
                >
                  {tx(
                    "Correct flock chicks, rate, dates, or supplier",
                    "Choozon ki tadaad, rate ya tareekh theek karein",
                  )}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowEditModal(false)}>
                <Ionicons
                  name="close-circle"
                  size={26}
                  color={colors.textMuted}
                />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 450, marginVertical: 8 }}>
              <Input
                label={tx("Flock Number / Code", "Flock Number / Code")}
                value={editBatchNumber}
                onChangeText={setEditBatchNumber}
                placeholder="e.g. Flock #14"
              />

              <View style={styles.gridRow}>
                <View style={styles.gridCol2}>
                  <Input
                    label={tx("Chicks Placed", "Choozon Ki Tadaad")}
                    value={editChicksPlaced}
                    onChangeText={setEditChicksPlaced}
                    keyboardType="numeric"
                    placeholder="e.g. 20000"
                  />
                </View>
                <View style={styles.gridCol2}>
                  <Input
                    label={tx("Chick Rate (PKR)", "Choozay Ka Rate (PKR)")}
                    value={editChickRate}
                    onChangeText={setEditChickRate}
                    keyboardType="numeric"
                    placeholder="e.g. 75"
                  />
                </View>
              </View>

              {/* Live Cost Calculation Banner */}
              <View
                style={{
                  backgroundColor: colors.primary + "15",
                  borderWidth: 1,
                  borderColor: colors.primary + "40",
                  borderRadius: borderRadius.md,
                  padding: 10,
                  marginBottom: 12,
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    color: colors.primary,
                    fontWeight: "600",
                    fontSize: 13,
                  }}
                >
                  {tx("Recalculated Chick Cost", "Choozon Ka Kul Kharcha")}:
                </Text>
                <Text
                  style={{
                    color: colors.primary,
                    fontWeight: "800",
                    fontSize: 15,
                  }}
                >
                  Rs.{" "}
                  {(
                    (parseInt(editChicksPlaced, 10) || 0) *
                    (parseFloat(editChickRate) || 0)
                  ).toLocaleString()}
                </Text>
              </View>

              <DatePickerField
                label={tx("Placement Date", "Shuru Tareekh (Placement Date)")}
                value={editPlacementDate}
                onChangeDate={(d) => {
                  setEditPlacementDate(d);
                  setEditExpectedCloseDate(addDaysToISO(d, 42));
                }}
              />

              <DatePickerField
                label={tx("Expected Close Date", "Mutawaqqa Khatam Tareekh")}
                value={editExpectedCloseDate}
                onChangeDate={setEditExpectedCloseDate}
              />

              <Input
                label={tx("Supplier / Hatchery", "Hatchery / Supplier Ka Naam")}
                value={editSupplier}
                onChangeText={setEditSupplier}
                placeholder="e.g. Big Bird Hatchery"
              />

              <Input
                label={tx("Breed", "Nasal / Breed")}
                value={editBreed}
                onChangeText={setEditBreed}
                placeholder="e.g. Cobb 500 / Ross 308"
              />
            </ScrollView>

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginTop: 12,
                gap: 10,
              }}
            >
              <Button
                title={tx("Cancel", "Mansookh")}
                variant="outline"
                onPress={() => setShowEditModal(false)}
                style={{ flex: 1 }}
              />
              <Button
                title={tx("Save Changes", "Mahfooz Karein")}
                variant="primary"
                loading={savingEdit}
                onPress={handleSaveEditBatch}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 40,
  },
  gridRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -4,
  },
  gridCol2: {
    width: "50%",
    padding: 4,
  },
  gridCol3: {
    width: "33.333%",
    padding: 4,
  },
  breakdownRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginVertical: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  modalContent: {
    width: "100%",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#88888830",
    paddingBottom: 8,
  },
});
