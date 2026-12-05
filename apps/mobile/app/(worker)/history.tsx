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
import { useTheme } from "../../src/theme";
import { useAuthStore } from "../../src/store/useAuthStore";
import { Card, Badge, Button, Input, showToast } from "../../src/components/ui";
import { apiFetch, API_BASE_URL, invalidateApiCache } from "../../src/api/client";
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
import { ROZ_MARRA_LEDGER_ENABLED } from "../../src/features/flags";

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

export const INITIAL_WORKER_EXPENSES = [
  // November 2026
  {
    _id: "exp-w-1",
    id: "exp-w-1",
    category: "food_tea",
    amount: 250,
    description: "Sham ki chai farm labor ke liye",
    paidTo: "Local Hotel",
    paymentMethod: "cash",
    date: "2026-11-23T17:00:00.000Z",
    formattedDate: "23-Nov-2026",
    loggedBy: "Bashir Ahmed",
  },
  {
    _id: "exp-w-2",
    id: "exp-w-2",
    category: "food_tea",
    amount: 700,
    description: "Dopahar ka khana aur daal roti",
    paidTo: "Bismillah Hotel",
    paymentMethod: "cash",
    date: "2026-11-22T13:30:00.000Z",
    formattedDate: "22-Nov-2026",
    loggedBy: "Bashir Ahmed",
  },
  {
    _id: "exp-w-3",
    id: "exp-w-3",
    category: "fuel_generator",
    amount: 2000,
    description: "Load shedding generator ke liye 8L diesel",
    paidTo: "PSO Pump",
    paymentMethod: "cash",
    date: "2026-11-20T10:00:00.000Z",
    formattedDate: "20-Nov-2026",
    loggedBy: "Bashir Ahmed",
  },
  {
    _id: "exp-w-4",
    id: "exp-w-4",
    category: "cleaning_disinfection",
    amount: 450,
    description: "Shed gate par dalne ke liye 2 thailay choona",
    paidTo: "Madina Store",
    paymentMethod: "cash",
    date: "2026-11-18T09:00:00.000Z",
    formattedDate: "18-Nov-2026",
    loggedBy: "Bashir Ahmed",
  },
  {
    _id: "exp-w-5",
    id: "exp-w-5",
    category: "maintenance",
    amount: 1200,
    description: "Shed wiring aur bulb replacement",
    paidTo: "Electric Store",
    paymentMethod: "cash",
    date: "2026-11-12T14:00:00.000Z",
    formattedDate: "12-Nov-2026",
    loggedBy: "Bashir Ahmed",
  },
  // October 2026
  {
    _id: "exp-w-6",
    id: "exp-w-6",
    category: "fuel_generator",
    amount: 5200,
    description: "Diesel generator 20 Litres emergency backup",
    paidTo: "PSO Pump",
    paymentMethod: "cash",
    date: "2026-10-28T11:00:00.000Z",
    formattedDate: "28-Oct-2026",
    loggedBy: "Bashir Ahmed",
  },
  {
    _id: "exp-w-7",
    id: "exp-w-7",
    category: "food_tea",
    amount: 400,
    description: "Vaccination team ke liye chai aur biscuits",
    paidTo: "Local Hotel",
    paymentMethod: "cash",
    date: "2026-10-20T16:00:00.000Z",
    formattedDate: "20-Oct-2026",
    loggedBy: "Bashir Ahmed",
  },
  {
    _id: "exp-w-8",
    id: "exp-w-8",
    category: "cleaning_disinfection",
    amount: 1800,
    description: "Disinfectant phenyl aur spray chemical",
    paidTo: "Agri Chemicals",
    paymentMethod: "cash",
    date: "2026-10-14T09:30:00.000Z",
    formattedDate: "14-Oct-2026",
    loggedBy: "Bashir Ahmed",
  },
  {
    _id: "exp-w-9",
    id: "exp-w-9",
    category: "transport",
    amount: 600,
    description: "Market se emergency dawai lani thi (Rikshaw)",
    paidTo: "Rikshaw Driver",
    paymentMethod: "cash",
    date: "2026-10-06T15:00:00.000Z",
    formattedDate: "06-Oct-2026",
    loggedBy: "Bashir Ahmed",
  },
  // September 2026
  {
    _id: "exp-w-10",
    id: "exp-w-10",
    category: "maintenance",
    amount: 2500,
    description: "Flock tayari: Pani motor aur feeder repair",
    paidTo: "Rehman Mistri",
    paymentMethod: "cash",
    date: "2026-09-25T12:00:00.000Z",
    formattedDate: "25-Sep-2026",
    loggedBy: "Bashir Ahmed",
  },
  {
    _id: "exp-w-11",
    id: "exp-w-11",
    category: "fuel_generator",
    amount: 4800,
    description: "Generator service oil aur diesel 18L",
    paidTo: "PSO Pump",
    paymentMethod: "cash",
    date: "2026-09-18T10:00:00.000Z",
    formattedDate: "18-Sep-2026",
    loggedBy: "Bashir Ahmed",
  },
  {
    _id: "exp-w-12",
    id: "exp-w-12",
    category: "food_tea",
    amount: 850,
    description: "Safai labor dopahar khana",
    paidTo: "Bismillah Hotel",
    paymentMethod: "cash",
    date: "2026-09-10T13:00:00.000Z",
    formattedDate: "10-Sep-2026",
    loggedBy: "Bashir Ahmed",
  },
  // August 2026
  {
    _id: "exp-w-13",
    id: "exp-w-13",
    category: "cleaning_disinfection",
    amount: 900,
    description: "Choona 4 thailay aur shed wash safai",
    paidTo: "Madina Store",
    paymentMethod: "cash",
    date: "2026-08-28T09:00:00.000Z",
    formattedDate: "28-Aug-2026",
    loggedBy: "Bashir Ahmed",
  },
  {
    _id: "exp-w-14",
    id: "exp-w-14",
    category: "fuel_generator",
    amount: 3900,
    description: "Generator diesel 15 Litres",
    paidTo: "PSO Pump",
    paymentMethod: "cash",
    date: "2026-08-20T11:00:00.000Z",
    formattedDate: "20-Aug-2026",
    loggedBy: "Bashir Ahmed",
  },
  {
    _id: "exp-w-15",
    id: "exp-w-15",
    category: "maintenance",
    amount: 950,
    description: "Curtain parday rassi aur killi marammat",
    paidTo: "Hardware Store",
    paymentMethod: "cash",
    date: "2026-08-11T16:00:00.000Z",
    formattedDate: "11-Aug-2026",
    loggedBy: "Bashir Ahmed",
  },
];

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

  const [activeTab, setActiveTab] = useState<"in" | "out" | "expenses" | "daily">("in");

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

  const loadData = async () => {
    try {
      await feedState.loadFeedData();
      await dailyState.fetchDailyRecords();
      // Roz-Marra paused via feature flag — keep code, skip network
      if (ROZ_MARRA_LEDGER_ENABLED) {
        await expenseState.loadExpensesData();
      }
    } catch (err) {
      console.warn("Error loading ledger data", err);
    } finally {
      dailyState.setLoading(false);
      dailyState.setRefreshing(false);
    }
  };

  // If flag is off, never stay stuck on the hidden expenses tab
  useEffect(() => {
    if (!ROZ_MARRA_LEDGER_ENABLED && activeTab === "expenses") {
      setActiveTab("in");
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
            loadData();
          }}
          colors={[colors.primary]}
        />
      }
    >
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
                : tx("Feed Stock Ledger", "Khorak Ka Khata")}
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
              : tx("Flock Register • Stock IN & OUT Ledger", "Notebook Khata • Feed Aamad aur Rawangi")}
          </Text>
        </View>

        {activeTab === "expenses" ? (
          <TouchableOpacity
            onPress={() => setShowExpenseModal(!showExpenseModal)}
            style={[
              styles.addBtn,
              {
                backgroundColor: showExpenseModal ? colors.surface : "#D97706",
                borderColor: "#D97706",
              },
            ]}
          >
            <Ionicons
              name={showExpenseModal ? "close" : "add-circle-outline"}
              size={16}
              color={showExpenseModal ? "#D97706" : "#FFFFFF"}
              style={{ marginRight: 4 }}
            />
            <Text
              style={{
                color: showExpenseModal ? "#D97706" : "#FFFFFF",
                fontWeight: "700",
                fontSize: 12,
              }}
            >
              {showExpenseModal ? tx("Close", "Band Karein") : tx("Add Expense", "Kharcha Darj")}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={() => setShowAddModal(!showAddModal)}
            style={[
              styles.addBtn,
              {
                backgroundColor: showAddModal ? colors.surface : colors.primary,
                borderColor: colors.primary,
              },
            ]}
          >
            <Ionicons
              name={showAddModal ? "close" : "add-circle-outline"}
              size={16}
              color={showAddModal ? colors.primary : "#FFFFFF"}
              style={{ marginRight: 4 }}
            />
            <Text
              style={{
                color: showAddModal ? colors.primary : "#FFFFFF",
                fontWeight: "700",
                fontSize: 12,
              }}
            >
              {showAddModal ? tx("Close", "Band Karein") : tx("Feed Entry", "Feed Entry")}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Stock Overview Cards */}
      <View style={styles.statsRow}>
        <View
          style={[
            styles.statCard,
            {
              backgroundColor: mode === "dark" ? "rgba(16, 185, 129, 0.15)" : "#ECFDF5",
              borderColor: mode === "dark" ? "#059669" : "#10B981",
            },
          ]}
        >
          <Text style={{ fontSize: 11, fontWeight: "700", color: mode === "dark" ? "#34D399" : "#047857" }}>
            {tx("TOTAL FEED IN", "KUL FEED AAMAD")}
          </Text>
          <Text style={{ fontSize: 20, fontWeight: "800", color: mode === "dark" ? "#6EE7B7" : "#065F46" }}>
            {totalBagsIn}
          </Text>
          <Text style={{ fontSize: 10, color: mode === "dark" ? "#A7F3D0" : "#047857" }}>{tx("Incoming Bags", "Aamad Borian")}</Text>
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
          <Text style={{ fontSize: 10, color: mode === "dark" ? "#FECACA" : "#B91C1C" }}>{tx("Outgoing Bags", "Rawangi Borian")}</Text>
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
            {availableStockBags}
          </Text>
          <Text style={{ fontSize: 10, color: mode === "dark" ? "#BFDBFE" : "#1D4ED8" }}>{tx("Bags in Shed", "Shed Mein Borian")}</Text>
        </View>
      </View>

      {/* Add Feed Transaction Modal/Card */}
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

      {/* Tabs Switcher: Feed In | Feed Out | Roz-Marra | Daily Records */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ flexDirection: "row", alignItems: "center" }}
        style={[styles.tabsRow, { borderBottomColor: colors.border }]}
      >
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
              {tx("Stock OUT", "Feed Gayi")} ({feedOutList.length})
            </Text>
          </View>
        </TouchableOpacity>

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
      {/* TAB 1: FEED IN TABLE (PHOTO 4 PAGE 1) */}
      {/* ========================================================================= */}
      {activeTab === "in" && (
        <StockInSection
          feedState={feedState}
          tx={tx}
          colors={colors}
          mode={mode}
          styles={styles}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 2: FEED OUT TABLE (PHOTO 4 PAGE 2) */}
      {/* ========================================================================= */}
      {activeTab === "out" && (
        <StockOutSection
          feedState={feedState}
          tx={tx}
          colors={colors}
          mode={mode}
          styles={styles}
        />
      )}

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
