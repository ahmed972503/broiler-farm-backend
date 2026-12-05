import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StyleSheet,
  Modal,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../src/theme";
import {
  Button,
  Input,
  Card,
  showToast,
  LoadingScreen,
  DatePickerField,
  getTodayISO,
  addDaysToISO,
} from "../../../src/components/ui";
import { apiFetch } from "../../../src/api/client";
import { useTranslation } from "react-i18next";

function fmt(n: number) {
  const v = Number(n || 0);
  if (v < 0) return `(${Math.abs(v).toLocaleString("en-PK")})`;
  return v.toLocaleString("en-PK");
}

type EntryMode = "sale" | "payment";

/**
 * Excel-style Buyer Cash Khata:
 * - Sale / lifting row → Weight × Rate = Credit (جمع)
 * - Payment row → Debit (بنام), e.g. Paid Online
 */
export default function BuyerKhataSheetScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const [buyers, setBuyers] = useState<any[]>([]);
  const [flocks, setFlocks] = useState<any[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [khata, setKhata] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [showNewBuyer, setShowNewBuyer] = useState(false);
  const [newBuyerName, setNewBuyerName] = useState("");
  const [entryMode, setEntryMode] = useState<EntryMode>("sale");
  const [showFlockPicker, setShowFlockPicker] = useState(false);

  const [entryDate, setEntryDate] = useState(getTodayISO());
  const [batchId, setBatchId] = useState("");
  const [weight, setWeight] = useState("");
  const [rate, setRate] = useState("");
  const [saleNotes, setSaleNotes] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payNotes, setPayNotes] = useState("Paid Online");
  const [editingRow, setEditingRow] = useState<{
    id: string;
    kind: EntryMode;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  const selectedFlock = flocks.find((f) => f.batchId === batchId);
  const creditPreview = useMemo(() => {
    const w = Number(weight) || 0;
    const r = Number(rate) || 0;
    return w > 0 && r > 0 ? w * r : 0;
  }, [weight, rate]);

  const loadBuyers = async () => {
    try {
      const res = await apiFetch("/api/sheets/buyers", {
        forceRefresh: true,
        skipCache: true,
      });
      if (res.success) setBuyers(res.data || []);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadFlocks = async () => {
    try {
      const res = await apiFetch("/api/sheets/flocks", { forceRefresh: true });
      if (res.success) {
        const list = (res.data || []).map((f: any) => ({
          ...f,
          shedId:
            (typeof f.shedId === "string" && f.shedId) ||
            f.shedId?.id ||
            f.shedId?._id ||
            "",
        }));
        setFlocks(list);
        setBatchId((prev) => {
          if (prev && list.some((f: any) => f.batchId === prev)) return prev;
          const active = list.find((f: any) => f.status === "active");
          return active?.batchId || list[0]?.batchId || "";
        });
      }
    } catch (e) {
      console.warn(e);
    }
  };

  const loadKhata = async (name: string) => {
    try {
      const res = await apiFetch(
        `/api/sheets/buyer-khata/${encodeURIComponent(name)}`,
        { forceRefresh: true, skipCache: true },
      );
      if (res.success) setKhata(res.data);
    } catch (e) {
      console.warn(e);
    }
  };

  useEffect(() => {
    loadBuyers();
    loadFlocks();
  }, []);

  const openBuyer = async (name: string) => {
    setSelected(name);
    setShowNewBuyer(false);
    setKhata(null);
    setEditingRow(null);
    setEntryMode("sale");
    await loadKhata(name);
  };

  const startNewBuyer = () => {
    setShowNewBuyer(true);
    setSelected(null);
    setKhata(null);
    setEditingRow(null);
    setEntryMode("sale");
  };

  const activeBuyerName = (
    selected ||
    newBuyerName.trim() ||
    ""
  ).trim();

  const resetSaleFields = () => {
    setWeight("");
    setRate("");
    setSaleNotes("");
  };

  const cancelEdit = () => {
    setEditingRow(null);
    setEntryDate(getTodayISO());
    resetSaleFields();
    setPayAmount("");
    setPayNotes("Paid Online");
  };

  const startEditRow = (r: any) => {
    setEditingRow({ id: r.id, kind: r.kind });
    setEntryMode(r.kind);
    setEntryDate(r.date || getTodayISO());
    setShowFlockPicker(false);
    if (r.kind === "sale") {
      if (r.batchId) setBatchId(r.batchId);
      setWeight(r.weight != null ? String(r.weight) : "");
      setRate(r.rate != null ? String(r.rate) : "");
      setSaleNotes(
        r.description && r.description !== "Lifting / Sale"
          ? r.description
          : "",
      );
    } else {
      setPayAmount(r.debit != null ? String(r.debit) : "");
      setPayNotes(r.description || "Paid Online");
    }
  };

  const confirmDeleteRow = (r: any) => {
    setDeleteTarget(r);
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    const r = deleteTarget;
    const prevKhata = khata;

    // Optimistic instant UI update (0ms)
    if (editingRow?.id === r.id) cancelEdit();
    setDeleteTarget(null);
    if (khata?.rows) {
      const remaining = khata.rows.filter((row: any) => row.id !== r.id);
      let bal = Number(khata.openingBalance) || 0;
      const recalculated = remaining.map((row: any) => {
        bal =
          Math.round(
            (bal + (Number(row.debit) || 0) - (Number(row.credit) || 0)) * 100,
          ) / 100;
        return { ...row, balance: bal };
      });
      setKhata({
        ...khata,
        rows: recalculated,
        closingBalance:
          recalculated.length > 0
            ? recalculated[recalculated.length - 1].balance
            : Number(khata.openingBalance) || 0,
      });
    }

    const endpoint =
      r.kind === "sale"
        ? `/api/sales/${encodeURIComponent(r.id)}`
        : `/api/sales/payment/${encodeURIComponent(r.id)}`;
    const res = await apiFetch(endpoint, { method: "DELETE" });
    if (res.success) {
      showToast({
        type: "success",
        title: tx("Row deleted", "Row delete ho gayi"),
      });
      Promise.all([
        selected ? loadKhata(selected) : Promise.resolve(),
        loadBuyers(),
      ]).catch(() => {});
    } else {
      setKhata(prevKhata);
      showToast({ type: "error", title: res.error || "Delete failed" });
    }
  };

  const resolveShedId = async (flock: any, bid: string): Promise<string> => {
    const fromList =
      (typeof flock?.shedId === "string" && flock.shedId) ||
      flock?.shedId?.id ||
      flock?.shedId?._id ||
      "";
    if (fromList) return String(fromList);

    try {
      const res = await apiFetch(`/api/batches/${encodeURIComponent(bid)}`, {
        forceRefresh: true,
      });
      const raw = res?.data?.shedId;
      if (typeof raw === "string" && raw) return raw;
      if (raw?.id) return String(raw.id);
      if (raw?._id) return String(raw._id);
    } catch (e) {
      console.warn(e);
    }
    return "";
  };

  const addSaleRow = async () => {
    const name = activeBuyerName;
    if (!name || name.length < 2) {
      showToast({
        type: "error",
        title: tx("Buyer name likho", "Buyer ka naam likho"),
      });
      return;
    }
    if (!batchId) {
      showToast({
        type: "error",
        title: tx("Flock select karo", "Flock chunein"),
      });
      return;
    }
    const w = Number(weight);
    const r = Number(rate);
    if (!w || w <= 0 || !r || r <= 0) {
      showToast({
        type: "error",
        title: tx("Weight + Rate likho", "Weight aur Rate darj karo"),
      });
      return;
    }

    setSubmitting(true);
    try {
      const flock =
        selectedFlock || flocks.find((f) => f.batchId === batchId) || null;
      const shedId = await resolveShedId(flock, batchId);
      if (!shedId) {
        showToast({
          type: "error",
          title: tx(
            "Is flock ki shed nahi mili — dubara flock select karo",
            "Shed missing — flock dubara chunein",
          ),
        });
        return;
      }

      const avgGuess = 2.0; // birds count helper — avg weight not on Excel sheet
      const isEdit = editingRow?.kind === "sale";
      const res = await apiFetch(
        isEdit
          ? `/api/sales/${encodeURIComponent(editingRow!.id)}`
          : "/api/sales",
        {
          method: isEdit ? "PUT" : "POST",
          body: JSON.stringify({
            batchId,
            shedId,
            buyerName: name,
            date: entryDate,
            totalLiveWeightKg: w,
            averageWeightKg: avgGuess,
            ratePerKg: r,
            ...(isEdit ? {} : { amountPaid: 0, paymentStatus: "pending" }),
            notes: saleNotes || "",
          }),
        },
      );
      if (res.success) {
        resetSaleFields();
        setEditingRow(null);
        showToast({
          type: "success",
          title: isEdit
            ? tx("Sale updated", "Sale update ho gayi")
            : tx("Sale / جمع saved", "جمع row save ho gayi"),
        });
        setSelected(name);
        setShowNewBuyer(false);
        setNewBuyerName("");
        await loadKhata(name);
        await loadBuyers();
      } else {
        showToast({ type: "error", title: res.error || "Failed" });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const addPayment = async () => {
    const name = activeBuyerName;
    if (!name || name.length < 2) {
      showToast({
        type: "error",
        title: tx("Buyer name likho", "Buyer ka naam likho"),
      });
      return;
    }
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      showToast({ type: "error", title: "Amount required" });
      return;
    }
    setSubmitting(true);
    try {
      const isEdit = editingRow?.kind === "payment";
      const res = await apiFetch(
        isEdit
          ? `/api/sales/payment/${encodeURIComponent(editingRow!.id)}`
          : "/api/sales/payment",
        {
          method: isEdit ? "PUT" : "POST",
          body: JSON.stringify({
            buyerName: name,
            date: entryDate,
            amount: amt,
            paymentMethod: "bank_transfer",
            notes: payNotes || "Paid Online",
          }),
        },
      );
      if (res.success) {
        setPayAmount("");
        setEditingRow(null);
        showToast({
          type: "success",
          title: isEdit
            ? tx("Payment updated", "Payment update ho gayi")
            : tx("Payment / بنام saved", "بنام row save ho gayi"),
        });
        setSelected(name);
        setShowNewBuyer(false);
        setNewBuyerName("");
        await loadKhata(name);
        await loadBuyers();
      } else showToast({ type: "error", title: res.error || "Failed" });
    } finally {
      setSubmitting(false);
    }
  };

  /* ---- UNIFIED SINGLE FORM (commented out per user request) ----
  const saveUnifiedRow = async () => {
    if (editingRow?.kind === "sale") {
      await addSaleRow();
      return;
    }
    if (editingRow?.kind === "payment") {
      await addPayment();
      return;
    }

    const name = activeBuyerName;
    if (!name || name.length < 2) {
      showToast({
        type: "error",
        title: tx("Buyer name likho", "Buyer ka naam likho"),
      });
      return;
    }

    const w = Number(weight) || 0;
    const r = Number(rate) || 0;
    const amt = Number(payAmount) || 0;
    const hasSale = w > 0 || r > 0;
    const hasPay = amt > 0;

    if (!hasSale && !hasPay) {
      showToast({
        type: "error",
        title: tx(
          "Weight + Rate ya Debit (Payment) likho",
          "Weight + Rate ya Debit (Payment) darj karo",
        ),
      });
      return;
    }

    if (hasSale && (w <= 0 || r <= 0)) {
      showToast({
        type: "error",
        title: tx("Weight aur Rate dono likho", "Weight aur Rate dono darj karo"),
      });
      return;
    }

    if (hasSale && !batchId) {
      showToast({
        type: "error",
        title: tx("Flock select karo", "Flock chunein"),
      });
      return;
    }

    setSubmitting(true);
    try {
      if (hasSale) {
        const flock =
          selectedFlock || flocks.find((f) => f.batchId === batchId) || null;
        const shedId = await resolveShedId(flock, batchId);
        if (!shedId) {
          showToast({
            type: "error",
            title: tx(
              "Is flock ki shed nahi mili — dubara flock select karo",
              "Shed missing — flock dubara chunein",
            ),
          });
          return;
        }
        const res = await apiFetch("/api/sales", {
          method: "POST",
          body: JSON.stringify({
            batchId,
            shedId,
            buyerName: name,
            date: entryDate,
            totalLiveWeightKg: w,
            averageWeightKg: 2.0,
            ratePerKg: r,
            amountPaid: 0,
            paymentStatus: "pending",
            notes: saleNotes.trim() || undefined,
          }),
        });
        if (!res.success) {
          showToast({ type: "error", title: res.error || "Sale save failed" });
          return;
        }
      }

      if (hasPay) {
        const res = await apiFetch("/api/sales/payment", {
          method: "POST",
          body: JSON.stringify({
            buyerName: name,
            date: entryDate,
            amount: amt,
            paymentMethod: "bank_transfer",
            notes: saleNotes.trim() || "Paid Online",
          }),
        });
        if (!res.success) {
          showToast({
            type: "error",
            title: res.error || "Payment save failed",
          });
          return;
        }
      }

      resetSaleFields();
      setPayAmount("");
      setPayNotes("");
      showToast({
        type: "success",
        title: tx("Row save ho gayi", "Row save ho gayi"),
      });
      setSelected(name);
      setShowNewBuyer(false);
      setNewBuyerName("");
      await loadKhata(name);
      await loadBuyers();
    } finally {
      setSubmitting(false);
    }
  };
  ---- END UNIFIED SINGLE FORM ---- */

  if (loading) return <LoadingScreen />;

  const renderEntryForm = () => (
    <Card style={{ marginTop: spacing.base, padding: spacing.base }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 10,
        }}
      >
        <Text
          style={{
            color: colors.text,
            fontWeight: "800",
            fontSize: 15,
          }}
        >
          {editingRow
            ? tx("Row Edit Karein", "Row Edit Karein")
            : tx("Nayi row likho (Excel jaisi)", "Excel jaisi nayi row")}
        </Text>
        {editingRow ? (
          <TouchableOpacity onPress={cancelEdit}>
            <Text
              style={{ color: colors.danger, fontWeight: "700", fontSize: 13 }}
            >
              {tx("Cancel", "Cancel")}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
        <TouchableOpacity
          disabled={Boolean(editingRow)}
          onPress={() => setEntryMode("sale")}
          style={[
            styles.modeBtn,
            {
              flex: 1,
              opacity: editingRow && editingRow.kind !== "sale" ? 0.4 : 1,
              backgroundColor:
                entryMode === "sale" ? colors.primary : colors.surface,
              borderColor: colors.primary,
            },
          ]}
        >
          <Text
            style={{
              color: entryMode === "sale" ? "#fff" : colors.primary,
              fontWeight: "800",
              textAlign: "center",
            }}
          >
            {tx("جمع Sale (Wt×Rate)", "جمع · Weight × Rate")}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          disabled={Boolean(editingRow)}
          onPress={() => setEntryMode("payment")}
          style={[
            styles.modeBtn,
            {
              flex: 1,
              opacity: editingRow && editingRow.kind !== "payment" ? 0.4 : 1,
              backgroundColor:
                entryMode === "payment" ? "#D97706" : colors.surface,
              borderColor: "#D97706",
            },
          ]}
        >
          <Text
            style={{
              color: entryMode === "payment" ? "#fff" : "#D97706",
              fontWeight: "800",
              textAlign: "center",
            }}
          >
            {tx("بنام Payment", "بنام · Payment")}
          </Text>
        </TouchableOpacity>
      </View>

      <DatePickerField
        label={tx("Date", "Tareekh")}
        value={entryDate}
        onChangeDate={setEntryDate}
        quickPresets={[
          { label: tx("Today", "Aaj"), iso: getTodayISO() },
          {
            label: tx("Yesterday", "Kal"),
            iso: addDaysToISO(getTodayISO(), -1),
          },
        ]}
      />

      {entryMode === "sale" ? (
        <>
          <Text
            style={{
              fontSize: 13,
              fontWeight: "600",
              color: colors.text,
              marginBottom: 6,
            }}
          >
            {tx("Flock (lifting kis flock se)", "Flock select")}
          </Text>
          <TouchableOpacity
            onPress={() => setShowFlockPicker(!showFlockPicker)}
            style={{
              borderWidth: 1.5,
              borderColor: colors.border,
              borderRadius: borderRadius.md,
              padding: 12,
              backgroundColor: colors.surface,
              marginBottom: 10,
            }}
          >
            <Text style={{ color: colors.text, fontWeight: "600" }}>
              {selectedFlock?.label || tx("Flock chunein", "Choose flock")}
            </Text>
          </TouchableOpacity>
          {showFlockPicker ? (
            <View style={{ marginBottom: 10 }}>
              {flocks.map((f) => (
                <TouchableOpacity
                  key={f.batchId}
                  onPress={() => {
                    setBatchId(f.batchId);
                    setShowFlockPicker(false);
                  }}
                  style={{
                    paddingVertical: 10,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  }}
                >
                  <Text style={{ color: colors.text, fontWeight: "600" }}>
                    {f.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          <Input
            label={tx("Weight (kg)", "Weight (kg)")}
            value={weight}
            onChangeText={setWeight}
            keyboardType="numeric"
            placeholder="21485"
          />
          <Input
            label={tx("Rate (Rs / kg)", "Rate (Rs / kg)")}
            value={rate}
            onChangeText={setRate}
            keyboardType="numeric"
            placeholder="363"
          />
          <View
            style={{
              backgroundColor: colors.infoBg,
              borderRadius: borderRadius.md,
              padding: 10,
              marginBottom: 10,
            }}
          >
            <Text style={{ color: colors.info, fontWeight: "700" }}>
              {tx("Credit (جمع)", "Credit (جمع)")}: Rs. {fmt(creditPreview)}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
              Weight × Rate auto
            </Text>
          </View>
          <Input
            label={tx("Description (optional)", "Tafseel (optional)")}
            value={saleNotes}
            onChangeText={setSaleNotes}
            placeholder={tx("Lifting / lot note", "Lifting note")}
          />
          <Button
            title={
              editingRow?.kind === "sale"
                ? tx("Update جمع row", "جمع row Update")
                : tx("Save جمع row", "جمع row Save")
            }
            onPress={addSaleRow}
            loading={submitting}
          />
        </>
      ) : (
        <>
          <Input
            label={tx("Amount (Rs) — Debit / بنام", "Raqam (بنام)")}
            value={payAmount}
            onChangeText={setPayAmount}
            keyboardType="numeric"
            placeholder="5500000"
          />
          <Input
            label={tx("Description", "Tafseel")}
            value={payNotes}
            onChangeText={setPayNotes}
            placeholder="Paid Online"
          />
          <Button
            title={
              editingRow?.kind === "payment"
                ? tx("Update بنام row", "بنام row Update")
                : tx("Save بنام row", "بنام row Save")
            }
            onPress={addPayment}
            loading={submitting}
          />
        </>
      )}
    </Card>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.base, paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            Promise.all([
              selected ? loadKhata(selected) : Promise.resolve(),
              loadBuyers(),
              loadFlocks(),
            ]).finally(() => setRefreshing(false));
          }}
        />
      }
    >
      <Text
        style={{
          color: colors.text,
          fontWeight: typography.weights.bold,
          fontSize: typography.sizes.lg,
        }}
      >
        Buyer Cash Khata
      </Text>
      <Text
        style={{
          color: colors.textSecondary,
          fontSize: typography.sizes.sm,
          marginBottom: spacing.md,
          marginTop: 4,
        }}
      >
        {tx(
          "Excel sheet yahin: Weight×Rate = جمع, Payment = بنام, running Balance.",
          "Excel jaisi sheet: Weight×Rate = جمع, Payment = بنام, Balance.",
        )}
      </Text>

      {!selected && !showNewBuyer ? (
        <View>
          <Button
            title={tx("+ Naya buyer / pehli entry", "+ Naya buyer khata")}
            onPress={startNewBuyer}
            style={{ marginBottom: spacing.base }}
          />

          {buyers.length === 0 ? (
            <Text
              style={{
                color: colors.textMuted,
                textAlign: "center",
                marginTop: 8,
              }}
            >
              {tx(
                "Abhi koi buyer nahi — upar se naya buyer banao aur pehli row likho.",
                "Abhi buyer nahi — pehli entry se khata shuru karo.",
              )}
            </Text>
          ) : (
            buyers.map((b) => (
              <TouchableOpacity
                key={b.buyerName}
                onPress={() => openBuyer(b.buyerName)}
                style={{
                  backgroundColor: colors.card,
                  borderWidth: 1.5,
                  borderColor: colors.border,
                  borderRadius: borderRadius.md,
                  padding: spacing.base,
                  marginBottom: 10,
                }}
              >
                <Text
                  style={{
                    color: colors.text,
                    fontWeight: "700",
                    fontSize: 15,
                  }}
                >
                  {b.buyerName}
                </Text>
                <Text
                  style={{
                    color: colors.textSecondary,
                    fontSize: 12,
                    marginTop: 4,
                  }}
                >
                  Billed {fmt(b.totalBilled)} · Paid {fmt(b.totalPaid)} · Bal{" "}
                  {fmt(b.balance)}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </View>
      ) : null}

      {showNewBuyer && !selected ? (
        <View>
          <TouchableOpacity
            onPress={() => setShowNewBuyer(false)}
            style={{ marginBottom: 10 }}
          >
            <Text style={{ color: colors.primary, fontWeight: "700" }}>
              ← {tx("Back", "Wapas")}
            </Text>
          </TouchableOpacity>
          <Input
            label={tx("Buyer / Party name", "Buyer ka naam")}
            value={newBuyerName}
            onChangeText={setNewBuyerName}
            placeholder="Haji Aslam Chicken Trader"
          />
          {renderEntryForm()}
        </View>
      ) : null}

      {selected ? (
        <View>
          <TouchableOpacity
            onPress={() => {
              setSelected(null);
              setKhata(null);
            }}
            style={{ marginBottom: 10 }}
          >
            <Text style={{ color: colors.primary, fontWeight: "700" }}>
              ← {tx("All buyers", "Buyers")}
            </Text>
          </TouchableOpacity>
          <Text
            style={{
              color: colors.text,
              fontWeight: "800",
              fontSize: typography.sizes.md,
              marginBottom: 10,
            }}
          >
            {selected}
          </Text>

          {khata ? (
            <>
              <View
                style={{
                  backgroundColor: colors.primary,
                  borderRadius: borderRadius.md,
                  padding: spacing.base,
                  marginBottom: spacing.base,
                }}
              >
                <Text style={{ color: "#fff", fontSize: 12 }}>
                  Closing balance
                </Text>
                <Text
                  style={{
                    color: "#fff",
                    fontSize: typography.sizes.xl,
                    fontWeight: "800",
                  }}
                >
                  {fmt(khata.closingBalance)}
                </Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator
                contentContainerStyle={{ flexGrow: 1 }}
              >
                <View style={{ minWidth: 800, width: "100%" }}>
                  <View
                    style={[styles.row, { borderBottomColor: colors.border }]}
                  >
                    {[
                      { label: "Date", flex: 1, minWidth: 95 },
                      { label: "Desc", flex: 1.4, minWidth: 130 },
                      { label: "Weight", flex: 0.9, minWidth: 85 },
                      { label: "Rate", flex: 0.8, minWidth: 75 },
                      { label: "Debit (بنام)", flex: 1.1, minWidth: 105 },
                      { label: "Credit (جمع)", flex: 1.1, minWidth: 105 },
                      { label: "Balance", flex: 1.1, minWidth: 105 },
                      { label: "Actions", flex: 0.7, minWidth: 80 },
                    ].map((h) => (
                      <Text
                        key={h.label}
                        style={[
                          styles.cell,
                          {
                            color: colors.textMuted,
                            fontWeight: "800",
                            fontSize: 11,
                            flex: h.flex,
                            minWidth: h.minWidth,
                          },
                        ]}
                      >
                        {h.label}
                      </Text>
                    ))}
                  </View>
                  {(khata.rows || []).length === 0 ? (
                    <Text
                      style={{
                        color: colors.textMuted,
                        paddingVertical: 16,
                        fontSize: 13,
                      }}
                    >
                      {tx(
                        "Abhi rows nahi — neeche form se pehli entry karo.",
                        "Neeche se pehli row add karo.",
                      )}
                    </Text>
                  ) : (
                    (khata.rows || []).map((r: any) => (
                      <View
                        key={r.id}
                        style={[
                          styles.row,
                          { borderBottomColor: colors.border },
                        ]}
                      >
                        <Text
                          style={[
                            styles.cell,
                            { color: colors.text, flex: 1, minWidth: 95 },
                          ]}
                        >
                          {r.date}
                        </Text>
                        <Text
                          style={[
                            styles.cell,
                            { color: colors.text, flex: 1.4, minWidth: 130 },
                          ]}
                        >
                          {r.description || "—"}
                        </Text>
                        <Text
                          style={[
                            styles.cell,
                            { color: colors.text, flex: 0.9, minWidth: 85 },
                          ]}
                        >
                          {r.weight != null ? fmt(r.weight) : "—"}
                        </Text>
                        <Text
                          style={[
                            styles.cell,
                            { color: colors.text, flex: 0.8, minWidth: 75 },
                          ]}
                        >
                          {r.rate != null ? fmt(r.rate) : "—"}
                        </Text>
                        <Text
                          style={[
                            styles.cell,
                            { color: colors.text, flex: 1.1, minWidth: 105 },
                          ]}
                        >
                          {r.debit ? fmt(r.debit) : "—"}
                        </Text>
                        <Text
                          style={[
                            styles.cell,
                            { color: colors.text, flex: 1.1, minWidth: 105 },
                          ]}
                        >
                          {r.credit ? fmt(r.credit) : "—"}
                        </Text>
                        <Text
                          style={[
                            styles.cell,
                            {
                              color: colors.primary,
                              fontWeight: "700",
                              flex: 1.1,
                              minWidth: 105,
                            },
                          ]}
                        >
                          {fmt(r.balance)}
                        </Text>
                        <View
                          style={{
                            flex: 0.7,
                            minWidth: 80,
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 10,
                          }}
                        >
                          <TouchableOpacity
                            onPress={() => startEditRow(r)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Ionicons
                              name="pencil-outline"
                              size={18}
                              color={colors.primary}
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => confirmDeleteRow(r)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Ionicons
                              name="trash-outline"
                              size={18}
                              color={colors.danger}
                            />
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              </ScrollView>

              {renderEntryForm()}
            </>
          ) : (
            <LoadingScreen />
          )}
        </View>
      ) : null}

      <Modal
        visible={Boolean(deleteTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => !submitting && setDeleteTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderRadius: borderRadius.lg,
              },
            ]}
          >
            <View
              style={[
                styles.modalIconWrap,
                { backgroundColor: colors.dangerBg || "#FEE2E2" },
              ]}
            >
              <Ionicons name="trash-outline" size={24} color={colors.danger} />
            </View>
            <Text
              style={{
                color: colors.text,
                fontSize: 17,
                fontWeight: "800",
                textAlign: "center",
                marginBottom: 6,
              }}
            >
              {deleteTarget?.kind === "sale"
                ? tx("Sale Row Delete Karein?", "Sale Row Delete Karein?")
                : tx("Payment Row Delete Karein?", "Payment Row Delete Karein?")}
            </Text>
            <Text
              style={{
                color: colors.textSecondary,
                fontSize: 13,
                textAlign: "center",
                marginBottom: 18,
                lineHeight: 19,
              }}
            >
              {deleteTarget
                ? deleteTarget.kind === "sale"
                  ? `${deleteTarget.date} · ${fmt(deleteTarget.weight)} kg × ${fmt(deleteTarget.rate)} = Rs. ${fmt(deleteTarget.credit)}`
                  : `${deleteTarget.date} · Rs. ${fmt(deleteTarget.debit)} (${deleteTarget.description || "Payment"})`
                : ""}
            </Text>
            <View style={{ flexDirection: "row", gap: 12, width: "100%" }}>
              <TouchableOpacity
                disabled={submitting}
                onPress={() => setDeleteTarget(null)}
                style={[
                  styles.modalBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1.5,
                  },
                ]}
              >
                <Text style={{ color: colors.text, fontWeight: "700", fontSize: 14 }}>
                  {tx("Cancel", "Nahi")}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={submitting}
                onPress={executeDelete}
                style={[
                  styles.modalBtn,
                  {
                    backgroundColor: colors.danger,
                    opacity: submitting ? 0.6 : 1,
                  },
                ]}
              >
                <Text style={{ color: "#fff", fontWeight: "800", fontSize: 14 }}>
                  {submitting ? tx("Deleting...", "Delete ho raha...") : tx("Delete", "Haan, Delete")}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
  },
  cell: { fontSize: 12 },
  modeBtn: {
    borderWidth: 1.5,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 380,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
  },
  modalIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  modalBtn: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
