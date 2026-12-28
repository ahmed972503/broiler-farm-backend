import { useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  FeedEntry,
  ChoozaEntry,
  DoctorContactItem,
  MedicalGuideItem,
  BackendFlockSummary,
} from "../types";
import {
  getTodayISO,
  calculateFlockDay,
  toDateKey,
  nextFlockDay,
  flockDayFromPlacement,
  isoToFormattedDate,
  isStaleFeedCache,
  dedupeByDateKey,
  flockFeedRemainingBags,
} from "../helpers";
import {
  getFeedBrands,
  FeedBrandItem,
} from "../../../../services/feedBrandService";
import { apiFetch } from "../../../../api/client";
import {
  recordMortality,
  calculateBirdsRemaining,
  summarizeFlock,
} from "@broiler/shared";
import { envelopeRows, unpackRows } from "../../../../db/cacheReconciliation";
import { loadFlockDailyRecords } from "../../../../utils/dailyRecordSource";

export interface UsePersistenceParams {
  assignedShedId: string;
  isShed1: boolean;
  setFeedLog: (log: FeedEntry[]) => void;
  setChoozaLog: (log: ChoozaEntry[]) => void;
  setDoctorsList: (docs: DoctorContactItem[]) => void;
  setMedicalList: (meds: MedicalGuideItem[]) => void;
  setFeedSfOpen: (val: string) => void;
  setFeedDay: (val: string) => void;
  setChoozaStartingBirds: (val: string) => void;
  setChoozaDay: (val: string) => void;
  setFeedBrandsList: (brands: FeedBrandItem[]) => void;
  setActiveTab: (tab: "feed" | "chooza" | "doctor") => void;
  setInitialPlaced?: (n: number) => void;
  setFlockBreed?: (breed: string) => void;
  setPlacementDateISO?: (iso: string) => void;
  setActiveBatchId?: (id: string) => void;
  setBackendSummary?: (summary: BackendFlockSummary | null) => void;
}

