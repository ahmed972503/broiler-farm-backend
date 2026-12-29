import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  TextInput,
  Alert,
  Platform,
  Linking,
  RefreshControl,
  Modal,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "../../src/theme";
import { useAuthStore } from "../../src/store/useAuthStore";
import { OfflineStore } from "../../src/db/offlineStore";
import { useSyncStore } from "../../src/store/useSyncStore";
import { API_BASE_URL, beginPullRefresh } from "../../src/api/client";
import { showToast } from "../../src/store/useToastStore";
import { useTranslation } from "react-i18next";
import { resolveWorkerShed } from "../../src/utils/shedHelper";
import {
  getFeedBrands,
  DEFAULT_FEED_BRANDS,
  FeedBrandItem,
} from "../../src/services/feedBrandService";
import { styles } from "../../src/components/worker/today/styles/todayStyles";
import { FormModal, LoadingScreen } from "../../src/components/ui";

import {
  DailyRegisterRow,
  FeedEntry,
  ChoozaEntry,
  DoctorContactItem,
  MedicalGuideItem,
  DeleteTarget,
  BackendFlockSummary,
  MORTALITY_REASONS,
  INITIAL_REGISTER_ROWS,
  INITIAL_FEED_LOG,
  INITIAL_CHOOZA_LOG,
  getTodayISO,
  calculateFlockDay,
  nextFlockDay,
  flockDayFromPlacement,
  toDateKey,
  flockLiveBirds,
  flockFeedRemainingBags,
  isoToFormattedDate,
  formattedDateToISO,
  time24To12,
  CalendarPickerModal,
  TimePickerModal,
  TimeRangeSelector,
  TodayHeaderKpi,
  SectionTabSwitcher,
  FeedFormCard,
  FeedTableCard,
  ChoozaFormCard,
  ChoozaTableCard,
  DoctorSection,
  FormField,
  DateSelector,
  AddDoctorModal,
  AddMedicineModal,
  MortalityReasonModal,
  DeleteConfirmModal,
  EditFeedModal,
  EditChoozaModal,
  EditDoctorModal,
  EditMedicineModal,
  sectionStyles,
  useSaveHandlers,
  useDeleteHandlers,
  useEditHandlers,
  exportFeedPdfHtml,
  exportChoozaPdfHtml,
  exportMedicalPdfHtml,
  usePersistence,
  useFeedState,
  useChoozaState,
} from "../../src/components/worker/today";
import { showDialog } from "../../src/components/ui/AppDialog";
import { exportPdf } from "../../src/utils/pdfExport";
import { refreshFarmName } from "../../src/services/farmName";

export type {
  DailyRegisterRow,
  FeedEntry,
  ChoozaEntry,
  DoctorContactItem,
  MedicalGuideItem,
  DeleteTarget,
};
export {
  MORTALITY_REASONS,
  INITIAL_REGISTER_ROWS,
  INITIAL_FEED_LOG,
  INITIAL_CHOOZA_LOG,
  getTodayISO,
  calculateFlockDay,
  nextFlockDay,
  flockDayFromPlacement,
  toDateKey,
  isoToFormattedDate,
  formattedDateToISO,
  time24To12,
  CalendarPickerModal,
  TimePickerModal,
  TimeRangeSelector,
  TodayHeaderKpi,
  SectionTabSwitcher,
  FeedFormCard,
  FeedTableCard,
  ChoozaFormCard,
  ChoozaTableCard,
  DoctorSection,
  FormField,
  DateSelector,
  AddDoctorModal,
  AddMedicineModal,
  MortalityReasonModal,
  DeleteConfirmModal,
  EditFeedModal,
  EditChoozaModal,
  EditDoctorModal,
  EditMedicineModal,
  sectionStyles,
};

