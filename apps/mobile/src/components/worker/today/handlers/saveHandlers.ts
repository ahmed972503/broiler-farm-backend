import { Alert } from "react-native";
import { OfflineStore } from "../../../../db/offlineStore";
import { API_BASE_URL, apiFetch } from "../../../../api/client";
import { showToast } from "../../../../store/useToastStore";
import {
  FeedEntry,
  ChoozaEntry,
  DoctorContactItem,
  MedicalGuideItem,
} from "../types";
import { getTodayISO } from "../helpers";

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
  choozaEs: string;
  choozaDeathReason: string;
  numChoozaSurviving: number;
  choozaLog: ChoozaEntry[];
  setChoozaStartingBirds: (val: string) => void;
  setChoozaDay: (val: string) => void;
  setChoozaMortDay: (val: string) => void;
  setChoozaMortNight: (val: string) => void;
  setChoozaEs: (val: string) => void;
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
    let remarks = "-";
    if (feedState.feedInOutType === "IN" && feedState.numFeedInOutBags > 0) {
      remarks = `+${feedState.numFeedInOutBags} bags ${feedState.feedInOutBrand.trim()} (IN)`;
    } else if (feedState.feedInOutType === "OUT" && feedState.numFeedInOutBags > 0) {
      remarks = `-${feedState.numFeedInOutBags} bags ${feedState.feedInOutBrand.trim()} (OUT)`;
    }

    const newFeed: FeedEntry = {
      id: `f-${Date.now()}`,
      date: feedState.feedDate,
      dayNumber: parseInt(feedState.feedDay, 10) || 1,
      timeRange: `${feedState.feedTimeStart} - ${feedState.feedTimeEnd}`,
      targetFlock: isShed1 ? "Shed 1 (Cobb 500)" : `${currentShedName} (Flock)`,
      sfOpen: feedState.numFeedSfOpen,
      receivedBags: feedState.feedInOutType === "IN" ? feedState.numFeedInOutBags : 0,
      receivedBrand: feedState.feedInOutBrand.trim() || "-",
      feedDay: feedState.numFeedDayUsed,
      feedNight: feedState.numFeedNightUsed,
      usedBags: feedState.numFeed24hUsed,
      remainingBags: feedState.numFeedSfClose,
      remarks,
    };

    const updatedFeedLog = [newFeed, ...feedState.feedLog];
    await saveAndPersistFeedLog(updatedFeedLog);

    // Prepare inputs for next day
    feedState.setFeedSfOpen(`${feedState.numFeedSfClose}`);
    feedState.setFeedDay(`${newFeed.dayNumber + 1}`);
    feedState.setFeedInOutType("NONE");
    feedState.setFeedInOutBags("");
    feedState.setFeedInOutBrand("");

    try {
      await OfflineStore.enqueueMutation("FEED_ISSUE", "CREATE", {
        type: "usage",
        date: newFeed.date,
        dayNumber: newFeed.dayNumber,
        timeRange: newFeed.timeRange,
        target: currentShedName,
        shedId: assignedShedId,
        usedBags: newFeed.usedBags,
        remainingBags: newFeed.remainingBags,
      });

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
      title: tx("Feed Calculation Saved!", "Feed Hisab Mehfooz Ho Gaya!"),
      message: tx(
        `Day ${newFeed.dayNumber} • 24h Feed: ${newFeed.usedBags} Bags • Closing Stock: ${newFeed.remainingBags} Bags.`,
        `Day ${newFeed.dayNumber} • 24h Feed: ${newFeed.usedBags} Borian • Baqi Stock: ${newFeed.remainingBags} Borian.`
      ),
    });

    Alert.alert(
      tx("Feed Calculation Saved!", "Feed Hisab Mehfooz Ho Gaya!"),
      tx(
        `Day ${newFeed.dayNumber} (${newFeed.date})
• 24h Feed: ${newFeed.usedBags} Bags (${newFeed.usedBags * 50} kg)
• Closing Stock: ${newFeed.remainingBags} Bags (${newFeed.remainingBags * 50} kg).`,
        `Day ${newFeed.dayNumber} (${newFeed.date})
• 24h Feed: ${newFeed.usedBags} Borian (${newFeed.usedBags * 50} kg)
• Baqi Stock: ${newFeed.remainingBags} Borian (${newFeed.remainingBags * 50} kg).`
      ),
    );
  };

  const handleSaveChoozaCalculation = async () => {
    const newChooza: ChoozaEntry = {
      id: `c-${Date.now()}`,
      date: choozaState.choozaDate,
      dayNumber: parseInt(choozaState.choozaDay, 10) || 1,
      timeRange: `${choozaState.choozaTimeStart} - ${choozaState.choozaTimeEnd}`,
      chicksPlaced: choozaState.numChoozaStarting,
      mortDay: choozaState.numChoozaMortDay,
      mortNight: choozaState.numChoozaMortNight,
      totalMort24h: choozaState.numChoozaMort24h,
      es: choozaState.choozaEs.trim() || "-",
      deathReason: choozaState.choozaDeathReason.trim() || "Normal",
      remainingBirds: choozaState.numChoozaSurviving,
    };

    const updatedChoozaLog = [newChooza, ...choozaState.choozaLog];
    await saveAndPersistChoozaLog(updatedChoozaLog);

    // Prepare inputs for next day
    choozaState.setChoozaStartingBirds(`${choozaState.numChoozaSurviving}`);
    choozaState.setChoozaDay(`${newChooza.dayNumber + 1}`);
    choozaState.setChoozaMortDay("");
    choozaState.setChoozaMortNight("");
    choozaState.setChoozaEs("");
    choozaState.setChoozaDeathReason("Normal");
    choozaState.setIsCustomReason(false);
    choozaState.setCustomReasonNote("");

    try {
      await OfflineStore.enqueueMutation("DAILY_RECORD", "CREATE", {
        date: newChooza.date,
        ageInDays: newChooza.dayNumber,
        mortalityDayShift: newChooza.mortDay,
        mortalityNightShift: newChooza.mortNight,
        mortalityCount: newChooza.totalMort24h,
        deathReason: newChooza.deathReason,
        remainingBirds: newChooza.remainingBirds,
      });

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
      title: tx("Chooza Calculation Saved!", "Chooza Hisab Mehfooz Ho Gaya!"),
      message: tx(
        `Day ${newChooza.dayNumber} • 24h Mort: ${newChooza.totalMort24h} Birds • Surviving: ${newChooza.remainingBirds.toLocaleString()} Birds.`,
        `Day ${newChooza.dayNumber} • 24h Amwaat: ${newChooza.totalMort24h} Chooza • Baqi Zinda: ${newChooza.remainingBirds.toLocaleString()} Chooza.`
      ),
    });

    Alert.alert(
      tx("Chooza Calculation Saved!", "Chooza Hisab Mehfooz Ho Gaya!"),
      tx(
        `Day ${newChooza.dayNumber} (${newChooza.date})
• 24h Mortality: ${newChooza.totalMort24h} Birds
• Surviving Live Birds: ${newChooza.remainingBirds.toLocaleString()} Birds.`,
        `Day ${newChooza.dayNumber} (${newChooza.date})
• 24h Amwaat: ${newChooza.totalMort24h} Chooza
• Baqi Zinda Chooza: ${newChooza.remainingBirds.toLocaleString()} Chooza.`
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
      doctorName: newMedDoctorName.trim() || "Dr. Ahsan",
      doctorPhone: newMedDoctorPhone.trim() || "0300-5551234",
      medicineSolution: newMedSolution.trim(),
      instructions: newMedDosage.trim() || "Doctor ki hidayat ke mutabiq chalayein.",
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
