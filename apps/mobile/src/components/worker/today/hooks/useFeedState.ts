import { useState } from "react";
import { FeedEntry } from "../types";
import { getTodayISO, isoToFormattedDate, toDateKey } from "../helpers";
import {
  DEFAULT_FEED_BRANDS,
  FeedBrandItem,
} from "../../../../services/feedBrandService";

export interface UseFeedStateParams {
  isShed1: boolean;
  assignedShedId?: string;
  feedLog: FeedEntry[];
  /** Flock-scoped rows (active flock, placement..today) for cumulative
   * previews/totals. Raw feedLog may hold old-flock/future rows. */
  flockFeedLog?: FeedEntry[];
}

export function useFeedState({
  isShed1: _isShed1,
  assignedShedId: _assignedShedId,
  feedLog,
  flockFeedLog,
}: UseFeedStateParams) {
  const scopedFeedLog = flockFeedLog ?? feedLog;
  // Form Collapse/Expand Toggle
  const [showFeedForm, setShowFeedForm] = useState(true);

  // Form Inputs
  const [feedDateISO, setFeedDateISO] = useState(getTodayISO());
  const [feedDate, setFeedDate] = useState(isoToFormattedDate(getTodayISO()));
  const [feedDay, setFeedDay] = useState("1");
  const [feedTimeStartISO, setFeedTimeStartISO] = useState("08:00");
  const [feedTimeEndISO, setFeedTimeEndISO] = useState("20:00");
  const [feedTimeStart, setFeedTimeStart] = useState("08:00 AM");
  const [feedTimeEnd, setFeedTimeEnd] = useState("08:00 PM");
  // SF Open is synced from the backend summary by usePersistence;
  // never seed it from the last stored row or any local number
  // (owner rule 2026-12-26). "" = server value not loaded/offline.
  const [feedSfOpen, setFeedSfOpen] = useState("");
  const [feedInOutType, setFeedInOutType] = useState<"NONE" | "IN" | "OUT">(
    "NONE"
  );
  const [feedInOutBags, setFeedInOutBags] = useState("");
  const [feedInOutBrand, setFeedInOutBrand] = useState("");
  const [feedBrandsList, setFeedBrandsList] =
    useState<FeedBrandItem[]>(DEFAULT_FEED_BRANDS);
  const [showFeedBrandDropdown, setShowFeedBrandDropdown] = useState(false);
  const [isCustomBrandInput, setIsCustomBrandInput] = useState(false);
  const [feedDayUsed, setFeedDayUsed] = useState("");
  const [feedNightUsed, setFeedNightUsed] = useState("");

  // Feed Live Auto-Calculations
  const feedSfOpenKnown =
    feedSfOpen.trim() !== "" && Number.isFinite(parseFloat(feedSfOpen));
  const numFeedSfOpen = parseFloat(feedSfOpen) || 0;
  const numFeedDayUsed = parseFloat(feedDayUsed) || 0;
  const numFeedNightUsed = parseFloat(feedNightUsed) || 0;
  const numFeed24hUsed = numFeedDayUsed + numFeedNightUsed;
  const numFeedInOutBags = parseFloat(feedInOutBags) || 0;
  const feedInOutDelta =
    feedInOutType === "IN"
      ? numFeedInOutBags
      : feedInOutType === "OUT"
      ? -numFeedInOutBags
      : 0;
  const numFeedSfClose = Math.max(
    0,
    numFeedSfOpen + feedInOutDelta - numFeed24hUsed
  );
  // Cumulative preview: flock-scoped rows only, excluding the entry
  // date itself (saving the second shift replaces that day's row, so
  // counting it again would double-count today).
  const prevCumulativeFeed = scopedFeedLog
    .filter((f) => toDateKey(String(f.date || "")) !== feedDateISO)
    .reduce((acc, f) => acc + (Number(f.usedBags) || 0), 0);
  const numTotalFeedCumulative = prevCumulativeFeed + numFeed24hUsed;

  // Feed Table Summary Totals
  const totalFeedDayAll = scopedFeedLog.reduce((acc, f) => acc + (Number(f.feedDay) || 0), 0);
  const totalFeedNightAll = scopedFeedLog.reduce((acc, f) => acc + (Number(f.feedNight) || 0), 0);
  const totalFeed24hAll = scopedFeedLog.reduce((acc, f) => acc + (Number(f.usedBags) || 0), 0);
  // SF Open is synced from the backend summary (shared summarizeShedFeed);
  // the last stored row's remainingBags must not override it.
  const currentFeedStock = Math.max(0, numFeedSfOpen);

  return {
    showFeedForm,
    setShowFeedForm,
    feedDateISO,
    setFeedDateISO,
    feedDate,
    setFeedDate,
    feedDay,
    setFeedDay,
    feedTimeStartISO,
    setFeedTimeStartISO,
    feedTimeEndISO,
    setFeedTimeEndISO,
    feedTimeStart,
    setFeedTimeStart,
    feedTimeEnd,
    setFeedTimeEnd,
    feedSfOpen,
    setFeedSfOpen,
    feedInOutType,
    setFeedInOutType,
    feedInOutBags,
    setFeedInOutBags,
    feedInOutBrand,
    setFeedInOutBrand,
    feedBrandsList,
    setFeedBrandsList,
    showFeedBrandDropdown,
    setShowFeedBrandDropdown,
    isCustomBrandInput,
    setIsCustomBrandInput,
    feedDayUsed,
    setFeedDayUsed,
    feedNightUsed,
    setFeedNightUsed,

    // Derived
    feedSfOpenKnown,
    numFeedSfOpen,
    numFeedDayUsed,
    numFeedNightUsed,
    numFeed24hUsed,
    numFeedInOutBags,
    feedInOutDelta,
    numFeedSfClose,
    prevCumulativeFeed,
    numTotalFeedCumulative,
    totalFeedDayAll,
    totalFeedNightAll,
    totalFeed24hAll,
    currentFeedStock,
    feedLog,
  };
}
