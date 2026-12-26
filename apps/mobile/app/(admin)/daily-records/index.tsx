import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { useTheme } from "../../../src/theme";
import { Button, Card, FormModal, Input, LoadingScreen } from "../../../src/components/ui";
import { showToast } from "../../../src/store/useToastStore";
import { DailyRecordActions } from "../../../src/components/dailyRecord/DailyRecordActions";
import { apiFetch, getCachedApiData } from "../../../src/api/client";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { recordMortality } from "@broiler/shared";

export default function AdminDailyRecordsScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const cachedRecords = getCachedApiData("/api/daily-records?scope=current");
  const [records, setRecords] = useState<any[]>(cachedRecords || []);
  const [excludedCount, setExcludedCount] = useState(0);
  const [loading, setLoading] = useState(!cachedRecords);
  const [refreshing, setRefreshing] = useState(false);
  // Admin add-entry: any shed with an active flock, server data only.
  const [sheds, setSheds] = useState<any[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selShedId, setSelShedId] = useState("");
  const [entryDate, setEntryDate] = useState(() =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(
      new Date(),
    ),
  );
  const [feedDay, setFeedDay] = useState("0");
  const [feedNight, setFeedNight] = useState("0");
  const [mortDay, setMortDay] = useState("0");
  const [mortNight, setMortNight] = useState("0");
  const [culls, setCulls] = useState("0");
  const [notes, setNotes] = useState("");

  // Sequence guard: only the latest load may apply. An earlier
  // in-flight load resolving after an edit refresh must not put
  // pre-edit rows/totals back on screen.
  const loadSeq = useRef(0);
  // While an optimistic edit/delete is in flight, no load may apply
  // pre-edit server rows over it. Cleared by handleChanged, which
  // then force-refreshes server truth.
  const optimisticPending = useRef(false);
  const loadRecords = async (force = false) => {
    if (optimisticPending.current) {
      setRefreshing(false);
      return;
    }
    const seq = ++loadSeq.current;
    try {
      // Flock-scoped like the dashboard: current flock only, so the
      // total here matches dashboard mortality. Old-flock rows are
      // excluded server-side and counted for the label below.
      // After an edit/delete/add the list must show server truth
      // immediately — forceRefresh bypasses the stale-while-
      // revalidate cache that kept old totals on screen.
      const res: any = await apiFetch("/api/daily-records?scope=current", {
        forceRefresh: force,
      });
      if (seq !== loadSeq.current) return;
      if (res.success && Array.isArray(res.data)) {
        setRecords(res.data);
        setExcludedCount(Number(res.excludedCount) || 0);
      }
    } catch (err) {
      console.warn("Failed to load daily records:", err);
    } finally {
      if (seq === loadSeq.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  // Edit/delete: totals recompute optimistically from the change
  // immediately, then server truth replaces the list (forceRefresh,
  // awaited). Totals are derived from `records`, so the optimistic
  // row update moves them in the same render — no stale totals
  // while the refresh is in flight.
  const applyOptimistic = (change: {
    type: "update" | "delete";
    id: string;
    payload?: any;
  }) => {
    optimisticPending.current = true;
    loadSeq.current += 1; // invalidate any in-flight pre-edit load
    if (change.type === "delete") {
      setRecords((prev) =>
        prev.filter((r) => String(r._id || r.id || "") !== change.id),
      );
    } else if (change?.type === "update" && change.payload) {
      const p = change.payload;
      setRecords((prev) =>
        prev.map((r) =>
          String(r._id || r.id || "") === change.id
            ? {
                ...r,
                feedUsedDayShiftBags: p.feedUsedDayShiftBags,
                feedUsedNightShiftBags: p.feedUsedNightShiftBags,
                feedUsedBags: p.feedUsedBags,
                feedUsedKg: p.feedUsedBags * 50,
                mortalityDayShift: p.mortalityDayShift,
                mortalityNightShift: p.mortalityNightShift,
                mortalityCount: p.mortalityCount,
                mortality24h: p.mortalityCount,
                culls: p.culls,
              }
            : r,
        ),
      );
    }
  };

  // After the server confirms (or fails): re-apply is idempotent,
  // then force-refresh server truth replaces the optimistic list.
  const handleChanged = async (change?: {
    type: "update" | "delete";
    id: string;
    payload?: any;
  }) => {
    if (change) applyOptimistic(change);
    optimisticPending.current = false;
    await loadRecords(true);
  };

  useEffect(() => {
    loadRecords();
    apiFetch("/api/sheds", { forceRefresh: true })
      .then((res: any) => {
        if (res.success && Array.isArray(res.data)) setSheds(res.data);
      })
      .catch(() => {});
  }, []);

  const selectedShed = sheds.find(
    (s) => String(s.id || s._id || "") === selShedId,
  );
  const selectedBatch = selectedShed?.currentBatch || null;

  const openAdd = () => {
    const first = sheds.find((s) => s.currentBatch);
    setSelShedId(String(first?.id || first?._id || ""));
    setAddOpen(true);
  };

  const saveEntry = async () => {
    if (!selectedShed || !selectedBatch) return;
    const batchId = String(selectedBatch.id || selectedBatch._id || "");
    const dateKey = entryDate.slice(0, 10);
    // Opening stock from AUTHENTIC SERVER data only (scope=current
    // records + sheds summary) — never local/mobile numbers.
    const flockRows = records.filter(
      (r) => String(r.batchId?.id || r.batchId?._id || r.batchId || "") === batchId,
    );
    const mortBefore = flockRows
      .filter((r) => String(r.date).slice(0, 10) < dateKey)
      .reduce((sum, r) => sum + recordMortality(r), 0);
    const liftedBefore = flockRows
      .filter((r) => String(r.date).slice(0, 10) < dateKey)
      .reduce((sum, r) => sum + (Number(r.liftedBirds) || 0), 0);
    const openingBirds = Math.max(
      0,
      (Number(selectedBatch.chicksPlaced) || 0) - mortBefore - liftedBefore,
    );
    const feedUsedOnOrAfter = flockRows
      .filter((r) => String(r.date).slice(0, 10) >= dateKey)
      .reduce((sum, r) => sum + (Number(r.feedUsedBags) || 0), 0);
    const openingFeedStockBags =
      (Number(selectedBatch.feedRemainingBags) || 0) + feedUsedOnOrAfter;
    const fd = Math.max(0, parseFloat(feedDay) || 0);
    const fn = Math.max(0, parseFloat(feedNight) || 0);
    const md = Math.max(0, parseInt(mortDay, 10) || 0);
    const mn = Math.max(0, parseInt(mortNight, 10) || 0);
    setSaving(true);
    try {
      const res: any = await apiFetch("/api/daily-records", {
        method: "POST",
        body: JSON.stringify({
          batchId,
          shedId: selShedId,
          date: dateKey,
          entrySection: "full",
          shift: "full",
          openingBirds,
          openingFeedStockBags,
          feedUsedDayShiftBags: fd,
          feedUsedNightShiftBags: fn,
          feedUsedBags: fd + fn,
          mortalityDayShift: md,
          mortalityNightShift: mn,
          mortalityCount: md + mn,
          culls: Math.max(0, parseInt(culls, 10) || 0),
          notes: notes || undefined,
        }),
      });
      if (!res.success) {
        showToast({
          type: "error",
          title: tx("Save Failed", "Save Nahi Hua"),
          message: res.error || res.message || "Save failed",
        });
        return;
      }
      setAddOpen(false);
      showToast({
        type: "success",
        title: tx("Entry Saved", "Entry Save Ho Gayi"),
        message: `${selectedShed.name || ""} • ${selectedBatch.batchNumber || ""} • ${dateKey}`,
      });
      await loadRecords(true);
    } finally {
      setSaving(false);
    }
  };

  // Calculations for summary stats
  // Shared guardrail: mortalityCount/mortality24h are one total.
  const totalMortality = records.reduce((sum, r) => sum + recordMortality(r), 0);
  const totalFeedBags = records.reduce(
    (sum, r) =>
      sum +
      (Number(r.feedUsedBags) ||
        (Number(r.feedUsedDayShiftBags) || 0) +
          (Number(r.feedUsedNightShiftBags) || 0)),
    0,
  );

  if (loading && records.length === 0) {
    return (
      <LoadingScreen
        message={tx("Loading Daily Flock Register...", "Rozana Flock Khata Register Load Ho Raha Hai...")}
        subMessage={tx("Fetching daily feed and mortality logs", "Rozana feed aur amwaat ka record...")}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        {
          padding: spacing.base,
          maxWidth: 1200,
          alignSelf: "center",
          width: "100%",
        },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadRecords(true);
          }}
          colors={[colors.primary]}
        />
      }
    >
      {/* ========================================================================= */}
      {/* 1. SCREEN HEADER */}
      {/* ========================================================================= */}
      <View style={{ marginBottom: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Ionicons name="newspaper-outline" size={26} color={colors.primary} />
          <Text
            style={{
              color: colors.text,
              fontSize: typography.sizes.xl,
              fontWeight: typography.weights.heavy,
            }}
          >
            {tx("Daily Flock Register", "Rozana Flock Khata Register")}
          </Text>
          <Text style={{ fontSize: 12, color: colors.textSecondary }}>
            {tx(
              `Current flock only — total dashboard se match karta hai.${excludedCount > 0 ? ` ${excludedCount} purani flock ki entries is total mein shamil nahi.` : ""}`,
              `Sirf current flock — total dashboard se match karta hai.${excludedCount > 0 ? ` ${excludedCount} purani flock ki entries is total mein shamil nahi.` : ""}`,
            )}
          </Text>
        </View>
        <View style={{ marginTop: 10, alignSelf: "flex-start" }}>
          <Button
            title={tx("+ Add Daily Entry", "+ Rozana Entry Daalein")}
            onPress={openAdd}
          />
        </View>
      </View>

      {/* ========================================================================= */}
      {/* 2. SUMMARY KPI ROW */}
      {/* ========================================================================= */}
      <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap", marginBottom: spacing.md }}>
        <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: "600" }}>{tx("TOTAL ENTRIES", "KUL ENTRIES")}</Text>
          <Text style={{ fontSize: 20, fontWeight: "800", color: colors.text, marginTop: 2 }}>
            {records.length} {tx("Days", "Din")}
          </Text>
        </View>

        <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: "600" }}>{tx("TOTAL MORTALITY", "KUL MORTALITY")}</Text>
          <Text style={{ fontSize: 20, fontWeight: "800", color: colors.danger, marginTop: 2 }}>
            {totalMortality.toLocaleString()} {tx("Birds", "Choozay")}
          </Text>
        </View>

        <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: "600" }}>{tx("TOTAL FEED CONSUMED", "KUL KHORAK")}</Text>
          <Text style={{ fontSize: 20, fontWeight: "800", color: "#3B82F6", marginTop: 2 }}>
            {totalFeedBags.toLocaleString()} {tx("Bags", "Borian")}
          </Text>
        </View>
      </View>

      {/* ========================================================================= */}
      {/* 3. DAILY FLOCK REGISTER TABLE */}
      {/* ========================================================================= */}
      <Card style={{ padding: 0, overflow: "hidden", borderColor: colors.border, borderWidth: 1 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={true} contentContainerStyle={{ minWidth: "100%" }}>
          <View style={{ minWidth: "100%", flex: 1 }}>
            {/* Table Header Row */}
            <View style={[styles.tableHeaderRow, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
              <Text style={[styles.headerCol, { width: 140, color: colors.textSecondary }]}>{tx("DATE & DAY", "TAREEKH AUR DIN")}</Text>
              <Text style={[styles.headerCol, { width: 180, color: colors.textSecondary }]}>{tx("SHED / FLOCK", "SHED / FLOCK")}</Text>
              <Text style={[styles.headerCol, { width: 110, textAlign: "center", color: colors.textSecondary }]}>{tx("MORTALITY", "MORTALITY")}</Text>
              <Text style={[styles.headerCol, { width: 130, textAlign: "center", color: colors.textSecondary }]}>{tx("FEED USED", "KHORAK")}</Text>
              <Text style={[styles.headerCol, { flex: 1, minWidth: 180, color: colors.textSecondary }]}>{tx("DIAGNOSIS / NOTES", "TAFSEELAT / NOTES")}</Text>
              <Text style={[styles.headerCol, { width: 100, textAlign: "center", color: colors.textSecondary }]}>{tx("ACT", "ACT")}</Text>
            </View>

            {/* Table Data Rows */}
            {records.length === 0 && !loading ? (
              <View style={{ padding: 30, alignItems: "center" }}>
                <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                  No daily records found.
                </Text>
              </View>
            ) : (
              records.map((record, index) => {
                const isEven = index % 2 === 0;
                const mort = recordMortality(record);
                const feed = record.feedUsedBags || 0;
                const feedKg = record.feedUsedKg || (feed * 50);

                return (
                  <View key={record._id || record.id || `rec-${index}`}>
                    <View
                      style={[
                        styles.tableDataRow,
                        {
                          backgroundColor: isEven ? colors.surface : colors.background,
                          borderBottomColor: colors.border,
                        },
                      ]}
                    >
                      {/* 1. Date & Day */}
                      <View style={{ width: 140, justifyContent: "center" }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text }}>
                            {record.date}
                          </Text>
                          <View style={{ backgroundColor: `${colors.primary}20`, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                            <Text style={{ fontSize: 10, fontWeight: "700", color: colors.primary }}>
                              D{(() => {
                                const placement = String(
                                  record.batchId?.placementDate || "",
                                ).slice(0, 10);
                                const dateKey = String(record.date || "").slice(0, 10);
                                return placement && dateKey
                                  ? Math.max(1, Math.floor((new Date(dateKey).getTime() - new Date(placement).getTime()) / 86400000) + 1)
                                  : record.ageInDays;
                              })()}
                            </Text>
                          </View>
                        </View>
                        <Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 1 }}>
                          {record.createdBy?.name ? `By: ${record.createdBy.name}` : ""}
                        </Text>
                      </View>

                      {/* 2. Shed / Flock — which shed this row belongs to */}
                      <View style={{ width: 180, justifyContent: "center" }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text }}>
                          {record.shedName ||
                            (record.shedNumber != null
                              ? `Shed ${record.shedNumber}`
                              : tx("Shed —", "Shed —"))}
                        </Text>
                        <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 1 }}>
                          {record.flockNumber || record.batchNumber || ""}
                        </Text>
                      </View>

                      {/* 3. Mortality */}
                      <View style={{ width: 110, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ fontSize: 15, fontWeight: "800", color: mort > 50 ? colors.danger : colors.text }}>
                          {mort}
                        </Text>
                        <Text style={{ fontSize: 10, color: colors.textMuted }}>Birds</Text>
                      </View>

                      {/* 3. Feed Used */}
                      <View style={{ width: 130, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ fontSize: 15, fontWeight: "800", color: "#3B82F6" }}>
                          {feed} Bags
                        </Text>
                        <Text style={{ fontSize: 10, color: colors.textMuted }}>
                          {feedKg.toLocaleString()} kg
                        </Text>
                      </View>

                      {/* 4. Notes / Diagnosis */}
                      <View style={{ flex: 1, minWidth: 180, justifyContent: "center", paddingRight: 8 }}>
                        <Text style={{ fontSize: 12, color: colors.text, fontWeight: "500" }} numberOfLines={2}>
                          {record.notes || "Normal"}
                        </Text>
                      </View>

                      {/* 5. Edit / Delete — entries are never locked */}
                      <View style={{ width: 100, alignItems: "center", justifyContent: "center" }}>
                        <DailyRecordActions
                          record={record}
                          tx={tx}
                          onOptimistic={applyOptimistic}
                          onChanged={handleChanged}
                        />
                      </View>
                    </View>

                  </View>
                );
              })
            )}
          </View>
        </ScrollView>
      </Card>

      <FormModal
        visible={addOpen}
        title={tx("Add Daily Entry", "Rozana Entry Daalein")}
        onClose={() => setAddOpen(false)}
      >
        <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textSecondary, marginBottom: 6 }}>
          {tx("SHED / FLOCK", "SHED / FLOCK")}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          {sheds.map((shed) => {
            const id = String(shed.id || shed._id || "");
            const batch = shed.currentBatch;
            const selected = id === selShedId;
            return (
              <TouchableOpacity
                key={id}
                disabled={!batch}
                onPress={() => setSelShedId(id)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: selected ? `${colors.primary}20` : colors.surface,
                  opacity: batch ? 1 : 0.45,
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text }}>
                  {shed.name || `Shed ${shed.shedNumber ?? ""}`}
                </Text>
                <Text style={{ fontSize: 11, color: colors.textMuted }}>
                  {batch ? batch.batchNumber : tx("No active flock", "Koi active flock nahi")}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Input label={tx("Date (YYYY-MM-DD)", "Tareekh (YYYY-MM-DD)")} value={entryDate} onChangeText={setEntryDate} />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}><Input label={tx("Feed Day (bags)", "Feed Din (borian)")} value={feedDay} onChangeText={setFeedDay} keyboardType="numeric" /></View>
          <View style={{ flex: 1 }}><Input label={tx("Feed Night (bags)", "Feed Raat (borian)")} value={feedNight} onChangeText={setFeedNight} keyboardType="numeric" /></View>
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}><Input label={tx("Mortality Day", "Mout Din")} value={mortDay} onChangeText={setMortDay} keyboardType="numeric" /></View>
          <View style={{ flex: 1 }}><Input label={tx("Mortality Night", "Mout Raat")} value={mortNight} onChangeText={setMortNight} keyboardType="numeric" /></View>
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}><Input label={tx("Culls", "Kaat")} value={culls} onChangeText={setCulls} keyboardType="numeric" /></View>
          <View style={{ flex: 1 }}><Input label={tx("Notes", "Notes")} value={notes} onChangeText={setNotes} /></View>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
          <Button title={tx("Cancel", "Radd Karein")} variant="ghost" onPress={() => setAddOpen(false)} />
          <Button title={tx("Save Entry", "Entry Save Karein")} loading={saving} onPress={saveEntry} />
        </View>
      </FormModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 50,
  },
  summaryCard: {
    flex: 1,
    minWidth: 140,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  tableHeaderRow: {
    flexDirection: "row",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1.5,
    width: "100%",
  },
  headerCol: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  tableDataRow: {
    flexDirection: "row",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    width: "100%",
  },
});
