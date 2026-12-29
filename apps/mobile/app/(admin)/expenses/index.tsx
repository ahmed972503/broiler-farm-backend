import React, { useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
} from "react-native";
import { useTheme, brandColors } from "../../../src/theme";
import { Card, Badge, Button, Input, showToast, LoadingScreen, FormModal, DatePickerField, addDaysToISO, getTodayISO } from "../../../src/components/ui";
import { apiFetch, getCachedApiData, invalidateApiCache, beginPullRefresh } from "../../../src/api/client";
import { EXPENSE_CATEGORIES, sumExpenses, filterActiveFlocks } from "@broiler/shared";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { showDialog } from "../../../src/components/ui/AppDialog";
import { parseRsAmount } from "../../../src/utils/parseRsAmount";
import { expenseYearMonth } from "../../../src/utils/expenseFilters";

export default function ExpensesScreen() {
  const { colors, typography, spacing, mode } = useTheme();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const cachedExpenses = getCachedApiData("/api/expenses");
  const [expenses, setExpenses] = useState<any[]>(cachedExpenses || []);
  const [loading, setLoading] = useState(!cachedExpenses);
  const [refreshing, setRefreshing] = useState(false);

  // Month & Category Filter + Search
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedBatchId, setSelectedBatchId] = useState<string>("all");
  const [batches, setBatches] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [visibleByMonth, setVisibleByMonth] = useState<Record<string, number>>({});

  // Pagination: reset to first 20 per month whenever filters change
  useEffect(() => {
    setVisibleByMonth({});
  }, [selectedMonth, selectedCategory, selectedBatchId, searchQuery]);

  // Hide / Unhide feature commented out (owner request 2026-12-29, restore when he says):
  // const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});
  // const [hideAmounts, setHideAmounts] = useState<boolean>(false);

  // Create Form state
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState<string>("electricity");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => getTodayISO());
  const [description, setDescription] = useState("");
  const [paidTo, setPaidTo] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "bank_transfer" | "check">("cash");
  const [submitting, setSubmitting] = useState(false);

  // Edit Expense Modal state
  const [editingExpense, setEditingExpense] = useState<any | null>(null);
  const [editCategory, setEditCategory] = useState<string>("electricity");
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPaidTo, setEditPaidTo] = useState("");
  const [editPaymentMethod, setEditPaymentMethod] = useState<"cash" | "bank_transfer" | "check">("cash");
  const [editSubmitting, setEditSubmitting] = useState(false);

  const loadExpenses = async () => {
    try {
      const q =
        selectedBatchId !== "all"
          ? `?batchId=${encodeURIComponent(selectedBatchId)}`
          : "";
      const res = await apiFetch(`/api/expenses${q}`, { forceRefresh: true });
      if (res.success && res.data) {
        setExpenses(res.data);
      }
    } catch (err) {
      console.warn("loadExpenses error", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadBatches = async () => {
    try {
      const res = await apiFetch("/api/batches?status=active");
      if (res.success && Array.isArray(res.data)) {
        // Closed flocks never in pickers (owner rule 2026-12-25).
        setBatches(filterActiveFlocks(res.data));
      }
    } catch (err) {
      console.warn("loadBatches error", err);
    }
  };

  useEffect(() => {
    loadBatches();
  }, []);

  useEffect(() => {
    loadExpenses();
  }, [selectedBatchId]);

  // Dynamically extract available months with counts and totals
  const availableMonths = useMemo(() => {
    const monthsMap = new Map<string, { key: string; label: string; count: number; total: number }>();
    for (const exp of expenses) {
      const key = expenseYearMonth(exp);
      if (key) {
        const [year, month] = key.split("-");
        const label = new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
        const cur = monthsMap.get(key) || { key, label, count: 0, total: 0 };
        cur.count += 1;
        cur.total += (exp.amount || 0);
        monthsMap.set(key, cur);
      }
    }
    return Array.from(monthsMap.values()).sort((a, b) => b.key.localeCompare(a.key));
  }, [expenses]);

  // Filtered List based on month, category, and search query
  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      // Month Filter
      if (selectedMonth !== "all") {
        if (expenseYearMonth(exp) !== selectedMonth) return false;
      }
      // Category Filter
      if (selectedCategory !== "all") {
        if (exp.category !== selectedCategory) return false;
      }
      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const desc = (exp.description || "").toLowerCase();
        const vendor = (exp.paidTo || "").toLowerCase();
        const cat = (exp.category || "").toLowerCase();
        if (!desc.includes(q) && !vendor.includes(q) && !cat.includes(q)) return false;
      }
      return true;
    });
  }, [expenses, selectedMonth, selectedCategory, searchQuery]);

  const filteredTotal = useMemo(() => {
    return sumExpenses(filteredExpenses, []);
  }, [filteredExpenses]);

  // Grouped by Month for clear sectioning
  const groupedByMonth = useMemo(() => {
    const groups: { [key: string]: { key: string; monthLabel: string; items: any[]; total: number } } = {};
    for (const exp of filteredExpenses) {
      const monthKey = expenseYearMonth(exp) || "other";
      const monthLabel = monthKey !== "other"
        ? new Date(Number(monthKey.slice(0, 4)), Number(monthKey.slice(5, 7)) - 1, 1)
            .toLocaleDateString("en-US", { month: "long", year: "numeric" })
        : (isUrdu ? "Deegar" : "Other");

      if (!groups[monthKey]) {
        groups[monthKey] = { key: monthKey, monthLabel, items: [], total: 0 };
      }
      groups[monthKey].items.push(exp);
      groups[monthKey].total += (exp.amount || 0);
    }
    return Object.values(groups).sort((a, b) => b.key.localeCompare(a.key));
  }, [filteredExpenses, isUrdu]);

  /* Hide / Unhide helpers commented out (owner request 2026-12-29):
  // Hide / Unhide Month Helpers
  const toggleMonthCollapse = (monthKey: string) => {
    setCollapsedMonths((prev) => ({
      ...prev,
      [monthKey]: !prev[monthKey],
    }));
  };

  const areAllMonthsCollapsed = useMemo(() => {
    if (groupedByMonth.length === 0) return false;
    return groupedByMonth.every((g) => collapsedMonths[g.key]);
  }, [groupedByMonth, collapsedMonths]);

  const toggleAllMonths = () => {
    if (areAllMonthsCollapsed) {
      setCollapsedMonths({});
    } else {
      const all: Record<string, boolean> = {};
      for (const g of groupedByMonth) {
        all[g.key] = true;
      }
      setCollapsedMonths(all);
    }
  };

  */

  // CREATE EXPENSE (POST)
  const handleCreateExpense = async () => {
    const numAmt = parseRsAmount(amount);
    if (!Number.isFinite(numAmt) || numAmt <= 0 || !description.trim()) {
      showToast({
        type: "warning",
        title: tx("Required Fields", "Zaroori Khanay Khali Hain"),
        message: tx("Please enter a valid amount and description.", "Sahi raqam aur tafseel darj karein."),
      });
      showDialog("Required", "Please enter valid amount and description.");
      return;
    }

    setSubmitting(true);
    try {
      const expDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())
        ? date.trim()
        : getTodayISO();

      const res = await apiFetch("/api/expenses", {
        method: "POST",
        body: JSON.stringify({
          category,
          amount: numAmt,
          date: expDate,
          description: description.trim(),
          paidTo: paidTo.trim(),
          paymentMethod,
        }),
      });

      if (res.success) {
        showToast({
          type: "success",
          title: tx("Expense Recorded", "Kharcha Mehfooz Ho Gaya"),
          message: `Rs. ${numAmt.toLocaleString()} logged successfully.`,
        });
        setShowForm(false);
        setAmount("");
        setDescription("");
        setPaidTo("");
        setDate(getTodayISO());
        invalidateApiCache("/api/expenses");
        loadExpenses();
      } else {
        showToast({
          type: "error",
          title: "Save Failed",
          message: res.error || "Failed to save expense",
        });
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // OPEN EDIT EXPENSE MODAL
  const handleOpenEdit = (exp: any) => {
    setEditingExpense(exp);
    setEditCategory(exp.category || "electricity");
    setEditAmount(String(exp.amount || ""));
    setEditDate(exp.date ? exp.date.split("T")[0] : getTodayISO());
    setEditDescription(exp.description || "");
    setEditPaidTo(exp.paidTo || "");
    setEditPaymentMethod(exp.paymentMethod || "cash");
  };

  // UPDATE EXPENSE (PUT)
  const handleUpdateExpense = async () => {
    if (!editingExpense) return;
    const numAmt = parseRsAmount(editAmount);
    if (!Number.isFinite(numAmt) || numAmt <= 0 || !editDescription.trim()) {
      showToast({
        type: "warning",
        title: tx("Required Fields", "Zaroori Khanay Khali Hain"),
        message: tx("Please enter a valid amount and description.", "Sahi raqam aur tafseel darj karein."),
      });
      return;
    }

    setEditSubmitting(true);
    try {
      const expId = editingExpense._id || editingExpense.id;
      const res = await apiFetch(`/api/expenses/${expId}`, {
        method: "PUT",
        body: JSON.stringify({
          category: editCategory,
          amount: numAmt,
          date: editDate.trim() || getTodayISO(),
          description: editDescription.trim(),
          paidTo: editPaidTo.trim(),
          paymentMethod: editPaymentMethod,
        }),
      });

      if (res.success) {
        showToast({
          type: "success",
          title: tx("Expense Updated", "Kharcha Update Ho Gaya"),
          message: `Rs. ${numAmt.toLocaleString()} updated successfully.`,
        });
        setEditingExpense(null);
        invalidateApiCache("/api/expenses");
        loadExpenses();
      } else {
        showToast({
          type: "error",
          title: "Update Failed",
          message: res.error || "Failed to update expense",
        });
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
    } finally {
      setEditSubmitting(false);
    }
  };

  // DELETE EXPENSE (DELETE)
  const handleDeleteExpense = (exp: any) => {
    const expId = exp._id || exp.id;
    showDialog(
      tx("Delete Expense?", "Kharcha Delete Karein?"),
      tx(`Are you sure you want to delete Rs. ${(exp.amount || 0).toLocaleString()} (${exp.description})?`, `Kya aap waqayi Rs. ${(exp.amount || 0).toLocaleString()} ka kharcha delete karna chahte hain?`),
      [
        { text: tx("Cancel", "Radd Karein"), style: "cancel" },
        {
          text: tx("Delete", "Delete"),
          style: "destructive",
          onPress: async () => {
            try {
              const res = await apiFetch(`/api/expenses/${expId}`, { method: "DELETE" });
              if (res.success) {
                showToast({
                  type: "info",
                  title: tx("Expense Deleted", "Kharcha Delete Ho Gaya"),
                  message: tx("Expense removed successfully.", "Kharcha record se mita diya gaya."),
                });
                invalidateApiCache("/api/expenses");
                loadExpenses();
              } else {
                showToast({
                  type: "error",
                  title: "Delete Failed",
                  message: res.error || "Failed to delete expense",
                });
              }
            } catch (e: any) {
              showToast({
                type: "error",
                title: "Error",
                message: e.message,
              });
            }
          },
        },
      ]
    );
  };

  if (loading && expenses.length === 0) {
    return (
      <LoadingScreen
        message={tx("Loading Farm Expenses...", "Farm Ke Kharche Load Ho Rahay Hain...")}
        subMessage={tx("Fetching multi-month operational costs...", "Maheena-waar kharchon ka record...")}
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
            loadBatches();
            loadExpenses();
          }}
          colors={[colors.primary]}
        />
      }
    >
      {/* Top Header & KPI Summary */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <Text
            style={{
              color: colors.text,
              fontSize: typography.sizes.xl,
              fontWeight: typography.weights.heavy,
            }}
          >
            {tx("Farm Expenses", "Farm Ke Kharche")}
          </Text>
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: typography.sizes.sm,
              marginTop: 2,
            }}
          >
            {selectedMonth === "all"
              ? `${tx("Total Recorded:", "Kul Kharche:")} Rs. ${filteredTotal.toLocaleString()} (${filteredExpenses.length} entries)`
              : `${availableMonths.find((m) => m.key === selectedMonth)?.label || selectedMonth}: Rs. ${filteredTotal.toLocaleString()} (${filteredExpenses.length} entries)`}
          </Text>
        </View>

        <Button
          title={tx("+ Add Expense", "+ Naya Kharcha")}
          size="sm"
          onPress={() => setShowForm(true)}
        />
      </View>

      {/* Add Expense Form (pop-up) */}
      <FormModal
        visible={showForm}
        title={tx("Record Farm Expense", "Naya Farm Kharcha Darj Karein")}
        onClose={() => setShowForm(false)}
      >
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: 11,
              fontWeight: "700",
              marginBottom: 6,
            }}
          >
            {tx("Category *", "Kharche Ki Qisam *")}
          </Text>
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 }}
          >
            {EXPENSE_CATEGORIES.map((cat) => (
              <TouchableOpacity
                key={cat}
                onPress={() => setCategory(cat)}
                style={[
                  styles.catChip,
                  {
                    backgroundColor: category === cat ? colors.primary : colors.surface,
                    borderColor: category === cat ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: category === cat ? colors.white : colors.text,
                    fontSize: 11,
                    fontWeight: "600",
                    textTransform: "capitalize",
                  }}
                >
                  {cat.replace("_", " ")}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Input
                label={tx("Amount (PKR) *", "Raqam (Rs.) *")}
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                suffix="Rs."
              />
            </View>
            <View style={{ flex: 1 }}>
              <DatePickerField
                label={tx("Date", "Tareekh")}
                value={date}
                onChangeDate={setDate}
                quickPresets={[
                  { label: tx("Today (Aaj)", "Aaj"), iso: getTodayISO() },
                  { label: tx("Yesterday", "Kal"), iso: addDaysToISO(getTodayISO(), -1) },
                ]}
              />
            </View>
          </View>

          <Input
            label={tx("Description *", "Tafseel *")}
            placeholder="e.g. Monthly WAPDA Bill / Generator Diesel"
            value={description}
            onChangeText={setDescription}
          />

          {/* COMMENTED OUT (owner request 2026-12-29): Paid To / Vendor + Payment Method hidden from Record Farm Expense form, nothing deleted. State kept: save sends paidTo "" and paymentMethod "cash" defaults.
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Input
                label={tx("Paid To / Vendor", "Kis Ko Ada Kiye")}
                placeholder="Recipient / Vendor name"
                value={paidTo}
                onChangeText={setPaidTo}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 4 }}>
                {tx("Payment Method", "Zareeya")}
              </Text>
              <View style={{ flexDirection: "row", gap: 4 }}>
                {(["cash", "bank_transfer", "check"] as const).map((m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => setPaymentMethod(m)}
                    style={[
                      styles.methodChip,
                      {
                        backgroundColor: paymentMethod === m ? colors.primary : colors.surface,
                        borderColor: paymentMethod === m ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: "700",
                        color: paymentMethod === m ? "#FFFFFF" : colors.text,
                        textTransform: "capitalize",
                      }}
                    >
                      {m.replace("_", " ")}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
          */}

          <View style={{ marginTop: 10 }}>
            <Button
              title={tx("Save Expense", "Kharcha Mehfooz Karein")}
              onPress={handleCreateExpense}
              loading={submitting}
            />
          </View>
      </FormModal>

      {/* Flock / Shed filter — admin must see shed-linked expenses */}
      <View style={{ marginBottom: 10, marginTop: 4 }}>
        <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 5 }}>
          {tx("Filter by Flock (Shed / Flock):", "Flock / Shed Filter:")}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <TouchableOpacity
            onPress={() => setSelectedBatchId("all")}
            style={[
              styles.monthPill,
              {
                backgroundColor: selectedBatchId === "all" ? brandColors.primary : colors.surface,
                borderColor: selectedBatchId === "all" ? brandColors.primary : colors.border,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: selectedBatchId === "all" ? "800" : "600",
                color: selectedBatchId === "all" ? "#FFFFFF" : colors.text,
              }}
            >
              {tx("All Flocks", "Tamam Flocks")}
            </Text>
          </TouchableOpacity>
          {batches.map((b) => {
            const id = String(b.id || b._id || "");
            const active = selectedBatchId === id;
            const label = b.batchNumber || id;
            return (
              <TouchableOpacity
                key={id}
                onPress={() => setSelectedBatchId(id)}
                style={[
                  styles.monthPill,
                  {
                    backgroundColor: active ? brandColors.primary : colors.surface,
                    borderColor: active ? brandColors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: active ? "800" : "600",
                    color: active ? "#FFFFFF" : colors.text,
                  }}
                >
                  {label}
                  {b.status === "active" ? "" : ""}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Month Selector Tabs (4-Month History Tabs) */}
      <View style={{ marginBottom: 10, marginTop: 4 }}>
        <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 5 }}>
          {tx("Filter by month:", "Maheena ke hisab se filter karein:")}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {/* All Months Pill */}
          <TouchableOpacity
            onPress={() => setSelectedMonth("all")}
            style={[
              styles.monthPill,
              {
                backgroundColor: selectedMonth === "all" ? colors.primary : colors.surface,
                borderColor: selectedMonth === "all" ? colors.primary : colors.border,
              },
            ]}
          >
            <Ionicons
              name="calendar"
              size={13}
              color={selectedMonth === "all" ? "#FFFFFF" : colors.textSecondary}
              style={{ marginRight: 4 }}
            />
            <Text
              style={{
                fontSize: 11,
                fontWeight: selectedMonth === "all" ? "800" : "600",
                color: selectedMonth === "all" ? "#FFFFFF" : colors.text,
              }}
            >
              {tx("All Months", "Tamam Maheenay")} ({expenses.length})
            </Text>
          </TouchableOpacity>

          {/* Individual Month Pills */}
          {availableMonths.map((m) => {
            const isSel = selectedMonth === m.key;
            return (
              <TouchableOpacity
                key={m.key}
                onPress={() => setSelectedMonth(m.key)}
                style={[
                  styles.monthPill,
                  {
                    backgroundColor: isSel ? colors.primary : colors.surface,
                    borderColor: isSel ? colors.primary : colors.border,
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
                    color: isSel ? brandColors.primaryBgSoft : colors.primary,
                    marginLeft: 4,
                  }}
                >
                  Rs. {m.total >= 1000 ? `${(m.total / 1000).toFixed(0)}k` : m.total}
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
          <TouchableOpacity
            onPress={() => setSelectedCategory("all")}
            style={[
              styles.catFilterChip,
              {
                backgroundColor: selectedCategory === "all" ? (mode === "dark" ? "#334155" : "#1E293B") : colors.surface,
                borderColor: selectedCategory === "all" ? (mode === "dark" ? "#64748B" : "#0F172A") : colors.border,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: selectedCategory === "all" ? "800" : "500",
                color: selectedCategory === "all" ? "#FFFFFF" : colors.text,
              }}
            >
              {tx("All Categories", "Tamam Qisamein")}
            </Text>
          </TouchableOpacity>

          {EXPENSE_CATEGORIES.map((cat) => {
            const isSel = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                onPress={() => setSelectedCategory(cat)}
                style={[
                  styles.catFilterChip,
                  {
                    backgroundColor: isSel ? (mode === "dark" ? "#334155" : "#1E293B") : colors.surface,
                    borderColor: isSel ? (mode === "dark" ? "#64748B" : "#0F172A") : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: isSel ? "800" : "500",
                    color: isSel ? "#FFFFFF" : colors.text,
                    textTransform: "capitalize",
                  }}
                >
                  {cat.replace("_", " ")}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Live Search Input */}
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
            placeholder={tx("Search by item description, vendor, or category...", "Tafseel, dukan ya qisam se talash karein...")}
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")} style={{ padding: 4 }}>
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
                  maxWidth: 500,
                  width: "92%",
                },
              ]}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Ionicons name="create-outline" size={20} color={colors.primary} />
                  <Text style={{ fontSize: 16, fontWeight: "800", color: colors.text }}>
                    {tx("Edit Expense Record", "Kharcha Tabdeel Karein")}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setEditingExpense(null)}>
                  <Ionicons name="close-outline" size={22} color={colors.textMuted} />
                </TouchableOpacity>
              </View>

              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Input
                    label={tx("Amount (Rs.) *", "Raqam (Rs.) *")}
                    keyboardType="numeric"
                    value={editAmount}
                    onChangeText={setEditAmount}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <DatePickerField
                    label={tx("Date", "Tareekh")}
                    value={editDate}
                    onChangeDate={setEditDate}
                    quickPresets={[
                      { label: tx("Today (Aaj)", "Aaj"), iso: getTodayISO() },
                      { label: tx("Yesterday", "Kal"), iso: addDaysToISO(getTodayISO(), -1) },
                    ]}
                  />
                </View>
              </View>

              <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 5 }}>
                {tx("Category *", "Kharche Ki Qisam *")}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
                {EXPENSE_CATEGORIES.map((cat) => {
                  const isSel = editCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      onPress={() => setEditCategory(cat)}
                      style={[
                        styles.catChip,
                        {
                          backgroundColor: isSel ? colors.primary : colors.surface,
                          borderColor: isSel ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: "700",
                          color: isSel ? "#FFFFFF" : colors.text,
                          textTransform: "capitalize",
                        }}
                      >
                        {cat.replace("_", " ")}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Input
                label={tx("Description *", "Tafseel *")}
                value={editDescription}
                onChangeText={setEditDescription}
              />

              {/* COMMENTED OUT (owner request 2026-12-29): Paid To / Vendor hidden in Edit Expense form, nothing deleted. Existing paidTo/paymentMethod values are preserved on save via edit state.
              <Input
                label={tx("Paid To / Vendor", "Kis Ko Ada Kiye")}
                value={editPaidTo}
                onChangeText={setEditPaidTo}
              />
              */}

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
                  style={[styles.modalSaveBtn, { backgroundColor: colors.primary }]}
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
      {groupedByMonth.length === 0 ? (
        <Card style={{ padding: 24, alignItems: "center", borderColor: colors.border }}>
          <Ionicons name="receipt-outline" size={32} color={colors.textMuted} style={{ marginBottom: 6 }} />
          <Text style={{ fontSize: 13, color: colors.textSecondary, fontWeight: "600" }}>
            {tx("No expenses found matching the selected filter.", "Aap ke filter ke mutabiq koi kharcha nahi mila.")}
          </Text>
          {(selectedMonth !== "all" || selectedCategory !== "all" || searchQuery.length > 0) && (
            <TouchableOpacity
              onPress={() => {
                setSelectedMonth("all");
                setSelectedCategory("all");
                setSearchQuery("");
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
                {tx("Monthly Sections", "Mahinawar Groups")} ({groupedByMonth.length})
              </Text>
            </View>

            {/* Hide Rs. / Hide All buttons commented out (owner request 2026-12-29):
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <TouchableOpacity
                onPress={() => setHideAmounts(!hideAmounts)}
                style={[
                  styles.hideToggleBtn,
                  {
                    backgroundColor: hideAmounts ? (mode === "dark" ? "#334155" : "#FEF3C7") : colors.surface,
                    borderColor: hideAmounts ? colors.primary : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={hideAmounts ? "eye-off" : "eye-outline"}
                  size={13}
                  color={hideAmounts ? colors.primary : colors.textSecondary}
                />
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: hideAmounts ? colors.primary : colors.text,
                  }}
                >
                  {hideAmounts ? tx("Amounts Hidden", "Raqam Chhupi") : tx("Hide Rs.", "Raqam Chhupayein")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={toggleAllMonths}
                style={[
                  styles.hideToggleBtn,
                  {
                    backgroundColor: areAllMonthsCollapsed ? (mode === "dark" ? "#334155" : "#E2E8F0") : colors.surface,
                    borderColor: areAllMonthsCollapsed ? colors.primary : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={areAllMonthsCollapsed ? "eye-outline" : "eye-off-outline"}
                  size={13}
                  color={areAllMonthsCollapsed ? colors.primary : colors.textSecondary}
                />
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: areAllMonthsCollapsed ? colors.primary : colors.text,
                  }}
                >
                  {areAllMonthsCollapsed
                    ? tx("Unhide All", "Tamam Dikhayein")
                    : tx("Hide All", "Tamam Chhupayein")}
                </Text>
              </TouchableOpacity>
            </View>
            */}
          </View>

          {groupedByMonth.map((group) => {
            const isCollapsed = false; // hide/unhide commented out: !!collapsedMonths[group.key]
            return (
              <View key={group.key} style={{ marginBottom: 14 }}>
                {/* Month Section Header (Interactive Hide / Unhide) */}
                <TouchableOpacity
                  activeOpacity={1}
                  // onPress={() => toggleMonthCollapse(group.key)} // hide/unhide commented out
                  style={[
                    styles.monthSectionHeader,
                    {
                      backgroundColor: isCollapsed
                        ? (mode === "dark" ? "rgba(30, 41, 59, 0.45)" : "#F8FAFC")
                        : (mode === "dark" ? "rgba(30, 41, 59, 0.7)" : "#F1F5F9"),
                      borderColor: colors.border,
                      borderLeftWidth: 3.5,
                      borderLeftColor: isCollapsed ? colors.textMuted : colors.primary,
                    },
                  ]}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                    <Ionicons name="calendar-outline" size={15} color={colors.primary} />
                    <Text style={{ fontSize: 13, fontWeight: "800", color: colors.text }}>
                      {group.monthLabel}
                    </Text>
                    {/* Hidden badge commented out (hide/unhide off):
                    {isCollapsed && (
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 3,
                          backgroundColor: `${colors.textMuted}20`,
                          paddingHorizontal: 6,
                          paddingVertical: 1,
                          borderRadius: 10,
                        }}
                      >
                        <Ionicons name="eye-off-outline" size={10} color={colors.textMuted} />
                        <Text style={{ fontSize: 9, fontWeight: "700", color: colors.textMuted }}>
                          {tx("Hidden", "Chhupa")}
                        </Text>
                      </View>
                    )}
                    */}
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={{ fontSize: 11, color: colors.textMuted }}>
                      {group.items.length} {tx("entries", "records")}
                    </Text>
                    <Text style={{ fontSize: 13, fontWeight: "800", color: colors.danger }}>
                      {`-Rs. ${group.total.toLocaleString()}` /* hideAmounts masked amount commented out */}
                    </Text>
                    {/* Eye/chevron toggle commented out (hide/unhide off):
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 2,
                        backgroundColor: isCollapsed
                          ? (mode === "dark" ? "rgba(255,255,255,0.06)" : "#E2E8F0")
                          : `${colors.primary}20`,
                        paddingHorizontal: 6,
                        paddingVertical: 3,
                        borderRadius: 6,
                      }}
                    >
                      <Ionicons
                        name={isCollapsed ? "eye-off-outline" : "eye-outline"}
                        size={12}
                        color={isCollapsed ? colors.textMuted : colors.primary}
                      />
                      <Ionicons
                        name={isCollapsed ? "chevron-forward" : "chevron-down"}
                        size={14}
                        color={isCollapsed ? colors.textMuted : colors.primary}
                      />
                    </View>
                    */}
                  </View>
                </TouchableOpacity>

                {/* Expenses in this month */}
                {!isCollapsed && (
                  <View>
                    {group.items
                      .slice(0, visibleByMonth[group.key] ?? 20)
                      .map((exp) => {
                      const expId = exp._id || exp.id;
                      return (
                        <Card key={expId} style={{ marginVertical: 4, padding: 12 }} elevated>
                          <View
                            style={{
                              flexDirection: "row",
                              justifyContent: "space-between",
                              alignItems: "flex-start",
                              flexWrap: "wrap",
                              gap: 8,
                            }}
                          >
                            <View style={{ flex: 1, minWidth: 180, marginRight: 8 }}>
                              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 3 }}>
                                <Badge
                                  label={(exp.category || "misc").toUpperCase()}
                                  variant="neutral"
                                  size="sm"
                                />
                                <Text style={{ fontSize: 11, color: colors.textMuted }}>
                                  {exp.date ? exp.date.split("T")[0] : ""}
                                </Text>
                                {exp.paymentMethod && (
                                  <Text style={{ fontSize: 10, color: colors.textMuted, textTransform: "capitalize" }}>
                                    • {exp.paymentMethod.replace("_", " ")}
                                  </Text>
                                )}
                              </View>

                              <Text
                                style={{ color: colors.text, fontSize: 14, fontWeight: "700" }}
                              >
                                {exp.description}
                              </Text>

                              {exp.paidTo ? (
                                <Text
                                  style={{ color: colors.textSecondary, fontSize: 11, marginTop: 2 }}
                                >
                                  {tx("Paid to:", "Ada kiye:")}{" "}
                                  <Text style={{ fontWeight: "600", color: colors.text }}>{exp.paidTo}</Text>
                                </Text>
                              ) : null}
                            </View>

                            <View style={{ alignItems: "flex-end", minWidth: 108 }}>
                              <Text
                                style={{ color: colors.danger, fontSize: 16, fontWeight: "800" }}
                              >
                                {`-Rs. ${Number(exp.amount || 0).toLocaleString()}` /* hideAmounts masked amount commented out */}
                              </Text>

                              {/* Action buttons: Edit & Delete */}
                              <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                                <TouchableOpacity
                                  onPress={() => handleOpenEdit(exp)}
                                  style={[styles.cardActionBtn, { backgroundColor: `${colors.primary}15` }]}
                                >
                                  <Ionicons name="pencil-outline" size={14} color={colors.primary} />
                                </TouchableOpacity>

                                <TouchableOpacity
                                  onPress={() => handleDeleteExpense(exp)}
                                  style={[styles.cardActionBtn, { backgroundColor: `${colors.danger}15` }]}
                                >
                                  <Ionicons name="trash-outline" size={14} color={colors.danger} />
                                </TouchableOpacity>
                              </View>
                            </View>
                          </View>
                        </Card>
                      );
                      })}
                    {group.items.length > 0 ? (
                      <View style={{ alignItems: "center", marginTop: 8, gap: 8 }}>
                        <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                          {tx(
                            `Showing ${Math.min(visibleByMonth[group.key] ?? 20, group.items.length)} of ${group.items.length}`,
                            `${Math.min(visibleByMonth[group.key] ?? 20, group.items.length)} / ${group.items.length} dikha rahay hain`
                          )}
                        </Text>
                        {(visibleByMonth[group.key] ?? 20) < group.items.length ? (
                          <Button
                            title={tx("Load more", "Aur dikhao")}
                            variant="outline"
                            size="sm"
                            onPress={() =>
                              setVisibleByMonth((prev) => ({
                                ...prev,
                                [group.key]: (prev[group.key] ?? 20) + 20,
                              }))
                            }
                          />
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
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
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 12,
  },
  catChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  methodChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 6,
    paddingVertical: 6,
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
