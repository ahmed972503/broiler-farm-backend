import { useState, useMemo } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiFetch } from "../../../../api/client";
import {
  WorkerExpensePreset,
  toggleMonthCollapse as toggleMonthCollapseHelper,
  toggleAllMonths as toggleAllMonthsHelper,
  toggleHideExpense as toggleHideExpenseHelper,
} from "../index";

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

export interface UseExpenseStateProps {
  isShed1?: boolean;
  assignedShedId?: string;
  isUrdu?: boolean;
}

export function useExpenseState({
  isShed1 = true,
  assignedShedId = "shed_001",
  isUrdu = false,
}: UseExpenseStateProps) {
  // Roz-Marra Expenses List
  const [expensesList, setExpensesList] = useState<any[]>(isShed1 ? INITIAL_WORKER_EXPENSES : []);
  const [expLoading, setExpLoading] = useState<boolean>(false);

  // New Expense Modal / Form State
  const [showExpenseModal, setShowExpenseModal] = useState<boolean>(false);
  const [expCategory, setExpCategory] = useState<string>("food_tea");
  const [expAmount, setExpAmount] = useState<string>("");
  const [expDesc, setExpDesc] = useState<string>("");
  const [expPaidTo, setExpPaidTo] = useState<string>("");
  const [expSubmitting, setExpSubmitting] = useState<boolean>(false);

  // Month & Category Filter + Search Query
  const [selectedExpMonth, setSelectedExpMonth] = useState<string>("all");
  const [selectedExpCategory, setSelectedExpCategory] = useState<string>("all");
  const [expSearchQuery, setExpSearchQuery] = useState<string>("");

  // Privacy & Hide / Unhide State
  const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});
  const [hideAmounts, setHideAmounts] = useState<boolean>(false);
  const [hiddenExpenseIds, setHiddenExpenseIds] = useState<string[]>([]);
  const [showHiddenOnly, setShowHiddenOnly] = useState<boolean>(false);

  // Edit Expense Modal State
  const [editingExpense, setEditingExpense] = useState<any | null>(null);
  const [editExpAmount, setEditExpAmount] = useState<string>("");
  const [editExpDesc, setEditExpDesc] = useState<string>("");
  const [editExpPaidTo, setEditExpPaidTo] = useState<string>("");
  const [editExpCategory, setEditExpCategory] = useState<string>("food_tea");
  const [editSubmitting, setEditSubmitting] = useState<boolean>(false);

  // Presets
  const presets = WORKER_ROZMARRA_PRESETS;

  // Roz-Marra summary list (excluding bulk feed and chicks)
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

  // Filtered List based on month, category, search query, and hidden toggle
  const filteredRozMarraList = useMemo(() => {
    return rozMarraList.filter((item) => {
      const itemId = item._id || item.id;
      const isHidden = hiddenExpenseIds.includes(itemId);

      if (showHiddenOnly) {
        if (!isHidden) return false;
      } else {
        if (isHidden) return false;
      }

      if (selectedExpMonth !== "all") {
        const d = item.date ? new Date(item.date) : new Date();
        if (!isNaN(d.getTime())) {
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
          if (key !== selectedExpMonth) return false;
        }
      }

      if (selectedExpCategory !== "all") {
        if (item.category !== selectedExpCategory) return false;
      }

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

  const areAllMonthsCollapsed = useMemo(() => {
    if (groupedRozMarraByMonth.length === 0) return false;
    return groupedRozMarraByMonth.every((g) => collapsedMonths[g.key]);
  }, [groupedRozMarraByMonth, collapsedMonths]);

  // Actions
  const toggleMonthCollapse = (monthKey: string) => {
    toggleMonthCollapseHelper(setCollapsedMonths, monthKey);
  };

  const toggleAllMonths = () => {
    toggleAllMonthsHelper(groupedRozMarraByMonth, collapsedMonths, setCollapsedMonths);
  };

  const toggleHideExpense = (itemId: string, tx: (en: string, ur: string) => string) => {
    toggleHideExpenseHelper(itemId, hiddenExpenseIds, setHiddenExpenseIds, STORAGE_KEY_HIDDEN_EXPENSES, tx);
  };

  // Load offline and remote expenses
  const loadExpensesData = async () => {
    setExpLoading(true);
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
    } finally {
      setExpLoading(false);
    }

    // Load Hidden Expenses list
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
  };

  return {
    // Expenses list & aliases
    expensesList,
    setExpensesList,
    expenses: expensesList,
    setExpenses: setExpensesList,
    expLoading,
    setExpLoading,

    // New expense form state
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

    // Filtering & Search
    selectedExpMonth,
    setSelectedExpMonth,
    selectedExpCategory,
    setSelectedExpCategory,
    expSearchQuery,
    setExpSearchQuery,

    // Privacy & Collapse State & aliases
    collapsedMonths,
    setCollapsedMonths,
    hideAmounts,
    setHideAmounts,
    hiddenExpenseIds,
    setHiddenExpenseIds,
    hiddenExpenses: hiddenExpenseIds,
    setHiddenExpenses: setHiddenExpenseIds,
    showHiddenOnly,
    setShowHiddenOnly,

    // Edit expense state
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

    // Presets
    presets,

    // Derived values & aliases
    rozMarraList,
    totalRozMarraExpenses,
    availableMonths,
    filteredRozMarraList,
    filteredRozMarraTotal,
    groupedRozMarraByMonth,
    monthWiseGroups: groupedRozMarraByMonth,
    setMonthWiseGroups: () => {},
    areAllMonthsCollapsed,

    // Helpers / handlers
    toggleMonthCollapse,
    toggleAllMonths,
    toggleHideExpense,
    loadExpensesData,

    // Storage keys
    STORAGE_KEY_OFFLINE_EXPENSES,
    STORAGE_KEY_HIDDEN_EXPENSES,
  };
}
