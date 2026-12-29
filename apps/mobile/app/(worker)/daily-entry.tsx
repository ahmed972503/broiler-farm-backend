import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Alert,
  Modal,
  Platform,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme, brandColors } from "../../src/theme";
import { useAuthStore } from "../../src/store/useAuthStore";
import { Button, Input, Card, Badge, showToast, FormModal } from "../../src/components/ui";
import { apiFetch, API_BASE_URL, beginPullRefresh } from "../../src/api/client";
import { OfflineStore } from "../../src/db/offlineStore";
import { useSyncStore, syncAndConfirm } from "../../src/store/useSyncStore";
import {
  calculateBirdsRemaining,
  farmTodayStr,
  filterFlockRecords,
  flockDayNumber,
  recordMortality,
  summarizeFlock,
} from "@broiler/shared";
import type { FlockRecordWindow } from "@broiler/shared";
import { useTranslation } from "react-i18next";
import { MORTALITY_REASONS } from "./today";
import { resolveWorkerShed, isRealBatchId, isRealShedId } from "../../src/utils/shedHelper";
import {
  WORKER_FEED_TYPE_SELECTOR_ENABLED,
  WORKER_STOCK_INOUT_ENABLED,
  WORKER_DAILY_EXTRA_FIELDS_ENABLED,
  WORKER_SHIFT_TIME_ENABLED,
} from "../../src/features/flags";
import {
  flockDayFromPlacement,
  nextFlockDay,
} from "../../src/components/worker/today/helpers";
import { showDialog } from "../../src/components/ui/AppDialog";
import { loadFlockDailyRecords } from "../../src/utils/dailyRecordSource";
import { DailyRecordActions } from "../../src/components/dailyRecord/DailyRecordActions";

/** Prefer a real number (including 0); only show dash when missing. */
function numOrDash(value: unknown): number | "—" {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  return Number.isFinite(n) ? n : "—";
}

/**
 * Close Birds = Open Birds - 24h Mort - Lifted.
 * Culls are recorded only and are NOT deducted (owner rule).
 */
function computeCloseBirds(
  birdsOpen: number,
  mort24h: number,
  liftedBirds = 0,
): number {
  return Math.max(0, birdsOpen - mort24h - liftedBirds);
}

/** One day's used feed bags — same derivation summarizeShedFeed uses. */
function feedUsedBagsOf(r: any): number {
  return (
    Number(r?.feedUsedBags ?? r?.feed24h) ||
    (Number(r?.feedUsedDayShiftBags ?? r?.feedDay ?? r?.feedUsedDayBags) || 0) +
      (Number(r?.feedUsedNightShiftBags ?? r?.feedNight ?? r?.feedUsedNightBags) || 0)
  );
}

/** One day's mortality via the shared formula (never stored cumulatives). */
function mortalityOf(r: any): number {
  return (
    recordMortality(r) ||
    Number(r?.mort24h) ||
    (Number(r?.mortDay ?? r?.mortalityDay) || 0) +
      (Number(r?.mortNight ?? r?.mortalityNight) || 0)
  );
}

interface RegisterDerived {
  totalFeed: number;
  totalMort: number;
  birdsOpen: number | "—";
  birdsClose: number | "—";
  day: number | "—";
  liftedBirds: number;
  totalLifted: number;
}

/** Map API / offline daily-record payload -> paper register table row.
 *  Cumulative/open/close values come from buildRegisterRows (recomputed
 *  flock-scoped), never from stored cumulative/opening/closing fields. */
function mapDailyToRegisterRow(r: any, idx = 0, derived?: RegisterDerived) {
  const feedDay = Number(
    r.feedUsedDayShiftBags ?? r.feedDay ?? r.feedUsedDayBags ?? 0,
  );
  const feedNight = Number(
    r.feedUsedNightShiftBags ?? r.feedNight ?? r.feedUsedNightBags ?? 0,
  );
  const feed24h = feedUsedBagsOf(r);
  const mortDay = Number(
    r.mortalityDayShift ?? r.mortDay ?? r.mortalityDay ?? 0,
  );
  const mortNight = Number(
    r.mortalityNightShift ?? r.mortNight ?? r.mortalityNight ?? 0,
  );
  const mort24h = mortalityOf(r);
  const liftedBirds = derived?.liftedBirds ?? (Number(r.liftedBirds) || 0);
  const iso = String(r.date || "").slice(0, 10);
  let dateLabel = iso;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const d = new Date(`${iso}T12:00:00`);
    if (!Number.isNaN(d.getTime())) {
      dateLabel = d.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "2-digit",
      });
    }
  }
  const remarks =
    r.feedRemarks ||
    (Number(r.feedReceivedBags) > 0
      ? `+${r.feedReceivedBags} in`
      : Number(r.feedTransferredOutBags) > 0
        ? `-${r.feedTransferredOutBags} out`
        : "");

  const birdsOpen = derived?.birdsOpen ?? numOrDash(r.openingBirds ?? r.birdsOpen);
  const birdsClose =
    derived?.birdsClose ??
    (typeof birdsOpen === "number"
      ? computeCloseBirds(birdsOpen, mort24h, liftedBirds)
      : "—");
  const dayNum = Number(r.ageInDays ?? r.dayNumber ?? r.day ?? 0);

  return {
    id: String(r.id || r._id || `${iso}-${idx}`),
    date: dateLabel,
    rawDate: iso,
    day: derived?.day ?? (dayNum > 0 ? dayNum : "—"),
    // Server-derived only; pending offline row without a server
    // value shows dash, never a local number (owner rule 2026-12-26).
    sfOpen: numOrDash(r.sfOpen ?? r.openingFeedStockBags),
    feedDay,
    feedNight,
    feed24h,
    totalFeed: derived?.totalFeed ?? feed24h,
    sfClose: numOrDash(r.sfClose ?? r.closingFeedStockBags),
    feedRemarks: remarks,
    birdsOpen,
    mortDay,
    mortNight,
    mort24h,
    totalMort: derived?.totalMort ?? mort24h,
    liftedBirds,
    totalLifted: derived?.totalLifted ?? liftedBirds,
    // Recorded for reference only; never deducted from birdsClose.
    culls: Number(r.culls) || 0,
    birdsClose,
    // Identity for Edit/Delete actions on this row.
    shedId: String(r.shedId?.id || r.shedId?._id || r.shedId || ""),
    batchId: String(r.batchId?.id || r.batchId?._id || r.batchId || ""),
    feedReceivedBags: Number(r.feedReceivedBags) || 0,
    feedTransferredOutBags: Number(r.feedTransferredOutBags) || 0,
  };
}

/**
 * THE register rows: flock-scoped via filterFlockRecords + the shared
 * summarizeFlock (one row per day, old-flock rows excluded). Total Feed /
 * Total Mort are recomputed running sums (stored cumulativeFeedBags /
 * cumulativeMortality are ignored, they can belong to an old flock), and
 * remaining birds = placed - mortality - lifted (culls NOT deducted),
 * so the latest Close Birds equals summarizeFlock's liveBirds.
 * Newest first for display.
 */
function buildRegisterRows(records: any[], window: FlockRecordWindow) {
  const scoped = filterFlockRecords(records || [], window);
  const summary = summarizeFlock(scoped, window);
  const placed = Number(window.chicksPlaced) || 0;

  let cumFeed = 0;
  let cumMort = 0;
  let cumLiftedDaily = 0;
  // Offline fallback when placed is unknown: chain from the first stored
  // opening, still deducting mortality + lifted (never culls).
  let runningOpen: number | null = null;

  const asc = summary.records.map((r: any, idx: number) => {
    const mort24h = mortalityOf(r);
    const liftedBirds = Number(r.liftedBirds) || 0;
    const birdsOpen: number | "—" =
      placed > 0
        ? calculateBirdsRemaining(placed, cumMort, 0, cumLiftedDaily)
        : runningOpen ?? numOrDash(r.openingBirds ?? r.birdsOpen);

    cumFeed += feedUsedBagsOf(r);
    cumMort += mort24h;
    cumLiftedDaily += liftedBirds;

    const birdsClose: number | "—" =
      placed > 0
        ? calculateBirdsRemaining(placed, cumMort, 0, cumLiftedDaily)
        : typeof birdsOpen === "number"
          ? computeCloseBirds(birdsOpen, mort24h, liftedBirds)
          : "—";
    runningOpen = typeof birdsClose === "number" ? birdsClose : null;

    const storedDay = Number(r.ageInDays ?? r.dayNumber ?? r.day ?? 0);
    return mapDailyToRegisterRow(r, idx, {
      totalFeed: Math.round(cumFeed * 100) / 100,
      totalMort: cumMort,
      birdsOpen,
      birdsClose,
      day:
        flockDayNumber(window.placementDate, r.date) ??
        (storedDay > 0 ? storedDay : "—"),
      liftedBirds,
      totalLifted: cumLiftedDaily,
    });
  });

  // Sale lifting is admin-side (worker cannot read /api/sales); the shed
  // payload's birdsRemaining already includes it, and the caller passes
  // it in as salesLiftedBirds. Its date is unknown here, so reconcile
  // the extra lifted birds on the latest row: latest Close Birds then
  // equals the shared remaining = placed - mortality - lifted.
  const salesExtra = summary.totalLifted - cumLiftedDaily;
  if (placed > 0 && salesExtra > 0 && asc.length > 0) {
    const latest = asc[asc.length - 1];
    latest.liftedBirds += salesExtra;
    latest.totalLifted = summary.totalLifted;
    latest.birdsClose = summary.liveBirds;
  }

  return [...asc].reverse();
}

