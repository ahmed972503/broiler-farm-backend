import { useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  FeedEntry,
  ChoozaEntry,
  DoctorContactItem,
  MedicalGuideItem,
  INITIAL_FEED_LOG,
  INITIAL_CHOOZA_LOG,
} from "../types";
import { getTodayISO, calculateFlockDay } from "../helpers";
import {
  getFeedBrands,
  FeedBrandItem,
} from "../../../../services/feedBrandService";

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
}: UsePersistenceParams) {
  const STORAGE_KEY_FEED = `@broiler_farm_feed_log_${assignedShedId}`;
  const STORAGE_KEY_CHOOZA = `@broiler_farm_chooza_log_${assignedShedId}`;
  const STORAGE_KEY_DOCTORS = "@broiler_farm_doctors_list_v2";
  const STORAGE_KEY_MEDICAL = "@broiler_farm_medical_list_v2";
  const STORAGE_KEY_ACTIVE_TAB = `@broiler_farm_today_active_tab_${assignedShedId}`;

  // Persistent Storage Save Helpers (Persists immediately across page refreshes)
  const saveAndPersistFeedLog = async (updated: FeedEntry[]) => {
    setFeedLog(updated);
    try {
      await AsyncStorage.setItem(STORAGE_KEY_FEED, JSON.stringify(updated));
      if (updated[0]?.remainingBags !== undefined) {
        await AsyncStorage.setItem(
          "@broiler_farm_daily_closing_stock",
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
      await AsyncStorage.setItem(STORAGE_KEY_MEDICAL, JSON.stringify(updated));
    } catch (e) {
      console.warn("AsyncStorage save error for medicalList", e);
    }
  };

  // Restore persisted state on component mount / page refresh
  const loadPersistedFarmRecords = async () => {
    try {
      const storedFeed = await AsyncStorage.getItem(STORAGE_KEY_FEED);
      if (storedFeed) {
        const parsed = JSON.parse(storedFeed);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setFeedLog(parsed);
          if (parsed[0]?.remainingBags !== undefined) {
            setFeedSfOpen(`${parsed[0].remainingBags}`);
          }
          if (parsed[0]?.dayNumber) {
            setFeedDay(`${parsed[0].dayNumber + 1}`);
          }
        } else {
          setFeedLog([]);
          setFeedSfOpen(isShed1 ? "191" : "0");
          setFeedDay(isShed1 ? calculateFlockDay(getTodayISO()) : "1");
        }
      } else {
        if (isShed1) {
          setFeedLog(INITIAL_FEED_LOG);
          setFeedSfOpen("191");
          setFeedDay(calculateFlockDay(getTodayISO()));
        } else {
          setFeedLog([]);
          setFeedSfOpen("0");
          setFeedDay("1");
        }
      }

      const storedChooza = await AsyncStorage.getItem(STORAGE_KEY_CHOOZA);
      if (storedChooza) {
        const parsed = JSON.parse(storedChooza);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setChoozaLog(parsed);
          if (parsed[0]?.remainingBirds !== undefined) {
            setChoozaStartingBirds(`${parsed[0].remainingBirds}`);
          }
          if (parsed[0]?.dayNumber) {
            setChoozaDay(`${parsed[0].dayNumber + 1}`);
          }
        } else {
          setChoozaLog([]);
          setChoozaStartingBirds(isShed1 ? "19115" : "0");
          setChoozaDay(isShed1 ? calculateFlockDay(getTodayISO()) : "1");
        }
      } else {
        if (isShed1) {
          setChoozaLog(INITIAL_CHOOZA_LOG);
          setChoozaStartingBirds("19115");
          setChoozaDay(calculateFlockDay(getTodayISO()));
        } else {
          setChoozaLog([]);
          setChoozaStartingBirds("0");
          setChoozaDay("1");
        }
      }

      const storedDocs = await AsyncStorage.getItem(STORAGE_KEY_DOCTORS);
      if (storedDocs) {
        const parsed = JSON.parse(storedDocs);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setDoctorsList(parsed);
        }
      }

      const storedMeds = await AsyncStorage.getItem(STORAGE_KEY_MEDICAL);
      if (storedMeds) {
        const parsed = JSON.parse(storedMeds);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMedicalList(parsed);
        }
      }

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
    } catch (err) {
      console.warn("Failed to load persisted farm records", err);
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
  };
}
