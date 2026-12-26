// =========================================================================
// TYPES (MATCHING THE PHYSICAL NOTEBOOK REGISTER)
// =========================================================================

export interface DailyRegisterRow {
  id: string;
  date: string;            // DATE: e.g. "23-Nov-2026" / "18-May-25"
  day: number;             // DAY: e.g. 28
  sfOpen: number;          // SF OPEN (Baqi Bachi Feed Shuru Mein)
  feedDay: number;         // Used Feed - DAY (Bags)
  feedNight: number;       // Used Feed - NIGHT (Bags)
  feed24h: number;         // 24 Hours Feed (Day + Night)
  totalFeed: number;       // Total Feed (Cumulative)
  sfClose: number;         // SF CLOSE (Baqi Bachi Feed Aakhir Mein)
  feedRemarks: string;     // Feed In / Out (e.g. "+100 Chenab Grower" or "-75 bags out")
  birdsOpen: number;       // T. BIRD (Total Shuru Birds)
  mortDay: number;         // Mortality - DAY (Din Amwaat)
  mortNight: number;       // Mortality - NIGHT (Raat Amwaat)
  mort24h: number;         // 24 Hours Mortality Total
  totalMort: number;       // Total Mortality (Cumulative)
  birdsClose: number;      // S. BIRD (Surviving / Baqi Zinda Chooza)
  culls: string | number;     // Culls / discards (Kaat)
  catchingKg?: number;     // Catching Weight (kg)
  catchingAvgKg?: number;  // Catching Avg Weight (kg)
  catchingBirds?: number;  // Catching Chooza Sold
  notes?: string;          // Extra Notes / Death Reason
}

export interface FeedEntry {
  id: string;
  date: string;
  dayNumber: number;
  timeRange: string;
  targetFlock: string;
  sfOpen: number;
  receivedBags: number;
  receivedBrand?: string;
  feedDay: number;
  feedNight: number;
  usedBags: number;
  remainingBags: number;
  remarks?: string;
  transferredOutBags?: number;
  batchId?: string;
  shedId?: string;
  isLocked?: boolean;
  feedDayLockedAt?: string | null;
  feedNightLockedAt?: string | null;
  choozaLockedAt?: string | null;
}

export interface ChoozaEntry {
  id: string;
  date: string;
  dayNumber: number;
  timeRange: string;
  chicksPlaced: number;
  mortDay: number;
  mortNight: number;
  totalMort24h: number;
  culls?: string | number;
  deathReason: string;
  remainingBirds: number;
  liftedBirds?: number;
  batchId?: string;
  shedId?: string;
  isLocked?: boolean;
  choozaLockedAt?: string | null;
  feedDayLockedAt?: string | null;
  feedNightLockedAt?: string | null;
}

/**
 * Backend flock summary from GET /api/sheds/:id (activeBatch), computed
 * server-side with the shared summarizeFlock / summarizeShedFeed
 * formulas. This — not the last stored local row — is the KPI source.
 */
export interface BackendFlockSummary {
  batchId: string;
  liveBirds: number | null;
  feedRemainingBags: number | null;
  cumulativeMortality: number | null;
  feedUsedBags: number | null;
}

export interface DoctorContactItem {
  id: string;
  name: string;
  phone: string;
  specialization: string;
  availableHours: string;
}

export interface MedicalGuideItem {
  id: string;
  diseaseName: string;
  doctorName: string;
  doctorPhone: string;
  medicineSolution: string;
  instructions: string;
  cost?: number;
}

export interface MortalityReasonItem {
  en: string;
  ur: string;
  icon: string;
}

export interface DeleteTarget {
  id: string;
  type: "feed" | "chooza" | "doctor" | "doctor_contact" | "expense";
  title: string;
  subtitle: string;
}

// Re-export or interface for Feed Brand
export interface FeedBrandItem {
  id: string;
  name: string;
  category?: string;
  bagWeightKg?: number;
}

// -------------------------------------------------------------------------
// COMPONENT PROPS
// -------------------------------------------------------------------------

export interface TodayHeaderKpiProps {
  isShed1: boolean;
  currentShedName: string;
  feedLog: FeedEntry[];
  choozaLog: ChoozaEntry[];
  currentFeedStock: number;
  currentLiveBirds: number;
  doctorsList: DoctorContactItem[];
  onCallDoctor: (phone: string, name: string) => void;
  flockBreed?: string;
  flockDay?: number;
  initialPlaced?: number;
}

export interface SectionTabSwitcherProps {
  activeTab: "feed" | "chooza" | "doctor";
  onSelectTab: (tab: "feed" | "chooza" | "doctor") => void;
}

export interface TimeRangeSelectorProps {
  start24: string;
  end24: string;
  start12: string;
  end12: string;
  onSelectTimes: (s24: string, e24: string, s12: string, e12: string) => void;
}

