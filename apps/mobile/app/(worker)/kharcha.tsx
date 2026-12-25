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
  FormModal,
  getTodayISO,
  addDaysToISO,
} from "../../src/components/ui";
import { apiFetch, getCachedApiData, subscribeToApiCache } from "../../src/api/client";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "../../src/store/useAuthStore";
import { resolveWorkerShed } from "../../src/utils/shedHelper";
// COMMENTED OUT — only used by flock picker UI
// import { Ionicons } from "@expo/vector-icons";

function fmt(n: number) {
  return Number(n || 0).toLocaleString("en-PK");
}

const styles = StyleSheet.create({
  thCell: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
    textAlign: "center",
    letterSpacing: 0.4,
  },
  tdCell: {
    fontSize: 11,
    textAlign: "center",
  },
});

/**
 * Worker farm-floor needs:
 * - Rozana blank kharcha (kiryana, labour, chhoti purchases) on THEIR active flock
 * - Flock is automatic (current active flock) — no picker
 * COMMENTED OUT: shed feed-baqi card + flock dropdown (see JSX below)
 * NOT: buyer khata, flock P&L, medicine purchase rates, warehouse buy
 */
export default function WorkerKharchaScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);
  const { user } = useAuthStore();
  const { shedName } = resolveWorkerShed(user);

  const cachedOverview = getCachedApiData("/api/sheets/worker-overview");
  const [flocks, setFlocks] = useState<any[]>(cachedOverview?.flocks || []);
  const [batchId, setBatchId] = useState(cachedOverview?.batchId || "");
  // COMMENTED OUT — feed baqi card state (kept for restore)
  const [, setShedFeed] = useState<any | null>(null);
  const [rows, setRows] = useState<any[]>(cachedOverview?.kharcha || []);
  const [grandTotal, setGrandTotal] = useState(Number(cachedOverview?.grandTotal) || 0);
  const [loading, setLoading] = useState(!cachedOverview);
  const [refreshing, setRefreshing] = useState(false);
  const [date, setDate] = useState(getTodayISO());
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // Kharcha entry form opens as a pop-up (FormModal); totals/table stay on screen.
  const [showKharchaForm, setShowKharchaForm] = useState(false);
  // COMMENTED OUT — flock picker UI (expense always uses active flock)
  // const [showFlockPicker, setShowFlockPicker] = useState(false);

  const selectedFlock = flocks.find((f) => f.batchId === batchId);
  const activeFlocks = flocks.filter((f) => f.status === "active");

  const applyOverview = (payload: any, preferBatch?: string) => {
    const list = payload?.flocks || [];
    setFlocks(list);
    setShedFeed(payload?.shedFeed || null);
    // Always bind to current active flock — no manual flock pick
    const active =
      list.find((f: any) => f.status === "active") ||
      list.find((f: any) => f.batchId === payload?.batchId) ||
      list[0];
    const nextBatch =
      (preferBatch && list.some((f: any) => f.batchId === preferBatch)
        ? preferBatch
        : null) ||
      active?.batchId ||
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
      const res = await apiFetch(`/api/sheets/worker-overview${q}`);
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
    const unsub = subscribeToApiCache(
      "/api/sheets/worker-overview",
      (data) => data && applyOverview(data),
    );
    return unsub;
  }, []);

  const addRow = async () => {
    const amt = Number(amount);
    // Resolve active flock at save time (common sense — no picker)
    const activeId =
      batchId ||
      activeFlocks[0]?.batchId ||
      flocks[0]?.batchId ||
      "";
    if (!activeId) {
      showToast({
        type: "error",
        title: tx(
          "Is shed pe active flock nahi mila",
          "No active flock on this shed",
        ),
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
          batchId: activeId,
        }),
      });
      if (res.success) {
        setDescription("");
        setAmount("");
        setBatchId(activeId);
        showToast({ type: "success", title: tx("Save ho gaya", "Saved") });
        setShowKharchaForm(false);
        await loadKharcha(activeId);
      } else {
        showToast({ type: "error", title: res.error || "Failed" });
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingScreen />;

  // COMMENTED OUT — feed baqi card (image UI)
  // const remaining =
  //   shedFeed?.latestClosingFeedStockBags != null
  //     ? shedFeed.latestClosingFeedStockBags
  //     : shedFeed?.estimatedRemainingBags;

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
          `${shedName} — current flock pe rozana kharcha.`,
          `${shedName} — current flock pe rozana kharcha.`,
        )}
      </Text>

      {/* ============================================================
          COMMENTED OUT — "Meri shed — feed baqi" card (per client)
          Restore by uncommenting this block.
      {shedFeed ? (
        <Card style={{ marginBottom: spacing.base, padding: spacing.base }}>
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 15 }}>
            {tx("Merí shed — feed baqi", "My shed — feed left")}
          </Text>
          ...
        </Card>
      ) : null}
          ============================================================ */}

      <Card style={{ marginBottom: spacing.base, padding: spacing.base }}>
        {/* Active flock label only — no picker (expense always on current flock) */}
        {selectedFlock?.label ? (
          <Text
            style={{
              fontSize: 12,
              color: colors.textSecondary,
              marginBottom: 10,
              fontWeight: "600",
            }}
          >
            {tx("Active flock: ", "Active flock: ")}
            {selectedFlock.label}
          </Text>
        ) : null}

        {/* ============================================================
            COMMENTED OUT — flock picker dropdown (per client)
            Expense always uses the shed's current active flock.
        <Text ...>{tx("Flock (apni shed)", ...)}</Text>
        <TouchableOpacity onPress={() => setShowFlockPicker(...)}>...</TouchableOpacity>
        {showFlockPicker ? ( ... flock list ... ) : null}
            ============================================================ */}

        <Button
          title={tx("+ Add Kharcha", "+ Kharcha Add Karein")}
          onPress={() => {
            setDate(getTodayISO());
            setDescription("");
            setAmount("");
            setShowKharchaForm(true);
          }}
        />
      </Card>

      {/* Kharcha entry form pop-up */}
      <FormModal
        visible={showKharchaForm}
        title={tx("Add Kharcha", "Kharcha Add Karein")}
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
      </FormModal>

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

      {/* Kharcha entries table */}
      <View
        style={{
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: borderRadius.md,
          overflow: "hidden",
        }}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1 }}
        >
          <View style={{ width: "100%", minWidth: 560 }}>
            {/* Header */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "#065F46",
                paddingVertical: 9,
                paddingHorizontal: 6,
              }}
            >
              <Text style={[styles.thCell, { width: 36 }]}>#</Text>
              <Text style={[styles.thCell, { width: 110 }]}>
                {tx("DATE", "TAREEKH")}
              </Text>
              <Text
                style={[
                  styles.thCell,
                  { flex: 1, textAlign: "left", paddingLeft: 8 },
                ]}
              >
                {tx("KHARCHA", "KHARCHA")}
              </Text>
              <Text
                style={[
                  styles.thCell,
                  { width: 110, textAlign: "right", paddingRight: 8 },
                ]}
              >
                {tx("AMOUNT (Rs)", "RAQAM (Rs)")}
              </Text>
              <Text
                style={[
                  styles.thCell,
                  { width: 120, textAlign: "right", paddingRight: 8 },
                ]}
              >
                {tx("KUL (Rs)", "KUL (Rs)")}
              </Text>
            </View>

            {/* Rows */}
            {rows.map((r, index) => (
              <View
                key={r._id || r.id || index}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  minHeight: 40,
                  paddingHorizontal: 6,
                  paddingVertical: 4,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.border,
                  backgroundColor:
                    index % 2 === 0 ? colors.card : colors.surface,
                }}
              >
                <Text
                  style={[
                    styles.tdCell,
                    { width: 36, color: colors.textMuted, fontWeight: "600" },
                  ]}
                >
                  {index + 1}
                </Text>
                <Text
                  style={[
                    styles.tdCell,
                    { width: 110, fontWeight: "800", color: colors.text },
                  ]}
                >
                  {String(r.date || "").slice(0, 10)}
                </Text>
                <Text
                  style={[
                    styles.tdCell,
                    {
                      flex: 1,
                      textAlign: "left",
                      paddingLeft: 8,
                      fontWeight: "700",
                      color: colors.text,
                    },
                  ]}
                >
                  {r.description}
                </Text>
                <Text
                  style={[
                    styles.tdCell,
                    {
                      width: 110,
                      textAlign: "right",
                      paddingRight: 8,
                      color: colors.text,
                    },
                  ]}
                >
                  {fmt(r.amount)}
                </Text>
                <Text
                  style={[
                    styles.tdCell,
                    {
                      width: 120,
                      textAlign: "right",
                      paddingRight: 8,
                      fontWeight: "800",
                      color: colors.text,
                    },
                  ]}
                >
                  {fmt(r.runningTotal)}
                </Text>
              </View>
            ))}

            {rows.length === 0 ? (
              <Text
                style={{
                  color: colors.textMuted,
                  textAlign: "center",
                  paddingVertical: 16,
                }}
              >
                {tx("Abhi koi entry nahi", "No entries yet")}
              </Text>
            ) : (
              /* Footer total */
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  minHeight: 40,
                  paddingHorizontal: 6,
                  paddingVertical: 4,
                  backgroundColor: colors.surface,
                }}
              >
                <Text
                  style={[
                    styles.tdCell,
                    {
                      flex: 1,
                      textAlign: "right",
                      paddingRight: 8,
                      fontWeight: "800",
                      color: colors.text,
                    },
                  ]}
                >
                  {tx("Kul Kharcha", "Total")}
                </Text>
                <Text
                  style={[
                    styles.tdCell,
                    {
                      width: 110,
                      textAlign: "right",
                      paddingRight: 8,
                      fontWeight: "800",
                      color: colors.text,
                    },
                  ]}
                >
                  {fmt(grandTotal)}
                </Text>
                <Text style={[styles.tdCell, { width: 120 }]} />
              </View>
            )}
          </View>
        </ScrollView>
      </View>
    </ScrollView>
  );
}
