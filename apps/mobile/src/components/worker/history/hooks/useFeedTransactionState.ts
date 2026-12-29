import { useState, useMemo } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiFetch } from "../../../../api/client";
import { getTodayISO } from "../../today/helpers";
import { summarizeFlock, summarizeShedFeed } from "@broiler/shared";
import { OfflineStore } from "../../../../db/offlineStore";
import { annotateRow, classifyLegacyRow, envelopeRows, offlineWarning, unpackRows } from "../../../../db/cacheReconciliation";

export const INITIAL_REAL_FEED_IN = [
  {
    id: "in-1",
    date: "23-Nov-2026",
    millParty: "Chenab Grower Feed",
    bags: 100,
    vehicleNo: "GL-4821",
    receivedBy: "Bashir Ahmed",
  },
  {
    id: "in-2",
    date: "22-Nov-2026",
    millParty: "Crystal Grower Feed",
    bags: 200,
    vehicleNo: "FD-7182",
    receivedBy: "Bashir Ahmed",
  },
  {
    id: "in-3",
    date: "12-Nov-2026",
    millParty: "Supreme Starter 14",
    bags: 150,
    vehicleNo: "LR-9920",
    receivedBy: "Bashir Ahmed",
  },
];

export const INITIAL_REAL_FEED_OUT = [
  {
    id: "out-1",
    date: "21-Nov-2026",
    recipientParty: "Shed 2 Transfer",
    bags: 20,
    reason: "Grower feed balance adjustment",
  },
  {
    id: "out-2",
    date: "14-Nov-2026",
    recipientParty: "Emergency Farm Transfer",
    bags: 25,
    reason: "Feed shortage transfer",
  },
];

export interface UseFeedTransactionStateProps {
  isShed1?: boolean;
  assignedShedId?: string;
  token?: string | null;
}

