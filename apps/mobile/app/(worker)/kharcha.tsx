import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, brandColors } from "../../src/theme";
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
import { apiFetch, subscribeToApiCache, beginPullRefresh } from "../../src/api/client";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "../../src/store/useAuthStore";
import { resolveWorkerShed } from "../../src/utils/shedHelper";
import { parseRsAmount } from "../../src/utils/parseRsAmount";
import { confirmAction } from "../../src/utils/confirmAction";
import { LoadMoreFooter, useVisibleCount } from "../../src/components/LoadMore";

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
 * - Worker can edit or delete a wrong entry on the active flock
 */
export default function WorkerKharchaScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);
  const { user } = useAuthStore();
  const { shedName } = resolveWorkerShed(user);

  // No cache seed: stale rows/total must never paint as current.
  // Loading until the server overview answers (owner rule).
  const [flocks, setFlocks] = useState<any[]>([]);
  const [batchId, setBatchId] = useState("");
  const [, setShedFeed] = useState<any | null>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [grandTotal, setGrandTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [date, setDate] = useState(getTodayISO());
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showKharchaForm, setShowKharchaForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const page = useVisibleCount([batchId]);

  const selectedFlock = flocks.find((f) => f.batchId === batchId);
  const activeFlocks = flocks.filter((f) => f.status === "active");

  const applyOverview = (payload: any, preferBatch?: string) => {
    const list = payload?.flocks || [];
    setFlocks(list);
    setShedFeed(payload?.shedFeed || null);
    // Assigned shed only (backend scopes list); empty shed = no flock.
    const active = list.find((f: any) => f.status === "active");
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
      const res = await apiFetch(`/api/sheets/worker-overview${q}`, {
        forceRefresh: true,
      });
      if (res.success) {
        applyOverview(res.data, preferBatch);
        setOffline(false);
      } else {
        setOffline(true);
      }
    } catch (e) {
      console.warn(e);
      setOffline(true);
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
    const unsub = subscribeToApiCache(
      "/api/sheets/worker-overview",
      (data) => data && applyOverview(data),
    );
    return unsub;
  }, []);

  const openAdd = () => {
    setEditingId(null);
    setDate(getTodayISO());
    setDescription("");
    setAmount("");
    setShowKharchaForm(true);
  };

  const openEdit = (row: any) => {
    setEditingId(String(row._id || row.id || ""));
    setDate(String(row.date || getTodayISO()).slice(0, 10));
    setDescription(String(row.description || ""));
    setAmount(String(row.amount ?? ""));
    setShowKharchaForm(true);
  };

  const removeRow = (row: any) => {
    const id = String(row._id || row.id || "");
    if (!id) return;
    confirmAction({
      title: tx("Delete expense?", "Kharcha delete karein?"),
      message: tx(
        `Delete ${row.description || "this expense"} of Rs ${fmt(row.amount)}?`,
        `${row.description || "Yeh kharcha"} Rs ${fmt(row.amount)} delete karein?`,
      ),
      confirmLabel: tx("Delete", "Delete"),
      cancelLabel: tx("Cancel", "Cancel"),
      destructive: true,
      onConfirm: async () => {
        const res = await apiFetch(`/api/sheets/kharcha/${id}`, {
          method: "DELETE",
        });
        if (res.success) {
          showToast({ type: "success", title: tx("Deleted", "Delete ho gaya") });
          await loadKharcha(batchId);
        } else {
          showToast({ type: "error", title: res.error || tx("Delete failed", "Delete nahi hua") });
        }
      },
    });
  };

  const addRow = async () => {
    const amt = parseRsAmount(amount);
    const activeId = activeFlocks[0]?.batchId || "";
    if (!activeId) {
      showToast({
        type: "error",
        title: tx(
          "No active flock on this shed",
          "Is shed pe active flock nahi mila",
        ),
      });
      return;
    }
    if (!description.trim() || !Number.isFinite(amt) || amt <= 0) {
      showToast({
        type: "error",
        title: tx("Enter description + amount", "Description + amount likho"),
      });
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        date,
        description: description.trim(),
        amount: amt,
        batchId: activeId,
      };
      const res = editingId
        ? await apiFetch(`/api/sheets/kharcha/${editingId}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          })
        : await apiFetch("/api/sheets/kharcha", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      if (res.success) {
        setDescription("");
        setAmount("");
        setEditingId(null);
        setBatchId(activeId);
        showToast({
          type: "success",
          title: editingId
            ? tx("Updated", "Update ho gaya")
            : tx("Saved", "Save ho gaya"),
        });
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
            beginPullRefresh(); // pull = server-fresh, bypass 3-min cache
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
        {tx("Worker Expense", "Worker Kharcha")}
      </Text>
      {offline && (
        <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: "600", marginTop: 4 }}>
          {tx(
            "Offline — server data did not arrive; figures below may be old.",
            "Offline — server se data nahi aya, ye purana ho sakta hai.",
          )}
        </Text>
      )}
      {/* Subtitle removed (owner 2026-12-29): "Shed 1 — daily expenses for the current flock." EN/UR preserved commented.
      <Text
        style={{
          color: colors.textSecondary,
          fontSize: typography.sizes.sm,
          marginTop: 4,
          marginBottom: spacing.md,
        }}
      >
        {tx(
          `${shedName} — daily expenses for the current flock.`,
          `${shedName} — current flock pe rozana kharcha.`,
        )}
      </Text> */}

      <Card style={{ marginBottom: spacing.base, padding: spacing.base }}>
        {/* Active flock line removed (owner 2026-12-29): "Active flock: FLOCK-2026-COBB-01 · Shed 1 · Day 2 (active)" preserved commented.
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
        ) : null} */}

        <Button
          title={tx("+ Add Expense", "+ Kharcha Add Karein")}
          onPress={openAdd}
        />
      </Card>

      <FormModal
        visible={showKharchaForm}
        title={
          editingId
            ? tx("Edit Expense", "Kharcha Edit Karein")
            : tx("Add Expense", "Kharcha Add Karein")
        }
        onClose={() => {
          setShowKharchaForm(false);
          setEditingId(null);
        }}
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
          label={tx("What expense?", "Kya kharcha?")}
          value={description}
          onChangeText={setDescription}
          placeholder={tx(
            "Groceries, labour, tea, clothes…",
            "Kiryana, labour, chai, kapde…",
          )}
        />
        <Input
          label={tx("Amount (Rs)", "Raqam (Rs)")}
          value={amount}
          onChangeText={setAmount}
          keyboardType="numeric"
        />
        <Button
          title={
            editingId
              ? tx("Save Changes", "Tabdeeli Save Karein")
              : tx("Save Expense", "Kharcha Save")
          }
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
          {tx("This flock total", "Is flock ka kul kharcha")}
        </Text>
        <Text style={{ color: "#fff", fontSize: 24, fontWeight: "800" }}>
          Rs {fmt(grandTotal)}
        </Text>
      </View>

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
          showsHorizontalScrollIndicator
          contentContainerStyle={{ flexGrow: 1 }}
        >
          <View style={{ width: "100%", minWidth: 520 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: brandColors.primaryDarker,
                paddingVertical: 9,
                paddingHorizontal: 6,
              }}
            >
              <Text style={[styles.thCell, { width: 28 }]}>#</Text>
              <Text style={[styles.thCell, { width: 88 }]}>
                {tx("DATE", "TAREEKH")}
              </Text>
              <Text
                style={[
                  styles.thCell,
                  { flex: 1, textAlign: "left", paddingLeft: 6 },
                ]}
              >
                {tx("EXPENSE", "KHARCHA")}
              </Text>
              <Text style={[styles.thCell, { width: 72, textAlign: "right" }]}>
                {tx("AMOUNT", "RAQAM")}
              </Text>
              <Text style={[styles.thCell, { width: 78, textAlign: "right" }]}>
                {tx("TOTAL", "KUL")}
              </Text>
              <Text style={[styles.thCell, { width: 64 }]}>
                {tx("EDIT", "EDIT")}
              </Text>
            </View>

            {rows.slice(0, page.visibleCount).map((r, index) => (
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
                    { width: 28, color: colors.textMuted, fontWeight: "600" },
                  ]}
                >
                  {index + 1}
                </Text>
                <Text
                  style={[
                    styles.tdCell,
                    { width: 88, fontWeight: "800", color: colors.text },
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
                      paddingLeft: 6,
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
                    { width: 72, textAlign: "right", color: colors.text },
                  ]}
                >
                  {fmt(r.amount)}
                </Text>
                <Text
                  style={[
                    styles.tdCell,
                    {
                      width: 78,
                      textAlign: "right",
                      fontWeight: "800",
                      color: colors.text,
                    },
                  ]}
                >
                  {fmt(r.runningTotal)}
                </Text>
                <View
                  style={{
                    width: 64,
                    flexDirection: "row",
                    justifyContent: "flex-end",
                    gap: 8,
                  }}
                >
                  <TouchableOpacity
                    onPress={() => openEdit(r)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="pencil-outline" size={16} color={colors.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => removeRow(r)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="trash-outline" size={16} color={colors.danger} />
                  </TouchableOpacity>
                </View>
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
                {tx("No entries yet", "Abhi koi entry nahi")}
              </Text>
            ) : (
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
                  {tx("Total", "Kul Kharcha")}
                </Text>
                <Text
                  style={[
                    styles.tdCell,
                    {
                      width: 78,
                      textAlign: "right",
                      fontWeight: "800",
                      color: colors.text,
                    },
                  ]}
                >
                  {fmt(grandTotal)}
                </Text>
                <Text style={[styles.tdCell, { width: 64 }]} />
              </View>
            )}
            <LoadMoreFooter shown={Math.min(page.visibleCount, rows.length)} total={rows.length} onLoadMore={page.loadMore} />
          </View>
        </ScrollView>
      </View>
    </ScrollView>
  );
}
