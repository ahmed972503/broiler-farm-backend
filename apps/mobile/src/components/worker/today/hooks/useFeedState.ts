import { useState } from "react";
import { FeedEntry } from "../types";
import { getTodayISO, isoToFormattedDate } from "../helpers";
import {
  DEFAULT_FEED_BRANDS,
  FeedBrandItem,
} from "../../../../services/feedBrandService";

export interface UseFeedStateParams {
  isShed1: boolean;
  assignedShedId?: string;
  feedLog: FeedEntry[];
}

export function useFeedState({
  isShed1: _isShed1,
  assignedShedId: _assignedShedId,
  feedLog,
}: UseFeedStateParams) {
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
  const [feedSfOpen, setFeedSfOpen] = useState(
    feedLog[0]?.remainingBags !== undefined
      ? `${feedLog[0].remainingBags}`
      : "0",
  );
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
  const prevCumulativeFeed = feedLog.reduce((acc, f) => acc + f.usedBags, 0);
  const numTotalFeedCumulative = prevCumulativeFeed + numFeed24hUsed;

  // Feed Table Summary Totals
  const totalFeedDayAll = feedLog.reduce((acc, f) => acc + f.feedDay, 0);
  const totalFeedNightAll = feedLog.reduce((acc, f) => acc + f.feedNight, 0);
  const totalFeed24hAll = feedLog.reduce((acc, f) => acc + f.usedBags, 0);
  // Badge: latest feed-log close, else SF Open (synced from Daily Entry closing stock)
  // SF Open is synced from server shared formula (issued - used);
  // a stale daily closing of 0 must not hide issued bags.
  const currentFeedStock = Math.max(
    0,
    Number(feedLog[0]?.remainingBags) || 0,
    numFeedSfOpen,
  );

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
