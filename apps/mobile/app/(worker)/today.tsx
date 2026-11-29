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
import { API_BASE_URL } from "../../src/api/client";
import { showToast } from "../../src/store/useToastStore";
import { useTranslation } from "react-i18next";
import {
  getFeedBrands,
  DEFAULT_FEED_BRANDS,
  FeedBrandItem,
} from "../../src/services/feedBrandService";
import { styles } from "./styles/todayStyles";

import {
  DailyRegisterRow,
  FeedEntry,
  ChoozaEntry,
  DoctorContactItem,
  MedicalGuideItem,
  DeleteTarget,
  MORTALITY_REASONS,
  INITIAL_REGISTER_ROWS,
  INITIAL_FEED_LOG,
  INITIAL_CHOOZA_LOG,
  INITIAL_DOCTORS,
  INITIAL_MEDICAL_GUIDE,
  getTodayISO,
  calculateFlockDay,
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
  INITIAL_DOCTORS,
  INITIAL_MEDICAL_GUIDE,
  getTodayISO,
  calculateFlockDay,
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
  const rawShed = user?.assignedShedId;
  const assignedShedId =
    (typeof rawShed === "object" && rawShed ? (rawShed.id || rawShed._id) : null) ||
    (typeof rawShed === "string" ? rawShed : null) ||
    (typeof user?.shed === "string" ? user?.shed : user?.shed?.id) ||
    (user?.username === "worker2" || user?.name?.toLowerCase().includes("ahmed two") ? "shed_002" : "shed_001");

  const isShed1 =
    assignedShedId === "shed_001" ||
    assignedShedId === "1" ||
    user?.username === "worker1" ||
    user?.name?.toLowerCase().includes("bashir");

  const currentShedName =
    user?.shed?.name ||
    (assignedShedId === "shed_002" ? "Shed 2" : "Shed 1");

  // 3 Distinct Section Tabs: Feed, Chooza, Doctor
  const [activeTab, setActiveTab] = useState<"feed" | "chooza" | "doctor">("feed");
  const [refreshing, setRefreshing] = useState(false);

  // -------------------------------------------------------------------------
  // 1. DATA STATE & SEED RECORDS
  // -------------------------------------------------------------------------
  // Default state: Shed 1 has active Cobb 500 flock. Other sheds (Shed 2) are empty by default unless records exist.
  const [feedLog, setFeedLog] = useState<FeedEntry[]>(isShed1 ? INITIAL_FEED_LOG : []);
  const [choozaLog, setChoozaLog] = useState<ChoozaEntry[]>(isShed1 ? INITIAL_CHOOZA_LOG : []);
  const [doctorsList, setDoctorsList] = useState<DoctorContactItem[]>(INITIAL_DOCTORS);
  const [medicalList, setMedicalList] = useState<MedicalGuideItem[]>(INITIAL_MEDICAL_GUIDE);

  const handleSelectActiveTab = (tab: "feed" | "chooza" | "doctor") => {
    setActiveTab(tab);
    AsyncStorage.setItem(`@broiler_farm_today_active_tab_${assignedShedId}`, tab).catch(() => {});
  };

  // Search in Doctor/Medicine Directory
  const [searchDiseaseQuery, setSearchDiseaseQuery] = useState("");

  // -------------------------------------------------------------------------
  // 2. STATE HOOKS (FEED & CHOOZA)
  // -------------------------------------------------------------------------
  const feedState = useFeedState({ isShed1, assignedShedId, feedLog });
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

  const choozaState = useChoozaState({ isShed1, choozaLog });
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
  });
  const {
    saveAndPersistFeedLog,
    saveAndPersistChoozaLog,
    saveAndPersistDoctorsList,
    saveAndPersistMedicalList,
    loadPersistedFarmRecords,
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
  const [newMedDoctorName, setNewMedDoctorName] = useState("Dr. Ahsan");
  const [newMedDoctorPhone, setNewMedDoctorPhone] = useState("0300-5551234");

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
    editChoozaEs,
    setEditChoozaEs,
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
  // PRINTABLE PROFESSIONAL PDF GENERATORS
  // -------------------------------------------------------------------------
  const handleExportFeedPDF = () => {
    const fullHtml = exportFeedPdfHtml(
      feedLog,
      user,
      totalFeedDayAll,
      totalFeedNightAll,
      totalFeed24hAll,
      currentFeedStock
    );

    if (Platform.OS === "web") {
      const printWin = window.open("", "_blank");
      if (printWin) {
        printWin.document.write(fullHtml);
        printWin.document.close();
        printWin.focus();
        setTimeout(() => printWin.print(), 300);
      }
      showToast({
        type: "info",
        title: tx("PDF Ready", "PDF Report Tayyar Hai"),
        message: tx("Feed Calculation landscape PDF generated.", "Feed Calculation PDF print view tayyar hai."),
      });
    } else {
      Alert.alert(
        tx("Feed PDF Ready!", "Feed PDF Report Tayyar Hai!"),
        tx("Feed Calculation report is ready to print/download.", "Feed calculation report print aur download ke liye ready hai.")
      );
    }
  };

  const handleExportChoozaPDF = () => {
    const fullHtml = exportChoozaPdfHtml(
      choozaLog,
      user,
      totalChoozaMortDayAll,
      totalChoozaMortNightAll,
      totalChoozaMort24hAll,
      currentLiveBirds
    );

    if (Platform.OS === "web") {
      const printWin = window.open("", "_blank");
      if (printWin) {
        printWin.document.write(fullHtml);
        printWin.document.close();
        printWin.focus();
        setTimeout(() => printWin.print(), 300);
      }
      showToast({
        type: "info",
        title: tx("PDF Ready", "PDF Report Tayyar Hai"),
        message: tx("Chooza Calculation landscape PDF generated.", "Chooza Calculation PDF print view tayyar hai."),
      });
    } else {
      Alert.alert(
        tx("Chooza PDF Ready!", "Chooza PDF Report Tayyar Hai!"),
        tx("Chooza Calculation report is ready to print/download.", "Chooza calculation report print aur download ke liye ready hai.")
      );
    }
  };

  const handleExportMedicalPDF = () => {
    const fullHtml = exportMedicalPdfHtml(doctorsList, medicalList, user);

    if (Platform.OS === "web") {
      const printWin = window.open("", "_blank");
      if (printWin) {
        printWin.document.write(fullHtml);
        printWin.document.close();
        printWin.focus();
        setTimeout(() => printWin.print(), 300);
      }
      showToast({
        type: "info",
        title: tx("PDF Ready", "PDF Report Tayyar Hai"),
        message: tx("Doctor & Medicine PDF generated.", "Doctor & Medicine PDF print view tayyar hai."),
      });
    } else {
      Alert.alert(
        tx("Medical PDF Ready!", "Tibbi PDF Report Tayyar Hai!"),
        tx("Doctor & Medicine Directory report is ready.", "Doctor & Tibbi Directory report print aur download ke liye ready hai.")
      );
    }
  };

  const filteredMedicalList = medicalList.filter(
    (item) =>
      item.diseaseName.toLowerCase().includes(searchDiseaseQuery.toLowerCase()) ||
      item.medicineSolution.toLowerCase().includes(searchDiseaseQuery.toLowerCase()) ||
      item.doctorName.toLowerCase().includes(searchDiseaseQuery.toLowerCase())
  );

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
      {/* 1. TOP HEADER & STATS KPI BAR */}
      <TodayHeaderKpi
        isShed1={isShed1}
        currentShedName={currentShedName}
        feedLog={feedLog}
        choozaLog={choozaLog}
        currentFeedStock={currentFeedStock}
        currentLiveBirds={currentLiveBirds}
        doctorsList={doctorsList}
        onCallDoctor={handleCallDoctor}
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
          {/* Feed Form Card */}
          <FeedFormCard
            showForm={showFeedForm}
            onToggleForm={() => setShowFeedForm(!showFeedForm)}
            dateISO={feedDateISO}
            dateFormatted={feedDate}
            onSelectDate={(iso, formatted) => {
              setFeedDateISO(iso);
              setFeedDate(formatted);
              setFeedDay(calculateFlockDay(iso));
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
            lastClosingStock={feedLog[0]?.remainingBags}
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
            onSaveCalculation={handleSaveFeedCalculation}
          />

          {/* Feed Ledger Table */}
          <FeedTableCard
            feedLog={feedLog}
            totalDayAll={totalFeedDayAll}
            totalNightAll={totalFeedNightAll}
            total24hAll={totalFeed24hAll}
            currentFeedStock={currentFeedStock}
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
          {/* Chooza Form Card */}
          <ChoozaFormCard
            showForm={showChoozaForm}
            onToggleForm={() => setShowChoozaForm(!showChoozaForm)}
            dateISO={choozaDateISO}
            dateFormatted={choozaDate}
            onSelectDate={(iso, formatted) => {
              setChoozaDateISO(iso);
              setChoozaDate(formatted);
              setChoozaDay(calculateFlockDay(iso));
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
            startingBirds={choozaStartingBirds}
            onChangeStartingBirds={setChoozaStartingBirds}
            lastSurvivingBirds={choozaLog[0]?.remainingBirds}
            es={choozaEs}
            onChangeEs={setChoozaEs}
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
            onSaveCalculation={handleSaveChoozaCalculation}
          />

          {/* Chooza Table Toolbar & Scrollable Table */}
          <ChoozaTableCard
            choozaLog={choozaLog}
            totalMortDayAll={totalChoozaMortDayAll}
            totalMortNightAll={totalChoozaMortNightAll}
            totalMort24hAll={totalChoozaMort24hAll}
            currentLiveBirds={currentLiveBirds}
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
          setEditFeedDay(calculateFlockDay(iso));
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
        es={editChoozaEs}
        reason={editChoozaReason}
        showReasonList={showEditReasonList}
        onChangeDate={(iso, formatted) => {
          setEditChoozaDateISO(iso);
          setEditChoozaDate(formatted);
          setEditChoozaDay(calculateFlockDay(iso));
        }}
        onChangeDay={setEditChoozaDay}
        onChangePlaced={setEditChoozaPlaced}
        onChangeMortDay={setEditChoozaMortDay}
        onChangeMortNight={setEditChoozaMortNight}
        onChangeEs={setEditChoozaEs}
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


