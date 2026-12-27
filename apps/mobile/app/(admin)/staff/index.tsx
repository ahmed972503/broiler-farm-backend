import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  Alert,
  Platform,
  TouchableOpacity,
} from "react-native";
import { useTheme } from "../../../src/theme";
import {
  Card,
  Button,
  Input,
  showToast,
  LoadingScreen,
  DatePickerField,
  FormModal,
  getTodayISO,
  addDaysToISO,
} from "../../../src/components/ui";
import { apiFetch, getCachedApiData } from "../../../src/api/client";
import { useTranslation } from "react-i18next";
import { showDialog } from "../../../src/components/ui/AppDialog";

function todayYmd() {
  return getTodayISO();
}

function monthLabel(ymdPrefix: string) {
  const [y, m] = ymdPrefix.split("-");
  return `${m}/${y}`;
}

function fmtRs(n: number) {
  return Math.round(Number(n) || 0).toLocaleString("en-PK");
}

function labourRowMath(item: any) {
  const salary = Math.round(
    Number(item.monthlySalary) > 0
      ? Number(item.monthlySalary)
      : Number(item.dailyWage || 0) * 30,
  );
  const leaveDays =
    (Number(item.leaveDays) || 0) + (Number(item.absentDays) || 0);
  const advances = Math.round(Number(item.advancesDeducted) || 0);
  // Leave cut removed — net = salary − advances only
  const netPayable = Math.max(0, salary - advances);
  return { salary, leaveDays, advances, netPayable };
}

