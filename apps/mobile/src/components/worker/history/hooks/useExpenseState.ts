import { useState, useMemo, useRef } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiFetch } from "../../../../api/client";
import { envelopeRows, unpackRows } from "../../../../db/cacheReconciliation";
import { expenseItemId, isLocalExpenseId } from "../../../../utils/expenseIds";
import {
  currentYearMonth,
  expenseYearMonth,
} from "../../../../utils/expenseFilters";
import {
  WorkerExpensePreset,
  toggleMonthCollapse as toggleMonthCollapseHelper,
  toggleAllMonths as toggleAllMonthsHelper,
  toggleHideExpense as toggleHideExpenseHelper,
} from "../index";

export const STORAGE_KEY_OFFLINE_EXPENSES = "@broiler_farm_offline_expenses_v2";
export const STORAGE_KEY_HIDDEN_EXPENSES = "@broiler_farm_hidden_expenses_v1";
export const STORAGE_KEY_DELETED_EXPENSES = "@broiler_farm_deleted_expenses_v1";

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
    // Must match EXPENSE_CATEGORIES / mongoose enum (no cleaning_disinfection)
    category: "maintenance",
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

export interface UseExpenseStateProps {
  isShed1?: boolean;
  assignedShedId?: string;
  isUrdu?: boolean;
}

