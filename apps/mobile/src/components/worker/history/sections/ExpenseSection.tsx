import React from "react";
import { View, Text, TouchableOpacity, ScrollView, TextInput } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../../../theme";
import { Card, Badge } from "../../../ui";
import { getWorkerCategoryDetails } from "../helpers";
import { NewExpenseFormCard } from "../forms";
import EditExpenseModal from "../modals/EditExpenseModal";
import { WORKER_ROZMARRA_PRESETS } from "../hooks";

export interface ExpenseSectionProps {
  expenseState: any;
  handleSaveExpense: () => void;
  handleOpenEditExpense: (item: any) => void;
  handleUpdateExpense: () => void;
  handleDeleteExpense: (itemId: string) => void;
  isShed1?: boolean;
  tx: (en: string, ur: string) => string;
  colors: any;
  mode: string;
  styles: any;
}

export default function ExpenseSection({
  expenseState,
  handleSaveExpense,
  handleOpenEditExpense,
  handleUpdateExpense,
  handleDeleteExpense,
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
    selectedExpMonth,
    setSelectedExpMonth,
    selectedExpCategory,
    setSelectedExpCategory,
    expSearchQuery,
    setExpSearchQuery,
    collapsedMonths,
    hideAmounts,
    setHideAmounts,
    hiddenExpenseIds,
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
    rozMarraList,
    availableMonths,
    filteredRozMarraList,
    filteredRozMarraTotal,
    groupedRozMarraByMonth,
    areAllMonthsCollapsed,
    toggleMonthCollapse,
    toggleAllMonths,
  } = expenseState;

  const toggleHideExpense = (itemId: string) => {
    expenseState.toggleHideExpense(itemId, tx);
  };

  return (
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
                : `${tx("ROZ-MARRA KHATA", "ROZ-MARRA KHATA")} • ${availableMonths.find((m: any) => m.key === selectedExpMonth)?.label || selectedExpMonth}`}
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
          {availableMonths.map((m: any) => {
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
          {groupedRozMarraByMonth.map((group: any) => {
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
                    {group.items.map((item: any) => {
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
  );
}
