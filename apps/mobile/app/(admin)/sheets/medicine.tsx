import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { useTheme } from "../../../src/theme";
import {
  Button,
  Input,
  showToast,
  LoadingScreen,
  DatePickerField,
  FormModal,
  getTodayISO,
  addDaysToISO,
} from "../../../src/components/ui";
import { apiFetch, getCachedApiData, subscribeToApiCache } from "../../../src/api/client";
import { useTranslation } from "react-i18next";

function fmt(n: number) {
  return Number(n || 0).toLocaleString("en-PK");
}

type Tab = "receive" | "out" | "stock";

export default function MedicineSheetsScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const [tab, setTab] = useState<Tab>("receive");
  const [receives, setReceives] = useState<any[]>(getCachedApiData("/api/sheets/medicine-receive") || []);
  const [outs, setOuts] = useState<any[]>(getCachedApiData("/api/sheets/medicine-out") || []);
  const [stock, setStock] = useState<any[]>(getCachedApiData("/api/sheets/medicine-stock") || []);
  const [loading, setLoading] = useState(!getCachedApiData("/api/sheets/medicine-receive"));
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showReceiveForm, setShowReceiveForm] = useState(false);
  const [showOutForm, setShowOutForm] = useState(false);

  const [rDate, setRDate] = useState(getTodayISO());
  const [supplier, setSupplier] = useState("");
  const [medName, setMedName] = useState("");
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState("litre");
  const [amount, setAmount] = useState("");
  const [receivedBy, setReceivedBy] = useState("");

  const [oDate, setODate] = useState(getTodayISO());
  const [oMed, setOMed] = useState("");
  const [oQty, setOQty] = useState("");
  const [dest, setDest] = useState("");
  const [reason, setReason] = useState("");

  const load = async () => {
    try {
      const [a, b, c] = await Promise.all([
        apiFetch("/api/sheets/medicine-receive"),
        apiFetch("/api/sheets/medicine-out"),
        apiFetch("/api/sheets/medicine-stock"),
      ]);
      if (a.success) setReceives(a.data || []);
      if (b.success) setOuts(b.data || []);
      if (c.success) setStock(c.data || []);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
    const u1 = subscribeToApiCache("/api/sheets/medicine-receive", (d) => d && setReceives(d || []));
    const u2 = subscribeToApiCache("/api/sheets/medicine-out", (d) => d && setOuts(d || []));
    const u3 = subscribeToApiCache("/api/sheets/medicine-stock", (d) => d && setStock(d || []));
    return () => { u1(); u2(); u3(); };
  }, []);

  const addReceive = async () => {
    const q = Number(qty);
    if (!supplier.trim() || !medName.trim() || !q) {
      showToast({
        type: "error",
        title: tx("Supplier, naam, qty zaroori", "Fill required fields"),
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/sheets/medicine-receive", {
        method: "POST",
        body: JSON.stringify({
          date: rDate,
          supplier: supplier.trim(),
          medicineName: medName.trim(),
          quantity: q,
          unit: unit.trim() || "litre",
          amount: Number(amount) || 0,
          receivedBy: receivedBy.trim() || undefined,
        }),
      });
      if (res.success) {
        setSupplier("");
        setMedName("");
        setQty("");
        setAmount("");
        showToast({ type: "success", title: "OK" });
        setShowReceiveForm(false);
        await load();
      } else showToast({ type: "error", title: res.error || "Failed" });
    } finally {
      setSubmitting(false);
    }
  };

  const addOut = async () => {
    const q = Number(oQty);
    if (!oMed.trim() || !dest.trim() || !q) {
      showToast({
        type: "error",
        title: tx(
          "Medicine, destination, qty zaroori",
          "Fill required fields",
        ),
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/sheets/medicine-out", {
        method: "POST",
        body: JSON.stringify({
          date: oDate,
          medicineName: oMed.trim(),
          quantity: q,
          unit: unit.trim() || "litre",
          destinationFarm: dest.trim(),
          chargedTo: dest.trim(),
          reason: reason.trim() || undefined,
        }),
      });
      if (res.success) {
        setOMed("");
        setOQty("");
        setDest("");
        setReason("");
        showToast({ type: "success", title: "OK" });
        setShowOutForm(false);
        await load();
      } else showToast({ type: "error", title: res.error || "Failed" });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingScreen />;

  const tabs: { id: Tab; label: string }[] = [
    { id: "receive", label: tx("Receive (In)", "Receive (In)") },
    { id: "out", label: "Out" },
    { id: "stock", label: "Stock" },
  ];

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
            load();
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
        Medicine Receive / Out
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
          "Separate from daily water-medicine sheet. Receive amount posts to Expenses.",
          "Rozana peene wali dawai alag hai. Receive ki raqam Expenses mein jati hai.",
        )}
      </Text>

      <View style={{ flexDirection: "row", marginBottom: spacing.base, gap: 8 }}>
        {tabs.map((t) => (
          <TouchableOpacity
            key={t.id}
            onPress={() => setTab(t.id)}
            style={{
              flex: 1,
              paddingVertical: 12,
              borderRadius: borderRadius.md,
              backgroundColor: tab === t.id ? colors.primary : colors.card,
              borderWidth: 1.5,
              borderColor: tab === t.id ? colors.primary : colors.border,
              alignItems: "center",
            }}
          >
            <Text
              style={{
                color: tab === t.id ? "#fff" : colors.text,
                fontWeight: "700",
                fontSize: 12,
              }}
            >
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === "receive" ? (
        <View>
          <Button
            title={tx("Add Receive", "Receive Add")}
            onPress={() => setShowReceiveForm(true)}
            style={{ marginBottom: spacing.base }}
          />
          <FormModal
            visible={showReceiveForm}
            title={tx("Add Receive", "Receive Add")}
            onClose={() => setShowReceiveForm(false)}
          >
            <DatePickerField
              label={tx("Receive Date", "Receive Tareekh")}
              value={rDate}
              onChangeDate={setRDate}
              quickPresets={[
                { label: tx("Today", "Aaj"), iso: getTodayISO() },
                {
                  label: tx("Yesterday", "Kal"),
                  iso: addDaysToISO(getTodayISO(), -1),
                },
              ]}
            />
            <Input
              label={tx("Supplier", "Supplier")}
              value={supplier}
              onChangeText={setSupplier}
              placeholder="Shop / company name"
            />
            <Input
              label={tx("Medicine Name", "Medicine ka naam")}
              value={medName}
              onChangeText={setMedName}
              placeholder="e.g. Electrolyte"
            />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Input
                  label={tx("Quantity", "Quantity")}
                  value={qty}
                  onChangeText={setQty}
                  keyboardType="numeric"
                  placeholder="10"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Input
                  label={tx("Unit", "Unit")}
                  value={unit}
                  onChangeText={setUnit}
                  placeholder="litre"
                />
              </View>
            </View>
            <Input
              label={tx("Amount (Rs)", "Raqam (Rs)")}
              value={amount}
              onChangeText={setAmount}
              keyboardType="numeric"
              placeholder="0"
            />
            <Input
              label={tx("Received By", "Kis ne li")}
              value={receivedBy}
              onChangeText={setReceivedBy}
              placeholder="Name"
            />
            <Button
              title={tx("Add Receive", "Receive Add")}
              onPress={addReceive}
              loading={submitting}
            />
          </FormModal>
          {receives.map((r) => (
            <View
              key={r._id || r.id}
              style={[
                styles.rowCard,
                { borderColor: colors.border, backgroundColor: colors.card },
              ]}
            >
              <Text style={{ color: colors.text, fontWeight: "700" }}>
                {r.medicineName} · {r.quantity} {r.unit}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                {r.date} · {r.supplier} · Rs {fmt(r.amount)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {tab === "out" ? (
        <View>
          <Button
            title={tx("Add Out", "Out Add")}
            onPress={() => setShowOutForm(true)}
            style={{ marginBottom: spacing.base }}
          />
          <FormModal
            visible={showOutForm}
            title={tx("Add Out", "Out Add")}
            onClose={() => setShowOutForm(false)}
          >
            <DatePickerField
              label={tx("Out Date", "Out Tareekh")}
              value={oDate}
              onChangeDate={setODate}
              quickPresets={[
                { label: tx("Today", "Aaj"), iso: getTodayISO() },
                {
                  label: tx("Yesterday", "Kal"),
                  iso: addDaysToISO(getTodayISO(), -1),
                },
              ]}
            />
            <Input
              label={tx("Medicine Name", "Medicine ka naam")}
              value={oMed}
              onChangeText={setOMed}
              placeholder="e.g. Electrolyte"
            />
            <Input
              label={tx("Quantity Out", "Kitni gayi")}
              value={oQty}
              onChangeText={setOQty}
              keyboardType="numeric"
              placeholder="2"
            />
            <Input
              label={tx("Destination Farm", "Kis farm pe")}
              value={dest}
              onChangeText={setDest}
              placeholder="Other farm name"
            />
            <Input
              label={tx("Reason", "Wajah")}
              value={reason}
              onChangeText={setReason}
              placeholder="Emergency…"
            />
            <Button
              title={tx("Add Out", "Out Add")}
              onPress={addOut}
              loading={submitting}
            />
          </FormModal>
          {outs.map((r) => (
            <View
              key={r._id || r.id}
              style={[
                styles.rowCard,
                { borderColor: colors.border, backgroundColor: colors.card },
              ]}
            >
              <Text style={{ color: colors.text, fontWeight: "700" }}>
                {r.medicineName} · {r.quantity} {r.unit}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                {r.date} → {r.destinationFarm}
                {r.reason ? ` · ${r.reason}` : ""}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {tab === "stock" ? (
        <View>
          {stock.length === 0 ? (
            <Text style={{ color: colors.textMuted, textAlign: "center" }}>
              No stock yet
            </Text>
          ) : (
            stock.map((s) => (
              <View
                key={s.medicineName}
                style={[
                  styles.rowCard,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.card,
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: "700" }}>
                    {s.medicineName}
                  </Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    In {s.received} − Out {s.out}
                  </Text>
                </View>
                <Text
                  style={{
                    color: colors.primary,
                    fontWeight: "800",
                    fontSize: 18,
                  }}
                >
                  {s.balance}
                </Text>
              </View>
            ))
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  rowCard: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
});
