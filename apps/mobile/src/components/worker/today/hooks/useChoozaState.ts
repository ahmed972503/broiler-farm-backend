import { useState } from "react";
import { ChoozaEntry } from "../types";
import { getTodayISO, isoToFormattedDate, toDateKey } from "../helpers";

export interface UseChoozaStateParams {
  isShed1?: boolean;
  choozaLog: ChoozaEntry[];
  /** Flock-scoped rows for cumulative previews/totals (see useFeedState). */
  flockChoozaLog?: ChoozaEntry[];
}

export function useChoozaState({ choozaLog, flockChoozaLog }: UseChoozaStateParams) {
  const scopedChoozaLog = flockChoozaLog ?? choozaLog;
  // Form Collapse/Expand Toggle
  const [showChoozaForm, setShowChoozaForm] = useState(true);

  // Form Inputs
  const [choozaDateISO, setChoozaDateISO] = useState(getTodayISO());
  const [choozaDate, setChoozaDate] = useState(isoToFormattedDate(getTodayISO()));
  const [choozaDay, setChoozaDay] = useState("1");
  const [choozaTimeStartISO, setChoozaTimeStartISO] = useState("08:00");
  const [choozaTimeEndISO, setChoozaTimeEndISO] = useState("20:00");
  const [choozaTimeStart, setChoozaTimeStart] = useState("08:00 AM");
  const [choozaTimeEnd, setChoozaTimeEnd] = useState("08:00 PM");
  // Starting birds are synced from the backend summary by
  // usePersistence; never seed from the last stored row.
  const [choozaStartingBirds, setChoozaStartingBirds] = useState("0");
  const [choozaMortDay, setChoozaMortDay] = useState("");
  const [choozaMortNight, setChoozaMortNight] = useState("");
  const [choozaCulls, setChoozaCulls] = useState("");
  const [choozaDeathReason, setChoozaDeathReason] = useState("Normal");
  const [showReasonDropdown, setShowReasonDropdown] = useState(false);
  const [isCustomReason, setIsCustomReason] = useState(false);
  const [customReasonNote, setCustomReasonNote] = useState("");

  // Chooza Live Auto-Calculations
  const numChoozaStarting = parseInt(choozaStartingBirds, 10) || 0;
  const numChoozaMortDay = parseInt(choozaMortDay, 10) || 0;
  const numChoozaMortNight = parseInt(choozaMortNight, 10) || 0;
  const numChoozaMort24h = numChoozaMortDay + numChoozaMortNight;
  const numChoozaSurviving = Math.max(0, numChoozaStarting - numChoozaMort24h);
  // Flock-scoped only, excluding the entry date (that day's row is
  // replaced on save, not added on top).
  const prevCumulativeMort = scopedChoozaLog
    .filter((c) => toDateKey(String(c.date || "")) !== choozaDateISO)
    .reduce((acc, c) => acc + (Number(c.totalMort24h) || 0), 0);
  const numTotalMortCumulative = prevCumulativeMort + numChoozaMort24h;

  // Chooza Table Summary Totals
  const totalChoozaMortDayAll = scopedChoozaLog.reduce((acc, c) => acc + (Number(c.mortDay) || 0), 0);
  const totalChoozaMortNightAll = scopedChoozaLog.reduce(
    (acc, c) => acc + (Number(c.mortNight) || 0),
    0
  );
  const totalChoozaMort24hAll = scopedChoozaLog.reduce(
    (acc, c) => acc + (Number(c.totalMort24h) || 0),
    0
  );
  // Badge + STARTING LIVE BIRDS field MUST be the same number
  const currentLiveBirds = Math.max(0, numChoozaStarting);

  return {
    showChoozaForm,
    setShowChoozaForm,
    choozaDateISO,
    setChoozaDateISO,
    choozaDate,
    setChoozaDate,
    choozaDay,
    setChoozaDay,
    choozaTimeStartISO,
    setChoozaTimeStartISO,
    choozaTimeEndISO,
    setChoozaTimeEndISO,
    choozaTimeStart,
    setChoozaTimeStart,
    choozaTimeEnd,
    setChoozaTimeEnd,
    choozaStartingBirds,
    setChoozaStartingBirds,
    choozaMortDay,
    setChoozaMortDay,
    choozaMortNight,
    setChoozaMortNight,
    choozaCulls,
    setChoozaCulls,
    choozaDeathReason,
    setChoozaDeathReason,
    showReasonDropdown,
    setShowReasonDropdown,
    isCustomReason,
    setIsCustomReason,
    customReasonNote,
    setCustomReasonNote,

    // Derived
    numChoozaStarting,
    numChoozaMortDay,
    numChoozaMortNight,
    numChoozaMort24h,
    numChoozaSurviving,
    prevCumulativeMort,
    numTotalMortCumulative,
    totalChoozaMortDayAll,
    totalChoozaMortNightAll,
    totalChoozaMort24hAll,
    currentLiveBirds,
    choozaLog,
  };
}
