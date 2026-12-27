import React, { useEffect, useMemo, useRef, useState } from "react";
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
  FormModal,
  getTodayISO,
  addDaysToISO,
} from "../../../src/components/ui";
import { apiFetch, subscribeToApiCache } from "../../../src/api/client";
import { useTranslation } from "react-i18next";
import { useLocalSearchParams } from "expo-router";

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

  const params = useLocalSearchParams<{ buyer?: string | string[] }>();
  const [buyers, setBuyers] = useState<any[]>([]);
  const [buyerSearch, setBuyerSearch] = useState("");
  const [newBuyerPhone, setNewBuyerPhone] = useState("");
  const [flocks, setFlocks] = useState<any[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [khata, setKhata] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [showNewBuyer, setShowNewBuyer] = useState(false);
  const [newBuyerName, setNewBuyerName] = useState("");
  const [showEntryForm, setShowEntryForm] = useState(false);
  const [entryMode, setEntryMode] = useState<EntryMode>("sale");
  const [showFlockPicker, setShowFlockPicker] = useState(false);

  const [entryDate, setEntryDate] = useState(getTodayISO());
  const [batchId, setBatchId] = useState("");
  const [weight, setWeight] = useState("");
  const [rate, setRate] = useState("");
  const [birdsSold, setBirdsSold] = useState("");
  const [extraAmount, setExtraAmount] = useState("");
  const [extraDescription, setExtraDescription] = useState("");
  const [saleNotes, setSaleNotes] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payNotes, setPayNotes] = useState("Paid Online");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [editingRow, setEditingRow] = useState<{
    id: string;
    kind: EntryMode;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  const selectedFlock = flocks.find((f) => f.batchId === batchId);
  const creditPreview = useMemo(() => {
    const w = Number(weight) || 0;
    const r = Number(rate) || 0;
    const extra = Number(extraAmount) || 0;
    const lifting = w > 0 && r > 0 ? w * r : 0;
    return lifting + Math.max(0, extra);
  }, [weight, rate, extraAmount]);

  const loadBuyers = async () => {
    try {
      const res = await apiFetch("/api/sheets/buyers");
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
      const res = await apiFetch("/api/sheets/flocks");
      if (res.success) {
        const list = (res.data || [])
          .filter((f: any) => f?.status !== "closed")
          .map((f: any) => ({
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

  const loadKhata = async (name: string, opening?: string) => {
    try {
      const ob = opening ?? openingBalance;
      const q =
        ob && Number(ob) !== 0
          ? `?openingBalance=${encodeURIComponent(ob)}`
          : "";
      const res = await apiFetch(
        `/api/sheets/buyer-khata/${encodeURIComponent(name)}${q}`,
        {},
      );
      if (res.success) {
        setKhata(res.data);
        if (res.data?.openingBalance != null) {
          setOpeningBalance(String(res.data.openingBalance));
        }
      }
    } catch (e) {
      console.warn(e);
    }
  };

  useEffect(() => {
    loadBuyers();
    loadFlocks();
    // Cache-first load: background refresh updates the list when it lands
    const unsubBuyers = subscribeToApiCache("/api/sheets/buyers", (data) => {
      if (data) setBuyers(data || []);
    });
    return unsubBuyers;
  }, []);

  const openBuyer = async (name: string) => {
    setSelected(name);
    setShowNewBuyer(false);
    setKhata(null);
    setEditingRow(null);
    setShowEntryForm(false);
    setEntryMode("sale");
    await loadKhata(name);
  };

  // Deep link from Sales: /(admin)/sheets/buyer-khata?buyer=NAME
  const openedParamBuyer = useRef(false);
  useEffect(() => {
    if (openedParamBuyer.current) return;
    const raw = Array.isArray(params.buyer) ? params.buyer[0] : params.buyer;
    const name = String(raw || "").trim();
    if (!name) return;
    openedParamBuyer.current = true;
    openBuyer(name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.buyer]);

  const startNewBuyer = () => {
    setShowNewBuyer(true);
    setSelected(null);
    setKhata(null);
    setEditingRow(null);
    // Entry form is a pop-up now: let the buyer name be typed on screen
    // first, then opened with the "+ Open entry form" button.
    setShowEntryForm(false);
    setEntryMode("sale");
  };

  const persistNewBuyerThenOpenForm = async () => {
    const name = newBuyerName.trim();
    if (name.length < 2) {
      showToast({
        type: "error",
        title: tx("Enter buyer name", "Buyer ka naam likho"),
      });
      return;
    }
    setSubmitting(true);
    try {
      const res: any = await apiFetch("/api/sales/buyers", {
        method: "POST",
        body: JSON.stringify({
          buyerName: name,
          buyerPhone: newBuyerPhone.trim(),
        }),
      });
      if (!res.success) {
        showToast({ type: "error", title: res.error || "Failed" });
        return;
      }
      if (res.created === false) {
        showToast({
          type: "warning",
          title: tx("This buyer already exists", "Ye buyer pehle se hai"),
        });
      }
      await loadBuyers();
      setShowEntryForm(true);
    } finally {
      setSubmitting(false);
    }
  };

  const activeBuyerName = (
    selected ||
    newBuyerName.trim() ||
    ""
  ).trim();

  const resetSaleFields = () => {
    setWeight("");
    setRate("");
    setBirdsSold("");
    setExtraAmount("");
    setExtraDescription("");
    setSaleNotes("");
  };

  const cancelEdit = () => {
    setEditingRow(null);
    setEntryDate(getTodayISO());
    resetSaleFields();
    setPayAmount("");
    setPayNotes("Paid Online");
  };

  const closeEntryForm = () => {
    cancelEdit();
    setShowEntryForm(false);
    setShowFlockPicker(false);
  };

  const startEditRow = (r: any) => {
    setEditingRow({ id: r.id, kind: r.kind });
    setEntryMode(r.kind);
    setEntryDate(r.date || getTodayISO());
    setShowEntryForm(true);
    setShowFlockPicker(false);
    if (r.kind === "sale") {
      if (r.batchId) setBatchId(r.batchId);
      setWeight(r.weight != null ? String(r.weight) : "");
      setRate(r.rate != null ? String(r.rate) : "");
      setBirdsSold(r.birdsSold != null ? String(r.birdsSold) : "");
      setExtraAmount(
        r.extraAmount != null && Number(r.extraAmount) > 0
          ? String(r.extraAmount)
          : "",
      );
      setExtraDescription(r.extraDescription || "");
      setSaleNotes(
        r.description &&
          r.description !== "Lifting / Sale" &&
          !String(r.description).startsWith("Extra:")
          ? String(r.description)
              .replace(/\s*·\s*Extra:.*$/i, "")
              .trim()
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
        title: tx("Enter buyer name", "Buyer ka naam likho"),
      });
      return;
    }
    if (!batchId) {
      showToast({
        type: "error",
        title: tx("Select a flock", "Flock chunein"),
      });
      return;
    }
    const w = Number(weight);
    const r = Number(rate);
    if (!w || w <= 0 || !r || r <= 0 || !(Number(birdsSold) > 0)) {
      showToast({
        type: "error",
        title: tx("Enter weight, rate and birds sold", "Weight, Rate aur Birds Sold darj karo"),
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
            "Shed not found for this flock — select flock again",
            "Shed missing — flock dubara chunein",
          ),
        });
        return;
      }

      const isEdit = editingRow?.kind === "sale";
      const extra = Math.max(0, Number(extraAmount) || 0);
      const body: any = {
        batchId,
        shedId,
        buyerName: name,
        date: entryDate,
        totalLiveWeightKg: w,
        ratePerKg: r,
        birdsSold: Number(birdsSold),
        extraAmount: extra,
        extraDescription: extraDescription.trim() || undefined,
        ...(isEdit ? {} : { amountPaid: 0, paymentStatus: "pending" }),
        notes: saleNotes || "",
      };

      const res = await apiFetch(
        isEdit
          ? `/api/sales/${encodeURIComponent(editingRow!.id)}`
          : "/api/sales",
        {
          method: isEdit ? "PUT" : "POST",
          body: JSON.stringify(body),
        },
      );
      if (res.success) {
        resetSaleFields();
        setEditingRow(null);
        showToast({
          type: "success",
          title: isEdit
            ? tx("Sale updated", "Sale update ho gayi")
            : tx("Sale / credit saved", "جمع row save ho gayi"),
        });
        setSelected(name);
        setShowNewBuyer(false);
        setNewBuyerName("");
        setShowEntryForm(false);
        setShowFlockPicker(false);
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
        title: tx("Enter buyer name", "Buyer ka naam likho"),
      });
      return;
    }
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      showToast({ type: "error", title: "Amount required" });
      return;
    }
    // Cap at what the buyer actually owes (server also caps with 400).
    // Editing an existing payment is exempt: its amount is already
    // counted inside balanceDue.
    if (editingRow?.kind !== "payment") {
      const row = buyers.find(
        (b) =>
          String(b.buyerName || "").toLowerCase() === name.toLowerCase(),
      );
      if (row) {
        const due = Number(
          row.balanceDue ?? row.owedToFarm ?? Math.max(0, -(Number(row.balance) || 0)),
        );
        if (amt > due) {
          showToast({
            type: "error",
            title: tx(
              `Payment balance Rs ${fmt(due)} se zyada nahi ho sakti`,
              `Payment balance Rs ${fmt(due)} se zyada nahi ho sakti`,
            ),
          });
          return;
        }
      }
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
            : tx("Payment / debit saved", "بنام row save ho gayi"),
        });
        setSelected(name);
        setShowNewBuyer(false);
        setNewBuyerName("");
        setShowEntryForm(false);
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
        title: tx("Enter buyer name", "Buyer ka naam likho"),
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
          "Enter weight + rate or a payment amount",
          "Weight + Rate ya Debit (Payment) darj karo",
        ),
      });
      return;
    }

    if (hasSale && (w <= 0 || r <= 0 || !(Number(birdsSold) > 0))) {
      showToast({
        type: "error",
        title: tx("Enter weight, rate and birds sold", "Weight, Rate aur Birds Sold darj karo"),
      });
      return;
    }

    if (hasSale && !batchId) {
      showToast({
        type: "error",
        title: tx("Select a flock", "Flock chunein"),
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
              "Shed not found for this flock — select flock again",
              "Shed missing — flock dubara chunein",
            ),
          });
          return;
        }
        const extra = Math.max(0, Number(extraAmount) || 0);
        const res = await apiFetch("/api/sales", {
          method: "POST",
          body: JSON.stringify({
            batchId,
            shedId,
            buyerName: name,
            date: entryDate,
            totalLiveWeightKg: w,
            birdsSold: Number(birdsSold),
            ratePerKg: r,
            extraAmount: extra,
            extraDescription: extraDescription.trim() || undefined,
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
        title: tx("Row saved", "Row save ho gayi"),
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

  // Credit (sale) / Debit (payment) entry form — pop-up; the mode
  // toggle inside switches between the two row types as before.
  const renderEntryForm = () => (
    <FormModal
      visible={showEntryForm}
      title={
        editingRow
          ? tx("Edit row", "Row Edit Karein")
          : tx("Add new row (Excel-style)", "Excel jaisi nayi row")
      }
      onClose={closeEntryForm}
    >
      {editingRow ? (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "flex-end",
            marginBottom: 10,
          }}
        >
          <TouchableOpacity onPress={cancelEdit}>
            <Text
              style={{ color: colors.danger, fontWeight: "700", fontSize: 13 }}
            >
              {tx("Cancel", "Cancel")}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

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
            {tx("Credit / Sale (Wt×Rate)", "جمع · Weight × Rate")}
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
            {tx("Debit / Payment", "بنام · Payment")}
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
            {tx("Flock (which flock was lifted)", "Flock select")}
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
              {selectedFlock?.label || tx("Choose flock", "Flock chunein")}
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
          <Input
            label={tx("Birds Sold", "Birds Sold (tadaad)")}
            value={birdsSold}
            onChangeText={setBirdsSold}
            keyboardType="numeric"
            placeholder="e.g. 1000"
          />
          <Input
            label={tx(
              "Extra amount (medicine / other)",
              "Extra raqam (medicine / aur cheezein)",
            )}
            value={extraAmount}
            onChangeText={setExtraAmount}
            keyboardType="numeric"
            placeholder="0"
          />
          <Input
            label={tx(
              "Extra description",
              "Extra tafseel (medicine, crate…)",
            )}
            value={extraDescription}
            onChangeText={setExtraDescription}
            placeholder={tx(
              "e.g. Medicine + crates",
              "maslan Medicine + crates",
            )}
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
              (Weight × Rate) + Extra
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
                ? tx("Update credit row", "جمع row Update")
                : tx("Save credit row", "جمع row Save")
            }
            onPress={addSaleRow}
            loading={submitting}
          />
        </>
      ) : (
        <>
          <Input
            label={tx("Amount (Rs) — Debit", "Raqam (بنام)")}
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
                ? tx("Update debit row", "بنام row Update")
                : tx("Save debit row", "بنام row Save")
            }
            onPress={addPayment}
            loading={submitting}
          />
        </>
      )}
    </FormModal>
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
          "Excel-style sheet: Weight×Rate = Credit, Payment = Debit, running Balance.",
          "Excel jaisi sheet: Weight×Rate = جمع, Payment = بنام, Balance.",
        )}
      </Text>

      {!selected && !showNewBuyer ? (
        <View>
          <Button
            title={tx("+ New buyer / first entry", "+ Naya buyer khata")}
            onPress={startNewBuyer}
            style={{ marginBottom: spacing.base }}
          />

          <Input
            label={tx("Search buyer", "Buyer search")}
            placeholder={tx("Name or phone…", "Naam ya phone…")}
            value={buyerSearch}
            onChangeText={setBuyerSearch}
          />
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: 12,
              marginBottom: 10,
            }}
          >
            {buyers.filter(
              (b) =>
                !buyerSearch.trim() ||
                String(b.buyerName || "")
                  .toLowerCase()
                  .includes(buyerSearch.trim().toLowerCase()) ||
                String(b.buyerPhone || "")
                  .toLowerCase()
                  .includes(buyerSearch.trim().toLowerCase()),
            ).length}{" "}
            / {buyers.length} {tx("buyers", "buyers")}
          </Text>

          {buyers.length === 0 ? (
            <Text
              style={{
                color: colors.textMuted,
                textAlign: "center",
                marginTop: 8,
              }}
            >
              {tx(
                "No buyers yet — add a new buyer above and enter the first row.",
                "Abhi buyer nahi — pehli entry se khata shuru karo.",
              )}
            </Text>
          ) : (
            buyers
              .filter(
                (b) =>
                  !buyerSearch.trim() ||
                  String(b.buyerName || "")
                    .toLowerCase()
                    .includes(buyerSearch.trim().toLowerCase()) ||
                  String(b.buyerPhone || "")
                    .toLowerCase()
                    .includes(buyerSearch.trim().toLowerCase()),
              )
              .map((b) => (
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
                  {fmt(b.balanceDue ?? b.owedToFarm ?? b.balance)}
                  {Number(b.balance) < 0
                    ? tx(" (buyer owes)", " (buyer ka dena)")
                    : Number(b.balance) > 0
                      ? tx(" (advance)", " (advance)")
                      : ""}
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
          <Input
            label={tx("Buyer phone (optional)", "Buyer phone (optional)")}
            value={newBuyerPhone}
            onChangeText={setNewBuyerPhone}
            placeholder="0300-1234567"
            keyboardType="phone-pad"
          />
          <View style={{ marginTop: 10, gap: 10 }}>
            <Button
              title={tx("+ Open entry form", "+ Entry form kholo")}
              onPress={persistNewBuyerThenOpenForm}
              loading={submitting}
              disabled={submitting}
            />
            {showEntryForm ? renderEntryForm() : null}
          </View>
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
                  Closing balance{" "}
                  {Number(khata.closingBalance) < 0
                    ? tx("(buyer owes)", "(buyer ka dena)")
                    : Number(khata.closingBalance) > 0
                      ? tx("(advance / farm owes)", "(advance)")
                      : ""}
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

              <Card style={{ marginBottom: spacing.base, padding: spacing.base }}>
                <Input
                  label={tx(
                    "Opening balance (Excel start)",
                    "Opening balance (Excel start)",
                  )}
                  value={openingBalance}
                  onChangeText={setOpeningBalance}
                  keyboardType="numeric"
                  placeholder="0"
                />
                <Button
                  title={tx("Apply opening → reload", "Opening apply / reload")}
                  onPress={() =>
                    selected && loadKhata(selected, openingBalance)
                  }
                  variant="secondary"
                />
              </Card>

              <View style={{ marginBottom: spacing.base, gap: 10 }}>
                <Button
                  title={tx("+ Add / edit row", "+ Row add / edit")}
                  onPress={() => setShowEntryForm(true)}
                />
                {showEntryForm ? renderEntryForm() : null}
              </View>

              <Text
                style={{
                  color: colors.text,
                  fontWeight: "700",
                  marginBottom: 8,
                  fontSize: 14,
                }}
              >
                {tx("Khata table", "Khata table")}
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator
                contentContainerStyle={{ flexGrow: 1 }}
              >
                <View style={{ minWidth: 980, width: "100%" }}>
                  <View
                    style={[styles.row, { borderBottomColor: colors.border }]}
                  >
                    {[
                      { label: "Date", flex: 1, minWidth: 95 },
                      { label: "Desc", flex: 1.2, minWidth: 110 },
                      { label: "Weight", flex: 0.8, minWidth: 75 },
                      { label: "Rate", flex: 0.7, minWidth: 65 },
                      { label: "Extra", flex: 0.85, minWidth: 80 },
                      { label: "Extra desc", flex: 1.2, minWidth: 110 },
                      { label: "Debit (بنام)", flex: 1, minWidth: 95 },
                      { label: "Credit (جمع)", flex: 1, minWidth: 95 },
                      { label: "Balance", flex: 1, minWidth: 95 },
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
                        "No rows yet — use the form above to add the first entry.",
                        "Abhi rows nahi — upar form se pehli entry karo.",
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
                            { color: colors.text, flex: 1.2, minWidth: 110 },
                          ]}
                          numberOfLines={2}
                        >
                          {r.description || "—"}
                        </Text>
                        <Text
                          style={[
                            styles.cell,
                            { color: colors.text, flex: 0.8, minWidth: 75 },
                          ]}
                        >
                          {r.weight != null ? fmt(r.weight) : "—"}
                        </Text>
                        <Text
                          style={[
                            styles.cell,
                            { color: colors.text, flex: 0.7, minWidth: 65 },
                          ]}
                        >
                          {r.rate != null ? fmt(r.rate) : "—"}
                        </Text>
                        <Text
                          style={[
                            styles.cell,
                            { color: colors.text, flex: 0.85, minWidth: 80 },
                          ]}
                        >
                          {r.kind === "sale" && Number(r.extraAmount) > 0
                            ? fmt(r.extraAmount)
                            : "—"}
                        </Text>
                        <Text
                          style={[
                            styles.cell,
                            { color: colors.text, flex: 1.2, minWidth: 110 },
                          ]}
                          numberOfLines={2}
                        >
                          {r.kind === "sale" && r.extraDescription
                            ? r.extraDescription
                            : "—"}
                        </Text>
                        <Text
                          style={[
                            styles.cell,
                            { color: colors.text, flex: 1, minWidth: 95 },
                          ]}
                        >
                          {r.debit ? fmt(r.debit) : "—"}
                        </Text>
                        <Text
                          style={[
                            styles.cell,
                            { color: colors.text, flex: 1, minWidth: 95 },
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
                              flex: 1,
                              minWidth: 95,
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
                ? tx("Delete this sale row?", "Sale Row Delete Karein?")
                : tx("Delete this payment row?", "Payment Row Delete Karein?")}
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
