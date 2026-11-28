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

export const STORAGE_KEY_FEED_IN = "@broiler_farm_feed_in_v2";
export const STORAGE_KEY_FEED_OUT = "@broiler_farm_feed_out_v2";
export const STORAGE_KEY_OFFLINE_EXPENSES = "@broiler_farm_offline_expenses_v2";
export const STORAGE_KEY_HIDDEN_EXPENSES = "@broiler_farm_hidden_expenses_v1";

export interface WorkerExpensePreset {
  label: string;
  labelUr: string;
  category: string;
  defaultDesc: string;
  defaultDescUr: string;
  icon: string;
  suggestedAmount: string;
}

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

export const getWorkerCategoryDetails = (cat: string) => {
  switch (cat) {
    case "food_tea":
      return { labelUr: "Chai / Khana", labelEn: "Tea & Meals", color: "#D97706", icon: "cafe" };
    case "fuel_generator":
      return { labelUr: "Generator Diesel", labelEn: "Generator Fuel", color: "#2563EB", icon: "speedometer" };
    case "cleaning_disinfection":
      return { labelUr: "Safai / Choona", labelEn: "Cleaning & Lime", color: "#059669", icon: "sparkles" };
    case "maintenance":
      return { labelUr: "Farm Marammat", labelEn: "Maintenance", color: "#7C3AED", icon: "hammer" };
    case "transport":
      return { labelUr: "Kiraya / Transport", labelEn: "Transport", color: "#0891B2", icon: "bicycle" };
    case "medicine":
    case "vaccine":
      return { labelUr: "Dawai / Medical", labelEn: "Medicine", color: "#DC2626", icon: "medkit" };
    default:
      return { labelUr: "Mutafarriq Kharcha", labelEn: "Misc Petty Cash", color: "#64748B", icon: "receipt" };
  }
};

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
  const rawShed = user?.assignedShedId;
  const shedId =
    (typeof rawShed === "object" && rawShed ? (rawShed.id || rawShed._id) : null) ||
    (typeof rawShed === "string" ? rawShed : null) ||
    (typeof user?.shed === "string" ? user?.shed : user?.shed?.id) ||
    (user?.username === "worker2" || user?.name?.toLowerCase().includes("two") ? "shed_002" : "shed_001");

  const isShed1 =
    shedId === "shed_001" ||
    shedId === "1" ||
    user?.username === "worker1" ||
    user?.name?.toLowerCase().includes("bashir");

  const currentShedName =
    user?.shed?.name ||
    (shedId === "shed_002" ? "Shed 2" : "Shed 1");

  const [activeTab, setActiveTab] = useState<"in" | "out" | "expenses" | "daily">("in");

  // Roz-Marra Daily Petty Cash Expenses State
  const [expensesList, setExpensesList] = useState<any[]>(isShed1 ? INITIAL_WORKER_EXPENSES : []);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expCategory, setExpCategory] = useState("food_tea");
  const [expAmount, setExpAmount] = useState("");
  const [expDesc, setExpDesc] = useState("");
  const [expPaidTo, setExpPaidTo] = useState("");
  const [expSubmitting, setExpSubmitting] = useState(false);

  // Month & Category Filter + Search State for Roz-Marra Khata
  const [selectedExpMonth, setSelectedExpMonth] = useState<string>("all");
  const [selectedExpCategory, setSelectedExpCategory] = useState<string>("all");
  const [expSearchQuery, setExpSearchQuery] = useState<string>("");

  // Hide / Unhide System State
  const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});
  const [hideAmounts, setHideAmounts] = useState<boolean>(false);
  const [hiddenExpenseIds, setHiddenExpenseIds] = useState<string[]>([]);
  const [showHiddenOnly, setShowHiddenOnly] = useState<boolean>(false);

  // Edit Expense Modal / Form State
  const [editingExpense, setEditingExpense] = useState<any | null>(null);
  const [editExpAmount, setEditExpAmount] = useState("");
  const [editExpDesc, setEditExpDesc] = useState("");
  const [editExpPaidTo, setEditExpPaidTo] = useState("");
  const [editExpCategory, setEditExpCategory] = useState("food_tea");
  const [editSubmitting, setEditSubmitting] = useState(false);

  const STORAGE_KEY_FEED_IN = `@broiler_farm_feed_in_${shedId}`;
  const STORAGE_KEY_FEED_OUT = `@broiler_farm_feed_out_${shedId}`;
  const STORAGE_KEY_CLOSING_STOCK = `@broiler_farm_daily_closing_stock_${shedId}`;

  const [feedInList, setFeedInList] = useState<any[]>(isShed1 ? INITIAL_REAL_FEED_IN : []);
  const [feedOutList, setFeedOutList] = useState<any[]>(isShed1 ? INITIAL_REAL_FEED_OUT : []);
  const [availableStockBags, setAvailableStockBags] = useState<number>(isShed1 ? 191 : 0);
  const [dailyRecords, setDailyRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Quick Feed Transaction Modal / Card
  const [showAddModal, setShowAddModal] = useState(false);
  const [transType, setTransType] = useState<"in" | "out">("in");
  const [partyName, setPartyName] = useState("");
  const [bagCount, setBagCount] = useState("");
  const [transRemarks, setTransRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    try {
      // 1. Load Real Feed IN from storage
      const storedIn = await AsyncStorage.getItem(STORAGE_KEY_FEED_IN);
      if (storedIn) {
        const parsed = JSON.parse(storedIn);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setFeedInList(parsed);
        } else {
          setFeedInList(isShed1 ? INITIAL_REAL_FEED_IN : []);
        }
      } else {
        setFeedInList(isShed1 ? INITIAL_REAL_FEED_IN : []);
      }

      // 2. Load Real Feed OUT from storage
      const storedOut = await AsyncStorage.getItem(STORAGE_KEY_FEED_OUT);
      if (storedOut) {
        const parsed = JSON.parse(storedOut);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setFeedOutList(parsed);
        } else {
          setFeedOutList(isShed1 ? INITIAL_REAL_FEED_OUT : []);
        }
      } else {
        setFeedOutList(isShed1 ? INITIAL_REAL_FEED_OUT : []);
      }

      // 3. Load Available Closing Stock from farm register
      const storedStock = await AsyncStorage.getItem(STORAGE_KEY_CLOSING_STOCK);
      if (storedStock) {
        const numStock = parseInt(storedStock, 10);
        if (!isNaN(numStock)) {
          setAvailableStockBags(numStock);
        }
      } else {
        const storedFeed = await AsyncStorage.getItem(`@broiler_farm_feed_log_${shedId}`);
        if (storedFeed) {
          const parsed = JSON.parse(storedFeed);
          if (Array.isArray(parsed) && parsed[0]?.remainingBags !== undefined) {
            setAvailableStockBags(parsed[0].remainingBags);
          }
        } else {
          setAvailableStockBags(isShed1 ? 191 : 0);
        }
      }

      // 4. Load Daily Log Records
      if (shedId) {
        const res = await apiFetch(`/api/daily-records?shedId=${shedId}`);
        if (res.success && res.data && res.data.length > 0) {
          setDailyRecords(res.data);
        } else {
          const cached = await OfflineStore.getLocalCache("DAILY_RECORD");
          if (cached && cached.length > 0) {
            setDailyRecords(cached);
          } else {
            const storedFeed = await AsyncStorage.getItem(`@broiler_farm_feed_log_${shedId}`);
            if (storedFeed) {
              const parsed = JSON.parse(storedFeed);
              if (Array.isArray(parsed) && parsed.length > 0) {
                setDailyRecords(
                  parsed.map((f: any) => ({
                    id: f.id,
                    date: f.date,
                    ageInDays: f.dayNumber,
                    feedUsedBags: f.usedBags,
                    isLocked: true,
                    createdBy: { name: user?.name || (isShed1 ? "Bashir Ahmed" : "Ahmed Two") },
                  }))
                );
              } else {
                setDailyRecords([]);
              }
            } else {
              setDailyRecords([]);
            }
          }
        }
      }
      // 5. Load Roz-Marra Expenses from storage / API
      try {
        const storedExp = await AsyncStorage.getItem(STORAGE_KEY_OFFLINE_EXPENSES);
        if (storedExp) {
          const parsed = JSON.parse(storedExp);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setExpensesList(parsed);
          } else {
            setExpensesList(isShed1 ? INITIAL_WORKER_EXPENSES : []);
          }
        } else {
          setExpensesList(isShed1 ? INITIAL_WORKER_EXPENSES : []);
        }

        // Try API
        const apiRes = await apiFetch("/api/expenses");
        if (apiRes.success && Array.isArray(apiRes.data) && apiRes.data.length > 0) {
          setExpensesList(apiRes.data);
          await AsyncStorage.setItem(STORAGE_KEY_OFFLINE_EXPENSES, JSON.stringify(apiRes.data));
        }
      } catch (e) {
        console.warn("Could not sync expenses from API", e);
      }

      // 6. Load Hidden Expenses list
      try {
        const storedHidden = await AsyncStorage.getItem(STORAGE_KEY_HIDDEN_EXPENSES);
        if (storedHidden) {
          const parsed = JSON.parse(storedHidden);
          if (Array.isArray(parsed)) {
            setHiddenExpenseIds(parsed);
          }
        }
      } catch (e) {
        console.warn("Could not load hidden expenses", e);
      }
    } catch (err) {
      console.warn("Error loading ledger data", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [shedId]);

  // Stock summary calculation
  const totalBagsIn = feedInList.reduce((sum, item) => sum + item.bags, 0);
  const totalBagsOut = feedOutList.reduce((sum, item) => sum + item.bags, 0);

  // Roz-Marra summary calculation (all petty cash expenses excluding bulk chicks & feed purchases)
  const rozMarraList = useMemo(() => {
    return expensesList.filter((e) => !["feed", "chicks"].includes(e.category));
  }, [expensesList]);

  const totalRozMarraExpenses = useMemo(() => {
    return rozMarraList.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }, [rozMarraList]);

  // Dynamically extract available months with counts and totals
  const availableMonths = useMemo(() => {
    const monthsMap = new Map<string, { key: string; label: string; count: number; total: number }>();
    for (const item of rozMarraList) {
      const d = item.date ? new Date(item.date) : new Date();
      if (!isNaN(d.getTime())) {
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const label = d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
        const cur = monthsMap.get(key) || { key, label, count: 0, total: 0 };
        cur.count += 1;
        cur.total += (Number(item.amount) || 0);
        monthsMap.set(key, cur);
      }
    }
    return Array.from(monthsMap.values()).sort((a, b) => b.key.localeCompare(a.key));
  }, [rozMarraList]);

  // Filtered List based on selected month, category, search query, and hidden filter
  const filteredRozMarraList = useMemo(() => {
    return rozMarraList.filter((item) => {
      const itemId = item._id || item.id;
      const isHidden = hiddenExpenseIds.includes(itemId);

      // Hidden entries view toggle
      if (showHiddenOnly) {
        if (!isHidden) return false;
      } else {
        if (isHidden) return false;
      }

      // Month Filter
      if (selectedExpMonth !== "all") {
        const d = item.date ? new Date(item.date) : new Date();
        if (!isNaN(d.getTime())) {
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
          if (key !== selectedExpMonth) return false;
        }
      }
      // Category Filter
      if (selectedExpCategory !== "all") {
        if (item.category !== selectedExpCategory) return false;
      }
      // Search Query
      if (expSearchQuery.trim()) {
        const q = expSearchQuery.toLowerCase().trim();
        const desc = (item.description || "").toLowerCase();
        const paid = (item.paidTo || "").toLowerCase();
        const cat = (item.category || "").toLowerCase();
        if (!desc.includes(q) && !paid.includes(q) && !cat.includes(q)) return false;
      }
      return true;
    });
  }, [rozMarraList, selectedExpMonth, selectedExpCategory, expSearchQuery, hiddenExpenseIds, showHiddenOnly]);

  const filteredRozMarraTotal = useMemo(() => {
    return filteredRozMarraList.reduce((acc, item) => acc + (Number(item.amount) || 0), 0);
  }, [filteredRozMarraList]);

  // Grouped by Month for sectioned display
  const groupedRozMarraByMonth = useMemo(() => {
    const groups: { [key: string]: { key: string; monthLabel: string; items: any[]; total: number } } = {};
    for (const item of filteredRozMarraList) {
      const d = item.date ? new Date(item.date) : new Date();
      const monthKey = !isNaN(d.getTime())
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
        : "other";
      const monthLabel = !isNaN(d.getTime())
        ? d.toLocaleDateString("en-US", { month: "long", year: "numeric" })
        : (isUrdu ? "Deegar" : "Other");

      if (!groups[monthKey]) {
        groups[monthKey] = { key: monthKey, monthLabel, items: [], total: 0 };
      }
      groups[monthKey].items.push(item);
      groups[monthKey].total += (Number(item.amount) || 0);
    }
    return Object.values(groups).sort((a, b) => b.key.localeCompare(a.key));
  }, [filteredRozMarraList, isUrdu]);

  // Hide / Unhide Helper Functions
  const toggleMonthCollapse = (monthKey: string) => {
    setCollapsedMonths((prev) => ({
      ...prev,
      [monthKey]: !prev[monthKey],
    }));
  };

  const areAllMonthsCollapsed = useMemo(() => {
    if (groupedRozMarraByMonth.length === 0) return false;
    return groupedRozMarraByMonth.every((g) => collapsedMonths[g.key]);
  }, [groupedRozMarraByMonth, collapsedMonths]);

  const toggleAllMonths = () => {
    if (areAllMonthsCollapsed) {
      setCollapsedMonths({});
    } else {
      const allCollapsed: Record<string, boolean> = {};
      for (const g of groupedRozMarraByMonth) {
        allCollapsed[g.key] = true;
      }
      setCollapsedMonths(allCollapsed);
    }
  };

  const toggleHideExpense = async (itemId: string) => {
    const isHidden = hiddenExpenseIds.includes(itemId);
    const next = isHidden
      ? hiddenExpenseIds.filter((id) => id !== itemId)
      : [...hiddenExpenseIds, itemId];
    setHiddenExpenseIds(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY_HIDDEN_EXPENSES, JSON.stringify(next));
    } catch (e) {
      console.warn("Error saving hidden expenses", e);
    }

    showToast({
      type: isHidden ? "success" : "info",
      title: isHidden ? tx("Entry Unhidden", "Entry Dikhayi Gayi") : tx("Entry Hidden", "Entry Chhupa Di Gayi"),
      message: isHidden
        ? tx("Entry is now visible in the active ledger.", "Entry ab wapas khata register mein shamil hai.")
        : tx("Entry has been hidden. Tap 'Hidden' to restore anytime.", "Entry chhupa di gayi hai. 'Chhupi Hui' button se kisi waqt wapas la sakte hain."),
    });
  };

  const handleSaveTransaction = async () => {
    const numBags = parseInt(bagCount, 10);
    if (!partyName.trim() || !numBags || numBags <= 0) {
      showToast({
        type: "warning",
        title: "Tafseel Darj Karein",
        message: "Party ka naam aur borian darj karein.",
      });
      Alert.alert("Required", "Party ka naam aur borian darj karein.");
      return;
    }

    setSubmitting(true);
    const todayStr = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    try {
      if (transType === "in") {
        const newIn = {
          id: `in-${Date.now()}`,
          date: todayStr,
          millParty: partyName.trim(),
          bags: numBags,
          vehicleNo: transRemarks.trim() || "Local Transport",
          receivedBy: user?.name || (isShed1 ? "Bashir Ahmed" : "Ahmed Two"),
        };
        const updated = [newIn, ...feedInList];
        setFeedInList(updated);
        await AsyncStorage.setItem(STORAGE_KEY_FEED_IN, JSON.stringify(updated));
        const newStock = availableStockBags + numBags;
        setAvailableStockBags(newStock);
        await AsyncStorage.setItem(STORAGE_KEY_CLOSING_STOCK, `${newStock}`);
      } else {
        const newOut = {
          id: `out-${Date.now()}`,
          date: todayStr,
          recipientParty: partyName.trim(),
          bags: numBags,
          reason: transRemarks.trim() || "Farm Transfer",
        };
        const updated = [newOut, ...feedOutList];
        setFeedOutList(updated);
        await AsyncStorage.setItem(STORAGE_KEY_FEED_OUT, JSON.stringify(updated));
        const newStock = Math.max(0, availableStockBags - numBags);
        setAvailableStockBags(newStock);
        await AsyncStorage.setItem(STORAGE_KEY_CLOSING_STOCK, `${newStock}`);
      }

      await OfflineStore.enqueueMutation("FEED_TRANSFER", "CREATE", {
        type: transType,
        party: partyName.trim(),
        bags: numBags,
        date: todayStr,
        remarks: transRemarks.trim(),
        shedId,
      });

      if (token && user) {
        syncWithServer(API_BASE_URL, token, user.id).catch((e) =>
          console.warn(e),
        );
      }

      showToast({
        type: "success",
        title: tx("Feed Transaction Saved!", "Feed Transaction Mehfooz!"),
        message: tx(
          `${numBags} bags recorded in ${transType === "in" ? "Feed In" : "Feed Out"}.`,
          `${numBags} borian ${transType === "in" ? "Aamad" : "Rawangi"} mein darj ho gayi hain.`
        ),
      });

      Alert.alert(
        tx("Saved!", "Mehfooz Ho Gaya!"),
        tx(
          `${numBags} bags recorded in ${transType === "in" ? "Feed In" : "Feed Out"}.`,
          `${numBags} borian ${transType === "in" ? "Aamad" : "Rawangi"} mein darj ho gayi hain.`
        ),
      );
      setShowAddModal(false);
      setPartyName("");
      setBagCount("");
      setTransRemarks("");
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Save Failed",
        message: err.message || "Failed to save transaction",
      });
      Alert.alert("Error", err.message || "Failed to save transaction");
    } finally {
      setSubmitting(false);
    }
  };

  // Save new Roz-Marra Petty Cash expense (Chai, Khana, Diesel, Safai, etc.)
  const handleSaveExpense = async () => {
    const numAmt = parseFloat(expAmount);
    if (isNaN(numAmt) || numAmt <= 0) {
      showToast({
        type: "warning",
        title: tx("Enter Valid Amount", "Sahi Raqam Darj Karein"),
        message: tx("Amount must be greater than 0.", "Raqam 0 se zyada honi chahiye."),
      });
      Alert.alert("Required", "Raqam (Rs.) darj karein.");
      return;
    }

    setExpSubmitting(true);
    const todayISO = new Date().toISOString().split("T")[0];
    const todayFormatted = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    const newExpItem = {
      _id: `exp-${Date.now()}`,
      id: `exp-${Date.now()}`,
      category: expCategory,
      amount: numAmt,
      description: expDesc.trim() || (isUrdu ? "Roz-marra farm kharcha" : "Daily farm petty expense"),
      paidTo: expPaidTo.trim() || user?.name || (isShed1 ? "Bashir Ahmed (Worker)" : "Worker"),
      paymentMethod: "cash",
      date: todayISO,
      formattedDate: todayFormatted,
      loggedBy: user?.name || (isShed1 ? "Bashir Ahmed" : "Worker"),
    };

    try {
      const updated = [newExpItem, ...expensesList];
      setExpensesList(updated);
      await AsyncStorage.setItem(STORAGE_KEY_OFFLINE_EXPENSES, JSON.stringify(updated));

      // Sync with API
      apiFetch("/api/expenses", {
        method: "POST",
        body: JSON.stringify({
          category: expCategory,
          amount: numAmt,
          description: newExpItem.description,
          paidTo: newExpItem.paidTo,
          paymentMethod: "cash",
          date: todayISO,
        }),
      }).catch((e) => console.warn("Offline expense will sync later", e));

      invalidateApiCache("/api/expenses");

      showToast({
        type: "success",
        title: tx("Expense Recorded!", "Kharcha Darj Ho Gaya!"),
        message: `Rs. ${numAmt.toLocaleString()} ${newExpItem.description}`,
      });

      Alert.alert(
        tx("Saved!", "Mehfooz Ho Gaya!"),
        tx(`Rs. ${numAmt.toLocaleString()} recorded in Roz-Marra Khata.`, `Rs. ${numAmt.toLocaleString()} Roz-Marra Khata mein mehfooz ho gaye.`)
      );

      setShowExpenseModal(false);
      setExpAmount("");
      setExpDesc("");
      setExpPaidTo("");
      setExpCategory("food_tea");
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Save Failed",
        message: err.message || "Failed to save expense",
      });
      Alert.alert("Error", err.message || "Failed to save expense");
    } finally {
      setExpSubmitting(false);
    }
  };

  // Open Edit Expense Modal
  const handleOpenEditExpense = (item: any) => {
    setEditingExpense(item);
    setEditExpAmount(String(item.amount || ""));
    setEditExpDesc(item.description || "");
    setEditExpPaidTo(item.paidTo || "");
    setEditExpCategory(item.category || "food_tea");
  };

  // Save Updated Expense
  const handleUpdateExpense = async () => {
    if (!editingExpense) return;
    const numAmt = parseFloat(editExpAmount);
    if (isNaN(numAmt) || numAmt <= 0) {
      showToast({
        type: "warning",
        title: tx("Enter Valid Amount", "Sahi Raqam Darj Karein"),
        message: tx("Amount must be greater than 0.", "Raqam 0 se zyada honi chahiye."),
      });
      return;
    }

    setEditSubmitting(true);
    const expId = editingExpense._id || editingExpense.id;
    const updatedItem = {
      ...editingExpense,
      category: editExpCategory,
      amount: numAmt,
      description: editExpDesc.trim() || editingExpense.description,
      paidTo: editExpPaidTo.trim() || editingExpense.paidTo,
    };

    try {
      const updatedList = expensesList.map((e) => ((e._id || e.id) === expId ? updatedItem : e));
      setExpensesList(updatedList);
      await AsyncStorage.setItem(STORAGE_KEY_OFFLINE_EXPENSES, JSON.stringify(updatedList));

      // Sync with API
      const expDate = editingExpense.date ? editingExpense.date.split("T")[0] : new Date().toISOString().split("T")[0];
      apiFetch(`/api/expenses/${expId}`, {
        method: "PUT",
        body: JSON.stringify({
          category: editExpCategory,
          amount: numAmt,
          description: updatedItem.description,
          paidTo: updatedItem.paidTo,
          paymentMethod: updatedItem.paymentMethod || "cash",
          date: expDate,
        }),
      }).catch((e) => console.warn("API update expense error", e));

      invalidateApiCache("/api/expenses");

      showToast({
        type: "success",
        title: tx("Expense Updated!", "Kharcha Update Ho Gaya!"),
        message: `Rs. ${numAmt.toLocaleString()} ${updatedItem.description}`,
      });

      setEditingExpense(null);
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Update Failed",
        message: err.message || "Failed to update expense",
      });
    } finally {
      setEditSubmitting(false);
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
            const filtered = expensesList.filter((e) => (e._id || e.id) !== id);
            setExpensesList(filtered);
            await AsyncStorage.setItem(STORAGE_KEY_OFFLINE_EXPENSES, JSON.stringify(filtered));
            apiFetch(`/api/expenses/${id}`, { method: "DELETE" }).catch((e) => console.warn(e));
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
      {showAddModal && (
        <View
          style={[
            styles.addCardBox,
            {
              backgroundColor: colors.card,
              borderColor: colors.primary,
              borderRadius: borderRadius.md,
            },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
            <Ionicons
              name="add-circle"
              size={18}
              color={colors.primary}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{
                fontSize: typography.sizes.base,
                fontWeight: typography.weights.bold,
                color: colors.primary,
              }}
            >
              {tx("Record New Feed Entry", "Nayi Feed Entry Darj Karein")}
            </Text>
          </View>

          {/* In vs Out Toggle */}
          <View style={styles.transTypeRow}>
            <TouchableOpacity
              onPress={() => setTransType("in")}
              style={[
                styles.typeToggleBtn,
                {
                  backgroundColor:
                    transType === "in" ? colors.primary : colors.surface,
                  borderColor:
                    transType === "in" ? colors.primary : colors.border,
                },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Ionicons
                  name="arrow-down-circle-outline"
                  size={16}
                  color={transType === "in" ? "#fff" : colors.text}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={{
                    color: transType === "in" ? "#fff" : colors.text,
                    fontWeight: "700",
                    fontSize: 12,
                  }}
                >
                  {tx("+ Stock IN", "+ Feed Aayi")}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setTransType("out")}
              style={[
                styles.typeToggleBtn,
                {
                  backgroundColor:
                    transType === "out" ? colors.danger : colors.surface,
                  borderColor:
                    transType === "out" ? colors.danger : colors.border,
                },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Ionicons
                  name="arrow-up-circle-outline"
                  size={16}
                  color={transType === "out" ? "#fff" : colors.text}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={{
                    color: transType === "out" ? "#fff" : colors.text,
                    fontWeight: "700",
                    fontSize: 12,
                  }}
                >
                  {tx("- Stock OUT", "- Feed Baahir Bheji")}
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          <Input
            label={
              transType === "in"
                ? tx("Feed Mill / Supplier", "Feed Mill / Party")
                : tx("Recipient / Destination Shed", "Recipient Party / Shed")
            }
            placeholder={
              transType === "in"
                ? tx("e.g. Star Feed Grower", "e.g. Star Feed Grower")
                : tx("e.g. Dr. Ahsan / Kunjah Farm", "e.g. Dr. Ahsan / Kunjah Farm")
            }
            value={partyName}
            onChangeText={setPartyName}
          />

          <Input
            label={tx("Bags Count", "Borian")}
            placeholder="e.g. 100"
            value={bagCount}
            onChangeText={setBagCount}
            keyboardType="numeric"
            suffix={tx("Bags", "Borian")}
          />

          <Input
            label={
              transType === "in"
                ? tx("Vehicle Number / Note", "Gari Number / Bilty / Note")
                : tx("Transfer Remarks / Reason", "Wajah / Transfer Remarks")
            }
            placeholder={tx("e.g. Vehicle # GL-4821", "e.g. Gari # GL-4821")}
            value={transRemarks}
            onChangeText={setTransRemarks}
          />

          <View style={{ marginTop: 8 }}>
            <Button
              title={
                submitting
                  ? tx("Saving...", "Mehfooz Ho Raha Hai...")
                  : tx("Save To Ledger", "Ledger Mein Darj Karein")
              }
              onPress={handleSaveTransaction}
              loading={submitting}
              size="md"
            />
          </View>
        </View>
      )}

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
                  color: activeTab === "expenses" ? "#D97706" : colors.textMuted,
                  fontWeight: activeTab === "expenses" ? "800" : "600",
                },
              ]}
            >
              {tx("Roz-Marra Kharcha", "Roz-Marra Kharcha")} ({rozMarraList.length})
            </Text>
          </View>
        </TouchableOpacity>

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
        <View style={[styles.tableCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.tableHeader, { backgroundColor: mode === "dark" ? colors.surface : "#1E293B" }]}>
            <View style={[styles.tCol, { width: 85 }]}>
              <Text style={styles.tHeadText}>{tx("DATE", "TAREEKH")}</Text>
            </View>
            <View style={[styles.tCol, { flex: 1 }]}>
              <Text style={[styles.tHeadText, { textAlign: "left" }]}>
                {tx("DESCRIPTION & PARTY", "TAFSEEL AUR PARTY")}
              </Text>
            </View>
            <View style={[styles.tCol, { width: 75 }]}>
              <Text style={styles.tHeadText}>{tx("BAGS", "BORIAN")}</Text>
            </View>
            <View style={[styles.tCol, { width: 90 }]}>
              <Text style={styles.tHeadText}>{tx("VEHICLE", "GARI")}</Text>
            </View>
          </View>

          {feedInList.map((item, idx) => (
            <View
              key={item.id}
              style={[
                styles.tableRow,
                {
                  backgroundColor: idx % 2 === 0 ? colors.card : colors.surface,
                  borderBottomColor: colors.border,
                },
              ]}
            >
              <View style={[styles.tCol, { width: 85 }]}>
                <Text style={[styles.tCellBold, { color: colors.text }]}>{item.date}</Text>
              </View>
              <View
                style={[styles.tCol, { flex: 1, alignItems: "flex-start" }]}
              >
                <Text style={[styles.tCellText, { color: colors.textSecondary }]}>{item.millParty}</Text>
              </View>
              <View style={[styles.tCol, { width: 75 }]}>
                <Text
                  style={[
                    styles.tCellBold,
                    { color: "#059669", fontSize: 13 },
                  ]}
                >
                  +{item.bags}
                </Text>
              </View>
              <View style={[styles.tCol, { width: 90 }]}>
                <Text style={[styles.tCellMuted, { color: colors.textMuted }]}>{item.vehicleNo}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: FEED OUT TABLE (PHOTO 4 PAGE 2) */}
      {/* ========================================================================= */}
      {activeTab === "out" && (
        <View style={[styles.tableCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.tableHeader, { backgroundColor: mode === "dark" ? colors.surface : "#1E293B" }]}>
            <View style={[styles.tCol, { width: 85 }]}>
              <Text style={styles.tHeadText}>{tx("DATE", "TAREEKH")}</Text>
            </View>
            <View style={[styles.tCol, { flex: 1 }]}>
              <Text style={[styles.tHeadText, { textAlign: "left" }]}>
                {tx("PARTY / SHED", "PARTY AUR SHED")}
              </Text>
            </View>
            <View style={[styles.tCol, { width: 75 }]}>
              <Text style={styles.tHeadText}>{tx("BAGS", "BORIAN")}</Text>
            </View>
            <View style={[styles.tCol, { width: 110 }]}>
              <Text style={styles.tHeadText}>{tx("REMARKS", "TAFSEEL / WAJAH")}</Text>
            </View>
          </View>

          {feedOutList.map((item, idx) => (
            <View
              key={item.id}
              style={[
                styles.tableRow,
                {
                  backgroundColor: idx % 2 === 0 ? colors.card : colors.surface,
                  borderBottomColor: colors.border,
                },
              ]}
            >
              <View style={[styles.tCol, { width: 85 }]}>
                <Text style={[styles.tCellBold, { color: colors.text }]}>{item.date}</Text>
              </View>
              <View
                style={[styles.tCol, { flex: 1, alignItems: "flex-start" }]}
              >
                <Text style={[styles.tCellText, { color: colors.textSecondary }]}>{item.recipientParty}</Text>
              </View>
              <View style={[styles.tCol, { width: 75 }]}>
                <Text
                  style={[
                    styles.tCellBold,
                    { color: "#DC2626", fontSize: 13 },
                  ]}
                >
                  -{item.bags}
                </Text>
              </View>
              <View style={[styles.tCol, { width: 110 }]}>
                <Text style={[styles.tCellMuted, { color: colors.textMuted }]} numberOfLines={1}>
                  {item.reason}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: DAILY RECORDS HISTORY */}
      {/* ========================================================================= */}
      {activeTab === "daily" && (
        <View style={{ marginTop: 6 }}>
          {dailyRecords.length === 0 ? (
            <Card style={{ padding: 20, alignItems: "center" }}>
              <Text style={{ color: colors.textSecondary }}>
                {tx("No daily entries found.", "Koi rozana entry nahi mili.")}
              </Text>
            </Card>
          ) : (
            dailyRecords.map((record) => (
              <Card
                key={record._id || record.id || record.date}
                style={{ marginVertical: 4 }}
                elevated
              >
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
                        fontSize: typography.sizes.base,
                        fontWeight: typography.weights.bold,
                      }}
                    >
                      {record.date} (Day {record.ageInDays})
                    </Text>
                    <Text
                      style={{
                        color: colors.textMuted,
                        fontSize: typography.sizes.xs,
                      }}
                    >
                      Logged by {record.createdBy?.name || user?.name || "Worker"}
                    </Text>
                  </View>
                  <Badge
                    label={record.isLocked ? "LOCKED" : "EDITABLE"}
                    variant={record.isLocked ? "neutral" : "success"}
                    size="sm"
                  />
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    marginTop: 8,
                    gap: 12,
                  }}
                >
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                    Feed:{" "}
                    <Text style={{ fontWeight: "700", color: colors.primary }}>
                      {record.feedUsedBags || 0} bags
                    </Text>
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                    Mortality:{" "}
                    <Text style={{ fontWeight: "700", color: colors.danger }}>
                      {record.mortalityCount || 0} birds
                    </Text>
                  </Text>
                </View>
              </Card>
            ))
          )}
        </View>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: ROZ-MARRA KHARCHA (DAILY PETTY CASH EXPENSES WITH MONTH FILTER & CRUD) */}
      {/* ========================================================================= */}
      {activeTab === "expenses" && (
        <View style={{ marginTop: 4 }}>
          {/* Roz-Marra Summary KPI Banner */}
          <View
            style={[
              styles.rozmarraKpiBanner,
              {
                backgroundColor: mode === "dark" ? "rgba(217, 119, 6, 0.15)" : "#FFFBEB",
                borderColor: mode === "dark" ? "#D97706" : "#F59E0B",
              },
            ]}
          >
            <View style={{ flex: 1, marginRight: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Ionicons name="receipt" size={18} color="#D97706" />
                <Text style={{ fontSize: 11, fontWeight: "800", color: "#B45309", letterSpacing: 0.5 }}>
                  {showHiddenOnly
                    ? tx("CHHUPI HUI ENTRIES (ARCHIVE)", "CHHUPI HUI ENTRIES (ARCHIVE)")
                    : selectedExpMonth === "all"
                    ? tx("ROZ-MARRA KHATA (ALL MONTHS)", "ROZ-MARRA KHATA (TAMAM MAHEENAY)")
                    : `${tx("ROZ-MARRA KHATA", "ROZ-MARRA KHATA")} • ${availableMonths.find(m => m.key === selectedExpMonth)?.label || selectedExpMonth}`}
                </Text>
              </View>
              <Text style={{ fontSize: 24, fontWeight: "900", color: "#92400E", marginTop: 4 }}>
                {hideAmounts ? "Rs. •••••••" : `Rs. ${filteredRozMarraTotal.toLocaleString()}`}
              </Text>
              <Text style={{ fontSize: 11, color: "#B45309", marginTop: 2 }}>
                {tx(
                  `${filteredRozMarraList.length} expenses • Avg: ${hideAmounts ? "Rs. ••••" : `Rs. ${Math.round(filteredRozMarraTotal / (filteredRozMarraList.length || 1)).toLocaleString()}`} / entry`,
                  `${filteredRozMarraList.length} kharche • Ausat: ${hideAmounts ? "Rs. ••••" : `Rs. ${Math.round(filteredRozMarraTotal / (filteredRozMarraList.length || 1)).toLocaleString()}`} / entry`
                )}
              </Text>
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {/* Privacy Eye Toggle */}
              <TouchableOpacity
                onPress={() => setHideAmounts(!hideAmounts)}
                style={[
                  styles.privacyToggleBtn,
                  {
                    backgroundColor: hideAmounts ? (mode === "dark" ? "#78350F" : "#FEF3C7") : "rgba(217, 119, 6, 0.15)",
                    borderColor: "#D97706",
                  },
                ]}
                accessibilityLabel={hideAmounts ? "Show Amounts" : "Hide Amounts"}
              >
                <Ionicons
                  name={hideAmounts ? "eye-off" : "eye-outline"}
                  size={16}
                  color="#92400E"
                />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setShowExpenseModal(!showExpenseModal)}
                style={[
                  styles.quickAddExpBtn,
                  {
                    backgroundColor: showExpenseModal ? colors.surface : "#D97706",
                    borderColor: "#D97706",
                  },
                ]}
              >
              <Ionicons
                name={showExpenseModal ? "close-circle-outline" : "add-circle-outline"}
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
                {showExpenseModal ? tx("Close", "Band Karein") : tx("+ Add Expense", "+ Naya Kharcha")}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

          {/* Quick Expense Logging Form */}
          {showExpenseModal && (
            <View
              style={[
                styles.addCardBox,
                {
                  backgroundColor: colors.card,
                  borderColor: "#D97706",
                  borderRadius: borderRadius.md,
                },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
                <Ionicons name="add-circle" size={18} color="#D97706" style={{ marginRight: 6 }} />
                <Text style={{ fontSize: typography.sizes.base, fontWeight: typography.weights.bold, color: "#D97706" }}>
                  {tx("Record Farm Petty Expense", "Naya Roz-Marra Kharcha Darj Karein")}
                </Text>
              </View>

              {/* 1-Tap Presets */}
              <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 6 }}>
                {tx("Quick 1-Tap Presets (Jaldi Darj Karein):", "Asaan 1-Tap Presets (Jaldi Darj Karein):")}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {WORKER_ROZMARRA_PRESETS.map((p, idx) => (
                    <TouchableOpacity
                      key={idx}
                      onPress={() => {
                        setExpCategory(p.category);
                        setExpAmount(p.suggestedAmount);
                        setExpDesc(isUrdu ? p.defaultDescUr : p.defaultDesc);
                      }}
                      style={[
                        styles.workerPresetChip,
                        {
                          backgroundColor: expCategory === p.category && expAmount === p.suggestedAmount ? "#FEF3C7" : colors.surface,
                          borderColor: expCategory === p.category && expAmount === p.suggestedAmount ? "#D97706" : colors.border,
                        },
                      ]}
                    >
                      <Ionicons name={p.icon as any} size={13} color="#D97706" style={{ marginRight: 4 }} />
                      <Text style={{ fontSize: 11, fontWeight: "700", color: colors.text }}>
                        {isUrdu ? p.labelUr : p.label} (Rs. {p.suggestedAmount})
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              {/* Amount Input */}
              <Input
                label={tx("Amount (Rs.) *", "Raqam (Rs.) *")}
                placeholder="e.g. 250"
                keyboardType="numeric"
                value={expAmount}
                onChangeText={setExpAmount}
              />

              {/* Category Pills */}
              <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginTop: 4, marginBottom: 6 }}>
                {tx("Expense Category *", "Kharche Ki Qisam *")}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                {[
                  { id: "food_tea", label: tx("Tea & Meals", "Chai / Khana"), icon: "cafe" },
                  { id: "fuel_generator", label: tx("Diesel / Fuel", "Generator Diesel"), icon: "speedometer" },
                  { id: "cleaning_disinfection", label: tx("Cleaning / Lime", "Safai / Choona"), icon: "sparkles" },
                  { id: "transport", label: tx("Fare / Transport", "Kiraya / Rickshaw"), icon: "bicycle" },
                  { id: "maintenance", label: tx("Repair / Bijli", "Marammat / Bijli"), icon: "hammer" },
                  { id: "misc", label: tx("Misc Petty Cash", "Mutafarriq"), icon: "receipt" },
                ].map((cat) => {
                  const isSel = expCategory === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      onPress={() => setExpCategory(cat.id)}
                      style={[
                        styles.catPill,
                        {
                          backgroundColor: isSel ? "#D97706" : colors.surface,
                          borderColor: isSel ? "#D97706" : colors.border,
                        },
                      ]}
                    >
                      <Ionicons name={cat.icon as any} size={12} color={isSel ? "#FFFFFF" : colors.textSecondary} style={{ marginRight: 4 }} />
                      <Text style={{ fontSize: 11, fontWeight: isSel ? "800" : "600", color: isSel ? "#FFFFFF" : colors.text }}>
                        {cat.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Description Input */}
              <Input
                label={tx("Description / Remarks", "Tafseel / Wajah")}
                placeholder={tx("e.g. Sham ki chai labor ke liye", "e.g. Sham ki chai labor ke liye")}
                value={expDesc}
                onChangeText={setExpDesc}
              />

              {/* Paid To Input */}
              <Input
                label={tx("Paid To / Shop Name", "Kis Ko Ada Kiye / Dukan")}
                placeholder={tx("e.g. Local Hotel / PSO Pump", "e.g. Hotel / PSO Pump / Dukan")}
                value={expPaidTo}
                onChangeText={setExpPaidTo}
              />

              <View style={{ marginTop: 10 }}>
                <Button
                  title={expSubmitting ? tx("Saving...", "Mehfooz Ho Raha Hai...") : tx("Save Expense", "Kharcha Mehfooz Karein")}
                  onPress={handleSaveExpense}
                  loading={expSubmitting}
                  size="md"
                />
              </View>
            </View>
          )}

          {/* Month Selector Pills (4-Month History Tabs) */}
          <View style={{ marginBottom: 10 }}>
            <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 5 }}>
              {tx("Filter by Month (Maheena Chunein):", "Maheena ke Hisab se Filter Karein:")}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {/* All Months Pill */}
              <TouchableOpacity
                onPress={() => setSelectedExpMonth("all")}
                style={[
                  styles.monthPill,
                  {
                    backgroundColor: selectedExpMonth === "all" ? "#D97706" : colors.surface,
                    borderColor: selectedExpMonth === "all" ? "#D97706" : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name="calendar"
                  size={13}
                  color={selectedExpMonth === "all" ? "#FFFFFF" : colors.textSecondary}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: selectedExpMonth === "all" ? "800" : "600",
                    color: selectedExpMonth === "all" ? "#FFFFFF" : colors.text,
                  }}
                >
                  {tx("All Months", "Tamam Maheenay")} ({rozMarraList.length})
                </Text>
              </TouchableOpacity>

              {/* Individual Month Pills */}
              {availableMonths.map((m) => {
                const isSel = selectedExpMonth === m.key;
                return (
                  <TouchableOpacity
                    key={m.key}
                    onPress={() => setSelectedExpMonth(m.key)}
                    style={[
                      styles.monthPill,
                      {
                        backgroundColor: isSel ? "#D97706" : colors.surface,
                        borderColor: isSel ? "#D97706" : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: isSel ? "800" : "600",
                        color: isSel ? "#FFFFFF" : colors.text,
                      }}
                    >
                      {m.label} ({m.count})
                    </Text>
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: "700",
                        color: isSel ? "#FEF3C7" : "#D97706",
                        marginLeft: 4,
                      }}
                    >
                      Rs. {m.total >= 1000 ? `${(m.total / 1000).toFixed(1)}k` : m.total}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* Category Filter Pills & Search Bar */}
          <View style={{ marginBottom: 12 }}>
            {/* Category Pills */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
              {[
                { id: "all", label: tx("All Categories", "Tamam Qisamein"), icon: "apps-outline" },
                { id: "food_tea", label: tx("Tea & Meals", "Chai / Khana"), icon: "cafe-outline" },
                { id: "fuel_generator", label: tx("Generator Diesel", "Diesel"), icon: "speedometer-outline" },
                { id: "cleaning_disinfection", label: tx("Safai / Choona", "Safai / Choona"), icon: "sparkles-outline" },
                { id: "maintenance", label: tx("Maintenance", "Marammat"), icon: "hammer-outline" },
                { id: "transport", label: tx("Transport", "Kiraya"), icon: "bicycle-outline" },
                { id: "misc", label: tx("Misc", "Mutafarriq"), icon: "receipt-outline" },
              ].map((cat) => {
                const isSel = selectedExpCategory === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    onPress={() => setSelectedExpCategory(cat.id)}
                    style={[
                      styles.catFilterChip,
                      {
                        backgroundColor: isSel ? (mode === "dark" ? "#334155" : "#1E293B") : colors.surface,
                        borderColor: isSel ? (mode === "dark" ? "#64748B" : "#0F172A") : colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={cat.icon as any}
                      size={12}
                      color={isSel ? "#FFFFFF" : colors.textSecondary}
                      style={{ marginRight: 4 }}
                    />
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: isSel ? "700" : "500",
                        color: isSel ? "#FFFFFF" : colors.text,
                      }}
                    >
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Search Input Box */}
            <View
              style={[
                styles.searchBox,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <Ionicons name="search-outline" size={16} color={colors.textMuted} style={{ marginRight: 6 }} />
              <TextInput
                placeholder={tx("Search by item, shop, or category...", "Kharcha, dukan ya qisam se talash karein...")}
                placeholderTextColor={colors.textMuted}
                value={expSearchQuery}
                onChangeText={setExpSearchQuery}
                style={[styles.searchInput, { color: colors.text }]}
              />
              {expSearchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setExpSearchQuery("")} style={{ padding: 4 }}>
                  <Ionicons name="close-circle" size={16} color={colors.textMuted} />
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Edit Expense Modal */}
          {editingExpense && (
            <Modal
              visible={true}
              transparent
              animationType="fade"
              onRequestClose={() => setEditingExpense(null)}
            >
              <View style={styles.modalOverlay}>
                <View
                  style={[
                    styles.modalContainer,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      maxWidth: 480,
                      width: "92%",
                    },
                  ]}
                >
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Ionicons name="create-outline" size={20} color="#D97706" />
                      <Text style={{ fontSize: 16, fontWeight: "800", color: colors.text }}>
                        {tx("Edit Expense Record", "Kharcha Tabdeel Karein")}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => setEditingExpense(null)}>
                      <Ionicons name="close-outline" size={22} color={colors.textMuted} />
                    </TouchableOpacity>
                  </View>

                  <Input
                    label={tx("Amount (Rs.) *", "Raqam (Rs.) *")}
                    placeholder="Amount"
                    keyboardType="numeric"
                    value={editExpAmount}
                    onChangeText={setEditExpAmount}
                  />

                  {/* Category Pills */}
                  <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginTop: 4, marginBottom: 6 }}>
                    {tx("Category *", "Kharche Ki Qisam *")}
                  </Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                    {[
                      { id: "food_tea", label: tx("Tea & Meals", "Chai / Khana") },
                      { id: "fuel_generator", label: tx("Diesel / Fuel", "Generator Diesel") },
                      { id: "cleaning_disinfection", label: tx("Cleaning", "Safai / Choona") },
                      { id: "transport", label: tx("Transport", "Kiraya") },
                      { id: "maintenance", label: tx("Maintenance", "Marammat") },
                      { id: "misc", label: tx("Misc", "Mutafarriq") },
                    ].map((cat) => {
                      const isSel = editExpCategory === cat.id;
                      return (
                        <TouchableOpacity
                          key={cat.id}
                          onPress={() => setEditExpCategory(cat.id)}
                          style={[
                            styles.catPill,
                            {
                              backgroundColor: isSel ? "#D97706" : colors.surface,
                              borderColor: isSel ? "#D97706" : colors.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 11, fontWeight: isSel ? "800" : "600", color: isSel ? "#FFFFFF" : colors.text }}>
                            {cat.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Input
                    label={tx("Description / Remarks", "Tafseel / Wajah")}
                    value={editExpDesc}
                    onChangeText={setEditExpDesc}
                  />

                  <Input
                    label={tx("Paid To / Recipient", "Kis Ko Ada Kiye")}
                    value={editExpPaidTo}
                    onChangeText={setEditExpPaidTo}
                  />

                  <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                    <TouchableOpacity
                      onPress={() => setEditingExpense(null)}
                      style={[styles.modalCancelBtn, { borderColor: colors.border }]}
                    >
                      <Text style={{ color: colors.textSecondary, fontWeight: "700", fontSize: 13 }}>
                        {tx("Cancel", "Radd Karein")}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={handleUpdateExpense}
                      disabled={editSubmitting}
                      style={[styles.modalSaveBtn, { backgroundColor: "#D97706" }]}
                    >
                      <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 13 }}>
                        {editSubmitting ? tx("Saving...", "Mehfooz...") : tx("Save Changes", "Tabdeeli Mehfooz Karein")}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          )}

          {/* Grouped Month-wise Expenses List */}
          {groupedRozMarraByMonth.length === 0 ? (
            <Card style={{ padding: 24, alignItems: "center", borderColor: colors.border }}>
              <Ionicons name="receipt-outline" size={32} color={colors.textMuted} style={{ marginBottom: 6 }} />
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontWeight: "600" }}>
                {showHiddenOnly
                  ? tx("No hidden expenses in archive.", "Archive mein koi chhupi hui entry nahi hai.")
                  : tx("No expenses match your filter.", "Aap ke filter ke mutabiq koi kharcha nahi mila.")}
              </Text>
              {(selectedExpMonth !== "all" || selectedExpCategory !== "all" || expSearchQuery.length > 0 || showHiddenOnly) && (
                <TouchableOpacity
                  onPress={() => {
                    setSelectedExpMonth("all");
                    setSelectedExpCategory("all");
                    setExpSearchQuery("");
                    setShowHiddenOnly(false);
                  }}
                  style={{ marginTop: 8, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.surface, borderRadius: 6 }}
                >
                  <Text style={{ fontSize: 12, color: colors.primary, fontWeight: "700" }}>
                    {tx("Reset Filters", "Tamam Filters Khatam Karein")}
                  </Text>
                </TouchableOpacity>
              )}
            </Card>
          ) : (
            <View>
              {/* Hide / Unhide Control Bar */}
              <View style={styles.hideSectionBar}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Ionicons name="layers-outline" size={15} color={colors.textSecondary} />
                  <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textSecondary }}>
                    {showHiddenOnly
                      ? tx("Hidden Entries Archive", "Chhupi Hui Entries Ka Khata")
                      : `${tx("Monthly Sections", "Mahinawar Khata")} (${groupedRozMarraByMonth.length})`}
                  </Text>
                </View>

                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  {/* Hide / Unhide All Months Toggle */}
                  <TouchableOpacity
                    onPress={toggleAllMonths}
                    style={[
                      styles.hideToggleBtn,
                      {
                        backgroundColor: areAllMonthsCollapsed ? (mode === "dark" ? "#334155" : "#E2E8F0") : colors.surface,
                        borderColor: areAllMonthsCollapsed ? "#D97706" : colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={areAllMonthsCollapsed ? "eye-outline" : "eye-off-outline"}
                      size={13}
                      color={areAllMonthsCollapsed ? "#D97706" : colors.textSecondary}
                    />
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "700",
                        color: areAllMonthsCollapsed ? "#D97706" : colors.text,
                      }}
                    >
                      {areAllMonthsCollapsed
                        ? tx("Unhide All", "Tamam Dikhayein")
                        : tx("Hide All", "Tamam Chhupayein")}
                    </Text>
                  </TouchableOpacity>

                  {/* Toggle Hidden Archive View */}
                  {(hiddenExpenseIds.length > 0 || showHiddenOnly) && (
                    <TouchableOpacity
                      onPress={() => setShowHiddenOnly(!showHiddenOnly)}
                      style={[
                        styles.hideToggleBtn,
                        {
                          backgroundColor: showHiddenOnly ? "#DC2626" : (mode === "dark" ? "rgba(220, 38, 38, 0.2)" : "#FEE2E2"),
                          borderColor: "#DC2626",
                        },
                      ]}
                    >
                      <Ionicons
                        name={showHiddenOnly ? "eye" : "eye-off"}
                        size={13}
                        color={showHiddenOnly ? "#FFFFFF" : "#DC2626"}
                      />
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "700",
                          color: showHiddenOnly ? "#FFFFFF" : "#DC2626",
                        }}
                      >
                        {showHiddenOnly
                          ? tx("Active Khata", "Active Khata")
                          : `${tx("Hidden", "Chhupi")} (${hiddenExpenseIds.length})`}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* Grouped Months */}
              {groupedRozMarraByMonth.map((group) => {
                const isCollapsed = !!collapsedMonths[group.key];
                return (
                  <View key={group.key} style={{ marginBottom: 14 }}>
                    {/* Month Section Header (Interactive Hide / Unhide) */}
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => toggleMonthCollapse(group.key)}
                      style={[
                        styles.monthSectionHeader,
                        {
                          backgroundColor: isCollapsed
                            ? (mode === "dark" ? "rgba(30, 41, 59, 0.45)" : "#F8FAFC")
                            : (mode === "dark" ? "rgba(30, 41, 59, 0.75)" : "#F1F5F9"),
                          borderColor: isCollapsed ? colors.border : (mode === "dark" ? "#64748B" : "#CBD5E1"),
                          borderLeftWidth: 3.5,
                          borderLeftColor: isCollapsed ? colors.textMuted : "#D97706",
                        },
                      ]}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                        <Ionicons name="calendar-outline" size={15} color="#D97706" />
                        <Text style={{ fontSize: 13, fontWeight: "800", color: colors.text }}>
                          {group.monthLabel}
                        </Text>
                        {isCollapsed && (
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 3,
                              backgroundColor: mode === "dark" ? "rgba(217, 119, 6, 0.2)" : "#FEF3C7",
                              paddingHorizontal: 6,
                              paddingVertical: 1,
                              borderRadius: 10,
                              borderWidth: 0.5,
                              borderColor: "#D97706",
                            }}
                          >
                            <Ionicons name="eye-off-outline" size={10} color="#D97706" />
                            <Text style={{ fontSize: 9, fontWeight: "700", color: "#D97706" }}>
                              {tx("Hidden", "Chhupa")}
                            </Text>
                          </View>
                        )}
                      </View>

                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text style={{ fontSize: 11, color: colors.textMuted }}>
                          {group.items.length} {tx("entries", "indraj")}
                        </Text>
                        <Text style={{ fontSize: 13, fontWeight: "800", color: "#D97706" }}>
                          {hideAmounts ? "Rs. ••••" : `Rs. ${group.total.toLocaleString()}`}
                        </Text>

                        {/* Hide / Unhide Indicator with Eye & Chevron */}
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 2,
                            backgroundColor: isCollapsed
                              ? (mode === "dark" ? "rgba(255,255,255,0.06)" : "#E2E8F0")
                              : (mode === "dark" ? "rgba(217, 119, 6, 0.2)" : "#FEF3C7"),
                            paddingHorizontal: 6,
                            paddingVertical: 3,
                            borderRadius: 6,
                          }}
                        >
                          <Ionicons
                            name={isCollapsed ? "eye-off-outline" : "eye-outline"}
                            size={12}
                            color={isCollapsed ? colors.textMuted : "#D97706"}
                          />
                          <Ionicons
                            name={isCollapsed ? "chevron-forward" : "chevron-down"}
                            size={14}
                            color={isCollapsed ? colors.textMuted : "#D97706"}
                          />
                        </View>
                      </View>
                    </TouchableOpacity>

                    {/* Items in this month (Hidden when isCollapsed is true) */}
                    {!isCollapsed && (
                      <View>
                        {group.items.map((item) => {
                        const details = getWorkerCategoryDetails(item.category);
                        const itemId = item._id || item.id;
                        const isItemHidden = hiddenExpenseIds.includes(itemId);
                        const dateStr =
                          item.formattedDate ||
                          (item.date
                            ? new Date(item.date).toLocaleDateString("en-GB", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                            : "Today");

                        return (
                          <Card
                            key={itemId}
                            style={{
                              marginVertical: 4,
                              padding: 12,
                              borderColor: isItemHidden ? "#DC2626" : colors.border,
                            }}
                            elevated
                          >
                            <View
                              style={{
                                flexDirection: "row",
                                justifyContent: "space-between",
                                alignItems: "flex-start",
                              }}
                            >
                              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, marginRight: 8 }}>
                                <View style={[styles.catIconCircle, { backgroundColor: `${details.color}20` }]}>
                                  <Ionicons name={details.icon as any} size={16} color={details.color} />
                                </View>
                                <View style={{ flex: 1 }}>
                                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                    <Badge label={isUrdu ? details.labelUr : details.labelEn} variant="warning" size="sm" />
                                    {isItemHidden && (
                                      <Badge label={tx("Hidden", "Chhupa")} variant="neutral" size="sm" />
                                    )}
                                    <Text style={{ fontSize: 10, color: colors.textMuted }}>{dateStr}</Text>
                                  </View>
                                  <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text, marginTop: 3 }}>
                                    {item.description || (isUrdu ? details.labelUr : details.labelEn)}
                                  </Text>
                                  <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 1 }}>
                                    {tx("Paid to:", "Ada kiye:")}{" "}
                                    <Text style={{ fontWeight: "600", color: colors.text }}>
                                      {item.paidTo || (isShed1 ? "Bashir Ahmed" : "Worker")}
                                    </Text>
                                  </Text>
                                </View>
                              </View>

                              <View style={{ alignItems: "flex-end" }}>
                                <Text style={{ fontSize: 16, fontWeight: "800", color: "#D97706" }}>
                                  {hideAmounts ? "Rs. ••••" : `Rs. ${(item.amount || 0).toLocaleString()}`}
                                </Text>

                                {/* Action Buttons: Edit, Hide/Unhide & Delete */}
                                <View style={{ flexDirection: "row", gap: 6, marginTop: 6 }}>
                                  <TouchableOpacity
                                    onPress={() => handleOpenEditExpense(item)}
                                    style={[styles.cardActionBtn, { backgroundColor: `${colors.primary}15` }]}
                                    accessibilityLabel={tx("Edit", "Tabdeel")}
                                  >
                                    <Ionicons name="pencil-outline" size={14} color={colors.primary} />
                                  </TouchableOpacity>

                                  <TouchableOpacity
                                    onPress={() => toggleHideExpense(itemId)}
                                    style={[
                                      styles.cardActionBtn,
                                      {
                                        backgroundColor: isItemHidden
                                          ? (mode === "dark" ? "rgba(217, 119, 6, 0.25)" : "#FEF3C7")
                                          : `${colors.textMuted}15`,
                                      },
                                    ]}
                                    accessibilityLabel={isItemHidden ? tx("Unhide", "Dikhayein") : tx("Hide", "Chhupayein")}
                                  >
                                    <Ionicons
                                      name={isItemHidden ? "eye" : "eye-off-outline"}
                                      size={14}
                                      color={isItemHidden ? "#D97706" : colors.textMuted}
                                    />
                                  </TouchableOpacity>

                                  <TouchableOpacity
                                    onPress={() => handleDeleteExpense(itemId)}
                                    style={[styles.cardActionBtn, { backgroundColor: `${colors.danger}15` }]}
                                    accessibilityLabel={tx("Delete", "Delete")}
                                  >
                                    <Ionicons name="trash-outline" size={14} color={colors.danger} />
                                  </TouchableOpacity>
                                </View>
                              </View>
                            </View>
                          </Card>
                        );
                      })}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}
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
