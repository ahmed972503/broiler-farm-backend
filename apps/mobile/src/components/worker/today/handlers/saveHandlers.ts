import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { OfflineStore } from "../../../../db/offlineStore";
import { API_BASE_URL, apiFetch } from "../../../../api/client";
import { showToast } from "../../../../store/useToastStore";
import {
  FeedEntry,
  ChoozaEntry,
  DoctorContactItem,
  MedicalGuideItem,
} from "../types";
import {
  getTodayISO,
  toDateKey,
  nextFlockDay,
  isoToFormattedDate,
} from "../helpers";
import { showDialog } from "../../../ui/AppDialog";
import { isRealBatchId, isRealShedId } from "../../../../utils/shedHelper";
import { syncAndConfirm } from "../../../../store/useSyncStore";

export interface FeedStateSaveParams {
  feedInOutType: "NONE" | "IN" | "OUT";
  numFeedInOutBags: number;
  feedInOutBrand: string;
  feedDate: string;
  feedDay: string;
  feedTimeStart: string;
  feedTimeEnd: string;
  numFeedSfOpen: number;
  feedSfOpenKnown?: boolean;
  numFeedDayUsed: number;
  numFeedNightUsed: number;
  numFeed24hUsed: number;
  numFeedSfClose: number;
  feedLog: FeedEntry[];
  setFeedSfOpen: (val: string) => void;
  setFeedDay: (val: string) => void;
  setFeedInOutType: (val: "NONE" | "IN" | "OUT") => void;
  setFeedInOutBags: (val: string) => void;
  setFeedInOutBrand: (val: string) => void;
}

export interface ChoozaStateSaveParams {
  choozaDate: string;
  choozaDay: string;
  choozaTimeStart: string;
  choozaTimeEnd: string;
  numChoozaStarting: number;
  numChoozaMortDay: number;
  numChoozaMortNight: number;
  numChoozaMort24h: number;
  choozaCulls: string;
  choozaDeathReason: string;
  numChoozaSurviving: number;
  choozaLog: ChoozaEntry[];
  setChoozaStartingBirds: (val: string) => void;
  setChoozaDay: (val: string) => void;
  setChoozaMortDay: (val: string) => void;
  setChoozaMortNight: (val: string) => void;
  setChoozaCulls: (val: string) => void;
  setChoozaDeathReason: (val: string) => void;
  setIsCustomReason: (val: boolean) => void;
  setCustomReasonNote: (val: string) => void;
}

export interface UseSaveHandlersParams {
  feedState: FeedStateSaveParams;
  choozaState: ChoozaStateSaveParams;
  doctorsList: DoctorContactItem[];
  setDoctorsList: (list: DoctorContactItem[]) => void;
  medicalList: MedicalGuideItem[];
  setMedicalList: (list: MedicalGuideItem[]) => void;
  saveAndPersistFeedLog: (updated: FeedEntry[]) => Promise<void>;
  saveAndPersistChoozaLog: (updated: ChoozaEntry[]) => Promise<void>;
  saveAndPersistDoctorsList: (updated: DoctorContactItem[]) => Promise<void>;
  saveAndPersistMedicalList: (updated: MedicalGuideItem[]) => Promise<void>;
  token: string | null;
  user: any;
  syncWithServer: (baseUrl: string, token: string, userId: string) => Promise<any>;
  tx: (en: string, ur: string) => string;
  isShed1: boolean;
  currentShedName: string;
  assignedShedId: string;
  /** Active flock id for offline DAILY_RECORD sync (required by server). */
  activeBatchId?: string;
  showAddDoctorModal: boolean;
  setShowAddDoctorModal: (val: boolean) => void;
  showAddMedicineModal: boolean;
  setShowAddMedicineModal: (val: boolean) => void;
  newDocName: string;
  setNewDocName: (val: string) => void;
  newDocPhone: string;
  setNewDocPhone: (val: string) => void;
  newDocSpec: string;
  setNewDocSpec: (val: string) => void;
  newDocHours: string;
  setNewDocHours: (val: string) => void;
  newMedDisease: string;
  setNewMedDisease: (val: string) => void;
  newMedSolution: string;
  setNewMedSolution: (val: string) => void;
  newMedDosage: string;
  setNewMedDosage: (val: string) => void;
  newMedCost: string;
  setNewMedCost: (val: string) => void;
  newMedDoctorName: string;
  newMedDoctorPhone: string;
}

