import { useState, useMemo } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiFetch } from "../../../../api/client";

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
  assignedShedId = "shed_001",
  token = null,
}: UseFeedTransactionStateProps) {
  const STORAGE_KEY_FEED_IN = `@broiler_farm_feed_in_${assignedShedId}`;
  const STORAGE_KEY_FEED_OUT = `@broiler_farm_feed_out_${assignedShedId}`;
  const STORAGE_KEY_CLOSING_STOCK = `@broiler_farm_daily_closing_stock_${assignedShedId}`;

  // Feed IN & OUT Transaction Lists
  const [feedInList, setFeedInList] = useState<any[]>([]);
  const [feedOutList, setFeedOutList] = useState<any[]>([]);
  const [availableStockBags, setAvailableStockBags] = useState<number>(0);

  // Quick Feed Transaction Form State
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [transType, setTransType] = useState<"in" | "out">("in");
  const [partyName, setPartyName] = useState<string>("");
  const [bagCount, setBagCount] = useState<string>("");
  const [transRemarks, setTransRemarks] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Derived stock totals
  const totalBagsIn = useMemo(() => {
    return feedInList.reduce((sum, item) => sum + (Number(item.bags) || 0), 0);
  }, [feedInList]);

  const totalBagsOut = useMemo(() => {
    return feedOutList.reduce((sum, item) => sum + (Number(item.bags) || 0), 0);
  }, [feedOutList]);

  // Load feed transactions & closing stock from persistent AsyncStorage + live server sync
  const loadFeedData = async () => {
    try {
      // 1. Load cached local Feed IN / OUT first for instant offline rendering
      let localIn: any[] = [];
      let localOut: any[] = [];

      const storedIn = await AsyncStorage.getItem(STORAGE_KEY_FEED_IN);
      if (storedIn) {
        const parsed = JSON.parse(storedIn);
        if (Array.isArray(parsed) && parsed.length > 0) {
          localIn = parsed;
        }
      }

      const storedOut = await AsyncStorage.getItem(STORAGE_KEY_FEED_OUT);
      if (storedOut) {
        const parsed = JSON.parse(storedOut);
        if (Array.isArray(parsed) && parsed.length > 0) {
          localOut = parsed;
        }
      }

      // 2. If authenticated, fetch authoritative server feed issues, transfers & daily usage
      if (token) {
        try {
          const [issuesRes, transfersRes, dailyRes] = await Promise.all([
            apiFetch("/api/feed/issues").catch(() => null),
            apiFetch("/api/feed/transfers").catch(() => null),
            apiFetch(`/api/daily-records?shedId=${encodeURIComponent(assignedShedId)}`).catch(() => null),
          ]);

          const hasServerFeed = Boolean(issuesRes?.success || transfersRes?.success);
          if (hasServerFeed) {
            const rawIssues = Array.isArray(issuesRes?.data) ? issuesRes.data : [];
            const rawTransfers = Array.isArray(transfersRes?.data) ? transfersRes.data : [];
            const rawDaily = Array.isArray(dailyRes?.data)
              ? dailyRes.data
              : Array.isArray(dailyRes?.data?.records)
                ? dailyRes.data.records
                : [];

            const shedIssues = rawIssues.filter((issue: any) => {
              const sId =
                typeof issue.shedId === "object" && issue.shedId
                  ? issue.shedId.id || issue.shedId._id
                  : issue.shedId;
              return !sId || sId === assignedShedId;
            });

            const shedTransfers = rawTransfers.filter(
              (t: any) => !t.shedId || t.shedId === assignedShedId,
            );

            const serverIn = [
              ...shedIssues.map((issue: any) => ({
                id: issue._id || issue.id,
                date: formatShortFeedDate(issue.date),
                millParty: `Admin Issue (${issue.feedType || "grower"})`,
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
                date: formatShortFeedDate(t.date),
                recipientParty: t.partyName || "Transfer OUT",
                bags: Number(t.bags) || 0,
                reason: t.notes || "Transfer",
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
            await AsyncStorage.setItem(STORAGE_KEY_FEED_IN, JSON.stringify(mergedIn));
            await AsyncStorage.setItem(STORAGE_KEY_FEED_OUT, JSON.stringify(mergedOut));

            const totalIn = mergedIn.reduce((s, i) => s + (Number(i.bags) || 0), 0);
            const totalOut = mergedOut.reduce((s, i) => s + (Number(i.bags) || 0), 0);
            const totalUsed = rawDaily.reduce(
              (s: number, r: any) => s + (Number(r.feedUsedBags) || 0),
              0,
            );
            const computedStock = Math.max(0, totalIn - totalOut - totalUsed);

            // Prefer latest daily-entry closing feed (same source as Today SF Close)
            const sortedDaily = [...rawDaily].sort((a: any, b: any) =>
              String(b.date || "").localeCompare(String(a.date || "")),
            );
            const latestClose = sortedDaily.find(
              (r: any) =>
                r.closingFeedStockBags != null &&
                r.closingFeedStockBags !== "" &&
                !isNaN(Number(r.closingFeedStockBags)),
            );
            const dailyCloseNum = latestClose
              ? Number(latestClose.closingFeedStockBags)
              : null;

            // Also check Today feed-log remaining bags (shared key)
            let feedLogRemaining: number | null = null;
            try {
              const storedFeed = await AsyncStorage.getItem(
                `@broiler_farm_feed_log_${assignedShedId}`,
              );
              if (storedFeed) {
                const parsed = JSON.parse(storedFeed);
                if (
                  Array.isArray(parsed) &&
                  parsed[0]?.remainingBags != null &&
                  // Ignore notebook mock seed (356) unless it was user-saved
                  !String(parsed[0]?.id || "").startsWith("f-")
                ) {
                  feedLogRemaining = Number(parsed[0].remainingBags);
                }
              }
            } catch {
              // ignore
            }

            const storedClose = await AsyncStorage.getItem(STORAGE_KEY_CLOSING_STOCK);
            const storedCloseNum = storedClose ? parseFloat(storedClose) : NaN;

            // Priority: daily close → stored daily close → feed log → IN−OUT−used
            let nextStock = computedStock;
            if (dailyCloseNum != null && Number.isFinite(dailyCloseNum)) {
              nextStock = Math.max(0, dailyCloseNum);
            } else if (!isNaN(storedCloseNum)) {
              nextStock = Math.max(0, storedCloseNum);
            } else if (feedLogRemaining != null && Number.isFinite(feedLogRemaining)) {
              nextStock = Math.max(0, feedLogRemaining);
            }

            setAvailableStockBags(nextStock);
            await AsyncStorage.setItem(STORAGE_KEY_CLOSING_STOCK, `${nextStock}`);
            return;
          }
        } catch (syncErr) {
          console.warn("Server feed sync fallback to local cache:", syncErr);
        }
      }

      // 3. Offline / fallback state from AsyncStorage (no mock IN/OUT seed)
      setFeedInList(localIn.length > 0 ? localIn : []);
      setFeedOutList(localOut.length > 0 ? localOut : []);

      const storedStock = await AsyncStorage.getItem(STORAGE_KEY_CLOSING_STOCK);
      if (storedStock) {
        const numStock = parseInt(storedStock, 10);
        if (!isNaN(numStock)) {
          setAvailableStockBags(numStock);
          return;
        }
      }
      const storedFeed = await AsyncStorage.getItem(
        `@broiler_farm_feed_log_${assignedShedId}`,
      );
      if (storedFeed) {
        const parsed = JSON.parse(storedFeed);
        if (Array.isArray(parsed) && parsed[0]?.remainingBags !== undefined) {
          setAvailableStockBags(Number(parsed[0].remainingBags) || 0);
          return;
        }
      }
      setAvailableStockBags(0);
    } catch (err) {
      console.warn("Error loading feed transaction data", err);
    }
  };

  return {
    // State values
    feedInList,
    setFeedInList,
    feedOutList,
    setFeedOutList,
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
  };
}
