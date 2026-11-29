import { useState } from "react";
import { ChoozaEntry } from "../types";
import { getTodayISO, calculateFlockDay, isoToFormattedDate } from "../helpers";

export interface UseChoozaStateParams {
  isShed1: boolean;
  choozaLog: ChoozaEntry[];
}

export function useChoozaState({ isShed1, choozaLog }: UseChoozaStateParams) {
  // Form Collapse/Expand Toggle
  const [showChoozaForm, setShowChoozaForm] = useState(true);

  // Form Inputs
  const [choozaDateISO, setChoozaDateISO] = useState(getTodayISO());
  const [choozaDate, setChoozaDate] = useState(isoToFormattedDate(getTodayISO()));
  const [choozaDay, setChoozaDay] = useState(() =>
    isShed1 ? calculateFlockDay(getTodayISO()) : "1"
  );
  const [choozaTimeStartISO, setChoozaTimeStartISO] = useState("08:00");
  const [choozaTimeEndISO, setChoozaTimeEndISO] = useState("20:00");
  const [choozaTimeStart, setChoozaTimeStart] = useState("08:00 AM");
  const [choozaTimeEnd, setChoozaTimeEnd] = useState("08:00 PM");
  const [choozaStartingBirds, setChoozaStartingBirds] = useState(
    choozaLog[0]?.remainingBirds !== undefined
      ? `${choozaLog[0].remainingBirds}`
      : isShed1
      ? "19115"
      : "0"
  );
  const [choozaMortDay, setChoozaMortDay] = useState("");
  const [choozaMortNight, setChoozaMortNight] = useState("");
  const [choozaEs, setChoozaEs] = useState("");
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
  const prevCumulativeMort = choozaLog.reduce(
    (acc, c) => acc + c.totalMort24h,
    0
  );
  const numTotalMortCumulative = prevCumulativeMort + numChoozaMort24h;

  // Chooza Table Summary Totals
  const totalChoozaMortDayAll = choozaLog.reduce((acc, c) => acc + c.mortDay, 0);
  const totalChoozaMortNightAll = choozaLog.reduce(
    (acc, c) => acc + c.mortNight,
    0
  );
  const totalChoozaMort24hAll = choozaLog.reduce(
    (acc, c) => acc + c.totalMort24h,
    0
  );
  const currentLiveBirds =
    choozaLog[0]?.remainingBirds !== undefined
      ? choozaLog[0].remainingBirds
      : isShed1
      ? 19115
      : 0;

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
    choozaEs,
    setChoozaEs,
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
