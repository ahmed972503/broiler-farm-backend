// =========================================================================
// TYPES (MATCHING THE 16-COLUMN PHYSICAL NOTEBOOK REGISTER)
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
  es: string | number;     // 'E.S' (Kaat / Discards)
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
  es?: string | number;
  deathReason: string;
  remainingBirds: number;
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
  es: string;
  onChangeEs: (val: string) => void;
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
export const INITIAL_REGISTER_ROWS: DailyRegisterRow[] = [
  {
    id: "reg-28",
    date: "23-Nov-2026",
    day: 28,
    sfOpen: 305,
    feedDay: 25,
    feedNight: 24,
    feed24h: 49,
    totalFeed: 729,
    sfClose: 356,
    feedRemarks: "+100 Chenab Grower (IN)",
    birdsOpen: 19267,
    mortDay: 54,
    mortNight: 78,
    mort24h: 132,
    totalMort: 754,
    birdsClose: 19135,
    es: 8,
    notes: "Garmi Ka Tanav (Heat Stress)",
  },
  {
    id: "reg-27",
    date: "22-Nov-2026",
    day: 27,
    sfOpen: 151,
    feedDay: 23,
    feedNight: 23,
    feed24h: 46,
    totalFeed: 680,
    sfClose: 305,
    feedRemarks: "+200 bags Crystal Grower (IN)",
    birdsOpen: 19384,
    mortDay: 45,
    mortNight: 72,
    mort24h: 117,
    totalMort: 622,
    birdsClose: 19267,
    es: 25,
    notes: "Kamzori / Saans Ka Masla",
  },
  {
    id: "reg-26",
    date: "21-Nov-2026",
    day: 26,
    sfOpen: 196,
    feedDay: 22,
    feedNight: 23,
    feed24h: 45,
    totalFeed: 634,
    sfClose: 151,
    feedRemarks: "",
    birdsOpen: 19456,
    mortDay: 36,
    mortNight: 36,
    mort24h: 72,
    totalMort: 505,
    birdsClose: 19384,
    es: "-",
    notes: "Normal",
  },
  {
    id: "reg-25",
    date: "20-Nov-2026",
    day: 25,
    sfOpen: 238,
    feedDay: 20,
    feedNight: 22,
    feed24h: 42,
    totalFeed: 589,
    sfClose: 196,
    feedRemarks: "",
    birdsOpen: 19523,
    mortDay: 45,
    mortNight: 22,
    mort24h: 67,
    totalMort: 433,
    birdsClose: 19456,
    es: 36,
    notes: "Normal",
  },
  {
    id: "reg-24",
    date: "19-Nov-2026",
    day: 24,
    sfOpen: 277,
    feedDay: 19,
    feedNight: 20,
    feed24h: 39,
    totalFeed: 547,
    sfClose: 238,
    feedRemarks: "",
    birdsOpen: 19553,
    mortDay: 13,
    mortNight: 17,
    mort24h: 30,
    totalMort: 366,
    birdsClose: 19523,
    es: "-",
    notes: "Normal",
  },
  {
    id: "reg-23",
    date: "18-Nov-2026",
    day: 23,
    sfOpen: 315,
    feedDay: 19,
    feedNight: 19,
    feed24h: 38,
    totalFeed: 508,
    sfClose: 277,
    feedRemarks: "",
    birdsOpen: 19576,
    mortDay: 15,
    mortNight: 8,
    mort24h: 23,
    totalMort: 336,
    birdsClose: 19553,
    es: 5,
    notes: "Normal",
  },
];

// Initial Sample Data matching actual farm history from notebook registers
export const INITIAL_FEED_LOG: FeedEntry[] = [
  {
    id: "f-1",
    date: "23-Nov-2026",
    dayNumber: 28,
    timeRange: "08:00 AM - 08:00 PM",
    targetFlock: "Shed 1 (Cobb 500)",
    sfOpen: 305,
    receivedBags: 100,
    receivedBrand: "Chenab Grower",
    feedDay: 25,
    feedNight: 24,
    usedBags: 49,
    remainingBags: 356,
    remarks: "+100 Chenab Grower",
  },
  {
    id: "f-2",
    date: "22-Nov-2026",
    dayNumber: 27,
    timeRange: "08:00 AM - 08:00 PM",
    targetFlock: "Shed 1 (Cobb 500)",
    sfOpen: 151,
    receivedBags: 200,
    receivedBrand: "Crystal Grower",
    feedDay: 23,
    feedNight: 23,
    usedBags: 46,
    remainingBags: 305,
    remarks: "+200 Crystal Grower",
  },
  {
    id: "f-3",
    date: "21-Nov-2026",
    dayNumber: 26,
    timeRange: "08:00 AM - 08:00 PM",
    targetFlock: "Shed 1 (Cobb 500)",
    sfOpen: 196,
    receivedBags: 0,
    receivedBrand: "-",
    feedDay: 22,
    feedNight: 23,
    usedBags: 45,
    remainingBags: 151,
    remarks: "-",
  },
  {
    id: "f-4",
    date: "20-Nov-2026",
    dayNumber: 25,
    timeRange: "08:00 AM - 08:00 PM",
    targetFlock: "Shed 1 (Cobb 500)",
    sfOpen: 238,
    receivedBags: 0,
    receivedBrand: "-",
    feedDay: 20,
    feedNight: 22,
    usedBags: 42,
    remainingBags: 196,
    remarks: "-",
  },
];

