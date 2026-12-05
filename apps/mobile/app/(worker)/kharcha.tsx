import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { useTheme } from "../../src/theme";
import {
  Button,
  Input,
  Card,
  showToast,
  LoadingScreen,
  DatePickerField,
  getTodayISO,
  addDaysToISO,
} from "../../src/components/ui";
import { apiFetch } from "../../src/api/client";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "../../src/store/useAuthStore";
import { resolveWorkerShed } from "../../src/utils/shedHelper";
import { Ionicons } from "@expo/vector-icons";

function fmt(n: number) {
  return Number(n || 0).toLocaleString("en-PK");
}

/**
 * Worker farm-floor needs:
 * - Rozana blank kharcha (kiryana, labour, chhoti purchases) on THEIR flock
 * - Apni shed pe kitni feed baqi
 * NOT: buyer khata, flock P&L, medicine purchase rates, warehouse buy
 */
export default function WorkerKharchaScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);
  const { user } = useAuthStore();
  const { shedName } = resolveWorkerShed(user);

  const [flocks, setFlocks] = useState<any[]>([]);
  const [batchId, setBatchId] = useState("");
  const [shedFeed, setShedFeed] = useState<any | null>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [grandTotal, setGrandTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [date, setDate] = useState(getTodayISO());
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showFlockPicker, setShowFlockPicker] = useState(false);

  const selectedFlock = flocks.find((f) => f.batchId === batchId);
  const activeFlocks = flocks.filter((f) => f.status === "active");

  const applyOverview = (payload: any, preferBatch?: string) => {
    const list = payload?.flocks || [];
    setFlocks(list);
    setShedFeed(payload?.shedFeed || null);
    const nextBatch =
      (preferBatch && list.some((f: any) => f.batchId === preferBatch)
        ? preferBatch
        : null) ||
      payload?.batchId ||
      "";
    setBatchId(nextBatch);
    setRows(payload?.kharcha || []);
    setGrandTotal(Number(payload?.grandTotal) || 0);
  };

  const loadAll = async (preferBatch?: string) => {
    try {
      const q = preferBatch
        ? `?batchId=${encodeURIComponent(preferBatch)}`
        : "";
      const res = await apiFetch(`/api/sheets/worker-overview${q}`, {
        forceRefresh: true,
      });
      if (res.success) {
        applyOverview(res.data, preferBatch);
      }
    } catch (e) {
      console.warn(e);
    }
  };

  const loadKharcha = async (bid: string) => {
    if (!bid) {
      setRows([]);
      setGrandTotal(0);
      return;
    }
    try {
      const res = await apiFetch(
        `/api/sheets/worker-overview?batchId=${encodeURIComponent(bid)}`,
        { forceRefresh: true },
      );
      if (res.success) {
        applyOverview(res.data, bid);
      }
    } catch (e) {
      console.warn(e);
    }
  };

  useEffect(() => {
    (async () => {
      await loadAll();
      setLoading(false);
    })();
  }, []);

  const addRow = async () => {
    const amt = Number(amount);
    if (!batchId) {
      showToast({
        type: "error",
        title: tx("Flock select karo", "Select flock"),
      });
      return;
    }
    if (!description.trim() || !amt || amt <= 0) {
      showToast({
        type: "error",
        title: tx("Description + amount likho", "Enter description + amount"),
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
        showToast({ type: "success", title: tx("Save ho gaya", "Saved") });
        await loadKharcha(batchId);
      } else {
        showToast({ type: "error", title: res.error || "Failed" });
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingScreen />;

  const remaining =
    shedFeed?.latestClosingFeedStockBags != null
      ? shedFeed.latestClosingFeedStockBags
      : shedFeed?.estimatedRemainingBags;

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
            await loadAll(batchId || undefined);
            setRefreshing(false);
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
        {tx("Worker Kharcha", "Worker Kharcha")}
      </Text>
      <Text
        style={{
          color: colors.textSecondary,
          fontSize: typography.sizes.sm,
          marginTop: 4,
          marginBottom: spacing.md,
        }}
      >
        {tx(
          `${shedName} — kiryana, labour, chhoti khareed. Sirf apni shed/flock.`,
          `${shedName} — kiryana, labour, chhoti khareed. Sirf apni shed/flock.`,
        )}
      </Text>

      {/* Shed feed remaining — worker need */}
      {shedFeed ? (
        <Card style={{ marginBottom: spacing.base, padding: spacing.base }}>
          <Text
            style={{ color: colors.text, fontWeight: "800", fontSize: 15 }}
          >
            {tx("Merí shed — feed baqi", "My shed — feed left")}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
            {shedFeed.shedName}
          </Text>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              marginTop: 12,
            }}
          >
            <View>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                {tx("Remaining", "Baqi")}
              </Text>
              <Text
                style={{
                  color: colors.primary,
                  fontSize: 28,
                  fontWeight: "800",
                }}
              >
                {fmt(remaining ?? 0)}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>bags</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                {tx("Issued", "Issue")}: {fmt(shedFeed.issuedBags)}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                {tx("Used", "Use")}: {fmt(shedFeed.usedBags)}
              </Text>
            </View>
          </View>
        </Card>
      ) : null}

      <Card style={{ marginBottom: spacing.base, padding: spacing.base }}>
        <Text
          style={{
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.semibold,
            color: colors.text,
            marginBottom: 6,
          }}
        >
          {tx("Flock (apni shed)", "Flock (apni shed)")}
        </Text>
        <TouchableOpacity
          onPress={() => setShowFlockPicker(!showFlockPicker)}
          style={{
            borderWidth: 1.5,
            borderColor: colors.border,
            borderRadius: borderRadius.md,
            padding: 12,
            backgroundColor: colors.surface,
            marginBottom: 12,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <Text style={{ color: colors.text, flex: 1, fontWeight: "600" }}>
            {selectedFlock?.label ||
              tx("Flock chunein", "Choose flock")}
          </Text>
          <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
        </TouchableOpacity>
        {showFlockPicker ? (
          <View style={{ marginBottom: 12 }}>
            {(activeFlocks.length ? activeFlocks : flocks).map((f) => (
              <TouchableOpacity
                key={f.batchId}
                onPress={() => {
                  setShowFlockPicker(false);
                  void loadKharcha(f.batchId);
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
          label={tx("Kya kharcha?", "Kya kharcha?")}
          value={description}
          onChangeText={setDescription}
          placeholder={tx(
            "Kiryana, labour, chai, kapde…",
            "Kiryana, labour, chai, kapde…",
          )}
        />
        <Input
          label={tx("Amount (Rs)", "Raqam (Rs)")}
          value={amount}
          onChangeText={setAmount}
          keyboardType="numeric"
          placeholder="500"
        />
        <Button
          title={tx("Save Kharcha", "Kharcha Save")}
          onPress={addRow}
          loading={submitting}
        />
      </Card>

      <View
        style={{
          backgroundColor: colors.primary,
          borderRadius: borderRadius.md,
          padding: spacing.base,
          marginBottom: spacing.base,
        }}
      >
        <Text style={{ color: "#fff", fontSize: 12 }}>
          {tx("Is flock ka kul kharcha", "This flock total")}
        </Text>
        <Text style={{ color: "#fff", fontSize: 24, fontWeight: "800" }}>
          Rs {fmt(grandTotal)}
        </Text>
      </View>

      {rows.map((r) => (
        <View
          key={r._id || r.id}
          style={{
            paddingVertical: 10,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.border,
          }}
        >
          <Text style={{ color: colors.text, fontWeight: "700" }}>
            {r.description}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
            {r.date} · Rs {fmt(r.amount)} · run {fmt(r.runningTotal)}
          </Text>
        </View>
      ))}

      {rows.length === 0 ? (
        <Text
          style={{ color: colors.textMuted, textAlign: "center", marginTop: 12 }}
        >
          {tx("Abhi koi entry nahi", "No entries yet")}
        </Text>
      ) : null}
    </ScrollView>
  );
}
