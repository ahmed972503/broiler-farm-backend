// TEMPORARILY COMMENTED OUT 2026-12-28 (owner: "reports and exports
// walay page ko comment out kar do").
//
// The Reports & Export page is disabled for now: the admin nav item
// in (admin)/_layout.tsx is commented out, the Dashboard "Reports"
// button and the shed "Full Report" button are commented out, and
// this route redirects to the Dashboard so a direct /reports URL
// does not show the page. Backend reports API, PDF export, all data
// and worker Today PDF exports are untouched.
//
// RESTORE (one step): delete this redirect component + header, then
// uncomment the original page code below (strip the leading "// "
// from every line). The same original is also in git history at
// commit 50043c1. Then uncomment the nav item in (admin)/_layout.tsx,
// the Dashboard "Reports" button in (admin)/dashboard.tsx and the
// shed "Full Report" button in (admin)/sheds/[id].tsx, and un-skip
// the reports describe block in
// src/__tests__/admin_dashboard_register.test.tsx.
import React from "react";
import { Redirect } from "expo-router";

export default function ReportsScreen() {
  return <Redirect href={"/(admin)/dashboard" as any} />;
}

// ------------------------------------------------------------------
// Original Reports & Export page (as of 50043c1), commented out
// 2026-12-28. Do not edit while commented; restore first, then change.
// ------------------------------------------------------------------
// import React, { useState, useEffect, useRef } from "react";
// import {
//   View,
//   Text,
//   ScrollView,
//   StyleSheet,
//   TouchableOpacity,
//   Alert,
//   Platform,
//   TextInput,
//   ActivityIndicator,
// } from "react-native";
// import { useTheme } from "../../../src/theme";
// import { Card, Badge, Button, showToast } from "../../../src/components/ui";
// import {
//   apiFetch,
//   API_BASE_URL,
//   getCachedApiData,
//   refreshSession,
// } from "../../../src/api/client";
// import { useAuthStore } from "../../../src/store/useAuthStore";
// import { Ionicons } from "@expo/vector-icons";
// import { useTranslation } from "react-i18next";
// import { showDialog } from "../../../src/components/ui/AppDialog";
// import { exportPdf } from "../../../src/utils/pdfExport";
// import {
//   filterActiveFlocks,
//   weekDateRange,
//   farmTodayStr,
// } from "@broiler/shared";
//
// // API ratio fields (trueFcr / farmMethodFcr / metrics.fcr): blank when the
// // API has no value yet (null / 0 / NaN) instead of showing a fake 0.00.
// const fmtRatio = (v: any): string => {
//   const n = Number(v);
//   return Number.isFinite(n) && n > 0 ? n.toFixed(2) : "-";
// };
// const fmtNum = (v: any): string => {
//   const n = Number(v);
//   return Number.isFinite(n) ? n.toLocaleString() : "-";
// };
// const escHtml = (v: any): string =>
//   String(v ?? "-")
//     .replace(/&/g, "&amp;")
//     .replace(/</g, "&lt;")
//     .replace(/>/g, "&gt;")
//     .replace(/"/g, "&quot;");
//
// // /api/batches returns newest first (createdAt desc) with shedId populated
// // as { name, shedNumber }, so batches[0] is the newest flock (e.g. COBB-04
// // in a later shed), not Shed 1. Default/import selection and chip order
// // must be shedNumber asc, then placementDate asc (Shed 1 / COBB-02 first).
// const batchShedNumber = (b: any): number => {
//   const direct = Number(
//     b?.shedNumber ??
//       (typeof b?.shedId === "object" ? b.shedId?.shedNumber : undefined),
//   );
//   if (Number.isFinite(direct) && direct > 0) return direct;
//   const name = String(
//     b?.shedName ||
//       (typeof b?.shedId === "object" ? b.shedId?.name : "") ||
//       b?.shed?.name ||
//       "",
//   );
//   const fromName = Number(name.match(/\d+/)?.[0]);
//   return Number.isFinite(fromName) && fromName > 0
//     ? fromName
//     : Number.MAX_SAFE_INTEGER;
// };
// const sortBatches = (list: any[]): any[] =>
//   [...(Array.isArray(list) ? list : [])].sort((a: any, b: any) => {
//     const byShed = batchShedNumber(a) - batchShedNumber(b);
//     if (byShed !== 0) return byShed;
//     const aPlaced = Date.parse(String(a?.placementDate || ""));
//     const bPlaced = Date.parse(String(b?.placementDate || ""));
//     const byPlaced =
//       (Number.isNaN(aPlaced) ? Number.MAX_SAFE_INTEGER : aPlaced) -
//       (Number.isNaN(bPlaced) ? Number.MAX_SAFE_INTEGER : bPlaced);
//     if (byPlaced !== 0) return byPlaced;
//     return String(a?.batchNumber || "").localeCompare(
//       String(b?.batchNumber || ""),
//     );
//   });
// const isActiveBatch = (b: any): boolean =>
//   String(b?.status || "").toLowerCase() === "active";
// // First ACTIVE batch in shed/placement order. Closed flocks never
// // appear in report pickers (owner rule 2026-12-25), so there is no
// // closed-flock fallback selection either.
// const defaultBatch = (list: any[]): any =>
//   sortBatches(filterActiveFlocks(list))[0] || null;
// const batchIdOf = (b: any): string => b?.id || b?._id || "";
//
// // Report endpoints wrap rows differently per report ({ ledger },
// // { sales, buyers }, bare array, { sheds }, ...). Accept every known
// // wrapper so PDF rows are not silently empty for a valid response.
// const reportRows = (data: any, keys: string[]): any[] => {
//   if (Array.isArray(data)) return data;
//   for (const key of keys) {
//     if (Array.isArray(data?.[key])) return data[key];
//   }
//   return [];
// };
//
// export default function ReportsScreen() {
//   const { colors, typography, spacing } = useTheme();
//   const { token } = useAuthStore();
//   const { t, i18n } = useTranslation();
//   const isUrdu = i18n.language === "ur";
//   const tx = (en: string, ur: string) => (isUrdu ? ur : en);
//
//   const cachedBatches = getCachedApiData("/api/batches?status=active");
//   const [batches, setBatches] = useState<any[]>(cachedBatches || []);
//   const [selectedBatchId, setSelectedBatchId] = useState(
//     () => batchIdOf(defaultBatch(cachedBatches || [])),
//   );
//   const [selectedReportType, setSelectedReportType] = useState("weekly_paper");
//   const [reportData, setReportData] = useState<any>(null);
//   const [partyLedgerData, setPartyLedgerData] = useState<any[]>([]);
//   // Table area starts in loading: never a blank gap or a stale table
//   // presented as current while the server answer is on its way.
//   const [loading, setLoading] = useState(true);
//   const [loadError, setLoadError] = useState<string | null>(null);
//   const loadSeqRef = useRef(0);
//
//   // CSV Import State
//   const [csvText, setCsvText] = useState("");
//   const [importResult, setImportResult] = useState<any>(null);
//   const [importing, setImporting] = useState(false);
//   // CSV import has its OWN flock selector (active flocks only); it must not
//   // silently reuse whatever flock another report tab happened to select.
//   const [importBatchId, setImportBatchId] = useState(
//     () =>
//       batchIdOf(
//         sortBatches(cachedBatches || []).find(isActiveBatch) || null,
//       ),
//   );
//   const [exportingCsv, setExportingCsv] = useState(false);
//   // Measured width of the table area inside the card. The inner table
//   // View sits in a horizontal ScrollView, where width:"100%" resolves
//   // against the scroll content (its minWidth), not the card — so on a
//   // wide screen the table stopped at minWidth with dead space right.
//   // Sizing it from the measured area stretches it to the full card
//   // width; below minWidth it keeps scrolling on narrow screens.
//   const [tableAreaWidth, setTableAreaWidth] = useState(0);
//   const onTableAreaLayout = (e: any) => {
//     const w = Math.round(e?.nativeEvent?.layout?.width || 0);
//     if (w > 0 && w !== tableAreaWidth) setTableAreaWidth(w);
//   };
//
//   // Chips + defaults in shedNumber/placement order, not API newest-first.
//   // App-side closed-flock filter too: a stale cache holding a closed
//   // flock must not resurrect it in the selector.
//   const sortedBatches = sortBatches(filterActiveFlocks(batches));
//   const activeBatches = sortedBatches;
//   const importBatch =
//     activeBatches.find((b: any) => (b.id || b._id) === importBatchId) ||
//     activeBatches[0] ||
//     null;
//   const effectiveImportBatchId = importBatch
//     ? importBatch.id || importBatch._id
//     : "";
//
//   useEffect(() => {
//     const fetchBatches = async () => {
//       const res = await apiFetch("/api/batches?status=active");
//       if (res.success && res.data) {
//         setBatches(res.data);
//         if (res.data.length > 0) {
//           // First active in shed/placement order (Shed 1), not newest.
//           // Keep a still-valid selection: resetting it here re-triggered
//           // the report effect and fetched the same report twice.
//           setSelectedBatchId((prev: string) =>
//             prev &&
//             res.data.some(
//               (b: any) => isActiveBatch(b) && batchIdOf(b) === prev,
//             )
//               ? prev
//               : batchIdOf(defaultBatch(res.data)),
//           );
//           const firstActive = sortBatches(res.data).find(isActiveBatch);
//           setImportBatchId((prev: string) =>
//             prev &&
//             res.data.some(
//               (b: any) => isActiveBatch(b) && batchIdOf(b) === prev,
//             )
//               ? prev
//               : batchIdOf(firstActive || null),
//           );
//         }
//       }
//     };
//     fetchBatches();
//   }, []);
//
//   const loadReport = async (type: string, batchIdOverride?: string) => {
//     const seq = ++loadSeqRef.current;
//     setSelectedReportType(type);
//     setLoading(true);
//     setLoadError(null);
//     setReportData(null);
//     setPartyLedgerData([]);
//     const bId = batchIdOverride || selectedBatchId;
//     const flockScoped =
//       type === "weekly_paper" || type === "daily_paper" || type === "batch";
//     if (flockScoped && !bId) {
//       // Flock list still loading; stay in loading state (the batches
//       // effect selects a flock, which re-triggers this load).
//       return;
//     }
//
//     try {
//       let endpoint = "";
//       if (type === "weekly_paper") {
//         endpoint = `/api/reports/weekly-summary/${bId}`;
//       } else if (type === "daily_paper") {
//         endpoint = `/api/reports/daily-register/${bId}`;
//       } else if (type === "party_ledger") {
//         endpoint = `/api/reports/feed-party-ledger`;
//       } else if (type === "batch") {
//         endpoint = `/api/reports/batch/${bId}`;
//       } else if (type === "sheds") {
//         endpoint = "/api/reports/sheds";
//       } else if (type === "feed") {
//         endpoint = "/api/reports/feed";
//       } else if (type === "expenses") {
//         endpoint = "/api/reports/expenses";
//       } else if (type === "sales") {
//         endpoint = "/api/reports/sales";
//       } else if (type === "wages") {
//         endpoint = "/api/reports/wages";
//       }
//
//       if (endpoint) {
//         const res = await apiFetch(endpoint, { forceRefresh: true });
//         if (seq !== loadSeqRef.current) return; // superseded switch
//         if (res.success && res.data) {
//           if (type === "party_ledger") {
//             // API shape: { transfers, ledger } (bare array also accepted).
//             const ledger = reportRows(res.data, [
//               "ledger",
//               "parties",
//               "partyLedger",
//               "data",
//             ]);
//             setPartyLedgerData(
//               ledger.map((p: any) => {
//                 const bagsReceived =
//                   p.bagsReceived ?? p.totalBagsIn ?? p.bagsIn ?? 0;
//                 const bagsGiven = p.bagsGiven ?? p.totalBagsOut ?? p.bagsOut ?? 0;
//                 return {
//                   partyName: p.partyName || p.name || p.party || "-",
//                   bagsReceived,
//                   bagsGiven,
//                   // Shared formula: net = given out - received in.
//                   netBalanceBags:
//                     p.netBalanceBags ??
//                     p.netBalance ??
//                     Number(bagsGiven || 0) - Number(bagsReceived || 0),
//                 };
//               }),
//             );
//             // Keep the raw payload too so PDF can fall back to it.
//             setReportData(res.data);
//           } else if (type === "weekly_paper") {
//             // Normalize { batch, weeks } → flat fields UI expects
//             setReportData({
//               ...res.data,
//               batchNumber: res.data.batch?.batchNumber || res.data.batchNumber,
//               chicksPlaced: res.data.batch?.chicksPlaced ?? res.data.chicksPlaced,
//               placementDate:
//                 res.data.batch?.placementDate || res.data.placementDate,
//               weeks: res.data.weeks || [],
//             });
//           } else {
//             setReportData(res.data);
//           }
//           return type === "weekly_paper" ? { ...res.data, batchNumber: res.data.batch?.batchNumber || res.data.batchNumber, chicksPlaced: res.data.batch?.chicksPlaced ?? res.data.chicksPlaced, placementDate: res.data.batch?.placementDate || res.data.placementDate, weeks: res.data.weeks || [] } : res.data;
//         } else {
//           setLoadError(res.error || "Failed to load report");
//         }
//       }
//     } catch (err: any) {
//       if (seq === loadSeqRef.current) {
//         setLoadError(err.message || "Failed to load report");
//       }
//     } finally {
//       if (seq === loadSeqRef.current) setLoading(false);
//     }
//   };
//
//   useEffect(() => {
//     if (
//       selectedBatchId &&
//       (selectedReportType === "weekly_paper" ||
//         selectedReportType === "daily_paper" ||
//         selectedReportType === "batch")
//     ) {
//       loadReport(selectedReportType, selectedBatchId);
//     }
//   }, [selectedBatchId]);
//
//   // Future-week guard: never display a week that has not started yet
//   // (placement date = Day 1, so week w starts on day (w-1)*7 + 1), even if
//   // the API ever returns pre-generated rows for upcoming weeks.
//   const visibleWeeks = (weeks: any[], placementDate?: string): any[] => {
//     const list = Array.isArray(weeks) ? weeks : [];
//     if (!placementDate) return list;
//     const placed = new Date(`${String(placementDate).slice(0, 10)}T00:00:00`);
//     if (Number.isNaN(placed.getTime())) return list;
//     const today = new Date();
//     today.setHours(0, 0, 0, 0);
//     const ageDays =
//       Math.floor((today.getTime() - placed.getTime()) / 86400000) + 1;
//     return list.filter((w: any) => (Number(w.weekNumber) - 1) * 7 < ageDays);
//   };
//
//   const handleExportCSV = async () => {
//     let path = "";
//     // Filename always carries flock code (when flock-scoped) + farm
//     // date, so successive exports never overwrite/confuse each other.
//     const today = farmTodayStr();
//     const flockCode =
//       activeBatches.find((b: any) => batchIdOf(b) === selectedBatchId)
//         ?.batchNumber || "";
//     const flockSuffix = flockCode ? `-${flockCode}` : "";
//     let fallbackName = `report-${today}.csv`;
//     if (selectedReportType === "weekly_paper" && selectedBatchId) {
//       path = `/api/reports/weekly-summary/${selectedBatchId}/csv`;
//       fallbackName = `weekly-summary${flockSuffix}-${today}.csv`;
//     } else if (selectedReportType === "daily_paper" && selectedBatchId) {
//       path = `/api/reports/daily-register/${selectedBatchId}/csv`;
//       fallbackName = `daily-register${flockSuffix}-${today}.csv`;
//     } else if (selectedReportType === "batch" && selectedBatchId) {
//       path = `/api/reports/batch/${selectedBatchId}/csv`;
//       fallbackName = `flock-report${flockSuffix}-${today}.csv`;
//     } else if (selectedReportType === "sheds") {
//       path = "/api/reports/sheds/csv";
//       fallbackName = `shed-comparison-${today}.csv`;
//     } else if (selectedReportType === "party_ledger") {
//       path = "/api/reports/feed-party-ledger/csv";
//       fallbackName = `feed-party-ledger-${today}.csv`;
//     } else if (selectedReportType === "feed") {
//       path = "/api/reports/feed/csv";
//       fallbackName = `feed-usage-${today}.csv`;
//     } else if (selectedReportType === "sales") {
//       path = "/api/reports/sales/csv";
//       fallbackName = `lifting-ledger-${today}.csv`;
//     }
//
//     if (!path) {
//       showToast({
//         type: "warning",
//         title: "Export Notice",
//         message: "CSV export is not available for this report.",
//       });
//       showDialog("Export", "CSV export is not available for this report.");
//       return;
//     }
//     if (exportingCsv) return;
//     setExportingCsv(true);
//     try {
//       // Authenticated fetch (Bearer token from the api client auth store) —
//       // window.open(url) carried no token and the API rejected it.
//       const fetchCsv = (authToken: string | null) =>
//         fetch(`${API_BASE_URL}${path}`, {
//           headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
//         });
//       let res = await fetchCsv(token);
//       if (res.status === 401 || res.status === 403) {
//         const refreshed = await refreshSession();
//         if (refreshed) res = await fetchCsv(refreshed);
//       }
//       if (!res.ok) {
//         let detail = `HTTP ${res.status}`;
//         try {
//           const body = await res.clone().json();
//           detail = body?.error || body?.message || detail;
//         } catch {
//           const text = await res.text().catch(() => "");
//           if (text) detail = text.slice(0, 200);
//         }
//         throw new Error(detail);
//       }
//       const blob = await res.blob();
//       if (!blob || blob.size === 0) throw new Error("Empty CSV file received");
//       const disposition = res.headers.get("content-disposition") || "";
//       const nameMatch = disposition.match(/filename="?([^";]+)"?/i);
//       // Flock-coded name wins; server name carries the raw batch id.
//       const fileName = flockCode
//         ? fallbackName
//         : nameMatch?.[1] || fallbackName;
//       const objectUrl = URL.createObjectURL(blob);
//       const link = document.createElement("a");
//       link.href = objectUrl;
//       link.download = fileName;
//       document.body.appendChild(link);
//       link.click();
//       link.remove();
//       setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
//       // Success toast ONLY after the file actually downloaded.
//       showToast({
//         type: "success",
//         title: "CSV Downloaded",
//         message: `${fileName} download ho gaya.`,
//       });
//     } catch (err: any) {
//       showToast({
//         type: "error",
//         title: "CSV Export Failed",
//         message: err?.message || "CSV download nahi ho saka. Dobara try karein.",
//       });
//       showDialog(
//         "CSV Export Failed",
//         err?.message || "CSV download nahi ho saka. Dobara try karein.",
//       );
//     } finally {
//       setExportingCsv(false);
//     }
//   };
//
//   // Real Print / Save PDF: formatted HTML print window (same pattern as the
//   // worker chooza/feed PDF generators), built only from API/shared values
//   // already on screen — no totals re-derived in the UI.
//   const handlePrintPDF = async () => {
//     // PDF must not say "load first" when the tab data has not landed
//     // yet: fetch the report fresh, then print from that payload.
//     let freshData: any = null;
//     if (!reportData) {
//       freshData = await loadReport(selectedReportType, selectedBatchId);
//     }
//     const pdfData = reportData || freshData;
//     let title = "Report";
//     let subtitle = "";
//     let headers: string[] = [];
//     let rows: string[][] = [];
//
//     if (selectedReportType === "weekly_paper" && pdfData) {
//       title = "Weekly Flock Summary (FCR)";
//       subtitle = `Batch: ${pdfData.batchNumber || "-"} • Placed Chicks: ${fmtNum(pdfData.chicksPlaced)}`;
//       headers = [
//         "Week", "Week Dates", "Total Chicks", "Remaining", "Wk Feed (B)",
//         "Tot Feed (B)", "Wk Mort", "Tot Mort", "Avg Wt (g)", "Tot Wt (kg)",
//         "TRUE FCR", "Farm method (kg/bag)",
//       ];
//       rows = visibleWeeks(pdfData.weeks, pdfData.placementDate).map(
//         (w: any) => [
//           `W${w.weekNumber}`,
//           w.dateRangeLabel ||
//             weekDateRange(pdfData.placementDate, w.weekNumber, farmTodayStr())
//               ?.label ||
//             "-",
//           fmtNum(w.totalChicks), fmtNum(w.remainingChicks),
//           fmtNum(w.weeklyFeedBags), fmtNum(w.totalFeedBags),
//           fmtNum(w.weeklyMortality), fmtNum(w.totalMortality),
//           w.averageWeightGrams ? `${fmtNum(w.averageWeightGrams)} g` : "-",
//           w.totalWeightKg ? `${fmtNum(w.totalWeightKg)} kg` : "-",
//           fmtRatio(w.trueFcr), fmtRatio(w.farmMethodFcr),
//         ],
//       );
//     } else if (selectedReportType === "daily_paper" && pdfData) {
//       title = "Daily Flock Register";
//       subtitle = `Batch: ${pdfData.batchNumber || "-"} • Chicks: ${fmtNum(pdfData.chicksPlaced)}`;
//       headers = [
//         "Date", "Day", "Op Feed", "Feed Day", "Feed Ngt", "24h Feed",
//         "Cum Feed", "Cls Feed", "Op Birds", "Mort Day", "Mort Ngt",
//         "24h Mort", "Cum Mort", "Cls Birds", "Feed Remarks",
//       ];
//       rows = (pdfData.rows || []).map((r: any) => [
//         String(r.date ?? "-"), fmtNum(r.dayNumber),
//         fmtNum(r.openingFeedStockBags), fmtNum(r.feedUsedDayBags),
//         fmtNum(r.feedUsedNightBags), fmtNum(r.totalFeed24hBags),
//         fmtNum(r.cumulativeFeedBags), fmtNum(r.closingFeedStockBags),
//         fmtNum(r.openingBirds), fmtNum(r.mortalityDay),
//         fmtNum(r.mortalityNight), fmtNum(r.totalMortality24h),
//         fmtNum(r.cumulativeMortality), fmtNum(r.closingBirds),
//         String(r.feedRemarks || "-"),
//       ]);
//     } else if (selectedReportType === "batch" && pdfData?.metrics) {
//       const m = pdfData.metrics;
//       title = "Flock Cost & P&L Record";
//       subtitle = `${pdfData.batch?.batchNumber || "-"} • ${pdfData.batch?.shedName || "-"} • ${fmtNum(pdfData.batch?.chicksPlaced)} chicks @ Rs. ${fmtNum(pdfData.batch?.chickRate)} • Status: ${String(pdfData.batch?.status || "-").toUpperCase()}`;
//       headers = ["Metric", "Value"];
//       rows = [
//         ["Chick Purchase Cost", `Rs. ${fmtNum(m.chickCost ?? pdfData.batch?.initialCost)}`],
//         ["Total Flock Expenses", `Rs. ${fmtNum(m.totalBatchCost)}`],
//         ["TRUE FCR", fmtRatio(m.fcr)],
//         ["Mortality (Birds)", fmtNum(m.totalMortality)],
//         ["Feed Consumed", `${fmtNum(m.totalFeedBags)} bags`],
//         ["Sales Revenue", `Rs. ${fmtNum(m.totalSalesRevenue)}`],
//         ["Net Profit", `Rs. ${fmtNum(m.netProfit)}`],
//         ["Birds Remaining", fmtNum(m.birdsRemaining)],
//         ...(Array.isArray(pdfData.expenses)
//           ? pdfData.expenses.map((e: any) => [
//               `${e.date || "-"} • ${e.category || "-"} • ${e.description || "-"}`,
//               `Rs. ${fmtNum(e.amount)}`,
//             ])
//           : []),
//       ];
//     } else if (selectedReportType === "party_ledger") {
//       title = "Feed Party Ledger (Bags)";
//       headers = ["Party", "Received (Bags)", "Given Out (Bags)", "Net Balance (Bags)"];
//       // Normalized state first; raw { ledger } payload as fallback.
//       const partyRows = partyLedgerData.length
//         ? partyLedgerData
//         : reportRows(pdfData, ["ledger", "parties", "partyLedger", "data"]);
//       rows = partyRows.map((p: any) => {
//         const received = p.bagsReceived ?? p.totalBagsIn ?? p.bagsIn ?? 0;
//         const given = p.bagsGiven ?? p.totalBagsOut ?? p.bagsOut ?? 0;
//         return [
//           String(p.partyName || p.name || p.party || "-"), fmtNum(received),
//           fmtNum(given),
//           fmtNum(
//             p.netBalanceBags ??
//               p.netBalance ??
//               Number(given || 0) - Number(received || 0),
//           ),
//         ];
//       });
//     } else if (selectedReportType === "sheds") {
//       title = "Shed Comparison";
//       headers = ["Shed", "Batch", "Placed", "Live", "Mortality", "Sold", "Feed (bags)", "Age (Days)"];
//       rows = reportRows(pdfData, ["sheds", "comparison", "data"]).map(
//         (sh: any) => [
//           String(sh.shedName || sh.name || sh.shed?.name || "-"),
//           String(sh.batchNumber || sh.batch?.batchNumber || "-"),
//           fmtNum(sh.chicksPlaced ?? sh.placed),
//           fmtNum(sh.birdsRemaining ?? sh.liveBirds ?? sh.remaining),
//           fmtNum(sh.cumulativeMortality ?? sh.totalMortality ?? sh.mortality),
//           `${fmtNum(sh.totalBirdsSold ?? sh.birdsSold ?? 0)}${sh.salesExceedPlaced ? " (exceeds placed!)" : ""}`,
//           fmtNum(sh.feedConsumedBags),
//           fmtNum(sh.ageInDays ?? sh.ageDays),
//         ],
//       );
//     } else if (selectedReportType === "feed") {
//       title = "Feed Usage Report";
//       headers = ["Metric", "Value"];
//       const feed =
//         pdfData && !Array.isArray(pdfData)
//           ? pdfData.summary || pdfData.totals || pdfData
//           : null;
//       rows = feed
//         ? [
//             ["Purchased", `${fmtNum(feed.totalPurchasedBags)} bags`],
//             ["Purchase Cost", `Rs. ${fmtNum(feed.totalPurchasedAmount)}`],
//             ["Issued to Sheds", `${fmtNum(feed.totalIssuedBags)} bags`],
//             ["Consumed", `${fmtNum(feed.totalConsumedBags)} bags`],
//           ]
//         : [];
//     } else if (selectedReportType === "sales") {
//       // API shape: { sales, buyers, grandTotal... } (bare array accepted).
//       const salesRows = reportRows(pdfData, [
//         "sales",
//         "lifting",
//         "records",
//         "data",
//       ]);
//       title = "Lifting / Sales Ledger";
//       headers = ["Date", "Buyer", "Birds Sold", "Live Weight (kg)", "Amount (Rs.)", "Payment"];
//       rows = salesRows.map((sale: any) => [
//         String(sale.date || sale.saleDate || sale.liftingDate || "-"),
//         String(
//           sale.buyerName ||
//             (typeof sale.buyer === "object" ? sale.buyer?.name : sale.buyer) ||
//             "Buyer",
//         ),
//         fmtNum(sale.birdsSold ?? sale.birds ?? sale.quantity),
//         fmtNum(
//           sale.totalLiveWeightKg ?? sale.liveWeightKg ?? sale.totalWeightKg,
//         ),
//         fmtNum(sale.totalAmount ?? sale.amount),
//         String(sale.paymentStatus || sale.status || "-"),
//       ]);
//     }
//
//     // Ledger/comparison reports print even when empty: an empty ledger is
//     // a valid report, not a "load first" error. Show a No records row.
//     if (
//       rows.length === 0 &&
//       [
//         "party_ledger",
//         "sheds",
//         "feed",
//         "sales",
//         "daily_paper",
//         "weekly_paper",
//         "batch",
//       ].includes(selectedReportType)
//     ) {
//       if (headers.length === 0) headers = ["Report", "Value"];
//       rows = [
//         [
//           "No records",
//           ...Array.from({ length: Math.max(0, headers.length - 1) }, () => "-"),
//         ],
//       ];
//     }
//
//     if (rows.length === 0) {
//       showToast({
//         type: "warning",
//         title: "PDF Export",
//         message: "Pehle report load karein, phir Print / Save PDF dabayein.",
//       });
//       showDialog(
//         "PDF Export",
//         "Pehle report load karein, phir Print / Save PDF dabayein.",
//       );
//       return;
//     }
//
//     const fullHtml = `<!DOCTYPE html>
// <html><head><title>${escHtml(title)}</title><style>
// @page { size: landscape; margin: 10mm; }
// body { font-family: 'Segoe UI', Arial, sans-serif; margin: 15px; color: #0f172a; font-size: 11px; }
// .header-box { text-align: center; border-bottom: 3px double #1e40af; padding-bottom: 8px; margin-bottom: 12px; }
// .farm-title { font-size: 20px; font-weight: 900; color: #1e40af; margin: 0; text-transform: uppercase; letter-spacing: 1px; }
// .subtitle { font-size: 13px; font-weight: 700; color: #334155; margin-top: 4px; }
// .meta-line { font-size: 11px; color: #64748b; margin-top: 4px; }
// table { width: 100%; border-collapse: collapse; text-align: center; font-size: 10.5px; }
// th { background-color: #1e40af; color: #ffffff; padding: 7px 4px; border: 1px solid #1d4ed8; font-weight: 800; font-size: 10px; }
// td { padding: 6px 4px; border: 1px solid #cbd5e1; }
// .signatures { margin-top: 30px; display: flex; justify-content: space-between; }
// .sign-box { text-align: center; border-top: 1px solid #000; width: 40%; padding-top: 5px; font-weight: bold; font-size: 11px; }
// </style></head><body>
// <div class="header-box">
// <h1 class="farm-title">${escHtml(getFarmName())}</h1>
// <div class="subtitle">${escHtml(title)}</div>
// ${subtitle ? `<div class="meta-line">${escHtml(subtitle)}</div>` : ""}
// <div class="meta-line">Printed On: ${escHtml(new Date().toLocaleDateString())}</div>
// </div>
// <table><thead><tr>${headers.map((h) => `<th>${escHtml(h)}</th>`).join("")}</tr></thead>
// <tbody>${rows
//       .map(
//         (r, idx) =>
//           `<tr style="background-color:${idx % 2 === 0 ? "#ffffff" : "#f8fafc"};">${r
//             .map((c) => `<td>${escHtml(c)}</td>`)
//             .join("")}</tr>`,
//       )
//       .join("")}</tbody></table>
// <div class="signatures"><div class="sign-box">Prepared By</div><div class="sign-box">Manager Signature</div></div>
// </body></html>`;
//
//     try {
//       const pdfResult = await exportPdf({ title, filename: "report.pdf", html: fullHtml });
//       if (pdfResult.web) {
//         showToast({
//           type: "success",
//           title: "PDF Ready",
//           message: "PDF download ho gayi hai.",
//         });
//       }
//     } catch (e: any) {
//       showToast({ type: "error", title: "PDF Export Failed", message: e?.message || "PDF export nahi hua." });
//       showDialog("PDF Export Failed", e?.message || "PDF export nahi hua, dobara try karein.");
//     }
//   };
//
//   const parseRegisterCsv = (raw: string) => {
//     const lines = raw
//       .split(/\r?\n/)
//       .map((l) => l.trim())
//       .filter(Boolean);
//     if (lines.length === 0) return [];
//     const startIdx = /date/i.test(lines[0]) ? 1 : 0;
//     const rows: any[] = [];
//     for (let i = startIdx; i < lines.length; i++) {
//       const cols = lines[i].split(",").map((c) => c.trim());
//       if (cols.length < 10) continue;
//       const n = (v: string) => {
//         const x = Number(v);
//         return Number.isFinite(x) ? x : 0;
//       };
//       rows.push({
//         date: cols[0],
//         dayNumber: n(cols[1]) || undefined,
//         openingFeedStockBags: n(cols[2]),
//         feedUsedDayShiftBags: n(cols[3]),
//         feedUsedNightShiftBags: n(cols[4]),
//         closingFeedStockBags: n(cols[5]),
//         openingBirds: n(cols[6]),
//         mortalityDayShift: n(cols[7]),
//         mortalityNightShift: n(cols[8]),
//         // cols[9] closingBirds is computed server-side
//         feedRemarks: cols[10] || undefined,
//         culls: 0,
//         liftedBirds: 0,
//       });
//     }
//     return rows;
//   };
//
//   const handleImportHistory = async () => {
//     if (!csvText.trim()) {
//       showToast({
//         type: "warning",
//         title: "Empty CSV",
//         message: "Please paste CSV rows into the text area first.",
//       });
//       showDialog("Error", "Please paste CSV rows into the text area first.");
//       return;
//     }
//     const batch = importBatch;
//     const shedId =
//       (typeof batch?.shedId === "object"
//         ? batch?.shedId?.id || batch?.shedId?._id
//         : batch?.shedId) || null;
//     if (!effectiveImportBatchId || !shedId) {
//       showToast({
//         type: "warning",
//         title: "Select Flock",
//         message: "CSV import ke liye pehle active flock select karein.",
//       });
//       showDialog(
//         "Select Flock",
//         "CSV import ke liye pehle active flock select karein.",
//       );
//       return;
//     }
//     const rows = parseRegisterCsv(csvText);
//     if (rows.length === 0) {
//       showToast({
//         type: "error",
//         title: "CSV Parse Failed",
//         message: "No valid rows found. Check column format.",
//       });
//       return;
//     }
//     setImporting(true);
//     setImportResult(null);
//     try {
//       const res = await apiFetch("/api/daily-records/import-history", {
//         method: "POST",
//         body: JSON.stringify({
//           batchId: effectiveImportBatchId,
//           shedId,
//           rows,
//         }),
//       });
//       if (res.success) {
//         const successCount =
//           res.data?.successCount ??
//           res.successCount ??
//           rows.length;
//         const errors = res.data?.errors || res.errors || [];
//         setImportResult({
//           importedRecords: successCount,
//           totalRows: rows.length,
//           errors,
//         });
//         showToast({
//           type: "success",
//           title: "Import Complete!",
//           message: `Processed ${rows.length} rows. Saved ${successCount} records.`,
//         });
//         showDialog(
//           "Import Complete",
//           `Processed ${rows.length} rows. Saved ${successCount} records.`,
//         );
//       } else {
//         showToast({
//           type: "error",
//           title: "Import Failed",
//           message: res.error || "Unable to import CSV",
//         });
//         showDialog("Import Failed", res.error || "Unable to import CSV");
//       }
//     } catch (err: any) {
//       showToast({
//         type: "error",
//         title: "Import Error",
//         message: err.message,
//       });
//       showDialog("Import Error", err.message);
//     } finally {
//       setImporting(false);
//     }
//   };
//
//   const feedReportData =
//     reportData && !Array.isArray(reportData)
//       ? reportData.summary || reportData.totals || reportData
//       : null;
//
//   return (
//     <ScrollView
//       contentContainerStyle={[
//         styles.container,
//         {
//           padding: spacing.base,
//           maxWidth: 1000,
//           alignSelf: "center",
//           width: "100%",
//         },
//       ]}
//     >
//       <View style={{ marginBottom: spacing.md }}>
//         <Text
//           testID="reports-header-title"
//           style={{
//             color: colors.text,
//             fontSize: typography.sizes.xl,
//             fontWeight: typography.weights.heavy,
//           }}
//         >
//           Reports & Register Registers (PDF & CSV)
//         </Text>
//
//       </View>
//
//       {/* Report Types Bar */}
//       <View style={styles.typesRow}>
//         {[
//           { key: "weekly_paper", label: "Weekly Summary (FCR)" },
//           { key: "daily_paper", label: "Daily Register (Paper)" },
//           { key: "party_ledger", label: "Feed Party Ledger" },
//           { key: "batch", label: "Flock P&L" },
//           { key: "sheds", label: "Shed Comparison" },
//           { key: "feed", label: "Feed Usage" },
//           { key: "sales", label: "Lifting Ledger" },
//           { key: "wages", label: "Staff Wages" },
//           { key: "csv_import", label: "CSV Import History" },
//         ].map((r) => (
//           <TouchableOpacity
//             key={r.key}
//             testID={`report-tab-${r.key}`}
//             onPress={() => {
//               if (r.key === "csv_import") {
//                 setSelectedReportType("csv_import");
//               } else {
//                 loadReport(r.key);
//               }
//             }}
//             style={[
//               styles.typeTab,
//               {
//                 backgroundColor:
//                   selectedReportType === r.key
//                     ? colors.primary
//                     : colors.surface,
//                 borderColor:
//                   selectedReportType === r.key ? colors.primary : colors.border,
//               },
//             ]}
//           >
//             <Text
//               style={{
//                 color:
//                   selectedReportType === r.key ? colors.white : colors.text,
//                 fontSize: 12,
//                 fontWeight: "700",
//               }}
//             >
//               {r.label}
//             </Text>
//           </TouchableOpacity>
//         ))}
//       </View>
//
//       {/* Batch selector for batch-specific reports */}
//       {(selectedReportType === "weekly_paper" ||
//         selectedReportType === "daily_paper" ||
//         selectedReportType === "batch") &&
//         activeBatches.length > 0 ? (
//         <View style={{ marginBottom: 12 }}>
//           <Text
//             style={{
//               color: colors.textSecondary,
//               fontSize: 12,
//               marginBottom: 4,
//             }}
//           >
//             Select Batch (Flock):
//           </Text>
//           <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
//             {activeBatches.map((b) => {
//               const bid = b.id || b._id;
//               const active = selectedBatchId === bid;
//               return (
//               <TouchableOpacity
//                 key={bid}
//                 onPress={() => setSelectedBatchId(bid)}
//                 style={[
//                   styles.batchChip,
//                   {
//                     backgroundColor: active
//                       ? colors.secondary
//                       : colors.surface,
//                     borderColor: active ? colors.secondary : colors.border,
//                   },
//                 ]}
//               >
//                 <Text
//                   style={{
//                     color: active ? colors.white : colors.text,
//                     fontSize: 12,
//                     fontWeight: "600",
//                   }}
//                 >
//                   {b.batchNumber} ({b.status})
//                 </Text>
//                 <Text
//                   style={{
//                     color: active ? "rgba(255,255,255,0.85)" : colors.textMuted,
//                     fontSize: 10,
//                     marginTop: 2,
//                   }}
//                 >
//                   {Number(b.chicksPlaced || 0).toLocaleString()} @ Rs.
//                   {Number(b.chickRate || 0)} = Rs.
//                   {Number(b.initialCost || 0).toLocaleString()}
//                 </Text>
//               </TouchableOpacity>
//               );
//             })}
//           </View>
//         </View>
//       ) : null}
//
//       {/* Export Action Bar */}
//       {selectedReportType !== "csv_import" && (
//         <View style={styles.exportBar}>
//           <Button
//             title={loading ? "Loading..." : exportingCsv ? "Downloading..." : "Download CSV"}
//             variant="outline"
//             size="sm"
//             onPress={handleExportCSV}
//             disabled={exportingCsv || loading || !!loadError}
//             style={{ flex: 1, minWidth: 140 }}
//           />
//           <Button
//             title={loading ? "Loading..." : "Print / Save PDF"}
//             variant="secondary"
//             size="sm"
//             onPress={handlePrintPDF}
//             disabled={loading || !!loadError}
//             style={{ flex: 1, minWidth: 140 }}
//           />
//         </View>
//       )}
//
//       {/* Loading / error state for the table area: never blank, never
//           the previous flock/report table, never "no data" before the
//           server confirms empty. */}
//       {selectedReportType !== "csv_import" && loading && (
//         <Card elevated style={{ marginTop: 8 }}>
//           <View
//             testID="reports-loading"
//             style={{ alignItems: "center", paddingVertical: 28 }}
//           >
//             <ActivityIndicator size="large" color={colors.primary} />
//             <Text
//               style={{
//                 color: colors.text,
//                 fontSize: 14,
//                 fontWeight: "700",
//                 marginTop: 12,
//               }}
//             >
//               Loading from server…
//             </Text>
//             <Text
//               style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}
//             >
//               Please wait. Report table server se aa rahi hai.
//             </Text>
//           </View>
//         </Card>
//       )}
//       {selectedReportType !== "csv_import" && !loading && loadError && (
//         <Card elevated style={{ marginTop: 8 }}>
//           <View testID="reports-load-error" style={{ paddingVertical: 16 }}>
//             <Text
//               style={{ color: colors.danger, fontSize: 14, fontWeight: "700" }}
//             >
//               Report load nahi hui
//             </Text>
//             <Text
//               style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}
//             >
//               {loadError}
//             </Text>
//             <Button
//               title="Retry"
//               variant="secondary"
//               size="sm"
//               onPress={() => loadReport(selectedReportType, selectedBatchId)}
//               style={{ marginTop: 12, alignSelf: "flex-start", minWidth: 120 }}
//             />
//           </View>
//         </Card>
//       )}
//
//       {/* 1. WEEKLY FLOCK SUMMARY VIEW (Weeks 1-6) */}
//       {selectedReportType === "weekly_paper" && reportData && (
//         <Card elevated style={{ marginTop: 8 }}>
//           <View style={{ marginBottom: 10 }}>
//             <Text
//               style={{ color: colors.primary, fontSize: 16, fontWeight: "800" }}
//             >
//               WEEKLY FLOCK SUMMARY (Paper Register Format)
//             </Text>
//             <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
//               Batch: {reportData.batchNumber} • Placed Chicks:{" "}
//               {reportData.chicksPlaced}
//             </Text>
//           </View>
//
//           {/* Metric clarification banner */}
//           <View
//             style={{
//               backgroundColor: "rgba(0,0,0,0.04)",
//               padding: 10,
//               borderRadius: 8,
//               marginBottom: 12,
//               borderLeftWidth: 4,
//               borderLeftColor: colors.primary,
//             }}
//           >
//             <Text
//               style={{ fontSize: 12, color: colors.text, fontWeight: "600" }}
//             >
//               ℹ️ Metric Standard:
//             </Text>
//             <Text
//               style={{
//                 fontSize: 11,
//                 color: colors.textSecondary,
//                 marginTop: 2,
//               }}
//             >
//               • <Text style={{ fontWeight: "700" }}>TRUE FCR:</Text> total feed
//               / total live weight (kg). Lower is better (target ~1.45 -
//               1.55).
//             </Text>
//             <Text style={{ fontSize: 11, color: colors.textSecondary }}>
//               • <Text style={{ fontWeight: "700" }}>Farm method:</Text> live
//               weight (kg) per bag of feed. Farm notebook legacy metric (~62.7 at
//               W1).
//             </Text>
//           </View>
//
//           {tableAreaWidth > 0 && tableAreaWidth < 840 ? (
//             <Text
//               style={{ color: colors.textMuted, fontSize: 10, marginBottom: 4 }}
//             >
//               Table side par scroll hoti hai →
//             </Text>
//           ) : null}
//           <View onLayout={onTableAreaLayout} style={{ width: "100%" }}>
//           <ScrollView
//             horizontal
//             showsHorizontalScrollIndicator={tableAreaWidth < 840}
//             style={{ width: "100%" }}
//           >
//             <View
//               style={{
//                 width: Math.max(tableAreaWidth, 840),
//                 minWidth: 840,
//               }}
//             >
//               {/* Header Row */}
//               <View
//                 style={[
//                   styles.gridHeaderRow,
//                   { backgroundColor: colors.primary },
//                 ]}
//               >
//                 <Text
//                   style={[styles.colHeader, { flex: 0.55, color: colors.white }]}
//                 >
//                   Week
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 2.2, color: colors.white }]}
//                 >
//                   Dates
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 0.85, color: colors.white }]}
//                 >
//                   Total Chicks
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 0.85, color: colors.white }]}
//                 >
//                   Remaining
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 0.85, color: colors.white }]}
//                 >
//                   Wk Feed (B)
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 0.85, color: colors.white }]}
//                 >
//                   Tot Feed (B)
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 0.7, color: colors.white }]}
//                 >
//                   Wk Mort
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 0.7, color: colors.white }]}
//                 >
//                   Tot Mort
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 0.85, color: colors.white }]}
//                 >
//                   Avg Wt (g)
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 0.95, color: colors.white }]}
//                 >
//                   Tot Wt (kg)
//                 </Text>
//                 <Text
//                   style={[
//                     styles.colHeader,
//                     { flex: 0.8, color: "#a7f3d0", fontWeight: "800" },
//                   ]}
//                 >
//                   TRUE FCR
//                 </Text>
//                 <Text
//                   style={[
//                     styles.colHeader,
//                     { flex: 1.0, color: "#fed7aa", fontWeight: "800" },
//                   ]}
//                 >
//                   Farm method
//                 </Text>
//               </View>
//
//               {/* Data Rows */}
//               {visibleWeeks(reportData.weeks, reportData.placementDate).map((w: any) => (
//                 <View
//                   key={w.weekNumber}
//                   style={[
//                     styles.gridDataRow,
//                     {
//                       backgroundColor:
//                         w.weekNumber % 2 === 0
//                           ? "rgba(0,0,0,0.02)"
//                           : "transparent",
//                     },
//                   ]}
//                 >
//                   <Text
//                     style={[styles.colCell, { flex: 0.55, fontWeight: "700" }]}
//                   >
//                     W{w.weekNumber}
//                   </Text>
//                   <Text style={[styles.colCell, { flex: 2.2, fontSize: 10 }]}>
//                     {w.dateRangeLabel ||
//                       weekDateRange(
//                         reportData.placementDate,
//                         w.weekNumber,
//                         farmTodayStr(),
//                       )?.label ||
//                       "-"}
//                   </Text>
//                   <Text style={[styles.colCell, { flex: 0.85 }]}>
//                     {w.totalChicks?.toLocaleString()}
//                   </Text>
//                   <Text
//                     style={[styles.colCell, { flex: 0.85, fontWeight: "600" }]}
//                   >
//                     {w.remainingChicks?.toLocaleString()}
//                   </Text>
//                   <Text style={[styles.colCell, { flex: 0.85 }]}>
//                     {w.weeklyFeedBags}
//                   </Text>
//                   <Text
//                     style={[styles.colCell, { flex: 0.85, fontWeight: "600" }]}
//                   >
//                     {w.totalFeedBags}
//                   </Text>
//                   <Text
//                     style={[
//                       styles.colCell,
//                       { flex: 0.7, color: colors.danger },
//                     ]}
//                   >
//                     {w.weeklyMortality}
//                   </Text>
//                   <Text
//                     style={[
//                       styles.colCell,
//                       { flex: 0.7, color: colors.danger, fontWeight: "600" },
//                     ]}
//                   >
//                     {w.totalMortality}
//                   </Text>
//                   <Text style={[styles.colCell, { flex: 0.85 }]}>
//                     {w.averageWeightGrams} g
//                   </Text>
//                   <Text
//                     style={[styles.colCell, { flex: 0.95, fontWeight: "600" }]}
//                   >
//                     {w.totalWeightKg
//                       ? `${w.totalWeightKg.toLocaleString()} kg`
//                       : "-"}
//                   </Text>
//                   <Text
//                     testID={`true-fcr-w${w.weekNumber}`}
//                     style={[
//                       styles.colCell,
//                       { flex: 0.8, fontWeight: "800", color: colors.success },
//                     ]}
//                   >
//                     {fmtRatio(w.trueFcr)}
//                   </Text>
//                   <Text
//                     testID={`farm-method-w${w.weekNumber}`}
//                     style={[
//                       styles.colCell,
//                       { flex: 1.0, fontWeight: "800", color: colors.warning },
//                     ]}
//                   >
// {fmtRatio(w.farmMethodFcr)}
//                   </Text>
//                 </View>
//               ))}
//             </View>
//           </ScrollView>
//           </View>
//         </Card>
//       )}
//
//       {/* 2. DAILY REGISTER (Paper Layout) */}
//       {selectedReportType === "daily_paper" && reportData && (
//         <Card elevated style={{ marginTop: 8 }}>
//           <View style={{ marginBottom: 10 }}>
//             <Text
//               style={{ color: colors.primary, fontSize: 16, fontWeight: "800" }}
//             >
//               {tx("DAILY FLOCK REGISTER (45 Days)", "ROZANA FLOCK REGISTER (45 Din)")}
//             </Text>
//             <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
//               Batch: {reportData.batchNumber} • Chicks:{" "}
//               {reportData.chicksPlaced}
//             </Text>
//           </View>
//
//           {tableAreaWidth > 0 && tableAreaWidth < 1075 ? (
//             <Text
//               style={{ color: colors.textMuted, fontSize: 10, marginBottom: 4 }}
//             >
//               Table side par scroll hoti hai →
//             </Text>
//           ) : null}
//           <View onLayout={onTableAreaLayout} style={{ width: "100%" }}>
//           <ScrollView
//             horizontal
//             showsHorizontalScrollIndicator={tableAreaWidth < 1075}
//             style={{ width: "100%" }}
//           >
//             <View
//               style={{
//                 width: Math.max(tableAreaWidth, 1075),
//                 minWidth: 1075,
//               }}
//             >
//               <View
//                 style={[
//                   styles.gridHeaderRow,
//                   { backgroundColor: colors.secondary },
//                 ]}
//               >
//                 <Text
//                   style={[styles.colHeader, { flex: 1.231, color: colors.white }]}
//                 >
//                   Date
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 0.692, color: colors.white }]}
//                 >
//                   Day
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 1, color: colors.white }]}
//                 >
//                   Op Feed
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 1, color: colors.white }]}
//                 >
//                   Feed Day
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 1, color: colors.white }]}
//                 >
//                   Feed Ngt
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 1, color: colors.white }]}
//                 >
//                   24h Feed
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 1.077, color: colors.white }]}
//                 >
//                   Cum Feed
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 1, color: colors.white }]}
//                 >
//                   Cls Feed
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 1.154, color: colors.white }]}
//                 >
//                   Op Birds
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 0.923, color: colors.white }]}
//                 >
//                   Mort Day
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 0.923, color: colors.white }]}
//                 >
//                   Mort Ngt
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 0.923, color: colors.white }]}
//                 >
//                   24h Mort
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 1, color: colors.white }]}
//                 >
//                   Cum Mort
//                 </Text>
//                 <Text
//                   style={[styles.colHeader, { flex: 1.154, color: colors.white }]}
//                 >
//                   Cls Birds
//                 </Text>
//                 <Text
//                   style={[
//                     styles.colHeader,
//                     { flex: 2.154, color: colors.white },
//                   ]}
//                 >
//                   Feed Remarks
//                 </Text>
//               </View>
//
//               {reportData.rows?.map((r: any, idx: number) => (
//                 <View
//                   key={idx}
//                   style={[
//                     styles.gridDataRow,
//                     {
//                       backgroundColor:
//                         idx % 2 === 0 ? "rgba(0,0,0,0.02)" : "transparent",
//                     },
//                   ]}
//                 >
//                   <Text style={[styles.colCell, { flex: 1.231, fontSize: 11 }]}>
//                     {r.date}
//                   </Text>
//                   <Text
//                     style={[styles.colCell, { flex: 0.692, fontWeight: "700" }]}
//                   >
//                     {r.dayNumber}
//                   </Text>
//                   <Text style={[styles.colCell, { flex: 1 }]}>
//                     {r.openingFeedStockBags}
//                   </Text>
//                   <Text style={[styles.colCell, { flex: 1 }]}>
//                     {r.feedUsedDayBags}
//                   </Text>
//                   <Text style={[styles.colCell, { flex: 1 }]}>
//                     {r.feedUsedNightBags}
//                   </Text>
//                   <Text
//                     style={[styles.colCell, { flex: 1, fontWeight: "700" }]}
//                   >
//                     {r.totalFeed24hBags}
//                   </Text>
//                   <Text
//                     style={[
//                       styles.colCell,
//                       { flex: 1.077, fontWeight: "700", color: colors.primary },
//                     ]}
//                   >
//                     {r.cumulativeFeedBags}
//                   </Text>
//                   <Text style={[styles.colCell, { flex: 1 }]}>
//                     {r.closingFeedStockBags}
//                   </Text>
//                   <Text style={[styles.colCell, { flex: 1.154 }]}>
//                     {r.openingBirds?.toLocaleString()}
//                   </Text>
//                   <Text
//                     style={[
//                       styles.colCell,
//                       { flex: 0.923, color: colors.danger },
//                     ]}
//                   >
//                     {r.mortalityDay}
//                   </Text>
//                   <Text
//                     style={[
//                       styles.colCell,
//                       { flex: 0.923, color: colors.danger },
//                     ]}
//                   >
//                     {r.mortalityNight}
//                   </Text>
//                   <Text
//                     style={[
//                       styles.colCell,
//                       { flex: 0.923, color: colors.danger, fontWeight: "700" },
//                     ]}
//                   >
//                     {r.totalMortality24h}
//                   </Text>
//                   <Text
//                     style={[
//                       styles.colCell,
//                       { flex: 1, color: colors.danger, fontWeight: "700" },
//                     ]}
//                   >
//                     {r.cumulativeMortality}
//                   </Text>
//                   <Text
//                     style={[styles.colCell, { flex: 1.154, fontWeight: "700" }]}
//                   >
//                     {r.closingBirds?.toLocaleString()}
//                   </Text>
//                   <Text
//                     style={[styles.colCell, { flex: 2.154, fontSize: 10 }]}
//                     numberOfLines={1}
//                   >
//                     {r.feedRemarks || "-"}
//                   </Text>
//                 </View>
//               ))}
//             </View>
//           </ScrollView>
//           </View>
//         </Card>
//       )}
//
//       {/* 3. FEED PARTY LEDGER (In/Out in Bags) */}
//       {selectedReportType === "party_ledger" && !loading && !loadError && (
//         <Card elevated style={{ marginTop: 8 }}>
//           <View style={{ marginBottom: 10 }}>
//             <Text
//               style={{ color: colors.primary, fontSize: 16, fontWeight: "800" }}
//             >
//               FEED PARTY LEDGER (Bags Lent / Borrowed)
//             </Text>
//             <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
//               Farms lend feed to each other in BAGS, not cash. Track running
//               balances per party.
//             </Text>
//           </View>
//
//           {partyLedgerData.length === 0 ? (
//             <Text
//               style={{
//                 color: colors.textSecondary,
//                 fontStyle: "italic",
//                 marginVertical: 10,
//               }}
//             >
//               No feed transfers recorded yet.
//             </Text>
//           ) : (
//             partyLedgerData.map((p, idx) => (
//               <View key={idx} style={styles.partyCard}>
//                 <View style={{ flex: 1 }}>
//                   <Text
//                     style={{
//                       color: colors.text,
//                       fontWeight: "700",
//                       fontSize: 14,
//                     }}
//                   >
//                     {p.partyName}
//                   </Text>
//                   <Text style={{ color: colors.textMuted, fontSize: 11 }}>
//                     Received: {p.bagsReceived} bags • Given out: {p.bagsGiven}{" "}
//                     bags
//                   </Text>
//                 </View>
//
//                 <View style={{ alignItems: "flex-end" }}>
//                   <Text
//                     style={{
//                       fontSize: 15,
//                       fontWeight: "800",
//                       color:
//                         p.netBalanceBags > 0
//                           ? colors.success
//                           : p.netBalanceBags < 0
//                             ? colors.danger
//                             : colors.text,
//                     }}
//                   >
//                     {p.netBalanceBags > 0
//                       ? `+${p.netBalanceBags} Bags`
//                       : `${p.netBalanceBags} Bags`}
//                   </Text>
//                   <Badge
//                     label={
//                       p.netBalanceBags > 0
//                         ? "Owes Us"
//                         : p.netBalanceBags < 0
//                           ? "We Owe"
//                           : "Settled"
//                     }
//                     variant={
//                       p.netBalanceBags > 0
//                         ? "success"
//                         : p.netBalanceBags < 0
//                           ? "danger"
//                           : "neutral"
//                     }
//                   />
//                 </View>
//               </View>
//             ))
//           )}
//         </Card>
//       )}
//
//       {/* 4. HISTORICAL CSV IMPORT VIEW */}
//       {selectedReportType === "wages" && reportData && (
//         <View style={{ gap: 6 }}>
//           <Text style={{ color: colors.text, fontWeight: "800" }}>Staff Wages — {reportData.month || ""}</Text>
//           {(reportData.rows || reportData.data || []).map((w: any, i: number) => (
//             <Text key={w.staffId || i} style={{ color: colors.text, fontSize: 12 }}>
//               {w.staffName || w.name} · Salary Rs {(w.salary ?? 0).toLocaleString()} · Pichla baqaya Rs {(w.previousCarry ?? 0).toLocaleString()} · Advance Rs {(w.advance ?? 0).toLocaleString()} · Net payable Rs {(w.netPayable ?? 0).toLocaleString()} · Carry next Rs {(w.carryNext ?? 0).toLocaleString()}
//             </Text>
//           ))}
//           <Text style={{ color: colors.textMuted, fontSize: 12 }}>Total (active) net Rs {(reportData.totals?.active?.netPayable ?? 0).toLocaleString()} · carry Rs {(reportData.totals?.active?.carryNext ?? 0).toLocaleString()}</Text>
//           <Text style={{ color: colors.textMuted, fontSize: 12 }}>Total (left labour) net Rs {(reportData.totals?.left?.netPayable ?? 0).toLocaleString()} · carry Rs {(reportData.totals?.left?.carryNext ?? 0).toLocaleString()}</Text>
//         </View>
//       )}
//       {selectedReportType === "csv_import" && (
//         <Card elevated style={{ marginTop: 8 }}>
//           <Text
//             style={{
//               color: colors.primary,
//               fontSize: 16,
//               fontWeight: "800",
//               marginBottom: 6,
//             }}
//           >
//             Historical Paper Register CSV Import
//           </Text>
//           <Text
//             style={{
//               color: colors.textSecondary,
//               fontSize: 12,
//               marginBottom: 12,
//             }}
//           >
//             Load past register rows into the database. Columns expected: Date,
//             Day, OpenFeed, FeedDay, FeedNight, CloseFeed, OpenBirds, MortDay,
//             MortNight, CloseBirds, Remarks.
//           </Text>
//
//           <Text
//             style={{
//               color: colors.textSecondary,
//               fontSize: 12,
//               marginBottom: 4,
//             }}
//           >
//             Select Flock (Active) — CSV rows isi flock mein import hongi:
//           </Text>
//           {activeBatches.length === 0 ? (
//             <Text
//               style={{
//                 color: colors.danger,
//                 fontSize: 12,
//                 marginBottom: 12,
//               }}
//             >
//               Koi active flock nahi hai — import ke liye pehle active flock
//               hona zaroori hai.
//             </Text>
//           ) : (
//             <View
//               style={{
//                 flexDirection: "row",
//                 flexWrap: "wrap",
//                 marginBottom: 12,
//               }}
//             >
//               {activeBatches.map((b: any) => {
//                 const bid = b.id || b._id;
//                 const active = effectiveImportBatchId === bid;
//                 return (
//                   <TouchableOpacity
//                     key={bid}
//                     testID={`csv-import-flock-${bid}`}
//                     onPress={() => setImportBatchId(bid)}
//                     style={[
//                       styles.batchChip,
//                       {
//                         backgroundColor: active
//                           ? colors.secondary
//                           : colors.surface,
//                         borderColor: active
//                           ? colors.secondary
//                           : colors.border,
//                       },
//                     ]}
//                   >
//                     <Text
//                       style={{
//                         color: active ? colors.white : colors.text,
//                         fontSize: 12,
//                         fontWeight: "600",
//                       }}
//                     >
//                       {b.batchNumber} ({b.status})
//                     </Text>
//                     <Text
//                       style={{
//                         color: active
//                           ? "rgba(255,255,255,0.85)"
//                           : colors.textMuted,
//                         fontSize: 10,
//                         marginTop: 2,
//                       }}
//                     >
//                       {Number(b.chicksPlaced || 0).toLocaleString()} chicks
//                     </Text>
//                   </TouchableOpacity>
//                 );
//               })}
//             </View>
//           )}
//
//           <TextInput
//             testID="csv-import-input"
//             multiline
//             numberOfLines={8}
//             placeholder={`date,dayNumber,openingFeedStockBags,feedUsedDayBags,feedUsedNightBags,closingFeedStockBags,openingBirds,mortalityDay,mortalityNight,closingBirds,feedRemarks
// 2026-03-01,1,100,5,4,91,19888,10,12,19866,`}
//             value={csvText}
//             onChangeText={setCsvText}
//             style={[
//               styles.csvTextArea,
//               {
//                 borderColor: colors.border,
//                 color: colors.text,
//                 backgroundColor: colors.surface,
//               },
//             ]}
//           />
//
//           <Button
//             testID="submit-csv-import-btn"
//             title={importing ? "Importing..." : "Validate & Import CSV Rows"}
//             onPress={handleImportHistory}
//             disabled={importing || !effectiveImportBatchId}
//             style={{ marginTop: 12 }}
//           />
//
//           {importResult && (
//             <View
//               testID="import-result-card"
//               style={{
//                 marginTop: 12,
//                 padding: 10,
//                 backgroundColor: "rgba(0,0,0,0.03)",
//                 borderRadius: 8,
//               }}
//             >
//               <View style={{ flexDirection: "row", alignItems: "center" }}>
//                 <Ionicons
//                   name="checkmark-circle-outline"
//                   size={16}
//                   color={colors.success}
//                   style={{ marginRight: 6 }}
//                 />
//                 <Text style={{ color: colors.success, fontWeight: "700" }}>
//                   Successfully imported {importResult.importedRecords} of{" "}
//                   {importResult.totalRows} rows
//                 </Text>
//               </View>
//               {importResult.errors?.length > 0 && (
//                 <View style={{ marginTop: 6 }}>
//                   <Text
//                     style={{
//                       color: colors.danger,
//                       fontWeight: "600",
//                       fontSize: 12,
//                     }}
//                   >
//                     Errors ({importResult.errors.length}):
//                   </Text>
//                   {importResult.errors.map((e: any, idx: number) => (
//                     <Text
//                       key={idx}
//                       style={{ color: colors.danger, fontSize: 11 }}
//                     >
//                       Row {e.row}: {e.error}
//                     </Text>
//                   ))}
//                 </View>
//               )}
//             </View>
//           )}
//         </Card>
//       )}
//
//       {/* 5. STANDARD FLOCK REPORT — cost + P&L */}
//       {selectedReportType === "batch" && reportData?.metrics && (
//         <Card elevated style={{ marginTop: 8 }}>
//           <Text
//             style={{
//               color: colors.primary,
//               fontSize: 16,
//               fontWeight: "700",
//               marginBottom: 6,
//             }}
//           >
//             FLOCK COST & P&L RECORD
//           </Text>
//           <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 10 }}>
//             {reportData.batch?.batchNumber} · {reportData.batch?.shedName} ·{" "}
//             {reportData.batch?.chicksPlaced?.toLocaleString()} chicks @ Rs.{" "}
//             {reportData.batch?.chickRate} · Status:{" "}
//             {String(reportData.batch?.status || "").toUpperCase()}
//           </Text>
//
//           <View style={styles.summaryGrid}>
//             <View style={styles.cell}>
//               <Text style={{ color: colors.text, fontWeight: "800", fontSize: 15 }}>
//                 Rs. {(reportData.metrics.chickCost ?? reportData.batch?.initialCost)?.toLocaleString?.() || reportData.metrics.chickCost}
//               </Text>
//               <Text style={{ color: colors.textMuted, fontSize: 10 }}>
//                 Chick Purchase Cost
//               </Text>
//             </View>
//             <View style={styles.cell}>
//               <Text style={{ color: colors.text, fontWeight: "800", fontSize: 15 }}>
//                 Rs. {reportData.metrics.totalBatchCost?.toLocaleString()}
//               </Text>
//               <Text style={{ color: colors.textMuted, fontSize: 10 }}>
//                 Total Flock Expenses
//               </Text>
//             </View>
//             <View style={styles.cell}>
//               <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 16 }}>
//                 {fmtRatio(reportData.metrics.fcr)}
//               </Text>
//               <Text style={{ color: colors.textMuted, fontSize: 10 }}>
//                 TRUE FCR
//               </Text>
//             </View>
//             <View style={styles.cell}>
//               <Text style={{ color: colors.danger, fontWeight: "800", fontSize: 16 }}>
//                 {(reportData.metrics.totalMortality ?? 0).toLocaleString()}
//               </Text>
//               <Text style={{ color: colors.textMuted, fontSize: 10 }}>
//                 Mortality (Birds)
//               </Text>
//             </View>
//             <View style={styles.cell}>
//               <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>
//                 {fmtNum(reportData.metrics.totalFeedBags)} bags
//               </Text>
//               <Text style={{ color: colors.textMuted, fontSize: 10 }}>
//                 Feed Consumed
//               </Text>
//             </View>
//             <View style={styles.cell}>
//               <Text style={{ color: colors.success, fontWeight: "800", fontSize: 16 }}>
//                 Rs. {reportData.metrics.totalSalesRevenue?.toLocaleString()}
//               </Text>
//               <Text style={{ color: colors.textMuted, fontSize: 10 }}>
//                 Sales Revenue
//               </Text>
//             </View>
//             <View style={styles.cell}>
//               <Text style={{ color: colors.success, fontWeight: "800", fontSize: 16 }}>
//                 Rs. {reportData.metrics.netProfit?.toLocaleString()}
//               </Text>
//               <Text style={{ color: colors.textMuted, fontSize: 10 }}>
//                 Net Profit
//               </Text>
//             </View>
//             <View style={styles.cell}>
//               <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>
//                 {reportData.metrics.birdsRemaining?.toLocaleString()}
//               </Text>
//               <Text style={{ color: colors.textMuted, fontSize: 10 }}>
//                 Birds Remaining
//               </Text>
//             </View>
//           </View>
//
//           {Array.isArray(reportData.expenses) && reportData.expenses.length > 0 ? (
//             <View style={{ marginTop: 14 }}>
//               <Text style={{ fontWeight: "700", color: colors.text, marginBottom: 6 }}>
//                 Expense ledger ({reportData.expenses.length})
//               </Text>
//               {reportData.expenses.slice(0, 12).map((e: any, i: number) => (
//                 <View
//                   key={e.id || e._id || i}
//                   style={{
//                     flexDirection: "row",
//                     justifyContent: "space-between",
//                     paddingVertical: 6,
//                     borderBottomWidth: 1,
//                     borderBottomColor: colors.border,
//                   }}
//                 >
//                   <Text style={{ flex: 1, color: colors.text, fontSize: 12 }}>
//                     {e.date} · {e.category} · {e.description}
//                   </Text>
//                   <Text style={{ fontWeight: "700", color: colors.danger, fontSize: 12 }}>
//                     Rs. {Number(e.amount || 0).toLocaleString()}
//                   </Text>
//                 </View>
//               ))}
//             </View>
//           ) : null}
//         </Card>
//       )}
//
//       {/* 6. SHED COMPARISON */}
//       {selectedReportType === "sheds" && reportData && (
//         <Card elevated style={{ marginTop: 8 }}>
//           <Text style={{ color: colors.primary, fontSize: 16, fontWeight: "800", marginBottom: 10 }}>
//             SHED COMPARISON
//           </Text>
//           {reportRows(reportData, ["sheds", "comparison", "data"]).map((s: any, idx: number) => (
//             <View
//               key={s.shedId || s.shedName || idx}
//               style={{
//                 paddingVertical: 10,
//                 borderBottomWidth: 1,
//                 borderBottomColor: colors.border,
//               }}
//             >
//               <Text style={{ fontWeight: "800", color: colors.text }}>
//                 {s.shedName || s.name} · {s.batchNumber || "—"}
//               </Text>
//               <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
//                 Placed: {Number(s.chicksPlaced || 0).toLocaleString()} · Live:{" "}
//                 {Number(s.birdsRemaining || 0).toLocaleString()} · Mort:{" "}
//                 {Number(s.cumulativeMortality ?? s.totalMortality ?? 0)} ·
//                 Sold: {Number(s.totalBirdsSold ?? s.birdsSold ?? 0).toLocaleString()}
//                 {s.salesExceedPlaced ? " (sales exceed placed!)" : ""} · Feed:{" "}
//                 {Number(s.feedConsumedBags || 0).toLocaleString()} bags · Age Day{" "}
//                 {s.ageInDays || "—"}
//               </Text>
//             </View>
//           ))}
//         </Card>
//       )}
//
//       {/* 7. FEED USAGE */}
//       {selectedReportType === "feed" && feedReportData && (
//         <Card elevated style={{ marginTop: 8 }}>
//           <Text style={{ color: colors.primary, fontSize: 16, fontWeight: "800", marginBottom: 10 }}>
//             FEED USAGE REPORT
//           </Text>
//           <View style={styles.summaryGrid}>
//             <View style={styles.cell}>
//               <Text style={{ fontWeight: "800", color: colors.text }}>
//                 {Number(feedReportData.totalPurchasedBags || 0).toLocaleString()} bags
//               </Text>
//               <Text style={{ color: colors.textMuted, fontSize: 10 }}>Purchased</Text>
//             </View>
//             <View style={styles.cell}>
//               <Text style={{ fontWeight: "800", color: colors.text }}>
//                 Rs. {Number(feedReportData.totalPurchasedAmount || 0).toLocaleString()}
//               </Text>
//               <Text style={{ color: colors.textMuted, fontSize: 10 }}>Purchase Cost</Text>
//             </View>
//             <View style={styles.cell}>
//               <Text style={{ fontWeight: "800", color: colors.text }}>
//                 {Number(feedReportData.totalIssuedBags || 0).toLocaleString()} bags
//               </Text>
//               <Text style={{ color: colors.textMuted, fontSize: 10 }}>Issued to Sheds</Text>
//             </View>
//             <View style={styles.cell}>
//               <Text style={{ fontWeight: "800", color: colors.text }}>
//                 {Number(feedReportData.totalConsumedBags || 0).toLocaleString()} bags
//               </Text>
//               <Text style={{ color: colors.textMuted, fontSize: 10 }}>Consumed</Text>
//             </View>
//           </View>
//         </Card>
//       )}
//
//       {/* 8. SALES / LIFTING */}
//       {selectedReportType === "sales" && !loading && !loadError && (
//         <Card elevated style={{ marginTop: 8 }}>
//           <Text style={{ color: colors.primary, fontSize: 16, fontWeight: "800", marginBottom: 10 }}>
//             LIFTING / SALES LEDGER
//           </Text>
//           {(() => {
//             const rows = reportRows(reportData, ["sales", "lifting", "records", "data"]);
//             return rows.length > 0 ? (
//             rows.map((s: any, idx: number) => (
//               <View
//                 key={s.id || s._id || idx}
//                 style={{
//                   paddingVertical: 8,
//                   borderBottomWidth: 1,
//                   borderBottomColor: colors.border,
//                 }}
//               >
//                 <Text style={{ fontWeight: "700", color: colors.text }}>
//                   {s.date} · {s.buyerName || "Buyer"} ·{" "}
//                   {Number(s.birdsSold || 0).toLocaleString()} birds
//                 </Text>
//                 <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
//                   {Number(s.totalLiveWeightKg || 0)} kg · Rs.{" "}
//                   {Number(s.totalAmount || 0).toLocaleString()} ·{" "}
//                   {s.paymentStatus || ""}
//                 </Text>
//               </View>
//             ))
//           ) : (
//             <Text style={{ color: colors.textSecondary, fontStyle: "italic" }}>
//               No lifting/sales recorded yet.
//             </Text>
//             );
//           })()}
//         </Card>
//       )}
//     </ScrollView>
//   );
// }
//
// const styles = StyleSheet.create({
//   container: {
//     paddingBottom: 40,
//   },
//   typesRow: {
//     flexDirection: "row",
//     flexWrap: "wrap",
//     marginBottom: 12,
//   },
//   typeTab: {
//     borderWidth: 1,
//     borderRadius: 8,
//     paddingVertical: 6,
//     paddingHorizontal: 12,
//     marginRight: 6,
//     marginBottom: 6,
//   },
//   batchChip: {
//     borderWidth: 1,
//     borderRadius: 8,
//     paddingVertical: 5,
//     paddingHorizontal: 10,
//     marginRight: 6,
//     marginBottom: 6,
//   },
//   exportBar: {
//     flexDirection: "row",
//     flexWrap: "wrap",
//     gap: 8,
//     marginVertical: 8,
//   },
//   summaryGrid: {
//     flexDirection: "row",
//     flexWrap: "wrap",
//     gap: 8,
//     backgroundColor: "rgba(0,0,0,0.03)",
//     borderRadius: 8,
//     padding: 8,
//     marginVertical: 8,
//   },
//   cell: {
//     alignItems: "center",
//     justifyContent: "center",
//     flexGrow: 1,
//     flexBasis: "22%",
//     minWidth: 130,
//     paddingVertical: 6,
//     paddingHorizontal: 4,
//   },
//   partyCard: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     paddingVertical: 8,
//     borderBottomWidth: 1,
//     borderBottomColor: "rgba(0,0,0,0.05)",
//   },
//   csvTextArea: {
//     borderWidth: 1.5,
//     borderRadius: 8,
//     padding: 10,
//     fontSize: 12,
//     fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
//     minHeight: 120,
//     textAlignVertical: "top",
//     ...(Platform.OS === "web"
//       ? ({
//         outlineStyle: "none",
//         outlineWidth: 0,
//       } as any)
//       : {}),
//   },
//   gridHeaderRow: {
//     flexDirection: "row",
//     paddingVertical: 8,
//     paddingHorizontal: 6,
//     borderRadius: 4,
//   },
//   gridDataRow: {
//     flexDirection: "row",
//     paddingVertical: 6,
//     paddingHorizontal: 6,
//     borderBottomWidth: 1,
//     borderBottomColor: "rgba(0,0,0,0.04)",
//   },
//   colHeader: {
//     fontSize: 11,
//     fontWeight: "700",
//     textAlign: "center",
//   },
//   colCell: {
//     fontSize: 11,
//     textAlign: "center",
//   },
// });
//