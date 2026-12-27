// TEMPORARILY COMMENTED OUT 2026-12-27 (owner: "daily records wala
// page comment out kar do filhal k liye").
//
// The Daily Records page is disabled for now: the admin nav item in
// (admin)/_layout.tsx and the "Daily Logs" button in sheds/[id].tsx
// are commented out, and this route redirects to the Dashboard so a
// direct /daily-records URL does not show the register. Backend
// daily-records API, worker Daily Entry and all data are untouched.
//
// RESTORE (one step): delete this redirect component + header, then
// uncomment the original page code below (strip the leading "// "
// from every line). The same original is also in git history at
// commit 20b31c9. Then uncomment the nav item and Daily Logs button.
import React from "react";
import { Redirect } from "expo-router";

export default function AdminDailyRecordsScreen() {
  return <Redirect href={"/(admin)/dashboard" as any} />;
}

// ------------------------------------------------------------------
// Original Daily Records page (per-shed cards redesign, 20b31c9),
// commented out 2026-12-27. Do not edit while commented; restore
// first, then change.
// ------------------------------------------------------------------
// import React, { useState, useEffect, useRef } from "react";
// import {
//   View,
//   Text,
//   ScrollView,
//   RefreshControl,
//   TouchableOpacity,
//   StyleSheet,
//   useWindowDimensions,
// } from "react-native";
// import { useTheme } from "../../../src/theme";
// import { Button, Card, FormModal, Input, LoadingScreen } from "../../../src/components/ui";
// import { showToast } from "../../../src/store/useToastStore";
// import { DailyRecordActions } from "../../../src/components/dailyRecord/DailyRecordActions";
// import { apiFetch } from "../../../src/api/client";
// import { Ionicons } from "@expo/vector-icons";
// import { useTranslation } from "react-i18next";
// import { recordMortality, flockDayNumber } from "@broiler/shared";
//
// export default function AdminDailyRecordsScreen() {
//   const { colors, typography, spacing, borderRadius } = useTheme();
//   const { width } = useWindowDimensions();
//   const isMobile = width < 768;
//   const { t, i18n } = useTranslation();
//   const isUrdu = i18n.language === "ur";
//   const tx = (en: string, ur: string) => (isUrdu ? ur : en);
//
//   // Authentic server data only: no cache-seeded rows presented as
//   // current. Loading until the server answers.
//   const [records, setRecords] = useState<any[]>([]);
//   const [loading, setLoading] = useState(true);
//   const [loadError, setLoadError] = useState(false);
//   const [tableLoading, setTableLoading] = useState(false);
//   // Shed card selected in the register (view), separate from the
//   // add-entry form selection below.
//   const [viewShedId, setViewShedId] = useState("");
//   const [refreshing, setRefreshing] = useState(false);
//   // Admin add-entry: any shed with an active flock, server data only.
//   const [sheds, setSheds] = useState<any[]>([]);
//   const [addOpen, setAddOpen] = useState(false);
//   const [saving, setSaving] = useState(false);
//   const [selShedId, setSelShedId] = useState("");
//   const [entryDate, setEntryDate] = useState(() =>
//     new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(
//       new Date(),
//     ),
//   );
//   const [feedDay, setFeedDay] = useState("0");
//   const [feedNight, setFeedNight] = useState("0");
//   const [mortDay, setMortDay] = useState("0");
//   const [mortNight, setMortNight] = useState("0");
//   const [culls, setCulls] = useState("0");
//   const [notes, setNotes] = useState("");
//
//   // Sequence guard: only the latest load may apply. An earlier
//   // in-flight load resolving after an edit refresh must not put
//   // pre-edit rows/totals back on screen.
//   const loadSeq = useRef(0);
//   // While an optimistic edit/delete is in flight, no load may apply
//   // pre-edit server rows over it. Cleared by handleChanged, which
//   // then force-refreshes server truth.
//   const optimisticPending = useRef(false);
//   const loadRecords = async (force = false) => {
//     if (optimisticPending.current) {
//       setRefreshing(false);
//       return;
//     }
//     const seq = ++loadSeq.current;
//     try {
//       // Flock-scoped like the dashboard: current flock only, so the
//       // total here matches dashboard mortality. Old-flock rows are
//       // excluded server-side and counted for the label below.
//       // After an edit/delete/add the list must show server truth
//       // immediately — forceRefresh bypasses the stale-while-
//       // revalidate cache that kept old totals on screen.
//       const res: any = await apiFetch("/api/daily-records?scope=current", {
//         forceRefresh: force,
//       });
//       if (seq !== loadSeq.current) return;
//       if (res.success && Array.isArray(res.data)) {
//         setRecords(res.data);
//         setLoadError(false);
//       } else if (seq === loadSeq.current) {
//         setLoadError(true);
//       }
//     } catch (err) {
//       console.warn("Failed to load daily records:", err);
//       if (seq === loadSeq.current) setLoadError(true);
//     } finally {
//       if (seq === loadSeq.current) {
//         setLoading(false);
//         setRefreshing(false);
//       }
//     }
//   };
//
//   // Edit/delete: totals recompute optimistically from the change
//   // immediately, then server truth replaces the list (forceRefresh,
//   // awaited). Totals are derived from `records`, so the optimistic
//   // row update moves them in the same render — no stale totals
//   // while the refresh is in flight.
//   const applyOptimistic = (change: {
//     type: "update" | "delete";
//     id: string;
//     payload?: any;
//   }) => {
//     optimisticPending.current = true;
//     loadSeq.current += 1; // invalidate any in-flight pre-edit load
//     if (change.type === "delete") {
//       setRecords((prev) =>
//         prev.filter((r) => String(r._id || r.id || "") !== change.id),
//       );
//     } else if (change?.type === "update" && change.payload) {
//       const p = change.payload;
//       setRecords((prev) =>
//         prev.map((r) =>
//           String(r._id || r.id || "") === change.id
//             ? {
//                 ...r,
//                 feedUsedDayShiftBags: p.feedUsedDayShiftBags,
//                 feedUsedNightShiftBags: p.feedUsedNightShiftBags,
//                 feedUsedBags: p.feedUsedBags,
//                 mortalityDayShift: p.mortalityDayShift,
//                 mortalityNightShift: p.mortalityNightShift,
//                 mortalityCount: p.mortalityCount,
//                 mortality24h: p.mortalityCount,
//                 culls: p.culls,
//               }
//             : r,
//         ),
//       );
//     }
//   };
//
//   // After the server confirms (or fails): re-apply is idempotent,
//   // then force-refresh server truth replaces the optimistic list.
//   const handleChanged = async (change?: {
//     type: "update" | "delete";
//     id: string;
//     payload?: any;
//   }) => {
//     if (change) applyOptimistic(change);
//     optimisticPending.current = false;
//     await loadRecords(true);
//   };
//
//   const loadSheds = async () => {
//     try {
//       const res: any = await apiFetch("/api/sheds", { forceRefresh: true });
//       if (res.success && Array.isArray(res.data)) {
//         setSheds(res.data);
//         // Default: first shed with an active flock (Shed 1), never a
//         // mixed all-sheds table.
//         setViewShedId((prev) => {
//           const valid = res.data.some(
//             (sh: any) => String(sh.id || sh._id || "") === prev,
//           );
//           if (valid) return prev;
//           const first =
//             res.data.find((sh: any) => sh.currentBatch) || res.data[0];
//           return String(first?.id || first?._id || "");
//         });
//       }
//     } catch {}
//   };
//
//   useEffect(() => {
//     loadRecords(true);
//     loadSheds();
//   }, []);
//
//   // Selecting a shed card: table shows loading, never the previous
//   // shed's rows as current, then fresh server rows for this shed.
//   const selectShed = async (id: string) => {
//     if (id === viewShedId) return;
//     setViewShedId(id);
//     setTableLoading(true);
//     try {
//       await loadRecords(true);
//     } finally {
//       setTableLoading(false);
//     }
//   };
//
//   const selectedShed = sheds.find(
//     (s) => String(s.id || s._id || "") === selShedId,
//   );
//   const selectedBatch = selectedShed?.currentBatch || null;
//
//   const openAdd = () => {
//     // Add defaults to the shed card currently selected.
//     const current = sheds.find(
//       (s) => String(s.id || s._id || "") === viewShedId && s.currentBatch,
//     );
//     const first = current || sheds.find((s) => s.currentBatch);
//     setSelShedId(String(first?.id || first?._id || ""));
//     setAddOpen(true);
//   };
//
//   const saveEntry = async () => {
//     if (!selectedShed || !selectedBatch) return;
//     const batchId = String(selectedBatch.id || selectedBatch._id || "");
//     const dateKey = entryDate.slice(0, 10);
//     // Opening stock from AUTHENTIC SERVER data only (scope=current
//     // records + sheds summary) — never local/mobile numbers.
//     const flockRows = records.filter(
//       (r) => String(r.batchId?.id || r.batchId?._id || r.batchId || "") === batchId,
//     );
//     const mortBefore = flockRows
//       .filter((r) => String(r.date).slice(0, 10) < dateKey)
//       .reduce((sum, r) => sum + recordMortality(r), 0);
//     const liftedBefore = flockRows
//       .filter((r) => String(r.date).slice(0, 10) < dateKey)
//       .reduce((sum, r) => sum + (Number(r.liftedBirds) || 0), 0);
//     const openingBirds = Math.max(
//       0,
//       (Number(selectedBatch.chicksPlaced) || 0) - mortBefore - liftedBefore,
//     );
//     const feedUsedOnOrAfter = flockRows
//       .filter((r) => String(r.date).slice(0, 10) >= dateKey)
//       .reduce((sum, r) => sum + (Number(r.feedUsedBags) || 0), 0);
//     const openingFeedStockBags =
//       (Number(selectedBatch.feedRemainingBags) || 0) + feedUsedOnOrAfter;
//     const fd = Math.max(0, parseFloat(feedDay) || 0);
//     const fn = Math.max(0, parseFloat(feedNight) || 0);
//     const md = Math.max(0, parseInt(mortDay, 10) || 0);
//     const mn = Math.max(0, parseInt(mortNight, 10) || 0);
//     setSaving(true);
//     try {
//       const res: any = await apiFetch("/api/daily-records", {
//         method: "POST",
//         body: JSON.stringify({
//           batchId,
//           shedId: selShedId,
//           date: dateKey,
//           entrySection: "full",
//           shift: "full",
//           openingBirds,
//           openingFeedStockBags,
//           feedUsedDayShiftBags: fd,
//           feedUsedNightShiftBags: fn,
//           feedUsedBags: fd + fn,
//           mortalityDayShift: md,
//           mortalityNightShift: mn,
//           mortalityCount: md + mn,
//           culls: Math.max(0, parseInt(culls, 10) || 0),
//           notes: notes || undefined,
//         }),
//       });
//       if (!res.success) {
//         showToast({
//           type: "error",
//           title: tx("Save Failed", "Save Nahi Hua"),
//           message: res.error || res.message || "Save failed",
//         });
//         return;
//       }
//       setAddOpen(false);
//       showToast({
//         type: "success",
//         title: tx("Entry Saved", "Entry Save Ho Gayi"),
//         message: `${selectedShed.name || ""} • ${selectedBatch.batchNumber || ""} • ${dateKey}`,
//       });
//       await loadRecords(true);
//     } finally {
//       setSaving(false);
//     }
//   };
//
//   // Per-shed register: entries belong to a shed only through its
//   // current active flock id (strict shed isolation; old/closed
//   // flock rows never enter another shed's table).
//   const feedOf = (r: any) =>
//     Number(r.feedUsedBags) ||
//     (Number(r.feedUsedDayShiftBags) || 0) +
//       (Number(r.feedUsedNightShiftBags) || 0);
//   const rowsForShed = (shed: any) => {
//     const batch = shed?.currentBatch;
//     if (!batch) return [];
//     const batchId = String(batch.id || batch._id || "");
//     const shedId = String(shed.id || shed._id || "");
//     return records.filter((r) => {
//       const rBatch = String(r.batchId?.id || r.batchId?._id || r.batchId || "");
//       const rShed = String(r.shedId?.id || r.shedId?._id || r.shedId || "");
//       return rBatch === batchId && (!rShed || rShed === shedId);
//     });
//   };
//   const viewShed =
//     sheds.find((s) => String(s.id || s._id || "") === viewShedId) || null;
//   const viewRows = viewShed ? rowsForShed(viewShed) : [];
//   const viewShedName = viewShed
//     ? viewShed.name || `Shed ${viewShed.shedNumber ?? ""}`
//     : "";
//   // Totals for the SELECTED shed/flock only.
//   const totalMortality = viewRows.reduce(
//     (sum, r) => sum + recordMortality(r),
//     0,
//   );
//   const totalFeedBags = viewRows.reduce((sum, r) => sum + feedOf(r), 0);
//
//   if (loading || sheds.length === 0) {
//     return (
//       <LoadingScreen
//         message={tx("Loading Daily Flock Register...", "Rozana Flock Khata Register Load Ho Raha Hai...")}
//         subMessage={tx("Fetching daily feed and mortality logs", "Rozana feed aur amwaat ka record...")}
//       />
//     );
//   }
//
//   return (
//     <ScrollView
//       contentContainerStyle={[
//         styles.container,
//         {
//           padding: spacing.base,
//           maxWidth: 1200,
//           alignSelf: "center",
//           width: "100%",
//         },
//       ]}
//       refreshControl={
//         <RefreshControl
//           refreshing={refreshing}
//           onRefresh={() => {
//             setRefreshing(true);
//             loadRecords(true);
//           }}
//           colors={[colors.primary]}
//         />
//       }
//     >
//       {/* ========================================================================= */}
//       {/* 1. SCREEN HEADER */}
//       {/* ========================================================================= */}
//       <View style={{ marginBottom: spacing.md }}>
//         <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
//           <Ionicons name="newspaper-outline" size={26} color={colors.primary} />
//           <Text
//             style={{
//               color: colors.text,
//               fontSize: typography.sizes.xl,
//               fontWeight: typography.weights.heavy,
//             }}
//           >
//             {tx("Daily Flock Register", "Rozana Flock Khata Register")}
//           </Text>
//         </View>
//         <View style={{ marginTop: 10, alignSelf: "flex-start" }}>
//           <Button
//             title={tx("+ Add Daily Entry", "+ Rozana Entry Daalein")}
//             onPress={openAdd}
//           />
//         </View>
//       </View>
//
//       {/* Shed cards: select a shed, its flock entries show below */}
//       {loadError && !tableLoading ? (
//         <View style={{ padding: 16, alignItems: "center", marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 8, backgroundColor: colors.surface }}>
//           <Text style={{ color: colors.danger, fontWeight: "700", marginBottom: 8 }}>
//             {tx("Could not load from server.", "Server se load nahi hua.")}
//           </Text>
//           <Button title={tx("Retry", "Dobara Try Karein")} onPress={() => { setLoading(true); loadRecords(true); loadSheds(); }} />
//         </View>
//       ) : null}
//       <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap", marginBottom: spacing.md }}>
//         {sheds.map((shed) => {
//           const id = String(shed.id || shed._id || "");
//           const batch = shed.currentBatch;
//           const selected = id === viewShedId;
//           const rows = rowsForShed(shed);
//           const mort = rows.reduce((sum, r) => sum + recordMortality(r), 0);
//           const feed = rows.reduce((sum, r) => sum + feedOf(r), 0);
//           const metric = (label: string, value: string) => (
//             <View style={{ minWidth: 62 }}>
//               <Text style={{ fontSize: 14, fontWeight: "800", color: colors.text }}>{value}</Text>
//               <Text style={{ fontSize: 9, color: colors.textMuted }}>{label}</Text>
//             </View>
//           );
//           return (
//             <TouchableOpacity
//               key={id}
//               onPress={() => selectShed(id)}
//               style={{
//                 flex: 1, minWidth: isMobile ? 150 : 200, padding: 12, borderRadius: 10,
//                 borderWidth: selected ? 2 : 1,
//                 borderColor: selected ? colors.primary : colors.border,
//                 backgroundColor: selected ? `${colors.primary}14` : colors.surface,
//               }}
//             >
//               <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
//                 <Text style={{ fontSize: 15, fontWeight: "800", color: colors.text }}>
//                   {shed.name || `Shed ${shed.shedNumber ?? ""}`}
//                 </Text>
//                 {selected ? <Ionicons name="checkmark-circle" size={18} color={colors.primary} /> : null}
//               </View>
//               <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2, marginBottom: 8 }}>
//                 {batch
//                   ? `${batch.batchNumber} • ${tx("Day", "Din")} ${batch.ageInDays ?? "—"}`
//                   : tx("No active flock", "Koi active flock nahi")}
//               </Text>
//               <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
//                 {metric(tx("Live Birds", "Zinda Choozay"), batch ? Number(batch.birdsRemaining ?? 0).toLocaleString() : "—")}
//                 {metric(tx("Entries", "Entries"), String(rows.length))}
//                 {metric(tx("Mortality", "Mortality"), mort.toLocaleString())}
//                 {metric(tx("Feed (bags)", "Feed (borian)"), feed.toLocaleString())}
//               </View>
//             </TouchableOpacity>
//           );
//         })}
//       </View>
//
//       {/* ========================================================================= */}
//       {/* 2. SUMMARY KPI ROW — selected shed only */}
//       {/* ========================================================================= */}
//       <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap", marginBottom: spacing.md }}>
//         <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
//           <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: "600" }}>{`${viewShedName} — ${tx("TOTAL ENTRIES", "KUL ENTRIES")}`}</Text>
//           <Text style={{ fontSize: 20, fontWeight: "800", color: colors.text, marginTop: 2 }}>
//             {viewRows.length} {tx("Days", "Din")}
//           </Text>
//         </View>
//
//         <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
//           <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: "600" }}>{`${viewShedName} — ${tx("TOTAL MORTALITY", "KUL MORTALITY")}`}</Text>
//           <Text style={{ fontSize: 20, fontWeight: "800", color: colors.danger, marginTop: 2 }}>
//             {totalMortality.toLocaleString()} {tx("Birds", "Choozay")}
//           </Text>
//         </View>
//
//         <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
//           <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: "600" }}>{`${viewShedName} — ${tx("TOTAL FEED CONSUMED", "KUL KHORAK")}`}</Text>
//           <Text style={{ fontSize: 20, fontWeight: "800", color: "#3B82F6", marginTop: 2 }}>
//             {totalFeedBags.toLocaleString()} {tx("Bags", "Borian")}
//           </Text>
//         </View>
//       </View>
//
//       {/* ========================================================================= */}
//       {/* 3. DAILY FLOCK REGISTER TABLE */}
//       {/* ========================================================================= */}
//       <Text style={{ fontSize: 15, fontWeight: "800", color: colors.text, marginBottom: 8 }}>
//         {viewShedName}
//         {viewShed?.currentBatch ? ` — ${viewShed.currentBatch.batchNumber} ${tx("entries", "entries")}` : ` — ${tx("no active flock", "koi active flock nahi")}`}
//       </Text>
//       <Card style={{ padding: 0, overflow: "hidden", borderColor: colors.border, borderWidth: 1 }}>
//         <ScrollView horizontal showsHorizontalScrollIndicator={true} contentContainerStyle={{ minWidth: "100%" }}>
//           <View style={{ minWidth: "100%", flex: 1 }}>
//             {/* Table Header Row */}
//             <View style={[styles.tableHeaderRow, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
//               <Text style={[styles.headerCol, { width: 140, color: colors.textSecondary }]}>{tx("DATE & DAY", "TAREEKH AUR DIN")}</Text>
//               <Text style={[styles.headerCol, { width: 110, textAlign: "center", color: colors.textSecondary }]}>{tx("MORTALITY", "MORTALITY")}</Text>
//               <Text style={[styles.headerCol, { width: 130, textAlign: "center", color: colors.textSecondary }]}>{tx("FEED USED", "KHORAK")}</Text>
//               <Text style={[styles.headerCol, { flex: 1, minWidth: 180, color: colors.textSecondary }]}>{tx("DIAGNOSIS / NOTES", "TAFSEELAT / NOTES")}</Text>
//               <Text style={[styles.headerCol, { width: 100, textAlign: "center", color: colors.textSecondary }]}>{tx("ACTIONS", "ACTIONS")}</Text>
//             </View>
//
//             {/* Table Data Rows */}
//             {tableLoading ? (
//               <View style={{ padding: 30, alignItems: "center" }}>
//                 <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
//                   {tx("Loading from server…", "Server se load ho raha hai…")}
//                 </Text>
//               </View>
//             ) : viewRows.length === 0 ? (
//               <View style={{ padding: 30, alignItems: "center" }}>
//                 <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
//                   {viewShed?.currentBatch
//                     ? tx("No entries yet for this shed.", "Is shed ki abhi koi entry nahi.")
//                     : tx("No active flock in this shed.", "Is shed mein koi active flock nahi.")}
//                 </Text>
//               </View>
//             ) : (
//               viewRows.map((record, index) => {
//                 const isEven = index % 2 === 0;
//                 const mort = recordMortality(record);
//                 const feed = record.feedUsedBags || 0;
//
//                 return (
//                   <View key={record._id || record.id || `rec-${index}`}>
//                     <View
//                       style={[
//                         styles.tableDataRow,
//                         {
//                           backgroundColor: isEven ? colors.surface : colors.background,
//                           borderBottomColor: colors.border,
//                         },
//                       ]}
//                     >
//                       {/* 1. Date & Day */}
//                       <View style={{ width: 140, justifyContent: "center" }}>
//                         <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
//                           <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text }}>
//                             {record.date}
//                           </Text>
//                           <View style={{ backgroundColor: `${colors.primary}20`, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
//                             <Text style={{ fontSize: 10, fontWeight: "700", color: colors.primary }}>
//                               D{flockDayNumber(
//                                 record.placementDate ||
//                                   record.batchId?.placementDate,
//                                 record.date,
//                               ) ?? "—"}
//                             </Text>
//                           </View>
//                         </View>
//                         <Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 1 }}>
//                           {record.createdBy?.name ? `By: ${record.createdBy.name}` : ""}
//                         </Text>
//                       </View>
//
//                       {/* 3. Mortality */}
//                       <View style={{ width: 110, alignItems: "center", justifyContent: "center" }}>
//                         <Text style={{ fontSize: 15, fontWeight: "800", color: mort > 50 ? colors.danger : colors.text }}>
//                           {mort}
//                         </Text>
//                         <Text style={{ fontSize: 10, color: colors.textMuted }}>Birds</Text>
//                       </View>
//
//                       {/* 3. Feed Used */}
//                       <View style={{ width: 130, alignItems: "center", justifyContent: "center" }}>
//                         <Text style={{ fontSize: 15, fontWeight: "800", color: "#3B82F6" }}>
//                           {feed} Bags
//                         </Text>
//                       </View>
//
//                       {/* 4. Notes / Diagnosis */}
//                       <View style={{ flex: 1, minWidth: 180, justifyContent: "center", paddingRight: 8 }}>
//                         <Text style={{ fontSize: 12, color: colors.text, fontWeight: "500" }} numberOfLines={2}>
//                           {record.notes || "Normal"}
//                         </Text>
//                       </View>
//
//                       {/* 5. Edit / Delete — entries are never locked */}
//                       <View style={{ width: 100, alignItems: "center", justifyContent: "center" }}>
//                         <DailyRecordActions
//                           record={record}
//                           tx={tx}
//                           onOptimistic={applyOptimistic}
//                           onChanged={handleChanged}
//                         />
//                       </View>
//                     </View>
//
//                   </View>
//                 );
//               })
//             )}
//           </View>
//         </ScrollView>
//       </Card>
//
//       <FormModal
//         visible={addOpen}
//         title={tx("Add Daily Entry", "Rozana Entry Daalein")}
//         onClose={() => setAddOpen(false)}
//       >
//         <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textSecondary, marginBottom: 6 }}>
//           {tx("SHED / FLOCK", "SHED / FLOCK")}
//         </Text>
//         <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
//           {sheds.map((shed) => {
//             const id = String(shed.id || shed._id || "");
//             const batch = shed.currentBatch;
//             const selected = id === selShedId;
//             return (
//               <TouchableOpacity
//                 key={id}
//                 disabled={!batch}
//                 onPress={() => setSelShedId(id)}
//                 style={{
//                   paddingHorizontal: 12,
//                   paddingVertical: 8,
//                   borderRadius: 8,
//                   borderWidth: 1,
//                   borderColor: selected ? colors.primary : colors.border,
//                   backgroundColor: selected ? `${colors.primary}20` : colors.surface,
//                   opacity: batch ? 1 : 0.45,
//                 }}
//               >
//                 <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text }}>
//                   {shed.name || `Shed ${shed.shedNumber ?? ""}`}
//                 </Text>
//                 <Text style={{ fontSize: 11, color: colors.textMuted }}>
//                   {batch ? batch.batchNumber : tx("No active flock", "Koi active flock nahi")}
//                 </Text>
//               </TouchableOpacity>
//             );
//           })}
//         </View>
//         <Input label={tx("Date (YYYY-MM-DD)", "Tareekh (YYYY-MM-DD)")} value={entryDate} onChangeText={setEntryDate} />
//         <View style={{ flexDirection: "row", gap: 10 }}>
//           <View style={{ flex: 1 }}><Input label={tx("Feed Day (bags)", "Feed Din (borian)")} value={feedDay} onChangeText={setFeedDay} keyboardType="numeric" /></View>
//           <View style={{ flex: 1 }}><Input label={tx("Feed Night (bags)", "Feed Raat (borian)")} value={feedNight} onChangeText={setFeedNight} keyboardType="numeric" /></View>
//         </View>
//         <View style={{ flexDirection: "row", gap: 10 }}>
//           <View style={{ flex: 1 }}><Input label={tx("Mortality Day", "Mout Din")} value={mortDay} onChangeText={setMortDay} keyboardType="numeric" /></View>
//           <View style={{ flex: 1 }}><Input label={tx("Mortality Night", "Mout Raat")} value={mortNight} onChangeText={setMortNight} keyboardType="numeric" /></View>
//         </View>
//         <View style={{ flexDirection: "row", gap: 10 }}>
//           <View style={{ flex: 1 }}><Input label={tx("Culls", "Kaat")} value={culls} onChangeText={setCulls} keyboardType="numeric" /></View>
//           <View style={{ flex: 1 }}><Input label={tx("Notes", "Notes")} value={notes} onChangeText={setNotes} /></View>
//         </View>
//         <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
//           <Button title={tx("Cancel", "Radd Karein")} variant="ghost" onPress={() => setAddOpen(false)} />
//           <Button title={tx("Save Entry", "Entry Save Karein")} loading={saving} onPress={saveEntry} />
//         </View>
//       </FormModal>
//     </ScrollView>
//   );
// }
//
// const styles = StyleSheet.create({
//   container: {
//     paddingBottom: 50,
//   },
//   summaryCard: {
//     flex: 1,
//     minWidth: 140,
//     padding: 12,
//     borderRadius: 8,
//     borderWidth: 1,
//   },
//   tableHeaderRow: {
//     flexDirection: "row",
//     paddingVertical: 10,
//     paddingHorizontal: 12,
//     borderBottomWidth: 1.5,
//     width: "100%",
//   },
//   headerCol: {
//     fontSize: 11,
//     fontWeight: "700",
//     letterSpacing: 0.5,
//   },
//   tableDataRow: {
//     flexDirection: "row",
//     paddingVertical: 12,
//     paddingHorizontal: 12,
//     borderBottomWidth: 1,
//     width: "100%",
//   },
// });