function formatShortFeedDate(rawDate?: string): string {
  if (!rawDate) {
    return new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  const d = new Date(rawDate);
  if (isNaN(d.getTime())) return rawDate;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function useFeedTransactionState({
  isShed1 = true,
  assignedShedId = "",
  token = null,
}: UseFeedTransactionStateProps) {
  const STORAGE_KEY_FEED_IN = `@broiler_farm_feed_in_${assignedShedId}`;
  const STORAGE_KEY_FEED_OUT = `@broiler_farm_feed_out_${assignedShedId}`;
  const STORAGE_KEY_CLOSING_STOCK = `@broiler_farm_daily_closing_stock_${assignedShedId}`;

  // Feed IN & OUT Transaction Lists
  const [feedInList, setFeedInList] = useState<any[]>([]);
  // Transfers OUT only (persisted + save-handler semantics unchanged).
  const [feedOutList, setFeedOutList] = useState<any[]>([]);
  // Daily feed USED rows + daily-register transfer-out rows, derived
  // flock-scoped from daily records on each server load (not persisted).
  // Header TOTAL FEED OUT = used + transfers, so the OUT list must show
  // both sections or the header never matches the list under it.
  const [feedUsedList, setFeedUsedList] = useState<any[]>([]);
  const [feedDailyOutList, setFeedDailyOutList] = useState<any[]>([]);
  // Server-derived only; null = unavailable offline (never local).
  const [availableStockBags, setAvailableStockBags] = useState<number | null>(null);
  // Ledger card totals from shared summarizeShedFeed (flock-scoped):
  // Available = IN - OUT = Today remaining. Null until server load.
  const [offlineCacheWarning, setOfflineCacheWarning] = useState<string | null>(null);
  const [ledgerTotals, setLedgerTotals] = useState<{
    totalIn: number; available: number;
  } | null>(null);

  // Quick Feed Transaction Form State
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [transType, setTransType] = useState<"in" | "out">("in");
  const [partyName, setPartyName] = useState<string>("");
  const [bagCount, setBagCount] = useState<string>("");
  const [transRemarks, setTransRemarks] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Derived stock totals
  const totalBagsIn = useMemo(
    () =>
      ledgerTotals
        ? ledgerTotals.totalIn
        : feedInList.reduce((sum, item) => sum + (Number(item.bags) || 0), 0),
    [feedInList, ledgerTotals],
  );

  // OUT breakdown derived from the exact rows the OUT tab lists, so
  // header, section subtotals and list always agree:
  // TOTAL OUT = feed used (daily) + transfers out (feed transfers +
  // daily-register transfer-out). A just-saved local transfer counts
  // immediately because it is already in feedOutList.
  const outBreakdown = useMemo(() => {
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const sumBags = (list: any[]) =>
      round2(list.reduce((sum, item) => sum + (Number(item.bags) || 0), 0));
    const used = sumBags(feedUsedList);
    const transfers = round2(sumBags(feedOutList) + sumBags(feedDailyOutList));
    return { used, transfers, total: round2(used + transfers) };
  }, [feedUsedList, feedOutList, feedDailyOutList]);

  const totalBagsOut = outBreakdown.total;

  // Load feed transactions & closing stock from persistent AsyncStorage + live server sync
  const loadFeedData = async () => {
    try {
      // 1. Load cached local Feed IN / OUT first for instant offline rendering
      let localIn: any[] = [];
      let localOut: any[] = [];

      const storedIn = await AsyncStorage.getItem(STORAGE_KEY_FEED_IN);
      let savedAt: string | undefined;
      if (storedIn) { const u=unpackRows(JSON.parse(storedIn)); localIn=u.rows; savedAt=u.savedAt; }

      const storedOut = await AsyncStorage.getItem(STORAGE_KEY_FEED_OUT);
      if (storedOut) { const u=unpackRows(JSON.parse(storedOut)); localOut=u.rows; savedAt=savedAt||u.savedAt; }
      const queue = await OfflineStore.getQueue().catch(()=>null);
      if(queue){ localIn=localIn.map((r:any)=>annotateRow(r,classifyLegacyRow(r,queue),r?._cache?.savedAt)); localOut=localOut.map((r:any)=>annotateRow(r,classifyLegacyRow(r,queue),r?._cache?.savedAt)); }
      setOfflineCacheWarning(offlineWarning(savedAt));

      // 2. If authenticated, fetch authoritative server feed issues, transfers & daily usage
      if (token) {
        try {
          const [issuesRes, transfersRes, dailyRes, shedRes] =
            await Promise.all([
              apiFetch("/api/feed/issues", { forceRefresh: true }).catch(() => null),
              apiFetch("/api/feed/transfers", { forceRefresh: true }).catch(() => null),
              apiFetch(
                `/api/daily-records?shedId=${encodeURIComponent(assignedShedId)}`,
                { forceRefresh: true },
              ).catch(() => null),
              apiFetch(`/api/sheds/${encodeURIComponent(assignedShedId)}`, {
                forceRefresh: true,
              }).catch(() => null),
            ]);
          // Placement scopes stock to the live flock — seed/future daily
          // rows (Din 35 → closing 375) must not win over today's stock.
          const activeBatch =
            shedRes?.data?.activeBatch || shedRes?.data?.currentBatch;
          const placeRaw = String(
            activeBatch?.placementDate || activeBatch?.startDate || "",
          ).slice(0, 10);
          const placementISO = /^\d{4}-\d{2}-\d{2}$/.test(placeRaw)
            ? placeRaw
            : null;

          const hasServerFeed = Boolean(issuesRes?.success && transfersRes?.success); // cleanup only on complete IN+OUT fetch
          if (hasServerFeed) {
            const rawIssues = Array.isArray(issuesRes?.data) ? issuesRes.data : [];
            const rawTransfers = Array.isArray(transfersRes?.data) ? transfersRes.data : [];
            const rawDaily = Array.isArray(dailyRes?.data)
              ? dailyRes.data
              : Array.isArray(dailyRes?.data?.records)
                ? dailyRes.data.records
                : [];

            // STRICT flock scope (guardrail): only this shed + active
            // flock. No-batch/no-shed rows count only when dated
            // on/after placement — old-flock issues inflated IN to
            // 170 while Today remaining was 20.
            const activeBatchId = String(
              activeBatch?.id || activeBatch?._id || "",
            );
            const inFlockScope = (row: any) => {
              const sId =
                typeof row.shedId === "object" && row.shedId
                  ? row.shedId.id || row.shedId._id
                  : row.shedId;
              if (sId && sId !== assignedShedId) return false;
              const bId =
                typeof row.batchId === "object" && row.batchId
                  ? row.batchId.id || row.batchId._id
                  : row.batchId;
              const d = String(row.date || "").slice(0, 10);
              // Date window first: a row dated before placement is
              // not this flock even if its batchId was relinked to
              // the active batch (2026-12-27 entry, placement 12-28).
              if (placementISO && d && d < placementISO) return false;
              if (d && d > getTodayISO()) return false;
              if (activeBatchId && bId) return String(bId) === activeBatchId;
              return Boolean(sId) || Boolean(bId) || Boolean(placementISO && d);
            };
            const shedIssues = rawIssues.filter(inFlockScope);
            const shedTransfers = rawTransfers.filter(inFlockScope);

            const serverIn = [
              ...shedIssues.map((issue: any) => ({
                id: issue._id || issue.id,
                date: formatShortFeedDate(issue.date),
                millParty: `Admin Issue (feed)`,
                bags: Number(issue.bags) || 0,
                vehicleNo: issue.notes || "Main Godown",
                receivedBy: "Admin",
                fromServer: true,
              })),
              ...shedTransfers
                .filter((t: any) => t.type === "transfer_in")
                .map((t: any) => ({
                  id: t._id || t.id,
                  date: formatShortFeedDate(t.date),
                  millParty: t.partyName || "Transfer IN",
                  bags: Number(t.bags) || 0,
                  vehicleNo: t.notes || "Transfer",
                  receivedBy: t.recordedBy?.name || "Worker",
                  fromServer: true,
                })),
            ];

            const serverOut = shedTransfers
              .filter((t: any) => t.type === "transfer_out")
              .map((t: any) => ({
                id: t._id || t.id,
                rawDate: String(t.date || "").slice(0, 10),
                date: formatShortFeedDate(t.date),
                recipientParty: t.partyName || "Transfer OUT",
                bags: Number(t.bags) || 0,
                reason: t.notes || "Transfer",
                kind: "transfer",
                fromServer: true,
              }));

            // Keep any unsynced local-only entries that haven't appeared on server yet
            const unsyncedIn = localIn.filter(
              (loc) =>
                !loc.fromServer &&
                !serverIn.some(
                  (srv) =>
                    srv.id === loc.id ||
                    (srv.bags === loc.bags && srv.millParty === loc.millParty && srv.date === loc.date),
                ),
            );
            const unsyncedOut = localOut.filter(
              (loc) =>
                !loc.fromServer &&
                !serverOut.some(
                  (srv) =>
                    srv.id === loc.id ||
                    (srv.bags === loc.bags && srv.recipientParty === loc.recipientParty && srv.date === loc.date),
                ),
            );

            const mergedIn = [...unsyncedIn, ...serverIn];
            const mergedOut = [...unsyncedOut, ...serverOut];

            setFeedInList(mergedIn);
            setFeedOutList(mergedOut);
            await AsyncStorage.setItem(STORAGE_KEY_FEED_IN, JSON.stringify(envelopeRows(mergedIn,{shedId:assignedShedId,batchId:activeBatchId})));
            await AsyncStorage.setItem(STORAGE_KEY_FEED_OUT, JSON.stringify(envelopeRows(mergedOut,{shedId:assignedShedId,batchId:activeBatchId}))); setOfflineCacheWarning(null);

            // ONE shared formula: Available = IN - OUT = remaining,
            // same number Today/admin show. Stored daily closing
            // (0) must never override issued-used again.
            const todayISO = getTodayISO();
            const flockWindow = {
              batchId: activeBatchId || undefined,
              shedId: assignedShedId,
              placementDate: placementISO || undefined,
              chicksPlaced: Number(activeBatch?.chicksPlaced) || undefined,
              todayStr: todayISO,
            };
            const feedSummary = summarizeShedFeed(
              [
                ...shedIssues,
                ...shedTransfers
                  .filter((t: any) => t.type === "transfer_in")
                  .map((t: any) => ({ ...t, batchId: activeBatchId || t.batchId, shedId: assignedShedId })),
              ],
              rawDaily,
              flockWindow,
            );

            // OUT list rows for the non-transfer part of the header:
            // same flock-scoped, one-row-per-day records summarizeShedFeed
            // totals (usedBags / transferredOutBags), so section subtotals
            // equal the header components exactly.
            const usedOf = (r: any) =>
              Number(r?.feedUsedBags) ||
              (Number(r?.feedUsedDayShiftBags) || 0) +
                (Number(r?.feedUsedNightShiftBags) || 0);
            const flockDaily = summarizeFlock(rawDaily, flockWindow).records;
            const usedRows = flockDaily
              .filter((r: any) => usedOf(r) > 0)
              .map((r: any) => {
                const rawDate = String(r.date || "").slice(0, 10);
                const day = Number(r.feedUsedDayShiftBags) || 0;
                const night = Number(r.feedUsedNightShiftBags) || 0;
                return {
                  id: `used-${rawDate}`,
                  rawDate,
                  date: formatShortFeedDate(r.date),
                  recipientParty: "Feed Used (Daily)",
                  bags: usedOf(r),
                  reason:
                    day > 0 || night > 0
                      ? `Day ${day} • Night ${night}`
                      : "Daily feed usage",
                  kind: "used",
                  fromServer: true,
                };
              });
            const dailyOutRows = flockDaily
              .filter((r: any) => (Number(r.feedTransferredOutBags) || 0) > 0)
              .map((r: any) => {
                const rawDate = String(r.date || "").slice(0, 10);
                return {
                  id: `daily-out-${rawDate}`,
                  rawDate,
                  date: formatShortFeedDate(r.date),
                  recipientParty: "Transfer OUT (Daily Register)",
                  bags: Number(r.feedTransferredOutBags) || 0,
                  reason: r.feedRemarks || "Daily register transfer out",
                  kind: "daily_transfer",
                  fromServer: true,
                };
              });
            setFeedUsedList(usedRows);
            setFeedDailyOutList(dailyOutRows);

            const transferOut = shedTransfers
              .filter((t: any) => t.type === "transfer_out")
              .reduce((sum: number, t: any) => sum + (Number(t.bags) || 0), 0);
            const unsyncedOutBags = unsyncedOut.filter((i:any)=>i.syncState==="pending").reduce((sum:number,item:any)=>sum+(Number(item.bags)||0),0);
            const totalIn = feedSummary.totalInBags;
            // Header OUT = used + daily transfer-out + feed transfers
            // (+ local unsynced transfers, already listed). Available
            // uses the same total so IN - OUT = Available holds.
            const totalOut =
              feedSummary.totalOutBags + transferOut + unsyncedOutBags;
            const nextStock = Math.max(0, totalIn - totalOut);
            setLedgerTotals({ totalIn, available: nextStock });
            setAvailableStockBags(nextStock);
            await AsyncStorage.setItem(STORAGE_KEY_CLOSING_STOCK, `${nextStock}`);
            return true;
          }
        } catch (syncErr) {
          console.warn("Server feed sync fallback to local cache:", syncErr);
        }
      }

      // 3. Offline / fallback state from AsyncStorage (no mock IN/OUT seed)
      setFeedInList(localIn.length > 0 ? localIn : []);
      setFeedOutList(localOut.length > 0 ? localOut : []);

      // Available stock: server only. Offline it stays unavailable
      // (null) instead of a local feed-log/closing-cache number
      // (owner rule 2026-12-26).
      setAvailableStockBags(null);
      return false;
    } catch (err) {
      console.warn("Error loading feed transaction data", err);
      return false;
    }
  };

  return {
    // State values
    feedInList,
    setFeedInList,
    feedOutList,
    setFeedOutList,
    feedUsedList,
    setFeedUsedList,
    feedDailyOutList,
    setFeedDailyOutList,
    outBreakdown,
    availableStockBags,
    setAvailableStockBags,
    showAddModal,
    setShowAddModal,
    transType,
    setTransType,
    partyName,
    setPartyName,
    bagCount,
    setBagCount,
    transRemarks,
    setTransRemarks,
    submitting,
    setSubmitting,

    // Derived values
    totalBagsIn,
    totalBagsOut,

    // Storage Keys & Loaders
    STORAGE_KEY_FEED_IN,
    STORAGE_KEY_FEED_OUT,
    STORAGE_KEY_CLOSING_STOCK,
    loadFeedData,
    offlineCacheWarning,
  };
}
