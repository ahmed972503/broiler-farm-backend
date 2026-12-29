import React, { useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme, brandColors } from "../../src/theme";
import { useAuthStore } from "../../src/store/useAuthStore";
import { Card, Badge, Button, Input, showToast, FormModal, LoadingScreen } from "../../src/components/ui";
import { apiFetch, API_BASE_URL, invalidateApiCache, beginPullRefresh } from "../../src/api/client";
import { OfflineStore } from "../../src/db/offlineStore";
import { useSyncStore } from "../../src/store/useSyncStore";
import { useTranslation } from "react-i18next";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { resolveWorkerShed } from "../../src/utils/shedHelper";
import {
  WorkerExpensePreset,
  getWorkerCategoryDetails,
  toggleMonthCollapse as toggleMonthCollapseHelper,
  toggleAllMonths as toggleAllMonthsHelper,
  toggleHideExpense as toggleHideExpenseHelper,
  FeedTransactionFormCard,
} from "../../src/components/worker/history";
import {
  useFeedTransactionState,
  useExpenseState,
  useDailyLogState,
} from "../../src/components/worker/history/hooks";
import {
  useSaveHandlers,
  useEditDeleteHandlers,
} from "../../src/components/worker/history/handlers";
import {
  StockInSection,
  StockOutSection,
  ExpenseSection,
  DailyLogSection,
} from "../../src/components/worker/history/sections";
import { DeleteConfirmModal } from "../../src/components/worker/today/DeleteConfirmModal";
import {
  ROZ_MARRA_LEDGER_ENABLED,
  WORKER_STOCK_INOUT_ENABLED,
} from "../../src/features/flags";

export { WorkerExpensePreset, getWorkerCategoryDetails };

export const STORAGE_KEY_FEED_IN = "@broiler_farm_feed_in_v2";
export const STORAGE_KEY_FEED_OUT = "@broiler_farm_feed_out_v2";
export const STORAGE_KEY_OFFLINE_EXPENSES = "@broiler_farm_offline_expenses_v2";
export const STORAGE_KEY_HIDDEN_EXPENSES = "@broiler_farm_hidden_expenses_v1";

export const WORKER_ROZMARRA_PRESETS: WorkerExpensePreset[] = [
  {
    label: "Tea & Refreshments",
    labelUr: "Chai / Nashta",
    category: "food_tea",
    defaultDesc: "Daily staff tea and refreshments",
    defaultDescUr: "Rozana staff chai aur nashta",
    icon: "cafe-outline",
    suggestedAmount: "200",
  },
  {
    label: "Staff Meal / Rashan",
    labelUr: "Khana / Rashan",
    category: "food_tea",
    defaultDesc: "Farm workers daily meal & grocery",
    defaultDescUr: "Farm mulazmeen ka khana aur rashan",
    icon: "restaurant-outline",
    suggestedAmount: "600",
  },
  {
    label: "Generator Diesel",
    labelUr: "Generator Diesel",
    category: "fuel_generator",
    defaultDesc: "Emergency generator fuel",
    defaultDescUr: "Generator ke liye diesel / petrol",
    icon: "speedometer-outline",
    suggestedAmount: "2000",
  },
  {
    label: "Cleaning & Lime",
    labelUr: "Safai / Choona Spray",
    category: "cleaning_disinfection",
    defaultDesc: "Shed entrance lime & spray disinfectant",
    defaultDescUr: "Shed safai choona aur spray",
    icon: "sparkles-outline",
    suggestedAmount: "500",
  },
  {
    label: "Kiraya / Transport",
    labelUr: "Kiraya / Transport",
    category: "transport",
    defaultDesc: "Local transport fare for farm supplies",
    defaultDescUr: "Farm samaan laane ka local kiraya",
    icon: "bicycle-outline",
    suggestedAmount: "300",
  },
  {
    label: "Farm Repair / Maintenance",
    labelUr: "Marammat / Bijli Kaam",
    category: "maintenance",
    defaultDesc: "Bulb / water nipple / pipe repair",
    defaultDescUr: "Bulb, pipe ya bijli marammat",
    icon: "hammer-outline",
    suggestedAmount: "400",
  },
];

