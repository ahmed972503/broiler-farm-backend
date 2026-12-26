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

export interface FeedStateSaveParams {
  feedInOutType: "NONE" | "IN" | "OUT";
  numFeedInOutBags: number;
  feedInOutBrand: string;
  feedDate: string;
  feedDay: string;
  feedTimeStart: string;
  feedTimeEnd: string;
  numFeedSfOpen: number;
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
  const handleSaveFeedCalculation = async () => {
    const dayUsed = Math.max(0, feedState.numFeedDayUsed);
    const nightUsed = Math.max(0, feedState.numFeedNightUsed);
    const used24h = dayUsed + nightUsed;
    const sfOpen = Math.max(0, feedState.numFeedSfOpen);
    const inOutBags = Math.max(0, feedState.numFeedInOutBags);
    const inDelta =
      feedState.feedInOutType === "IN"
        ? inOutBags
        : feedState.feedInOutType === "OUT"
          ? -inOutBags
          : 0;
    const available = sfOpen + inDelta;

    if (dayUsed < 0 || nightUsed < 0 || inOutBags < 0) {
      showDialog(
        tx("Invalid Feed", "Ghalat Feed"),
        tx("Feed bags cannot be negative.", "Feed boriyan minus mein nahi ho sakti."),
      );
      return;
    }

    if (feedState.feedInOutType === "OUT" && inOutBags > sfOpen) {
      showToast({
        type: "warning",
        title: tx("Stock Short", "Stock Kam Hai"),
        message: tx(
          `Cannot OUT ${inOutBags} bags. SF Open is only ${sfOpen} bags.`,
          `OUT ${inOutBags} boriyan possible nahi. SF Open sirf ${sfOpen} hai.`,
        ),
      });
      showDialog(
        tx("Stock Short", "Stock Kam Hai"),
        tx(
          `Cannot OUT ${inOutBags} bags. SF Open is only ${sfOpen} bags.`,
          `OUT ${inOutBags} boriyan possible nahi. SF Open sirf ${sfOpen} hai.`,
        ),
      );
      return;
    }

    if (used24h > available) {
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
          `Only ${available} bags available (SF Open ${sfOpen}${inDelta ? ` + IN/OUT ${inDelta}` : ""}). You entered ${used24h} bags used. Reduce day/night feed or add Stock IN first.`,
          `Sirf ${available} boriyan maujood hain (SF Open ${sfOpen}). Aap ne ${used24h} use ki. Day/Night kam karein ya pehle Stock IN add karein.`,
        ),
      );
      return;
    }

    const sfClose = Math.max(0, available - used24h);

    let remarks = "-";
    if (feedState.feedInOutType === "IN" && inOutBags > 0) {
      remarks = `+${inOutBags} bags ${feedState.feedInOutBrand.trim()} (IN)`;
    } else if (feedState.feedInOutType === "OUT" && inOutBags > 0) {
      remarks = `-${inOutBags} bags ${feedState.feedInOutBrand.trim()} (OUT)`;
    }

    const entryKey = toDateKey(feedState.feedDate || getTodayISO());
    const existingIdx = feedState.feedLog.findIndex(
      (f) => toDateKey(f.date) === entryKey,
    );
    const isUpdate = existingIdx >= 0;
    // Per-shift lock: a shift saved once that day cannot be changed.
    // Locked shift keeps its saved value; the other shift can still save.
    const existingFeed = isUpdate ? feedState.feedLog[existingIdx] : null;
    const dayLocked = !!existingFeed && (Number(existingFeed.feedDay) || 0) > 0;
    const nightLocked = !!existingFeed && (Number(existingFeed.feedNight) || 0) > 0;
    if (
      (dayLocked && dayUsed !== Number(existingFeed!.feedDay)) ||
      (nightLocked && nightUsed !== Number(existingFeed!.feedNight))
    ) {
      // Keep locked values, only allow saving the unlocked shift.
      if (dayLocked && nightLocked) {
        showToast({
          type: "warning",
          title: tx("Feed Entry Locked", "Feed Entry Lock Hai"),
          message: tx(
            "Today's feed entry is already saved and locked. It cannot be changed.",
            "Aaj ki feed entry save ho chuki hai aur lock hai. Dobara change nahi ho sakti.",
          ),
        });
        return;
      }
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
      receivedBags: feedState.feedInOutType === "IN" ? inOutBags : 0,
      receivedBrand: feedState.feedInOutBrand.trim() || "-",
      feedDay: dayLocked ? Number(existingFeed!.feedDay) : dayUsed,
      feedNight: nightLocked ? Number(existingFeed!.feedNight) : nightUsed,
      usedBags: used24h,
      remainingBags: sfClose,
      remarks,
      transferredOutBags:
        feedState.feedInOutType === "OUT" ? inOutBags : 0,
      batchId: activeBatchId || undefined,
      shedId: assignedShedId,
      // Saved shift locks immediately (same rule as server markers).
      feedDayLockedAt:
        (dayLocked ? Number(existingFeed!.feedDay) : dayUsed) > 0
          ? new Date().toISOString()
          : null,
      feedNightLockedAt:
        (nightLocked ? Number(existingFeed!.feedNight) : nightUsed) > 0
          ? new Date().toISOString()
          : null,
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

    try {
      // Daily feed usage must sync as DAILY_RECORD (server FEED_ISSUE expects warehouse issue).
      await OfflineStore.enqueueMutation(
        "DAILY_RECORD",
        "CREATE",
        {
          date: entryKey,
          shedId: assignedShedId,
          batchId: activeBatchId || undefined,
          id: `daily_${entryKey}_${assignedShedId}`,
          _id: `daily_${entryKey}_${assignedShedId}`,
          ageInDays: newFeed.dayNumber,
          dayNumber: newFeed.dayNumber,
          openingFeedStockBags: newFeed.sfOpen,
          feedUsedDayShiftBags: newFeed.feedDay,
          feedUsedNightShiftBags: newFeed.feedNight,
          feedUsedBags: newFeed.usedBags,
          feedReceivedBags: newFeed.receivedBags || 0,
          feedTransferredOutBags:
            feedState.feedInOutType === "OUT" ? inOutBags : 0,
          closingFeedStockBags: newFeed.remainingBags,
          feedRemarks: newFeed.remarks || currentShedName,
          entrySection: "feed",
        },
        `daily_feed_${entryKey}_${assignedShedId}_${Date.now()}`,
      );

      if (token && user) {
        syncWithServer(API_BASE_URL, token, user.id).catch((e) =>
          console.warn("Background sync error", e),
        );
      }
    } catch {
      // offline fallback
    }

    showToast({
      type: "success",
      title: isUpdate
        ? tx("Aaj ki feed entry update", "Today's feed updated")
        : tx("Feed Calculation Saved!", "Feed Hisab Mehfooz Ho Gaya!"),
      message: tx(
        `Day ${newFeed.dayNumber} • 24h Feed: ${newFeed.usedBags} Bags • Closing Stock: ${newFeed.remainingBags} Bags.`,
        `Day ${newFeed.dayNumber} • 24h Feed: ${newFeed.usedBags} Borian • Baqi Stock: ${newFeed.remainingBags} Borian.`,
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
${isUpdate ? "Same day save updates the existing row." : "One feed entry allowed per day."}`,
        `Day ${newFeed.dayNumber} (${newFeed.date})
• 24h Feed: ${newFeed.usedBags} Borian (${newFeed.usedBags * 50} kg)
• Baqi Stock: ${newFeed.remainingBags} Borian (${newFeed.remainingBags * 50} kg).
${isUpdate ? "Isi din dobara save se row update hoti hai." : "Ek din mein ek hi feed entry."}`,
      ),
    );
  };

  const handleSaveChoozaCalculation = async () => {
    const entryKey = toDateKey(choozaState.choozaDate || getTodayISO());
    const existingIdx = choozaState.choozaLog.findIndex(
      (c) => toDateKey(c.date) === entryKey,
    );
    const isUpdate = existingIdx >= 0;
    // Chooza lock: once saved that day, neither update nor new entry.
    // (Row with mortality/culls data = chooza already saved; backend marker
    // also locks zero-mortality saves even if this check passes.)
    const existingChooza = isUpdate ? choozaState.choozaLog[existingIdx] : null;
    if (
      existingChooza &&
      ((Number(existingChooza.totalMort24h) || 0) > 0 ||
        (existingChooza.culls !== undefined &&
          existingChooza.culls !== "-" &&
          Number(existingChooza.culls) > 0))
    ) {
      showToast({
        type: "warning",
        title: tx("Chooza Entry Locked", "Chooza Entry Lock Hai"),
        message: tx(
          "Today's chooza entry is already saved and locked. It cannot be changed.",
          "Aaj ki chooza entry save ho chuki hai aur lock hai. Dobara change nahi ho sakti.",
        ),
      });
      return;
    }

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
      chicksPlaced: choozaState.numChoozaStarting,
      mortDay: choozaState.numChoozaMortDay,
      mortNight: choozaState.numChoozaMortNight,
      totalMort24h: choozaState.numChoozaMort24h,
      culls: choozaState.choozaCulls.trim() || "-",
      deathReason: choozaState.choozaDeathReason.trim() || "Normal",
      remainingBirds: choozaState.numChoozaSurviving,
      batchId: activeBatchId || undefined,
      shedId: assignedShedId,
      choozaLockedAt: new Date().toISOString(),
    };

    // 1 din = 1 entry: replace same-date row
    const updatedChoozaLog = isUpdate
      ? choozaState.choozaLog.map((c, i) => (i === existingIdx ? newChooza : c))
      : [newChooza, ...choozaState.choozaLog];
    await saveAndPersistChoozaLog(updatedChoozaLog);

    choozaState.setChoozaStartingBirds(`${choozaState.numChoozaSurviving}`);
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

    try {
      const cullsNum =
        parseInt(String(newChooza.culls).replace(/[^\d]/g, ""), 10) || 0;
      await OfflineStore.enqueueMutation(
        "DAILY_RECORD",
        "CREATE",
        {
          date: entryKey,
          shedId: assignedShedId,
          batchId: activeBatchId || undefined,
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
        `daily_chooza_${entryKey}_${assignedShedId}_${Date.now()}`,
      );

      if (token && user) {
        syncWithServer(API_BASE_URL, token, user.id).catch((e) =>
          console.warn("Background sync error", e),
        );
      }
    } catch {
      // offline fallback
    }

    showToast({
      type: "success",
      title: isUpdate
        ? tx("Aaj ki chooza entry update", "Today's chooza updated")
        : tx("Chooza Calculation Saved!", "Chooza Hisab Mehfooz Ho Gaya!"),
      message: tx(
        `Day ${newChooza.dayNumber} • 24h Mort: ${newChooza.totalMort24h} Birds • Surviving: ${newChooza.remainingBirds.toLocaleString()} Birds.`,
        `Day ${newChooza.dayNumber} • 24h Amwaat: ${newChooza.totalMort24h} Chooza • Baqi Zinda: ${newChooza.remainingBirds.toLocaleString()} Chooza.`,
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
${isUpdate ? "Same day save updates the existing row." : "One chooza entry allowed per day."}`,
        `Day ${newChooza.dayNumber} (${newChooza.date})
• 24h Amwaat: ${newChooza.totalMort24h} Chooza
• Baqi Zinda Chooza: ${newChooza.remainingBirds.toLocaleString()} Chooza.
${isUpdate ? "Isi din dobara save se row update hoti hai." : "Ek din mein ek hi chooza entry."}`,
      ),
    );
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

    if (parsedCost > 0) {
      apiFetch("/api/expenses", {
        method: "POST",
        body: JSON.stringify({
          category: "medicine",
          amount: parsedCost,
          date: getTodayISO(),
          description: `Medical: ${newGuide.diseaseName} (${newGuide.medicineSolution})`,
          paidTo: newGuide.doctorName,
          paymentMethod: "cash",
        }),
      }).catch(() => {});
    }

    const updatedMeds = [newGuide, ...medicalList];
    await saveAndPersistMedicalList(updatedMeds);
    setShowAddMedicineModal(false);
    setNewMedDisease("");
    setNewMedSolution("");
    setNewMedDosage("");
    setNewMedCost("");

    showToast({
      type: "success",
      title: tx("Medicine Guide Added!", "Dawaai Guide Shamil Ho Gaya!"),
      message: tx(`Treatment guide for ${newGuide.diseaseName} added.`, `${newGuide.diseaseName} ki dawaai table mein shamil ho gayi hai.`),
    });
  };

  return {
    handleSaveFeedCalculation,
    handleSaveChoozaCalculation,
    handleSaveDoctorContact,
    handleSaveMedicineGuide,
  };
}
