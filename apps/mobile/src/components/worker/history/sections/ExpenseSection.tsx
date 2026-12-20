/**
 * Worker Ledger → Roz-Marra Kharcha UI.
 * Paused from Ledger tabs via:
 *   apps/mobile/src/features/flags.ts → ROZ_MARRA_LEDGER_ENABLED = false
 * Set that flag to true to show again. Keep this file — do not delete.
 */
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../../../theme";
import { Card, Badge, FormModal } from "../../../ui";
import { getWorkerCategoryDetails } from "../helpers";
import { NewExpenseFormCard } from "../forms";
import EditExpenseModal from "../modals/EditExpenseModal";
import { WORKER_ROZMARRA_PRESETS } from "../hooks";
import {
  MONTH_LABELS,
  expenseDateValue,
  expenseYearMonth,
  formatCompactAmount,
} from "../../../../utils/expenseFilters";

export interface ExpenseSectionProps {
  expenseState: any;
  handleSaveExpense: () => void;
  handleOpenEditExpense: (item: any) => void;
  handleUpdateExpense: () => void;
  handleDeleteExpense: (item: any) => void;
  flockOptions?: { id: string; label: string }[];
  isShed1?: boolean;
  tx: (en: string, ur: string) => string;
  colors: any;
  mode: string;
  styles: any;
}

