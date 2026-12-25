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
  Card,
  showToast,
  LoadingScreen,
  DatePickerField,
  FormModal,
  getTodayISO,
  addDaysToISO,
} from "../../../src/components/ui";
import { apiFetch, getCachedApiData } from "../../../src/api/client";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { sumExpenses } from "@broiler/shared";

function fmt(n: number) {
  return Number(n || 0).toLocaleString("en-PK");
}

// Closed flocks never appear in this picker — kharcha only goes on a live flock.
function openFlocks(list: any): any[] {
  return (Array.isArray(list) ? list : []).filter(
    (f: any) => f?.status !== "closed",
  );
}

export default function BlankKharchaSheetScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const [flocks, setFlocks] = useState<any[]>(
    openFlocks(getCachedApiData("/api/sheets/flocks")),
  );
  const [batchId, setBatchId] = useState<string>("");
  const [rows, setRows] = useState<any[]>([]);
  const [grandTotal, setGrandTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [date, setDate] = useState(getTodayISO());
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showFlockPicker, setShowFlockPicker] = useState(false);
  const [showKharchaForm, setShowKharchaForm] = useState(false);

  const selectedFlock = flocks.find((f) => f.batchId === batchId);

  const loadFlocks = async () => {
    const res = await apiFetch("/api/sheets/flocks");
    if (res.success) {
      const list = openFlocks(res.data);
      setFlocks(list);
      setBatchId((prev) => {
        if (prev && list.some((f: any) => f.batchId === prev)) return prev;
        const active = list.find((f: any) => f.status === "active");
        return active?.batchId || list[0]?.batchId || "";
      });
    }
  };

  const load = async (bid?: string) => {
    const id = bid || batchId;
    try {
      const q = id ? `?batchId=${encodeURIComponent(id)}` : "";
      const res = await apiFetch(`/api/sheets/kharcha${q}`);
      if (res.success) {
        const list = res.data || [];
        setRows(list);
        const gt =
          (res as any).grandTotal ??
          sumExpenses([], list);
        setGrandTotal(gt);
      }
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    (async () => {
      await loadFlocks();
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (batchId) load(batchId);
  }, [batchId]);

  const addRow = async () => {
    const amt = Number(amount);
    if (!batchId) {
      showToast({
        type: "error",
        title: tx("Select a flock first", "Pehle flock select karo"),
      });
      return;
    }
    if (!description.trim() || !amt || amt <= 0) {
      showToast({
        type: "error",
        title: tx(
          "Description aur amount likho",
          "Enter description and amount",
        ),
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/sheets/kharcha", {
        method: "POST",
        body: JSON.stringify({
          date,
          description: description.trim(),
          amount: amt,
          batchId,
        }),
      });
      if (res.success) {
        setDescription("");
        setAmount("");
        showToast({
          type: "success",
          title: tx("Added", "Add ho gaya"),
        });
        setShowKharchaForm(false);
        await load(batchId);
      } else {
        showToast({ type: "error", title: res.error || "Failed" });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async (id: string) => {
    await apiFetch(`/api/sheets/kharcha/${id}`, { method: "DELETE" });
    await load(batchId);
  };

  if (loading) return <LoadingScreen />;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.base, paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await loadFlocks();
            await load(batchId);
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
        {tx("Flock-wise Blank Kharcha", "Flock-wise Blank Kharcha")}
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
          "Har kharcha ek flock (35–45 din) se linked hota hai.",
          "Har kharcha ek flock (35–45 din) se linked.",
        )}
      </Text>

      <Card style={{ marginBottom: spacing.base, padding: spacing.base }}>
        <Text
          style={{
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.semibold,
            color: colors.text,
            marginBottom: 6,
          }}
        >
          {tx("Select Flock *", "Flock select karo *")}
        </Text>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setShowFlockPicker(!showFlockPicker)}
          style={{
            borderWidth: 1.5,
            borderColor: colors.border,
            borderRadius: borderRadius.md,
            padding: 12,
            backgroundColor: colors.surface,
            marginBottom: showFlockPicker ? 8 : 14,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Text
            style={{ color: colors.text, flex: 1, fontWeight: "600" }}
            numberOfLines={2}
          >
            {selectedFlock?.label ||
              tx("Tap to choose flock", "Flock chunein")}
          </Text>
          <Ionicons
            name={showFlockPicker ? "chevron-up" : "chevron-down"}
            size={18}
            color={colors.textSecondary}
          />
        </TouchableOpacity>
        {showFlockPicker ? (
          <View style={{ marginBottom: 12, maxHeight: 220 }}>
            {flocks.map((f) => (
              <TouchableOpacity
                key={f.batchId}
                onPress={() => {
                  setBatchId(f.batchId);
                  setShowFlockPicker(false);
                }}
                style={{
                  paddingVertical: 10,
                  paddingHorizontal: 8,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.border,
                  backgroundColor:
                    f.batchId === batchId ? colors.surface : "transparent",
                }}
              >
                <Text
                  style={{
                    color: colors.text,
                    fontWeight: f.batchId === batchId ? "800" : "500",
                  }}
                >
                  {f.label}
                </Text>
              </TouchableOpacity>
            ))}
            {flocks.length === 0 ? (
              <Text style={{ color: colors.textMuted, padding: 8 }}>
                {tx(
                  "No active flock — create a flock in Batches first",
                  "Koi active flock nahi — pehle Batches se flock banao",
                )}
              </Text>
            ) : null}
          </View>
        ) : null}

        <Button
          title={tx("Add to this flock", "Is flock pe add")}
          onPress={() => setShowKharchaForm(true)}
        />
      </Card>

      <FormModal
        visible={showKharchaForm}
        title={tx("Add to this flock", "Is flock pe add")}
        onClose={() => setShowKharchaForm(false)}
      >
        <DatePickerField
          label={tx("Date", "Tareekh")}
          value={date}
          onChangeDate={setDate}
          quickPresets={[
            { label: tx("Today", "Aaj"), iso: getTodayISO() },
            {
              label: tx("Yesterday", "Kal"),
              iso: addDaysToISO(getTodayISO(), -1),
            },
          ]}
        />
        <Input
          label={tx("Description", "Tafseel")}
          value={description}
          onChangeText={setDescription}
          placeholder={tx(
            "e.g. Kiryana, labour, kapde…",
            "jaise Kiryana, labour, kapde…",
          )}
        />
        <Input
          label={tx("Amount (Rs)", "Raqam (Rs)")}
          value={amount}
          onChangeText={setAmount}
          keyboardType="numeric"
          placeholder="8000"
        />
        <Button
          title={tx("Add to this flock", "Is flock pe add")}
          onPress={addRow}
          loading={submitting}
        />
      </FormModal>

      <View
        style={{
          backgroundColor: colors.primary,
          borderRadius: borderRadius.md,
          padding: spacing.base,
          marginBottom: spacing.base,
        }}
      >
        <Text style={{ color: "#fff", fontSize: typography.sizes.xs }}>
          {tx("This flock total kharcha", "Is flock ka kul kharcha")}
        </Text>
        <Text
          style={{
            color: "#fff",
            fontSize: typography.sizes.xl,
            fontWeight: typography.weights.bold,
          }}
        >
          Rs {fmt(grandTotal)}
        </Text>
        {selectedFlock ? (
          <Text style={{ color: "#fff", fontSize: 12, marginTop: 4 }}>
            {selectedFlock.batchNumber} · Day {selectedFlock.ageDays}
          </Text>
        ) : null}
      </View>

      <View
        style={{
          flexDirection: "row",
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          paddingBottom: 8,
          marginBottom: 4,
        }}
      >
        {[
          { k: "Date", f: 1.1 },
          { k: "Description", f: 2 },
          { k: "Amount", f: 1 },
          { k: "Running", f: 1 },
          { k: "", f: 0.5 },
        ].map((h) => (
          <Text
            key={h.k || "x"}
            style={{
              flex: h.f,
              color: colors.textMuted,
              fontSize: 11,
              fontWeight: "700",
            }}
          >
            {h.k}
          </Text>
        ))}
      </View>

      {rows.map((r) => (
        <View
          key={r._id || r.id}
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingVertical: 10,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.border,
          }}
        >
          <Text style={{ flex: 1.1, color: colors.text, fontSize: 12 }}>
            {r.date}
          </Text>
          <Text style={{ flex: 2, color: colors.text, fontSize: 12 }}>
            {r.description}
          </Text>
          <Text style={{ flex: 1, color: colors.text, fontSize: 12 }}>
            {fmt(r.amount)}
          </Text>
          <Text
            style={{
              flex: 1,
              color: colors.primary,
              fontSize: 12,
              fontWeight: "700",
            }}
          >
            {fmt(r.runningTotal)}
          </Text>
          <TouchableOpacity
            onPress={() => remove(r._id || r.id)}
            style={{ flex: 0.5, alignItems: "flex-end" }}
          >
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
          </TouchableOpacity>
        </View>
      ))}

      {rows.length === 0 ? (
        <Text
          style={{
            color: colors.textMuted,
            marginTop: 20,
            textAlign: "center",
          }}
        >
          {tx(
            "Is flock pe abhi koi kharcha nahi.",
            "No kharcha on this flock yet.",
          )}
        </Text>
      ) : null}
    </ScrollView>
  );
}