export default function StaffManagementScreen() {
  const { colors, typography, spacing } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const month = useMemo(() => new Date().toISOString().substring(0, 7), []);
  const cachedWages = getCachedApiData(`/api/staff/wages?month=${month}`);

  const [wageSummaries, setWageSummaries] = useState<any[]>(cachedWages || []);
  const [loading, setLoading] = useState(!cachedWages);
  const [refreshing, setRefreshing] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [joiningDate, setJoiningDate] = useState(todayYmd());
  const [monthlySalary, setMonthlySalary] = useState("");
  const [hasLeft, setHasLeft] = useState(false);
  const [leavingDate, setLeavingDate] = useState(todayYmd());
  const [savingStaff, setSavingStaff] = useState(false);

  const scrollRef = useRef<ScrollView>(null);
  const formAnchorY = useRef(0);

  const scrollToForm = useCallback(() => {
    const go = () => {
      if (Platform.OS === "web" && typeof document !== "undefined") {
        const el = document.getElementById("labour-form-anchor");
        if (el && typeof el.scrollIntoView === "function") {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
      }
      scrollRef.current?.scrollTo({
        y: Math.max(0, formAnchorY.current - 12),
        animated: true,
      });
    };
    // Wait for form to mount / layout
    setTimeout(go, 80);
    setTimeout(go, 220);
  }, []);

  const resetLabourForm = () => {
    setShowAdd(false);
    setEditingStaffId(null);
    setName("");
    setPhone("");
    setMonthlySalary("");
    setJoiningDate(todayYmd());
    setHasLeft(false);
    setLeavingDate(todayYmd());
  };

  const startEditLabour = (item: any) => {
    const { salary } = labourRowMath(item);
    setAdvanceFor(null);
    setLeaveFor(null);
    setEditingStaffId(String(item.staffId || ""));
    setName(String(item.staffName || ""));
    setPhone(
      item.phone && item.phone !== "03000000000" ? String(item.phone) : "",
    );
    setJoiningDate(item.joiningDate || todayYmd());
    setMonthlySalary(String(Math.round(salary)));
    const left =
      item.status === "inactive" || Boolean(item.leavingDate);
    setHasLeft(left);
    setLeavingDate(item.leavingDate || todayYmd());
    setShowAdd(true);
    scrollToForm();
  };

  const [advanceFor, setAdvanceFor] = useState<any | null>(null);
  const [advanceAmount, setAdvanceAmount] = useState("");
  const [advanceDate, setAdvanceDate] = useState(todayYmd());
  const [advanceReason, setAdvanceReason] = useState("");
  const [savingAdvance, setSavingAdvance] = useState(false);

  const [deletingStaffId, setDeletingStaffId] = useState<string | null>(null);

  const [leaveFor, setLeaveFor] = useState<any | null>(null);
  const [leaveDate, setLeaveDate] = useState(todayYmd());
  const [savingLeave, setSavingLeave] = useState(false);

  // forceRefresh bypasses the 45s GET cache. Without it, loadData() after a
  // save returned the cached (pre-save) wages and the table never updated
  // until the cache expired and the page was reopened.
  const loadData = async (forceRefresh = false) => {
    try {
      const [wageRes, staffRes] = await Promise.all([
        apiFetch(`/api/staff/wages?month=${month}`, { forceRefresh }),
        apiFetch("/api/staff", { forceRefresh }),
      ]);
      // A failed background refresh must not wipe the rows already on
      // screen (including an optimistic leave/advance update).
      if (!wageRes.success || !Array.isArray(wageRes.data)) return;
      const wages: any[] = wageRes.data;
      const staffList: any[] =
        staffRes.success && Array.isArray(staffRes.data) ? staffRes.data : [];
      // Old cloud /wages omits joiningDate + monthlySalary — merge from /staff
      const byId = new Map(
        staffList.map((s) => [String(s._id || s.id), s]),
      );
      const merged = wages.map((w) => {
        const s = byId.get(String(w.staffId || ""));
        if (!s) return w;
        const monthly = Math.round(
          Number(s.monthlySalary) > 0
            ? Number(s.monthlySalary)
            : Number(s.dailyWage || 0) * 30,
        );
        return {
          ...w,
          joiningDate: w.joiningDate || s.joiningDate || "",
          leavingDate: w.leavingDate || s.leavingDate || "",
          status: w.status || s.status || "active",
          phone: w.phone || s.phone,
          userId: w.userId || s.userId || null,
          // /staff holds the exact monthly salary; /wages may carry a
          // dailyWage*30 figure that loses the remainder (49980 vs 50000).
          monthlySalary:
            monthly > 0 ? monthly : Number(w.monthlySalary) || 0,
          dailyWage: Math.round(
            Number(w.dailyWage) > 0
              ? Number(w.dailyWage)
              : Number(s.dailyWage) || 0,
          ),
        };
      });
      // Include left labour present in /staff but missing from old /wages
      for (const s of staffList) {
        const id = String(s._id || s.id);
        if (merged.some((w) => String(w.staffId) === id)) continue;
        const monthly = Math.round(
          Number(s.monthlySalary) > 0
            ? Number(s.monthlySalary)
            : Number(s.dailyWage || 0) * 30,
        );
        merged.push({
          staffId: id,
          userId: s.userId || null,
          staffName: s.name,
          phone: s.phone,
          role: s.role,
          status: s.status || "active",
          joiningDate: s.joiningDate || "",
          leavingDate: s.leavingDate || "",
          dailyWage: Math.round(Number(s.dailyWage) || 0),
          monthlySalary: monthly,
          presentDays: 0,
          halfDays: 0,
          absentDays: 0,
          leaveDays: 0,
          leaveDeduction: 0,
          grossWage: monthly,
          advancesDeducted: 0,
          netPayable: monthly,
          advances: [],
        });
      }
      setWageSummaries(merged);
    } catch (err) {
      console.warn(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    // Cached rows render instantly; fresh data replaces them in background.
    loadData(true);
  }, [month]);

  const handleAddLabour = async () => {
    const salary = Math.round(parseFloat(monthlySalary));
    if (!name.trim() || !joiningDate || !(salary > 0)) {
      showDialog(
        tx("Required", "Zaroori"),
        tx(
          "Enter name, join date, and salary.",
          "Naam, join date, salary likho.",
        ),
      );
      return;
    }
    setSavingStaff(true);
    try {
      // Whole rupees only — no .3333 decimals
      const dailyWage = Math.max(1, Math.floor(salary / 30));
      if (hasLeft && !leavingDate) {
        showDialog(
          tx("Required", "Zaroori"),
          tx("Enter leaving date.", "Chor jane ki date likho."),
        );
        return;
      }
      const payload = {
        name: name.trim(),
        phone: phone.trim() || "03000000000",
        role: "worker",
        joiningDate,
        monthlySalary: salary,
        dailyWage,
        status: hasLeft ? "inactive" : "active",
        leavingDate: hasLeft ? leavingDate : "",
      };

      const isEdit = Boolean(editingStaffId);
      const res = await apiFetch(
        isEdit
          ? `/api/staff/${encodeURIComponent(editingStaffId!)}`
          : "/api/staff",
        {
          method: isEdit ? "PUT" : "POST",
          body: JSON.stringify(payload),
        },
      );
      if (res.success) {
        const id = String(
          (res.data as any)?._id ||
            (res.data as any)?.id ||
            editingStaffId ||
            "",
        );
        // Production schema may strip monthlySalary — force-save via update
        if (!isEdit && id && !(Number((res.data as any)?.monthlySalary) > 0)) {
          await apiFetch(`/api/staff/${encodeURIComponent(id)}`, {
            method: "PUT",
            body: JSON.stringify({
              monthlySalary: salary,
              dailyWage,
            }),
          });
        }
        showToast({
          type: "success",
          title: isEdit
            ? tx("Updated", "Update ho gaya")
            : tx("Saved", "Save ho gaya"),
          message: name.trim(),
        });
        // Update the table from the saved values right away; the fresh
        // server list reconciles in the background instead of blocking Save.
        setWageSummaries((rows) => {
          const patch = {
            staffName: payload.name,
            phone: payload.phone,
            joiningDate: payload.joiningDate,
            leavingDate: payload.leavingDate,
            status: payload.status,
            monthlySalary: salary,
            dailyWage,
          };
          if (isEdit) {
            return rows.map((r) =>
              String(r.staffId) === String(editingStaffId)
                ? { ...r, ...patch }
                : r,
            );
          }
          if (id && rows.some((r) => String(r.staffId) === id)) return rows;
          return [
            ...rows,
            {
              staffId: id || `temp-${Date.now()}`,
              ...patch,
              role: "worker",
              presentDays: 0,
              halfDays: 0,
              absentDays: 0,
              leaveDays: 0,
              leaveDeduction: 0,
              grossWage: salary,
              advancesDeducted: 0,
              netPayable: salary,
              advances: [],
            },
          ];
        });
        resetLabourForm();
        loadData(true);
      } else {
        const detail = Array.isArray((res as any).details)
          ? (res as any).details
              .map((d: any) => d.message || d.path)
              .filter(Boolean)
              .join("\n")
          : "";
        const msg =
          detail ||
          res.error ||
          tx("Failed to save labour", "Labour save nahi hua");
        showToast({ type: "error", title: "Error", message: msg });
        showDialog("Error", msg);
      }
    } catch (e: any) {
      showToast({ type: "error", title: "Error", message: e.message });
      showDialog("Error", e.message);
    } finally {
      setSavingStaff(false);
    }
  };

  const handleDeleteLabour = (item: any) => {
    const staffId = String(item.staffId || "");
    if (!staffId || deletingStaffId) return;
    const identity = [
      item.staffName || "",
      item.phone && item.phone !== "03000000000" ? item.phone : "",
      item.joiningDate ? `${tx("Join date", "Join date")}: ${item.joiningDate}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    showDialog(
      tx("Delete labour?", "Labour delete karen?"),
      `${identity}\n\n${tx(
        "This labour's salary, advance and leave records will also be deleted. This cannot be undone.",
        "Is labour ki salary, peshgi aur chutti ke records bhi delete ho jayenge. Ye wapas nahi aayega.",
      )}${
        item.userId
          ? `\n${tx(
              "The login account and shed assignment will not be deleted.",
              "Login account aur shed assignment delete nahi hoga.",
            )}`
          : ""
      }`,
      [
        { text: tx("Cancel", "Cancel"), style: "cancel" },
        {
          text: tx("Delete", "Delete"),
          style: "destructive",
          onPress: async () => {
            // Optimistic remove; rollback the exact row on any error.
            const previous = wageSummaries;
            setDeletingStaffId(staffId);
            setWageSummaries((rows) =>
              rows.filter((r) => String(r.staffId) !== staffId),
            );
            try {
              const res: any = await apiFetch(`/api/staff/${staffId}`, {
                method: "DELETE",
              });
              if (!res?.success) {
                throw new Error(
                  res?.error || tx("Delete failed", "Delete nahi hua"),
                );
              }
              showToast({
                type: "success",
                title: tx("Labour deleted", "Labour delete ho gaya"),
                message: item.staffName || "",
              });
              loadData(true);
            } catch (e: any) {
              setWageSummaries(previous);
              showToast({
                type: "error",
                title: tx("Delete failed", "Delete nahi hua"),
                message: e?.message || "",
              });
              showDialog(tx("Error", "Error"), e?.message || "");
            } finally {
              setDeletingStaffId(null);
            }
          },
        },
      ],
    );
  };

  const handleAdvance = async () => {
    const amount = parseFloat(advanceAmount);
    if (!advanceFor || !(amount > 0) || !advanceDate) {
      showDialog(
        tx("Required", "Zaroori"),
        tx("Enter amount and date.", "Raqam aur date likho."),
      );
      return;
    }
    if (savingAdvance) return;
    const staffId = String(advanceFor.staffId);
    const date = advanceDate;
    const reason = advanceReason.trim() || tx("Advance", "Peshgi");
    setSavingAdvance(true);
    // Optimistic (same as leave): advance + net payable update instantly.
    setWageSummaries((rows) =>
      rows.map((r) =>
        String(r.staffId) === staffId
          ? {
              ...r,
              advancesDeducted:
                (Number(r.advancesDeducted) || 0) + Math.round(amount),
            }
          : r,
      ),
    );
    setAdvanceFor(null);
    setAdvanceAmount("");
    setAdvanceReason("");
    setAdvanceDate(todayYmd());
    try {
      const res = await apiFetch("/api/staff/advances", {
        method: "POST",
        body: JSON.stringify({
          staffId,
          date,
          amount,
          reason,
        }),
      });
      if (res.success) {
        showToast({
          type: "success",
          title: tx("Advance saved", "Peshgi save"),
          message: `Rs ${amount.toLocaleString()}`,
        });
        loadData(true);
      } else {
        throw new Error(res.error || "Failed");
      }
    } catch (e: any) {
      setWageSummaries((rows) =>
        rows.map((r) =>
          String(r.staffId) === staffId
            ? {
                ...r,
                advancesDeducted: Math.max(
                  0,
                  (Number(r.advancesDeducted) || 0) - Math.round(amount),
                ),
              }
            : r,
        ),
      );
      showDialog("Error", e.message);
    } finally {
      setSavingAdvance(false);
    }
  };

  const handleLeave = async () => {
    if (!leaveFor || !leaveDate || savingLeave) return;
    const staffId = String(leaveFor.staffId);
    const date = leaveDate;
    setSavingLeave(true);
    // Optimistic: table updates the moment Save is tapped, instead of
    // waiting for the POST plus a full wages reload. Rolled back on failure;
    // the background force-refresh below reconciles the exact server count
    // (e.g. if this date was already marked leave).
    setWageSummaries((rows) =>
      rows.map((r) =>
        String(r.staffId) === staffId
          ? { ...r, leaveDays: (Number(r.leaveDays) || 0) + 1 }
          : r,
      ),
    );
    setLeaveFor(null);
    setLeaveDate(todayYmd());
    try {
      const res = await apiFetch("/api/staff/attendance", {
        method: "POST",
        body: JSON.stringify({
          staffId,
          date,
          status: "leave",
          notes: tx("Leave", "Chutti"),
        }),
      });
      if (res.success) {
        showToast({
          type: "success",
          title: tx("Leave saved", "Chutti save"),
          message: date,
        });
        loadData(true);
      } else {
        throw new Error(res.error || "Failed");
      }
    } catch (e: any) {
      setWageSummaries((rows) =>
        rows.map((r) =>
          String(r.staffId) === staffId
            ? { ...r, leaveDays: Math.max(0, (Number(r.leaveDays) || 0) - 1) }
            : r,
        ),
      );
      showDialog("Error", e.message);
    } finally {
      setSavingLeave(false);
    }
  };

  if (loading && wageSummaries.length === 0) {
    return (
      <LoadingScreen
        message={tx("Loading labour…", "Labour load ho rahi…")}
        subMessage={tx("Salary & advances", "Salary aur peshgi")}
      />
    );
  }

  return (
    <ScrollView
      ref={scrollRef}
      keyboardShouldPersistTaps="always"
      keyboardDismissMode="none"
      contentContainerStyle={[
        styles.container,
        {
          padding: spacing.base,
          width: "100%",
          maxWidth: "100%",
          alignSelf: "stretch",
        },
      ]}
      // RefreshControl on web often lays an invisible layer over inputs
      {...(Platform.OS === "web"
        ? {}
        : {
            refreshControl: (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  loadData(true);
                }}
                colors={[colors.primary]}
              />
            ),
          })}
    >
      <Text
        style={{
          color: colors.text,
          fontSize: typography.sizes.xl,
          fontWeight: typography.weights.heavy,
        }}
      >
        {tx("Labour", "Labour")}
      </Text>
      <Text
        style={{
          color: colors.textSecondary,
          fontSize: typography.sizes.sm,
          marginBottom: spacing.md,
        }}
      >
        {tx(
          `Month ${monthLabel(month)} — salary, advances, leave, balance due`,
          `Mahina ${monthLabel(month)} — salary, peshgi, chutti, baqi`,
        )}
      </Text>

      {!showAdd && !advanceFor && !leaveFor ? (
        <Button
          title={tx("+ Add labour", "+ Labour add karo")}
          onPress={() => {
            setEditingStaffId(null);
            setName("");
            setPhone("");
            setMonthlySalary("");
            setJoiningDate(todayYmd());
            setHasLeft(false);
            setLeavingDate(todayYmd());
            setAdvanceFor(null);
            setLeaveFor(null);
            setShowAdd(true);
            scrollToForm();
          }}
          style={{ marginBottom: spacing.md }}
        />
      ) : null}

      <View
        nativeID="labour-form-anchor"
        {...(Platform.OS === "web"
          ? ({ id: "labour-form-anchor" } as object)
          : {})}
        onLayout={(e) => {
          formAnchorY.current = e.nativeEvent.layout.y;
        }}
      >
        <FormModal
          visible={showAdd}
          title={
            editingStaffId
              ? tx("Edit labour", "Labour edit")
              : tx("New labour", "Naya labour")
          }
          onClose={resetLabourForm}
        >
            <Input
              label={tx("Name", "Naam")}
              value={name}
              onChangeText={setName}
            />
            <DatePickerField
              label={tx("Join date", "Join date")}
              value={joiningDate}
              onChangeDate={setJoiningDate}
              quickPresets={[
                { label: tx("Today", "Aaj"), iso: getTodayISO() },
                {
                  label: tx("Yesterday", "Kal"),
                  iso: addDaysToISO(getTodayISO(), -1),
                },
              ]}
            />
            <Input
              label={tx("Monthly salary (PKR)", "Mahana salary (PKR)")}
              value={monthlySalary}
              onChangeText={setMonthlySalary}
              keyboardType="decimal-pad"
              returnKeyType="next"
              blurOnSubmit
            />
            <Input
              label={tx("Phone (optional)", "Phone (optional)")}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              returnKeyType="done"
            />
            {editingStaffId ? (
              <View style={{ marginTop: 8, marginBottom: 4 }}>
                <TouchableOpacity
                  onPress={() => setHasLeft((v) => !v)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    paddingVertical: 8,
                  }}
                >
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 4,
                      borderWidth: 2,
                      borderColor: hasLeft ? colors.danger : colors.border,
                      backgroundColor: hasLeft
                        ? colors.danger
                        : colors.surface,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {hasLeft ? (
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 14,
                          fontWeight: "900",
                        }}
                      >
                        ✓
                      </Text>
                    ) : null}
                  </View>
                  <Text
                    style={{
                      color: hasLeft ? colors.danger : colors.text,
                      fontWeight: "700",
                      fontSize: 14,
                    }}
                  >
                    {tx(
                      "Labour left (chor gaya)",
                      "Labour chor gaya / left",
                    )}
                  </Text>
                </TouchableOpacity>
                {hasLeft ? (
                  <DatePickerField
                    label={tx("Leaving date", "Chor jane ki date")}
                    value={leavingDate}
                    onChangeDate={setLeavingDate}
                    quickPresets={[
                      { label: tx("Today", "Aaj"), iso: getTodayISO() },
                      {
                        label: tx("Yesterday", "Kal"),
                        iso: addDaysToISO(getTodayISO(), -1),
                      },
                    ]}
                  />
                ) : null}
              </View>
            ) : null}
            <View style={styles.row}>
              <Button
                title={tx("Cancel", "Cancel")}
                variant="outline"
                onPress={resetLabourForm}
                style={{ flex: 1 }}
              />
              <Button
                title={
                  editingStaffId
                    ? tx("Update", "Update")
                    : tx("Save", "Save")
                }
                onPress={handleAddLabour}
                loading={savingStaff}
                style={{ flex: 1 }}
              />
            </View>
        </FormModal>

        <FormModal
          visible={Boolean(advanceFor)}
          title={`${tx("Advance — ", "Peshgi — ")}${advanceFor?.staffName || ""}`}
          onClose={() => setAdvanceFor(null)}
        >
            <Input
              label={tx("Amount (PKR)", "Raqam (PKR)")}
              value={advanceAmount}
              onChangeText={setAdvanceAmount}
              keyboardType="numeric"
            />
            <DatePickerField
              label={tx("Date", "Tareekh")}
              value={advanceDate}
              onChangeDate={setAdvanceDate}
              quickPresets={[
                { label: tx("Today", "Aaj"), iso: getTodayISO() },
                {
                  label: tx("Yesterday", "Kal"),
                  iso: addDaysToISO(getTodayISO(), -1),
                },
              ]}
            />
            <Input
              label={tx("Note (optional)", "Note (optional)")}
              value={advanceReason}
              onChangeText={setAdvanceReason}
            />
            <View style={styles.row}>
              <Button
                title={tx("Cancel", "Cancel")}
                variant="outline"
                onPress={() => setAdvanceFor(null)}
                style={{ flex: 1 }}
              />
              <Button
                title={tx("Save advance", "Peshgi save")}
                onPress={handleAdvance}
                loading={savingAdvance}
                style={{ flex: 1 }}
              />
            </View>
        </FormModal>

        <FormModal
          visible={Boolean(leaveFor)}
          title={`${tx("Leave — ", "Chutti — ")}${leaveFor?.staffName || ""}`}
          onClose={() => setLeaveFor(null)}
        >
            <DatePickerField
              label={tx("Leave date", "Chutti ki date")}
              value={leaveDate}
              onChangeDate={setLeaveDate}
              quickPresets={[
                { label: tx("Today", "Aaj"), iso: getTodayISO() },
                {
                  label: tx("Yesterday", "Kal"),
                  iso: addDaysToISO(getTodayISO(), -1),
                },
              ]}
            />
            <View style={styles.row}>
              <Button
                title={tx("Cancel", "Cancel")}
                variant="outline"
                onPress={() => setLeaveFor(null)}
                style={{ flex: 1 }}
              />
              <Button
                title={tx("Save leave", "Chutti save")}
                onPress={handleLeave}
                loading={savingLeave}
                style={{ flex: 1 }}
              />
            </View>
        </FormModal>
      </View>

      <Text
        style={{
          color: colors.text,
          fontWeight: "700",
          marginBottom: 8,
          marginTop: 4,
          fontSize: 14,
        }}
      >
        {tx("Labour table", "Labour table")}
      </Text>

      {wageSummaries.length === 0 ? (
        <Text style={{ color: colors.textMuted, marginBottom: 12 }}>
          {tx(
            "No labour yet. Add someone above.",
            "Abhi koi labour nahi. Upar se add karo.",
          )}
        </Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator
          contentContainerStyle={{ flexGrow: 1 }}
          style={{ marginBottom: 16 }}
        >
          <View style={{ minWidth: "100%", width: "100%" }}>
            <View
              style={[
                styles.tableRow,
                {
                  borderBottomColor: colors.border,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              {[
                { label: tx("#", "#"), flex: 0.4, minWidth: 40 },
                { label: tx("Name", "Naam"), flex: 1.6, minWidth: 140 },
                {
                  label: tx("Join date", "Join date"),
                  flex: 1.1,
                  minWidth: 110,
                },
                {
                  label: tx("Status", "Status"),
                  flex: 0.9,
                  minWidth: 90,
                },
                { label: tx("Salary", "Salary"), flex: 1.1, minWidth: 110 },
                { label: tx("Advance", "Peshgi"), flex: 1, minWidth: 100 },
                {
                  label: tx("Leave days", "Chutti din"),
                  flex: 0.9,
                  minWidth: 90,
                },
                {
                  label: tx("Net payable", "Baqi milni"),
                  flex: 1.2,
                  minWidth: 120,
                },
                { label: tx("Actions", "Actions"), flex: 2.6, minWidth: 285 },
              ].map((h) => (
                <Text
                  key={h.label}
                  style={[
                    styles.tableCell,
                    {
                      flex: h.flex,
                      minWidth: h.minWidth,
                      color: colors.textMuted,
                      fontWeight: "800",
                      fontSize: 11,
                    },
                  ]}
                >
                  {h.label}
                </Text>
              ))}
            </View>

            {wageSummaries.map((item, idx) => {
              const { salary, leaveDays, advances, netPayable } =
                labourRowMath(item);
              const isLeft =
                item.status === "inactive" || Boolean(item.leavingDate);
              return (
                <View
                  key={item.staffId}
                  style={[
                    styles.tableRow,
                    {
                      borderBottomColor: colors.border,
                      backgroundColor:
                        idx % 2 === 0 ? colors.card : colors.surface,
                      opacity: isLeft ? 0.72 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tableCell,
                      { flex: 0.4, minWidth: 40, color: colors.textMuted },
                    ]}
                  >
                    {idx + 1}
                  </Text>
                  <View
                    style={{
                      flex: 1.6,
                      minWidth: 140,
                      paddingVertical: 8,
                      paddingHorizontal: 4,
                    }}
                  >
                    <Text
                      style={{
                        color: colors.text,
                        fontWeight: "700",
                        fontSize: 13,
                      }}
                      numberOfLines={1}
                    >
                      {item.staffName}
                    </Text>
                    {item.phone && item.phone !== "03000000000" ? (
                      <Text
                        style={{ color: colors.textMuted, fontSize: 10 }}
                        numberOfLines={1}
                      >
                        {item.phone}
                      </Text>
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1.1,
                        minWidth: 110,
                        color: colors.text,
                      },
                    ]}
                  >
                    {item.joiningDate || "—"}
                  </Text>
                  <View
                    style={{
                      flex: 0.9,
                      minWidth: 90,
                      paddingVertical: 8,
                      paddingHorizontal: 4,
                    }}
                  >
                    <Text
                      style={{
                        color: isLeft ? colors.danger : colors.success,
                        fontWeight: "800",
                        fontSize: 11,
                      }}
                    >
                      {isLeft
                        ? tx("Left", "Chor gaya")
                        : tx("Active", "Active")}
                    </Text>
                    {isLeft && item.leavingDate ? (
                      <Text
                        style={{ color: colors.textMuted, fontSize: 10 }}
                        numberOfLines={1}
                      >
                        {item.leavingDate}
                      </Text>
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1.1,
                        minWidth: 110,
                        color: colors.text,
                        fontWeight: "600",
                      },
                    ]}
                  >
                    {fmtRs(salary)}
                  </Text>
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1,
                        minWidth: 100,
                        color: advances > 0 ? colors.danger : colors.text,
                      },
                    ]}
                  >
                    {advances > 0 ? `−${fmtRs(advances)}` : "—"}
                  </Text>
                  <Text
                    style={[
                      styles.tableCell,
                      { flex: 0.9, minWidth: 90, color: colors.text },
                    ]}
                  >
                    {leaveDays}
                  </Text>
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1.2,
                        minWidth: 120,
                        color: colors.primary,
                        fontWeight: "800",
                      },
                    ]}
                  >
                    {fmtRs(netPayable)}
                  </Text>
                  <View
                    style={{
                      flex: 2.6,
                      minWidth: 285,
                      flexDirection: "row",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 6,
                      paddingVertical: 6,
                      paddingHorizontal: 4,
                    }}
                  >
                    <TouchableOpacity
                      onPress={() => startEditLabour(item)}
                      style={[
                        styles.actionChip,
                        {
                          borderColor: colors.primary,
                          backgroundColor: colors.primary,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: "#FFFFFF",
                          fontSize: 11,
                          fontWeight: "700",
                        }}
                      >
                        {tx("Edit", "Edit")}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        setLeaveFor(null);
                        resetLabourForm();
                        setAdvanceFor(item);
                        scrollToForm();
                      }}
                      style={[
                        styles.actionChip,
                        {
                          borderColor: colors.primary,
                          backgroundColor: colors.surface,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: colors.primary,
                          fontSize: 11,
                          fontWeight: "700",
                        }}
                      >
                        {tx("Advance", "Peshgi")}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        setAdvanceFor(null);
                        resetLabourForm();
                        setLeaveFor(item);
                        scrollToForm();
                      }}
                      style={[
                        styles.actionChip,
                        {
                          borderColor: colors.border,
                          backgroundColor: colors.surface,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: colors.text,
                          fontSize: 11,
                          fontWeight: "700",
                        }}
                      >
                        {tx("Leave", "Chutti")}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleDeleteLabour(item)}
                      disabled={deletingStaffId === String(item.staffId)}
                      style={[
                        styles.actionChip,
                        {
                          borderColor: colors.danger,
                          backgroundColor: colors.danger,
                          opacity:
                            deletingStaffId === String(item.staffId)
                              ? 0.55
                              : 1,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: "#FFFFFF",
                          fontSize: 11,
                          fontWeight: "700",
                        }}
                      >
                        {tx("Delete", "Delete")}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}

            {/* Totals row */}
            {(() => {
              const totals = wageSummaries.reduce(
                (acc, item) => {
                  // Left labour not counted in monthly totals
                  if (
                    item.status === "inactive" ||
                    Boolean(item.leavingDate)
                  ) {
                    return acc;
                  }
                  const m = labourRowMath(item);
                  acc.salary += m.salary;
                  acc.advances += m.advances;
                  acc.netPayable += m.netPayable;
                  return acc;
                },
                { salary: 0, advances: 0, netPayable: 0 },
              );
              return (
                <View
                  style={[
                    styles.tableRow,
                    {
                      borderBottomWidth: 0,
                      backgroundColor: colors.surface,
                      borderTopWidth: 2,
                      borderTopColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tableCell,
                      { flex: 0.4, minWidth: 40, color: colors.textMuted },
                    ]}
                  >
                    {" "}
                  </Text>
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1.6,
                        minWidth: 140,
                        color: colors.text,
                        fontWeight: "800",
                      },
                    ]}
                  >
                    {tx("Total", "Kul")}
                  </Text>
                  <Text
                    style={[styles.tableCell, { flex: 1.1, minWidth: 110 }]}
                  >
                    {" "}
                  </Text>
                  <Text
                    style={[styles.tableCell, { flex: 0.9, minWidth: 90 }]}
                  >
                    {" "}
                  </Text>
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1.1,
                        minWidth: 110,
                        color: colors.text,
                        fontWeight: "800",
                      },
                    ]}
                  >
                    {fmtRs(totals.salary)}
                  </Text>
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1,
                        minWidth: 100,
                        color: colors.danger,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    {totals.advances > 0 ? `−${fmtRs(totals.advances)}` : "—"}
                  </Text>
                  <Text style={[styles.tableCell, { flex: 0.9, minWidth: 90 }]}>
                    {" "}
                  </Text>
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1.2,
                        minWidth: 120,
                        color: colors.primary,
                        fontWeight: "900",
                      },
                    ]}
                  >
                    {fmtRs(totals.netPayable)}
                  </Text>
                  <View style={{ flex: 2.6, minWidth: 285 }} />
                </View>
              );
            })()}
          </View>
        </ScrollView>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingBottom: 40 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    minHeight: 44,
  },
  tableCell: {
    fontSize: 12,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  actionChip: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
});