export const INITIAL_WORKER_EXPENSES: any[] = [];

// Real historical Feed In & Feed Out entries matching the active flock (Cobb 500 - Nov 2026)
const INITIAL_REAL_FEED_IN = [
  {
    id: "in-1",
    date: "23-Nov-2026",
    millParty: "Chenab Grower Feed",
    bags: 100,
    vehicleNo: "GL-4821",
    receivedBy: "Bashir Ahmed",
  },
  {
    id: "in-2",
    date: "22-Nov-2026",
    millParty: "Crystal Grower Feed",
    bags: 200,
    vehicleNo: "FD-7182",
    receivedBy: "Bashir Ahmed",
  },
  {
    id: "in-3",
    date: "12-Nov-2026",
    millParty: "Supreme Starter 14",
    bags: 150,
    vehicleNo: "LR-9920",
    receivedBy: "Bashir Ahmed",
  },
];

const INITIAL_REAL_FEED_OUT = [
  {
    id: "out-1",
    date: "21-Nov-2026",
    recipientParty: "Shed 2 Transfer",
    bags: 20,
    reason: "Grower feed balance adjustment",
  },
  {
    id: "out-2",
    date: "14-Nov-2026",
    recipientParty: "Emergency Farm Transfer",
    bags: 25,
    reason: "Feed shortage transfer",
  },
];