export interface FeedFormCardProps {
  showForm: boolean;
  onToggleForm: () => void;
  dateISO: string;
  dateFormatted: string;
  onSelectDate: (iso: string, formatted: string) => void;
  day: string;
  onChangeDay: (day: string) => void;
  timeStartISO: string;
  timeEndISO: string;
  timeStart12: string;
  timeEnd12: string;
  onSelectTimes: (s24: string, e24: string, s12: string, e12: string) => void;
  sfOpen: string;
  onChangeSfOpen: (val: string) => void;
  lastClosingStock?: number;
  inOutType: "NONE" | "IN" | "OUT";
  onChangeInOutType: (type: "NONE" | "IN" | "OUT") => void;
  inOutBags: string;
  onChangeInOutBags: (val: string) => void;
  inOutBrand: string;
  onChangeInOutBrand: (val: string) => void;
  brandsList: FeedBrandItem[];
  showBrandDropdown: boolean;
  onToggleBrandDropdown: (show: boolean) => void;
  isCustomBrandInput: boolean;
  onSetCustomBrandInput: (val: boolean) => void;
  dayUsed: string;
  onChangeDayUsed: (val: string) => void;
  nightUsed: string;
  onChangeNightUsed: (val: string) => void;
  num24hUsed: number;
  numTotalCumulative: number;
  numSfClose: number;
  onSaveCalculation: () => void;
}

export interface FeedTableCardProps {
  feedLog: FeedEntry[];
  totalDayAll: number;
  totalNightAll: number;
  total24hAll: number;
  currentFeedStock: number;
  onExportPDF: () => void;
  onOpenEdit: (row: FeedEntry) => void;
  onDeleteRow: (row: FeedEntry) => void;
}

export interface ChoozaFormCardProps {
  showForm: boolean;
  onToggleForm: () => void;
  dateISO: string;
  dateFormatted: string;
  onSelectDate: (iso: string, formatted: string) => void;
  day: string;
  onChangeDay: (day: string) => void;
  timeStartISO: string;
  timeEndISO: string;
  timeStart12: string;
  timeEnd12: string;
  onSelectTimes: (s24: string, e24: string, s12: string, e12: string) => void;
  startingBirds: string;
  onChangeStartingBirds: (val: string) => void;
  lastSurvivingBirds?: number;
  culls: string;
  onChangeCulls: (val: string) => void;
  mortDay: string;
  onChangeMortDay: (val: string) => void;
  mortNight: string;
  onChangeMortNight: (val: string) => void;
  deathReason: string;
  onOpenReasonModal: () => void;
  isCustomReason: boolean;
  customReasonNote: string;
  onChangeCustomReasonNote: (val: string) => void;
  numMort24h: number;
  numMortDay: number;
  numMortNight: number;
  numTotalMortCumulative: number;
  numSurviving: number;
  onSaveCalculation: () => void;
}

export interface ChoozaTableCardProps {
  choozaLog: ChoozaEntry[];
  totalMortDayAll: number;
  totalMortNightAll: number;
  totalMort24hAll: number;
  currentLiveBirds: number;
  /** Flock chicks placed (batch), not day-starting birds */
  initialPlaced?: number;
  onExportPDF: () => void;
  onOpenEdit: (row: ChoozaEntry) => void;
  onDeleteRow: (row: ChoozaEntry) => void;
}

export interface DoctorSectionProps {
  doctorsList: DoctorContactItem[];
  medicalList: MedicalGuideItem[];
  searchQuery: string;
  onChangeSearchQuery: (query: string) => void;
  onOpenAddDoctor: () => void;
  onOpenAddMedicine: () => void;
  onCallDoctor: (phone: string, name: string) => void;
  onOpenEditDoctor: (doc: DoctorContactItem) => void;
  onDeleteDoctor: (doc: DoctorContactItem) => void;
  onExportMedicalPDF: () => void;
  onOpenEditMedicine: (med: MedicalGuideItem) => void;
  onDeleteMedicine: (med: MedicalGuideItem) => void;
}

export const MORTALITY_REASONS: MortalityReasonItem[] = [
  { en: "Normal", ur: "Normal", icon: "checkmark-circle-outline" },
  { en: "Heat Stress", ur: "Garmi Ka Tanav", icon: "flame-outline" },
  { en: "Weakness / Cull", ur: "Kamzori", icon: "fitness-outline" },
  { en: "Respiratory / CRD", ur: "Saans Ka Masla / Kharr Kharr", icon: "pulse-outline" },
  { en: "White Diarrhea / E.Coli", ur: "Safaid Pikhana / E.Coli", icon: "water-outline" },
  { en: "Enteritis / Indigestion", ur: "Pet Kharab / Badhazmi", icon: "restaurant-outline" },
  { en: "Coccidiosis / Blood", ur: "Khoon Aana / Coccidiosis", icon: "alert-circle-outline" },
  { en: "Injury / Leg Issue", ur: "Zakhmi / Lame", icon: "bandage-outline" },
  { en: "Other / Custom", ur: "Koi Aur Wajah", icon: "create-outline" },
];

// Initial Sample Data matching actual farm history from notebook registers (Photo 1 & 5)
export const INITIAL_REGISTER_ROWS: DailyRegisterRow[] = [];

// Initial Sample Data matching actual farm history from notebook registers
export const INITIAL_FEED_LOG: FeedEntry[] = [];

export const INITIAL_CHOOZA_LOG: ChoozaEntry[] = [];

export const INITIAL_DOCTORS: DoctorContactItem[] = [];

export const INITIAL_MEDICAL_GUIDE: MedicalGuideItem[] = [];
