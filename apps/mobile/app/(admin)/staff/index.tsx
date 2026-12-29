import { Ionicons } from "@expo/vector-icons";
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
import { apiFetch, getCachedApiData, beginPullRefresh } from "../../../src/api/client";
import { useTranslation } from "react-i18next";
import { showDialog } from "../../../src/components/ui/AppDialog";
import { LoadMoreFooter, useVisibleCount } from "../../../src/components/LoadMore";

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

// Display only: every money value comes from the backend wages row
// (shared salaryLedger formula on the server). No salary arithmetic
// on the frontend — a missing backend field shows 0 until the fresh
// server row loads, it is never recomputed here.
function labourRowDisplay(item: any) {
  return {
    salary: Math.round(Number(item.salary) || 0),
    previousCarry: Math.round(Number(item.previousCarry) || 0),
    advance: Math.round(
      Number(item.advance ?? item.advancesDeducted) || 0,
    ),
    netPayable: Math.round(Number(item.netPayable) || 0),
    previousUnpaid: Math.round(Number(item.previousUnpaid) || 0),
    totalOwed: Math.round(
      Number(
        item.totalOwed ??
          (Number(item.netPayable) || 0) +
            (Number(item.previousUnpaid) || 0),
      ) || 0,
    ),
    paid: Math.round(Number(item.paid) || 0),
    balanceDue: Math.round(
      Number(item.balanceDue ?? item.netPayable) || 0,
    ),
    carryNext: Math.round(Number(item.carryNext) || 0),
  };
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
  const [salaryEffectiveMonth, setSalaryEffectiveMonth] = useState(
    new Date().toISOString().substring(0, 7),
  );
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [pickerYear, setPickerYear] = useState(
    new Date().getFullYear(),
  );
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
    setSalaryEffectiveMonth(new Date().toISOString().substring(0, 7));
    setShowMonthPicker(false);
    setJoiningDate(todayYmd());
    setHasLeft(false);
    setLeavingDate(todayYmd());
  };

  const startEditLabour = (item: any) => {
    // Edit form edits the stored monthly rate, not this month's
    // salary (which is 0 after the leaving month).
    const salary = Math.round(Number(item.monthlySalary) || 0);
    setAdvanceFor(null);
    setPayFor(null);
    setLeaveFor(null);
    setEditingStaffId(String(item.staffId || ""));
    setName(String(item.staffName || ""));
    setPhone(
      item.phone && item.phone !== "03000000000" ? String(item.phone) : "",
    );
    setJoiningDate(item.joiningDate || todayYmd());
    setMonthlySalary(salary > 0 ? String(Math.round(salary)) : "");
    setPickerYear(new Date().getFullYear());
    setShowMonthPicker(false);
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

  const [payFor, setPayFor] = useState<any | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(todayYmd());
  const [payNote, setPayNote] = useState("");
  const [savingPay, setSavingPay] = useState(false);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(
    null,
  );

  // Leave state kept for the commented-out leave UI below.
  const [leaveFor, setLeaveFor] = useState<any | null>(null);
  const [leaveDate, setLeaveDate] = useState(todayYmd());
  const [savingLeave, setSavingLeave] = useState(false);

  const [historyFor, setHistoryFor] = useState<any | null>(null);
  const [historyData, setHistoryData] = useState<any | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const historySeq = useRef(0);
  const advancesPage = useVisibleCount([historyFor]);
  const paymentsPage = useVisibleCount([historyFor]);

  const openHistory = async (item: any) => {
    const staffId = String(item.staffId || "");
    if (!staffId) return;
    const seq = ++historySeq.current;
    setHistoryFor(item);
    setHistoryData(null);
    setHistoryError("");
    setHistoryLoading(true);
    try {
      const res: any = await apiFetch(
        `/api/staff/${encodeURIComponent(staffId)}/history?month=${month}`,
        { forceRefresh: true },
      );
      if (historySeq.current !== seq) return;
      if (!res?.success || !res.data) {
        throw new Error(
          res?.error || tx("History load failed", "History load nahi hui"),
        );
      }
      setHistoryData(res.data);
    } catch (e: any) {
      if (historySeq.current !== seq) return;
      setHistoryError(e?.message || tx("History load failed", "History load nahi hui"));
    } finally {
      if (historySeq.current === seq) setHistoryLoading(false);
    }
  };

  // forceRefresh bypasses the 3-min GET cache. Without it, loadData() after a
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
        // Money fields (salary/previousCarry/advance/netPayable/
        // carryNext/monthlySalary) come from /wages only — merging
        // /staff must never overwrite them with a frontend figure.
        return {
          ...w,
          joiningDate: w.joiningDate || s.joiningDate || "",
          leavingDate: w.leavingDate || s.leavingDate || "",
          status: w.status || s.status || "active",
          phone: w.phone || s.phone,
          userId: w.userId || s.userId || null,
        };
      });
      // Labour present in /staff but missing from /wages: show the
      // row with zero money fields until the backend wages row
      // loads — never invent net = salary on the frontend.
      for (const s of staffList) {
        const id = String(s._id || s.id);
        if (merged.some((w) => String(w.staffId) === id)) continue;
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
          monthlySalary: Math.round(Number(s.monthlySalary) || 0),
          salary: 0,
          previousCarry: 0,
          advance: 0,
          netPayable: 0,
          carryNext: 0,
          advancesDeducted: 0,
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
    // Cache-first on visit/month change; pull-refresh and after-save force.
    loadData(false);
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
        salaryEffectiveMonth,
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
              // Money fields stay 0 until loadData(true) below
              // returns the backend row (no frontend formula).
              salary: 0,
              previousCarry: 0,
              advance: 0,
              netPayable: 0,
              carryNext: 0,
              advancesDeducted: 0,
              advances: [],
            },
          ];
        });
        resetLabourForm();
        await loadData(true);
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
    // No optimistic money patch: net/carry are backend-derived, so
    // the row updates from loadData(true) after the POST succeeds.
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
      showDialog("Error", e.message);
    } finally {
      setSavingAdvance(false);
    }
  };

  const openPaySalary = (item: any) => {
    setAdvanceFor(null);
    setLeaveFor(null);
    resetLabourForm();
    setPayFor(item);
    // Prefill remaining balance; admin can type a smaller amount
    // for a partial payment, baqi balance reh jayega.
    const due = labourRowDisplay(item).balanceDue;
    setPayAmount(due > 0 ? String(due) : "");
    setPayDate(todayYmd());
    setPayNote("");
    scrollToForm();
  };

  const handlePaySalary = async () => {
    const amount = parseFloat(payAmount);
    if (!payFor || !(amount > 0) || !payDate) {
      showDialog(
        tx("Required", "Zaroori"),
        tx("Enter amount and date.", "Raqam aur date likho."),
      );
      return;
    }
    if (savingPay) return;
    const staffId = String(payFor.staffId);
    setSavingPay(true);
    setPayFor(null);
    setPayAmount("");
    setPayNote("");
    setPayDate(todayYmd());
    try {
      const res = await apiFetch("/api/staff/salary-payments", {
        method: "POST",
        body: JSON.stringify({
          staffId,
          date: payDate,
          month,
          amount,
          note: payNote.trim(),
        }),
      });
      if (res.success) {
        showToast({
          type: "success",
          title: tx("Salary paid", "Salary de di"),
          message: `Rs ${amount.toLocaleString()}`,
        });
        loadData(true);
        if (historyFor && String(historyFor.staffId) === staffId) {
          openHistory(historyFor);
        }
      } else {
        throw new Error(res.error || "Failed");
      }
    } catch (e: any) {
      showDialog("Error", e.message);
    } finally {
      setSavingPay(false);
    }
  };

  const handleDeletePayment = (payment: any) => {
    const id = String(payment?.id || "");
    if (!id || deletingPaymentId) return;
    showDialog(
      tx("Delete payment?", "Payment delete karoon?"),
      tx(
        `Rs ${fmtRs(payment.amount)} on ${payment.date} will be removed and balance will be recalculated.`,
        `${payment.date} ki Rs ${fmtRs(payment.amount)} payment hat jayegi aur balance dobara hisab hoga.`,
      ),
      [
        { text: tx("Cancel", "Cancel"), style: "cancel" },
        {
          text: tx("Delete", "Delete"),
          style: "destructive",
          onPress: async () => {
            setDeletingPaymentId(id);
            try {
              const res = await apiFetch(
                `/api/staff/salary-payments/${id}`,
                { method: "DELETE" },
              );
              if (!res.success) throw new Error(res.error || "Failed");
              showToast({
                type: "success",
                title: tx("Payment deleted", "Payment delete ho gayi"),
              });
              loadData(true);
              if (historyFor) openHistory(historyFor);
            } catch (e: any) {
              showDialog("Error", e?.message || "");
            } finally {
              setDeletingPaymentId(null);
            }
          },
        },
      ],
    );
  };

  // Leave/attendance commented out (not deleted): no attendance
  // API call from the UI, salary does not use attendance. Backend
  // attendance table + /api/staff/attendance route remain as-is.
  /*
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
  */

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
                  beginPullRefresh(); // pull = server-fresh, bypass 3-min cache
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
          `Month ${monthLabel(month)} — salary, previous carry, advances, balance due, carry next`,
          `Mahina ${monthLabel(month)} — salary, pichla carry, peshgi, baqi, agla carry`,
        )}
      </Text>

      {!showAdd && !advanceFor && !payFor && !leaveFor && !historyFor ? (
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
            {editingStaffId ? (
              <View style={{ marginBottom: 12 }}>
                <Text
                  style={{
                    color: colors.textMuted,
                    fontSize: 13,
                    fontWeight: "700",
                    marginBottom: 6,
                  }}
                >
                  {tx(
                    "New salary effective month",
                    "Nayi salary kis month se",
                  )}
                </Text>
                <TouchableOpacity
                  onPress={() => setShowMonthPicker((v) => !v)}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 10,
                    padding: 14,
                    backgroundColor: colors.surface,
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      color: colors.text,
                      fontWeight: "700",
                      fontSize: 15,
                    }}
                  >
                    {monthLabel(salaryEffectiveMonth)} (
                    {salaryEffectiveMonth})
                  </Text>
                  <Text style={{ color: colors.primary, fontWeight: "800" }}>
                    {tx("Select", "Chuno")}
                  </Text>
                </TouchableOpacity>
                {showMonthPicker ? (
                  <View
                    style={{
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 10,
                      padding: 12,
                      marginTop: 8,
                      backgroundColor: colors.card,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 10,
                      }}
                    >
                      <TouchableOpacity
                        onPress={() => setPickerYear((y) => y - 1)}
                        style={{ padding: 8 }}
                      >
                        <Text
                          style={{
                            color: colors.primary,
                            fontWeight: "900",
                            fontSize: 16,
                          }}
                        >
                          ‹
                        </Text>
                      </TouchableOpacity>
                      <Text
                        style={{
                          color: colors.text,
                          fontWeight: "900",
                          fontSize: 16,
                        }}
                      >
                        {pickerYear}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setPickerYear((y) => y + 1)}
                        style={{ padding: 8 }}
                      >
                        <Text
                          style={{
                            color: colors.primary,
                            fontWeight: "900",
                            fontSize: 16,
                          }}
                        >
                          ›
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <View
                      style={{
                        flexDirection: "row",
                        flexWrap: "wrap",
                        gap: 8,
                      }}
                    >
                      {[
                        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
                        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
                      ].map((name, i) => {
                        const value = `${pickerYear}-${String(i + 1).padStart(2, "0")}`;
                        const selected = value === salaryEffectiveMonth;
                        return (
                          <TouchableOpacity
                            key={value}
                            onPress={() => {
                              setSalaryEffectiveMonth(value);
                              setShowMonthPicker(false);
                            }}
                            style={{
                              width: "22%",
                              paddingVertical: 10,
                              borderRadius: 8,
                              alignItems: "center",
                              backgroundColor: selected
                                ? colors.primary
                                : colors.surface,
                              borderWidth: 1,
                              borderColor: selected
                                ? colors.primary
                                : colors.border,
                            }}
                          >
                            <Text
                              style={{
                                color: selected ? "#fff" : colors.text,
                                fontWeight: "800",
                              }}
                            >
                              {name}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}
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
                      <Ionicons name="checkmark" size={14} color="#fff" />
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
          visible={Boolean(payFor)}
          title={`${tx("Pay Salary — ", "Salary do — ")}${payFor?.staffName || ""}`}
          onClose={() => setPayFor(null)}
        >
            {payFor
              ? (() => {
                  const d = labourRowDisplay(payFor);
                  // No repeated values: Net payable / Total dena lines
                  // removed (owner 2026-12-29). Zero lines stay hidden.
                  const lines = [
                    {
                      label: tx("Salary (this month)", "Salary (is mahine)"),
                      value: d.salary,
                      sign: "",
                      final: false,
                    },
                    ...(d.previousCarry > 0
                      ? [
                          {
                            label: tx("Previous carry", "Pichla carry"),
                            value: d.previousCarry,
                            sign: "−",
                            final: false,
                          },
                        ]
                      : []),
                    ...(d.advance > 0
                      ? [
                          {
                            label: tx("Advance", "Peshgi"),
                            value: d.advance,
                            sign: "−",
                            final: false,
                          },
                        ]
                      : []),
                    ...(d.previousUnpaid > 0
                      ? [
                          {
                            label: tx(
                              "Previous unpaid",
                              "Pichla baqi",
                            ),
                            value: d.previousUnpaid,
                            sign: "",
                            final: false,
                          },
                        ]
                      : []),
                    ...(d.paid > 0
                      ? [
                          {
                            label: tx("Paid this month", "Is mahine diya"),
                            value: d.paid,
                            sign: "−",
                            final: false,
                          },
                        ]
                      : []),
                    {
                      label: tx("Balance due", "Baqi balance"),
                      value: d.balanceDue,
                      sign: "",
                      final: true,
                    },
                  ];
                  return (
                    <View style={{ marginBottom: 12, gap: 4 }}>
                      {lines.map((line) => (
                        <View
                          key={line.label}
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            borderTopWidth: line.final
                              ? StyleSheet.hairlineWidth
                              : 0,
                            borderTopColor: colors.border,
                            paddingTop: line.final ? 6 : 0,
                          }}
                        >
                          <Text
                            style={{
                              color: line.final
                                ? colors.text
                                : colors.textMuted,
                              fontWeight: line.final ? "800" : "600",
                              fontSize: 13,
                            }}
                          >
                            {line.label}
                          </Text>
                          <Text
                            style={{
                              color: line.final
                                ? colors.primary
                                : colors.text,
                              fontWeight: "800",
                              fontSize: 13,
                            }}
                          >
                            {line.sign}Rs {fmtRs(line.value)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  );
                })()
              : null}
            <Input
              label={tx("Amount (PKR)", "Raqam (PKR)")}
              value={payAmount}
              onChangeText={setPayAmount}
              keyboardType="numeric"
            />
            <DatePickerField
              label={tx("Date", "Tareekh")}
              value={payDate}
              onChangeDate={setPayDate}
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
              value={payNote}
              onChangeText={setPayNote}
            />
            <View style={styles.row}>
              <Button
                title={tx("Cancel", "Cancel")}
                variant="outline"
                onPress={() => setPayFor(null)}
                style={{ flex: 1 }}
              />
              <Button
                title={tx("Save payment", "Payment save")}
                onPress={handlePaySalary}
                loading={savingPay}
                style={{ flex: 1 }}
              />
            </View>
        </FormModal>

        {/* Leave modal commented out (not deleted).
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
        */}

        <FormModal
          visible={Boolean(historyFor)}
          title={`${tx("History — ", "History — ")}${historyFor?.staffName || ""}`}
          onClose={() => setHistoryFor(null)}
        >
          <ScrollView style={{ maxHeight: 540 }} nestedScrollEnabled>
            {historyLoading ? (
              <Text
                style={{
                  color: colors.textMuted,
                  fontSize: 13,
                  paddingVertical: 24,
                  textAlign: "center",
                }}
              >
                {tx("Loading from server…", "Server se load ho raha hai…")}
              </Text>
            ) : historyError ? (
              <View style={{ paddingVertical: 16, gap: 10 }}>
                <Text style={{ color: colors.danger, fontSize: 13 }}>
                  {historyError}
                </Text>
                <Button
                  title={tx("Retry", "Dobara try karo")}
                  variant="outline"
                  onPress={() => historyFor && openHistory(historyFor)}
                />
              </View>
            ) : historyData ? (
              <View style={{ gap: 14, paddingBottom: 8 }}>
                <View style={{ gap: 4 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <Text
                      style={{
                        color: colors.text,
                        fontWeight: "800",
                        fontSize: 18,
                        flex: 1,
                      }}
                    >
                      {historyData.staff?.name || historyFor?.staffName || ""}
                    </Text>
                    <View
                      style={{
                        backgroundColor:
                          historyData.staff?.status === "inactive" ||
                          historyData.staff?.leavingDate
                            ? colors.surface
                            : colors.primary,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 3,
                      }}
                    >
                      <Text
                        style={{
                          color:
                            historyData.staff?.status === "inactive" ||
                            historyData.staff?.leavingDate
                              ? colors.textMuted
                              : "#fff",
                          fontWeight: "700",
                          fontSize: 11,
                        }}
                      >
                        {historyData.staff?.status === "inactive" ||
                        historyData.staff?.leavingDate
                          ? tx("Left", "Chor gaya")
                          : tx("Active", "Active")}
                      </Text>
                    </View>
                  </View>
                  {historyData.staff?.phone &&
                  historyData.staff.phone !== "03000000000" ? (
                    <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                      {historyData.staff.phone}
                    </Text>
                  ) : null}
                  {historyData.staff?.joiningDate ? (
                    <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                      {tx("Joined", "Join")}: {historyData.staff.joiningDate}
                    </Text>
                  ) : null}
                  <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                    {tx("Salary", "Salary")}: Rs{" "}
                    {fmtRs(historyData.summary?.salary)}
                  </Text>
                </View>

                <View
                  style={{
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 10,
                    padding: 12,
                    gap: 8,
                  }}
                >
                  <Text
                    style={{
                      color: colors.text,
                      fontWeight: "800",
                      fontSize: 14,
                    }}
                  >
                    {tx(
                      `This month (${monthLabel(month)})`,
                      `Is mahine (${monthLabel(month)})`,
                    )}
                  </Text>
                  {[
                    {
                      label: tx("Salary", "Salary"),
                      value: `Rs ${fmtRs(historyData.summary?.salary)}`,
                    },
                    {
                      label: tx("Previous carry", "Pichla carry"),
                      value: `−Rs ${fmtRs(historyData.summary?.previousCarry)}`,
                    },
                    {
                      label: tx("Advance", "Peshgi"),
                      value: `−Rs ${fmtRs(
                        historyData.summary?.advance ??
                          historyData.summary?.advances,
                      )}`,
                    },
                  ].map((row) => (
                    <View
                      key={row.label}
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                        {row.label}
                      </Text>
                      <Text
                        style={{
                          color: colors.text,
                          fontWeight: "700",
                          fontSize: 13,
                          textAlign: "right",
                        }}
                      >
                        {row.value}
                      </Text>
                    </View>
                  ))}
                  <View
                    style={{
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.border,
                      paddingTop: 8,
                      gap: 8,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <Text
                        style={{
                          color: colors.primary,
                          fontWeight: "800",
                          fontSize: 14,
                        }}
                      >
                        {tx("Net payable (this month)", "Is mahine ki baqi")}
                      </Text>
                      <Text
                        style={{
                          color: colors.primary,
                          fontWeight: "800",
                          fontSize: 15,
                          textAlign: "right",
                        }}
                      >
                        Rs {fmtRs(historyData.summary?.netPayable)}
                      </Text>
                    </View>
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                        {tx(
                          "Previous unpaid balance",
                          "Pichla baqi balance",
                        )}
                      </Text>
                      <Text
                        style={{
                          color: colors.text,
                          fontWeight: "700",
                          fontSize: 13,
                          textAlign: "right",
                        }}
                      >
                        Rs {fmtRs(historyData.summary?.previousUnpaid)}
                      </Text>
                    </View>
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <Text
                        style={{
                          color: colors.text,
                          fontWeight: "800",
                          fontSize: 14,
                        }}
                      >
                        {tx("Total dena", "Kul dena")}
                      </Text>
                      <Text
                        style={{
                          color: colors.text,
                          fontWeight: "800",
                          fontSize: 14,
                          textAlign: "right",
                        }}
                      >
                        Rs{" "}
                        {fmtRs(
                          historyData.summary?.totalOwed ??
                            (Number(historyData.summary?.netPayable) || 0) +
                              (Number(
                                historyData.summary?.previousUnpaid,
                              ) || 0),
                        )}
                      </Text>
                    </View>
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                        {tx("Carry next", "Agla carry")}
                      </Text>
                      <Text
                        style={{
                          color: colors.text,
                          fontWeight: "700",
                          fontSize: 13,
                          textAlign: "right",
                        }}
                      >
                        Rs {fmtRs(historyData.summary?.carryNext)}
                      </Text>
                    </View>
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                        {tx("Paid", "Diya gaya")}
                      </Text>
                      <Text
                        style={{
                          color: colors.success,
                          fontWeight: "700",
                          fontSize: 13,
                          textAlign: "right",
                        }}
                      >
                        Rs {fmtRs(historyData.summary?.paid)}
                      </Text>
                    </View>
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <Text
                        style={{
                          color: colors.text,
                          fontWeight: "800",
                          fontSize: 14,
                        }}
                      >
                        {tx("Balance due", "Baqi balance")}
                      </Text>
                      <Text
                        style={{
                          color: colors.primary,
                          fontWeight: "800",
                          fontSize: 15,
                          textAlign: "right",
                        }}
                      >
                        Rs {fmtRs(historyData.summary?.balanceDue)}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={{ gap: 6 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      gap: 12,
                    }}
                  >
                    <Text
                      style={{
                        color: colors.text,
                        fontWeight: "800",
                        fontSize: 14,
                      }}
                    >
                      {tx("Advances", "Peshgi")} (
                      {historyData.totals?.advanceCount ?? 0})
                    </Text>
                    <Text
                      style={{
                        color: colors.text,
                        fontWeight: "800",
                        fontSize: 13,
                        textAlign: "right",
                      }}
                    >
                      {tx("Total", "Kul")} Rs{" "}
                      {fmtRs(historyData.totals?.advancesAllTime)}
                    </Text>
                  </View>
                  {(historyData.advanceMonthSubtotals || []).map(
                    (m: any) => (
                      <Text
                        key={`adv-month-${m.month}`}
                        style={{ color: colors.textMuted, fontSize: 11 }}
                      >
                        {m.month}: Rs {fmtRs(m.total)} ({m.count})
                      </Text>
                    ),
                  )}
                  {(historyData.advances || []).length === 0 ? (
                    <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                      {tx(
                        "No advance entries yet.",
                        "Abhi koi peshgi entry nahi.",
                      )}
                    </Text>
                  ) : (
                    (historyData.advances || []).slice(0, advancesPage.visibleCount).map((a: any) => (
                      <View
                        key={a.id || `${a.date}-${a.amount}`}
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          gap: 8,
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: colors.border,
                          paddingVertical: 6,
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.text, fontSize: 12 }}>
                            {a.date}
                            {a.reason ? ` · ${a.reason}` : ""}
                          </Text>
                          <Text
                            style={{ color: colors.textMuted, fontSize: 11 }}
                          >
                            {tx("Running total", "Kul ab tak")}: Rs{" "}
                            {fmtRs(a.runningTotal)}
                          </Text>
                        </View>
                        <Text
                          style={{
                            color: colors.danger,
                            fontWeight: "700",
                            fontSize: 12,
                          }}
                        >
                          −Rs {fmtRs(a.amount)}
                        </Text>
                      </View>
                    ))
                  )}
                  <LoadMoreFooter shown={Math.min(advancesPage.visibleCount, (historyData.advances || []).length)} total={(historyData.advances || []).length} onLoadMore={advancesPage.loadMore} />
                </View>

                <View style={{ gap: 6 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      gap: 12,
                    }}
                  >
                    <Text
                      style={{
                        color: colors.text,
                        fontWeight: "800",
                        fontSize: 14,
                      }}
                    >
                      {tx("Salary payments", "Salary payments")} (
                      {historyData.totals?.paymentCount ?? 0})
                    </Text>
                    <Text
                      style={{
                        color: colors.text,
                        fontWeight: "800",
                        fontSize: 13,
                        textAlign: "right",
                      }}
                    >
                      {tx("Total", "Kul")} Rs{" "}
                      {fmtRs(historyData.totals?.paymentsAllTime)}
                    </Text>
                  </View>
                  {(historyData.payments || []).length === 0 ? (
                    <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                      {tx(
                        "No salary payments yet.",
                        "Abhi koi salary payment nahi.",
                      )}
                    </Text>
                  ) : (
                    (historyData.payments || []).slice(0, paymentsPage.visibleCount).map((pay: any) => (
                      <View
                        key={pay.id || `${pay.date}-${pay.amount}`}
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: colors.border,
                          paddingVertical: 6,
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.text, fontSize: 12 }}>
                            {pay.date}
                            {pay.note ? ` · ${pay.note}` : ""}
                          </Text>
                          <Text
                            style={{ color: colors.textMuted, fontSize: 11 }}
                          >
                            {tx("For month", "Mahina")}: {pay.month}
                          </Text>
                        </View>
                        <Text
                          style={{
                            color: colors.success,
                            fontWeight: "700",
                            fontSize: 12,
                          }}
                        >
                          Rs {fmtRs(pay.amount)}
                        </Text>
                        <TouchableOpacity
                          onPress={() => handleDeletePayment(pay)}
                          disabled={deletingPaymentId === String(pay.id)}
                          style={[
                            styles.actionChip,
                            {
                              borderColor: colors.danger,
                              backgroundColor: colors.surface,
                              opacity:
                                deletingPaymentId === String(pay.id)
                                  ? 0.55
                                  : 1,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: colors.danger,
                              fontSize: 11,
                              fontWeight: "700",
                            }}
                          >
                            {tx("Delete", "Delete")}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ))
                  )}
                  <LoadMoreFooter shown={Math.min(paymentsPage.visibleCount, (historyData.payments || []).length)} total={(historyData.payments || []).length} onLoadMore={paymentsPage.loadMore} />
                </View>

                {/* Leave history section commented out (not deleted); backend still returns leave data.
                <View style={{ gap: 6 }}>
                  <Text
                    style={{
                      color: colors.text,
                      fontWeight: "800",
                      fontSize: 13,
                    }}
                  >
                    {tx("Leave", "Chutti")} · {tx("Total", "Kul")}{" "}
                    {historyData.totals?.leaveDaysAllTime ?? 0}{" "}
                    {tx("days", "din")}
                  </Text>
                  {(historyData.leaveMonthSubtotals || []).map((m: any) => (
                    <Text
                      key={`leave-month-${m.month}`}
                      style={{ color: colors.textMuted, fontSize: 11 }}
                    >
                      {m.month}: {m.total} {tx("days", "din")}
                    </Text>
                  ))}
                  {(historyData.leave || []).length === 0 ? (
                    <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                      {tx("No leave entries yet.", "Abhi koi chutti entry nahi.")}
                    </Text>
                  ) : (
                    (historyData.leave || []).map((l: any) => (
                      <View
                        key={l.id || `${l.fromDate}-${l.status}`}
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          gap: 8,
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: colors.border,
                          paddingVertical: 6,
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.text, fontSize: 12 }}>
                            {l.fromDate === l.toDate
                              ? l.fromDate
                              : `${l.fromDate} to ${l.toDate}`}
                            {l.reason ? ` · ${l.reason}` : ""}
                          </Text>
                          <Text
                            style={{ color: colors.textMuted, fontSize: 11 }}
                          >
                            {l.status === "absent"
                              ? tx("Absent", "Ghair hazir")
                              : tx("Leave", "Chutti")}
                          </Text>
                        </View>
                        <Text
                          style={{
                            color: colors.text,
                            fontWeight: "700",
                            fontSize: 12,
                          }}
                        >
                          {l.days} {tx("days", "din")}
                        </Text>
                      </View>
                    ))
                  )}
                </View>
                */}

                <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                  {tx(
                    "Balance due = net payable − paid. Unpaid balance carries to next month; overpayment is deducted next month like advance.",
                    "Baqi balance = net payable − diya gaya. Na diya gaya balance aglay mahine mein jayega; zyada diya gaya peshgi ki tarah aglay mahine katay ga.",
                  )}
                </Text>
              </View>
            ) : null}
          </ScrollView>
          <View style={styles.row}>
            <Button
              title={tx("Close", "Band karo")}
              variant="outline"
              onPress={() => setHistoryFor(null)}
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
                {
                  label: tx("Previous carry", "Pichla carry"),
                  flex: 1.1,
                  minWidth: 110,
                },
                { label: tx("Advance", "Peshgi"), flex: 1, minWidth: 100 },
                {
                  label: tx("Net payable", "Baqi milni"),
                  flex: 1.2,
                  minWidth: 120,
                },
                {
                  label: tx("Previous unpaid", "Pichla baqi"),
                  flex: 1.2,
                  minWidth: 120,
                },
                { label: tx("Paid", "Diya gaya"), flex: 1, minWidth: 100 },
                {
                  label: tx("Balance due", "Baqi balance"),
                  flex: 1.2,
                  minWidth: 120,
                },
                {
                  label: tx("Carry next", "Agla carry"),
                  flex: 1.1,
                  minWidth: 110,
                },
                { label: tx("Actions", "Actions"), flex: 3.8, minWidth: 440 },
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
              const {
                salary,
                previousCarry,
                advance,
                netPayable,
                previousUnpaid,
                paid,
                balanceDue,
                carryNext,
              } = labourRowDisplay(item);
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
                        flex: 1.1,
                        minWidth: 110,
                        color:
                          previousCarry > 0 ? colors.danger : colors.text,
                      },
                    ]}
                  >
                    {previousCarry > 0 ? `−${fmtRs(previousCarry)}` : "—"}
                  </Text>
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1,
                        minWidth: 100,
                        color: advance > 0 ? colors.danger : colors.text,
                      },
                    ]}
                  >
                    {advance > 0 ? `−${fmtRs(advance)}` : "—"}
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
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1.2,
                        minWidth: 120,
                        color:
                          previousUnpaid > 0 ? colors.danger : colors.text,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    {previousUnpaid > 0 ? fmtRs(previousUnpaid) : "—"}
                  </Text>
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1,
                        minWidth: 100,
                        color: paid > 0 ? colors.success : colors.text,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    {paid > 0 ? fmtRs(paid) : "—"}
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
                    {fmtRs(balanceDue)}
                  </Text>
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1.1,
                        minWidth: 110,
                        color: carryNext > 0 ? colors.danger : colors.text,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    {carryNext > 0 ? fmtRs(carryNext) : "—"}
                  </Text>
                  <View
                    style={{
                      flex: 3.8,
                      minWidth: 440,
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
                      onPress={() => openPaySalary(item)}
                      style={[
                        styles.actionChip,
                        {
                          borderColor: colors.success,
                          backgroundColor: colors.success,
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
                        {tx("Pay Salary", "Salary do")}
                      </Text>
                    </TouchableOpacity>
                    {/* Leave button commented out (not deleted).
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
                    */}
                    <TouchableOpacity
                      onPress={() => openHistory(item)}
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
                        {tx("History", "History")}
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
              // Totals are plain sums of backend fields (no frontend
              // salary formula). Left labour is listed and totalled
              // on its OWN line, separate from active labour, so the
              // final carryNext receivable is visible but not mixed
              // into the active wage bill.
              const sumRows = (rows: any[]) =>
                rows.reduce(
                  (acc, item) => {
                    const m = labourRowDisplay(item);
                    acc.salary += m.salary;
                    acc.previousCarry += m.previousCarry;
                    acc.advance += m.advance;
                    acc.netPayable += m.netPayable;
                    acc.previousUnpaid += m.previousUnpaid;
                    acc.paid += m.paid;
                    acc.balanceDue += m.balanceDue;
                    acc.carryNext += m.carryNext;
                    return acc;
                  },
                  {
                    salary: 0,
                    previousCarry: 0,
                    advance: 0,
                    netPayable: 0,
                    previousUnpaid: 0,
                    paid: 0,
                    balanceDue: 0,
                    carryNext: 0,
                  },
                );
              const isLeftRow = (item: any) =>
                item.isLeft || item.status === "inactive" || Boolean(item.leavingDate);
              const leftRows = wageSummaries.filter(isLeftRow);
              const totalLines = [
                { label: tx("Total (active)", "Kul (active)"), totals: sumRows(wageSummaries.filter((r) => !isLeftRow(r))) },
                // Left-labour total only when left labour exists.
                ...(leftRows.length > 0
                  ? [{ label: tx("Total (left labour)", "Kul (left labour)"), totals: sumRows(leftRows) }]
                  : []),
              ];
              return totalLines.map(({ label, totals }) => (
                <View
                  key={label}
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
                    {label}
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
                        flex: 1.1,
                        minWidth: 110,
                        color: colors.danger,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    {totals.previousCarry > 0
                      ? `−${fmtRs(totals.previousCarry)}`
                      : "—"}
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
                    {totals.advance > 0 ? `−${fmtRs(totals.advance)}` : "—"}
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
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1.2,
                        minWidth: 120,
                        color: colors.danger,
                        fontWeight: "800",
                      },
                    ]}
                  >
                    {totals.previousUnpaid > 0
                      ? fmtRs(totals.previousUnpaid)
                      : "—"}
                  </Text>
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1,
                        minWidth: 100,
                        color: colors.success,
                        fontWeight: "800",
                      },
                    ]}
                  >
                    {totals.paid > 0 ? fmtRs(totals.paid) : "—"}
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
                    {fmtRs(totals.balanceDue)}
                  </Text>
                  <Text
                    style={[
                      styles.tableCell,
                      {
                        flex: 1.1,
                        minWidth: 110,
                        color: colors.danger,
                        fontWeight: "800",
                      },
                    ]}
                  >
                    {totals.carryNext > 0 ? fmtRs(totals.carryNext) : "—"}
                  </Text>
                  <View style={{ flex: 3.8, minWidth: 440 }} />
                </View>
              ));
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