export function usePersistence({
  assignedShedId,
  isShed1,
  setFeedLog,
  setChoozaLog,
  setDoctorsList,
  setMedicalList,
  setFeedSfOpen,
  setFeedDay,
  setChoozaStartingBirds,
  setChoozaDay,
  setFeedBrandsList,
  setActiveTab,
  setInitialPlaced,
  setFlockBreed,
  setPlacementDateISO,
  setActiveBatchId,
  setBackendSummary,
}: UsePersistenceParams) {
  const STORAGE_KEY_FEED = `@broiler_farm_feed_log_${assignedShedId}`;
  const STORAGE_KEY_CHOOZA = `@broiler_farm_chooza_log_${assignedShedId}`;
  const STORAGE_KEY_DOCTORS = "@broiler_farm_doctors_list_v2";
  const STORAGE_KEY_MEDICAL = `@broiler_farm_medical_list_v2_${assignedShedId}`;
  const LEGACY_MEDICAL_KEY = "@broiler_farm_medical_list_v2";
  const STORAGE_KEY_ACTIVE_TAB = `@broiler_farm_today_active_tab_${assignedShedId}`;

  // Server truth state for this shed. "loading" until the shed payload
  // answers: initial []/0 state must never paint as authentic stock,
  // birds, Day or empty shed. "offline" keeps local rows labelled.
  const [serverState, setServerState] = useState<
    "loading" | "ready" | "offline"
  >("loading");
  const loadedForShedRef = useRef<string | null>(null);

  // Persistent Storage Save Helpers (Persists immediately across page refreshes)
  const saveAndPersistFeedLog = async (updated: FeedEntry[]) => {
    setFeedLog(updated);
    try {
      await AsyncStorage.setItem(STORAGE_KEY_FEED, JSON.stringify(envelopeRows(updated as any[],{shedId:assignedShedId})));
      if (updated[0]?.remainingBags !== undefined) {
        // Daily Entry reads the shed-scoped key; keep the legacy
        // unscoped key too for the admin shed screen.
        await AsyncStorage.setItem(
          `@broiler_farm_daily_closing_stock_${assignedShedId}`,
          `${updated[0].remainingBags}`
        );
      }
    } catch (e) {
      console.warn("AsyncStorage save error for feedLog", e);
    }
  };

  const saveAndPersistChoozaLog = async (updated: ChoozaEntry[]) => {
    setChoozaLog(updated);
    try {
      await AsyncStorage.setItem(STORAGE_KEY_CHOOZA, JSON.stringify(updated));
    } catch (e) {
      console.warn("AsyncStorage save error for choozaLog", e);
    }
  };

  const saveAndPersistDoctorsList = async (updated: DoctorContactItem[]) => {
    setDoctorsList(updated);
    try {
      await AsyncStorage.setItem(STORAGE_KEY_DOCTORS, JSON.stringify(updated));
    } catch (e) {
      console.warn("AsyncStorage save error for doctorsList", e);
    }
  };

  const saveAndPersistMedicalList = async (updated: MedicalGuideItem[]) => {
    setMedicalList(updated);
    try {
      await AsyncStorage.setItem(STORAGE_KEY_MEDICAL, JSON.stringify(envelopeRows(updated as any[],{shedId:assignedShedId})));
    } catch (e) {
      console.warn("AsyncStorage save error for medicalList", e);
    }
  };

  // Restore persisted state on component mount / page refresh
  const loadPersistedFarmRecords = async () => {
    // Shed switch (tabs stay mounted): back to loading, never show the
    // previous shed's numbers as this shed's. Pull-to-refresh on the
    // same shed keeps the ready screen (no zero flash either way).
    if (loadedForShedRef.current !== assignedShedId) {
      setServerState("loading");
    }
    try {
      const storedFeed = await AsyncStorage.getItem(STORAGE_KEY_FEED);
      if (storedFeed) {
        const parsed = unpackRows(JSON.parse(storedFeed)).rows;
        // Drop notebook mock rows (id f-1…f-4 → remainingBags 356 demo)
        const realFeed = Array.isArray(parsed)
          ? parsed.filter((r: any) => !String(r?.id || "").match(/^f-\d$/))
          : [];
        // Negative SF CLOSE / pre-placement dates = stale cache → clear, hydrate from API
        if (realFeed.length > 0 && !isStaleFeedCache(realFeed, null)) {
          const sanitized = realFeed.map((r: any) => ({
            ...r,
            sfOpen: Math.max(0, Number(r.sfOpen) || 0),
            remainingBags: Math.max(0, Number(r.remainingBags) || 0),
            feedDay: Math.max(0, Number(r.feedDay) || 0),
            feedNight: Math.max(0, Number(r.feedNight) || 0),
            usedBags: Math.max(0, Number(r.usedBags) || 0),
            receivedBags: Math.max(0, Number(r.receivedBags) || 0),
          }));
          setFeedLog(sanitized);
          // SF Open NOT seeded from local log (owner rule
          // 2026-12-26): server summary below is the only source.
          // Day number set after placement is known (below)
        } else {
          setFeedLog([]);
          setFeedSfOpen("");
          setFeedDay("1");
          await AsyncStorage.setItem(STORAGE_KEY_FEED, JSON.stringify([]));
        }
      } else {
        // First visit: start empty. Real rows come from daily-records / worker saves.
        setFeedLog([]);
        setFeedSfOpen("");
        setFeedDay("1");
      }

      const liveBirdsKey = `@broiler_farm_live_birds_${assignedShedId}`;
      // Do NOT trust local live badge yet — server sync below is source of truth.
      // Keep chooza table empty until we know placed/server remaining (avoids flash of 19480).
      setChoozaLog([]);
      setChoozaStartingBirds("0");
      setChoozaDay("1");
      try {
        await AsyncStorage.removeItem(liveBirdsKey);
      } catch {
        // ignore
      }

      const storedDocs = await AsyncStorage.getItem(STORAGE_KEY_DOCTORS);
      if (storedDocs) {
        const parsed = JSON.parse(storedDocs);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setDoctorsList(parsed);
        }
      }

      let storedMeds = await AsyncStorage.getItem(STORAGE_KEY_MEDICAL);
      if (!storedMeds) { const legacy=await AsyncStorage.getItem(LEGACY_MEDICAL_KEY); if(legacy){await AsyncStorage.setItem(STORAGE_KEY_MEDICAL,legacy); await AsyncStorage.removeItem(LEGACY_MEDICAL_KEY); storedMeds=legacy;} }
      if (storedMeds) { const parsed=unpackRows(JSON.parse(storedMeds)).rows; if(parsed.length>0)setMedicalList(parsed as any); }

      const storedBrands = await getFeedBrands();
      if (storedBrands && storedBrands.length > 0) {
        setFeedBrandsList(storedBrands);
      }

      const storedActiveTab = await AsyncStorage.getItem(STORAGE_KEY_ACTIVE_TAB);
      if (
        storedActiveTab === "feed" ||
        storedActiveTab === "chooza" ||
        storedActiveTab === "doctor"
      ) {
        setActiveTab(storedActiveTab);
      }

      // SF Open comes from the server summary only — never the
      // local daily-closing cache (owner rule 2026-12-26).
      try {

        const shedRes = assignedShedId
          ? await apiFetch(`/api/sheds/${assignedShedId}`, { forceRefresh: true })
          : null;
        if (!assignedShedId || !shedRes?.success) {
          // No server answer: keep local rows, labelled offline.
          // Never present an unconfirmed empty shed as authentic.
          setServerState("offline");
          return;
        }
        const batch =
          shedRes?.data?.activeBatch || shedRes?.data?.currentBatch;
        // STRICT SHED ISOLATION: no active flock in THIS shed = empty.
        // Never show another shed's feed/birds from local cache.
        if (!batch) {
          setFeedLog([]);
          setChoozaLog([]);
          setFeedSfOpen("0");
          setChoozaStartingBirds("0");
          setBackendSummary?.(null);
          setInitialPlaced?.(0);
          setActiveBatchId?.("");
          await AsyncStorage.setItem(STORAGE_KEY_FEED, JSON.stringify([]));
          await AsyncStorage.setItem(STORAGE_KEY_CHOOZA, JSON.stringify([]));
          await AsyncStorage.removeItem(`@broiler_farm_daily_closing_stock_${assignedShedId}`);
          await AsyncStorage.removeItem("@broiler_farm_daily_closing_stock");
          loadedForShedRef.current = assignedShedId;
          setServerState("ready");
          return;
        }
        // Guardrail: issued bags are shed stock. Server shared formula
        // (summarizeShedFeed) is source of truth for Remaining + ledger
        // chain; daily closing alone showed 0 with 20 issued bags.
        const serverFeedRemaining =
          batch?.feedRemainingBags != null
            ? Math.max(0, Number(batch.feedRemainingBags) || 0)
            : null;
        const serverFeedLedger: any[] = Array.isArray(batch?.feedLedger)
          ? batch.feedLedger
          : [];
        if (serverFeedRemaining != null) {
          setFeedSfOpen(`${serverFeedRemaining}`);
        }
        // KPI source of truth: backend summary (shared summarizeFlock /
        // summarizeShedFeed on the server), not the last stored row.
        setBackendSummary?.(
          batch
            ? {
                batchId: String(batch.id || batch._id || ""),
                liveBirds:
                  batch.birdsRemaining != null
                    ? Math.max(0, Number(batch.birdsRemaining) || 0)
                    : null,
                feedRemainingBags: serverFeedRemaining,
                cumulativeMortality:
                  batch.cumulativeMortality != null
                    ? Number(batch.cumulativeMortality) || 0
                    : null,
                feedUsedBags:
                  batch.feedUsedBags != null
                    ? Number(batch.feedUsedBags) || 0
                    : null,
              }
            : null,
        );
        const chicksPlaced = Number(batch?.chicksPlaced) || 0;
        if (chicksPlaced > 0) {
          setInitialPlaced?.(chicksPlaced);
        }
        if (batch?.breed) {
          setFlockBreed?.(String(batch.breed));
        }
        if (batch?.placementDate) {
          const placeISO = String(batch.placementDate).slice(0, 10);
          setPlacementDateISO?.(placeISO);
          // Header + form MUST share the same placement-based day
          const todayDay = `${flockDayFromPlacement(getTodayISO(), placeISO)}`;
          setChoozaDay(todayDay);
          setFeedDay(todayDay);

          // Re-check feed cache against placement (drop pre-placement demo rows)
          try {
            const feedNowRaw = await AsyncStorage.getItem(STORAGE_KEY_FEED);
            const feedNow = feedNowRaw ? JSON.parse(feedNowRaw) : [];
            const realNow = Array.isArray(feedNow)
              ? feedNow.filter((r: any) => !String(r?.id || "").match(/^f-\d$/))
              : [];
            if (isStaleFeedCache(realNow, placeISO)) {
              setFeedLog([]);
              await AsyncStorage.setItem(STORAGE_KEY_FEED, JSON.stringify([]));
            } else {
              // SF Open must equal the KPI stock: backend summary when
              // present, else the flock formula over scoped rows —
              // never the last stored row's remainingBags.
              const scopedAsc = [...realNow]
                .filter((r: any) => {
                  const k = toDateKey(String(r.date || ""));
                  return k >= placeISO && k <= getTodayISO();
                })
                .sort((a: any, b: any) =>
                  toDateKey(String(a.date || "")).localeCompare(
                    toDateKey(String(b.date || "")),
                  ),
                );
              const latestStock =
                serverFeedRemaining != null
                  ? serverFeedRemaining
                  : scopedAsc.length > 0
                    ? flockFeedRemainingBags(scopedAsc)
                    : null;
              if (latestStock != null) {
                setFeedSfOpen(`${latestStock}`);
                await AsyncStorage.setItem(
                  `@broiler_farm_daily_closing_stock_${assignedShedId}`,
                  `${latestStock}`,
                );
              }
            }
          } catch {
            // ignore
          }
        }

        // ALWAYS sync LIVE BIRDS from server (admin source of truth)
        const serverBirds =
          batch?.birdsRemaining != null
            ? Number(batch.birdsRemaining)
            : batch?.chicksPlaced != null
              ? Number(batch.chicksPlaced)
              : null;
        if (serverBirds != null && serverBirds > 0) {
          const live = `${serverBirds}`;
          setChoozaStartingBirds(live);
          await AsyncStorage.setItem(liveBirdsKey, live);
        }

        // Hydrate ONLY this shed's ACTIVE flock (never another shed's 8000 birds on a 5500 flock)
        const activeBatchId = String(
          batch?.id || batch?._id || shedRes?.data?.currentBatchId || "",
        );
        if (activeBatchId) {
          setActiveBatchId?.(activeBatchId);
        }
        const placeISOChooza = batch?.placementDate
          ? String(batch.placementDate).slice(0, 10)
          : null;

        // THE same source Daily Register uses: server shed records
        // overlaid with pending offline mutations only, flock-scoped
        // and deduped by calendar date. Stale entity-cache/local rows
        // must not resurrect a row here that Register dropped (or
        // vice versa) — that was the 4,920 vs 4,940 clash.
        const { records: rawDaily, fromServer: dailyFromServer } =
          await loadFlockDailyRecords(assignedShedId, {
            batchId: activeBatchId || undefined,
            shedId: assignedShedId,
            placementDate: placeISOChooza || undefined,
            chicksPlaced,
            todayStr: getTodayISO(),
          });

        // Wipe any stale local chooza that belongs to another flock (8000 vs 5500)
        try {
          const staleRaw = await AsyncStorage.getItem(STORAGE_KEY_CHOOZA);
          const staleParsed = staleRaw ? JSON.parse(staleRaw) : [];
          if (Array.isArray(staleParsed) && staleParsed.length > 0) {
            const bad = staleParsed.some(
              (row: any) =>
                (chicksPlaced > 0 &&
                  Number(row?.chicksPlaced) > chicksPlaced) ||
                (chicksPlaced > 0 &&
                  Number(row?.remainingBirds) > chicksPlaced) ||
                (placeISOChooza &&
                  toDateKey(String(row?.date || "")) < placeISOChooza),
            );
            if (bad) {
              await AsyncStorage.setItem(STORAGE_KEY_CHOOZA, JSON.stringify([]));
              setChoozaLog([]);
            }
          }
        } catch {
          // ignore
        }

        // Always rebuild chooza ledger from THIS flock's daily records (matches admin)
        if (rawDaily.length > 0) {
          const mapped: ChoozaEntry[] = rawDaily
            .map((r: any) => {
              const dateISO = String(r.date || "").slice(0, 10);
              const mortDay = Number(r.mortalityDayShift) || 0;
              const mortNight = Number(r.mortalityNightShift) || 0;
              const mort24 = recordMortality(r);
              const open = Math.min(
                chicksPlaced > 0 ? chicksPlaced : Number.MAX_SAFE_INTEGER,
                Number(r.openingBirds) ||
                  (Number(r.closingBirds) || 0) + mort24 ||
                  chicksPlaced,
              );
              const close = Math.min(
                open,
                Number(r.closingBirds) || Math.max(0, open - mort24),
              );
              // Placement date is source of truth: stale stored day
              // (e.g. batch created a day before birds placed) must not win.
              const dayNum = placeISOChooza
                ? flockDayFromPlacement(dateISO, placeISOChooza)
                : Number(r.ageInDays) || Number(r.dayNumber) || 1;
              return {
                id: String(r.id || r._id || `daily-${dateISO}`),
                date: isoToFormattedDate(dateISO || getTodayISO()),
                dayNumber: dayNum,
                timeRange: "08:00 AM - 08:00 PM",
                chicksPlaced: open,
                mortDay,
                mortNight,
                totalMort24h: mort24,
                culls:
                  r.culls != null && r.culls !== "" ? r.culls : "-",
                deathReason:
                  r.mortalityDayCause || r.deathReason || "Normal",
                remainingBirds: close,
                liftedBirds: Number(r.liftedBirds) || 0,
                batchId: String(r.batchId?.id || r.batchId?._id || r.batchId || activeBatchId || ""),
                shedId: String(r.shedId?.id || r.shedId?._id || r.shedId || assignedShedId),
              } as ChoozaEntry;
            })
            .sort((a: ChoozaEntry, b: ChoozaEntry) =>
              toDateKey(b.date).localeCompare(toDateKey(a.date)),
            );
          // Merge locally-saved rows only when the server was
          // unreachable; with a server response, pending mutations
          // are already merged and a local-only row is stale/deleted.
          try {
            if (!dailyFromServer) {
            const localRaw = await AsyncStorage.getItem(STORAGE_KEY_CHOOZA);
            const localRows = localRaw ? JSON.parse(localRaw) : [];
            if (Array.isArray(localRows)) {
              const serverKeys = new Set(mapped.map((m) => toDateKey(m.date)));
              for (const row of localRows) {
                const k = toDateKey(String(row?.date || ""));
                if (!k || serverKeys.has(k)) continue;
                if (placeISOChooza && k < placeISOChooza) continue;
                if (chicksPlaced > 0 && Number(row?.chicksPlaced) > chicksPlaced) continue;
                mapped.push(row as ChoozaEntry);
              }
            }
            }
          } catch { /* ignore */ }
          // Recompute opening/remaining chain: placed - mortality -
          // lifted (culls not deducted), so stale stored closingBirds
          // cannot make live birds disagree with ledger totals.
          if (chicksPlaced > 0) {
            const asc = [...mapped].sort((a,b)=>toDateKey(a.date).localeCompare(toDateKey(b.date)));
            let cumMort = 0; let cumLifted = 0;
            for (const row of asc) {
              row.chicksPlaced = calculateBirdsRemaining(chicksPlaced, cumMort, 0, cumLifted);
              cumMort += Number(row.totalMort24h) || 0;
              cumLifted += Number((row as any).liftedBirds) || 0;
              row.remainingBirds = calculateBirdsRemaining(chicksPlaced, cumMort, 0, cumLifted);
            }
          }
          // 1 calendar day = 1 chooza row
          const mappedDeduped = dedupeByDateKey(
            [...mapped].sort((a,b)=>toDateKey(b.date).localeCompare(toDateKey(a.date))),
          );
          if (mappedDeduped.length > 0) {
            const mapped = mappedDeduped;
            setChoozaLog(mapped);
            await AsyncStorage.setItem(
              STORAGE_KEY_CHOOZA,
              JSON.stringify(mapped),
            );
            // LIVE BIRDS = backend summary; fallback is the shared
            // summarizeFlock over this flock's records. The last stored
            // row's remainingBirds must never win over either.
            const todayKey = getTodayISO();
            const throughToday = [...mapped]
              .filter((r) => toDateKey(String(r.date || "")) <= todayKey)
              .sort(
                (a, b) => (Number(a.dayNumber) || 0) - (Number(b.dayNumber) || 0),
              );
            const lastThroughToday = throughToday[throughToday.length - 1];
            const liveNum =
              serverBirds != null && serverBirds >= 0
                ? serverBirds
                : summarizeFlock(rawDaily, {
                    batchId: activeBatchId || undefined,
                    shedId: assignedShedId,
                    placementDate: placeISOChooza || undefined,
                    chicksPlaced,
                    todayStr: todayKey,
                  }).liveBirds;
            const live = `${liveNum}`;
            setChoozaStartingBirds(live);
            await AsyncStorage.setItem(liveBirdsKey, live);
            setChoozaDay(
              placeISOChooza
                ? `${flockDayFromPlacement(todayKey, placeISOChooza)}`
                : `${lastThroughToday?.dayNumber || 1}`,
            );
          }
        } else if (serverBirds != null && serverBirds > 0) {
          // No daily rows yet — still show admin remaining
          setChoozaStartingBirds(`${serverBirds}`);
          await AsyncStorage.setItem(liveBirdsKey, `${serverBirds}`);
        }

        const localFeedRaw = await AsyncStorage.getItem(STORAGE_KEY_FEED);
        const localFeedParsed = localFeedRaw ? JSON.parse(localFeedRaw) : [];
        const placeISOHydrate = batch?.placementDate
          ? String(batch.placementDate).slice(0, 10)
          : null;
        const realFeedLocal = Array.isArray(localFeedParsed)
          ? localFeedParsed.filter(
              (r: any) => !String(r?.id || "").match(/^f-\d$/),
            )
          : [];
        // Also invalidate feed cache if it came from another flock
        if (
          chicksPlaced > 0 &&
          realFeedLocal.some(
            (r: any) =>
              (placeISOHydrate &&
                toDateKey(String(r?.date || "")) < placeISOHydrate),
          )
        ) {
          await AsyncStorage.setItem(STORAGE_KEY_FEED, JSON.stringify([]));
          setFeedLog([]);
        }

        // Server response always wins over the local feed cache:
        // edits/deletes made elsewhere must show here too.
        const feedNeedsHydrate =
          dailyFromServer ||
          serverFeedLedger.length > 0 ||
          realFeedLocal.length === 0 ||
          isStaleFeedCache(realFeedLocal, placeISOHydrate) ||
          (placeISOHydrate &&
            realFeedLocal.some(
              (r: any) =>
                toDateKey(String(r?.date || "")) < placeISOHydrate,
            ));
        if (dailyFromServer && rawDaily.length === 0) {
          setFeedLog([]);
          await AsyncStorage.setItem(STORAGE_KEY_FEED, JSON.stringify([]));
        }
        if (feedNeedsHydrate && rawDaily.length > 0) {
          const feedMapped: FeedEntry[] = rawDaily
            .filter(
              (r: any) =>
                r &&
                (r.feedUsedBags != null ||
                  r.closingFeedStockBags != null ||
                  r.openingFeedStockBags != null),
            )
            .map((r: any) => {
              const dateISO = String(r.date || "").slice(0, 10);
              const dayNum = batch?.placementDate
                ? flockDayFromPlacement(
                    dateISO,
                    String(batch.placementDate).slice(0, 10),
                  )
                : Number(r.ageInDays) || Number(r.dayNumber) || 1;
              const usedDay = Number(r.feedUsedDayShiftBags) || 0;
              const usedNight = Number(r.feedUsedNightShiftBags) || 0;
              const used =
                Number(r.feedUsedBags) ||
                Number(r.feedUsed24hBags) ||
                usedDay + usedNight;
              const openBags = Math.max(0, Number(r.openingFeedStockBags) || 0);
              const recv = Math.max(0, Number(r.feedReceivedBags) || 0);
              const closeRaw = Number(r.closingFeedStockBags);
              const closeBags = Math.max(
                0,
                Number.isFinite(closeRaw) && closeRaw !== null
                  ? closeRaw
                  : openBags + recv - used,
              );
              return {
                id: String(r.id || r._id || `feed-${dateISO}`),
                date: isoToFormattedDate(dateISO || getTodayISO()),
                dayNumber: dayNum,
                timeRange: "08:00 AM - 08:00 PM",
                targetFlock: batch?.batchNumber || "Active flock",
                sfOpen: openBags,
                receivedBags: recv,
                receivedBrand: r.feedType || "-",
                feedDay: Math.max(0, usedDay),
                feedNight: Math.max(0, usedNight),
                usedBags: Math.max(0, used),
                remainingBags: closeBags,
                remarks: r.feedRemarks || "-",
                transferredOutBags: Math.max(0, Number(r.feedTransferredOutBags) || 0),
                batchId: String(r.batchId?.id || r.batchId?._id || r.batchId || activeBatchId || ""),
                shedId: String(r.shedId?.id || r.shedId?._id || r.shedId || assignedShedId),
              } as FeedEntry;
            })
            .sort((a, b) =>
              toDateKey(b.date).localeCompare(toDateKey(a.date)),
            );
          // 1 calendar day = 1 feed row
          const feedDeduped = dedupeByDateKey(feedMapped);
          if (serverFeedLedger.length > 0) {
            const byDate = new Map(
              serverFeedLedger.map((l: any) => [String(l.date).slice(0, 10), l]),
            );
            for (const row of feedDeduped) {
              const l = byDate.get(toDateKey(row.date));
              if (l) {
                row.sfOpen = Number(l.sfOpen) || 0;
                row.receivedBags = Number(l.stockInBags) || 0;
                row.remainingBags = Number(l.sfClose) || 0;
              }
            }
          }
          if (feedDeduped.length > 0) {
            setFeedLog(feedDeduped);
            await AsyncStorage.setItem(
              STORAGE_KEY_FEED,
              JSON.stringify(feedDeduped),
            );
            // SF Open for TODAY = previous calendar day's close (not latest seed day)
            const todayKey = getTodayISO();
            const todayIdx = feedDeduped.findIndex(
              (f) => toDateKey(f.date) === todayKey,
            );
            const prevRow =
              todayIdx >= 0
                ? feedDeduped[todayIdx + 1]
                : feedDeduped.find((f) => toDateKey(f.date) < todayKey);
            const openBags =
              prevRow?.remainingBags ??
              feedDeduped.find((f) => toDateKey(f.date) === todayKey)?.sfOpen ??
              0;
            // SF Open / closing cache = backend summary, else the flock
            // formula over scoped rows. feedDeduped[0] can be a future
            // seed day and prevRow a seed row past the flock day — the
            // last stored row must not become the KPI.
            const scopedFeedAsc = [...feedDeduped]
              .filter((f) => {
                const k = toDateKey(String(f.date || ""));
                return (
                  k <= todayKey &&
                  (!placeISOHydrate || k >= placeISOHydrate)
                );
              })
              .sort((a, b) => toDateKey(a.date).localeCompare(toDateKey(b.date)));
            const latestStock =
              scopedFeedAsc.length > 0
                ? flockFeedRemainingBags(scopedFeedAsc)
                : null;
            const stockBags =
              serverFeedRemaining != null
                ? serverFeedRemaining
                : Math.max(0, Number(latestStock ?? openBags) || 0);
            setFeedSfOpen(`${stockBags}`);
            await AsyncStorage.setItem(
              `@broiler_farm_daily_closing_stock_${assignedShedId}`,
              `${stockBags}`,
            );
            setFeedDay(
              placeISOHydrate
                ? `${flockDayFromPlacement(todayKey, placeISOHydrate)}`
                : `${nextFlockDay(
                    feedDeduped[0].dayNumber,
                    toDateKey(feedDeduped[0].date),
                    todayKey,
                  )}`,
            );
          }
        }
        loadedForShedRef.current = assignedShedId;
        // Shed KPI is server-fresh; ledger rows are only authentic
        // when daily records also came from the server.
        setServerState(dailyFromServer ? "ready" : "offline");
      } catch {
        // offline — keep local values, labelled offline on screen
        setServerState("offline");
      }
    } catch (err) {
      console.warn("Failed to load persisted farm records", err);
      setServerState("offline");
    }
  };

  useEffect(() => {
    loadPersistedFarmRecords();
  }, [assignedShedId]);

  return {
    saveAndPersistFeedLog,
    saveAndPersistChoozaLog,
    saveAndPersistDoctorsList,
    saveAndPersistMedicalList,
    loadPersistedFarmRecords,
    serverState,
  };
}