/**
 * Flock window for the shared formulas, from the shed's active batch.
 * Sale-lifted birds are derived from the batch payload (workers cannot
 * read admin-only /api/sales): backend birdsRemaining already equals
 * placed - cumulativeMortality - lifted, so lifted falls out of it.
 */
function flockWindowFromBatch(
  batch: any,
  shedId?: string,
  currentBatchId?: string,
): FlockRecordWindow {
  const placed = Number(batch?.chicksPlaced) || 0;
  const placement = String(batch?.placementDate || batch?.startDate || "").slice(0, 10);
  const cumMort = Number(batch?.cumulativeMortality);
  const remaining = Number(batch?.birdsRemaining);
  const salesLiftedBirds =
    placed > 0 && Number.isFinite(cumMort) && Number.isFinite(remaining)
      ? Math.max(0, placed - cumMort - remaining)
      : undefined;
  return {
    batchId: String(batch?._id || batch?.id || currentBatchId || "") || undefined,
    shedId: shedId || undefined,
    placementDate: /^\d{4}-\d{2}-\d{2}$/.test(placement) ? placement : undefined,
    chicksPlaced: placed || undefined,
    // No ageInDays scope: placement..today is the one window every
    // screen shares (stale stored age dropped rows on one screen).
    todayStr: farmTodayStr(),
    salesLiftedBirds,
  };
}

// Real flock historical sample rows matching the farm notebook (Photos 1 & 5)
const SAMPLE_REGISTER_ROWS: any[] = [];