export default function UserDashboardScreen() {
  const { colors, spacing, mode } = useTheme();
  const { user, token } = useAuthStore();
  const { syncWithServer } = useSyncStore();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  // -------------------------------------------------------------------------
  // SHED ASSIGNMENT & PER-SHED DATA ISOLATION
  // -------------------------------------------------------------------------
  const {
    shedId: assignedShedId,
    shedName: currentShedName,
    isShed1,
  } = resolveWorkerShed(user);

  // 3 Distinct Section Tabs: Feed, Chooza, Doctor
  const [activeTab, setActiveTab] = useState<"feed" | "chooza" | "doctor">("feed");
  const [refreshing, setRefreshing] = useState(false);
  // Feed / Chooza calculation forms open as pop-ups (FormModal) from buttons
  // on their sections; the tables stay on screen.
  const [showFeedFormModal, setShowFeedFormModal] = useState(false);
  const [showChoozaFormModal, setShowChoozaFormModal] = useState(false);

  // -------------------------------------------------------------------------
  // 1. DATA STATE & SEED RECORDS
  // -------------------------------------------------------------------------
  // Default state: Shed 1 has active Cobb 500 flock. Other sheds (Shed 2) are empty by default unless records exist.
  // Start empty — no notebook mock (356 bags / 19135 birds). Real data from saves + API.
  const [feedLog, setFeedLog] = useState<FeedEntry[]>([]);
  const [choozaLog, setChoozaLog] = useState<ChoozaEntry[]>([]);
  const [doctorsList, setDoctorsList] = useState<DoctorContactItem[]>([]);
  const [medicalList, setMedicalList] = useState<MedicalGuideItem[]>([]);
  const [initialPlaced, setInitialPlaced] = useState(0);
  const [flockBreed, setFlockBreed] = useState("Cobb 500");
  const [placementDateISO, setPlacementDateISO] = useState<string | null>(null);
  const [activeBatchId, setActiveBatchId] = useState("");
  // Backend flock summary (shared formulas server-side) — KPI source.
  const [backendSummary, setBackendSummary] =
    useState<BackendFlockSummary | null>(null);

  // Full flock ledger: Day 1 → current flock day (not future seed days,
  // not old-flock rows). Computed before the form hooks so cumulative
  // previews, tables, KPI and PDF all read the same scoped rows.
  const currentFlockDay = placementDateISO
    ? flockDayFromPlacement(getTodayISO(), placementDateISO)
    : Math.max(
        1,
        ...feedLog.map((f) => Number(f.dayNumber) || 0),
        ...choozaLog.map((c) => Number(c.dayNumber) || 0),
      );
  const todayKey = getTodayISO();
  const feedLogFlockAsc = [...feedLog]
    .filter((f) => {
      const d = Number(f.dayNumber) || 0;
      const dateOk = toDateKey(String(f.date || "")) <= todayKey;
      const placeOk =
        !placementDateISO ||
        toDateKey(String(f.date || "")) >= placementDateISO;
      return d >= 1 && d <= currentFlockDay && dateOk && placeOk;
    })
    .sort((a, b) => (Number(a.dayNumber) || 0) - (Number(b.dayNumber) || 0));
  const choozaLogFlockAsc = [...choozaLog]
    .filter((c) => {
      const d = Number(c.dayNumber) || 0;
      const dateOk = toDateKey(String(c.date || "")) <= todayKey;
      const placeOk =
        !placementDateISO ||
        toDateKey(String(c.date || "")) >= placementDateISO;
      // Never show another flock's birds (e.g. 8000 on a 5500 flock)
      const birdsOk =
        !initialPlaced ||
        (Number(c.chicksPlaced) || 0) <= initialPlaced + 1;
      return d >= 1 && d <= currentFlockDay && dateOk && placeOk && birdsOk;
    })
    .sort((a, b) => (Number(a.dayNumber) || 0) - (Number(b.dayNumber) || 0));

  const handleSelectActiveTab = (tab: "feed" | "chooza" | "doctor") => {
    setActiveTab(tab);
    AsyncStorage.setItem(`@broiler_farm_today_active_tab_${assignedShedId}`, tab).catch(() => {});
  };

  // Search in Doctor/Medicine Directory
  const [searchDiseaseQuery, setSearchDiseaseQuery] = useState("");

  // -------------------------------------------------------------------------
  // 2. STATE HOOKS (FEED & CHOOZA)
  // -------------------------------------------------------------------------
  const feedState = useFeedState({ isShed1, assignedShedId, feedLog, flockFeedLog: feedLogFlockAsc });
  const {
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
    numFeedSfOpen,
    feedSfOpenKnown,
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
  } = feedState;

  const choozaState = useChoozaState({ isShed1, choozaLog, flockChoozaLog: choozaLogFlockAsc });
  const {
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
  } = choozaState;

  // KPI: backend summary first; offline fallback is the shared flock
  // formula over scoped rows. The last stored row's remainingBirds /
  // remainingBags is never the KPI source.
  // A just-saved local entry not yet synced is newer than the backend
  // summary: subtract only the unsynced excess mortality/feed so the
  // KPI moves immediately without trusting a stored closing row.
  const localMortality = choozaLogFlockAsc.reduce(
    (a, c) => a + (Number(c.totalMort24h) || 0),
    0,
  );
  const localFeedUsed = feedLogFlockAsc.reduce(
    (a, f) => a + (Number(f.usedBags) || 0),
    0,
  );
  const kpiLiveBirds =
    !activeBatchId && !placementDateISO
      ? 0
      : backendSummary?.liveBirds != null
      ? Math.max(
          0,
          backendSummary.liveBirds -
            Math.max(
              0,
              localMortality - (backendSummary.cumulativeMortality ?? localMortality),
            ),
        )
      : choozaLogFlockAsc.length > 0 || initialPlaced > 0
        ? flockLiveBirds(choozaLogFlockAsc, {
            chicksPlaced: initialPlaced,
            batchId: activeBatchId || undefined,
            shedId: assignedShedId,
            placementDate: placementDateISO,
            todayStr: todayKey,
          })
        : currentLiveBirds;
  const kpiFeedStock =
    !activeBatchId && !placementDateISO
      ? 0
      : backendSummary?.feedRemainingBags != null
      ? Math.max(
          0,
          backendSummary.feedRemainingBags -
            Math.max(
              0,
              localFeedUsed - (backendSummary.feedUsedBags ?? localFeedUsed),
            ),
        )
      : feedLogFlockAsc.length > 0
        ? flockFeedRemainingBags(feedLogFlockAsc)
        : currentFeedStock;
  // ONE source for badge + STARTING LIVE BIRDS field
  const syncedLiveBirds = kpiLiveBirds;

  // -------------------------------------------------------------------------
  // 3. PERSISTENCE HOOK (LOAD & SAVE)
  // -------------------------------------------------------------------------
  const persistence = usePersistence({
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
  });
  const {
    saveAndPersistFeedLog,
    saveAndPersistChoozaLog,
    saveAndPersistDoctorsList,
    saveAndPersistMedicalList,
    loadPersistedFarmRecords,
    serverState,
  } = persistence;

  // -------------------------------------------------------------------------
  // 4. SECTION 3: DOCTOR & MEDICINE MODALS INPUTS
  // -------------------------------------------------------------------------
  const [showAddDoctorModal, setShowAddDoctorModal] = useState(false);
  const [newDocName, setNewDocName] = useState("");
  const [newDocPhone, setNewDocPhone] = useState("");
  const [newDocSpec, setNewDocSpec] = useState("");
  const [newDocHours, setNewDocHours] = useState("");

  const [showAddMedicineModal, setShowAddMedicineModal] = useState(false);
  const [newMedDisease, setNewMedDisease] = useState("");
  const [newMedSolution, setNewMedSolution] = useState("");
  const [newMedDosage, setNewMedDosage] = useState("");
  const [newMedCost, setNewMedCost] = useState("");
  const [newMedDoctorName, setNewMedDoctorName] = useState("");
  const [newMedDoctorPhone, setNewMedDoctorPhone] = useState("");

  // -------------------------------------------------------------------------
  // HANDLERS (SAVE, DELETE, EDIT)
  // -------------------------------------------------------------------------
  const saveHandlers = useSaveHandlers({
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
    activeBatchId,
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
  });
  const {
    handleSaveFeedCalculation,
    handleSaveChoozaCalculation,
    handleSaveDoctorContact,
    handleSaveMedicineGuide,
  } = saveHandlers;

  const deleteHandlers = useDeleteHandlers({
    feedLog,
    setFeedLog,
    choozaLog,
    setChoozaLog,
    doctorsList,
    setDoctorsList,
    medicalList,
    setMedicalList,
    saveAndPersistFeedLog,
    saveAndPersistChoozaLog,
    saveAndPersistDoctorsList,
    saveAndPersistMedicalList,
    tx,
    setFeedSfOpen,
    setChoozaStartingBirds,
    serverSync: {
      assignedShedId,
      activeBatchId,
      token,
      user,
      syncWithServer,
    },
    reloadRecords: loadPersistedFarmRecords,
  });
  const {
    deleteTarget,
    setDeleteTarget,
    handleDeleteFeedRow,
    handleDeleteChoozaRow,
    handleDeleteDoctorContact,
    handleDeleteDoctorRow,
    handleExecuteDelete,
  } = deleteHandlers;

  const editHandlers = useEditHandlers({
    feedLog,
    setFeedLog,
    choozaLog,
    setChoozaLog,
    doctorsList,
    setDoctorsList,
    medicalList,
    setMedicalList,
    saveAndPersistFeedLog,
    saveAndPersistChoozaLog,
    saveAndPersistDoctorsList,
    saveAndPersistMedicalList,
    tx,
    setFeedSfOpen,
    setChoozaStartingBirds,
    feedBrandsList,
    serverSync: {
      assignedShedId,
      activeBatchId,
      token,
      user,
      syncWithServer,
    },
    reloadRecords: loadPersistedFarmRecords,
  });
  const {
    editFeedTarget,
    setEditFeedTarget,
    editFeedDate,
    setEditFeedDate,
    editFeedDateISO,
    setEditFeedDateISO,
    editFeedDay,
    setEditFeedDay,
    editFeedSfOpen,
    setEditFeedSfOpen,
    editFeedDayUsed,
    setEditFeedDayUsed,
    editFeedNightUsed,
    setEditFeedNightUsed,
    editFeedReceivedBags,
    setEditFeedReceivedBags,
    editFeedReceivedBrand,
    setEditFeedReceivedBrand,
    editFeedRemarks,
    setEditFeedRemarks,
    showEditFeedBrandDropdown,
    setShowEditFeedBrandDropdown,
    editChoozaTarget,
    setEditChoozaTarget,
    editChoozaDate,
    setEditChoozaDate,
    editChoozaDateISO,
    setEditChoozaDateISO,
    editChoozaDay,
    setEditChoozaDay,
    editChoozaPlaced,
    setEditChoozaPlaced,
    editChoozaMortDay,
    setEditChoozaMortDay,
    editChoozaMortNight,
    setEditChoozaMortNight,
    editChoozaCulls,
    setEditChoozaCulls,
    editChoozaReason,
    setEditChoozaReason,
    showEditReasonList,
    setShowEditReasonList,
    editDoctorTarget,
    setEditDoctorTarget,
    editDocName,
    setEditDocName,
    editDocPhone,
    setEditDocPhone,
    editDocSpec,
    setEditDocSpec,
    editDocHours,
    setEditDocHours,
    editMedicineTarget,
    setEditMedicineTarget,
    editMedDisease,
    setEditMedDisease,
    editMedSolution,
    setEditMedSolution,
    editMedDosage,
    setEditMedDosage,
    editMedDoctorName,
    setEditMedDoctorName,
    editMedDoctorPhone,
    setEditMedDoctorPhone,
    handleOpenEditFeed,
    handleUpdateFeedRow,
    handleOpenEditChooza,
    handleUpdateChoozaRow,
    handleOpenEditDoctor,
    handleUpdateDoctorContact,
    handleOpenEditMedicine,
    handleUpdateMedicineGuide,
    handleCallDoctor,
  } = editHandlers;

  // -------------------------------------------------------------------------
  // POP-UP FORM SAVE WRAPPERS (close pop-up only on successful save)
  // -------------------------------------------------------------------------
  const handleSaveFeedCalculationFromModal = async () => {
    // Mirror the save handler's validation (useSaveHandlers) so the pop-up
    // only closes when the entry actually saves; on a validation error the
    // handler shows its Alert and the form stays open with values intact.
    const dayUsed = Math.max(0, numFeedDayUsed);
    const nightUsed = Math.max(0, numFeedNightUsed);
    const sfOpen = Math.max(0, numFeedSfOpen);
    const inOutBags = Math.max(0, numFeedInOutBags);
    const inDelta =
      feedInOutType === "IN"
        ? inOutBags
        : feedInOutType === "OUT"
          ? -inOutBags
          : 0;
    const willSave =
      !feedSfOpenKnown ||
      (!(feedInOutType === "OUT" && inOutBags > sfOpen) &&
        dayUsed + nightUsed <= sfOpen + inDelta);
    const saved = await handleSaveFeedCalculation();
    if (willSave && saved !== false) setShowFeedFormModal(false);
  };

  const handleSaveChoozaCalculationFromModal = async () => {
    // Chooza handler has no validation early-return; if persisting throws,
    // the close below is not reached and the pop-up stays open.
    const saved = await handleSaveChoozaCalculation();
    if (saved !== false) setShowChoozaFormModal(false);
  };

  // -------------------------------------------------------------------------
  // PRINTABLE PROFESSIONAL PDF GENERATORS
  // -------------------------------------------------------------------------
  const handleExportFeedPDF = async () => {
    await refreshFarmName().catch(() => {});
    const fullHtml = exportFeedPdfHtml(
      feedLogFlockAsc,
      user,
      feedLogFlockAsc.reduce((a, f) => a + (Number(f.feedDay) || 0), 0),
      feedLogFlockAsc.reduce((a, f) => a + (Number(f.feedNight) || 0), 0),
      feedLogFlockAsc.reduce((a, f) => a + (Number(f.usedBags) || 0), 0),
      kpiFeedStock
    );

    try {
      const pdfResult = await exportPdf({ title: tx("Feed PDF", "Feed PDF"), filename: "feed-pdf.pdf", html: fullHtml });
      if (pdfResult.web) {
        showToast({
          type: "success",
          title: tx("PDF Ready", "PDF Report Tayyar Hai"),
          message: tx("PDF downloaded to Downloads folder.", "PDF Downloads folder mein download ho gayi hai."),
        });
      }
    } catch (e: any) {
      showDialog(
        tx("PDF Export Failed", "PDF Export Nahi Hua"),
        e?.message || tx("PDF export failed. Please try again.", "PDF export nahi hua, dobara try karein.")
      );
    }
  };

  const handleExportChoozaPDF = async () => {
    await refreshFarmName().catch(() => {});
    const fullHtml = exportChoozaPdfHtml(
      choozaLogFlockAsc,
      user,
      choozaLogFlockAsc.reduce((a, c) => a + (Number(c.mortDay) || 0), 0),
      choozaLogFlockAsc.reduce((a, c) => a + (Number(c.mortNight) || 0), 0),
      choozaLogFlockAsc.reduce((a, c) => a + (Number(c.totalMort24h) || 0), 0),
      kpiLiveBirds,
      initialPlaced,
      flockBreed,
      currentShedName,
    );

    try {
      const pdfResult = await exportPdf({ title: tx("Chooza PDF", "Chooza PDF"), filename: "chooza-pdf.pdf", html: fullHtml });
      if (pdfResult.web) {
        showToast({
          type: "success",
          title: tx("PDF Ready", "PDF Report Tayyar Hai"),
          message: tx("PDF downloaded to Downloads folder.", "PDF Downloads folder mein download ho gayi hai."),
        });
      }
    } catch (e: any) {
      showDialog(
        tx("PDF Export Failed", "PDF Export Nahi Hua"),
        e?.message || tx("PDF export failed. Please try again.", "PDF export nahi hua, dobara try karein.")
      );
    }
  };

  const handleExportMedicalPDF = async () => {
    await refreshFarmName().catch(() => {});
    const fullHtml = exportMedicalPdfHtml(doctorsList, medicalList, user);

    try {
      const pdfResult = await exportPdf({ title: tx("Medical PDF", "Medical PDF"), filename: "medical-pdf.pdf", html: fullHtml });
      if (pdfResult.web) {
        showToast({
          type: "success",
          title: tx("PDF Ready", "PDF Report Tayyar Hai"),
          message: tx("PDF downloaded to Downloads folder.", "PDF Downloads folder mein download ho gayi hai."),
        });
      }
    } catch (e: any) {
      showDialog(
        tx("PDF Export Failed", "PDF Export Nahi Hua"),
        e?.message || tx("PDF export failed. Please try again.", "PDF export nahi hua, dobara try karein.")
      );
    }
  };

  const filteredMedicalList = medicalList.filter(
    (item) =>
      item.diseaseName.toLowerCase().includes(searchDiseaseQuery.toLowerCase()) ||
      item.medicineSolution.toLowerCase().includes(searchDiseaseQuery.toLowerCase()) ||
      item.doctorName.toLowerCase().includes(searchDiseaseQuery.toLowerCase())
  );

  // Keep form field locked to the same number as the LIVE BIRDS badge
  useEffect(() => {
    if (syncedLiveBirds <= 0) return;
    if (String(choozaStartingBirds) === `${syncedLiveBirds}`) return;
    setChoozaStartingBirds(`${syncedLiveBirds}`);
    AsyncStorage.setItem(
      `@broiler_farm_live_birds_${assignedShedId}`,
      `${syncedLiveBirds}`,
    ).catch(() => {});
  }, [syncedLiveBirds, assignedShedId]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.container,
        {
          padding: spacing.base,
          maxWidth: 1200,
          alignSelf: "center",
          width: "100%",
        },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            beginPullRefresh(); // pull = server-fresh, bypass 3-min cache
            await loadPersistedFarmRecords();
            if (token && user) {
              syncWithServer(API_BASE_URL, token, user.id).catch((e) =>
                console.warn("Background sync error", e),
              );
            }
            setRefreshing(false);
          }}
          colors={[colors.primary]}
        />
      }
    >
      {serverState === "loading" ? (
        <LoadingScreen
          message={tx("Loading from server…", "Server se load ho raha hai…")}
        />
      ) : (
        <>
      {serverState === "offline" && (
        <View
          style={{
            padding: 10,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            marginBottom: 12,
          }}
        >
          <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: "600" }}>
            {tx(
              "Offline — showing data saved on phone, it may be old. Entries will queue and sync later.",
              "Offline — phone par saved data dikh raha hai, purana ho sakta hai. Entries queue ho kar baad mein sync hongi.",
            )}
          </Text>
        </View>
      )}
      {/* 1. TOP HEADER & STATS KPI BAR */}
      <TodayHeaderKpi
        isShed1={isShed1}
        currentShedName={currentShedName}
        feedLog={feedLogFlockAsc}
        choozaLog={choozaLogFlockAsc}
        currentFeedStock={kpiFeedStock}
        currentLiveBirds={syncedLiveBirds}
        doctorsList={doctorsList}
        onCallDoctor={handleCallDoctor}
        flockBreed={flockBreed}
        flockDay={
          placementDateISO
            ? flockDayFromPlacement(getTodayISO(), placementDateISO)
            : undefined
        }
        serverReady={serverState === "ready"}
        initialPlaced={initialPlaced}
      />

      {/* 2. THREE BUTTONS SECTION SWITCHER */}
      <SectionTabSwitcher
        activeTab={activeTab}
        onSelectTab={handleSelectActiveTab}
      />

      {/* ========================================================================= */}
      {/* SECTION 1: FEED CALCULATION */}
      {/* ========================================================================= */}
      {activeTab === "feed" && (
        <View style={styles.portionWrapper}>
          {/* Feed form opens as a pop-up; table below stays on screen */}
          <TouchableOpacity
            onPress={() => {
              setShowFeedForm(true);
              setShowFeedFormModal(true);
            }}
            style={{
              backgroundColor: colors.primary,
              borderRadius: 10,
              paddingVertical: 14,
              paddingHorizontal: 16,
              alignItems: "center",
              marginBottom: 12,
            }}
          >
            <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 14 }}>
              {tx("+ Open Feed Form", "+ Naya Feed Form Kholein")}
            </Text>
          </TouchableOpacity>

          {/* Feed: flock Day 1 → upward (same daily records admin sees) */}
          <FeedTableCard
            feedLog={feedLogFlockAsc}
            totalDayAll={feedLogFlockAsc.reduce((a, f) => a + (f.feedDay || 0), 0)}
            totalNightAll={feedLogFlockAsc.reduce((a, f) => a + (f.feedNight || 0), 0)}
            total24hAll={feedLogFlockAsc.reduce((a, f) => a + (f.usedBags || 0), 0)}
            currentFeedStock={kpiFeedStock}
            onExportPDF={handleExportFeedPDF}
            onOpenEdit={handleOpenEditFeed}
            onDeleteRow={handleDeleteFeedRow}
          />
        </View>
      )}

      {/* ========================================================================= */}
      {/* SECTION 2: CHOOZA CALCULATION */}
      {/* ========================================================================= */}
      {activeTab === "chooza" && (
        <View style={styles.portionWrapper}>
          {/* Chooza form opens as a pop-up; table below stays on screen.
              MortalityReasonModal stays a sibling Modal at screen level
              (not nested inside this FormModal) so it can present over it. */}
          <TouchableOpacity
            onPress={() => {
              setShowChoozaForm(true);
              setShowChoozaFormModal(true);
            }}
            style={{
              backgroundColor: colors.primary,
              borderRadius: 10,
              paddingVertical: 14,
              paddingHorizontal: 16,
              alignItems: "center",
              marginBottom: 12,
            }}
          >
            <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 14 }}>
              {tx("+ Open Chooza Form", "+ Naya Chooza Form Kholein")}
            </Text>
          </TouchableOpacity>

          {/* Chooza: flock Day 1 → upward (same daily records admin sees) */}
          <ChoozaTableCard
            choozaLog={choozaLogFlockAsc}
            totalMortDayAll={choozaLogFlockAsc.reduce((a, c) => a + (c.mortDay || 0), 0)}
            totalMortNightAll={choozaLogFlockAsc.reduce((a, c) => a + (c.mortNight || 0), 0)}
            totalMort24hAll={choozaLogFlockAsc.reduce((a, c) => a + (c.totalMort24h || 0), 0)}
            currentLiveBirds={syncedLiveBirds}
            initialPlaced={initialPlaced}
            onExportPDF={handleExportChoozaPDF}
            onOpenEdit={handleOpenEditChooza}
            onDeleteRow={handleDeleteChoozaRow}
          />
        </View>
      )}

      {/* ========================================================================= */}
      {/* SECTION 3: DOCTOR & MEDICINE (2 DISTINCT ACTION BUTTONS) */}
      {/* ========================================================================= */}
      {/* 5. SECTION 3: DOCTOR & MEDICINE */}
      {activeTab === "doctor" && (
        <DoctorSection
          doctorsList={doctorsList}
          medicalList={medicalList}
          searchQuery={searchDiseaseQuery}
          onChangeSearchQuery={setSearchDiseaseQuery}
          onOpenAddDoctor={() => setShowAddDoctorModal(true)}
          onOpenAddMedicine={() => setShowAddMedicineModal(true)}
          onCallDoctor={handleCallDoctor}
          onOpenEditDoctor={handleOpenEditDoctor}
          onDeleteDoctor={handleDeleteDoctorContact}
          onExportMedicalPDF={handleExportMedicalPDF}
          onOpenEditMedicine={handleOpenEditMedicine}
          onDeleteMedicine={handleDeleteDoctorRow}
        />
      )}
        </>
      )}

      {/* ========================================================================= */}
      {/* POP-UP: FEED CALCULATION FORM */}
      {/* ========================================================================= */}
      <FormModal
        visible={showFeedFormModal}
        title={tx("Feed Calculation Form", "Feed Hisab Form")}
        onClose={() => setShowFeedFormModal(false)}
      >
        {/* Feed Form Card */}
        <FeedFormCard
          showForm={showFeedForm}
          onToggleForm={() => setShowFeedFormModal(false)}
          dateISO={feedDateISO}
          dateFormatted={feedDate}
          onSelectDate={(iso, formatted) => {
            setFeedDateISO(iso);
            setFeedDate(formatted);
            // Same day as header: prefer placement; else last entry gap
            setFeedDay(
              calculateFlockDay(iso, placementDateISO, feedLog[0] || null),
            );
          }}
          day={feedDay}
          onChangeDay={setFeedDay}
          timeStartISO={feedTimeStartISO}
          timeEndISO={feedTimeEndISO}
          timeStart12={feedTimeStart}
          timeEnd12={feedTimeEnd}
          onSelectTimes={(s24, e24, s12, e12) => {
            setFeedTimeStartISO(s24);
            setFeedTimeEndISO(e24);
            setFeedTimeStart(s12);
            setFeedTimeEnd(e12);
          }}
          sfOpen={feedSfOpen}
          onChangeSfOpen={setFeedSfOpen}
          lastClosingStock={kpiFeedStock}
          inOutType={feedInOutType}
          onChangeInOutType={setFeedInOutType}
          inOutBags={feedInOutBags}
          onChangeInOutBags={setFeedInOutBags}
          inOutBrand={feedInOutBrand}
          onChangeInOutBrand={setFeedInOutBrand}
          brandsList={feedBrandsList}
          showBrandDropdown={showFeedBrandDropdown}
          onToggleBrandDropdown={setShowFeedBrandDropdown}
          isCustomBrandInput={isCustomBrandInput}
          onSetCustomBrandInput={setIsCustomBrandInput}
          dayUsed={feedDayUsed}
          onChangeDayUsed={setFeedDayUsed}
          nightUsed={feedNightUsed}
          onChangeNightUsed={setFeedNightUsed}
          num24hUsed={numFeed24hUsed}
          numTotalCumulative={numTotalFeedCumulative}
          numSfClose={numFeedSfClose}
          onSaveCalculation={handleSaveFeedCalculationFromModal}
        />
      </FormModal>

      {/* ========================================================================= */}
      {/* POP-UP: CHOOZA CALCULATION FORM */}
      {/* ========================================================================= */}
      <FormModal
        visible={showChoozaFormModal}
        title={tx("Chooza & Mortality Calculation Form", "Chooza Aur Amwaat Ka Form")}
        onClose={() => setShowChoozaFormModal(false)}
      >
        {/* Chooza Form Card */}
        <ChoozaFormCard
          showForm={showChoozaForm}
          onToggleForm={() => setShowChoozaFormModal(false)}
          dateISO={choozaDateISO}
          dateFormatted={choozaDate}
          onSelectDate={(iso, formatted) => {
            setChoozaDateISO(iso);
            setChoozaDate(formatted);
            setChoozaDay(
              calculateFlockDay(iso, placementDateISO, choozaLog[0] || null),
            );
          }}
          day={choozaDay}
          onChangeDay={setChoozaDay}
          timeStartISO={choozaTimeStartISO}
          timeEndISO={choozaTimeEndISO}
          timeStart12={choozaTimeStart}
          timeEnd12={choozaTimeEnd}
          onSelectTimes={(s24, e24, s12, e12) => {
            setChoozaTimeStartISO(s24);
            setChoozaTimeEndISO(e24);
            setChoozaTimeStart(s12);
            setChoozaTimeEnd(e12);
          }}
          startingBirds={`${syncedLiveBirds}`}
          onChangeStartingBirds={setChoozaStartingBirds}
          lastSurvivingBirds={syncedLiveBirds}
          culls={choozaCulls}
          onChangeCulls={setChoozaCulls}
          mortDay={choozaMortDay}
          onChangeMortDay={setChoozaMortDay}
          mortNight={choozaMortNight}
          onChangeMortNight={setChoozaMortNight}
          deathReason={choozaDeathReason}
          onOpenReasonModal={() => setShowReasonDropdown(true)}
          isCustomReason={isCustomReason}
          customReasonNote={customReasonNote}
          onChangeCustomReasonNote={(txt) => {
            setCustomReasonNote(txt);
            setChoozaDeathReason(txt);
          }}
          numMort24h={numChoozaMort24h}
          numMortDay={numChoozaMortDay}
          numMortNight={numChoozaMortNight}
          numTotalMortCumulative={numTotalMortCumulative}
          numSurviving={numChoozaSurviving}
          onSaveCalculation={handleSaveChoozaCalculationFromModal}
        />
      </FormModal>

      {/* ========================================================================= */}
      {/* MODAL 1: ADD DOCTOR INFORMATION */}
      {/* ========================================================================= */}
      <AddDoctorModal
        visible={showAddDoctorModal}
        onClose={() => setShowAddDoctorModal(false)}
        onSave={handleSaveDoctorContact}
        name={newDocName}
        onChangeName={setNewDocName}
        phone={newDocPhone}
        onChangePhone={setNewDocPhone}
        specialization={newDocSpec}
        onChangeSpecialization={setNewDocSpec}
        availableHours={newDocHours}
        onChangeAvailableHours={setNewDocHours}
      />

      {/* ========================================================================= */}
      {/* MODAL 2: ADD MEDICINE ABOUT CHOOZA */}
      {/* ========================================================================= */}
      <AddMedicineModal
        visible={showAddMedicineModal}
        onClose={() => setShowAddMedicineModal(false)}
        onSave={handleSaveMedicineGuide}
        disease={newMedDisease}
        onChangeDisease={setNewMedDisease}
        solution={newMedSolution}
        onChangeSolution={setNewMedSolution}
        dosage={newMedDosage}
        onChangeDosage={setNewMedDosage}
        doctorName={newMedDoctorName}
        onChangeDoctorName={setNewMedDoctorName}
        doctorPhone={newMedDoctorPhone}
        onChangeDoctorPhone={setNewMedDoctorPhone}
        cost={newMedCost}
        onChangeCost={setNewMedCost}
      />

      {/* ========================================================================= */}
      {/* MODAL: MORTALITY REASON DROPDOWN MODAL */}
      {/* ========================================================================= */}
      <MortalityReasonModal
        visible={showReasonDropdown}
        onClose={() => setShowReasonDropdown(false)}
        selectedReason={choozaDeathReason}
        isCustomReason={isCustomReason}
        customReasonNote={customReasonNote}
        onSelectReason={(reason, isCustom) => {
          setIsCustomReason(isCustom);
          setChoozaDeathReason(reason);
        }}
      />

      {/* ========================================================================= */}
      {/* 4. UNIVERSAL DELETE CONFIRMATION MODAL (100% RELIABLE ON WEB & MOBILE) */}
      {/* ========================================================================= */}
      <DeleteConfirmModal
        visible={!!deleteTarget}
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirmDelete={handleExecuteDelete}
      />

      {/* ========================================================================= */}
      {/* MODAL: EDIT FEED ENTRY */}
      {/* ========================================================================= */}
      <EditFeedModal
        visible={!!editFeedTarget}
        target={editFeedTarget}
        onClose={() => setEditFeedTarget(null)}
        onUpdate={handleUpdateFeedRow}
        date={editFeedDate}
        dateISO={editFeedDateISO}
        day={editFeedDay}
        sfOpen={editFeedSfOpen}
        dayUsed={editFeedDayUsed}
        nightUsed={editFeedNightUsed}
        receivedBags={editFeedReceivedBags}
        receivedBrand={editFeedReceivedBrand}
        remarks={editFeedRemarks}
        showBrandDropdown={showEditFeedBrandDropdown}
        brandsList={feedBrandsList}
        onChangeDate={(iso, formatted) => {
          setEditFeedDateISO(iso);
          setEditFeedDate(formatted);
          setEditFeedDay(calculateFlockDay(iso, placementDateISO, feedLog[0] || null));
        }}
        onChangeDay={setEditFeedDay}
        onChangeSfOpen={setEditFeedSfOpen}
        onChangeDayUsed={setEditFeedDayUsed}
        onChangeNightUsed={setEditFeedNightUsed}
        onChangeReceivedBags={setEditFeedReceivedBags}
        onChangeReceivedBrand={setEditFeedReceivedBrand}
        onChangeRemarks={setEditFeedRemarks}
        onToggleBrandDropdown={() => setShowEditFeedBrandDropdown(!showEditFeedBrandDropdown)}
        onSelectBrand={(brand) => {
          setEditFeedReceivedBrand(brand);
          setShowEditFeedBrandDropdown(false);
        }}
      />

      {/* ========================================================================= */}
      {/* MODAL: EDIT CHOOZA ENTRY */}
      {/* ========================================================================= */}
      <EditChoozaModal
        visible={!!editChoozaTarget}
        target={editChoozaTarget}
        onClose={() => setEditChoozaTarget(null)}
        onUpdate={handleUpdateChoozaRow}
        date={editChoozaDate}
        dateISO={editChoozaDateISO}
        day={editChoozaDay}
        placed={editChoozaPlaced}
        mortDay={editChoozaMortDay}
        mortNight={editChoozaMortNight}
        culls={editChoozaCulls}
        reason={editChoozaReason}
        showReasonList={showEditReasonList}
        onChangeDate={(iso, formatted) => {
          setEditChoozaDateISO(iso);
          setEditChoozaDate(formatted);
          setEditChoozaDay(calculateFlockDay(iso, placementDateISO, choozaLog[0] || null));
        }}
        onChangeDay={setEditChoozaDay}
        onChangePlaced={setEditChoozaPlaced}
        onChangeMortDay={setEditChoozaMortDay}
        onChangeMortNight={setEditChoozaMortNight}
        onChangeCulls={setEditChoozaCulls}
        onChangeReason={setEditChoozaReason}
        onToggleReasonList={() => setShowEditReasonList(!showEditReasonList)}
      />

      {/* ========================================================================= */}
      {/* MODAL: EDIT DOCTOR CONTACT */}
      {/* ========================================================================= */}
      <EditDoctorModal
        visible={!!editDoctorTarget}
        target={editDoctorTarget}
        onClose={() => setEditDoctorTarget(null)}
        onUpdate={handleUpdateDoctorContact}
        name={editDocName}
        onChangeName={setEditDocName}
        phone={editDocPhone}
        onChangePhone={setEditDocPhone}
        specialization={editDocSpec}
        onChangeSpecialization={setEditDocSpec}
        availableHours={editDocHours}
        onChangeAvailableHours={setEditDocHours}
      />

      {/* ========================================================================= */}
      {/* MODAL: EDIT MEDICINE GUIDE */}
      {/* ========================================================================= */}
      <EditMedicineModal
        visible={!!editMedicineTarget}
        target={editMedicineTarget}
        onClose={() => setEditMedicineTarget(null)}
        onUpdate={handleUpdateMedicineGuide}
        disease={editMedDisease}
        onChangeDisease={setEditMedDisease}
        solution={editMedSolution}
        onChangeSolution={setEditMedSolution}
        dosage={editMedDosage}
        onChangeDosage={setEditMedDosage}
        doctorName={editMedDoctorName}
        onChangeDoctorName={setEditMedDoctorName}
        doctorPhone={editMedDoctorPhone}
        onChangeDoctorPhone={setEditMedDoctorPhone}
      />
    </ScrollView>
  );
}