export default function WorkerHistoryScreen() {
  const { colors, spacing, typography, borderRadius, mode } = useTheme();
  const { user, token } = useAuthStore();
  const { syncWithServer } = useSyncStore();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  // -------------------------------------------------------------------------
  // SHED ASSIGNMENT & PER-SHED DATA ISOLATION (INITIALIZED BEFORE STATE)
  // -------------------------------------------------------------------------
  const { shedId, shedName: currentShedName, isShed1 } = resolveWorkerShed(user);

  // Stock IN/OUT disabled → default to Daily Log (see WORKER_STOCK_INOUT_ENABLED)
  const [activeTab, setActiveTab] = useState<"in" | "out" | "expenses" | "daily">(
    WORKER_STOCK_INOUT_ENABLED ? "in" : "daily",
  );
  const [expenseFlocks, setExpenseFlocks] = useState<{ id: string; label: string }[]>([]);

  // -------------------------------------------------------------------------
  // EXTRACTED STATE HOOKS (FEED TRANSACTIONS, EXPENSES & DAILY LOGS)
  // -------------------------------------------------------------------------
  const feedState = useFeedTransactionState({ isShed1, assignedShedId: shedId, token });
  const expenseState = useExpenseState({ isShed1, assignedShedId: shedId, isUrdu });
  const dailyState = useDailyLogState({ assignedShedId: shedId, token, isShed1, userName: user?.name });

  // Direct bindings for seamless state interoperability & preserving existing JSX
  const {
    feedInList,
    setFeedInList,
    feedOutList,
    setFeedOutList,
    feedUsedList,
    feedDailyOutList,
    outBreakdown,
    availableStockBags,
    setAvailableStockBags,
    showAddModal,
    setShowAddModal,
    transType,
    setTransType,
    partyName,
    setPartyName,
    bagCount,
    setBagCount,
    transRemarks,
    setTransRemarks,
    submitting,
    setSubmitting,
    totalBagsIn,
    totalBagsOut,
    STORAGE_KEY_FEED_IN,
    STORAGE_KEY_FEED_OUT,
    STORAGE_KEY_CLOSING_STOCK,
  } = feedState;

  const {
    expensesList,
    setExpensesList,
    showExpenseModal,
    setShowExpenseModal,
    expCategory,
    setExpCategory,
    expAmount,
    setExpAmount,
    expDesc,
    setExpDesc,
    expPaidTo,
    setExpPaidTo,
    expSubmitting,
    setExpSubmitting,
    selectedExpMonth,
    setSelectedExpMonth,
    selectedExpCategory,
    setSelectedExpCategory,
    expSearchQuery,
    setExpSearchQuery,
    collapsedMonths,
    setCollapsedMonths,
    hideAmounts,
    setHideAmounts,
    hiddenExpenseIds,
    setHiddenExpenseIds,
    showHiddenOnly,
    setShowHiddenOnly,
    editingExpense,
    setEditingExpense,
    editExpAmount,
    setEditExpAmount,
    editExpDesc,
    setEditExpDesc,
    editExpPaidTo,
    setEditExpPaidTo,
    editExpCategory,
    setEditExpCategory,
    editSubmitting,
    setEditSubmitting,
    rozMarraList,
    totalRozMarraExpenses,
    availableMonths,
    filteredRozMarraList,
    filteredRozMarraTotal,
    groupedRozMarraByMonth,
    areAllMonthsCollapsed,
    toggleMonthCollapse,
    toggleAllMonths,
  } = expenseState;

  const {
    dailyRecords,
    setDailyRecords,
    loading,
    setLoading,
    refreshing,
    setRefreshing,
  } = dailyState;

  const toggleHideExpense = (itemId: string) => {
    expenseState.toggleHideExpense(itemId, tx);
  };

  // "loading" until server answers: totals 0 / tab counts (0) /
  // empty states must never paint as authentic first.
  const [ledgerState, setLedgerState] = useState<
    "loading" | "ready" | "offline"
  >("loading");
  const ledgerShedRef = React.useRef<string | null>(null);

  const loadData = async () => {
    if (ledgerShedRef.current !== shedId) setLedgerState("loading");
    try {
      const [feedOk, dailyOk] = await Promise.all([
        feedState.loadFeedData(),
        dailyState.fetchDailyRecords(),
      ]);
      ledgerShedRef.current = shedId;
      setLedgerState(feedOk && dailyOk ? "ready" : "offline");
      // Roz-Marra paused via feature flag — keep code, skip network
      if (ROZ_MARRA_LEDGER_ENABLED) {
        await expenseState.loadExpensesData();
        try {
          const ov = await apiFetch("/api/sheets/worker-overview");
          const list = Array.isArray(ov?.data?.flocks) ? ov.data.flocks : [];
          const mapped = list
            .map((f: any) => ({
              id: String(f.batchId || f.id || ""),
              label: String(f.label || f.batchNumber || f.batchId || "Flock"),
              status: String(f.status || ""),
            }))
            .filter((f: { id: string }) => !!f.id);
          setExpenseFlocks(mapped.map(({ id, label }) => ({ id, label })));
          // Expense always belongs to the active flock — no form picker
          const active = mapped.find((f) => f.status === "active");
          if (active && expenseState.setExpBatchId) {
            expenseState.setExpBatchId(active.id);
            expenseState.setExpFlockLabel?.(active.label);
          }
        } catch (e) {
          console.warn("Could not load flocks for expenses", e);
        }
      }
    } catch (err) {
      console.warn("Error loading ledger data", err);
      setLedgerState("offline");
    } finally {
      dailyState.setLoading(false);
      dailyState.setRefreshing(false);
    }
  };

  // If flags are off, never stay stuck on a hidden tab
  useEffect(() => {
    if (!ROZ_MARRA_LEDGER_ENABLED && activeTab === "expenses") {
      setActiveTab(WORKER_STOCK_INOUT_ENABLED ? "in" : "daily");
    }
    if (
      !WORKER_STOCK_INOUT_ENABLED &&
      (activeTab === "in" || activeTab === "out")
    ) {
      setActiveTab("daily");
    }
  }, [activeTab]);

  useEffect(() => {
    loadData();
  }, [shedId]);

  // -------------------------------------------------------------------------
  // EXTRACTED HANDLER HOOKS (SAVE, EDIT & DELETE TRANSACTIONS & EXPENSES)
  // -------------------------------------------------------------------------
  const { handleSaveTransaction, handleSaveExpense } = useSaveHandlers({
    feedState,
    expenseState,
    token,
    user,
    tx,
    showToast,
    API_BASE_URL,
    OfflineStore,
    syncWithServer,
    assignedShedId: shedId,
    isShed1,
  });

  const {
    handleOpenEditExpense,
    handleUpdateExpense,
    handleDeleteExpense,
    handleConfirmDeleteExpense,
    deleteTarget,
    setDeleteTarget,
  } = useEditDeleteHandlers({
    expenseState,
    token,
    tx,
    showToast,
    API_BASE_URL,
    loadExpensesData: expenseState.loadExpensesData,
  });

  if (ledgerState === "loading") {
    return (
      <LoadingScreen
        message={tx("Loading from server…", "Server se load ho raha hai…")}
      />
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.container,
        {
          padding: spacing.base,
          maxWidth: 900,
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
      {ledgerState === "offline" && (
        <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: "600", marginBottom: 8 }}>
          {feedState.offlineCacheWarning || tx("Offline — showing data saved on phone, it may be old.", "Offline — phone par saved data dikh raha hai, purana ho sakta hai.")}
        </Text>
      )}
      {/* Screen Title */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <MaterialCommunityIcons
              name="clipboard-list-outline"
              size={24}
              color={colors.primary}
              style={{ marginRight: 6 }}
            />
            <Text
              style={[
                styles.title,
                {
                  color: colors.text,
                  fontSize: typography.sizes.lg,
                  fontWeight: typography.weights.bold,
                },
              ]}
            >
              {activeTab === "expenses"
                ? tx("Farm Roz-Marra Khata", "Roz-Marra Kharcha Khata")
                : WORKER_STOCK_INOUT_ENABLED
                  ? tx("Feed Stock Ledger", "Khorak Ka Khata")
                  : tx("Daily Log History", "Rozana Khata")}
            </Text>
          </View>
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: typography.sizes.xs,
              marginTop: 2,
            }}
          >
            {activeTab === "expenses"
              ? tx("Daily Petty Cash • Tea, Food, Diesel, Maintenance", "Rozana Kharcha • Chai, Khana, Diesel, Choona, Kiraya")
              : WORKER_STOCK_INOUT_ENABLED
                ? tx("Flock Register • Stock IN & OUT Ledger", "Notebook Khata • Feed Aamad aur Rawangi")
                : tx("Flock daily records history", "Flock ke rozana records")}
          </Text>
        </View>

        {activeTab === "expenses" ? (
          <TouchableOpacity
            onPress={() => setShowExpenseModal(true)}
            style={[
              styles.addBtn,
              {
                backgroundColor: "#D97706",
                borderColor: "#D97706",
              },
            ]}
          >
            <Ionicons
              name="add-circle-outline"
              size={16}
              color="#FFFFFF"
              style={{ marginRight: 4 }}
            />
            <Text
              style={{
                color: "#FFFFFF",
                fontWeight: "700",
                fontSize: 12,
              }}
            >
              {tx("Add Expense", "Kharcha Darj")}
            </Text>
          </TouchableOpacity>
        ) : WORKER_STOCK_INOUT_ENABLED ? (
          /* COMMENTED OUT when WORKER_STOCK_INOUT_ENABLED=false — Feed Entry (Stock IN/OUT) button */
          <TouchableOpacity
            onPress={() => setShowAddModal(true)}
            style={[
              styles.addBtn,
              {
                backgroundColor: colors.primary,
                borderColor: colors.primary,
              },
            ]}
          >
            <Ionicons
              name="add-circle-outline"
              size={16}
              color="#FFFFFF"
              style={{ marginRight: 4 }}
            />
            <Text
              style={{
                color: "#FFFFFF",
                fontWeight: "700",
                fontSize: 12,
              }}
            >
              {tx("Feed Entry", "Feed Entry")}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* COMMENTED OUT when WORKER_STOCK_INOUT_ENABLED=false — Stock Overview Cards (IN / OUT / Available) */}
      {WORKER_STOCK_INOUT_ENABLED ? (
      <View style={styles.statsRow}>
        <View
          style={[
            styles.statCard,
            {
              backgroundColor: mode === "dark" ? brandColors.primaryLightAlpha15 : brandColors.primaryBg,
              borderColor: mode === "dark" ? brandColors.primary : brandColors.primaryLight,
            },
          ]}
        >
          <Text style={{ fontSize: 11, fontWeight: "700", color: mode === "dark" ? brandColors.primarySoft : brandColors.primaryDark }}>
            {tx("TOTAL FEED IN", "KUL FEED AAMAD")}
          </Text>
          <Text style={{ fontSize: 20, fontWeight: "800", color: mode === "dark" ? brandColors.primaryBorder : brandColors.primaryDarker }}>
            {totalBagsIn}
          </Text>
          <Text style={{ fontSize: 10, color: mode === "dark" ? brandColors.primaryBorderLight : brandColors.primaryDark }}>{tx("Incoming Bags", "Aamad Borian")}</Text>
        </View>

        <View
          style={[
            styles.statCard,
            {
              backgroundColor: mode === "dark" ? "rgba(239, 68, 68, 0.15)" : "#FEF2F2",
              borderColor: mode === "dark" ? "#DC2626" : "#EF4444",
            },
          ]}
        >
          <Text style={{ fontSize: 11, fontWeight: "700", color: mode === "dark" ? "#F87171" : "#B91C1C" }}>
            {tx("TOTAL FEED OUT", "KUL FEED RAWANGI")}
          </Text>
          <Text style={{ fontSize: 20, fontWeight: "800", color: mode === "dark" ? "#FCA5A5" : "#991B1B" }}>
            {totalBagsOut}
          </Text>
          <Text style={{ fontSize: 10, color: mode === "dark" ? "#FECACA" : "#B91C1C" }}>
            {tx(
              `Used ${outBreakdown?.used ?? 0} • Transfers ${outBreakdown?.transfers ?? 0}`,
              `Istemaal ${outBreakdown?.used ?? 0} • Transfer ${outBreakdown?.transfers ?? 0}`,
            )}
          </Text>
        </View>

        <View
          style={[
            styles.statCard,
            {
              backgroundColor: mode === "dark" ? "rgba(59, 130, 246, 0.15)" : "#EFF6FF",
              borderColor: mode === "dark" ? "#2563EB" : "#3B82F6",
            },
          ]}
        >
          <Text style={{ fontSize: 11, fontWeight: "700", color: mode === "dark" ? "#60A5FA" : "#1D4ED8" }}>
            {tx("AVAILABLE STOCK", "MOJOOD STOCK")}
          </Text>
          <Text style={{ fontSize: 20, fontWeight: "800", color: mode === "dark" ? "#93C5FD" : "#1E40AF" }}>
            {availableStockBags ?? "—"}
          </Text>
          <Text style={{ fontSize: 10, color: mode === "dark" ? "#BFDBFE" : "#1D4ED8" }}>{tx("Bags in Shed", "Shed Mein Borian")}</Text>
        </View>
      </View>
      ) : null}

      {/* COMMENTED OUT when WORKER_STOCK_INOUT_ENABLED=false — Add Feed Transaction Pop-Up */}
      {WORKER_STOCK_INOUT_ENABLED ? (
      <FormModal
        visible={showAddModal}
        title={tx("Record New Feed Entry", "Nayi Feed Entry Darj Karein")}
        onClose={() => setShowAddModal(false)}
      >
      <FeedTransactionFormCard
        visible={showAddModal}
        transType={transType}
        setTransType={setTransType}
        partyName={partyName}
        setPartyName={setPartyName}
        bagCount={bagCount}
        setBagCount={setBagCount}
        transRemarks={transRemarks}
        setTransRemarks={setTransRemarks}
        submitting={submitting}
        onSave={handleSaveTransaction}
        tx={tx}
        colors={colors}
        borderRadius={borderRadius}
        typography={typography}
        mode={mode}
      />
      </FormModal>
      ) : null}

      {/* Tabs Switcher: Feed In | Feed Out | Roz-Marra | Daily Records */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ flexDirection: "row", alignItems: "center" }}
        style={[styles.tabsRow, { borderBottomColor: colors.border }]}
      >
        {/* COMMENTED OUT when WORKER_STOCK_INOUT_ENABLED=false — Stock IN tab */}
        {WORKER_STOCK_INOUT_ENABLED ? (
        <TouchableOpacity
          onPress={() => setActiveTab("in")}
          style={[
            styles.tabItem,
            activeTab === "in" && {
              borderBottomColor: colors.primary,
              borderBottomWidth: 3,
            },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Ionicons
              name="arrow-down-outline"
              size={14}
              color={activeTab === "in" ? colors.primary : colors.textMuted}
              style={{ marginRight: 4 }}
            />
            <Text
              style={[
                styles.tabText,
                {
                  color: activeTab === "in" ? colors.primary : colors.textMuted,
                  fontWeight: activeTab === "in" ? "800" : "600",
                },
              ]}
            >
              {tx("Stock IN", "Feed Aayi")} ({feedInList.length})
            </Text>
          </View>
        </TouchableOpacity>
        ) : null}

        {/* COMMENTED OUT when WORKER_STOCK_INOUT_ENABLED=false — Stock OUT tab */}
        {WORKER_STOCK_INOUT_ENABLED ? (
        <TouchableOpacity
          onPress={() => setActiveTab("out")}
          style={[
            styles.tabItem,
            activeTab === "out" && {
              borderBottomColor: colors.danger,
              borderBottomWidth: 3,
            },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Ionicons
              name="arrow-up-outline"
              size={14}
              color={activeTab === "out" ? colors.danger : colors.textMuted}
              style={{ marginRight: 4 }}
            />
            <Text
              style={[
                styles.tabText,
                {
                  color: activeTab === "out" ? colors.danger : colors.textMuted,
                  fontWeight: activeTab === "out" ? "800" : "600",
                },
              ]}
            >
              {tx("Stock OUT", "Feed Gayi")} ({(feedUsedList?.length || 0) + feedOutList.length + (feedDailyOutList?.length || 0)})
            </Text>
          </View>
        </TouchableOpacity>
        ) : null}

        {ROZ_MARRA_LEDGER_ENABLED ? (
          <TouchableOpacity
            onPress={() => setActiveTab("expenses")}
            style={[
              styles.tabItem,
              activeTab === "expenses" && {
                borderBottomColor: "#D97706",
                borderBottomWidth: 3,
              },
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Ionicons
                name="cafe-outline"
                size={14}
                color={activeTab === "expenses" ? "#D97706" : colors.textMuted}
                style={{ marginRight: 4 }}
              />
              <Text
                style={[
                  styles.tabText,
                  {
                    color:
                      activeTab === "expenses" ? "#D97706" : colors.textMuted,
                    fontWeight: activeTab === "expenses" ? "800" : "600",
                  },
                ]}
              >
                {tx("Roz-Marra Kharcha", "Roz-Marra Kharcha")} (
                {rozMarraList.length})
              </Text>
            </View>
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity
          onPress={() => setActiveTab("daily")}
          style={[
            styles.tabItem,
            activeTab === "daily" && {
              borderBottomColor: colors.text,
              borderBottomWidth: 3,
            },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Ionicons
              name="document-text-outline"
              size={14}
              color={activeTab === "daily" ? colors.text : colors.textMuted}
              style={{ marginRight: 4 }}
            />
            <Text
              style={[
                styles.tabText,
                {
                  color: activeTab === "daily" ? colors.text : colors.textMuted,
                  fontWeight: activeTab === "daily" ? "800" : "600",
                },
              ]}
            >
              {tx("Daily Log", "Rozana Khata")} ({dailyRecords.length})
            </Text>
          </View>
        </TouchableOpacity>
      </ScrollView>

      {/* ========================================================================= */}
      {/* TAB 1: FEED IN TABLE — COMMENTED OUT when WORKER_STOCK_INOUT_ENABLED=false */}
      {/* ========================================================================= */}
      {WORKER_STOCK_INOUT_ENABLED && activeTab === "in" ? (
        <StockInSection
          feedState={feedState}
          tx={tx}
          colors={colors}
          mode={mode}
          styles={styles}
        />
      ) : null}

      {/* ========================================================================= */}
      {/* TAB 2: FEED OUT TABLE — COMMENTED OUT when WORKER_STOCK_INOUT_ENABLED=false */}
      {/* ========================================================================= */}
      {WORKER_STOCK_INOUT_ENABLED && activeTab === "out" ? (
        <StockOutSection
          feedState={feedState}
          tx={tx}
          colors={colors}
          mode={mode}
          styles={styles}
        />
      ) : null}

      {/* ========================================================================= */}
      {/* TAB 3: DAILY RECORDS HISTORY */}
      {/* ========================================================================= */}
      {activeTab === "daily" && (
        <DailyLogSection
          dailyState={dailyState}
          tx={tx}
          colors={colors}
          mode={mode}
          styles={styles}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 4: ROZ-MARRA KHARCHA — gated by ROZ_MARRA_LEDGER_ENABLED (code kept) */}
      {/* ========================================================================= */}
      {ROZ_MARRA_LEDGER_ENABLED && activeTab === "expenses" ? (
        <ExpenseSection
          expenseState={expenseState}
          handleSaveExpense={handleSaveExpense}
          handleOpenEditExpense={handleOpenEditExpense}
          handleUpdateExpense={handleUpdateExpense}
          handleDeleteExpense={handleDeleteExpense}
          flockOptions={expenseFlocks}
          isShed1={isShed1}
          tx={tx}
          colors={colors}
          mode={mode}
          styles={styles}
        />
      ) : null}

      {ROZ_MARRA_LEDGER_ENABLED ? (
        <DeleteConfirmModal
          visible={!!deleteTarget}
          target={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirmDelete={handleConfirmDeleteExpense}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 90,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  title: {},
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  statsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    alignItems: "center",
  },
  addCardBox: {
    borderWidth: 1.5,
    padding: 12,
    marginBottom: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  transTypeRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  typeToggleBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 6,
    borderWidth: 1,
  },
  tabsRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    marginBottom: 10,
  },
  tabItem: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginRight: 6,
  },
  tabText: {
    fontSize: 12,
  },
  tableCard: {
    borderWidth: 1,
    borderRadius: 8,
    overflow: "hidden",
  },
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
  },
  tHeadText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    minHeight: 38,
  },
  tCol: {
    paddingHorizontal: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  tCellBold: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  tCellText: {
    fontSize: 11,
  },
  tCellMuted: {
    fontSize: 10,
  },
  rozmarraKpiBanner: {
    borderWidth: 1.5,
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  quickAddExpBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  workerPresetChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  catPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  catIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  monthPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  catFilterChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 4,
  },
  monthSectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 6,
  },
  hideSectionBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
    paddingHorizontal: 2,
    flexWrap: "wrap",
    gap: 8,
  },
  hideToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  privacyToggleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cardActionBtn: {
    padding: 6,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  modalContainer: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 6,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  modalSaveBtn: {
    flex: 1.5,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
});