export default function DailyEntryScreen() {
  const { colors, spacing, typography, borderRadius, mode } = useTheme();
  const { user, token } = useAuthStore();
  const { syncWithServer } = useSyncStore();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const todayStr = farmTodayStr();

  const { shedId, shedName: currentShedName, isShed1 } = resolveWorkerShed(user);

  const [date, setDate] = useState(todayStr);
  // Shift UI disabled → default full day so day+night fields both stay available
  const [shift, setShift] = useState<"day" | "night" | "full">(
    WORKER_SHIFT_TIME_ENABLED ? "day" : "full",
  );

  // Daily Entry form opens as a pop-up (FormModal) from the header button;
  // the screen itself shows the header + register table.
  const [showEntryCard, setShowEntryCard] = useState(false);

  // Shift-specific Feed
  const [feedDayBags, setFeedDayBags] = useState("");
  const [feedNightBags, setFeedNightBags] = useState("");
  // Opening stock is server-derived ONLY (owner rule 2026-12-26):
  // null = not loaded yet / offline, shown as unavailable. Never
  // seeded from AsyncStorage/local feed log/closing cache.
  const [openingStockBags, setOpeningStockBags] = useState<number | null>(null);
  const [serverStockInBags, setServerStockInBags] = useState(0);
  const [receivedBags, setReceivedBags] = useState("");
  const [transferredOutBags, setTransferredOutBags] = useState("");
  const [reportedClosingBags, setReportedClosingBags] = useState("");
  const [feedRemarks, setFeedRemarks] = useState("");

  // Shift-specific Mortality
  const [mortDay, setMortDay] = useState("");
  const [mortDayCause, setMortDayCause] = useState("Normal");
  const [isCustomDayReason, setIsCustomDayReason] = useState(false);
  const [customDayReasonNote, setCustomDayReasonNote] = useState("");

  const [mortNight, setMortNight] = useState("");
  const [mortNightCause, setMortNightCause] = useState("Normal");
  const [isCustomNightReason, setIsCustomNightReason] = useState(false);
  const [customNightReasonNote, setCustomNightReasonNote] = useState("");

  const [activeReasonTarget, setActiveReasonTarget] = useState<"day" | "night" | null>(null);
  const [culls, setCulls] = useState("");
  // Opening live birds — synced with Today page via shared AsyncStorage key
  const [openingBirds, setOpeningBirds] = useState("");

  // Auto-load accurate Opening Stock from saved farm history / live calculations
  useEffect(() => {
    const loadOpeningStock = async () => {
      try {
        // Active batch (placement date scopes the feed log to the live
        // flock; birdsRemaining is the opening-birds fallback below).
        let activeBatch: any = null;
        let placementISO: string | null = null;
        if (shedId) {
          try {
            const shedRes = await apiFetch(`/api/sheds/${shedId}`, { forceRefresh: true });
            activeBatch =
              shedRes?.data?.activeBatch || shedRes?.data?.currentBatch;
            const place = String(
              activeBatch?.placementDate || activeBatch?.startDate || "",
            ).slice(0, 10);
            if (/^\d{4}-\d{2}-\d{2}$/.test(place)) {
              placementISO = place;
            }
          } catch {
            // offline — fall back to cached values below
          }
        }

        // Opening birds priority (authentic server first, owner rule):
        // 1) active batch birdsRemaining / chicksPlaced from API
        // 2) offline only: shared live birds / chooza log on phone
        const serverBirds =
          activeBatch?.birdsRemaining ?? activeBatch?.chicksPlaced ?? null;
        if (serverBirds != null && Number(serverBirds) > 0) {
          setOpeningBirds(`${Number(serverBirds)}`);
          await AsyncStorage.setItem(
            `@broiler_farm_live_birds_${shedId}`,
            `${Number(serverBirds)}`,
          );
        } else if (!activeBatch) {
          // Offline/no server batch: phone-saved value is a fallback
          // for queueing only; server recomputes birds on sync.
          const storedLiveBirds = await AsyncStorage.getItem(
            `@broiler_farm_live_birds_${shedId}`,
          );
          const liveOk =
            storedLiveBirds &&
            !isNaN(parseInt(storedLiveBirds, 10)) &&
            storedLiveBirds !== "19135" &&
            parseInt(storedLiveBirds, 10) > 0;
          if (liveOk) {
            setOpeningBirds(storedLiveBirds!);
          } else {
            const storedChooza = await AsyncStorage.getItem(
              `@broiler_farm_chooza_log_${shedId}`,
            );
            if (storedChooza) {
              const parsed = JSON.parse(storedChooza);
              const real = Array.isArray(parsed)
                ? parsed.filter((r: any) => !String(r?.id || "").match(/^c-\d$/))
                : [];
              if (real.length > 0 && real[0]?.remainingBirds != null) {
                setOpeningBirds(`${real[0].remainingBirds}`);
              }
            }
          }
        }

        // Opening stock: authentic server ledger ONLY. The shed
        // payload's feedLedger (shared summarizeShedFeed on the
        // server) gives this date's sfOpen; a date with no ledger
        // row opens at the last ledger close before it. Mobile
        // local numbers (feed log / closing cache) are NEVER used:
        // an empty local log once sent opening 0 while 20 issued
        // bags sat in Shed 3. Offline/no server value -> unavailable
        // (null); the entry still queues and the server derives
        // opening/closing when sync lands.
        const ledger: any[] = Array.isArray(activeBatch?.feedLedger)
          ? activeBatch.feedLedger
          : [];
        if (activeBatch && ledger.length >= 0 && activeBatch.feedRemainingBags != null) {
          const entry = ledger.find(
            (l: any) => String(l?.date || "").slice(0, 10) === date,
          );
          const prev = [...ledger]
            .reverse()
            .find((l: any) => String(l?.date || "").slice(0, 10) < date);
          const open = entry
            ? Number(entry.sfOpen)
            : prev
              ? Number(prev.sfClose)
              : 0;
          setOpeningStockBags(Number.isFinite(open) ? open : null);
          setServerStockInBags(
            entry ? Math.max(0, Number(entry.stockInBags) || 0) : 0,
          );
        } else {
          setOpeningStockBags(null);
          setServerStockInBags(0);
        }
      } catch (err) {
        console.warn("Error loading opening stock", err);
        setOpeningStockBags(null);
      }

    };

    loadOpeningStock();
  }, [shedId, date]);

  // Live register table rows (saved entries — not hardcoded sample)
  const [registerRows, setRegisterRows] = useState<any[]>([]);
  // "loading" until the server register answers: 0 rows / empty text
  // must never paint before that. "offline" = phone-saved rows.
  const [registerState, setRegisterState] = useState<
    "loading" | "ready" | "offline"
  >("loading");
  // Active-flock window + raw register source, kept in refs so the
  // optimistic save rebuilds rows with the same flock scope/formula.
  const flockWindowRef = useRef<FlockRecordWindow | null>(null);
  const registerSourceRef = useRef<any[]>([]);

  // starter/grower/finisher UI disabled via WORKER_FEED_TYPE_SELECTOR_ENABLED
  const feedType = "feed";
  const [litter, setLitter] = useState<"dry" | "normal" | "wet">("normal");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [batchId, setBatchId] = useState<string>("");
  const [placementDateISO, setPlacementDateISO] = useState<string>("");
  const [savedOfflineNotice, setSavedOfflineNotice] = useState(false);

  // Catching calculator state (from bottom of paper register)
  const [catchingTotalKg, setCatchingTotalKg] = useState("3475");
  const [catchingAvgWeightKg, setCatchingAvgWeightKg] = useState("2.25");

  useEffect(() => {
    const fetchShedBatch = async () => {
      const sid = user?.assignedShedId || user?.shed?.id;
      if (sid) {
        try {
          const res = await apiFetch(`/api/sheds/${sid}`, { forceRefresh: true });
          const batch =
            res?.data?.activeBatch ||
            res?.data?.currentBatch ||
            null;
          if (res.success && res.data?.currentBatchId) {
            setBatchId(res.data.currentBatchId);
          } else if (batch?._id || batch?.id) {
            setBatchId(String(batch._id || batch.id));
          }
          const place = String(
            batch?.placementDate || batch?.startDate || "",
          ).slice(0, 10);
          if (/^\d{4}-\d{2}-\d{2}$/.test(place)) {
            setPlacementDateISO(place);
          }
          if (batch) {
            flockWindowRef.current = flockWindowFromBatch(
              batch,
              sid,
              res.data?.currentBatchId,
            );
          }
        } catch {
          /* batch unknown offline: omit it, server resolves current flock */
        }
      }
    };
    fetchShedBatch();
  }, [user]);

  /** One entry per calendar day — today's row if already saved. */
  const existingTodayEntry = useMemo(
    () =>
      registerRows.find(
        (r) => String(r.rawDate || "").slice(0, 10) === date,
      ) || null,
    [registerRows, date],
  );

  /** Auto flock day: placement → Day N, else last entry + gap. */
  const flockDay = useMemo(() => {
    if (existingTodayEntry && typeof existingTodayEntry.day === "number") {
      return existingTodayEntry.day;
    }
    if (placementDateISO) {
      return flockDayFromPlacement(date, placementDateISO);
    }
    const prior = registerRows.find(
      (r) =>
        String(r.rawDate || "").slice(0, 10) < date &&
        typeof r.day === "number" &&
        r.day > 0,
    );
    if (prior) {
      return nextFlockDay(
        Number(prior.day),
        String(prior.rawDate).slice(0, 10),
        date,
      );
    }
    return null;
  }, [existingTodayEntry, placementDateISO, date, registerRows]);

  const loadRegisterRows = async () => {
    try {
      // Resolve the active-flock window first (SWR-cached shed payload
      // answers instantly) so even cached rows are flock-scoped: old
      // flock rows must never flash in this flock's register.
      let window: FlockRecordWindow =
        flockWindowRef.current || {
          shedId: shedId || undefined,
          todayStr: farmTodayStr(),
        };
      if (shedId) {
        try {
          const shedRes = await apiFetch(
            `/api/sheds/${encodeURIComponent(shedId)}`,
            { forceRefresh: true },
          );
          const batch =
            shedRes?.data?.activeBatch || shedRes?.data?.currentBatch;
          if (batch) {
            window = flockWindowFromBatch(
              batch,
              shedId,
              shedRes.data?.currentBatchId,
            );
            flockWindowRef.current = window;
            if (window.batchId) setBatchId(window.batchId);
            if (window.placementDate) {
              setPlacementDateISO(String(window.placementDate));
            }
          }
        } catch {
          // offline — keep the last known window (or shed-only scope)
        }
      }

      // THE same source Today ledger uses: server shed records
      // overlaid with pending offline mutations only, flock-scoped,
      // one row per calendar day. The entity cache is NOT merged
      // over a server response (stale isOffline cache rows made this
      // register show a 4th row / 4,920 while Today showed 4,940).
      const { records: rows, fromServer } = shedId
        ? await loadFlockDailyRecords(shedId, window)
        : { records: [] as any[], fromServer: false };
      setRegisterState(fromServer ? "ready" : "offline");

      registerSourceRef.current = rows;
      const mapped = buildRegisterRows(rows, window);
      setRegisterRows(mapped);

      // Keep form opening birds in sync with latest flock-scoped close
      const latest = mapped[0];
      if (latest && typeof latest.birdsClose === "number") {
        setOpeningBirds(String(latest.birdsClose));
        await AsyncStorage.setItem(
          `@broiler_farm_live_birds_${shedId}`,
          String(latest.birdsClose),
        );
      }
    } catch (err) {
      console.warn("loadRegisterRows failed", err);
      setRegisterState("offline");
    }
  };

  useEffect(() => {
    // Shed switch: previous shed's rows must not paint as this shed's.
    setRegisterState("loading");
    setRegisterRows([]);
    loadRegisterRows();
  }, [shedId]);

  // 24h Totals
  const numFeedDay = parseFloat(feedDayBags) || 0;
  const numFeedNight = parseFloat(feedNightBags) || 0;
  const totalFeed24h =
    shift === "day"
      ? numFeedDay
      : shift === "night"
        ? numFeedNight
        : numFeedDay + numFeedNight;

  const numMortDay = parseInt(mortDay, 10) || 0;
  const numMortNight = parseInt(mortNight, 10) || 0;
  const totalMort24h =
    shift === "day"
      ? numMortDay
      : shift === "night"
        ? numMortNight
        : numMortDay + numMortNight;
  const numCulls = parseInt(culls, 10) || 0;
  const numOpeningBirds = parseInt(openingBirds, 10) || 0;
  // Close = Open - 24h Mort - Lifted (no lifted input here; culls not deducted)
  const numClosingBirds = computeCloseBirds(numOpeningBirds, totalMort24h);

  // Stock Reconciliation
  const openingKnown = openingStockBags != null;
  const numOpening = openingStockBags ?? 0;
  // Stock IN/OUT UI disabled — keep movement at 0 so closing math stays opening − used
  const numReceived = WORKER_STOCK_INOUT_ENABLED
    ? parseFloat(receivedBags) || 0
    : 0;
  const numTransferOut = WORKER_STOCK_INOUT_ENABLED
    ? parseFloat(transferredOutBags) || 0
    : 0;
  // Server stock-in already dispatched today counts toward
  // availability; worker Stock IN duplicating it must not double.
  const availableBags =
    numOpening + Math.max(serverStockInBags, numReceived) - numTransferOut;
  const expectedClosing = Math.max(0, availableBags - totalFeed24h);
  const reportedClosingNum =
    reportedClosingBags !== ""
      ? parseFloat(reportedClosingBags)
      : expectedClosing;
  const hasShortage =
    reportedClosingBags !== "" && reportedClosingNum < expectedClosing - 0.01;

  // Catching birds calculation
  const totalKgNum = parseFloat(catchingTotalKg) || 0;
  const avgKgNum = parseFloat(catchingAvgWeightKg) || 0;
  const calculatedBirds =
    avgKgNum > 0 ? Math.round(totalKgNum / avgKgNum) : 0;

  const handleSubmit = async () => {
    const rawAssigned: any = user?.assignedShedId;
    const shedId: string =
      (typeof rawAssigned === "string"
        ? rawAssigned
        : rawAssigned?.id || rawAssigned?._id) ||
      user?.shed?.id ||
      "";
    if (!isRealShedId(shedId)) {
      showToast({
        type: "warning",
        title: "Shed Assigned Nahi",
        message: "Worker has no assigned shed.",
      });
      showDialog("Error", "Worker has no assigned shed.");
      return;
    }

    // 1 din = 1 entry: same date upserts (same id). Block only if somehow invalid.
    const isUpdate = !!existingTodayEntry;

    // Validation only against the authentic server opening. Offline
    // (opening unknown) the entry queues; server derives on sync.
    if (openingKnown && totalFeed24h > availableBags) {
      showToast({
        type: "warning",
        title: tx("Feed Cannot Go Negative", "Feed Minus Nahi Ho Sakti"),
        message: tx(
          `Only ${availableBags} bags available (Opening ${numOpening}). You entered ${totalFeed24h} bags used.`,
          `Sirf ${availableBags} boriyan maujood hain (Opening ${numOpening}). Aap ne ${totalFeed24h} use ki.`,
        ),
      });
      showDialog(
        tx("Feed Cannot Go Negative", "Feed Minus Nahi Ho Sakti"),
        tx(
          `Only ${availableBags} bags available (Opening ${numOpening}). You entered ${totalFeed24h} bags used. Reduce day/night feed or add Stock IN first.`,
          `Sirf ${availableBags} boriyan maujood hain (Opening ${numOpening}). Aap ne ${totalFeed24h} use ki. Day/Night kam karein ya pehle Stock IN add karein.`,
        ),
      );
      return;
    }

    setLoading(true);

    const ageInDays = flockDay ?? undefined;

    const payload = {
      batchId: isRealBatchId(batchId) ? batchId : undefined,
      shedId,
      date,
      shift,
      ageInDays,
      dayNumber: ageInDays,
      feedUsedDayShiftBags: shift === "night" ? 0 : numFeedDay,
      feedUsedNightShiftBags: shift === "day" ? 0 : numFeedNight,
      feedUsedBags: totalFeed24h,
      // No opening/closing in payload: server derives both from
      // dispatch + daily records (owner rule 2026-12-26).
      feedReceivedBags: numReceived,
      feedTransferredOutBags: numTransferOut,
      feedRemarks: feedRemarks.trim(),
      mortalityDayShift: shift === "night" ? 0 : numMortDay,
      mortalityDayCause: mortDayCause.trim(),
      mortalityNightShift: shift === "day" ? 0 : numMortNight,
      mortalityNightCause: mortNightCause.trim(),
      mortalityCount: totalMort24h,
      mortality24h: totalMort24h,
      // Culls are recorded but not deducted from surviving birds
      culls: numCulls,
      openingBirds: numOpeningBirds,
      closingBirds: numClosingBirds,
      feedType,
      litterCondition: litter,
      notes: notes.trim(),
      clientUpdatedAt: new Date().toISOString(),
      isOffline: true,
    };

    try {
      const recordId = `daily_${date}_${shedId}`;
      const queued = await OfflineStore.enqueueMutation(
        "DAILY_RECORD",
        "CREATE",
        { ...payload, id: recordId, _id: recordId },
        `daily_full_${date}_${shedId}`,
      );
      // No local closing-stock cache: stock numbers come from the
      // server only (owner rule 2026-12-26).
      // Sync live birds with Today / Ledger badges
      if (numClosingBirds > 0 || numOpeningBirds > 0) {
        await AsyncStorage.setItem(
          `@broiler_farm_live_birds_${shedId}`,
          `${numClosingBirds}`,
        );
        setOpeningBirds(`${numClosingBirds}`);
      }
      setSavedOfflineNotice(false);

      // Optimistic table update — rebuild through the same flock-scoped
      // builder so cumulatives/remaining stay recomputed, not stored.
      const optimisticSource = [
        ...registerSourceRef.current.filter(
          (r) => String(r.date || "").slice(0, 10) !== date,
        ),
        {
          ...payload,
          id: recordId,
          _id: recordId,
          openingFeedStockBags: openingKnown ? numOpening : undefined,
          closingFeedStockBags: openingKnown ? expectedClosing : undefined,
        },
      ];
      registerSourceRef.current = optimisticSource;
      setRegisterRows(
        buildRegisterRows(
          optimisticSource,
          flockWindowRef.current || {
            shedId: shedId || undefined,
            batchId: batchId || undefined,
            placementDate: placementDateISO || undefined,
            todayStr: farmTodayStr(),
          },
        ),
      );

      // Then reconcile from cache/server (local wins for this date)
      await loadRegisterRows();

      const syncState = await syncAndConfirm(
        syncWithServer,
        API_BASE_URL,
        token,
        user?.id,
        queued.clientMutationId,
      );
      await loadRegisterRows();
      // Honest banner: only when this save is still pending after sync.
      setSavedOfflineNotice(syncState !== "synced");

      showToast({
        type: syncState === "synced" ? "success" : "warning",
        title: isUpdate
          ? tx("Aaj ki entry update ho gayi", "Today's entry updated")
          : tx("Daily record saved!", "Rozana Khata Mehfooz Ho Gaya!"),
        message: tx(
          `Day ${ageInDays ?? "—"} · ${date} (1 entry / day)${syncState === "synced" ? " — server par sync ho gaya" : " — phone mein mehfooz, sync pending hai"}`,
          `Day ${ageInDays ?? "—"} · ${date} (1 din = 1 entry)${syncState === "synced" ? " — server par sync ho gaya" : " — phone mein mehfooz, sync pending hai"}`,
        ),
      });

      // Saved — close the pop-up back to the header + register summary.
      setShowEntryCard(false);

      try {
        showDialog(
          isUpdate
            ? tx("Updated", "Update Ho Gaya")
            : tx("Saved", "Mehfooz Ho Gaya!"),
          tx(
            `Day ${ageInDays ?? "—"} saved. Only one entry allowed per day — saving again updates today's row.`,
            `Day ${ageInDays} save ho gaya. Ek din mein ek hi entry — dobara save se aaj ki row update hoti hai.`,
          ),
        );
      } catch {
        // Alert unavailable in some Jest/web hosts
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Save Failed",
        message: err.message || "Failed to save daily entry",
      });
      try {
        showDialog("Error", err.message || "Failed to save entry");
      } catch {
        // Alert unavailable in some Jest/web hosts
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            beginPullRefresh(); // pull = server-fresh, bypass 3-min cache
            await loadRegisterRows();
            setRefreshing(false);
          }}
          colors={[colors.primary]}
        />
      }
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.container,
        {
          padding: spacing.base,
          maxWidth: 900,
          alignSelf: "center",
          width: "100%",
        },
      ]}
      testID="daily-entry-scroll-view"
    >
      {/* Top Header Bar */}
      <View style={styles.topBar}>
        <View style={{ flex: 1, marginRight: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", minWidth: 0 }}>
            <MaterialCommunityIcons
              name="book-open-page-variant"
              size={24}
              color={colors.primary}
              style={{ marginRight: 6 }}
            />
            <Text
              style={[
                styles.screenTitle,
                { flex: 1, minWidth: 0 },
                {
                  color: colors.text,
                  fontSize: typography.sizes.lg,
                  fontWeight: typography.weights.bold,
                },
              ]}
            >
              {tx("Daily Flock Record", "Rozana Choozon Ka Khata")}
            </Text>
          </View>

        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>


          <TouchableOpacity
            onPress={() => setShowEntryCard(true)}
            style={[
              styles.toggleEntryBtn,
              {
                backgroundColor: colors.primary,
                borderColor: colors.primary,
              },
            ]}
          >
            <Ionicons
              name="add-circle-outline"
              size={16}
              color="#FFFFFF"
              style={{ marginRight: 4 }}
            />
            <Text
              style={{
                color: "#FFFFFF",
                fontWeight: "700",
                fontSize: 12,
              }}
            >
              {tx("Write Daily Entry", "Rozana Entry Likhein")}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Saved Offline Banner */}
      {savedOfflineNotice && (
        <Card
          testID="saved-offline-banner"
          style={{
            backgroundColor: colors.successBg,
            borderColor: colors.success,
            marginBottom: spacing.md,
            borderWidth: 1.5,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Ionicons
              name="checkmark-circle"
              size={16}
              color={colors.success}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{ color: colors.success, fontWeight: "700", fontSize: 14 }}
            >
              {tx("Saved Offline", "Mehfooz Ho Gaya")}
            </Text>
          </View>
          <Text
            style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}
          >
            {tx(
              "Record saved in local offline storage and will sync when online.",
              "Record phone mein mehfooz ho gaya hai aur online hote hi sync ho jaye ga."
            )}
          </Text>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* FAST DAILY ENTRY FORM — pop-up (FormModal scrolls internally so the */}
      {/* long form stays usable). Mortality-reason Modal below is a sibling */}
      {/* at screen level, not nested inside this FormModal. */}
      {/* ========================================================================= */}
      <FormModal
        visible={showEntryCard}
        title={tx("Today's Daily Entry", "Aaj Ki Rozana Entry")}
        onClose={() => setShowEntryCard(false)}
      >
        <View
          style={[
            styles.paperEntryBox,
            {
              backgroundColor: colors.card,
              borderColor: colors.primary,
              borderRadius: borderRadius.md,
            },
          ]}
        >
          <View style={styles.entryHeaderRow}>
            <View>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <MaterialCommunityIcons
                  name="pencil-outline"
                  size={18}
                  color={colors.primary}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={{
                    fontSize: typography.sizes.base,
                    fontWeight: typography.weights.bold,
                    color: colors.primary,
                  }}
                >
                  {tx("Today's Daily Entry", "Aaj Ki Rozana Entry")}
                </Text>
              </View>
              <Text
                style={{
                  fontSize: 12,
                  color: colors.textSecondary,
                  marginTop: 4,
                  fontWeight: "600",
                }}
              >
                {tx(`Flock Day ${flockDay ?? "—"}`, `Flock Day ${flockDay ?? "—"}`)}
                {" · "}
                {date}
                {existingTodayEntry
                  ? tx(" · already saved (will update)", " · pehle save (update hogi)")
                  : tx(" · 1 entry / day", " · 1 din = 1 entry")}
              </Text>
            </View>
            <Badge
              label={
                existingTodayEntry
                  ? tx("Update today", "Aaj update")
                  : tx(`Day ${flockDay ?? "—"}`, `Day ${flockDay ?? "—"}`)
              }
              variant={existingTodayEntry ? "warning" : "info"}
              size="sm"
            />
          </View>

          {/* Shift Switcher — COMMENTED OUT when WORKER_SHIFT_TIME_ENABLED=false */}
          {WORKER_SHIFT_TIME_ENABLED ? (
          <View style={[styles.shiftRow, { marginVertical: spacing.sm }]}>
            {[
              { key: "day", label: tx("Day Shift", "Din Ka Shift") },
              { key: "night", label: tx("Night Shift", "Raat Ka Shift") },
              { key: "full", label: tx("Full Day", "Poora Din") },
            ].map((s) => (
              <TouchableOpacity
                key={s.key}
                onPress={() => setShift(s.key as any)}
                testID={`shift-tab-${s.key}`}
                style={[
                  styles.shiftTab,
                  {
                    backgroundColor:
                      shift === s.key ? colors.primary : colors.surface,
                    borderColor:
                      shift === s.key ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: shift === s.key ? "#fff" : colors.text,
                    fontWeight: "700",
                    fontSize: 11,
                  }}
                >
                  {s.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          ) : null}

          {/* 1. Feed & Mortality Quick Inputs Side-by-Side */}
          <View style={styles.twoColumnGrid}>
            {/* Feed Column */}
            <View style={[styles.columnBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.columnHeader}>
                <MaterialCommunityIcons
                  name="barley"
                  size={18}
                  color={colors.primary}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={{
                    fontWeight: "700",
                    color: colors.primary,
                    fontSize: 13,
                  }}
                >
                  {tx("Feed Used Bags", "Istemaal Shuda Feed")}
                </Text>
              </View>

              {/* Feed Type Selector (starter/grower/finisher) — COMMENTED OUT when WORKER_FEED_TYPE_SELECTOR_ENABLED=false */}
              {WORKER_FEED_TYPE_SELECTOR_ENABLED ? (
              <View style={styles.selectorRow}>
                {(["feed"] as const).map((type) => (
                  <TouchableOpacity
                    key={type}
                    onPress={() => {}}
                    style={[
                      styles.typeChip,
                      {
                        backgroundColor:
                          feedType === type ? colors.primary : colors.card,
                        borderColor:
                          feedType === type ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: feedType === type ? "#fff" : colors.text,
                        fontWeight: "700",
                        fontSize: 11,
                        textTransform: "capitalize",
                      }}
                    >
                      {type}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              ) : null}

              {(shift === "day" || shift === "full") && (
                <View style={{ marginVertical: 4 }}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                    {tx("Used Day Feed (Bags):", "Din Ki Khorak (Borian):")}
                  </Text>
                  <Input
                    testID="feed-day-input"
                    value={feedDayBags}
                    onChangeText={setFeedDayBags}
                    keyboardType="numeric"
                    suffix={tx("Bags", "Borian")}
                    inputStyle={styles.bigNumericInput}
                  />
                </View>
              )}

              {(shift === "night" || shift === "full") && (
                <View style={{ marginVertical: 4 }}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                    {tx("Used Night Feed (Bags):", "Raat Ki Khorak (Borian):")}
                  </Text>
                  <Input
                    testID="feed-night-input"
                    value={feedNightBags}
                    onChangeText={setFeedNightBags}
                    keyboardType="numeric"
                    suffix={tx("Bags", "Borian")}
                    inputStyle={styles.bigNumericInput}
                  />
                </View>
              )}

              <View
                style={[
                  styles.metricCallout,
                  { backgroundColor: colors.card, borderColor: colors.border, marginTop: 6 },
                ]}
              >
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                  {tx("24h Feed:", "24h Feed:")}{" "}
                  <Text style={{ fontWeight: "700", color: colors.primary }}>
                    {totalFeed24h} {tx("Bags", "Borian")}
                  </Text>{" "}
                </Text>
              </View>
            </View>

            {/* Mortality Column */}
            <View style={[styles.columnBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.columnHeader}>
                <MaterialCommunityIcons
                  name="heart-broken"
                  size={18}
                  color={colors.danger}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={{
                    fontWeight: "700",
                    color: colors.danger,
                    fontSize: 13,
                  }}
                >
                  {tx("Mortality Count", "Amwaat Ki Tadaad")}
                </Text>
              </View>

              {(shift === "day" || shift === "full") && (
                <View style={{ marginVertical: 4 }}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                    {tx("Day Mortality Count:", "Din Ki Mout:")}
                  </Text>
                  <Input
                    testID="mort-day-input"
                    value={mortDay}
                    onChangeText={setMortDay}
                    keyboardType="number-pad"
                    suffix={tx("birds", "choozay")}
                    inputStyle={styles.bigNumericInput}
                  />

                  {/* Day Death Reason Dropdown */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setActiveReasonTarget("day")}
                    {...(Platform.OS === "web" ? ({ onClick: () => setActiveReasonTarget("day"), cursor: "pointer" } as any) : {})}
                    style={[
                      styles.reasonSelectBox,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
                      <Ionicons name="list" size={16} color={colors.primary} />
                      <Text
                        style={[
                          styles.reasonSelectText,
                          { color: mortDayCause ? colors.text : colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {mortDayCause || tx("Select Death Reason", "Mout Ki Wajah Chunein")}
                      </Text>
                    </View>
                    <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
                  </TouchableOpacity>

                  {isCustomDayReason && (
                    <Input
                      testID="mort-day-cause-input"
                      placeholder={tx("Type custom reason...", "Wajah likhein...")}
                      value={customDayReasonNote}
                      onChangeText={(val) => {
                        setCustomDayReasonNote(val);
                        setMortDayCause(val);
                      }}
                      containerStyle={{ marginTop: 6 }}
                    />
                  )}
                </View>
              )}

              {(shift === "night" || shift === "full") && (
                <View style={{ marginVertical: 4 }}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                    {tx("Night Mortality Count:", "Raat Ki Mout:")}
                  </Text>
                  <Input
                    testID="mort-night-input"
                    value={mortNight}
                    onChangeText={setMortNight}
                    keyboardType="number-pad"
                    suffix={tx("birds", "choozay")}
                    inputStyle={styles.bigNumericInput}
                  />

                  {/* Night Death Reason Dropdown */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setActiveReasonTarget("night")}
                    {...(Platform.OS === "web" ? ({ onClick: () => setActiveReasonTarget("night"), cursor: "pointer" } as any) : {})}
                    style={[
                      styles.reasonSelectBox,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
                      <Ionicons name="list" size={16} color={colors.primary} />
                      <Text
                        style={[
                          styles.reasonSelectText,
                          { color: mortNightCause ? colors.text : colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {mortNightCause || tx("Select Death Reason", "Mout Ki Wajah Chunein")}
                      </Text>
                    </View>
                    <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
                  </TouchableOpacity>

                  {isCustomNightReason && (
                    <Input
                      testID="mort-night-cause-input"
                      placeholder={tx("Type custom reason...", "Wajah likhein...")}
                      value={customNightReasonNote}
                      onChangeText={(val) => {
                        setCustomNightReasonNote(val);
                        setMortNightCause(val);
                      }}
                      containerStyle={{ marginTop: 6 }}
                    />
                  )}
                </View>
              )}

              <Input
                testID="culls-input"
                label={tx("Culls & Weak Birds", "Zaya / Kamzor Choozay")}
                value={culls}
                onChangeText={setCulls}
                keyboardType="number-pad"
                suffix={tx("birds", "choozay")}
              />

              <View
                style={[
                  styles.metricCallout,
                  {
                    backgroundColor: colors.dangerBg,
                    borderColor: colors.danger,
                    marginTop: 6,
                  },
                ]}
              >
                <Text
                  style={{
                    color: colors.danger,
                    fontWeight: "700",
                    fontSize: 12,
                  }}
                >
                  {tx("24h Mortality Total:", "24h Kul Amwaat:")} {totalMort24h} {tx("birds", "choozay")}
                </Text>
              </View>
            </View>
          </View>

          {/* 2. Stock Reconciliation & Remarks */}
          <View
            style={[
              styles.ledgerDetailsBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
              <MaterialCommunityIcons
                name="package-variant-closed"
                size={16}
                color={colors.text}
                style={{ marginRight: 6 }}
              />
              <Text
                style={{
                  fontWeight: "700",
                  color: colors.text,
                  fontSize: 13,
                }}
              >
                {WORKER_STOCK_INOUT_ENABLED
                  ? tx("Feed Stock & Movement", "Khorak Ka Stock Aur Khata")
                  : tx("Feed Stock", "Khorak Ka Stock")}
              </Text>
            </View>

            <View style={styles.stockRow}>
              <View style={{ flex: 1, marginRight: WORKER_STOCK_INOUT_ENABLED ? 6 : 0 }}>
                <Input
                  testID="feed-opening-input"
                  label={tx("Opening Stock (server)", "Shuru Stock (server)")}
                  placeholder={tx("Unavailable offline", "Offline — server se ayega")}
                  value={openingKnown ? `${numOpening}` : ""}
                  editable={false}
                  keyboardType="numeric"
                />
              </View>
              {/* COMMENTED OUT when WORKER_STOCK_INOUT_ENABLED=false — + Stock IN / - Stock OUT */}
              {WORKER_STOCK_INOUT_ENABLED ? (
                <>
                  <View style={{ flex: 1, marginRight: 6 }}>
                    <Input
                      testID="feed-received-input"
                      label={tx("+ Stock IN", "+ Feed Aayi")}
                      value={receivedBags}
                      onChangeText={setReceivedBags}
                      keyboardType="numeric"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input
                      testID="feed-transfer-out-input"
                      label={tx("- Stock OUT", "- Feed Bheji")}
                      value={transferredOutBags}
                      onChangeText={setTransferredOutBags}
                      keyboardType="numeric"
                    />
                  </View>
                </>
              ) : null}
            </View>

            <Input
              testID="feed-closing-input"
              label={tx("Reported Closing Stock", "Baqi Bachi Hui Feed")}
              value={reportedClosingBags}
              onChangeText={setReportedClosingBags}
              keyboardType="numeric"
              suffix={tx("Bags", "Borian")}
            />

            {hasShortage && (
              <Badge
                testID="feed-shortage-badge"
                label={tx(
                  `Stock Shortage Detected (Expected: ${expectedClosing} bags, Reported: ${reportedClosingNum} bags)`,
                  `Stock Ki Kami (Chahiye: ${expectedClosing} borian, Darj: ${reportedClosingNum} borian)`
                )}
                variant="danger"
                style={{ marginTop: 4, marginBottom: 4 }}
              />
            )}

            <Input
              testID="feed-remarks-input"
              label={tx("Feed Remarks", "Feed Ke Remarks")}
              value={feedRemarks}
              onChangeText={setFeedRemarks}
            />


            <Input
              testID="daily-notes-input"
              label={tx("Notes", "Tafseelat")}
              placeholder={tx("Any observation or symptoms", "Koi ajeeb baat ya alamaat")}
              value={notes}
              onChangeText={setNotes}
            />
          </View>

          {/* Save Button */}
          <View style={{ marginTop: spacing.md }}>
            <Button
              testID="submit-daily-entry-btn"
              title={
                loading
                  ? t("common.loading")
                  : tx("Save Daily Entry", "Register Mein Darj Karein")
              }
              onPress={handleSubmit}
              loading={loading}
              size="lg"
            />
          </View>
        </View>
      </FormModal>

      {/* ========================================================================= */}
      {/* 15-COLUMN DIGITAL ROZANA REGISTER (EXACT NOTEBOOK VIEW FROM PHOTOS 1 & 5) */}
      {/* ========================================================================= */}
      <View style={styles.registerSheetContainer}>
        <View style={styles.sheetHeaderBanner}>
          <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <MaterialCommunityIcons
                name="book-open-page-variant"
                size={18}
                color={colors.text}
                style={{ marginRight: 6 }}
              />
              <Text
                style={[
                  styles.sheetTitle,
                  { color: colors.text, fontSize: typography.sizes.md, flex: 1, minWidth: 0 },
                ]}
              >
                {tx("16-Column Daily Register", "Rozana 16-Column Register")}
              </Text>
            </View>
            {/* Subtitle removed (owner 2026-12-29): "Farm notebook ledger • Daily flock intake & consumption" EN/UR preserved commented.
            <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
              {tx("Farm notebook ledger • Daily flock intake & consumption", "Notebook khata • Choozay ki rozana aamad aur kharch")}
            </Text> */}
          </View>
          <Badge
            label={
              registerState === "loading"
                ? tx("loading…", "load ho raha hai…")
                : `${registerRows.length} ${tx("rows", "rows")}`
            }
            variant="neutral"
            size="sm"
          />
        </View>

        {/* Horizontal Scroll Table */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={true}
          style={[styles.tableScrollView, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={styles.paperTable}>
            {/* Table Header 1: Column Groups */}
            <View style={[styles.tableHeaderRow, { backgroundColor: "#1E293B" }]}>
              <View style={[styles.cellStickyHeader, { width: 90 }]}>
                <Text style={styles.headerTextLight}>{tx("DATE", "TAREEKH")}</Text>
              </View>
              <View style={[styles.cellHeader, { width: 50 }]}>
                <Text style={styles.headerTextLight}>{tx("DAY", "DIN")}</Text>
              </View>
              <View style={[styles.cellHeader, { width: 75 }]}>
                <Text style={styles.headerTextLight}>{tx("SF (Open)", "SF (Shuru)")}</Text>
              </View>

              {/* Feed Group */}
              <View style={[styles.cellHeaderGroup, { width: 280 }]}>
                <Text style={styles.headerTextLight}>{tx("USED FEED", "ISTEMAAL FEED")}</Text>
                <View style={styles.subHeaderRow}>
                  <Text style={[styles.subHeaderText, { width: 65 }]}>{tx("DAY", "DIN")}</Text>
                  <Text style={[styles.subHeaderText, { width: 65 }]}>{tx("NIGHT", "RAAT")}</Text>
                  <Text style={[styles.subHeaderText, { width: 75 }]}>{tx("24h Feed", "24h Feed")}</Text>
                  <Text style={[styles.subHeaderText, { width: 75 }]}>{tx("Total Feed", "Kul Feed")}</Text>
                </View>
              </View>

              <View style={[styles.cellHeader, { width: 75 }]}>
                <Text style={styles.headerTextLight}>{tx("SF (Close)", "SF (Baqi)")}</Text>
              </View>
              {WORKER_STOCK_INOUT_ENABLED ? (
              <View style={[styles.cellHeader, { width: 140 }]}>
                <Text style={styles.headerTextLight}>{tx("Stock IN / OUT", "Aamad / Rawangi")}</Text>
              </View>
              ) : null}
              <View style={[styles.cellHeader, { width: 85 }]}>
                <Text style={styles.headerTextLight}>{tx("Open Birds", "Shuru Chooza")}</Text>
              </View>

              {/* Mortality Group */}
              <View style={[styles.cellHeaderGroup, { width: 280 }]}>
                <Text style={styles.headerTextLight}>{tx("MORTALITY", "AMWAAT")}</Text>
                <View style={styles.subHeaderRow}>
                  <Text style={[styles.subHeaderText, { width: 65 }]}>{tx("DAY", "DIN")}</Text>
                  <Text style={[styles.subHeaderText, { width: 65 }]}>{tx("NIGHT", "RAAT")}</Text>
                  <Text style={[styles.subHeaderText, { width: 75 }]}>{tx("24h Mort", "24h Maut")}</Text>
                  <Text style={[styles.subHeaderText, { width: 75 }]}>{tx("Total Mort", "Kul Maut")}</Text>
                </View>
              </View>

              <View style={[styles.cellHeader, { width: 85 }]}>
                <Text style={styles.headerTextLight}>{tx("Close Birds", "Baqi Chooza")}</Text>
              </View>
              <View style={[styles.cellHeader, { width: 85 }]}>
                <Text style={styles.headerTextLight}>{tx("ACT", "ACT")}</Text>
              </View>
            </View>

            {/* Table Rows: live saved daily records */}
            {registerRows.map((row, idx) => {
              const isToday =
                String(row.rawDate || "").slice(0, 10) === todayStr;
              const rowBg = isToday
                ? (mode === "dark" ? brandColors.primaryLightAlpha20 : brandColors.primaryBg)
                : idx % 2 === 0
                  ? colors.card
                  : colors.surface;

              return (
                <View
                  key={row.id || `${row.rawDate}-${idx}`}
                  style={[
                    styles.tableRow,
                    {
                      backgroundColor: rowBg,
                      borderBottomColor: colors.border,
                    },
                  ]}
                >
                  <View style={[styles.cellSticky, { width: 90, backgroundColor: rowBg, borderColor: colors.border }]}>
                    <Text
                      style={[
                        styles.cellTextBold,
                        { color: isToday ? colors.primary : colors.text },
                      ]}
                    >
                      {row.date}
                    </Text>
                  </View>
                  <View style={[styles.cell, { width: 50, borderColor: colors.border }]}>
                    <Text style={[styles.cellTextBold, { color: colors.text }]}>{row.day}</Text>
                  </View>
                  <View style={[styles.cell, { width: 75, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.textSecondary }]}>{row.sfOpen}</Text>
                  </View>

                  {/* Feed columns */}
                  <View style={[styles.cell, { width: 65, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.textSecondary }]}>{row.feedDay}</Text>
                  </View>
                  <View style={[styles.cell, { width: 65, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.textSecondary }]}>{row.feedNight}</Text>
                  </View>
                  <View
                    style={[
                      styles.cell,
                      {
                        width: 75,
                        borderColor: colors.border,
                        backgroundColor: isToday
                          ? (mode === "dark" ? brandColors.primaryLightAlpha30 : brandColors.primaryBgSoft)
                          : (mode === "dark" ? "rgba(51, 65, 85, 0.5)" : "#F1F5F9"),
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.cellTextBold,
                        { color: mode === "dark" ? brandColors.primarySoft : "#0F766E" },
                      ]}
                    >
                      {row.feed24h}
                    </Text>
                  </View>
                  <View style={[styles.cell, { width: 75, borderColor: colors.border }]}>
                    <Text style={[styles.cellTextBold, { color: colors.text }]}>{row.totalFeed}</Text>
                  </View>

                  <View style={[styles.cell, { width: 75, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.textSecondary }]}>{row.sfClose}</Text>
                  </View>
                  {WORKER_STOCK_INOUT_ENABLED ? (
                  <View style={[styles.cell, { width: 140, borderColor: colors.border }]}>
                    <Text
                      numberOfLines={1}
                      style={[styles.cellTextItalic, { color: colors.secondary }]}
                    >
                      {row.feedRemarks || "-"}
                    </Text>
                  </View>
                  ) : null}
                  <View style={[styles.cell, { width: 85, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.textSecondary }]}>{row.birdsOpen}</Text>
                  </View>

                  {/* Mortality columns */}
                  <View style={[styles.cell, { width: 65, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.danger }]}>
                      {row.mortDay}
                    </Text>
                  </View>
                  <View style={[styles.cell, { width: 65, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.danger }]}>
                      {row.mortNight}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.cell,
                      {
                        width: 75,
                        borderColor: colors.border,
                        backgroundColor: mode === "dark" ? "rgba(239, 68, 68, 0.2)" : "#FEE2E2",
                      },
                    ]}
                  >
                    <Text style={[styles.cellTextBold, { color: colors.danger }]}>
                      {row.mort24h}
                    </Text>
                  </View>
                  <View style={[styles.cell, { width: 75, borderColor: colors.border }]}>
                    <Text style={[styles.cellTextBold, { color: mode === "dark" ? "#FCA5A5" : "#991B1B" }]}>
                      {row.totalMort}
                    </Text>
                  </View>

                  <View style={[styles.cell, { width: 85, borderColor: colors.border }]}>
                    <Text style={[styles.cellTextBold, { color: colors.text }]}>{row.birdsClose}</Text>
                  </View>

                  {/* Entries are never locked: Edit + Delete always. */}
                  <View style={[styles.cell, { width: 85, borderColor: colors.border }]}>
                    <DailyRecordActions
                      tx={tx}
                      onChanged={loadRegisterRows}
                      record={{
                        id: row.id,
                        _id: row.id,
                        date: row.rawDate,
                        shedId: row.shedId || shedId,
                        batchId: row.batchId,
                        feedUsedDayShiftBags: row.feedDay,
                        feedUsedNightShiftBags: row.feedNight,
                        feedUsedBags: row.feed24h,
                        openingFeedStockBags:
                          typeof row.sfOpen === "number" ? row.sfOpen : undefined,
                        feedReceivedBags: row.feedReceivedBags,
                        feedTransferredOutBags: row.feedTransferredOutBags,
                        mortalityDayShift: row.mortDay,
                        mortalityNightShift: row.mortNight,
                        mortalityCount: row.mort24h,
                        culls: row.culls,
                        openingBirds:
                          typeof row.birdsOpen === "number"
                            ? row.birdsOpen
                            : undefined,
                      }}
                    />
                  </View>
                </View>
              );
            })}

            {registerState === "loading" ? (
              <View style={{ padding: 24, alignItems: "center", justifyContent: "center", width: 800 }}>
                <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: "600" }}>
                  {tx("Loading from server…", "Server se load ho raha hai…")}
                </Text>
              </View>
            ) : registerRows.length === 0 ? (
              <View style={{ padding: 24, alignItems: "center", justifyContent: "center", width: 800 }}>
                <MaterialCommunityIcons name="information-outline" size={24} color={colors.textSecondary} />
                <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 6, fontWeight: "600" }}>
                  {registerState === "offline"
                    ? tx(
                        "Offline — server se record nahi aya. Internet check karein.",
                        "Offline — server se record nahi aya. Internet check karein.",
                      )
                    : tx(
                        `${currentShedName}: no daily records yet. Save an entry above.`,
                        `${currentShedName}: abhi koi rozana record nahi. Upar se save karo.`,
                      )}
                </Text>
              </View>
            ) : null}
          </View>
        </ScrollView>

        {/* ========================================================================= */}
        {/* CATCHING / SALES CALCULATOR — COMMENTED OUT when WORKER_DAILY_EXTRA_FIELDS_ENABLED=false */}
        {/* ========================================================================= */}
        {WORKER_DAILY_EXTRA_FIELDS_ENABLED ? (
        <View
          style={[
            styles.catchingCard,
            {
              backgroundColor: mode === "dark" ? "rgba(245, 158, 11, 0.12)" : "#FEF3C7",
              borderColor: mode === "dark" ? "#B45309" : "#F59E0B",
            },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <MaterialCommunityIcons
              name="truck-fast"
              size={20}
              color={mode === "dark" ? "#FBBF24" : "#B45309"}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{
                fontWeight: "700",
                color: mode === "dark" ? "#FDE68A" : "#92400E",
                fontSize: 14,
              }}
            >
              {tx("Catching & Sales Calculation", "Gari Aur Farokht Ka Hisab")}
            </Text>
          </View>
          <Text style={{ fontSize: 11, color: mode === "dark" ? "#FCD34D" : "#78350F", marginTop: 2 }}>
            {tx(
              "Formula: Total Weight (kg) ÷ Average Weight (kg) = Birds Sold",
              "Formula: Kul Wazan (kg) ÷ Ausat Wazan (kg) = Chooza"
            )}
          </Text>

          <View style={styles.catchingInputsRow}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={{ fontSize: 11, fontWeight: "600", color: mode === "dark" ? "#FDE68A" : "#92400E" }}>
                {tx("Total Weight (kg):", "Kul Wazan (kg):")}
              </Text>
              <Input
                value={catchingTotalKg}
                onChangeText={setCatchingTotalKg}
                keyboardType="numeric"
                suffix="kg"
              />
            </View>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={{ fontSize: 11, fontWeight: "600", color: mode === "dark" ? "#FDE68A" : "#92400E" }}>
                {tx("Average Weight (kg):", "Ausat Wazan (kg):")}
              </Text>
              <Input
                value={catchingAvgWeightKg}
                onChangeText={setCatchingAvgWeightKg}
                keyboardType="numeric"
                suffix="kg"
              />
            </View>
            <View
              style={[
                styles.catchingResultBox,
                {
                  backgroundColor: mode === "dark" ? "rgba(217, 119, 6, 0.25)" : "#FDE68A",
                  borderColor: "#D97706",
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: "700", color: mode === "dark" ? "#FEF3C7" : "#78350F" }}>
                {tx("Birds Sold:", "Gari Mein Gaye:")}
              </Text>
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "800",
                  color: mode === "dark" ? "#FBBF24" : "#92400E",
                }}
              >
                {calculatedBirds}
              </Text>
            </View>
          </View>
          <Text style={{ fontSize: 11, color: mode === "dark" ? "#FCD34D" : "#92400E", fontStyle: "italic" }}>
            {tx(
              `Example: ${totalKgNum} kg ÷ ${avgKgNum} kg = ${calculatedBirds} Birds`,
              `Misaal: ${totalKgNum} kg ÷ ${avgKgNum} kg = ${calculatedBirds} Chooza`
            )}
          </Text>
        </View>
        ) : null}
      </View>

      {/* Mortality Reason Dropdown Modal */}
      <Modal
        visible={!!activeReasonTarget}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setActiveReasonTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContent,
              {
                maxWidth: 440,
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
              },
            ]}
          >
            <View style={[styles.modalHeader, { backgroundColor: "#1E40AF" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons name="list" size={20} color="#FFFFFF" />
                <Text style={styles.modalTitle}>
                  {tx(
                    activeReasonTarget === "day" ? "Select Day Mortality Reason" : "Select Night Mortality Reason",
                    activeReasonTarget === "day" ? "Din Ki Mout Ki Wajah Chunein" : "Raat Ki Mout Ki Wajah Chunein"
                  )}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setActiveReasonTarget(null)}
                {...(Platform.OS === "web" ? ({ onClick: () => setActiveReasonTarget(null), cursor: "pointer" } as any) : {})}
              >
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: 14, maxHeight: 420 }}>
              {MORTALITY_REASONS.map((r, idx) => {
                const reasonLabel = isUrdu ? r.ur : r.en;
                const currentVal = activeReasonTarget === "day" ? mortDayCause : mortNightCause;
                const isSelected = currentVal === reasonLabel;
                return (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => {
                      if (r.en === "Other / Custom") {
                        if (activeReasonTarget === "day") {
                          setIsCustomDayReason(true);
                          setMortDayCause(customDayReasonNote || (isUrdu ? "Koi Aur Wajah" : "Other / Custom"));
                        } else {
                          setIsCustomNightReason(true);
                          setMortNightCause(customNightReasonNote || (isUrdu ? "Koi Aur Wajah" : "Other / Custom"));
                        }
                      } else {
                        if (activeReasonTarget === "day") {
                          setIsCustomDayReason(false);
                          setMortDayCause(reasonLabel);
                        } else {
                          setIsCustomNightReason(false);
                          setMortNightCause(reasonLabel);
                        }
                      }
                      setActiveReasonTarget(null);
                    }}
                    {...(Platform.OS === "web" ? ({ onClick: () => {
                      if (r.en === "Other / Custom") {
                        if (activeReasonTarget === "day") {
                          setIsCustomDayReason(true);
                          setMortDayCause(customDayReasonNote || (isUrdu ? "Koi Aur Wajah" : "Other / Custom"));
                        } else {
                          setIsCustomNightReason(true);
                          setMortNightCause(customNightReasonNote || (isUrdu ? "Koi Aur Wajah" : "Other / Custom"));
                        }
                      } else {
                        if (activeReasonTarget === "day") {
                          setIsCustomDayReason(false);
                          setMortDayCause(reasonLabel);
                        } else {
                          setIsCustomNightReason(false);
                          setMortNightCause(reasonLabel);
                        }
                      }
                      setActiveReasonTarget(null);
                    }, cursor: "pointer" } as any) : {})}
                    style={[
                      styles.reasonOptionItem,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                      isSelected && [
                        styles.reasonOptionItemActive,
                        {
                          backgroundColor: mode === "dark" ? "rgba(37, 99, 235, 0.2)" : "#EFF6FF",
                          borderColor: "#3B82F6",
                        },
                      ],
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <Ionicons
                        name={isSelected ? "radio-button-on" : (r.icon as any) || "help-circle-outline"}
                        size={18}
                        color={isSelected ? "#2563EB" : colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.reasonOptionText,
                          { color: colors.text },
                          isSelected && { color: mode === "dark" ? "#93C5FD" : "#1E40AF", fontWeight: "700" },
                        ]}
                      >
                        {reasonLabel}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 90,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  screenTitle: {},
  screenSubtitle: {},

  toggleEntryBtn: {
    flexShrink: 0,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  paperEntryBox: {
    borderWidth: 1.5,
    padding: 12,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  entryHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  shiftRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  shiftTab: {
    flex: 1,
    marginHorizontal: 2,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: "center",
  },
  twoColumnGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 10,
  },
  columnBox: {
    flex: 1,
    minWidth: 260,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  columnHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 3,
  },
  quickCounterRow: {
    flexDirection: "row",
    marginBottom: 4,
  },
  stepperButton: {
    flex: 1,
    paddingVertical: 4,
    alignItems: "center",
    borderRadius: 4,
    borderWidth: 1,
    marginHorizontal: 2,
  },
  stepperText: {
    fontWeight: "700",
    fontSize: 12,
  },
  bigNumericInput: {
    fontSize: 16,
    fontWeight: "700",
  },
  selectorRow: {
    flexDirection: "row",
    marginBottom: 6,
  },
  typeChip: {
    flex: 1,
    marginHorizontal: 2,
    paddingVertical: 6,
    alignItems: "center",
    borderRadius: 4,
    borderWidth: 1,
  },
  metricCallout: {
    padding: 6,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: "center",
  },
  ledgerDetailsBox: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginTop: 6,
  },
  stockRow: {
    flexDirection: "row",
    marginBottom: 4,
  },
  registerSheetContainer: {
    marginTop: 8,
  },
  sheetHeaderBanner: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  sheetTitle: {
    fontWeight: "800",
  },
  tableScrollView: {
    borderWidth: 1,
    borderRadius: 8,
    overflow: "hidden",
  },
  paperTable: {
    flexDirection: "column",
  },
  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  cellHeader: {
    padding: 8,
    borderRightWidth: 1,
    borderColor: "#334155",
    justifyContent: "center",
    alignItems: "center",
  },
  cellStickyHeader: {
    padding: 8,
    borderRightWidth: 1,
    borderColor: "#334155",
    justifyContent: "center",
    alignItems: "center",
  },
  cellHeaderGroup: {
    borderRightWidth: 1,
    borderColor: "#334155",
    alignItems: "center",
    paddingTop: 4,
  },
  subHeaderRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#334155",
    marginTop: 4,
  },
  subHeaderText: {
    color: "#94A3B8",
    fontSize: 10,
    fontWeight: "700",
    textAlign: "center",
    paddingVertical: 3,
    borderRightWidth: 0.5,
    borderRightColor: "#334155",
  },
  headerTextLight: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
  },
  cell: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRightWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  cellSticky: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRightWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  cellText: {
    fontSize: 11,
    textAlign: "center",
  },
  cellTextBold: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  cellTextItalic: {
    fontSize: 10,
    fontStyle: "italic",
    textAlign: "center",
  },
  catchingCard: {
    borderWidth: 1.5,
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  catchingInputsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 6,
  },
  catchingResultBox: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 90,
  },
  reasonSelectBox: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
    ...(Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as any) : {}),
  },
  reasonSelectText: {
    fontSize: 14,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  modalContent: {
    width: "100%",
    borderRadius: 12,
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  modalTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  reasonOptionItem: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 8,
    ...(Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as any) : {}),
  },
  reasonOptionItemActive: {
    borderWidth: 1.5,
  },
  reasonOptionText: {
    fontSize: 14,
  },
});