export const INITIAL_CHOOZA_LOG: ChoozaEntry[] = [
  {
    id: "c-1",
    date: "23-Nov-2026",
    dayNumber: 28,
    timeRange: "08:00 AM - 08:00 PM",
    chicksPlaced: 19267,
    mortDay: 54,
    mortNight: 78,
    totalMort24h: 132,
    es: 8,
    deathReason: "Garmi Ka Tanav",
    remainingBirds: 19135,
  },
  {
    id: "c-2",
    date: "22-Nov-2026",
    dayNumber: 27,
    timeRange: "08:00 AM - 08:00 PM",
    chicksPlaced: 19384,
    mortDay: 45,
    mortNight: 72,
    totalMort24h: 117,
    es: 25,
    deathReason: "Kamzori / Saans Ka Masla",
    remainingBirds: 19267,
  },
  {
    id: "c-3",
    date: "21-Nov-2026",
    dayNumber: 26,
    timeRange: "08:00 AM - 08:00 PM",
    chicksPlaced: 19456,
    mortDay: 36,
    mortNight: 36,
    totalMort24h: 72,
    es: "-",
    deathReason: "Normal",
    remainingBirds: 19384,
  },
  {
    id: "c-4",
    date: "20-Nov-2026",
    dayNumber: 25,
    timeRange: "08:00 AM - 08:00 PM",
    chicksPlaced: 19523,
    mortDay: 45,
    mortNight: 22,
    totalMort24h: 67,
    es: 36,
    deathReason: "Normal",
    remainingBirds: 19456,
  },
];

export const INITIAL_DOCTORS: DoctorContactItem[] = [
  {
    id: "doc-1",
    name: "Dr. Ahsan",
    phone: "0300-5551234",
    specialization: "Poultry Specialist / Broiler Consultant",
    availableHours: "08:00 AM - 10:00 PM (Emergency 24/7)",
  },
  {
    id: "doc-2",
    name: "Dr. Tariq",
    phone: "0301-8884321",
    specialization: "Veterinary Doctor / Disease Diagnosis",
    availableHours: "09:00 AM - 06:00 PM",
  },
];

export const INITIAL_MEDICAL_GUIDE: MedicalGuideItem[] = [
  {
    id: "m-1",
    diseaseName: "CRD / Saans Ka Kharr Kharr",
    doctorName: "Dr. Ahsan (Poultry Specialist)",
    doctorPhone: "0300-5551234",
    medicineSolution: "Ventilin + Mucolator + Respifine + Tyloce",
    instructions: "Subah ke taza paani mein 200 Liters, 4 din musalsal chalayein.",
    cost: 4500,
  },
  {
    id: "m-2",
    diseaseName: "E.Coli / Safaid Pikhana",
    doctorName: "Dr. Tariq (Veterinary Consultant)",
    doctorPhone: "0301-8884321",
    medicineSolution: "Colistin Sulphate + Amoxycillin 20%",
    instructions: "Dopehar ke paani mein 1 gram per Liter, 3 din tak dein.",
    cost: 3200,
  },
  {
    id: "m-3",
    diseaseName: "Garmi Ka Tanav / Heat Stress",
    doctorName: "Dr. Ahsan (Poultry Specialist)",
    doctorPhone: "0300-5551234",
    medicineSolution: "Electrolytes + Vitamin C + Glucose (Sharbat)",
    instructions: "Subah 11:00 AM se Sham 05:00 PM thanday taza paani mein dein.",
    cost: 1800,
  },
  {
    id: "m-4",
    diseaseName: "Hazmay Ka Masla / Badhazmi",
    doctorName: "Dr. Tariq (Veterinary Consultant)",
    doctorPhone: "0301-8884321",
    medicineSolution: "Acidifier + Biozyme + Liver Tonic",
    instructions: "Sham ke paani mein 1ml per 2 Liter paani mein shamil karein.",
    cost: 2500,
  },
];