export function useExpenseState({
  isShed1 = true,
  assignedShedId = "",
  isUrdu = false,
}: UseExpenseStateProps) {
  // Roz-Marra Expenses List
  // UI gated by ROZ_MARRA_LEDGER_ENABLED in apps/mobile/src/features/flags.ts
  const [expensesList, setExpensesList] = useState<any[]>([]);
  const [expLoading, setExpLoading] = useState<boolean>(false);

  // New Expense Modal / Form State
  const [showExpenseModal, setShowExpenseModal] = useState<boolean>(false);
  const [expCategory, setExpCategory] = useState<string>("food_tea");
  const [expAmount, setExpAmount] = useState<string>("");
  const [expDesc, setExpDesc] = useState<string>("");
  const [expPaidTo, setExpPaidTo] = useState<string>("");
  const [expBatchId, setExpBatchId] = useState<string>("");
  const [expFlockLabel, setExpFlockLabel] = useState<string>("");
  const [expSubmitting, setExpSubmitting] = useState<boolean>(false);
  const [selectedFlockFilter, setSelectedFlockFilter] = useState<string>("all");
  const [expenseView, setExpenseView] = useState<"daily" | "flock" | "month">(
    "daily",
  );

  // Year / Month / Category Filter + Search Query.
  // `selectedExpMonth` is the month number ("01".."12") or "all"; the year is
  // kept separately so 60+ months render as two compact dropdowns instead of
  // an overflowing pill row. "This Month" is the default view on load.
  const initialYearMonth = useMemo(() => currentYearMonth(), []);
  const [selectedExpYear, setSelectedExpYear] = useState<string>(
    initialYearMonth.slice(0, 4)
  );
  const [selectedExpMonth, setSelectedExpMonth] = useState<string>(
    initialYearMonth.slice(5, 7)
  );
  const [quickFilter, setQuickFilter] = useState<
    "today" | "thisMonth" | "allTime" | "custom"
  >("today");
  const [selectedExpCategory, setSelectedExpCategory] = useState<string>("all");
  const [expSearchQuery, setExpSearchQuery] = useState<string>("");

  // Privacy & Hide / Unhide State
  const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});
  const [hideAmounts, setHideAmounts] = useState<boolean>(false);
  const [hiddenExpenseIds, setHiddenExpenseIds] = useState<string[]>([]);
  const [deletedExpenseIds, setDeletedExpenseIds] = useState<string[]>([]);
  const deletedIdsRef = useRef<string[]>([]);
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

  // Unique years present in the data (plus the current year) for the dropdown.
  const availableYears = useMemo(() => {
    const years = new Set<string>([initialYearMonth.slice(0, 4)]);
    for (const item of rozMarraList) {
      const key = expenseYearMonth(item);
      if (key) years.add(key.slice(0, 4));
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [rozMarraList, initialYearMonth]);

  const todayISO = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // Filtered List based on quick preset / year / month / flock / category / search.
  const filteredRozMarraList = useMemo(() => {
    return rozMarraList.filter((item) => {
      const key = expenseYearMonth(item);
      const itemDay = String(item.date || "").slice(0, 10);

      if (quickFilter === "today") {
        if (itemDay !== todayISO) return false;
      } else if (quickFilter === "thisMonth") {
        if (key !== initialYearMonth) return false;
      } else if (quickFilter === "custom") {
        if (selectedExpYear !== "all" && (!key || key.slice(0, 4) !== selectedExpYear)) return false;
        if (selectedExpMonth !== "all" && (!key || key.slice(5, 7) !== selectedExpMonth)) return false;
      }

      if (selectedFlockFilter !== "all") {
        const flockKey =
          String(item.batchId || item.flockId || "") ||
          (item.flockLabel ? `label:${item.flockLabel}` : "unassigned");
        if (selectedFlockFilter === "unassigned") {
          if (item.batchId || item.flockId) return false;
        } else if (flockKey !== selectedFlockFilter) {
          return false;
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
        const flock = String(item.flockLabel || item.batchNumber || "").toLowerCase();
        if (
          !desc.includes(q) &&
          !paid.includes(q) &&
          !cat.includes(q) &&
          !flock.includes(q)
        )
          return false;
      }
      return true;
    });
  }, [
    rozMarraList,
    quickFilter,
    todayISO,
    initialYearMonth,
    selectedExpYear,
    selectedExpMonth,
    selectedFlockFilter,
    selectedExpCategory,
    expSearchQuery,
  ]);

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
  /** Apply an explicit year + month selection from the dropdowns or matrix. */
  const applyExpenseDateFilter = (year: string, month: string) => {
    setSelectedExpYear(year);
    setSelectedExpMonth(month);
    setQuickFilter("custom");
  };

  /** "Today" / "This Month" / "All Time" quick presets. */
  const applyExpenseQuickFilter = (mode: "today" | "thisMonth" | "allTime") => {
    setQuickFilter(mode);
    if (mode === "today" || mode === "thisMonth") {
      setSelectedExpYear(initialYearMonth.slice(0, 4));
      setSelectedExpMonth(initialYearMonth.slice(5, 7));
      if (mode === "today") setExpenseView("daily");
      if (mode === "thisMonth") setExpenseView("month");
    } else {
      setSelectedExpYear("all");
      setSelectedExpMonth("all");
    }
  };

  const toggleMonthCollapse = (monthKey: string) => {
    toggleMonthCollapseHelper(setCollapsedMonths, monthKey);
  };

  const toggleAllMonths = () => {
    toggleAllMonthsHelper(groupedRozMarraByMonth, collapsedMonths, setCollapsedMonths);
  };

  const toggleHideExpense = (itemId: string, tx: (en: string, ur: string) => string) => {
    toggleHideExpenseHelper(itemId, hiddenExpenseIds, setHiddenExpenseIds, STORAGE_KEY_HIDDEN_EXPENSES, tx);
  };

  // Remember deleted IDs so server data cannot resurrect a removed expense.
  const markExpenseDeleted = async (ids: string[]) => {
    const next = Array.from(new Set([...deletedIdsRef.current, ...ids.filter(Boolean)]));
    deletedIdsRef.current = next;
    setDeletedExpenseIds(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY_DELETED_EXPENSES, JSON.stringify(next));
    } catch (e) {
      console.warn("Could not save deleted expenses", e);
    }
  };

  // Map a locally created expense to the real ID returned by the API so that
  // later edit/delete calls target the server record instead of a 404.
  const applyServerExpenseId = async (
    tempId: string,
    serverId: string,
    sourceList?: any[]
  ) => {
    const base = sourceList || expensesList;
    const updated = base.map((e: any) =>
      expenseItemId(e) === tempId
        ? { ...e, _id: serverId, id: serverId, serverId, clientMutationId: tempId }
        : e
    );
    const updatedHidden = hiddenExpenseIds.map((id) => (id === tempId ? serverId : id));
    setExpensesList(updated);
    setHiddenExpenseIds(updatedHidden);
    try {
      await AsyncStorage.setItem(STORAGE_KEY_OFFLINE_EXPENSES, JSON.stringify(envelopeRows(updated))); await AsyncStorage.setItem(STORAGE_KEY_HIDDEN_EXPENSES, JSON.stringify(updatedHidden));
    } catch (e) {
      console.warn("Could not persist server expense ID", e);
    }
  };

  // Load offline and remote expenses
  const loadExpensesData = async () => {
    setExpLoading(true);
    let localList: any[] = [];
    let deletedIds: string[] = [];

    try {
      const storedExp = await AsyncStorage.getItem(STORAGE_KEY_OFFLINE_EXPENSES);
      const parsed = storedExp ? JSON.parse(storedExp) : null;
      localList = unpackRows(parsed).rows;
      setExpensesList(localList);
    } catch (e) {
      console.warn("Could not load offline expenses", e);
      localList = [];
      setExpensesList(localList);
    }

    // Load tombstones before merging with the server list.
    try {
      const storedDeleted = await AsyncStorage.getItem(STORAGE_KEY_DELETED_EXPENSES);
      if (storedDeleted) {
        const parsedDeleted = JSON.parse(storedDeleted);
        if (Array.isArray(parsedDeleted)) {
          deletedIds = parsedDeleted;
          deletedIdsRef.current = parsedDeleted;
          setDeletedExpenseIds(parsedDeleted);
        }
      }
    } catch (e) {
      console.warn("Could not load deleted expenses", e);
    }

    // Merge server data without resurrecting deleted entries or dropping
    // expenses that only exist on this device (offline / 403 responses).
    try {
      const apiRes = await apiFetch("/api/expenses");
      if (apiRes.success && Array.isArray(apiRes.data)) {
        const serverItems = apiRes.data.filter((e: any) => {
          const id = expenseItemId(e);
          return !!id && !deletedIds.includes(id);
        });
        const serverIds = new Set(serverItems.map((e: any) => expenseItemId(e)));
        const pendingLocal = localList.filter((e: any) => {
          const id = expenseItemId(e);
          return (
            !!id &&
            isLocalExpenseId(id) &&
            !deletedIds.includes(id) &&
            !serverIds.has(id)
          );
        });
        const merged = [...pendingLocal, ...serverItems];
        setExpensesList(merged);
        await AsyncStorage.setItem(STORAGE_KEY_OFFLINE_EXPENSES, JSON.stringify(envelopeRows(merged)));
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
          setHiddenExpenseIds(parsed.filter((id) => !deletedIds.includes(id)));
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
    expBatchId,
    setExpBatchId,
    expFlockLabel,
    setExpFlockLabel,
    expSubmitting,
    setExpSubmitting,

    // Filtering & Search
    selectedExpYear,
    setSelectedExpYear,
    selectedExpMonth,
    setSelectedExpMonth,
    quickFilter,
    setQuickFilter,
    selectedExpCategory,
    setSelectedExpCategory,
    selectedFlockFilter,
    setSelectedFlockFilter,
    expenseView,
    setExpenseView,
    expSearchQuery,
    setExpSearchQuery,
    applyExpenseDateFilter,
    applyExpenseQuickFilter,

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
    availableYears,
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
    markExpenseDeleted,
    applyServerExpenseId,

    // Storage keys
    STORAGE_KEY_OFFLINE_EXPENSES,
    STORAGE_KEY_HIDDEN_EXPENSES,
    STORAGE_KEY_DELETED_EXPENSES,
    deletedExpenseIds,
    setDeletedExpenseIds,
  };
}