function formatExpenseDateOnly(item: any): string {
  if (item?.formattedDate) {
    // Strip any time portion accidentally stored in formattedDate
    return String(item.formattedDate).replace(/\s+\d{1,2}:\d{2}.*$/, "").trim();
  }
  const raw = String(item?.date || "");
  const isoDay = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoDay) {
    const [y, m, d] = isoDay[1].split("-");
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${d}-${months[Number(m) - 1]}-${y}`;
  }
  if (raw) {
    const d = new Date(raw);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }
  }
  return "Today";
}

interface FilterOption {
  value: string;
  label: string;
}

/** Small custom dropdown (no new native dependency, works on web + mobile). */
function FilterDropdown({
  id,
  label,
  value,
  options,
  onSelect,
  onToggle,
  onClose,
  open,
  colors,
  styles,
}: {
  id: string;
  label: string;
  value: string;
  options: FilterOption[];
  onSelect: (value: string) => void;
  onToggle: (id: string) => void;
  onClose: () => void;
  open: boolean;
  colors: any;
  styles: any;
}) {
  const selected = options.find((option) => option.value === value);

  return (
    <View
      testID={`filter-dropdown-${id}`}
      style={{
        position: "relative",
        flexGrow: 1,
        flexBasis: 96,
        minWidth: 96,
        zIndex: open ? 9999 : 0,
      }}
    >
      <Text
        numberOfLines={1}
        style={{ fontSize: 10, fontWeight: "700", color: colors.textSecondary, marginBottom: 3 }}
      >
        {label}
      </Text>
      <TouchableOpacity
        onPress={() => onToggle(id)}
        accessibilityLabel={`${label}: ${selected?.label || value}`}
        style={[
          styles.searchBox,
          {
            backgroundColor: colors.surface,
            borderColor: open ? "#D97706" : colors.border,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          style={{ flex: 1, fontSize: 12, fontWeight: "600", color: colors.text }}
        >
          {selected?.label || value}
        </Text>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={14}
          color={colors.textMuted}
        />
      </TouchableOpacity>

      {open && (
        <View
          style={{
            position: "absolute",
            top: "100%",
            left: 0,
            right: 0,
            zIndex: 9999,
            elevation: 12,
            marginTop: 2,
            maxHeight: 240,
            overflow: "hidden",
            backgroundColor: "#FFFFFF",
            borderColor: "#CBD5E1",
            borderWidth: 1,
            borderRadius: 8,
            shadowColor: "#000000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.2,
            shadowRadius: 6,
          }}
        >
          <ScrollView style={{ maxHeight: 238 }} nestedScrollEnabled>
            {options.map((option) => {
              const isSelected = option.value === value;
              return (
                <TouchableOpacity
                  key={option.value}
                  onPress={() => {
                    onSelect(option.value);
                    onClose();
                  }}
                  style={{
                    paddingVertical: 8,
                    paddingHorizontal: 10,
                    backgroundColor: isSelected ? "#FEF3C7" : "#FFFFFF",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      color: isSelected ? "#B45309" : "#1E293B",
                      fontWeight: isSelected ? "800" : "500",
                    }}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

export default function ExpenseSection({
  expenseState,
  handleSaveExpense,
  handleOpenEditExpense,
  handleUpdateExpense,
  handleDeleteExpense,
  flockOptions = [],
  isShed1 = true,
  tx,
  colors,
  mode,
  styles,
}: ExpenseSectionProps) {
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const { borderRadius, typography } = useTheme();

  const {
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
    selectedExpYear,
    selectedExpMonth,
    quickFilter,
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
    rozMarraList,
    availableYears,
    filteredRozMarraList,
    filteredRozMarraTotal,
  } = expenseState;

  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(0);
  const [summaryVisible, setSummaryVisible] = useState(false);
  // Only one filter dropdown may be open at a time.
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);

  // Close the open dropdown when the user taps anywhere outside it (web).
  useEffect(() => {
    if (!openDropdown) return;
    const doc = (globalThis as any).document;
    if (!doc) return;
    const handleOutsidePress = (event: any) => {
      const target = event.target;
      if (!target || !target.closest || !target.closest('[data-testid^="filter-dropdown-"]')) {
        setOpenDropdown(null);
      }
    };
    doc.addEventListener("pointerdown", handleOutsidePress);
    return () => doc.removeEventListener("pointerdown", handleOutsidePress);
  }, [openDropdown]);

  // Sort newest first for a stable, paginated table.
  const sortedExpenses = useMemo(
    () => [...filteredRozMarraList].sort((a, b) => expenseDateValue(b) - expenseDateValue(a)),
    [filteredRozMarraList]
  );

  const totalRows = sortedExpenses.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / rowsPerPage));

  useEffect(() => {
    setPage(0);
  }, [
    rowsPerPage,
    quickFilter,
    selectedExpYear,
    selectedExpMonth,
    selectedExpCategory,
    selectedFlockFilter,
    expenseView,
    expSearchQuery,
  ]);

  const safePage = Math.min(page, totalPages - 1);
  const pageRows = sortedExpenses.slice(safePage * rowsPerPage, (safePage + 1) * rowsPerPage);
  const showingFrom = totalRows === 0 ? 0 : safePage * rowsPerPage + 1;
  const showingTo = Math.min((safePage + 1) * rowsPerPage, totalRows);

  // Dropdown option lists.
  const yearOptions: FilterOption[] = useMemo(
    () => [
      { value: "all", label: tx("All Years", "Tamam Saal") },
      ...availableYears.map((year: string) => ({ value: year, label: year })),
    ],
    [availableYears, tx]
  );

  const monthOptions: FilterOption[] = useMemo(
    () => [
      { value: "all", label: tx("All Months", "Tamam Maheenay") },
      ...MONTH_LABELS.map((label, index) => ({
        value: String(index + 1).padStart(2, "0"),
        label,
      })),
    ],
    [tx]
  );

  const categoryOptions: FilterOption[] = useMemo(
    () => [
      { value: "all", label: tx("All Categories", "Tamam Qisamein") },
      { value: "food_tea", label: tx("Tea & Meals", "Chai / Khana") },
      { value: "fuel_generator", label: tx("Generator Diesel", "Diesel") },
      { value: "cleaning_disinfection", label: tx("Safai / Choona", "Safai / Choona") },
      { value: "maintenance", label: tx("Maintenance", "Marammat") },
      { value: "transport", label: tx("Transport", "Kiraya") },
      { value: "misc", label: tx("Misc", "Mutafarriq") },
    ],
    [tx]
  );

  const flockTotals = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number; total: number }>();
    for (const item of rozMarraList) {
      const id = String(item.batchId || item.flockId || "");
      const key = id || "unassigned";
      const label =
        item.flockLabel ||
        item.batchNumber ||
        flockOptions.find((f) => f.id === id)?.label ||
        (key === "unassigned" ? tx("No flock", "Bina flock") : key);
      const cur = map.get(key) || { key, label, count: 0, total: 0 };
      cur.count += 1;
      cur.total += Number(item.amount) || 0;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [rozMarraList, flockOptions, tx]);

  // Full month totals (not filtered) for the month-wise chip strip.
  const monthTotals = useMemo(() => {
    const groups: {
      key: string;
      monthLabel: string;
      total: number;
      count: number;
    }[] = [];
    const map = new Map<string, { key: string; monthLabel: string; total: number; count: number }>();
    for (const item of rozMarraList) {
      const key = expenseYearMonth(item);
      if (!key) continue;
      const d = new Date(`${key}-01T00:00:00`);
      const monthLabel = !isNaN(d.getTime())
        ? d.toLocaleDateString("en-US", { month: "short", year: "numeric" })
        : key;
      const cur = map.get(key) || { key, monthLabel, total: 0, count: 0 };
      cur.total += Number(item.amount) || 0;
      cur.count += 1;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
  }, [rozMarraList]);

  const switchExpenseView = (view: "daily" | "flock" | "month") => {
    setExpenseView(view);
    setSelectedFlockFilter("all");
    if (view === "daily") {
      applyExpenseQuickFilter("today");
    } else if (view === "month") {
      applyExpenseQuickFilter("thisMonth");
    } else {
      applyExpenseQuickFilter("allTime");
    }
  };

  // Scope label for the amber summary banner.
  const scopeLabel = useMemo(() => {
    if (expenseView === "daily" || quickFilter === "today") return tx("TODAY", "AAJ");
    if (quickFilter === "thisMonth") return tx("THIS MONTH", "IS MAHEENA");
    if (quickFilter === "allTime") return tx("ALL TIME", "TAMAM WAQT");
    if (selectedFlockFilter !== "all") {
      const flock =
        flockOptions.find((f) => f.id === selectedFlockFilter) ||
        flockTotals.find((f) => f.key === selectedFlockFilter);
      if (flock) return flock.label.toUpperCase();
      if (selectedFlockFilter === "unassigned") return tx("NO FLOCK", "BINA FLOCK");
    }
    const parts: string[] = [];
    if (selectedExpYear !== "all") parts.push(selectedExpYear);
    if (selectedExpMonth !== "all") {
      parts.push(MONTH_LABELS[Number(selectedExpMonth) - 1] || selectedExpMonth);
    }
    return parts.length ? parts.join(" ") : tx("ALL TIME", "TAMAM WAQT");
  }, [
    expenseView,
    quickFilter,
    selectedExpYear,
    selectedExpMonth,
    selectedFlockFilter,
    flockOptions,
    flockTotals,
    tx,
  ]);

  const categoryScope =
    selectedExpCategory === "all"
      ? ""
      : ` • ${isUrdu
          ? getWorkerCategoryDetails(selectedExpCategory).labelUr
          : getWorkerCategoryDetails(selectedExpCategory).labelEn}`;

  // Year x Month matrix, aggregated from the full (unfiltered) expense array.
  const monthlyMatrix = useMemo(() => {
    return availableYears.map((year: string) => {
      const months = Array(12).fill(0) as number[];
      let total = 0;
      for (const item of rozMarraList) {
        const key = expenseYearMonth(item);
        if (!key || key.slice(0, 4) !== year) continue;
        const index = Number(key.slice(5, 7)) - 1;
        if (index >= 0 && index < 12) {
          const amount = Number(item.amount) || 0;
          months[index] += amount;
          total += amount;
        }
      }
      return { year, months, total };
    });
  }, [availableYears, rozMarraList]);

  const resetFilters = () => {
    setSelectedFlockFilter("all");
    setSelectedExpCategory("all");
    setExpSearchQuery("");
    if (expenseView === "daily") applyExpenseQuickFilter("today");
    else if (expenseView === "month") applyExpenseQuickFilter("thisMonth");
    else applyExpenseQuickFilter("allTime");
  };

  const viewTabs: { id: "daily" | "flock" | "month"; en: string; ur: string }[] = [
    { id: "daily", en: "Daily", ur: "Rozana" },
    { id: "flock", en: "Flock-wise", ur: "Flock hisab" },
    { id: "month", en: "Month-wise", ur: "Mahinawar" },
  ];

  return (
    <View style={{ marginTop: 4 }}>
      {/* View switcher: Daily | Flock | Month */}
      <View style={{ flexDirection: "row", gap: 6, marginBottom: 10 }}>
        {viewTabs.map((tab) => {
          const active = expenseView === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              onPress={() => switchExpenseView(tab.id)}
              style={[
                styles.catFilterChip,
                {
                  flex: 1,
                  alignItems: "center",
                  backgroundColor: active ? "#D97706" : colors.surface,
                  borderColor: active ? "#D97706" : colors.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: active ? "800" : "600",
                  color: active ? "#FFFFFF" : colors.text,
                }}
              >
                {tx(tab.en, tab.ur)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Roz-Marra Summary KPI Banner (reflects the active filters) */}
      <View
        style={[
          styles.rozmarraKpiBanner,
          {
            backgroundColor: mode === "dark" ? "rgba(217, 119, 6, 0.15)" : "#FFFBEB",
            borderColor: mode === "dark" ? "#D97706" : "#F59E0B",
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Ionicons name="receipt" size={18} color="#D97706" />
            <Text style={{ fontSize: 11, fontWeight: "800", color: "#B45309", letterSpacing: 0.5 }}>
              {`ROZ-MARRA KHATA • ${scopeLabel}${categoryScope}`}
            </Text>
          </View>
          <Text style={{ fontSize: 24, fontWeight: "900", color: "#92400E", marginTop: 4 }}>
            Rs. {filteredRozMarraTotal.toLocaleString()}
          </Text>
          <Text style={{ fontSize: 11, color: "#B45309", marginTop: 2 }}>
            {tx(
              `${filteredRozMarraList.length} expenses • Avg: Rs. ${Math.round(filteredRozMarraTotal / (filteredRozMarraList.length || 1)).toLocaleString()} / entry`,
              `${filteredRozMarraList.length} kharche • Ausat: Rs. ${Math.round(filteredRozMarraTotal / (filteredRozMarraList.length || 1)).toLocaleString()} / entry`
            )}
          </Text>
        </View>
      </View>

      {/* Quick Expense Logging Form (POP-UP) */}
      <FormModal
        visible={showExpenseModal}
        title={tx("Add Daily Expense", "Rozana Kharcha Darj Karein")}
        onClose={() => setShowExpenseModal(false)}
      >
      <NewExpenseFormCard
        visible={showExpenseModal}
        expCategory={expCategory}
        setExpCategory={setExpCategory}
        expAmount={expAmount}
        setExpAmount={setExpAmount}
        expDesc={expDesc}
        setExpDesc={setExpDesc}
        expPaidTo={expPaidTo}
        setExpPaidTo={setExpPaidTo}
        expSubmitting={expSubmitting}
        onSave={handleSaveExpense}
        presets={WORKER_ROZMARRA_PRESETS}
        tx={tx}
        isUrdu={isUrdu}
        colors={colors}
        borderRadius={borderRadius}
        typography={typography}
        mode={mode}
      />
      </FormModal>

      {/* Flock-wise summary chips */}
      {expenseView === "flock" ? (
        <View style={{ marginBottom: 10 }}>
          <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 6 }}>
            {tx("Flock expenses", "Flock ke kharche")}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: "row", gap: 6 }}>
              <TouchableOpacity
                onPress={() => setSelectedFlockFilter("all")}
                style={[
                  styles.catFilterChip,
                  {
                    backgroundColor: selectedFlockFilter === "all" ? "#D97706" : colors.surface,
                    borderColor: selectedFlockFilter === "all" ? "#D97706" : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: selectedFlockFilter === "all" ? "#fff" : colors.text,
                  }}
                >
                  {tx("All flocks", "Tamam flocks")}
                </Text>
              </TouchableOpacity>
              {flockTotals.map((f) => {
                const sel = selectedFlockFilter === f.key;
                return (
                  <TouchableOpacity
                    key={f.key}
                    onPress={() => setSelectedFlockFilter(f.key)}
                    style={[
                      styles.catFilterChip,
                      {
                        backgroundColor: sel ? "#D97706" : colors.surface,
                        borderColor: sel ? "#D97706" : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: sel ? "#fff" : colors.text }}>
                      {f.label} · Rs. {f.total.toLocaleString()} ({f.count})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        </View>
      ) : null}

      {/* Month-wise grouped totals */}
      {expenseView === "month" ? (
        <View style={{ marginBottom: 10 }}>
          <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 6 }}>
            {tx("Month totals", "Mahinawar kul")}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {monthTotals.map((g) => {
                const [y, m] = String(g.key).split("-");
                const sel =
                  (quickFilter === "custom" || quickFilter === "thisMonth") &&
                  selectedExpYear === y &&
                  selectedExpMonth === m;
                return (
                  <TouchableOpacity
                    key={g.key}
                    onPress={() => applyExpenseDateFilter(y, m)}
                    style={[
                      styles.catFilterChip,
                      {
                        backgroundColor: sel ? "#D97706" : colors.surface,
                        borderColor: sel ? "#D97706" : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: sel ? "#fff" : colors.text }}>
                      {g.monthLabel} · Rs. {Number(g.total || 0).toLocaleString()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        </View>
      ) : null}

      {/* Compact filter bar: Year | Month | Category | Monthly Summary */}
      <View
        style={{
          marginBottom: 10,
          position: "relative",
          zIndex: openDropdown ? 9999 : 10,
          elevation: openDropdown ? 9999 : 1,
        }}
      >
        <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 6 }}>
          {tx("Filter Khata", "Khata Filter Karein")}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 6 }}>
          {expenseView !== "daily" ? (
            <>
              <FilterDropdown
                id="year"
                label={tx("Year", "Saal")}
                value={selectedExpYear}
                options={yearOptions}
                onSelect={(year) => applyExpenseDateFilter(year, selectedExpMonth)}
                onToggle={(id) => setOpenDropdown((current) => (current === id ? null : id))}
                onClose={() => setOpenDropdown(null)}
                open={openDropdown === "year"}
                colors={colors}
                styles={styles}
              />
              <FilterDropdown
                id="month"
                label={tx("Month", "Maheena")}
                value={selectedExpMonth}
                options={monthOptions}
                onSelect={(month) => applyExpenseDateFilter(selectedExpYear, month)}
                onToggle={(id) => setOpenDropdown((current) => (current === id ? null : id))}
                onClose={() => setOpenDropdown(null)}
                open={openDropdown === "month"}
                colors={colors}
                styles={styles}
              />
            </>
          ) : null}
          <FilterDropdown
            id="category"
            label={tx("Category", "Qisam")}
            value={selectedExpCategory}
            options={categoryOptions}
            onSelect={setSelectedExpCategory}
            onToggle={(id) => setOpenDropdown((current) => (current === id ? null : id))}
            onClose={() => setOpenDropdown(null)}
            open={openDropdown === "category"}
            colors={colors}
            styles={styles}
          />
          <TouchableOpacity
            onPress={() => setSummaryVisible(true)}
            accessibilityLabel={tx("Monthly Summary", "Mahinawar Khulasa")}
            style={{
              marginTop: expenseView === "daily" ? 15 : 15,
              paddingVertical: 6,
              paddingHorizontal: 8,
              minWidth: 58,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: "#D97706",
              backgroundColor: mode === "dark" ? "rgba(217, 119, 6, 0.2)" : "#FEF3C7",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="grid-outline" size={15} color="#B45309" />
            <Text style={{ fontSize: 9, fontWeight: "800", color: "#B45309", marginTop: 1 }}>
              {tx("Summary", "Khulasa")}
            </Text>
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              marginTop: 8,
              position: "relative",
              zIndex: 1,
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

        {/* Quick date toggles */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
          <TouchableOpacity
            onPress={() => {
              setExpenseView("daily");
              applyExpenseQuickFilter("today");
            }}
            accessibilityLabel={tx("Today", "Aaj")}
            style={[
              styles.catFilterChip,
              {
                backgroundColor: quickFilter === "today" ? "#D97706" : colors.surface,
                borderColor: quickFilter === "today" ? "#D97706" : colors.border,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: quickFilter === "today" ? "800" : "600",
                color: quickFilter === "today" ? "#FFFFFF" : colors.text,
              }}
            >
              {tx("Today", "Aaj")}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              setExpenseView("month");
              applyExpenseQuickFilter("thisMonth");
            }}
            accessibilityLabel={tx("This Month", "Is Maheena")}
            style={[
              styles.catFilterChip,
              {
                backgroundColor: quickFilter === "thisMonth" ? "#D97706" : colors.surface,
                borderColor: quickFilter === "thisMonth" ? "#D97706" : colors.border,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: quickFilter === "thisMonth" ? "800" : "600",
                color: quickFilter === "thisMonth" ? "#FFFFFF" : colors.text,
              }}
            >
              {tx("This Month", "Is Maheena")}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => applyExpenseQuickFilter("allTime")}
            accessibilityLabel={tx("All Time", "Tamam Waqt")}
            style={[
              styles.catFilterChip,
              {
                backgroundColor: quickFilter === "allTime" ? "#D97706" : colors.surface,
                borderColor: quickFilter === "allTime" ? "#D97706" : colors.border,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: quickFilter === "allTime" ? "800" : "600",
                color: quickFilter === "allTime" ? "#FFFFFF" : colors.text,
              }}
            >
              {tx("All Time", "Tamam Waqt")}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Edit Expense Modal (unchanged) */}
      <EditExpenseModal
        editingExpense={editingExpense}
        editExpAmount={editExpAmount}
        setEditExpAmount={setEditExpAmount}
        editExpCategory={editExpCategory}
        setEditExpCategory={setEditExpCategory}
        editExpDesc={editExpDesc}
        setEditExpDesc={setEditExpDesc}
        editExpPaidTo={editExpPaidTo}
        setEditExpPaidTo={setEditExpPaidTo}
        editSubmitting={editSubmitting}
        onSave={handleUpdateExpense}
        onClose={() => setEditingExpense(null)}
        tx={tx}
        colors={colors}
        mode={mode}
      />

      {/* Paginated compact table */}
      {totalRows === 0 ? (
        <Card style={{ padding: 24, alignItems: "center", borderColor: colors.border }}>
          <Ionicons name="receipt-outline" size={32} color={colors.textMuted} style={{ marginBottom: 6 }} />
          <Text style={{ fontSize: 13, color: colors.textSecondary, fontWeight: "600" }}>
            {tx("No expenses match your filter.", "Aap ke filter ke mutabiq koi kharcha nahi mila.")}
          </Text>
          <TouchableOpacity
            onPress={resetFilters}
            style={{ marginTop: 8, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.surface, borderRadius: 6 }}
          >
            <Text style={{ fontSize: 12, color: colors.primary, fontWeight: "700" }}>
              {tx("Reset Filters", "Tamam Filters Khatam Karein")}
            </Text>
          </TouchableOpacity>
        </Card>
      ) : (
        <View
          style={[
            styles.tableCard,
            { borderColor: colors.border, position: "relative", zIndex: 1 },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ width: "100%" }}
            contentContainerStyle={{ flexGrow: 1, minWidth: expenseView === "flock" ? 780 : 680 }}
          >
            <View style={{ flexGrow: 1 }}>
              {/* Table Header — date only (no time column) */}
              <View
                style={[
                  styles.tableHeader,
                  {
                    backgroundColor: "#1E293B",
                    borderBottomWidth: 1,
                    borderBottomColor: "#1E293B",
                  },
                ]}
              >
                <Text style={[styles.tHeadText, { flex: 1.1, textAlign: "left", paddingLeft: 8 }]}>
                  {tx("Date", "Tareekh")}
                </Text>
                {expenseView === "flock" ? (
                  <Text style={[styles.tHeadText, { flex: 1.3, textAlign: "left" }]}>
                    {tx("Flock", "Flock")}
                  </Text>
                ) : null}
                <Text style={[styles.tHeadText, { flex: 1.2, textAlign: "left" }]}>
                  {tx("Category", "Qisam")}
                </Text>
                <Text style={[styles.tHeadText, { flex: 3, textAlign: "left" }]}>
                  {tx("Description & Paid To", "Tafseel / Ada kiye")}
                </Text>
                <Text style={[styles.tHeadText, { flex: 1.15, textAlign: "right", paddingRight: 8 }]}>
                  {tx("Amount (Rs.)", "Raqam (Rs.)")}
                </Text>
                <Text style={[styles.tHeadText, { flex: 0.9 }]}>
                  {tx("Actions", "Amal")}
                </Text>
              </View>

              {/* Table Rows */}
              {pageRows.map((item: any) => {
                const details = getWorkerCategoryDetails(item.category);
                const itemId = item._id || item.id;
                const dateStr = formatExpenseDateOnly(item);
                const flockName =
                  item.flockLabel ||
                  item.batchNumber ||
                  flockOptions.find((f) => f.id === (item.batchId || item.flockId))?.label ||
                  tx("No flock", "Bina flock");

                return (
                  <View
                    key={itemId}
                    style={[styles.tableRow, { borderBottomColor: colors.border }]}
                  >
                    <View style={{ flex: 1.1, paddingHorizontal: 8 }}>
                      <Text style={[styles.tCellMuted, { color: colors.textSecondary }]} numberOfLines={1}>
                        {dateStr}
                      </Text>
                    </View>
                    {expenseView === "flock" ? (
                      <View style={{ flex: 1.3, paddingHorizontal: 4 }}>
                        <Text style={[styles.tCellMuted, { color: colors.text, fontWeight: "700" }]} numberOfLines={2}>
                          {flockName}
                        </Text>
                      </View>
                    ) : null}
                    <View style={{ flex: 1.2, paddingHorizontal: 4, alignItems: "flex-start" }}>
                      <Badge label={isUrdu ? details.labelUr : details.labelEn} variant="warning" size="sm" />
                    </View>
                    <View style={{ flex: 3, paddingHorizontal: 4 }}>
                      <Text numberOfLines={1} style={[styles.tCellBold, { color: colors.text, textAlign: "left" }]}>
                        {item.description || (isUrdu ? details.labelUr : details.labelEn)}
                      </Text>
                      <Text numberOfLines={1} style={[styles.tCellMuted, { color: colors.textMuted, textAlign: "left" }]}>
                        {tx("Paid to:", "Ada kiye:")} {item.paidTo || (isShed1 ? "Bashir Ahmed" : "Worker")}
                      </Text>
                    </View>
                    <View style={{ flex: 1.15, paddingHorizontal: 8, alignItems: "flex-end" }}>
                      <Text style={{ fontSize: 12, fontWeight: "800", color: "#D97706" }}>
                        {(item.amount || 0).toLocaleString()}
                      </Text>
                    </View>
                    <View style={{ flex: 0.9, flexDirection: "row", justifyContent: "center", gap: 4 }}>
                      <TouchableOpacity
                        onPress={() => handleOpenEditExpense(item)}
                        style={[styles.cardActionBtn, { backgroundColor: `${colors.primary}15` }]}
                        accessibilityLabel={tx("Edit", "Tabdeel")}
                      >
                        <Ionicons name="pencil-outline" size={14} color={colors.primary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleDeleteExpense(item)}
                        style={[styles.cardActionBtn, { backgroundColor: `${colors.danger}15` }]}
                        accessibilityLabel={tx("Delete", "Delete")}
                      >
                        <Ionicons name="trash-outline" size={14} color={colors.danger} />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          </ScrollView>

          {/* Pagination */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
              paddingHorizontal: 8,
              paddingVertical: 8,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Text style={{ fontSize: 11, color: colors.textSecondary, marginRight: 2 }}>
                {tx("Rows:", "Indraj:")}
              </Text>
              {[10, 25, 50].map((count) => (
                <TouchableOpacity
                  key={count}
                  onPress={() => setRowsPerPage(count)}
                  accessibilityLabel={`${count} rows per page`}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: rowsPerPage === count ? "#D97706" : colors.border,
                    backgroundColor: rowsPerPage === count ? "#D97706" : colors.surface,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "700",
                      color: rowsPerPage === count ? "#FFFFFF" : colors.textSecondary,
                    }}
                  >
                    {count}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={{ fontSize: 11, color: colors.textSecondary }}>
              {tx(`Showing ${showingFrom}–${showingTo} of ${totalRows}`, `Dikha rahe hain ${showingFrom}–${showingTo} / ${totalRows}`)}
            </Text>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <TouchableOpacity
                onPress={() => setPage((current) => Math.max(0, current - 1))}
                disabled={safePage === 0}
                accessibilityLabel={tx("Prev", "Pichla")}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: colors.border,
                  opacity: safePage === 0 ? 0.4 : 1,
                }}
              >
                <Ionicons name="chevron-back-outline" size={13} color={colors.text} />
                <Text style={{ fontSize: 11, color: colors.text }}>{tx("Prev", "Pichla")}</Text>
              </TouchableOpacity>
              <Text style={{ fontSize: 11, color: colors.textMuted }}>
                {safePage + 1} / {totalPages}
              </Text>
              <TouchableOpacity
                onPress={() => setPage((current) => Math.min(totalPages - 1, current + 1))}
                disabled={safePage >= totalPages - 1}
                accessibilityLabel={tx("Next", "Agla")}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: colors.border,
                  opacity: safePage >= totalPages - 1 ? 0.4 : 1,
                }}
              >
                <Text style={{ fontSize: 11, color: colors.text }}>{tx("Next", "Agla")}</Text>
                <Ionicons name="chevron-forward-outline" size={13} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* Monthly Summary drawer: Year x Month matrix aggregated from all expenses */}
      <Modal
        visible={summaryVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSummaryVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContainer,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                width: "100%",
                maxWidth: 760,
                maxHeight: "85%",
              },
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: colors.text }}>
                {tx("Monthly Summary", "Mahinawar Khulasa")}
              </Text>
              <TouchableOpacity onPress={() => setSummaryVisible(false)} accessibilityLabel={tx("Close", "Band Karein")}>
                <Ionicons name="close-circle-outline" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 11, color: colors.textSecondary, marginBottom: 8 }}>
              {tx(
                "Tap any month cell to filter the khata.",
                "Khata filter karne ke liye kisi bhi maheene ke cell par tap karein."
              )}
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ width: "100%" }}
              contentContainerStyle={{ flexGrow: 1, minWidth: 790 }}
            >
              <View style={{ flexGrow: 1 }}>
                <View
                  style={[
                    styles.tableHeader,
                    {
                      backgroundColor: "#1E293B",
                      borderBottomWidth: 1,
                      borderBottomColor: "#1E293B",
                    },
                  ]}
                >
                  <Text style={[styles.tHeadText, { width: 62, textAlign: "left", paddingLeft: 6 }]}>
                    {tx("Year", "Saal")}
                  </Text>
                  {MONTH_LABELS.map((label) => (
                    <Text key={label} style={[styles.tHeadText, { width: 54 }]}>
                      {label}
                    </Text>
                  ))}
                  <Text style={[styles.tHeadText, { width: 72 }]}>
                    {tx("Total", "Kul")}
                  </Text>
                </View>

                {monthlyMatrix.map((row) => (
                  <View key={row.year} style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                    <Text style={{ width: 62, paddingLeft: 6, fontSize: 11, fontWeight: "800", color: colors.text }}>
                      {row.year}
                    </Text>
                    {row.months.map((amount, index) => (
                      <TouchableOpacity
                        key={index}
                        onPress={() => {
                          applyExpenseDateFilter(row.year, String(index + 1).padStart(2, "0"));
                          setSummaryVisible(false);
                        }}
                        style={{ width: 54, paddingVertical: 8, alignItems: "center" }}
                      >
                        <Text style={{ fontSize: 10, color: amount ? colors.text : colors.textMuted }}>
                          {formatCompactAmount(amount)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                    <TouchableOpacity
                      onPress={() => {
                        applyExpenseDateFilter(row.year, "all");
                        setSummaryVisible(false);
                      }}
                      style={{ width: 72, paddingVertical: 8, alignItems: "center" }}
                    >
                      <Text style={{ fontSize: 10, fontWeight: "800", color: "#B45309" }}>
                        {formatCompactAmount(row.total)}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </ScrollView>

            <TouchableOpacity
              onPress={() => setSummaryVisible(false)}
              style={[styles.modalSaveBtn, { backgroundColor: "#D97706", marginTop: 12 }]}
            >
              <Text style={{ fontSize: 12, fontWeight: "800", color: "#FFFFFF" }}>
                {tx("Close", "Band Karein")}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}
