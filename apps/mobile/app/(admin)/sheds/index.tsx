import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../src/theme";
import { Card, Badge, Button, Input, showToast, LoadingScreen } from "../../../src/components/ui";
import { apiFetch, getCachedApiData, beginPullRefresh } from "../../../src/api/client";
import { useTranslation } from "react-i18next";
import { showDialog } from "../../../src/components/ui/AppDialog";

export default function ShedsListScreen() {
  const { colors, typography, spacing } = useTheme();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);
  const cachedSheds = getCachedApiData("/api/sheds");
  const [sheds, setSheds] = useState<any[]>(cachedSheds || []);
  const [workers, setWorkers] = useState<any[]>(
    getCachedApiData("/api/auth/users")?.filter?.((u: any) => u.role === "worker") || []
  );
  const [loading, setLoading] = useState(!cachedSheds);
  const [refreshing, setRefreshing] = useState(false);

  // Add Shed Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newShedName, setNewShedName] = useState("");
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [savingShed, setSavingShed] = useState(false);

  // Assign Worker Modal State
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [activeShedForAssign, setActiveShedForAssign] = useState<any>(null);
  const [assignWorkerId, setAssignWorkerId] = useState<string | null>(null);
  const [savingAssign, setSavingAssign] = useState(false);

  // Delete Shed State
  const [shedToDelete, setShedToDelete] = useState<any | null>(null);
  const [deletingShed, setDeletingShed] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      // 1. Load Sheds
      const res = await apiFetch("/api/sheds");
      if (res.success && res.data) {
        setSheds(res.data);
      }

      // 2. Load Workers for assignment
      const usersRes = await apiFetch("/api/auth/users");
      if (usersRes.success && usersRes.data) {
        const workerList = usersRes.data.filter((u: any) => u.role === "worker");
        setWorkers(workerList);
      }
    } catch (err) {
      console.warn("Failed to load sheds or workers", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenAddModal = () => {
    const nextNumber = sheds.length + 1;
    setNewShedName(`Shed ${nextNumber}`);
    setSelectedWorkerId(null);
    setShowAddModal(true);
  };

  const handleCreateShed = async () => {
    if (!newShedName.trim()) {
      showToast({
        type: "warning",
        title: "Required Field",
        message: "Shed name is required.",
      });
      showDialog("Required", "Shed name is required");
      return;
    }

    const numMatch = newShedName.match(/\d+/);
    const parsedNumber = numMatch ? parseInt(numMatch[0], 10) : sheds.length + 1;

    setSavingShed(true);
    try {
      const res = await apiFetch("/api/sheds", {
        method: "POST",
        body: JSON.stringify({
          name: newShedName.trim(),
          shedNumber: parsedNumber,
          // COMMENTED OUT — shed capacity (per client; not used in worker flow)
          // capacity: 5000,
          status: "active",
          assignedWorkerId: selectedWorkerId || null,
        }),
      });

      if (res.success) {
        setShowAddModal(false);
        loadData();
        showToast({
          type: "success",
          title: "Shed Created!",
          message: `${newShedName} has been created successfully.`,
        });
        showDialog("Success", `${newShedName} has been created successfully!`);
      } else {
        const errorDetail = res.details?.map((d: any) => `${d.path}: ${d.message}`).join(", ");
        const errorMsg = errorDetail || res.error || "Failed to create shed";
        showToast({
          type: "error",
          title: "Error",
          message: errorMsg,
        });
        showDialog("Error", errorMsg);
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message || "Failed to create shed",
      });
      showDialog("Error", err.message || "Failed to create shed");
    } finally {
      setSavingShed(false);
    }
  };

  const handleOpenAssignModal = (shed: any) => {
    setActiveShedForAssign(shed);
    const matchedWorkerByShed = workers.find((w) => {
      const wShed =
        w.assignedShedId?.id ||
        w.assignedShedId?._id ||
        (typeof w.assignedShedId === "string" ? w.assignedShedId : null);
      return wShed && (wShed === shed.id || wShed === shed._id);
    });
    const currentWorkerId =
      shed.assignedWorkerId?._id ||
      shed.assignedWorkerId?.id ||
      (typeof shed.assignedWorkerId === "string" ? shed.assignedWorkerId : null) ||
      matchedWorkerByShed?.id ||
      matchedWorkerByShed?._id ||
      null;
    setAssignWorkerId(currentWorkerId);
    setShowAssignModal(true);
  };

  const handleSaveWorkerAssignment = async () => {
    if (!activeShedForAssign) return;
    setSavingAssign(true);
    try {
      const shedId = activeShedForAssign._id || activeShedForAssign.id;
      const res = await apiFetch(`/api/sheds/${shedId}`, {
        method: "PUT",
        body: JSON.stringify({
          assignedWorkerId: assignWorkerId,
        }),
      });

      if (res.success) {
        setShowAssignModal(false);
        setActiveShedForAssign(null);
        loadData();
        showToast({
          type: "success",
          title: "Worker Assigned!",
          message: "Worker shed assignment updated successfully.",
        });
        showDialog("Success", "Worker assigned successfully!");
      } else {
        showToast({
          type: "error",
          title: "Assign Failed",
          message: res.error || "Failed to assign worker",
        });
        showDialog("Error", res.error || "Failed to assign worker");
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message || "Failed to assign worker",
      });
      showDialog("Error", err.message || "Failed to assign worker");
    } finally {
      setSavingAssign(false);
    }
  };

  const handleRequestDeleteShed = (shed: any) => {
    // Constraint: Cannot delete if shed has an active flock/batch
    if (shed.currentBatch || shed.currentBatchId) {
      const batchNo = shed.currentBatch?.batchNumber || "Active Batch";
      showToast({
        type: "error",
        title: tx("Cannot Delete Active Shed", "Active Shed Delete Nahi Ho Sakta"),
        message: tx(
          `This shed currently has an active flock (${batchNo}). Please close or harvest the flock first.`,
          `Is shed par active flock chal raha hai (${batchNo}). Pehle flock harvest/close karein.`
        ),
      });
      showDialog(
        tx("Cannot Delete Active Shed", "Active Shed Delete Nahi Ho Sakta"),
        tx(
          `This shed currently has an active flock (${batchNo}).\n\nUntil this flock is harvested or closed, this shed cannot be deleted.`,
          `Is shed par active flock (${batchNo}) chal raha hai.\n\nJab tak yeh flock harvest ya close nahi hota, yeh shed delete nahi ho sakta.`
        )
      );
      return;
    }

    setDeleteError(null);
    setShedToDelete(shed);
  };

  const handleConfirmDeleteShed = async () => {
    if (!shedToDelete) return;
    setDeletingShed(true);
    setDeleteError(null);

    const shedId = shedToDelete._id || shedToDelete.id;
    try {
      const res = await apiFetch(`/api/sheds/${shedId}`, {
        method: "DELETE",
      });

      if (res.success) {
        const deletedName = shedToDelete.name;
        setShedToDelete(null);
        setSheds((prev) => prev.filter((s) => (s._id || s.id) !== shedId));
        await loadData();
        showToast({
          type: "success",
          title: tx("Shed Deleted", "Shed Delete Ho Gaya"),
          message: tx(
            `${deletedName} has been deleted successfully.`,
            `${deletedName} kamyabi se delete ho gaya hai.`
          ),
        });
        showDialog(
          tx("Success", "Kamyabi"),
          tx(
            `${deletedName} has been deleted successfully.`,
            `${deletedName} kamyabi se delete ho gaya hai.`
          )
        );
      } else {
        setDeleteError(res.error || "Failed to delete shed");
        showToast({
          type: "error",
          title: tx("Delete Failed", "Delete Na Ho Saka"),
          message: res.error || "Failed to delete shed",
        });
        showDialog(tx("Error", "Kharabi"), res.error || "Failed to delete shed");
      }
    } catch (err: any) {
      setDeleteError(err.message || "Network error while deleting shed");
      showToast({
        type: "error",
        title: tx("Delete Failed", "Delete Na Ho Saka"),
        message: err.message || "Failed to delete shed",
      });
      showDialog(tx("Error", "Kharabi"), err.message || "Failed to delete shed");
    } finally {
      setDeletingShed(false);
    }
  };

  if (loading && sheds.length === 0) {
    return (
      <LoadingScreen
        message={tx("Loading Farm Sheds...", "Farm Ke Sheds Load Ho Rahay Hain...")}
        subMessage={tx("Checking active flocks and workers", "Active flocks aur workers ka record...")}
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
      {/* Header with Title and Add Shed Button */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <Text
            style={{
              color: colors.text,
              fontSize: typography.sizes.xl,
              fontWeight: typography.weights.heavy,
            }}
          >
            {tx("Farm Sheds", "Farm Sheds")}
          </Text>

        </View>

        <TouchableOpacity
          onPress={handleOpenAddModal}
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
        >
          <Ionicons name="add" size={18} color={colors.white} />
          <Text style={[styles.addBtnText, { color: colors.white }]}>
            Add Shed
          </Text>
        </TouchableOpacity>
      </View>

      {/* Empty State */}
      {sheds.length === 0 && !loading && (
        <Card elevated style={{ padding: 24, alignItems: "center", marginTop: 20 }}>
          <Ionicons name="home-outline" size={48} color={colors.textSecondary} />
          <Text
            style={{
              color: colors.text,
              fontSize: 18,
              fontWeight: "700",
              marginTop: 12,
            }}
          >
            No Sheds Registered Yet
          </Text>
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: 13,
              textAlign: "center",
              marginTop: 6,
              marginBottom: 16,
            }}
          >
            Add your first broiler shed to start placing chick flocks and assigning workers.
          </Text>
          <Button
            title="+ Add First Shed"
            onPress={handleOpenAddModal}
            size="md"
          />
        </Card>
      )}

      {/* Shed Cards */}
      {sheds.map((shed) => {
        const batch = shed.currentBatch;
        const workerId =
          shed.assignedWorkerId?._id ||
          shed.assignedWorkerId?.id ||
          (typeof shed.assignedWorkerId === "string" ? shed.assignedWorkerId : null);
        const matchedWorker = workerId ? workers.find((w) => w.id === workerId || w._id === workerId) : null;
        const matchedWorkerByShed = !matchedWorker
          ? workers.find((w) => {
              const wShed =
                w.assignedShedId?.id ||
                w.assignedShedId?._id ||
                (typeof w.assignedShedId === "string" ? w.assignedShedId : null);
              return wShed && (wShed === shed.id || wShed === shed._id);
            })
          : null;
        const assignedWorkerName =
          shed.assignedWorkerId?.name ||
          matchedWorker?.name ||
          matchedWorkerByShed?.name ||
          (typeof shed.assignedWorkerId === "string" ? shed.assignedWorkerId : null) ||
          "Unassigned (Admin/Owner)";

        return (
          <Card key={shed._id || shed.id} elevated style={{ marginVertical: 8 }}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: colors.text,
                    fontSize: typography.sizes.lg,
                    fontWeight: typography.weights.bold,
                  }}
                >
                  {shed.name}
                </Text>
                <Text
                  style={{
                    color: colors.textMuted,
                    fontSize: typography.sizes.xs,
                    marginTop: 2,
                  }}
                >
                  {shed.currentBatch
                    ? `${shed.currentBatch.batchNumber} • ${tx("Day", "Din")} ${shed.currentBatch.ageInDays}`
                    : tx("No active flock", "Koi active flock nahi")}
                </Text>
              </View>

              <Badge
                label={(shed.status || "active").toUpperCase()}
                variant={
                  shed.status === "active"
                    ? "success"
                    : shed.status === "cleaning"
                      ? "warning"
                      : "neutral"
                }
              />
            </View>

            {/* Worker Assignment Strip */}
            <View
              style={[
                styles.workerStrip,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", flex: 1, minWidth: 170 }}>
                <Ionicons
                  name="person-circle-outline"
                  size={20}
                  color={colors.primary}
                  style={{ marginRight: 6 }}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.textMuted, fontSize: 10 }}>
                    Assigned In-charge:
                  </Text>
                  <Text
                    style={{
                      color: colors.text,
                      fontSize: 13,
                      fontWeight: "700",
                    }}
                    numberOfLines={1}
                  >
                    {assignedWorkerName}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => handleOpenAssignModal(shed)}
                style={[
                  styles.changeWorkerBtn,
                  { borderColor: colors.primary, backgroundColor: colors.surface },
                ]}
              >
                <Text
                  style={{
                    color: colors.primary,
                    fontSize: 11,
                    fontWeight: "700",
                  }}
                >
                  Change Worker
                </Text>
              </TouchableOpacity>
            </View>

            {/* Flock Info — Active Flock box commented out (owner 2026-12-29, not needed here)
            {batch ? (
              <View
                style={[
                  styles.flockInfo,
                  {
                    backgroundColor: colors.surface,
                    marginTop: 10,
                    padding: 10,
                    borderRadius: 8,
                    borderColor: colors.border,
                    borderWidth: 1,
                  },
                ]}
              >
                <Text
                  style={{
                    color: colors.text,
                    fontWeight: "700",
                    fontSize: 13,
                  }}
                >
                  {tx("Active Flock:", "Active Flock:")} {batch.batchNumber} ({tx("Day", "Din")} {batch.ageInDays})
                </Text>
                <Text
                  style={{
                    color: colors.textSecondary,
                    fontSize: 12,
                    marginTop: 2,
                  }}
                >
                  {tx("Remaining:", "Baqi:")} {batch.birdsRemaining?.toLocaleString()} {tx("birds", "choozay")} • {tx("Cumulative Mortality:", "Kul Mortality:")} {batch.cumulativeMortality} • Sold: {(batch.totalBirdsSold ?? 0).toLocaleString()}{batch.salesExceedPlaced ? " sales exceed placed!" : ""}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                  {tx("Feed Today:", "Aaj Feed:")} {batch.feedConsumedTodayBags ?? batch.todayFeedBags ?? 0} {tx("bags", "boray")} • {tx("Feed Remaining:", "Baqi Feed:")} {batch.feedRemainingBags ?? 0} {tx("bags", "boray")}
                </Text>
              </View>
            ) : null}
            */}
            {!batch ? (
              <Text
                style={{
                  color: colors.textMuted,
                  fontSize: 12,
                  marginTop: 8,
                  fontStyle: "italic",
                }}
              >
                {tx("Currently empty / ready for new placement", "Is waqt khali hai / naye choozay ke liye tayyar")}
              </Text>
            ) : null}

            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <View style={{ flex: 1 }}>
                <Button
                  title={tx("View Shed Details", "Shed Ki Tafseelat Dekhein")}
                  variant="outline"
                  size="sm"
                  onPress={() => router.push(`/(admin)/sheds/${shed._id || shed.id}` as any)}
                />
              </View>

              <TouchableOpacity
                onPress={() => handleRequestDeleteShed(shed)}
                activeOpacity={0.7}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 8,
                  backgroundColor: batch ? colors.surface : "#FEE2E220",
                  borderWidth: 1,
                  borderColor: batch ? colors.border : "#EF444450",
                }}
              >
                <Ionicons
                  name={batch ? "lock-closed-outline" : "trash-outline"}
                  size={15}
                  color={batch ? colors.textMuted : colors.danger}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={{
                    color: batch ? colors.textMuted : colors.danger,
                    fontSize: 12,
                    fontWeight: "700",
                  }}
                >
                  {batch ? tx("Locked", "Locked") : tx("Delete", "Delete")}
                </Text>
              </TouchableOpacity>
            </View>
          </Card>
        );
      })}

      {/* MODAL 1: ADD NEW SHED */}
      <Modal
        visible={showAddModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAddModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, maxHeight: "90%" }]}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  {tx("+ Add New Shed", "+ Naya Shed Banayein")}
                </Text>
                <TouchableOpacity onPress={() => setShowAddModal(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Ionicons name="close" size={24} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <Input
                label={tx("Shed Name", "Shed Ka Naam")}
                value={newShedName}
                onChangeText={setNewShedName}
              />

              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                {tx("Assign Worker:", "Worker Muqarrar Karein:")}
              </Text>
              <View style={styles.workerSelectWrap}>
                <TouchableOpacity
                  onPress={() => setSelectedWorkerId(null)}
                  style={[
                    styles.workerChip,
                    selectedWorkerId === null && {
                      backgroundColor: colors.primary,
                      borderColor: colors.primary,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.workerChipText,
                      selectedWorkerId === null ? { color: colors.white } : { color: colors.text },
                    ]}
                  >
                    Admin
                  </Text>
                </TouchableOpacity>

                {workers.map((w) => {
                  const wId = w.id || w._id;
                  const isSelected = selectedWorkerId === wId;
                  return (
                    <TouchableOpacity
                      key={wId}
                      onPress={() => setSelectedWorkerId(wId)}
                      style={[
                        styles.workerChip,
                        isSelected && {
                          backgroundColor: colors.primary,
                          borderColor: colors.primary,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.workerChipText,
                          isSelected ? { color: colors.white } : { color: colors.text },
                        ]}
                      >
                        {w.name} ({w.username})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Button
                title="Create Shed"
                onPress={handleCreateShed}
                loading={savingShed}
                style={{ marginTop: 16 }}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* MODAL 2: ASSIGN WORKER TO SHED */}
      <Modal
        visible={showAssignModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAssignModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, maxHeight: "90%" }]}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  {tx("Assign Worker:", "Worker Muqarrar Karein:")} {activeShedForAssign?.name}
                </Text>
                <TouchableOpacity onPress={() => setShowAssignModal(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Ionicons name="close" size={24} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <Text
                style={{
                  color: colors.textSecondary,
                  fontSize: 13,
                  marginBottom: 12,
                }}
              >
                {tx("Select a worker to manage daily records for this shed:", "Is shed ke liye worker muntakhib karein:")}
              </Text>

              <View style={styles.workerSelectWrap}>
                <TouchableOpacity
                  onPress={() => setAssignWorkerId(null)}
                  style={[
                    styles.workerChip,
                    assignWorkerId === null && {
                      backgroundColor: colors.primary,
                      borderColor: colors.primary,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.workerChipText,
                      assignWorkerId === null ? { color: colors.white } : { color: colors.text },
                    ]}
                  >
                    No Worker (Admin Only)
                  </Text>
                </TouchableOpacity>

                {workers.map((w) => {
                  const wId = w.id || w._id;
                  const isSelected = assignWorkerId === wId;
                  return (
                    <TouchableOpacity
                      key={wId}
                      onPress={() => setAssignWorkerId(wId)}
                      style={[
                        styles.workerChip,
                        isSelected && {
                          backgroundColor: colors.primary,
                          borderColor: colors.primary,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.workerChipText,
                          isSelected ? { color: colors.white } : { color: colors.text },
                        ]}
                      >
                        {w.name} ({w.username})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Button
                title="Save Assignment"
                onPress={handleSaveWorkerAssignment}
                loading={savingAssign}
                style={{ marginTop: 20 }}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* MODAL 3: DELETE SHED CONFIRMATION */}
      <Modal
        visible={!!shedToDelete}
        transparent
        animationType="fade"
        onRequestClose={() => !deletingShed && setShedToDelete(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
            <View style={{ alignItems: "center", marginBottom: 16 }}>
              <View
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 26,
                  backgroundColor: "#FEE2E2",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 12,
                }}
              >
                <Ionicons name="trash" size={26} color="#DC2626" />
              </View>
              <Text style={{ fontSize: 18, fontWeight: "700", color: colors.text, textAlign: "center" }}>
                {tx(`Delete Shed (${shedToDelete?.name})?`, `Shed Delete Karein (${shedToDelete?.name})?`)}
              </Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary, textAlign: "center", marginTop: 8, lineHeight: 18 }}>
                {tx(
                  "Are you sure you want to delete this shed?\nIf this shed was added by mistake, it will be permanently removed from the system.",
                  "Kya aap waqai is shed ko delete karna chahte hain?\nAgar yeh shed ghalati se shamil hua tha to yeh system se mukammal remove ho jayega."
                )}
              </Text>
            </View>

            {deleteError && (
              <View
                style={{
                  backgroundColor: "#FEE2E220",
                  borderColor: "#EF444440",
                  borderWidth: 1,
                  padding: 10,
                  borderRadius: 8,
                  marginBottom: 14,
                }}
              >
                <Text style={{ color: colors.danger, fontSize: 12, textAlign: "center" }}>
                  {deleteError}
                </Text>
              </View>
            )}

            <View style={{ flexDirection: "row", gap: 10 }}>
              <TouchableOpacity
                disabled={deletingShed}
                onPress={() => setShedToDelete(null)}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 8,
                  alignItems: "center",
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Text style={{ color: colors.text, fontWeight: "600", fontSize: 14 }}>
                  {tx("Cancel", "Wapis")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                disabled={deletingShed}
                onPress={handleConfirmDeleteShed}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 8,
                  alignItems: "center",
                  backgroundColor: "#DC2626",
                }}
              >
                <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 14 }}>
                  {deletingShed
                    ? tx("Deleting...", "Delete Ho Raha Hai...")
                    : tx("Delete Shed", "Shed Delete Karein")}
                </Text>
              </TouchableOpacity>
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
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
    flexWrap: "wrap",
    gap: 8,
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 4,
  },
  addBtnText: {
    fontWeight: "700",
    fontSize: 13,
  },
  workerStrip: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 8,
  },
  changeWorkerBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  flockInfo: {},
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 20,
  },
  modalContent: {
    borderRadius: 14,
    padding: 20,
    maxWidth: 500,
    width: "100%",
    alignSelf: "center",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 8,
    marginTop: 4,
  },
  workerSelectWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  workerChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  workerChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
});