export function useSaveHandlers({
  feedState,
  choozaState,
  doctorsList,
  setDoctorsList,
  medicalList,
  setMedicalList,
  saveAndPersistFeedLog,
  saveAndPersistChoozaLog,
  saveAndPersistDoctorsList,
  saveAndPersistMedicalList,
  token,
  user,
  syncWithServer,
  tx,
  isShed1,
  currentShedName,
  assignedShedId,
  activeBatchId = "",
  showAddDoctorModal,
  setShowAddDoctorModal,
  showAddMedicineModal,
  setShowAddMedicineModal,
  newDocName,
  setNewDocName,
  newDocPhone,
  setNewDocPhone,
  newDocSpec,
  setNewDocSpec,
  newDocHours,
  setNewDocHours,
  newMedDisease,
  setNewMedDisease,
  newMedSolution,
  setNewMedSolution,
  newMedDosage,
  setNewMedDosage,
  newMedCost,
  setNewMedCost,
  newMedDoctorName,
  newMedDoctorPhone,
}: UseSaveHandlersParams) {
  // Never queue against an invented shed: the server rejects it and
  // the entry strands behind a success toast. Batch may be omitted
  // (server resolves the shed's current flock, belongs-checked).
  const guardShed = (): boolean => {
    if (isRealShedId(assignedShedId)) return true;
    showToast({
      type: "warning",
      title: tx("Shed Load Nahi Hua", "Shed Load Nahi Hua"),
      message: tx(
        "Shed/flock abhi load nahi hua — entry save nahi hui, dobara try karein.",
        "Shed/flock abhi load nahi hua — entry save nahi hui, dobara try karein.",
      ),
    });
    showDialog(
      tx("Save Nahi Hua", "Save Nahi Hua"),
      tx(
        "Shed/flock abhi load nahi hua. Thodi dair baad dobara save karein — entry abhi save nahi hui.",
        "Shed/flock abhi load nahi hua. Thodi dair baad dobara save karein — entry abhi save nahi hui.",
      ),
    );
    return false;
  };

  const handleSaveFeedCalculation = async (): Promise<boolean> => {
    if (!guardShed()) return false;
    const dayUsed = Math.max(0, feedState.numFeedDayUsed);
    const nightUsed = Math.max(0, feedState.numFeedNightUsed);
    const sfOpenInput = Math.max(0, feedState.numFeedSfOpen);
    const inOutBags = Math.max(0, feedState.numFeedInOutBags);

    // Entries are never locked (owner rule): saving again the same
    // day updates the same row. A shift left blank/0 keeps its saved
    // value so the Night save does not wipe the Day shift (and vice
    // versa); entering a value overwrites that shift. Zeroing a
    // shift is done from the ledger Edit pop-up, which is prefilled.
    const entryKey = toDateKey(feedState.feedDate || getTodayISO());
    const existingIdx = feedState.feedLog.findIndex(
      (f) => toDateKey(f.date) === entryKey,
    );
    const isUpdate = existingIdx >= 0;
    const existingFeed = isUpdate ? feedState.feedLog[existingIdx] : null;
    const effDayUsed =
      dayUsed > 0 ? dayUsed : Number(existingFeed?.feedDay) || 0;
    const effNightUsed =
      nightUsed > 0 ? nightUsed : Number(existingFeed?.feedNight) || 0;
    const used24h = effDayUsed + effNightUsed;
    // Same-day row keeps its morning opening; the form SF Open after
    // the first save is the current stock, not the day's opening.
    const sfOpen = existingFeed
      ? Math.max(0, Number(existingFeed.sfOpen) || 0)
      : sfOpenInput;
    const receivedBags =
      (Number(existingFeed?.receivedBags) || 0) +
      (feedState.feedInOutType === "IN" ? inOutBags : 0);
    const transferredOutBags =
      (Number(existingFeed?.transferredOutBags) || 0) +
      (feedState.feedInOutType === "OUT" ? inOutBags : 0);
    const available = sfOpen + receivedBags - transferredOutBags;

    // Validation only against authentic server SF Open. Unknown
    // (offline) -> queue; server derives opening/closing on sync.
    const sfOpenKnown = feedState.feedSfOpenKnown !== false;
    if (sfOpenKnown && feedState.feedInOutType === "OUT" && inOutBags > sfOpenInput && !existingFeed) {
      showToast({
        type: "warning",
        title: tx("Stock Short", "Stock Kam Hai"),
        message: tx(
          `Cannot OUT ${inOutBags} bags. SF Open is only ${sfOpenInput} bags.`,
          `OUT ${inOutBags} boriyan possible nahi. SF Open sirf ${sfOpenInput} hai.`,
        ),
      });
      showDialog(
        tx("Stock Short", "Stock Kam Hai"),
        tx(
          `Cannot OUT ${inOutBags} bags. SF Open is only ${sfOpenInput} bags.`,
          `OUT ${inOutBags} boriyan possible nahi. SF Open sirf ${sfOpenInput} hai.`,
        ),
      );
      return false;
    }

    if (sfOpenKnown && used24h > available) {
      showToast({
        type: "warning",
        title: tx("Feed Cannot Go Negative", "Feed Minus Nahi Ho Sakti"),
        message: tx(
          `Only ${available} bags available (SF Open ${sfOpen}). You entered ${used24h} bags used. Reduce day/night feed or add Stock IN first.`,
          `Sirf ${available} boriyan maujood hain (SF Open ${sfOpen}). Aap ne ${used24h} use ki. Day/Night kam karein ya pehle Stock IN add karein.`,
        ),
      });
      showDialog(
        tx("Feed Cannot Go Negative", "Feed Minus Nahi Ho Sakti"),
        tx(
          `Only ${available} bags available (SF Open ${sfOpen}). You entered ${used24h} bags used. Reduce day/night feed or add Stock IN first.`,
          `Sirf ${available} boriyan maujood hain (SF Open ${sfOpen}). Aap ne ${used24h} use ki. Day/Night kam karein ya pehle Stock IN add karein.`,
        ),
      );
      return false;
    }

    const sfClose = Math.max(0, available - used24h);

    let remarks = existingFeed?.remarks || "-";
    if (feedState.feedInOutType === "IN" && inOutBags > 0) {
      remarks = `+${inOutBags} bags ${feedState.feedInOutBrand.trim()} (IN)`;
    } else if (feedState.feedInOutType === "OUT" && inOutBags > 0) {
      remarks = `-${inOutBags} bags ${feedState.feedInOutBrand.trim()} (OUT)`;
    }

    // Auto flock day: same day keeps day; new day increments from last row
    let dayNumber = parseInt(feedState.feedDay, 10) || 1;
    if (isUpdate) {
      dayNumber = feedState.feedLog[existingIdx].dayNumber || dayNumber;
    } else if (feedState.feedLog[0]) {
      dayNumber = nextFlockDay(
        feedState.feedLog[0].dayNumber || 1,
        toDateKey(feedState.feedLog[0].date),
        entryKey,
      );
    }

    const newFeed: FeedEntry = {
      id: isUpdate
        ? feedState.feedLog[existingIdx].id
        : `f-${Date.now()}`,
      date: feedState.feedDate || isoToFormattedDate(entryKey),
      dayNumber,
      timeRange: `${feedState.feedTimeStart} - ${feedState.feedTimeEnd}`,
      targetFlock: isShed1 ? "Shed 1 (Cobb 500)" : `${currentShedName} (Flock)`,
      sfOpen,
      receivedBags,
      receivedBrand:
        feedState.feedInOutBrand.trim() || existingFeed?.receivedBrand || "-",
      feedDay: effDayUsed,
      feedNight: effNightUsed,
      usedBags: used24h,
      remainingBags: sfClose,
      remarks,
      transferredOutBags,
      batchId: activeBatchId || existingFeed?.batchId || undefined,
      shedId: assignedShedId,
    };

    // 1 din = 1 entry: replace same-date row, else prepend
    const updatedFeedLog = isUpdate
      ? feedState.feedLog.map((f, i) => (i === existingIdx ? newFeed : f))
      : [newFeed, ...feedState.feedLog];
    await saveAndPersistFeedLog(updatedFeedLog);

    try {
      await AsyncStorage.setItem(
        `@broiler_farm_daily_closing_stock_${assignedShedId}`,
        `${newFeed.remainingBags}`,
      );
    } catch {
      // ignore
    }

    // Keep flock day on today's number; tomorrow load bumps via last row + 1
    feedState.setFeedSfOpen(`${sfClose}`);
    feedState.setFeedDay(`${newFeed.dayNumber}`);
    feedState.setFeedInOutType("NONE");
    feedState.setFeedInOutBags("");
    feedState.setFeedInOutBrand("");

    let syncState: "synced" | "pending";
    try {
      // Daily feed usage must sync as DAILY_RECORD (server FEED_ISSUE expects warehouse issue).
      // Deterministic per-section mutation id: re-saving replaces the
      // queued payload instead of stacking stale partials.
      const queued = await OfflineStore.enqueueMutation(
        "DAILY_RECORD",
        "CREATE",
        {
          date: entryKey,
          shedId: assignedShedId,
          batchId: isRealBatchId(activeBatchId) ? activeBatchId : undefined,
          id: `daily_${entryKey}_${assignedShedId}`,
          _id: `daily_${entryKey}_${assignedShedId}`,
          ageInDays: newFeed.dayNumber,
          dayNumber: newFeed.dayNumber,
          // No opening/closing: server derives both (owner rule
          // 2026-12-26); local sfOpen is display-only estimate.
          feedUsedDayShiftBags: newFeed.feedDay,
          feedUsedNightShiftBags: newFeed.feedNight,
          feedUsedBags: newFeed.usedBags,
          feedReceivedBags: newFeed.receivedBags || 0,
          feedTransferredOutBags: newFeed.transferredOutBags || 0,
          feedRemarks: newFeed.remarks || currentShedName,
          entrySection: "feed",
        },
        `daily_feed_${entryKey}_${assignedShedId}`,
      );
      syncState = await syncAndConfirm(
        syncWithServer,
        API_BASE_URL,
        token,
        user?.id,
        queued.clientMutationId,
      );
    } catch (e: any) {
      showToast({
        type: "error",
        title: tx("Save Failed", "Save Nahi Hua"),
        message:
          e?.message ||
          tx("Entry queue mein save nahi hui.", "Entry queue mein save nahi hui."),
      });
      showDialog(
        tx("Save Failed", "Save Nahi Hua"),
        e?.message ||
          tx("Entry queue mein save nahi hui.", "Entry queue mein save nahi hui."),
      );
      return false;
    }

    showToast({
      type: syncState === "synced" ? "success" : "warning",
      title: isUpdate
        ? tx("Aaj ki feed entry update", "Today's feed updated")
        : tx("Feed Calculation Saved!", "Feed Hisab Mehfooz Ho Gaya!"),
      message: tx(
        `Day ${newFeed.dayNumber} • 24h Feed: ${newFeed.usedBags} Bags • Closing Stock: ${newFeed.remainingBags} Bags. ${syncState === "synced" ? "Server par sync ho gaya." : "Phone mein mehfooz hai — sync pending hai."}`,
        `Day ${newFeed.dayNumber} • 24h Feed: ${newFeed.usedBags} Borian • Baqi Stock: ${newFeed.remainingBags} Borian. ${syncState === "synced" ? "Server par sync ho gaya." : "Phone mein mehfooz hai — sync pending hai."}`,
      ),
    });

    showDialog(
      isUpdate
        ? tx("Updated (1 entry / day)", "Update (1 din = 1 entry)")
        : tx("Feed Calculation Saved!", "Feed Hisab Mehfooz Ho Gaya!"),
      tx(
        `Day ${newFeed.dayNumber} (${newFeed.date})
• 24h Feed: ${newFeed.usedBags} Bags (${newFeed.usedBags * 50} kg)
• Closing Stock: ${newFeed.remainingBags} Bags (${newFeed.remainingBags * 50} kg).
${isUpdate ? "Same day save updates the existing row." : "One feed entry allowed per day."}\n${syncState === "synced" ? "Server par sync ho gaya." : "Phone mein mehfooz hai — sync pending hai, banner se sync karein."}`,
        `Day ${newFeed.dayNumber} (${newFeed.date})
• 24h Feed: ${newFeed.usedBags} Borian (${newFeed.usedBags * 50} kg)
• Baqi Stock: ${newFeed.remainingBags} Borian (${newFeed.remainingBags * 50} kg).
${isUpdate ? "Isi din dobara save se row update hoti hai." : "Ek din mein ek hi feed entry."}\n${syncState === "synced" ? "Server par sync ho gaya." : "Phone mein mehfooz hai — sync pending hai, banner se sync karein."}`,
      ),
    );
    return true;
  };

  const handleSaveChoozaCalculation = async (): Promise<boolean> => {
    if (!guardShed()) return false;
    const entryKey = toDateKey(choozaState.choozaDate || getTodayISO());
    const existingIdx = choozaState.choozaLog.findIndex(
      (c) => toDateKey(c.date) === entryKey,
    );
    const isUpdate = existingIdx >= 0;
    // Entries are never locked (owner rule): saving again the same
    // day updates the same row. A shift left blank/0 keeps its saved
    // value so the Night save does not wipe Day mortality (and vice
    // versa); entering a value overwrites that shift. Zeroing is
    // done from the ledger Edit pop-up, which is prefilled.
    const existingChooza = isUpdate ? choozaState.choozaLog[existingIdx] : null;
    const effMortDay =
      choozaState.numChoozaMortDay > 0
        ? choozaState.numChoozaMortDay
        : Number(existingChooza?.mortDay) || 0;
    const effMortNight =
      choozaState.numChoozaMortNight > 0
        ? choozaState.numChoozaMortNight
        : Number(existingChooza?.mortNight) || 0;
    const effMort24h = effMortDay + effMortNight;
    // Same-day row keeps its opening birds; the form starting field
    // after the first save already shows surviving birds.
    const openingBirds = existingChooza
      ? Number(existingChooza.chicksPlaced) || choozaState.numChoozaStarting
      : choozaState.numChoozaStarting;
    const surviving = Math.max(
      0,
      openingBirds - effMort24h - (Number(existingChooza?.liftedBirds) || 0),
    );

    let dayNumber = parseInt(choozaState.choozaDay, 10) || 1;
    if (isUpdate) {
      dayNumber = choozaState.choozaLog[existingIdx].dayNumber || dayNumber;
    } else if (choozaState.choozaLog[0]) {
      dayNumber = nextFlockDay(
        choozaState.choozaLog[0].dayNumber || 1,
        toDateKey(choozaState.choozaLog[0].date),
        entryKey,
      );
    }

    const newChooza: ChoozaEntry = {
      id: isUpdate
        ? choozaState.choozaLog[existingIdx].id
        : `c-${Date.now()}`,
      date: choozaState.choozaDate || isoToFormattedDate(entryKey),
      dayNumber,
      timeRange: `${choozaState.choozaTimeStart} - ${choozaState.choozaTimeEnd}`,
      chicksPlaced: openingBirds,
      mortDay: effMortDay,
      mortNight: effMortNight,
      totalMort24h: effMort24h,
      culls:
        choozaState.choozaCulls.trim() ||
        (existingChooza?.culls != null ? String(existingChooza.culls) : "-"),
      deathReason:
        choozaState.choozaDeathReason.trim() &&
        choozaState.choozaDeathReason.trim() !== "Normal"
          ? choozaState.choozaDeathReason.trim()
          : existingChooza?.deathReason || "Normal",
      remainingBirds: surviving,
      liftedBirds: Number(existingChooza?.liftedBirds) || 0,
      batchId: activeBatchId || existingChooza?.batchId || undefined,
      shedId: assignedShedId,
    };

    // 1 din = 1 entry: replace same-date row
    const updatedChoozaLog = isUpdate
      ? choozaState.choozaLog.map((c, i) => (i === existingIdx ? newChooza : c))
      : [newChooza, ...choozaState.choozaLog];
    await saveAndPersistChoozaLog(updatedChoozaLog);

    choozaState.setChoozaStartingBirds(`${surviving}`);
    choozaState.setChoozaDay(`${newChooza.dayNumber}`);
    choozaState.setChoozaMortDay("");
    choozaState.setChoozaMortNight("");
    choozaState.setChoozaCulls("");
    choozaState.setChoozaDeathReason("Normal");
    choozaState.setIsCustomReason(false);
    choozaState.setCustomReasonNote("");

    try {
      await AsyncStorage.setItem(
        `@broiler_farm_live_birds_${assignedShedId}`,
        `${newChooza.remainingBirds}`,
      );
    } catch {
      // ignore storage errors
    }

    let syncState: "synced" | "pending";
    try {
      const cullsNum =
        parseInt(String(newChooza.culls).replace(/[^\d]/g, ""), 10) || 0;
      const queued = await OfflineStore.enqueueMutation(
        "DAILY_RECORD",
        "CREATE",
        {
          date: entryKey,
          shedId: assignedShedId,
          batchId: isRealBatchId(activeBatchId) ? activeBatchId : undefined,
          id: `daily_${entryKey}_${assignedShedId}`,
          _id: `daily_${entryKey}_${assignedShedId}`,
          ageInDays: newChooza.dayNumber,
          dayNumber: newChooza.dayNumber,
          mortalityDayShift: newChooza.mortDay,
          mortalityNightShift: newChooza.mortNight,
          mortalityCount: newChooza.totalMort24h,
          culls: cullsNum,
          openingBirds: newChooza.chicksPlaced,
          closingBirds: newChooza.remainingBirds,
          deathReason: newChooza.deathReason,
          remainingBirds: newChooza.remainingBirds,
          entrySection: "chooza",
        },
        `daily_chooza_${entryKey}_${assignedShedId}`,
      );
      syncState = await syncAndConfirm(
        syncWithServer,
        API_BASE_URL,
        token,
        user?.id,
        queued.clientMutationId,
      );
    } catch (e: any) {
      showToast({
        type: "error",
        title: tx("Save Failed", "Save Nahi Hua"),
        message:
          e?.message ||
          tx("Entry queue mein save nahi hui.", "Entry queue mein save nahi hui."),
      });
      showDialog(
        tx("Save Failed", "Save Nahi Hua"),
        e?.message ||
          tx("Entry queue mein save nahi hui.", "Entry queue mein save nahi hui."),
      );
      return false;
    }

    showToast({
      type: syncState === "synced" ? "success" : "warning",
      title: isUpdate
        ? tx("Aaj ki chooza entry update", "Today's chooza updated")
        : tx("Chooza Calculation Saved!", "Chooza Hisab Mehfooz Ho Gaya!"),
      message: tx(
        `Day ${newChooza.dayNumber} • 24h Mort: ${newChooza.totalMort24h} Birds • Surviving: ${newChooza.remainingBirds.toLocaleString()} Birds. ${syncState === "synced" ? "Server par sync ho gaya." : "Phone mein mehfooz hai — sync pending hai."}`,
        `Day ${newChooza.dayNumber} • 24h Amwaat: ${newChooza.totalMort24h} Chooza • Baqi Zinda: ${newChooza.remainingBirds.toLocaleString()} Chooza. ${syncState === "synced" ? "Server par sync ho gaya." : "Phone mein mehfooz hai — sync pending hai."}`,
      ),
    });

    showDialog(
      isUpdate
        ? tx("Updated (1 entry / day)", "Update (1 din = 1 entry)")
        : tx("Chooza Calculation Saved!", "Chooza Hisab Mehfooz Ho Gaya!"),
      tx(
        `Day ${newChooza.dayNumber} (${newChooza.date})
• 24h Mortality: ${newChooza.totalMort24h} Birds
• Surviving Live Birds: ${newChooza.remainingBirds.toLocaleString()} Birds.
${isUpdate ? "Same day save updates the existing row." : "One chooza entry allowed per day."}\n${syncState === "synced" ? "Server par sync ho gaya." : "Phone mein mehfooz hai — sync pending hai, banner se sync karein."}`,
        `Day ${newChooza.dayNumber} (${newChooza.date})
• 24h Amwaat: ${newChooza.totalMort24h} Chooza
• Baqi Zinda Chooza: ${newChooza.remainingBirds.toLocaleString()} Chooza.
${isUpdate ? "Isi din dobara save se row update hoti hai." : "Ek din mein ek hi chooza entry."}\n${syncState === "synced" ? "Server par sync ho gaya." : "Phone mein mehfooz hai — sync pending hai, banner se sync karein."}`,
      ),
    );
    return true;
  };

  const handleSaveDoctorContact = async () => {
    if (!newDocName.trim() || !newDocPhone.trim()) {
      showToast({
        type: "warning",
        title: tx("Enter Doctor Info", "Doctor Ki Maloomat Likhein"),
        message: tx("Doctor name and phone number are required.", "Doctor ka naam aur phone number likhna zaroori hai."),
      });
      return;
    }

    const newDoctor: DoctorContactItem = {
      id: `doc-${Date.now()}`,
      name: newDocName.trim(),
      phone: newDocPhone.trim(),
      specialization: newDocSpec.trim() || "Veterinary Consultant",
      availableHours: newDocHours.trim() || "09:00 AM - 08:00 PM",
    };

    const updatedDocs = [newDoctor, ...doctorsList];
    await saveAndPersistDoctorsList(updatedDocs);
    setShowAddDoctorModal(false);
    setNewDocName("");
    setNewDocPhone("");
    setNewDocSpec("");
    setNewDocHours("");

    showToast({
      type: "success",
      title: tx("Doctor Added!", "Doctor Shamil Ho Gaya!"),
      message: tx(`${newDoctor.name} added to Doctor Directory.`, `${newDoctor.name} doctor directory mein shamil ho gaya hai.`),
    });
  };

  const handleSaveMedicineGuide = async () => {
    if (!newMedDisease.trim() || !newMedSolution.trim()) {
      showToast({
        type: "warning",
        title: tx("Enter Medicine Info", "Dawaai Ki Maloomat Likhein"),
        message: tx("Disease name and medicine solution are required.", "Bimari ka naam aur dawaai ka solution likhna zaroori hai."),
      });
      return;
    }

    const parsedCost = parseFloat(newMedCost) || 0;
    const newGuide: MedicalGuideItem = {
      id: `med-${Date.now()}`,
      diseaseName: newMedDisease.trim(),
      doctorName: newMedDoctorName.trim() || "",
      doctorPhone: newMedDoctorPhone.trim() || "",
      medicineSolution: newMedSolution.trim(),
      instructions: newMedDosage.trim() || "",
      cost: parsedCost > 0 ? parsedCost : undefined,
    };

    let expenseSyncState: "synced" | "pending" | null = null;
    if (parsedCost > 0) {
      // Through the offline queue with a stable id — a fire-and-
      // forget POST lost the expense offline and duplicated on retry.
      try {
        const queuedExpense = await OfflineStore.enqueueMutation(
          "EXPENSE",
          "CREATE",
          {
            category: "medicine",
            amount: parsedCost,
            date: getTodayISO(),
            description: `Medical: ${newGuide.diseaseName} (${newGuide.medicineSolution})`,
            paidTo: newGuide.doctorName,
            paymentMethod: "cash",
            id: `exp-med-${newGuide.id}`,
          },
          `exp-med-${newGuide.id}`,
        );
        expenseSyncState = await syncAndConfirm(
          syncWithServer,
          API_BASE_URL,
          token,
          user?.id,
          queuedExpense.clientMutationId,
        );
      } catch (e: any) {
        showToast({
          type: "error",
          title: tx("Expense Save Failed", "Kharcha Save Nahi Hua"),
          message: e?.message || "Expense queue mein save nahi hua",
        });
        return;
      }
    }

    const updatedMeds = [newGuide, ...medicalList];
    await saveAndPersistMedicalList(updatedMeds);
    setShowAddMedicineModal(false);
    setNewMedDisease("");
    setNewMedSolution("");
    setNewMedDosage("");
    setNewMedCost("");

    showToast({
      type: expenseSyncState === "pending" ? "warning" : "success",
      title: tx("Medicine Guide Added!", "Dawaai Guide Shamil Ho Gaya!"),
      message: tx(
        `Treatment guide for ${newGuide.diseaseName} added.${expenseSyncState === "pending" ? " Expense sync pending hai." : ""}`,
        `${newGuide.diseaseName} ki dawaai table mein shamil ho gayi hai.${expenseSyncState === "pending" ? " Expense sync pending hai." : ""}`,
      ),
    });
  };

  return {
    handleSaveFeedCalculation,
    handleSaveChoozaCalculation,
    handleSaveDoctorContact,
    handleSaveMedicineGuide,
  };
}
