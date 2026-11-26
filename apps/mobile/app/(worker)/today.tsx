import React, { useState } from "react";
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
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "../../src/theme";
import { useAuthStore } from "../../src/store/useAuthStore";
import { OfflineStore } from "../../src/db/offlineStore";
import { useSyncStore } from "../../src/store/useSyncStore";
import { API_BASE_URL } from "../../src/api/client";
import { showToast } from "../../src/store/useToastStore";
import { useTranslation } from "react-i18next";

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
  es: string | number;     // 'ع' (Kaat / Discards)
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
}

export const MORTALITY_REASONS = [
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

const INITIAL_MEDICAL_GUIDE: MedicalGuideItem[] = [
  {
    id: "m-1",
    diseaseName: "CRD / Saans Ka Kharr Kharr",
    doctorName: "Dr. Ahsan (Poultry Specialist)",
    doctorPhone: "0300-5551234",
    medicineSolution: "Ventilin + Mucolator + Respifine + Tyloce",
    instructions: "Subah ke taza paani mein 200 Liters, 4 din musalsal chalayein.",
  },
  {
    id: "m-2",
    diseaseName: "E.Coli / Safaid Pikhana",
    doctorName: "Dr. Tariq (Veterinary Consultant)",
    doctorPhone: "0301-8884321",
    medicineSolution: "Colistin Sulphate + Amoxycillin 20%",
    instructions: "Dopehar ke paani mein 1 gram per Liter, 3 din tak dein.",
  },
  {
    id: "m-3",
    diseaseName: "Garmi Ka Tanav / Heat Stress",
    doctorName: "Dr. Ahsan (Poultry Specialist)",
    doctorPhone: "0300-5551234",
    medicineSolution: "Electrolytes + Vitamin C + Glucose (Sharbat)",
    instructions: "Subah 11:00 AM se Sham 05:00 PM thanday taza paani mein dein.",
  },
  {
    id: "m-4",
    diseaseName: "Hazmay Ka Masla / Badhazmi",
    doctorName: "Dr. Tariq (Veterinary Consultant)",
    doctorPhone: "0301-8884321",
    medicineSolution: "Acidifier + Biozyme + Liver Tonic",
    instructions: "Sham ke paani mein 1ml per 2 Liter paani mein shamil karein.",
  },
];

// -------------------------------------------------------------------------
// DATE & TIME FORMATTING HELPERS
// -------------------------------------------------------------------------
function isoToFormattedDate(iso: string): string {
  if (!iso) return "23-Nov-2026";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mIndex = parseInt(parts[1], 10) - 1;
  const month = months[mIndex] || parts[1];
  return `${parts[2]}-${month}-${parts[0]}`;
}

function time24To12(time24: string): string {
  if (!time24) return "08:00 AM";
  const parts = time24.split(":");
  let h = parseInt(parts[0], 10);
  const m = parts[1] || "00";
  if (isNaN(h)) return time24;
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  h = h ? h : 12;
  const hStr = h < 10 ? `0${h}` : `${h}`;
  return `${hStr}:${m} ${ampm}`;
}

// -------------------------------------------------------------------------
// CALENDAR PICKER MODAL (PURE VISUAL TOUCH SELECTION - ZERO KEYBOARD INPUT)
// -------------------------------------------------------------------------
function CalendarPickerModal({
  visible,
  currentISO,
  onClose,
  onSelectDate,
}: {
  visible: boolean;
  currentISO: string;
  onClose: () => void;
  onSelectDate: (iso: string, formatted: string) => void;
}) {
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const parseISOParts = (iso: string) => {
    if (!iso) return { y: 2026, m: 10, d: 24 };
    const parts = iso.split("-").map(Number);
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      return {
        y: parts[0],
        m: Math.max(0, Math.min(11, parts[1] - 1)),
        d: Math.max(1, Math.min(31, parts[2])),
      };
    }
    return { y: 2026, m: 10, d: 24 };
  };

  const initial = parseISOParts(currentISO);
  const [viewYear, setViewYear] = useState(initial.y);
  const [viewMonth, setViewMonth] = useState(initial.m);
  const [tempSelectedISO, setTempSelectedISO] = useState(currentISO || "2026-11-24");

  // Keep state synchronized whenever modal opens
  React.useEffect(() => {
    if (visible && currentISO) {
      setTempSelectedISO(currentISO);
      const parsed = parseISOParts(currentISO);
      setViewYear(parsed.y);
      setViewMonth(parsed.m);
    }
  }, [visible, currentISO]);

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const weekDays = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((prev) => prev - 1);
    } else {
      setViewMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((prev) => prev + 1);
    } else {
      setViewMonth((prev) => prev + 1);
    }
  };

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayIndex = new Date(viewYear, viewMonth, 1).getDay();
  // Monday as index 0:
  const startOffset = (firstDayIndex + 6) % 7;

  // Day Selection: Selects date visually, updates preview, and enables confirmation
  const handleSelectDay = (cellISO: string) => {
    setTempSelectedISO(cellISO);
  };

  // Confirm Selection: Applies chosen date to form & closes modal
  const handleConfirmDate = (isoToApply?: string) => {
    const targetISO = isoToApply || tempSelectedISO || currentISO || "2026-11-24";
    const formatted = isoToFormattedDate(targetISO);
    onSelectDate(targetISO, formatted);
    onClose();
  };

  return (
    <Modal visible={visible} transparent={true} animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { maxWidth: 420, maxHeight: "92%" }]}>
          {/* Header */}
          <View style={[styles.modalHeader, { backgroundColor: "#065F46" }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="calendar" size={20} color="#FFFFFF" />
              <Text style={styles.modalTitle}>{tx("Select Date (Calendar)", "Tareekh Chunein (Calendar)")}</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              {...(Platform.OS === "web" ? ({ onClick: onClose, cursor: "pointer" } as any) : {})}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={{ maxHeight: 460 }}
            contentContainerStyle={{ padding: 14 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Selected Date Preview Banner */}
            <View style={styles.calendarSelectedBanner}>
              <Text style={styles.calendarSelectedLabel}>{tx("Selected Date:", "Muntakhab Shuda Tareekh:")}</Text>
              <Text style={styles.calendarSelectedValue}>
                {isoToFormattedDate(tempSelectedISO)}
              </Text>
            </View>

            {/* Month & Year Navigation */}
            <View style={styles.calendarMonthRow}>
              <TouchableOpacity
                onPress={handlePrevMonth}
                style={styles.calNavBtn}
                {...(Platform.OS === "web" ? ({ onClick: handlePrevMonth, cursor: "pointer" } as any) : {})}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="chevron-back" size={20} color="#0F172A" />
              </TouchableOpacity>
              <Text style={styles.calendarMonthTitle}>
                {monthNames[viewMonth]} {viewYear}
              </Text>
              <TouchableOpacity
                onPress={handleNextMonth}
                style={styles.calNavBtn}
                {...(Platform.OS === "web" ? ({ onClick: handleNextMonth, cursor: "pointer" } as any) : {})}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="chevron-forward" size={20} color="#0F172A" />
              </TouchableOpacity>
            </View>

            {/* Weekdays Header */}
            <View style={styles.calendarWeekRow}>
              {weekDays.map((wd) => (
                <View key={wd} style={styles.calWeekCell}>
                  <Text style={styles.calWeekText}>{wd}</Text>
                </View>
              ))}
            </View>

            {/* Days Grid - Instant Touch & Mouse Click Selection */}
            <View style={styles.calendarGrid}>
              {Array.from({ length: startOffset }).map((_, idx) => (
                <View key={`empty-${idx}`} style={styles.calDayCellEmpty} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const dayNum = idx + 1;
                const mStr = viewMonth + 1 < 10 ? `0${viewMonth + 1}` : `${viewMonth + 1}`;
                const dStr = dayNum < 10 ? `0${dayNum}` : `${dayNum}`;
                const cellISO = `${viewYear}-${mStr}-${dStr}`;
                const isSelected = cellISO === tempSelectedISO;

                return (
                  <Pressable
                    key={`day-${cellISO}`}
                    onPress={() => handleSelectDay(cellISO)}
                    {...(Platform.OS === "web" ? ({ onClick: () => handleSelectDay(cellISO) } as any) : {})}
                    style={({ pressed }) => [
                      styles.calDayCell,
                      isSelected && styles.calDayCellActive,
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text
                      style={[styles.calDayText, isSelected && styles.calDayTextActive]}
                    >
                      {dayNum}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Modal Action Buttons */}
            <View style={[styles.modalActionRow, { marginTop: 16 }]}>
              <TouchableOpacity
                onPress={onClose}
                {...(Platform.OS === "web" ? ({ onClick: onClose, cursor: "pointer" } as any) : {})}
                style={styles.modalCancelBtn}
              >
                <Text style={styles.modalCancelText}>{tx("Cancel", "Radd Karein")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleConfirmDate()}
                {...(Platform.OS === "web" ? ({ onClick: () => handleConfirmDate(), cursor: "pointer" } as any) : {})}
                style={styles.modalSaveBtnGreen}
              >
                <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={styles.modalSaveText}>{tx("Confirm Date", "Tareekh Tay Karein")}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// -------------------------------------------------------------------------
// TIME PICKER MODAL (PURE VISUAL TOUCH SELECTION - ZERO KEYBOARD INPUT)
// -------------------------------------------------------------------------
function TimePickerModal({
  visible,
  title,
  initialTime12,
  onClose,
  onSelectTime,
}: {
  visible: boolean;
  title: string;
  initialTime12: string;
  onClose: () => void;
  onSelectTime: (time12: string, time24: string) => void;
}) {
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const parseTime = (str: string) => {
    let hour = "08";
    let minute = "00";
    let ampm = "AM";
    if (str && str.includes(":") && (str.includes("AM") || str.includes("PM"))) {
      const parts = str.trim().split(" ");
      ampm = parts[1] || "AM";
      const hm = parts[0].split(":");
      hour = hm[0] || "08";
      minute = hm[1] || "00";
    }
    return { hour: parseInt(hour, 10) || 8, minute, ampm };
  };

  const parsed = parseTime(initialTime12);
  const [selectedHour, setSelectedHour] = useState(parsed.hour);
  const [selectedMinute, setSelectedMinute] = useState(parsed.minute);
  const [selectedAmPm, setSelectedAmPm] = useState(parsed.ampm);

  React.useEffect(() => {
    if (visible) {
      const p = parseTime(initialTime12);
      setSelectedHour(p.hour);
      setSelectedMinute(p.minute);
      setSelectedAmPm(p.ampm);
    }
  }, [visible, initialTime12]);

  const hStr = selectedHour < 10 ? `0${selectedHour}` : `${selectedHour}`;
  const currentTime12 = `${hStr}:${selectedMinute} ${selectedAmPm}`;

  const hoursList = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const minutesList = ["00", "15", "30", "45"];

  const quickTimes = [
    { label: tx("06:00 AM (Early Morning)", "06:00 AM (Subah Sadiq)"), h: 6, m: "00", ap: "AM" },
    { label: tx("08:00 AM (Morning)", "08:00 AM (Subah Entry)"), h: 8, m: "00", ap: "AM" },
    { label: tx("02:00 PM (Afternoon Shift)", "02:00 PM (Dopehar Shift)"), h: 2, m: "00", ap: "PM" },
    { label: tx("06:00 PM (Evening)", "06:00 PM (Sham Entry)"), h: 6, m: "00", ap: "PM" },
    { label: tx("09:00 PM (Night Shift)", "09:00 PM (Raat Shift)"), h: 9, m: "00", ap: "PM" },
    { label: tx("11:59 PM (Midnight)", "11:59 PM (Aadhi Raat)"), h: 11, m: "59", ap: "PM" },
  ];

  const handleConfirm = () => {
    let h24 = selectedHour;
    if (selectedAmPm === "PM" && h24 < 12) h24 += 12;
    if (selectedAmPm === "AM" && h24 === 12) h24 = 0;
    const h24Str = h24 < 10 ? `0${h24}` : `${h24}`;
    const time24 = `${h24Str}:${selectedMinute}`;
    onSelectTime(currentTime12, time24);
    onClose();
  };

  // 1-Tap Preset Confirmation
  const handlePresetSelect = (q: { h: number; m: string; ap: string }) => {
    setSelectedHour(q.h);
    setSelectedMinute(q.m);
    setSelectedAmPm(q.ap);
    let h24 = q.h;
    if (q.ap === "PM" && h24 < 12) h24 += 12;
    if (q.ap === "AM" && h24 === 12) h24 = 0;
    const h24Str = h24 < 10 ? `0${h24}` : `${h24}`;
    const hStr = q.h < 10 ? `0${q.h}` : `${q.h}`;
    const time12 = `${hStr}:${q.m} ${q.ap}`;
    const time24 = `${h24Str}:${q.m}`;
    onSelectTime(time12, time24);
    onClose();
  };

  return (
    <Modal visible={visible} transparent={true} animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { maxWidth: 420 }]}>
          {/* Header */}
          <View style={[styles.modalHeader, { backgroundColor: "#2563EB" }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="time" size={20} color="#FFFFFF" />
              <Text style={styles.modalTitle}>{title}</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={{ padding: 16 }}>
            {/* Digital Clock Display Card */}
            <View style={styles.timeClockBanner}>
              <Text style={styles.timeClockBannerLabel}>{tx("Selected Time:", "Muntakhab Shuda Waqt:")}</Text>
              <Text style={styles.timeClockBannerBig}>{currentTime12}</Text>
            </View>

            {/* Quick 1-Tap Presets */}
            <Text style={[styles.fieldLabelText, { fontSize: 10 }]}>
              {tx("QUICK TIME PRESETS:", "TEZ WAQT PRESETS:")}
            </Text>
            <View style={[styles.chipRow, { marginBottom: 12 }]}>
              {quickTimes.map((q) => {
                const isActive =
                  selectedHour === q.h &&
                  selectedMinute === q.m &&
                  selectedAmPm === q.ap;
                return (
                  <TouchableOpacity
                    key={q.label}
                    onPress={() => handlePresetSelect(q)}
                    style={[
                      styles.quickChip,
                      isActive && { backgroundColor: "#2563EB", borderColor: "#2563EB" },
                    ]}
                  >
                    <Text
                      style={[
                        styles.quickChipText,
                        isActive && { color: "#FFFFFF" },
                      ]}
                    >
                      {q.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* AM / PM Toggle */}
            <Text style={[styles.fieldLabelText, { fontSize: 10 }]}>{tx("PERIOD (AM / PM):", "PEHR (AM / PM):")}</Text>
            <View style={{ flexDirection: "row", gap: 10, marginBottom: 12 }}>
              <TouchableOpacity
                onPress={() => setSelectedAmPm("AM")}
                style={[
                  styles.ampmToggleBtn,
                  selectedAmPm === "AM" && styles.ampmToggleBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.ampmToggleText,
                    selectedAmPm === "AM" && styles.ampmToggleTextActive,
                  ]}
                >
                  {tx("AM (Morning)", "AM (Subah)")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setSelectedAmPm("PM")}
                style={[
                  styles.ampmToggleBtn,
                  selectedAmPm === "PM" && styles.ampmToggleBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.ampmToggleText,
                    selectedAmPm === "PM" && styles.ampmToggleTextActive,
                  ]}
                >
                  {tx("PM (Afternoon / Night)", "PM (Dopehar / Sham / Raat)")}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Hours Selector Grid */}
            <Text style={[styles.fieldLabelText, { fontSize: 10 }]}>{tx("SELECT HOUR:", "GHANTA CHUNEIN:")}</Text>
            <View style={styles.timeNumberGrid}>
              {hoursList.map((h) => {
                const isSelected = selectedHour === h;
                const valStr = h < 10 ? `0${h}` : `${h}`;
                return (
                  <TouchableOpacity
                    key={`h-${h}`}
                    onPress={() => setSelectedHour(h)}
                    style={[
                      styles.timeNumberBtn,
                      isSelected && styles.timeNumberBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.timeNumberText,
                        isSelected && styles.timeNumberTextActive,
                      ]}
                    >
                      {valStr}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Minutes Selector Grid */}
            <Text style={[styles.fieldLabelText, { fontSize: 10, marginTop: 10 }]}>
              {tx("SELECT MINUTE:", "MINUTE CHUNEIN:")}
            </Text>
            <View style={styles.timeNumberGrid}>
              {minutesList.map((m) => {
                const isSelected = selectedMinute === m;
                return (
                  <TouchableOpacity
                    key={`m-${m}`}
                    onPress={() => setSelectedMinute(m)}
                    style={[
                      styles.timeNumberBtnMinute,
                      isSelected && styles.timeNumberBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.timeNumberText,
                        isSelected && styles.timeNumberTextActive,
                      ]}
                    >
                      :{m}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Action Buttons */}
            <View style={[styles.modalActionRow, { marginTop: 16 }]}>
              <TouchableOpacity onPress={onClose} style={styles.modalCancelBtn}>
                <Text style={styles.modalCancelText}>{tx("Cancel", "Radd Karein")}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleConfirm} style={styles.modalSaveBtnBlue}>
                <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={styles.modalSaveText}>{tx("Set Time", "Waqt Tay Karein")}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// -------------------------------------------------------------------------
// DATE SELECTOR COMPONENT (100% SELECTABLE PICKER UI - ZERO EDITABLE TEXT)
// -------------------------------------------------------------------------
function DateSelector({
  label,
  isoValue,
  formattedValue,
  onSelectDate,
  containerStyle,
  showChips = true,
}: {
  label: string;
  isoValue: string;
  formattedValue: string;
  onSelectDate: (iso: string, formatted: string) => void;
  containerStyle?: any;
  showChips?: boolean;
}) {
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);
  const [showCalendar, setShowCalendar] = useState(false);

  return (
    <View style={[{ marginBottom: 14 }, containerStyle]}>
      <Text style={styles.fieldLabelText}>{label}</Text>

      {/* Pure Touch Picker UI with Sleek Modern Border - Zero TextInput */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setShowCalendar(true)}
        {...(Platform.OS === "web" ? ({ onClick: () => setShowCalendar(true), cursor: "pointer" } as any) : {})}
        style={styles.pickerBox}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
          <View style={styles.pickerIconCircleGreen}>
            <Ionicons name="calendar" size={17} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.pickerValueBig} numberOfLines={1}>{formattedValue || isoToFormattedDate(isoValue)}</Text>
            <Text style={styles.pickerValueSub} numberOfLines={1}>{tx("Tap to open Calendar", "Calendar kholne ke liye dabayein")}</Text>
          </View>
        </View>

        <View style={styles.pickerBadgeGreen}>
          <Text style={styles.pickerBadgeTextGreen}>{tx("PICK DATE", "TAREEKH")}</Text>
          <Ionicons name="chevron-down" size={13} color="#059669" />
        </View>
      </TouchableOpacity>

      {/* Interactive Calendar Modal */}
      <CalendarPickerModal
        visible={showCalendar}
        currentISO={isoValue}
        onClose={() => setShowCalendar(false)}
        onSelectDate={onSelectDate}
      />
    </View>
  );
}

// -------------------------------------------------------------------------
// TIME RANGE SELECTOR (100% SELECTABLE PICKER UI - ZERO EDITABLE TEXT)
// -------------------------------------------------------------------------
function TimeRangeSelector({
  start24,
  end24,
  start12,
  end12,
  onSelectTimes,
}: {
  start24: string;
  end24: string;
  start12: string;
  end12: string;
  onSelectTimes: (s24: string, e24: string, s12: string, e12: string) => void;
}) {
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);
  const [activePickerTarget, setActivePickerTarget] = useState<"start" | "end" | null>(null);

  const shifts = [
    {
      title: tx("Morning Shift", "Subah Shift"),
      desc: "08:00 AM - 02:00 PM",
      s24: "08:00",
      e24: "14:00",
      s12: "08:00 AM",
      e12: "02:00 PM",
    },
    {
      title: tx("Afternoon Shift", "Dopehar Shift"),
      desc: "02:00 PM - 09:00 PM",
      s24: "14:00",
      e24: "21:00",
      s12: "02:00 PM",
      e12: "09:00 PM",
    },
    {
      title: tx("Night Shift", "Raat Shift"),
      desc: "09:00 PM - 08:00 AM",
      s24: "21:00",
      e24: "08:00",
      s12: "09:00 PM",
      e12: "08:00 AM",
    },
    {
      title: tx("Full 24h", "Mukammal 24h"),
      desc: tx("Full Day", "Poora Din"),
      s24: "08:00",
      e24: "08:00",
      s12: "08:00 AM",
      e12: "08:00 AM",
    },
  ];

  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.fieldLabelText}>{tx("Time Window Selection:", "Waqt Ki Selection:")}</Text>

      {/* 1-Tap Shift Presets */}
      <View style={[styles.chipRow, { marginBottom: 10 }]}>
        {shifts.map((s) => {
          const isSelected = start12 === s.s12 && end12 === s.e12;
          return (
            <TouchableOpacity
              key={s.title}
              onPress={() => onSelectTimes(s.s24, s.e24, s.s12, s.e12)}
              style={[
                styles.shiftPresetChip,
                isSelected && styles.shiftPresetChipActive,
              ]}
            >
              <Text
                style={[
                  styles.shiftPresetTitle,
                  isSelected && styles.shiftPresetTitleActive,
                ]}
              >
                {s.title}
              </Text>
              <Text
                style={[
                  styles.shiftPresetDesc,
                  isSelected && styles.shiftPresetDescActive,
                ]}
              >
                {s.desc}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Start Time & End Time */}
      <View style={styles.formRow}>
        <View style={{ flex: 1, marginRight: 10 }}>
          <Text style={[styles.fieldLabelText, { fontSize: 10 }]}>{tx("START TIME", "SHURU WAQT")}</Text>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setActivePickerTarget("start")}
            style={styles.pickerBox}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={styles.pickerIconCircleBlue}>
                <Ionicons name="time" size={16} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.pickerValueTime}>{start12}</Text>
                <Text style={styles.pickerValueSub}>{tx("Tap to change", "Tabdeel karein")}</Text>
              </View>
            </View>
            <Ionicons name="chevron-down" size={16} color="#2563EB" />
          </TouchableOpacity>
        </View>

        <View style={{ flex: 1 }}>
          <Text style={[styles.fieldLabelText, { fontSize: 10 }]}>{tx("END TIME", "KHATAM WAQT")}</Text>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setActivePickerTarget("end")}
            style={styles.pickerBox}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={styles.pickerIconCircleBlue}>
                <Ionicons name="time" size={16} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.pickerValueTime}>{end12}</Text>
                <Text style={styles.pickerValueSub}>{tx("Tap to change", "Tabdeel karein")}</Text>
              </View>
            </View>
            <Ionicons name="chevron-down" size={16} color="#2563EB" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Time Picker Modal for Start / End */}
      <TimePickerModal
        visible={activePickerTarget !== null}
        title={
          activePickerTarget === "start"
            ? tx("Set Start Time", "Shuru Waqt Tay Karein")
            : tx("Set End Time", "Khatam Waqt Tay Karein")
        }
        initialTime12={activePickerTarget === "start" ? start12 : end12}
        onClose={() => setActivePickerTarget(null)}
        onSelectTime={(newTime12, newTime24) => {
          if (activePickerTarget === "start") {
            onSelectTimes(newTime24, end24, newTime12, end12);
          } else {
            onSelectTimes(start24, newTime24, start12, newTime12);
          }
          setActivePickerTarget(null);
        }}
      />
    </View>
  );
}

// FormField with 100% Guaranteed 2px Solid Black Border Box & Distinct Header Label
function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = "default",
  containerStyle,
  textColor = "#000000",
  rightHeader,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: "default" | "number-pad" | "numeric" | "phone-pad";
  containerStyle?: any;
  textColor?: string;
  rightHeader?: React.ReactNode;
}) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={[{ marginBottom: 14 }, containerStyle]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
        <Text style={styles.fieldLabelText}>{label}</Text>
        {rightHeader}
      </View>
      <View style={[styles.blackInputBox, isFocused && styles.inputBoxFocused]}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#94A3B8"
          keyboardType={keyboardType}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          style={[styles.innerTextInput, { color: textColor }]}
        />
      </View>
    </View>
  );
}

export default function UserDashboardScreen() {
  const { colors, spacing } = useTheme();
  const { user, token } = useAuthStore();
  const { syncWithServer } = useSyncStore();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  // 3 Distinct Section Tabs: Feed, Chooza, Doctor
  const [activeTab, setActiveTab] = useState<"feed" | "chooza" | "doctor">("feed");
  const [refreshing, setRefreshing] = useState(false);

  // -------------------------------------------------------------------------
  // 1. DATA STATE: FEED, CHOOZA, DOCTOR DIRECTORY & MEDICAL GUIDE
  // -------------------------------------------------------------------------
  const [feedLog, setFeedLog] = useState<FeedEntry[]>(INITIAL_FEED_LOG);
  const [choozaLog, setChoozaLog] = useState<ChoozaEntry[]>(INITIAL_CHOOZA_LOG);
  const [doctorsList, setDoctorsList] = useState<DoctorContactItem[]>(INITIAL_DOCTORS);
  const [medicalList, setMedicalList] = useState<MedicalGuideItem[]>(INITIAL_MEDICAL_GUIDE);

  // Form Collapse/Expand Toggles
  const [showFeedForm, setShowFeedForm] = useState(true);
  const [showChoozaForm, setShowChoozaForm] = useState(true);

  // Search in Doctor/Medicine Directory
  const [searchDiseaseQuery, setSearchDiseaseQuery] = useState("");

  // -------------------------------------------------------------------------
  // 2. SECTION 1: FEED CALCULATION FORM INPUTS
  // -------------------------------------------------------------------------
  const [feedDateISO, setFeedDateISO] = useState("2026-11-24");
  const [feedDate, setFeedDate] = useState("24-Nov-2026");
  const [feedDay, setFeedDay] = useState("29");
  const [feedTimeStartISO, setFeedTimeStartISO] = useState("08:00");
  const [feedTimeEndISO, setFeedTimeEndISO] = useState("20:00");
  const [feedTimeStart, setFeedTimeStart] = useState("08:00 AM");
  const [feedTimeEnd, setFeedTimeEnd] = useState("08:00 PM");
  const [feedSfOpen, setFeedSfOpen] = useState(feedLog[0] ? `${feedLog[0].remainingBags}` : "356");
  const [feedInOutType, setFeedInOutType] = useState<"NONE" | "IN" | "OUT">("NONE");
  const [feedInOutBags, setFeedInOutBags] = useState("");
  const [feedInOutBrand, setFeedInOutBrand] = useState("");
  const [feedDayUsed, setFeedDayUsed] = useState("25");
  const [feedNightUsed, setFeedNightUsed] = useState("30");

  // Feed Live Auto-Calculations
  const numFeedSfOpen = parseFloat(feedSfOpen) || 0;
  const numFeedDayUsed = parseFloat(feedDayUsed) || 0;
  const numFeedNightUsed = parseFloat(feedNightUsed) || 0;
  const numFeed24hUsed = numFeedDayUsed + numFeedNightUsed;
  const numFeedInOutBags = parseFloat(feedInOutBags) || 0;
  const feedInOutDelta = feedInOutType === "IN" ? numFeedInOutBags : feedInOutType === "OUT" ? -numFeedInOutBags : 0;
  const numFeedSfClose = Math.max(0, numFeedSfOpen + feedInOutDelta - numFeed24hUsed);
  const prevCumulativeFeed = feedLog.reduce((acc, f) => acc + f.usedBags, 0);
  const numTotalFeedCumulative = prevCumulativeFeed + numFeed24hUsed;

  // Feed Table Summary Totals
  const totalFeedDayAll = feedLog.reduce((acc, f) => acc + f.feedDay, 0);
  const totalFeedNightAll = feedLog.reduce((acc, f) => acc + f.feedNight, 0);
  const totalFeed24hAll = feedLog.reduce((acc, f) => acc + f.usedBags, 0);
  const currentFeedStock = feedLog[0]?.remainingBags || 356;

  // -------------------------------------------------------------------------
  // 3. SECTION 2: CHOOZA CALCULATION FORM INPUTS
  // -------------------------------------------------------------------------
  const [choozaDateISO, setChoozaDateISO] = useState("2026-11-24");
  const [choozaDate, setChoozaDate] = useState("24-Nov-2026");
  const [choozaDay, setChoozaDay] = useState("29");
  const [choozaTimeStartISO, setChoozaTimeStartISO] = useState("08:00");
  const [choozaTimeEndISO, setChoozaTimeEndISO] = useState("20:00");
  const [choozaTimeStart, setChoozaTimeStart] = useState("08:00 AM");
  const [choozaTimeEnd, setChoozaTimeEnd] = useState("08:00 PM");
  const [choozaStartingBirds, setChoozaStartingBirds] = useState(
    choozaLog[0] ? `${choozaLog[0].remainingBirds}` : "19135"
  );
  const [choozaMortDay, setChoozaMortDay] = useState("");
  const [choozaMortNight, setChoozaMortNight] = useState("");
  const [choozaEs, setChoozaEs] = useState("");
  const [choozaDeathReason, setChoozaDeathReason] = useState("Normal");
  const [showReasonDropdown, setShowReasonDropdown] = useState(false);
  const [isCustomReason, setIsCustomReason] = useState(false);
  const [customReasonNote, setCustomReasonNote] = useState("");

  // Chooza Live Auto-Calculations
  const numChoozaStarting = parseInt(choozaStartingBirds, 10) || 19135;
  const numChoozaMortDay = parseInt(choozaMortDay, 10) || 0;
  const numChoozaMortNight = parseInt(choozaMortNight, 10) || 0;
  const numChoozaMort24h = numChoozaMortDay + numChoozaMortNight;
  const numChoozaSurviving = Math.max(0, numChoozaStarting - numChoozaMort24h);
  const prevCumulativeMort = choozaLog.reduce((acc, c) => acc + c.totalMort24h, 0);
  const numTotalMortCumulative = prevCumulativeMort + numChoozaMort24h;

  // Chooza Table Summary Totals
  const totalChoozaMortDayAll = choozaLog.reduce((acc, c) => acc + c.mortDay, 0);
  const totalChoozaMortNightAll = choozaLog.reduce((acc, c) => acc + c.mortNight, 0);
  const totalChoozaMort24hAll = choozaLog.reduce((acc, c) => acc + c.totalMort24h, 0);
  const currentLiveBirds = choozaLog[0]?.remainingBirds || 19135;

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
  const [newMedDoctorName, setNewMedDoctorName] = useState("Dr. Ahsan");
  const [newMedDoctorPhone, setNewMedDoctorPhone] = useState("0300-5551234");

  // -------------------------------------------------------------------------
  // 5. UNIVERSAL DELETE MODAL STATE (WORKS 100% ON WEB & MOBILE)
  // -------------------------------------------------------------------------
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    type: "feed" | "chooza" | "doctor" | "doctor_contact";
    title: string;
    subtitle: string;
  } | null>(null);

  // -------------------------------------------------------------------------
  // SAVE HANDLERS
  // -------------------------------------------------------------------------
  const handleSaveFeedCalculation = async () => {
    let remarks = "-";
    if (feedInOutType === "IN" && numFeedInOutBags > 0) {
      remarks = `+${numFeedInOutBags} bags ${feedInOutBrand.trim()} (IN)`;
    } else if (feedInOutType === "OUT" && numFeedInOutBags > 0) {
      remarks = `-${numFeedInOutBags} bags ${feedInOutBrand.trim()} (OUT)`;
    }

    const newFeed: FeedEntry = {
      id: `f-${Date.now()}`,
      date: feedDate,
      dayNumber: parseInt(feedDay, 10) || 1,
      timeRange: `${feedTimeStart} - ${feedTimeEnd}`,
      targetFlock: "Shed 1 (Cobb 500)",
      sfOpen: numFeedSfOpen,
      receivedBags: feedInOutType === "IN" ? numFeedInOutBags : 0,
      receivedBrand: feedInOutBrand.trim() || "-",
      feedDay: numFeedDayUsed,
      feedNight: numFeedNightUsed,
      usedBags: numFeed24hUsed,
      remainingBags: numFeedSfClose,
      remarks,
    };

    setFeedLog([newFeed, ...feedLog]);

    // Prepare inputs for next day
    setFeedSfOpen(`${numFeedSfClose}`);
    setFeedInOutType("NONE");
    setFeedInOutBags("");
    setFeedInOutBrand("");

    try {
      await OfflineStore.enqueueMutation("FEED_ISSUE", "CREATE", {
        type: "usage",
        date: newFeed.date,
        dayNumber: newFeed.dayNumber,
        timeRange: newFeed.timeRange,
        target: "Shed 1",
        usedBags: newFeed.usedBags,
        remainingBags: newFeed.remainingBags,
        reasonOptionItem: {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingVertical: 12,
          paddingHorizontal: 14,
          borderRadius: 8,
          borderWidth: 1,
          borderStyle: "solid",
          borderColor: "#E2E8F0",
          backgroundColor: "#FFFFFF",
          marginBottom: 8,
        },
        reasonOptionItemActive: {
          borderColor: "#2563EB",
          backgroundColor: "#EFF6FF",
        },
        reasonOptionText: {
          fontSize: 13,
          fontWeight: "700",
          color: "#0F172A",
        },
        reasonOptionTextActive: {
          color: "#1E40AF",
          fontWeight: "800",
        },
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
      date: choozaDate,
      dayNumber: parseInt(choozaDay, 10) || 1,
      timeRange: `${choozaTimeStart} - ${choozaTimeEnd}`,
      chicksPlaced: numChoozaStarting,
      mortDay: numChoozaMortDay,
      mortNight: numChoozaMortNight,
      totalMort24h: numChoozaMort24h,
      es: choozaEs.trim() || "-",
      deathReason: choozaDeathReason.trim() || "Normal",
      remainingBirds: numChoozaSurviving,
    };

    setChoozaLog([newChooza, ...choozaLog]);

    // Prepare inputs for next day
    setChoozaStartingBirds(`${numChoozaSurviving}`);
    setChoozaMortDay("");
    setChoozaMortNight("");
    setChoozaEs("");
    setChoozaDeathReason("Normal");
    setIsCustomReason(false);
    setCustomReasonNote("");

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

  const handleSaveDoctorContact = () => {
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

    setDoctorsList([newDoctor, ...doctorsList]);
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

  const handleSaveMedicineGuide = () => {
    if (!newMedDisease.trim() || !newMedSolution.trim()) {
      showToast({
        type: "warning",
        title: tx("Enter Medicine Info", "Dawaai Ki Maloomat Likhein"),
        message: tx("Disease name and medicine solution are required.", "Bimari ka naam aur dawaai ka solution likhna zaroori hai."),
      });
      return;
    }

    const newGuide: MedicalGuideItem = {
      id: `med-${Date.now()}`,
      diseaseName: newMedDisease.trim(),
      doctorName: newMedDoctorName.trim() || "Dr. Ahsan",
      doctorPhone: newMedDoctorPhone.trim() || "0300-5551234",
      medicineSolution: newMedSolution.trim(),
      instructions: newMedDosage.trim() || "Doctor ki hidayat ke mutabiq chalayein.",
    };

    setMedicalList([newGuide, ...medicalList]);
    setShowAddMedicineModal(false);
    setNewMedDisease("");
    setNewMedSolution("");
    setNewMedDosage("");

    showToast({
      type: "success",
      title: tx("Medicine Guide Added!", "Dawaai Guide Shamil Ho Gaya!"),
      message: tx(`Treatment guide for ${newGuide.diseaseName} added.`, `${newGuide.diseaseName} ki dawaai table mein shamil ho gayi hai.`),
    });
  };

  // -------------------------------------------------------------------------
  // DELETE HANDLERS
  // -------------------------------------------------------------------------
  const handleDeleteFeedRow = (item: FeedEntry) => {
    setDeleteTarget({
      id: item.id,
      type: "feed",
      title: tx(`Delete Day ${item.dayNumber} Feed Entry?`, `Day ${item.dayNumber} Ki Feed Entry Delete Karein?`),
      subtitle: tx(
        `Date: ${item.date} • Used: ${item.usedBags} Bags • Balance: ${item.remainingBags} Bags`,
        `Tareekh: ${item.date} • Istemaal: ${item.usedBags} Borian • Baqi: ${item.remainingBags} Borian`
      ),
    });
  };

  const handleDeleteChoozaRow = (item: ChoozaEntry) => {
    setDeleteTarget({
      id: item.id,
      type: "chooza",
      title: tx(`Delete Day ${item.dayNumber} Chick Entry?`, `Day ${item.dayNumber} Ki Chooza Entry Delete Karein?`),
      subtitle: tx(
        `Date: ${item.date} • Mort: ${item.totalMort24h} Birds • Surviving: ${item.remainingBirds.toLocaleString()} Birds`,
        `Tareekh: ${item.date} • Maut: ${item.totalMort24h} Chooza • Baqi: ${item.remainingBirds.toLocaleString()} Chooza`
      ),
    });
  };

  const handleDeleteDoctorContact = (doc: DoctorContactItem) => {
    setDeleteTarget({
      id: doc.id,
      type: "doctor_contact",
      title: tx(`Delete Doctor ${doc.name}?`, `Doctor ${doc.name} Ko List Se Hatayein?`),
      subtitle: tx(`Phone: ${doc.phone} • ${doc.specialization}`, `Phone: ${doc.phone} • ${doc.specialization}`),
    });
  };

  const handleDeleteDoctorRow = (med: MedicalGuideItem) => {
    setDeleteTarget({
      id: med.id,
      type: "doctor",
      title: tx(`Delete ${med.diseaseName} Guide?`, `${med.diseaseName} Ka Ilaj Guide Delete Karein?`),
      subtitle: tx(`Doctor: ${med.doctorName} • Medicine: ${med.medicineSolution}`, `Doctor: ${med.doctorName} • Dawaai: ${med.medicineSolution}`),
    });
  };

  const handleExecuteDelete = () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    const deletedTitle = deleteTarget.title.replace("?", "");

    if (deleteTarget.type === "feed") {
      setFeedLog((prev) => prev.filter((item) => item.id !== targetId));
    } else if (deleteTarget.type === "chooza") {
      setChoozaLog((prev) => prev.filter((item) => item.id !== targetId));
    } else if (deleteTarget.type === "doctor_contact") {
      setDoctorsList((prev) => prev.filter((item) => item.id !== targetId));
    } else if (deleteTarget.type === "doctor") {
      setMedicalList((prev) => prev.filter((item) => item.id !== targetId));
    }

    setDeleteTarget(null);
    showToast({
      type: "error",
      title: tx("Record Deleted", "Record Delete Ho Gaya"),
      message: tx(`${deletedTitle} removed successfully.`, `${deletedTitle} kamyabi se hata diya gaya hai.`),
    });
  };

  const handleCallDoctor = (phone: string, doctorName: string) => {
    const cleanPhone = phone.replace(/[^0-9+]/g, "");
    if (!cleanPhone) {
      Alert.alert(
        tx("No Phone Number", "Number Maujood Nahi"),
        tx("Doctor phone number is not available.", "Doctor ka phone number darj nahi hai.")
      );
      return;
    }

    Alert.alert(
      tx("Call Doctor", "Doctor Ko Call Milayein"),
      tx(`Do you want to call ${doctorName} at ${phone}?`, `Kya aap ${doctorName} ko (${phone}) par call milana chahtay hain?`),
      [
        { text: tx("Cancel", "Radd Karein"), style: "cancel" },
        {
          text: tx("Call Now", "Call Karein"),
          onPress: () => {
            Linking.openURL(`tel:${cleanPhone}`).catch(() => {
              Alert.alert(tx("Error", "Ghalti"), tx("Could not open phone dialer.", "Phone call dialer open nahi ho saka."));
            });
          },
        },
      ],
    );
  };

  // -------------------------------------------------------------------------
  // PRINTABLE PROFESSIONAL PDF GENERATORS
  // -------------------------------------------------------------------------
  const handleExportFeedPDF = () => {
    const rowsHtml = feedLog
      .map(
        (f, idx) => `
        <tr style="background-color:${idx % 2 === 0 ? "#ffffff" : "#f8fafc"};">
          <td>${idx + 1}</td>
          <td><strong>${f.date}</strong></td>
          <td style="font-weight:bold;">Day ${f.dayNumber}</td>
          <td>${f.timeRange}</td>
          <td style="font-weight:bold;">${f.sfOpen}</td>
          <td style="color:#059669; font-weight:bold;">${f.receivedBags > 0 ? `+${f.receivedBags} Bags` : "-"}</td>
          <td style="color:#2563eb;">${f.feedDay}</td>
          <td style="color:#2563eb;">${f.feedNight}</td>
          <td style="color:#dc2626; font-weight:bold;">${f.usedBags}</td>
          <td style="color:#059669; font-weight:bold;">${f.remainingBags} Bags (${f.remainingBags * 50} kg)</td>
          <td style="font-size:10px; color:#475569;">${f.remarks || f.receivedBrand || "-"}</td>
        </tr>`,
      )
      .join("");

    const fullHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Al-Barakah Broiler Farm • Feed Calculation Report</title>
          <style>
            @page { size: landscape; margin: 10mm; }
            body { font-family: 'Segoe UI', Arial, sans-serif; margin: 15px; color: #0f172a; font-size: 11px; }
            .header-box { text-align: center; border-bottom: 3px double #065f46; padding-bottom: 8px; margin-bottom: 12px; }
            .farm-title { font-size: 20px; font-weight: 900; color: #065f46; margin: 0; text-transform: uppercase; letter-spacing: 1px; }
            .subtitle { font-size: 13px; font-weight: 700; color: #334155; margin-top: 4px; }
            .meta-line { font-size: 11px; color: #64748b; margin-top: 4px; }
            table.flock-table { width: 100%; border-collapse: collapse; text-align: center; font-size: 10.5px; }
            table.flock-table th { background-color: #065f46; color: #ffffff; padding: 7px 4px; border: 1px solid #047857; font-weight: 800; font-size: 10px; }
            table.flock-table td { padding: 6px 4px; border: 1px solid #cbd5e1; }
            table.flock-table tfoot td { background-color: #e2e8f0; font-weight: 800; padding: 7px 4px; border: 1px solid #94a3b8; }
            .signatures { margin-top: 30px; display: flex; justify-content: space-between; }
            .sign-box { text-align: center; border-top: 1px solid #000000; width: 40%; padding-top: 5px; font-weight: bold; font-size: 11px; }
          </style>
        </head>
        <body>
          <div class="header-box">
            <h1 class="farm-title">AL-BARAKAH BROILER FARM</h1>
            <div class="subtitle">Official Daily Feed Calculation & Stock Ledger Report</div>
            <div class="meta-line">
              <strong>Shed:</strong> Shed 1 &bull; 
              <strong>Worker / Uploaded By:</strong> ${user?.name || "Bashir Ahmed"} &bull; 
              <strong>Flock Breed:</strong> Cobb 500 &bull; 
              <strong>Printed On:</strong> ${new Date().toLocaleString()}
            </div>
          </div>

          <table class="flock-table">
            <thead>
              <tr>
                <th>#</th>
                <th>DATE</th>
                <th>DAY</th>
                <th>TIME RANGE</th>
                <th>SF OPEN (BAGS)</th>
                <th>STOCK IN (AAMAD)</th>
                <th>DAY FEED</th>
                <th>NIGHT FEED</th>
                <th>24H TOTAL USED</th>
                <th>SF CLOSE (BALANCE)</th>
                <th>FEED BRAND / REMARKS</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="4" style="text-align:right;">TOTALS (KUL HISAB):</td>
                <td>-</td>
                <td style="color:#059669;">${feedLog.reduce((acc, f) => acc + f.receivedBags, 0)} Bags In</td>
                <td style="color:#2563eb;">${totalFeedDayAll} Bags</td>
                <td style="color:#2563eb;">${totalFeedNightAll} Bags</td>
                <td style="color:#dc2626;">${totalFeed24hAll} Bags (${totalFeed24hAll * 50} kg)</td>
                <td style="color:#059669;">${currentFeedStock} Bags (${currentFeedStock * 50} kg)</td>
                <td>-</td>
              </tr>
            </tfoot>
          </table>

          <div class="signatures">
            <div class="sign-box">Supervisor / Farm Incharge Sign</div>
            <div class="sign-box">Worker Sign (${user?.name || "Bashir Ahmed"})</div>
          </div>
        </body>
      </html>
    `;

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
    const rowsHtml = choozaLog
      .map(
        (c, idx) => `
        <tr style="background-color:${idx % 2 === 0 ? "#ffffff" : "#f8fafc"};">
          <td>${idx + 1}</td>
          <td><strong>${c.date}</strong></td>
          <td style="font-weight:bold;">Day ${c.dayNumber}</td>
          <td>${c.timeRange}</td>
          <td style="font-weight:bold;">${c.chicksPlaced.toLocaleString()}</td>
          <td style="color:#dc2626;">${c.mortDay}</td>
          <td style="color:#dc2626;">${c.mortNight}</td>
          <td style="color:#b91c1c; font-weight:bold;">${c.totalMort24h}</td>
          <td>${c.es || "-"}</td>
          <td style="font-size:10px; color:#475569;">${c.deathReason || "Normal"}</td>
          <td style="color:#059669; font-weight:bold;">${c.remainingBirds.toLocaleString()} Birds</td>
        </tr>`,
      )
      .join("");

    const fullHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Al-Barakah Broiler Farm • Chooza Calculation Report</title>
          <style>
            @page { size: landscape; margin: 10mm; }
            body { font-family: 'Segoe UI', Arial, sans-serif; margin: 15px; color: #0f172a; font-size: 11px; }
            .header-box { text-align: center; border-bottom: 3px double #1e40af; padding-bottom: 8px; margin-bottom: 12px; }
            .farm-title { font-size: 20px; font-weight: 900; color: #1e40af; margin: 0; text-transform: uppercase; letter-spacing: 1px; }
            .subtitle { font-size: 13px; font-weight: 700; color: #334155; margin-top: 4px; }
            .meta-line { font-size: 11px; color: #64748b; margin-top: 4px; }
            table.flock-table { width: 100%; border-collapse: collapse; text-align: center; font-size: 10.5px; }
            table.flock-table th { background-color: #1e40af; color: #ffffff; padding: 7px 4px; border: 1px solid #1d4ed8; font-weight: 800; font-size: 10px; }
            table.flock-table td { padding: 6px 4px; border: 1px solid #cbd5e1; }
            table.flock-table tfoot td { background-color: #e2e8f0; font-weight: 800; padding: 7px 4px; border: 1px solid #94a3b8; }
            .signatures { margin-top: 30px; display: flex; justify-content: space-between; }
            .sign-box { text-align: center; border-top: 1px solid #000000; width: 40%; padding-top: 5px; font-weight: bold; font-size: 11px; }
          </style>
        </head>
        <body>
          <div class="header-box">
            <h1 class="farm-title">AL-BARAKAH BROILER FARM</h1>
            <div class="subtitle">Official Daily Chooza & Mortality Calculation Report</div>
            <div class="meta-line">
              <strong>Shed:</strong> Shed 1 &bull; 
              <strong>Worker / Uploaded By:</strong> ${user?.name || "Bashir Ahmed"} &bull; 
              <strong>Flock Breed:</strong> Cobb 500 &bull; 
              <strong>Initial Placed:</strong> 19,888 &bull; 
              <strong>Printed On:</strong> ${new Date().toLocaleString()}
            </div>
          </div>

          <table class="flock-table">
            <thead>
              <tr>
                <th>#</th>
                <th>DATE</th>
                <th>DAY</th>
                <th>TIME RANGE</th>
                <th>STARTING BIRDS</th>
                <th>DAY MORT</th>
                <th>NIGHT MORT</th>
                <th>24H MORTALITY</th>
                <th>CULLS 'ع'</th>
                <th>MORTALITY REASON</th>
                <th>SURVIVING LIVE BIRDS</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="4" style="text-align:right;">TOTALS (KUL HISAB):</td>
                <td>19,888 Placed</td>
                <td style="color:#dc2626;">${totalChoozaMortDayAll}</td>
                <td style="color:#dc2626;">${totalChoozaMortNightAll}</td>
                <td style="color:#b91c1c;">${totalChoozaMort24hAll} Dead</td>
                <td>-</td>
                <td>-</td>
                <td style="color:#059669;">${currentLiveBirds.toLocaleString()} Live Birds</td>
              </tr>
            </tfoot>
          </table>

          <div class="signatures">
            <div class="sign-box">Supervisor / Farm Incharge Sign</div>
            <div class="sign-box">Veterinary Doctor Sign</div>
          </div>
        </body>
      </html>
    `;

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
    const doctorsHtml = doctorsList
      .map(
        (d, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${d.name}</strong></td>
          <td>${d.specialization}</td>
          <td style="font-weight:bold; color:#059669;">${d.phone}</td>
          <td>${d.availableHours}</td>
        </tr>`,
      )
      .join("");

    const medicalHtml = medicalList
      .map(
        (m, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${m.diseaseName}</strong></td>
          <td style="color:#7c3aed; font-weight:bold;">${m.medicineSolution}</td>
          <td>${m.instructions}</td>
          <td><strong>${m.doctorName}</strong> (${m.doctorPhone})</td>
        </tr>`,
      )
      .join("");

    const fullHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Al-Barakah Broiler Farm • Doctor & Medicine Directory</title>
          <style>
            body { font-family: 'Segoe UI', Arial, sans-serif; margin: 20px; color: #0f172a; font-size: 11px; }
            .header-box { text-align: center; border-bottom: 3px double #7c3aed; padding-bottom: 8px; margin-bottom: 15px; }
            .farm-title { font-size: 20px; font-weight: 900; color: #7c3aed; margin: 0; text-transform: uppercase; }
            .subtitle { font-size: 13px; font-weight: 700; color: #334155; margin-top: 4px; }
            .section-title { font-size: 14px; font-weight: 800; color: #0f172a; margin-top: 18px; margin-bottom: 6px; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 4px; }
            table { width: 100%; border-collapse: collapse; text-align: left; font-size: 11px; margin-bottom: 15px; }
            table th { background-color: #7c3aed; color: #ffffff; padding: 7px 6px; border: 1px solid #6d28d9; font-size: 10.5px; }
            table td { padding: 6px 6px; border: 1px solid #cbd5e1; }
          </style>
        </head>
        <body>
          <div class="header-box">
            <h1 class="farm-title">AL-BARAKAH BROILER FARM</h1>
            <div class="subtitle">Veterinary Doctors Directory & Chooza Medicine Guide</div>
            <div style="font-size:11px; color:#64748b; margin-top:4px;">
              <strong>Shed:</strong> Shed 1 &bull; <strong>Worker:</strong> ${user?.name || "Bashir Ahmed"} &bull; <strong>Printed On:</strong> ${new Date().toLocaleString()}
            </div>
          </div>

          <div class="section-title">1. Registered On-Call Veterinary Doctors</div>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Doctor Name</th>
                <th>Specialization</th>
                <th>Phone Number</th>
                <th>Available Hours</th>
              </tr>
            </thead>
            <tbody>
              ${doctorsHtml}
            </tbody>
          </table>

          <div class="section-title">2. Chooza Disease Treatment & Medicine Guide</div>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Disease Name</th>
                <th>Prescribed Medicine / Solution</th>
                <th>Dosage & Instructions</th>
                <th>Consultant Doctor</th>
              </tr>
            </thead>
            <tbody>
              ${medicalHtml}
            </tbody>
          </table>
        </body>
      </html>
    `;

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
      style={{ flex: 1, backgroundColor: "#F1F5F9" }}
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
          onRefresh={() => {
            setRefreshing(true);
            setTimeout(() => setRefreshing(false), 500);
          }}
          colors={[colors.primary]}
        />
      }
    >
      {/* ========================================================================= */}
      {/* 1. PROFESSIONAL TOP HEADER */}
      {/* ========================================================================= */}
      <View style={styles.topHeaderCard}>
        <View style={{ flex: 1, minWidth: 180, marginRight: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MaterialCommunityIcons name="home-analytics" size={24} color="#A7F3D0" />
            <Text style={styles.farmTitle}>AL-BARAKAH BROILER FARM</Text>
          </View>
          <Text style={styles.userRoleText}>
            {tx(
              `Professional Farm Register & Dashboard • Worker: ${user?.name || "Bashir Ahmed"} (Shed 1)`,
              `Rozana Farm Register Aur Dashboard • Mulazim: ${user?.name || "Bashir Ahmed"} (Shed 1)`
            )}
          </Text>
        </View>

        <View style={styles.batchBadge}>
          <Text style={styles.batchBadgeText}>{tx("Batch: Cobb 500 • Day 28", "Batch: Cobb 500 • Din 28")}</Text>
        </View>
      </View>

      {/* 2. STATS & KPI BAR */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, { borderLeftColor: "#059669" }]}>
          <Text style={styles.kpiLabel}>{tx("REMAINING FEED STOCK", "BAQI FEED STOCK")}</Text>
          <Text style={[styles.kpiValue, { color: "#065F46" }]}>
            {currentFeedStock} {tx("Bags", "Borian")}
          </Text>
          <Text style={styles.kpiSub}>
            {tx(`Available in Shed 1 (${currentFeedStock * 50} kg)`, `Shed 1 Mein Mojood (${currentFeedStock * 50} kg)`)}
          </Text>
        </View>

        <View style={[styles.kpiCard, { borderLeftColor: "#2563EB" }]}>
          <Text style={styles.kpiLabel}>{tx("LIVE BIRDS", "ZINDA CHOOZAY")}</Text>
          <Text style={[styles.kpiValue, { color: "#1E40AF" }]}>
            {currentLiveBirds.toLocaleString()}
          </Text>
          <Text style={styles.kpiSub}>{tx("Total Live Birds (Pl: 19,888)", "Kul Choozay (Pl: 19,888)")}</Text>
        </View>

        <View style={[styles.kpiCard, { borderLeftColor: "#7C3AED" }]}>
          <Text style={styles.kpiLabel}>{tx("DOCTOR ON CALL", "DOCTOR SE RABTA")}</Text>
          <Text style={[styles.kpiValue, { color: "#7C3AED", fontSize: 15 }]}>
            {doctorsList[0]?.name || "Dr. Ahsan"}
          </Text>
          <TouchableOpacity
            onPress={() => handleCallDoctor(doctorsList[0]?.phone || "0300-5551234", doctorsList[0]?.name || "Dr. Ahsan")}
            style={styles.quickCallPill}
          >
            <Ionicons name="call" size={11} color="#FFFFFF" style={{ marginRight: 4 }} />
            <Text style={styles.quickCallText}>{tx(`Direct Call (${doctorsList[0]?.phone || "0300-5551234"})`, `Direct Call (${doctorsList[0]?.phone || "0300-5551234"})`)}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ========================================================================= */}
      {/* 3. THREE BUTTONS SECTION SWITCHER (IMAGE 1 FORMAT) */}
      {/* ========================================================================= */}
      <View style={styles.sectionTabBtnGroup}>
        {/* Button 1: Feed Calculation */}
        <TouchableOpacity
          onPress={() => setActiveTab("feed")}
          style={[
            styles.sectionTabBtn,
            activeTab === "feed" ? styles.sectionTabBtnActiveFeed : styles.sectionTabBtnInactive,
          ]}
        >
          <MaterialCommunityIcons
            name="barley"
            size={18}
            color={activeTab === "feed" ? "#FFFFFF" : "#059669"}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[
              styles.sectionTabBtnText,
              activeTab === "feed" && styles.sectionTabBtnTextActive,
            ]}
          >
            {tx("Feed Calculation", "Feed Hisab")}
          </Text>
        </TouchableOpacity>

        {/* Button 2: Chooza Calculation */}
        <TouchableOpacity
          onPress={() => setActiveTab("chooza")}
          style={[
            styles.sectionTabBtn,
            activeTab === "chooza" ? styles.sectionTabBtnActiveChooza : styles.sectionTabBtnInactive,
          ]}
        >
          <MaterialCommunityIcons
            name="bird"
            size={18}
            color={activeTab === "chooza" ? "#FFFFFF" : "#2563EB"}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[
              styles.sectionTabBtnText,
              activeTab === "chooza" && styles.sectionTabBtnTextActive,
            ]}
          >
            {tx("Chooza Calculation", "Chooza Hisab")}
          </Text>
        </TouchableOpacity>

        {/* Button 3: Doctor & Medicine */}
        <TouchableOpacity
          onPress={() => setActiveTab("doctor")}
          style={[
            styles.sectionTabBtn,
            activeTab === "doctor" ? styles.sectionTabBtnActiveDoctor : styles.sectionTabBtnInactive,
          ]}
        >
          <MaterialCommunityIcons
            name="stethoscope"
            size={18}
            color={activeTab === "doctor" ? "#FFFFFF" : "#7C3AED"}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[
              styles.sectionTabBtnText,
              activeTab === "doctor" && styles.sectionTabBtnTextActive,
            ]}
          >
            {tx("Doctor & Medicine", "Doctor Aur Tibbi")}
          </Text>
        </TouchableOpacity>
      </View>

      {/* ========================================================================= */}
      {/* SECTION 1: FEED CALCULATION */}
      {/* ========================================================================= */}
      {activeTab === "feed" && (
        <View style={styles.portionWrapper}>
          {/* Feed Form Card */}
          <View style={styles.registerTopFormCard}>
            <View style={styles.formHeaderRow}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <MaterialCommunityIcons name="barley" size={22} color="#065F46" />
                  <Text style={styles.formMainTitle}>{tx("Feed Calculation Form", "Feed Hisab Form")}</Text>
                  <View style={styles.notebookBadge}>
                    <Text style={styles.notebookBadgeText}>{tx("Daily Feed", "Rozana Feed")}</Text>
                  </View>
                </View>

              </View>

              <TouchableOpacity
                onPress={() => setShowFeedForm(!showFeedForm)}
                style={styles.toggleFormBtn}
              >
                <Ionicons
                  name={showFeedForm ? "chevron-up" : "chevron-down"}
                  size={16}
                  color="#0F172A"
                  style={{ marginRight: 4 }}
                />
                <Text style={styles.toggleFormText}>
                  {showFeedForm ? tx("Hide Form", "Form Chhupayein") : tx("+ Open Feed Form", "+ Naya Feed Form Kholein")}
                </Text>
              </TouchableOpacity>
            </View>

            {showFeedForm && (
              <View style={{ marginTop: 14 }}>
                {/* 1. Tareekh & Din */}
                <View style={styles.formSectionHeader}>
                  <Text style={styles.formSectionTitle}>{tx("1. Date & Flock Day", "1. Tareekh Aur Choozay Ka Din")}</Text>
                </View>

                <View style={[styles.formRow, { alignItems: "flex-start", gap: 10, marginBottom: 6 }]}>
                  <View style={{ flex: 1.3, minWidth: 0 }}>
                    <DateSelector
                      label={tx("DATE", "TAREEKH")}
                      isoValue={feedDateISO}
                      formattedValue={feedDate}
                      showChips={false}
                      containerStyle={{ marginBottom: 0 }}
                      onSelectDate={(iso, formatted) => {
                        setFeedDateISO(iso);
                        setFeedDate(formatted);
                        const parts = iso.split("-").map(Number);
                        if (parts.length === 3) {
                          const selectedUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
                          const baseUtc = Date.UTC(2026, 10, 23);
                          const diffDays = Math.round((baseUtc - selectedUtc) / (1000 * 3600 * 24));
                          const calculatedDay = Math.max(1, 28 - diffDays);
                          setFeedDay(`${calculatedDay}`);
                        }
                      }}
                    />
                  </View>
                  <View style={{ flex: 0.7, minWidth: 95 }}>
                    <FormField
                      label={tx("FLOCK DAY", "CHOOZAY KA DIN")}
                      value={feedDay}
                      onChangeText={setFeedDay}
                      placeholder="29"
                      keyboardType="number-pad"
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                </View>

                {/* 2. Shift / Time Range */}
                <TimeRangeSelector
                  start24={feedTimeStartISO}
                  end24={feedTimeEndISO}
                  start12={feedTimeStart}
                  end12={feedTimeEnd}
                  onSelectTimes={(s24, e24, s12, e12) => {
                    setFeedTimeStartISO(s24);
                    setFeedTimeEndISO(e24);
                    setFeedTimeStart(s12);
                    setFeedTimeEnd(e12);
                  }}
                />

                {/* 3. Opening Stock Bags */}
                <View style={styles.formSectionHeader}>
                  <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                    <Text style={styles.formSectionTitle}>{tx("2. Feed Bags Hisab", "2. Feed Ki Borian")}</Text>
                  </View>
                  {feedLog[0] && (
                    <TouchableOpacity
                      onPress={() => setFeedSfOpen(`${feedLog[0].remainingBags}`)}
                      style={styles.inheritBadgeGreen}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="sparkles" size={11} color="#059669" />
                      <Text style={styles.inheritBadgeTextGreen}>
                        {tx("Yesterday Closing:", "Kal Ka Closing:")} {feedLog[0].remainingBags}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <FormField
                  label={tx("OPENING STOCK (BAGS)", "SHURU STOCK (BORIAN)")}
                  value={feedSfOpen}
                  onChangeText={setFeedSfOpen}
                  placeholder={feedLog[0] ? `${feedLog[0].remainingBags}` : "356"}
                  keyboardType="numeric"
                  containerStyle={{ marginBottom: 12 }}
                />

                {/* Feed In / Out Controls */}
                <View style={{ marginBottom: 12 }}>
                  <Text style={styles.fieldLabelText}>{tx("FEED STOCK IN / OUT:", "FEED AAMAD YA RAWANAGI:")}</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                    <TouchableOpacity
                      onPress={() => setFeedInOutType("IN")}
                      style={[
                        styles.inOutTypeBtn,
                        { flex: 1, minWidth: 140 },
                        feedInOutType === "IN" && styles.inOutTypeBtnActiveGreen,
                      ]}
                    >
                      <Ionicons
                        name="arrow-down-circle"
                        size={16}
                        color={feedInOutType === "IN" ? "#FFFFFF" : "#059669"}
                        style={{ marginRight: 4 }}
                      />
                      <Text
                        style={[
                          styles.inOutTypeText,
                          feedInOutType === "IN" && styles.inOutTypeTextActive,
                        ]}
                      >
                        {tx("+ Stock IN", "+ Feed Aayi")}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => setFeedInOutType("OUT")}
                      style={[
                        styles.inOutTypeBtn,
                        { flex: 1, minWidth: 140 },
                        feedInOutType === "OUT" && styles.inOutTypeBtnActiveRed,
                      ]}
                    >
                      <Ionicons
                        name="arrow-up-circle"
                        size={16}
                        color={feedInOutType === "OUT" ? "#FFFFFF" : "#DC2626"}
                        style={{ marginRight: 4 }}
                      />
                      <Text
                        style={[
                          styles.inOutTypeText,
                          feedInOutType === "OUT" && styles.inOutTypeTextActive,
                        ]}
                      >
                        {tx("- Stock OUT", "- Feed Baahir Bheji")}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => setFeedInOutType("NONE")}
                      style={[
                        styles.inOutTypeBtn,
                        { width: "100%", justifyContent: "center" },
                        feedInOutType === "NONE" && styles.inOutTypeBtnActiveDark,
                      ]}
                    >
                      <Text
                        style={[
                          styles.inOutTypeText,
                          feedInOutType === "NONE" && styles.inOutTypeTextActive,
                        ]}
                      >
                        {tx("No Stock Movement", "Koi Aamad/Rawanagi Nahi")}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {feedInOutType !== "NONE" && (
                    <View style={[styles.formRow, { gap: 10, alignItems: "flex-end" }]}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <FormField
                          label={feedInOutType === "IN" ? tx("INCOMING BAGS", "AAYI HUI BORIAN") : tx("OUTGOING BAGS", "GAYI HUI BORIAN")}
                          value={feedInOutBags}
                          onChangeText={setFeedInOutBags}
                          placeholder="100"
                          keyboardType="numeric"
                          containerStyle={{ marginBottom: 0 }}
                        />
                      </View>
                      <View style={{ flex: 1.5, minWidth: 0 }}>
                        <FormField
                          label={tx("FEED BRAND / DETAILS", "FEED DETAIL / BRAND")}
                          value={feedInOutBrand}
                          onChangeText={setFeedInOutBrand}
                          placeholder="e.g. Chenab Grower, Crystal Grower"
                          containerStyle={{ marginBottom: 0 }}
                        />
                      </View>
                    </View>
                  )}
                </View>

                {/* Day and Night Feed Used */}
                <View style={[styles.formRow, { gap: 10, alignItems: "flex-end" }]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <FormField
                      label={tx("USED DAY FEED (BAGS)", "DIN KI FEED (BORIAN)")}
                      value={feedDayUsed}
                      onChangeText={setFeedDayUsed}
                      placeholder="25"
                      keyboardType="numeric"
                      textColor="#2563EB"
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <FormField
                      label={tx("USED NIGHT FEED (BAGS)", "RAAT KI FEED (BORIAN)")}
                      value={feedNightUsed}
                      onChangeText={setFeedNightUsed}
                      placeholder="30"
                      keyboardType="numeric"
                      textColor="#2563EB"
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                </View>

                {/* Feed Live Preview Box */}
                <View style={styles.calcSummaryBoxGreen}>
                  <View style={styles.calcSummaryRow}>
                    <Text style={styles.calcLabel}>{tx("Today's 24h Feed (Day + Night):", "Aaj Ki 24h Feed (Din + Raat):")}</Text>
                    <Text style={[styles.calcValBold, { color: "#DC2626" }]}>
                      {numFeed24hUsed} {tx("Bags", "Borian")} ({numFeed24hUsed * 50} kg)
                    </Text>
                  </View>
                  <View style={styles.calcSummaryRow}>
                    <Text style={styles.calcLabel}>{tx("Cumulative Total Feed:", "Ab Tak Ki Kul Feed:")}</Text>
                    <Text style={styles.calcValBold}>{numTotalFeedCumulative} {tx("Bags", "Borian")} ({numTotalFeedCumulative * 50} kg)</Text>
                  </View>
                  <View style={[styles.calcSummaryRow, styles.calcBorderTop]}>
                    <Text style={[styles.calcLabel, { fontWeight: "800", color: "#065F46" }]}>
                      {tx("Closing Feed Stock Balance:", "Aakhir Baqi Feed Stock:")}
                    </Text>
                    <Text style={[styles.calcValBold, { color: "#065F46", fontSize: 16 }]}>
                      {numFeedSfClose} {tx("Bags", "Borian")} ({numFeedSfClose * 50} kg)
                    </Text>
                  </View>
                </View>

                {/* Submit Feed Calculation */}
                <TouchableOpacity
                  onPress={handleSaveFeedCalculation}
                  style={styles.submitRegisterBtn}
                >
                  <Ionicons name="checkmark-done-circle" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
                  <Text style={styles.submitRegisterBtnText}>{tx("Save Feed Calculation", "Feed Hisab Save Karein")}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Feed Ledger Table */}
          <View style={styles.tableToolbar}>
            <View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={styles.tableTitle}>{tx("Feed Stock Ledger Table", "Feed Stock Khata Table")}</Text>
                <View style={styles.recordBadgeGreen}>
                  <Text style={styles.recordBadgeTextGreen}>{feedLog.length} {tx("Records", "Entries")}</Text>
                </View>
              </View>

            </View>

            <TouchableOpacity
              onPress={handleExportFeedPDF}
              style={styles.actionBtnPrimaryGreen}
            >
              <Ionicons name="print-outline" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
              <Text style={styles.actionBtnTextWhite}>{tx("Export Feed PDF", "Feed PDF Report")}</Text>
            </TouchableOpacity>
          </View>

          {/* Feed Scrollable Table */}
          <View style={styles.tableContainer}>
            <ScrollView horizontal showsHorizontalScrollIndicator={true}>
              <View style={{ minWidth: 1050 }}>
                {/* Table Header */}
                <View style={styles.tableHeadFeed}>
                  <Text style={[styles.thCell, { width: 40 }]}>#</Text>
                  <Text style={[styles.thCell, { width: 110 }]}>{tx("DATE", "TAREEKH")}</Text>
                  <Text style={[styles.thCell, { width: 65 }]}>{tx("DAY", "DIN")}</Text>
                  <Text style={[styles.thCell, { width: 140 }]}>{tx("TIME", "WAQT")}</Text>
                  <Text style={[styles.thCell, { width: 90 }]}>{tx("SF OPEN", "SF SHURU")}</Text>
                  <Text style={[styles.thCell, { width: 100 }]}>{tx("STOCK IN", "AAMAD")}</Text>
                  <Text style={[styles.thCell, { width: 85 }]}>{tx("DAY FEED", "DIN FEED")}</Text>
                  <Text style={[styles.thCell, { width: 85 }]}>{tx("NIGHT FEED", "RAAT FEED")}</Text>
                  <Text style={[styles.thCell, { width: 95 }]}>{tx("24H FEED", "24H FEED")}</Text>
                  <Text style={[styles.thCell, { width: 95 }]}>{tx("SF CLOSE", "SF AAKHIR")}</Text>
                  <Text style={[styles.thCell, { width: 140, textAlign: "left", paddingLeft: 8 }]}>{tx("BRAND / DETAILS", "BRAND / TAFSEEL")}</Text>
                  <Text style={[styles.thCell, { width: 55 }]}>{tx("ACT", "ACT")}</Text>
                </View>

                {/* Table Rows */}
                {feedLog.map((row, index) => (
                  <View
                    key={row.id}
                    style={[
                      styles.tableRow,
                      { backgroundColor: index % 2 === 0 ? "#FFFFFF" : "#F8FAFC" },
                    ]}
                  >
                    <Text style={[styles.tdCell, { width: 40, color: "#64748B", fontWeight: "600" }]}>
                      {index + 1}
                    </Text>
                    <Text style={[styles.tdCell, { width: 110, fontWeight: "800" }]}>
                      {row.date}
                    </Text>
                    <View style={{ width: 65, alignItems: "center" }}>
                      <View style={styles.dayPill}>
                        <Text style={styles.dayPillText}>{row.dayNumber}</Text>
                      </View>
                    </View>
                    <Text style={[styles.tdCell, { width: 140, fontSize: 10, color: "#475569" }]}>
                      {row.timeRange}
                    </Text>
                    <Text style={[styles.tdCell, { width: 90, fontWeight: "700" }]}>
                      {row.sfOpen}
                    </Text>
                    <Text style={[styles.tdCell, { width: 100, color: "#059669", fontWeight: "800" }]}>
                      {row.receivedBags > 0 ? `+${row.receivedBags}` : "-"}
                    </Text>
                    <Text style={[styles.tdCell, { width: 85, color: "#2563EB", fontWeight: "700" }]}>
                      {row.feedDay}
                    </Text>
                    <Text style={[styles.tdCell, { width: 85, color: "#2563EB", fontWeight: "700" }]}>
                      {row.feedNight}
                    </Text>
                    <View style={{ width: 95, alignItems: "center" }}>
                      <View style={styles.usedBadge}>
                        <Text style={styles.usedBadgeText}>{row.usedBags}</Text>
                      </View>
                    </View>
                    <View style={{ width: 95, alignItems: "center" }}>
                      <View style={styles.balanceBadge}>
                        <Text style={styles.balanceBadgeText}>{row.remainingBags}</Text>
                      </View>
                    </View>
                    <Text style={[styles.tdCell, { width: 140, textAlign: "left", paddingLeft: 8, fontSize: 11, color: "#334155" }]}>
                      {row.remarks || row.receivedBrand || "-"}
                    </Text>
                    <View style={{ width: 55, alignItems: "center", justifyContent: "center" }}>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleDeleteFeedRow(row)}
                        style={styles.deleteIconBtn}
                      >
                        <Ionicons name="trash-outline" size={16} color="#DC2626" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}

                {/* Table Footer */}
                <View style={styles.tableFooter}>
                  <Text style={[styles.tfCell, { width: 355, textAlign: "right", paddingRight: 10 }]}>
                    {tx("TOTALS (KUL HISAB):", "KUL HISAB:")}
                  </Text>
                  <Text style={[styles.tfCell, { width: 90 }]}>-</Text>
                  <Text style={[styles.tfCell, { width: 100, color: "#059669" }]}>
                    {feedLog.reduce((acc, f) => acc + f.receivedBags, 0)} {tx("Bags", "Borian")}
                  </Text>
                  <Text style={[styles.tfCell, { width: 85, color: "#2563EB" }]}>{totalFeedDayAll}</Text>
                  <Text style={[styles.tfCell, { width: 85, color: "#2563EB" }]}>{totalFeedNightAll}</Text>
                  <Text style={[styles.tfCell, { width: 95, color: "#DC2626" }]}>{totalFeed24hAll} {tx("Bags", "Borian")}</Text>
                  <Text style={[styles.tfCell, { width: 95, color: "#059669" }]}>{currentFeedStock} {tx("Bags", "Borian")}</Text>
                  <Text style={[styles.tfCell, { width: 195 }]}>-</Text>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      )}

      {/* ========================================================================= */}
      {/* SECTION 2: CHOOZA CALCULATION */}
      {/* ========================================================================= */}
      {activeTab === "chooza" && (
        <View style={styles.portionWrapper}>
          {/* Chooza Form Card */}
          <View style={styles.registerTopFormCard}>
            <View style={styles.formHeaderRow}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <MaterialCommunityIcons name="bird" size={22} color="#1E40AF" />
                  <Text style={[styles.formMainTitle, { color: "#1E40AF" }]}>
                    {tx("Chooza & Mortality Calculation Form", "Chooza Aur Amwaat Ka Form")}
                  </Text>
                  <View style={[styles.notebookBadge, { borderColor: "#2563EB", backgroundColor: "#EFF6FF" }]}>
                    <Text style={[styles.notebookBadgeText, { color: "#2563EB" }]}>{tx("Flock Count", "Chooza Count")}</Text>
                  </View>
                </View>

              </View>

              <TouchableOpacity
                onPress={() => setShowChoozaForm(!showChoozaForm)}
                style={styles.toggleFormBtn}
              >
                <Ionicons
                  name={showChoozaForm ? "chevron-up" : "chevron-down"}
                  size={16}
                  color="#0F172A"
                  style={{ marginRight: 4 }}
                />
                <Text style={styles.toggleFormText}>
                  {showChoozaForm ? tx("Hide Form", "Form Chhupayein") : tx("+ Open Chooza Form", "+ Naya Chooza Form Kholein")}
                </Text>
              </TouchableOpacity>
            </View>

            {showChoozaForm && (
              <View style={{ marginTop: 14 }}>
                {/* 1. Tareekh & Din */}
                <View style={[styles.formSectionHeader, { borderLeftColor: "#2563EB" }]}>
                  <Text style={styles.formSectionTitle}>{tx("1. Date & Flock Day", "1. Tareekh Aur Choozay Ka Din")}</Text>
                </View>

                <View style={[styles.formRow, { alignItems: "flex-start", gap: 10, marginBottom: 6 }]}>
                  <View style={{ flex: 1.3, minWidth: 0 }}>
                    <DateSelector
                      label={tx("DATE", "TAREEKH")}
                      isoValue={choozaDateISO}
                      formattedValue={choozaDate}
                      showChips={false}
                      containerStyle={{ marginBottom: 0 }}
                      onSelectDate={(iso, formatted) => {
                        setChoozaDateISO(iso);
                        setChoozaDate(formatted);
                        const parts = iso.split("-").map(Number);
                        if (parts.length === 3) {
                          const selectedUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
                          const baseUtc = Date.UTC(2026, 10, 23);
                          const diffDays = Math.round((baseUtc - selectedUtc) / (1000 * 3600 * 24));
                          const calculatedDay = Math.max(1, 28 - diffDays);
                          setChoozaDay(`${calculatedDay}`);
                        }
                      }}
                    />
                  </View>
                  <View style={{ flex: 0.7, minWidth: 95 }}>
                    <FormField
                      label={tx("FLOCK DAY", "CHOOZAY KA DIN")}
                      value={choozaDay}
                      onChangeText={setChoozaDay}
                      placeholder="29"
                      keyboardType="number-pad"
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                </View>

                {/* 2. Shift / Time Range */}
                <TimeRangeSelector
                  start24={choozaTimeStartISO}
                  end24={choozaTimeEndISO}
                  start12={choozaTimeStart}
                  end12={choozaTimeEnd}
                  onSelectTimes={(s24, e24, s12, e12) => {
                    setChoozaTimeStartISO(s24);
                    setChoozaTimeEndISO(e24);
                    setChoozaTimeStart(s12);
                    setChoozaTimeEnd(e12);
                  }}
                />

                {/* 3. Starting Birds Count */}
                <View style={[styles.formSectionHeader, { borderLeftColor: "#2563EB" }]}>
                  <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                    <Text style={styles.formSectionTitle}>{tx("2. Chooza & Mortality", "2. Chooza Aur Amwaat")}</Text>
                  </View>
                  {choozaLog[0] && (
                    <TouchableOpacity
                      onPress={() => setChoozaStartingBirds(`${choozaLog[0].remainingBirds}`)}
                      style={styles.inheritBadgeBlue}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="sparkles" size={11} color="#2563EB" />
                      <Text style={styles.inheritBadgeTextBlue}>
                        {tx("Yesterday Balance:", "Kal Ke Baqi:")} {choozaLog[0].remainingBirds.toLocaleString()}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={[styles.formRow, { gap: 10, alignItems: "flex-end" }]}>
                  <View style={{ flex: 1.3, minWidth: 0 }}>
                    <FormField
                      label={tx("STARTING LIVE BIRDS", "SHURU ZINDA CHOOZA")}
                      value={choozaStartingBirds}
                      onChangeText={setChoozaStartingBirds}
                      placeholder={choozaLog[0] ? `${choozaLog[0].remainingBirds}` : "19135"}
                      keyboardType="number-pad"
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                  <View style={{ flex: 0.7, minWidth: 0 }}>
                    <FormField
                      label={tx("CULLS 'ع' / DISCARDS", "KAAT 'ع'")}
                      value={choozaEs}
                      onChangeText={setChoozaEs}
                      placeholder="0"
                      keyboardType="number-pad"
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                </View>

                {/* Day & Night Mortality */}
                <View style={[styles.formRow, { gap: 10, alignItems: "flex-end", marginTop: 12 }]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <FormField
                      label={tx("DAY MORTALITY", "DIN KI MOUT")}
                      value={choozaMortDay}
                      onChangeText={setChoozaMortDay}
                      placeholder="0"
                      keyboardType="number-pad"
                      textColor="#DC2626"
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <FormField
                      label={tx("NIGHT MORTALITY", "RAAT KI MOUT")}
                      value={choozaMortNight}
                      onChangeText={setChoozaMortNight}
                      placeholder="0"
                      keyboardType="number-pad"
                      textColor="#DC2626"
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                </View>

                {/* Mortality Reason Dropdown */}
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.fieldLabelText}>{tx("MORTALITY REASON", "MOUT KI WAJAH")}</Text>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setShowReasonDropdown(true)}
                    style={[styles.pickerBox, { minHeight: 48, borderColor: "#CBD5E1" }]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                      <View style={[styles.pickerIconCircleBlue, { backgroundColor: "#1E40AF", width: 28, height: 28, borderRadius: 14 }]}>
                        <Ionicons name="list" size={15} color="#FFFFFF" />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.pickerValueBig, { fontSize: 14 }]} numberOfLines={1}>
                          {choozaDeathReason || "Normal"}
                        </Text>
                        <Text style={styles.pickerValueSub} numberOfLines={1}>
                          {tx("Tap to select reason from list", "List se wajah chunne ke liye dabayein")}
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.pickerBadgeGreen, { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }]}>
                      <Text style={[styles.pickerBadgeTextGreen, { color: "#1E40AF" }]}>{tx("SELECT", "LIST")}</Text>
                      <Ionicons name="chevron-down" size={13} color="#1E40AF" />
                    </View>
                  </TouchableOpacity>

                  {isCustomReason && (
                    <View style={{ marginTop: 10 }}>
                      <FormField
                        label={tx("ENTER CUSTOM REASON / NOTES", "TAFSEEL / WAJAH LIKHEIN")}
                        value={customReasonNote}
                        onChangeText={(txt) => {
                          setCustomReasonNote(txt);
                          setChoozaDeathReason(txt);
                        }}
                        placeholder={tx("Type specific reason here...", "Khas wajah ya note yahan likhein...")}
                        containerStyle={{ marginBottom: 0 }}
                      />
                    </View>
                  )}
                </View>

                {/* Chooza Live Preview Box */}
                <View style={styles.calcSummaryBoxDark}>
                  <View style={styles.calcSummaryRow}>
                    <Text style={styles.calcLabel}>{tx("Today's 24h Mortality (Day + Night):", "Aaj Ki 24h Amwaat (Din + Raat):")}</Text>
                    <Text style={[styles.calcValBold, { color: "#DC2626" }]}>
                      {numChoozaMort24h} {tx("Birds", "Choozay")} ({numChoozaMortDay} {tx("Day", "Din")} + {numChoozaMortNight} {tx("Night", "Raat")})
                    </Text>
                  </View>
                  <View style={styles.calcSummaryRow}>
                    <Text style={styles.calcLabel}>{tx("Cumulative Total Mortality:", "Ab Tak Kul Amwaat:")}</Text>
                    <Text style={[styles.calcValBold, { color: "#DC2626" }]}>{numTotalMortCumulative} {tx("Birds", "Choozay")}</Text>
                  </View>
                  <View style={[styles.calcSummaryRow, styles.calcBorderTop]}>
                    <Text style={[styles.calcLabel, { fontWeight: "800", color: "#0F172A" }]}>
                      {tx("CLOSING LIVE BIRDS:", "BAQI ZINDA CHOOZA:")}
                    </Text>
                    <Text style={[styles.calcValBold, { color: "#2563EB", fontSize: 16 }]}>
                      {numChoozaSurviving.toLocaleString()} {tx("Birds", "Choozay")}
                    </Text>
                  </View>
                </View>

                {/* Submit Chooza Calculation */}
                <TouchableOpacity
                  onPress={handleSaveChoozaCalculation}
                  style={[styles.submitRegisterBtn, { backgroundColor: "#1E40AF", borderColor: "#1D4ED8" }]}
                >
                  <Ionicons name="checkmark-done-circle" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
                  <Text style={styles.submitRegisterBtnText}>{tx("Save Chooza Calculation", "Chooza Hisab Save Karein")}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Chooza Table Toolbar */}
          <View style={styles.tableToolbar}>
            <View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={styles.tableTitle}>{tx("Chooza & Mortality Register Table", "Chooza Aur Amwaat Register Table")}</Text>
                <View style={[styles.recordBadgeDark, { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }]}>
                  <Text style={[styles.recordBadgeTextDark, { color: "#1E40AF" }]}>{choozaLog.length} {tx("Records", "Entries")}</Text>
                </View>
              </View>
              <Text style={styles.tableSub}>
                {tx("Flock placement, daily mortalities, and surviving count", "Shuru chooza, rozana amwaat aur zinda choozay ka hisab")}
              </Text>
            </View>

            <TouchableOpacity
              onPress={handleExportChoozaPDF}
              style={[styles.actionBtnPrimaryDark, { backgroundColor: "#1E40AF" }]}
            >
              <Ionicons name="print-outline" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
              <Text style={styles.actionBtnTextWhite}>{tx("Export Chooza PDF", "Chooza PDF Report")}</Text>
            </TouchableOpacity>
          </View>

          {/* Chooza Scrollable Table */}
          <View style={styles.tableContainer}>
            <ScrollView horizontal showsHorizontalScrollIndicator={true}>
              <View style={{ minWidth: 1050 }}>
                {/* Table Header */}
                <View style={[styles.tableHeadChooza, { backgroundColor: "#1E40AF" }]}>
                  <Text style={[styles.thCell, { width: 40 }]}>#</Text>
                  <Text style={[styles.thCell, { width: 110 }]}>{tx("DATE", "TAREEKH")}</Text>
                  <Text style={[styles.thCell, { width: 65 }]}>{tx("DAY", "DIN")}</Text>
                  <Text style={[styles.thCell, { width: 140 }]}>{tx("TIME", "WAQT")}</Text>
                  <Text style={[styles.thCell, { width: 110 }]}>{tx("STARTING BIRDS", "SHURU CHOOZA")}</Text>
                  <Text style={[styles.thCell, { width: 85 }]}>{tx("DAY MORT", "DIN MOUT")}</Text>
                  <Text style={[styles.thCell, { width: 85 }]}>{tx("NIGHT MORT", "RAAT MOUT")}</Text>
                  <Text style={[styles.thCell, { width: 95 }]}>{tx("24H MORT", "24H MOUT")}</Text>
                  <Text style={[styles.thCell, { width: 65 }]}>{tx("CULLS 'ع'", "KAAT 'ع'")}</Text>
                  <Text style={[styles.thCell, { width: 160, textAlign: "left", paddingLeft: 8 }]}>{tx("REASON / NOTES", "MOUT KI WAJAH")}</Text>
                  <Text style={[styles.thCell, { width: 110 }]}>{tx("SURVIVING BIRDS", "ZINDA CHOOZA")}</Text>
                  <Text style={[styles.thCell, { width: 55 }]}>{tx("ACT", "ACT")}</Text>
                </View>

                {/* Table Rows */}
                {choozaLog.map((row, index) => (
                  <View
                    key={row.id}
                    style={[
                      styles.tableRow,
                      { backgroundColor: index % 2 === 0 ? "#FFFFFF" : "#F8FAFC" },
                    ]}
                  >
                    <Text style={[styles.tdCell, { width: 40, color: "#64748B", fontWeight: "600" }]}>
                      {index + 1}
                    </Text>
                    <Text style={[styles.tdCell, { width: 110, fontWeight: "800" }]}>
                      {row.date}
                    </Text>
                    <View style={{ width: 65, alignItems: "center" }}>
                      <View style={styles.dayPill}>
                        <Text style={styles.dayPillText}>{row.dayNumber}</Text>
                      </View>
                    </View>
                    <Text style={[styles.tdCell, { width: 140, fontSize: 10, color: "#475569" }]}>
                      {row.timeRange}
                    </Text>
                    <Text style={[styles.tdCell, { width: 110, fontWeight: "700" }]}>
                      {row.chicksPlaced.toLocaleString()}
                    </Text>
                    <Text style={[styles.tdCell, { width: 85, color: "#DC2626", fontWeight: "700" }]}>
                      {row.mortDay}
                    </Text>
                    <Text style={[styles.tdCell, { width: 85, color: "#DC2626", fontWeight: "700" }]}>
                      {row.mortNight}
                    </Text>
                    <View style={{ width: 95, alignItems: "center" }}>
                      <View style={styles.mortBadge}>
                        <Text style={styles.mortBadgeText}>{row.totalMort24h}</Text>
                      </View>
                    </View>
                    <Text style={[styles.tdCell, { width: 65, fontWeight: "700" }]}>
                      {row.es || "-"}
                    </Text>
                    <Text style={[styles.tdCell, { width: 160, textAlign: "left", paddingLeft: 8, fontSize: 11, color: "#334155" }]}>
                      {row.deathReason}
                    </Text>
                    <View style={{ width: 110, alignItems: "center" }}>
                      <View style={styles.liveBadge}>
                        <Text style={styles.liveBadgeText}>{row.remainingBirds.toLocaleString()}</Text>
                      </View>
                    </View>
                    <View style={{ width: 55, alignItems: "center", justifyContent: "center" }}>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleDeleteChoozaRow(row)}
                        style={styles.deleteIconBtn}
                      >
                        <Ionicons name="trash-outline" size={16} color="#DC2626" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}

                {/* Table Footer */}
                <View style={styles.tableFooter}>
                  <Text style={[styles.tfCell, { width: 355, textAlign: "right", paddingRight: 10 }]}>
                    {tx("TOTALS (KUL HISAB):", "KUL HISAB:")}
                  </Text>
                  <Text style={[styles.tfCell, { width: 110 }]}>19,888 {tx("Placed", "Shuru")}</Text>
                  <Text style={[styles.tfCell, { width: 85, color: "#DC2626" }]}>{totalChoozaMortDayAll}</Text>
                  <Text style={[styles.tfCell, { width: 85, color: "#DC2626" }]}>{totalChoozaMortNightAll}</Text>
                  <Text style={[styles.tfCell, { width: 95, color: "#B91C1C" }]}>{totalChoozaMort24hAll} {tx("Dead", "Mout")}</Text>
                  <Text style={[styles.tfCell, { width: 65 }]}>-</Text>
                  <Text style={[styles.tfCell, { width: 160 }]}>-</Text>
                  <Text style={[styles.tfCell, { width: 110, color: "#059669" }]}>{currentLiveBirds.toLocaleString()} {tx("Live", "Zinda")}</Text>
                  <Text style={[styles.tfCell, { width: 55 }]}>-</Text>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      )}

      {/* ========================================================================= */}
      {/* SECTION 3: DOCTOR & MEDICINE (2 DISTINCT ACTION BUTTONS) */}
      {/* ========================================================================= */}
      {activeTab === "doctor" && (
        <View style={styles.portionWrapper}>
          {/* Top 2 Action Buttons as requested */}
          <View style={styles.doctorActionBtnRow}>
            {/* Action 1: Add Doctor Information */}
            <TouchableOpacity
              onPress={() => setShowAddDoctorModal(true)}
              style={styles.doctorHeaderActionBtn}
            >
              <Ionicons name="person-add" size={17} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text style={styles.doctorHeaderActionBtnText}>
                {tx("+ Add Doctor Information", "+ Doctor Ki Maloomat")}
              </Text>
            </TouchableOpacity>

            {/* Action 2: Add Medicine About Chooza */}
            <TouchableOpacity
              onPress={() => setShowAddMedicineModal(true)}
              style={styles.medicineHeaderActionBtn}
            >
              <MaterialCommunityIcons name="pill" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text style={styles.medicineHeaderActionBtnText}>
                {tx("+ Add Medicine About Chooza", "+ Choozay Ki Dawaai")}
              </Text>
            </TouchableOpacity>
          </View>

          {/* 1. ON-CALL DOCTORS DIRECTORY CARDS */}
          <View style={styles.doctorSectionCard}>
            <View style={styles.doctorSectionCardHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <MaterialCommunityIcons name="stethoscope" size={20} color="#7C3AED" />
                <Text style={styles.doctorSectionCardTitle}>{tx("On-Call Veterinary Doctors", "Rabtay Ke Liye Doctors")}</Text>
                <View style={styles.recordBadgePurple}>
                  <Text style={styles.recordBadgeTextPurple}>{doctorsList.length} {tx("Doctors", "Doctors")}</Text>
                </View>
              </View>

            </View>

            <View style={styles.doctorCardsGrid}>
              {doctorsList.map((doc) => (
                <View key={doc.id} style={styles.doctorSingleCard}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.docCardName}>{doc.name}</Text>
                      <Text style={styles.docCardSpec}>{doc.specialization}</Text>
                      <Text style={styles.docCardHours}>⏰ {doc.availableHours}</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleDeleteDoctorContact(doc)}
                      style={styles.deleteIconBtn}
                    >
                      <Ionicons name="trash-outline" size={15} color="#DC2626" />
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    onPress={() => handleCallDoctor(doc.phone, doc.name)}
                    style={styles.docCallBtnBig}
                  >
                    <Ionicons name="call" size={14} color="#FFFFFF" style={{ marginRight: 6 }} />
                    <Text style={styles.docCallBtnBigText}>{tx(`Direct Call (${doc.phone})`, `Direct Call (${doc.phone})`)}</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>

          {/* 2. CHOOZA DISEASE & MEDICINE GUIDE TABLE */}
          <View style={[styles.tableToolbar, { marginTop: 14 }]}>
            <View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={styles.tableTitle}>{tx("Chooza Disease & Treatment Guide", "Choozay Ki Bimari & Dawaai Guide")}</Text>
                <View style={styles.recordBadgePurple}>
                  <Text style={styles.recordBadgeTextPurple}>{filteredMedicalList.length} {tx("Guides", "Tafseelat")}</Text>
                </View>
              </View>

            </View>

            <TouchableOpacity
              onPress={handleExportMedicalPDF}
              style={styles.actionBtnPrimaryPurple}
            >
              <Ionicons name="print-outline" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
              <Text style={styles.actionBtnTextWhite}>{tx("Export Medical PDF", "Tibbi PDF Report")}</Text>
            </TouchableOpacity>
          </View>

          {/* Quick Search */}
          <View style={styles.searchBarBox}>
            <Ionicons name="search" size={18} color="#64748B" style={{ marginRight: 8 }} />
            <TextInput
              value={searchDiseaseQuery}
              onChangeText={setSearchDiseaseQuery}
              placeholder={tx("Search disease or medicine (e.g. CRD, Colistin, Heat)...", "Bimari ya dawaai talash karein (e.g. CRD, Saans, Colistin)...")}
              placeholderTextColor="#64748B"
              style={styles.innerTextInput}
            />
            {searchDiseaseQuery ? (
              <TouchableOpacity onPress={() => setSearchDiseaseQuery("")}>
                <Ionicons name="close-circle" size={18} color="#64748B" />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* SPREADSHEET MEDICINE GUIDE TABLE */}
          <View style={styles.tableContainer}>
            <ScrollView horizontal showsHorizontalScrollIndicator={true}>
              <View style={{ minWidth: 960 }}>
                {/* Table Header */}
                <View style={styles.tableHeadPurple}>
                  <Text style={[styles.thCell, { width: 45 }]}>#</Text>
                  <Text style={[styles.thCell, { width: 190, textAlign: "left", paddingLeft: 8 }]}>{tx("DISEASE NAME", "BIMARI KA NAAM")}</Text>
                  <Text style={[styles.thCell, { width: 230, textAlign: "left", paddingLeft: 8 }]}>{tx("PRESCRIBED MEDICINE", "TAJWEEZ KARDA DAWAAI")}</Text>
                  <Text style={[styles.thCell, { width: 220, textAlign: "left", paddingLeft: 8 }]}>{tx("DOSAGE & USAGE", "TAREEQA-E-ISTEMAAL")}</Text>
                  <Text style={[styles.thCell, { width: 170, textAlign: "left", paddingLeft: 8 }]}>{tx("CONSULTANT DOCTOR", "DOCTOR KA NAAM")}</Text>
                  <Text style={[styles.thCell, { width: 110 }]}>{tx("CONTACT", "RABTA")}</Text>
                  <Text style={[styles.thCell, { width: 60 }]}>{tx("DEL", "DEL")}</Text>
                </View>

                {/* Table Rows */}
                {filteredMedicalList.map((row, index) => (
                  <View
                    key={row.id}
                    style={[
                      styles.tableRow,
                      { backgroundColor: index % 2 === 0 ? "#FFFFFF" : "#F8FAFC" },
                    ]}
                  >
                    <Text style={[styles.tdCell, { width: 45, color: "#64748B", fontWeight: "600" }]}>
                      {index + 1}
                    </Text>
                    <View style={{ width: 190, paddingLeft: 8 }}>
                      <Text style={{ fontSize: 12, fontWeight: "800", color: "#0F172A" }}>
                        {row.diseaseName}
                      </Text>
                    </View>
                    <View style={{ width: 230, paddingLeft: 8 }}>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: "#7C3AED" }}>
                        {row.medicineSolution}
                      </Text>
                    </View>
                    <View style={{ width: 220, paddingLeft: 8 }}>
                      <Text style={{ fontSize: 11, color: "#475569" }}>
                        {row.instructions}
                      </Text>
                    </View>
                    <View style={{ width: 170, paddingLeft: 8 }}>
                      <Text style={{ fontSize: 12, fontWeight: "600", color: "#334155" }}>
                        {row.doctorName}
                      </Text>
                      <Text style={{ fontSize: 10, color: "#64748B" }}>
                        {row.doctorPhone}
                      </Text>
                    </View>
                    <View style={{ width: 110, alignItems: "center" }}>
                      <TouchableOpacity
                        onPress={() => handleCallDoctor(row.doctorPhone, row.doctorName)}
                        style={styles.tableCallBtn}
                      >
                        <Ionicons name="call" size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
                        <Text style={styles.tableCallBtnText}>{tx("Call", "Call")}</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={{ width: 60, alignItems: "center", justifyContent: "center" }}>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleDeleteDoctorRow(row)}
                        style={styles.deleteIconBtn}
                      >
                        <Ionicons name="trash-outline" size={16} color="#DC2626" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        </View>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: ADD DOCTOR INFORMATION */}
      {/* ========================================================================= */}
      <Modal
        visible={showAddDoctorModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowAddDoctorModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={[styles.modalHeader, { backgroundColor: "#7C3AED" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Ionicons name="person-add" size={20} color="#FFFFFF" />
                <Text style={styles.modalTitle}>{tx("Add Doctor Information", "Doctor Ki Maloomat Shamil Karein")}</Text>
              </View>
              <TouchableOpacity onPress={() => setShowAddDoctorModal(false)}>
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: 14 }}>
              <FormField
                label={tx("Doctor Name", "Doctor Ka Naam")}
                value={newDocName}
                onChangeText={setNewDocName}
                placeholder="Dr. Ahsan (Poultry Specialist)"
              />

              <FormField
                label={tx("Phone Number", "Phone Number")}
                value={newDocPhone}
                onChangeText={setNewDocPhone}
                placeholder="0300-5551234"
                keyboardType="phone-pad"
              />

              <FormField
                label={tx("Specialization / Specialty", "Shoba / Specialization")}
                value={newDocSpec}
                onChangeText={setNewDocSpec}
                placeholder="Poultry Specialist / Broiler Consultant"
              />

              <FormField
                label={tx("Available Hours / Clinic", "Auqaat-e-Kaar")}
                value={newDocHours}
                onChangeText={setNewDocHours}
                placeholder="08:00 AM - 10:00 PM (Emergency 24/7)"
              />

              <View style={styles.modalActionRow}>
                <TouchableOpacity
                  onPress={() => setShowAddDoctorModal(false)}
                  style={styles.modalCancelBtn}
                >
                  <Text style={styles.modalCancelText}>{tx("Cancel", "Radd Karein")}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleSaveDoctorContact}
                  style={styles.modalSaveBtnPurple}
                >
                  <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text style={styles.modalSaveText}>{tx("Save Doctor", "Doctor Save Karein")}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 2: ADD MEDICINE ABOUT CHOOZA */}
      {/* ========================================================================= */}
      <Modal
        visible={showAddMedicineModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowAddMedicineModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={[styles.modalHeader, { backgroundColor: "#065F46" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <MaterialCommunityIcons name="pill" size={20} color="#FFFFFF" />
                <Text style={styles.modalTitle}>{tx("Add Medicine About Chooza", "Choozay Ki Dawaai Shamil Karein")}</Text>
              </View>
              <TouchableOpacity onPress={() => setShowAddMedicineModal(false)}>
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: 14 }}>
              <FormField
                label={tx("Disease Name", "Bimari Ka Naam")}
                value={newMedDisease}
                onChangeText={setNewMedDisease}
                placeholder="e.g. CRD / Saans Ka Masla, Heat Stress, E.Coli"
              />

              <FormField
                label={tx("Prescribed Medicine / Solution", "Tajweez Karda Dawaai / Solution")}
                value={newMedSolution}
                onChangeText={setNewMedSolution}
                placeholder="e.g. Ventilin + Mucolator + Respifine"
                textColor="#059669"
              />

              <FormField
                label={tx("Dosage & Usage Instructions", "Dene Ka Tareeqa / Miqdar")}
                value={newMedDosage}
                onChangeText={setNewMedDosage}
                placeholder="Subah ke 200L taza paani mein 3 din musalsal"
              />

              <View style={styles.formRow}>
                <FormField
                  label={tx("Consultant Doctor", "Doctor Ka Naam")}
                  value={newMedDoctorName}
                  onChangeText={setNewMedDoctorName}
                  placeholder="Dr. Ahsan"
                  containerStyle={{ flex: 1, marginRight: 10, marginBottom: 0 }}
                />
                <FormField
                  label={tx("Doctor Phone", "Doctor Phone")}
                  value={newMedDoctorPhone}
                  onChangeText={setNewMedDoctorPhone}
                  placeholder="0300-5551234"
                  keyboardType="phone-pad"
                  containerStyle={{ flex: 1, marginBottom: 0 }}
                />
              </View>

              <View style={styles.modalActionRow}>
                <TouchableOpacity
                  onPress={() => setShowAddMedicineModal(false)}
                  style={styles.modalCancelBtn}
                >
                  <Text style={styles.modalCancelText}>{tx("Cancel", "Radd Karein")}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleSaveMedicineGuide}
                  style={styles.modalSaveBtnGreen}
                >
                  <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text style={styles.modalSaveText}>{tx("Save Medicine Guide", "Dawaai Save Karein")}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL: MORTALITY REASON DROPDOWN MODAL */}
      {/* ========================================================================= */}
      <Modal
        visible={showReasonDropdown}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowReasonDropdown(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 440 }]}>
            <View style={[styles.modalHeader, { backgroundColor: "#1E40AF" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons name="list-circle" size={20} color="#FFFFFF" />
                <Text style={styles.modalTitle}>{tx("Select Mortality Reason", "Mout Ki Wajah Chunein")}</Text>
              </View>
              <TouchableOpacity onPress={() => setShowReasonDropdown(false)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: 14, maxHeight: 420 }}>
              {MORTALITY_REASONS.map((r, idx) => {
                const reasonLabel = isUrdu ? r.ur : r.en;
                const isSelected = choozaDeathReason === reasonLabel || (r.en === "Other / Custom" && isCustomReason);
                return (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => {
                      if (r.en === "Other / Custom") {
                        setIsCustomReason(true);
                        setChoozaDeathReason(customReasonNote || (isUrdu ? "Koi Aur Wajah" : "Other / Custom"));
                      } else {
                        setIsCustomReason(false);
                        setChoozaDeathReason(reasonLabel);
                      }
                      setShowReasonDropdown(false);
                    }}
                    style={[
                      styles.reasonOptionItem,
                      isSelected && styles.reasonOptionItemActive,
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <Ionicons
                        name={r.icon as any}
                        size={18}
                        color={isSelected ? "#1E40AF" : "#64748B"}
                      />
                      <Text
                        style={[
                          styles.reasonOptionText,
                          isSelected && styles.reasonOptionTextActive,
                        ]}
                      >
                        {reasonLabel}
                      </Text>
                    </View>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={18} color="#2563EB" />
                    ) : (
                      <Ionicons name="chevron-forward" size={14} color="#CBD5E1" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* 4. UNIVERSAL DELETE CONFIRMATION MODAL (100% RELIABLE ON WEB & MOBILE) */}
      {/* ========================================================================= */}
      <Modal
        visible={!!deleteTarget}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 460, padding: 0, overflow: "hidden" }]}>
            <View style={[styles.modalHeader, { backgroundColor: "#DC2626" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons name="trash" size={20} color="#FFFFFF" />
                <Text style={styles.modalTitle}>{tx("Delete Record?", "Record Delete Karein?")}</Text>
              </View>
              <TouchableOpacity onPress={() => setDeleteTarget(null)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={{ padding: 20 }}>
              <Text style={{ fontSize: 16, fontWeight: "800", color: "#0F172A", marginBottom: 6 }}>
                {deleteTarget?.title}
              </Text>
              {deleteTarget?.subtitle ? (
                <Text style={{ fontSize: 13, color: "#64748B", marginBottom: 14, lineHeight: 18 }}>
                  {deleteTarget.subtitle}
                </Text>
              ) : null}

              <View style={{ backgroundColor: "#FEF2F2", padding: 12, borderRadius: 8, borderWidth: 1, borderColor: "#FECACA", marginBottom: 20 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#B91C1C", lineHeight: 18 }}>
                  {tx(
                    "⚠️ Are you sure you want to delete this record? This action cannot be undone.",
                    "⚠️ Kya aap waqai is record ko table se hatana chahtay hain? Yeh amal wapas nahi laya ja sake ga."
                  )}
                </Text>
              </View>

              <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                <TouchableOpacity
                  onPress={() => setDeleteTarget(null)}
                  style={styles.modalCancelBtn}
                >
                  <Text style={styles.modalCancelText}>{tx("No, Cancel", "Nahi, Radd Karein")}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleExecuteDelete}
                  style={styles.modalSaveBtnRed}
                >
                  <Ionicons name="trash-outline" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text style={styles.modalSaveText}>{tx("Yes, Delete", "Haan, Delete Karein")}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

// =========================================================================
// HIGH-END ENTERPRISE TABLE & SCREEN STYLES
// =========================================================================
const styles = StyleSheet.create({
  container: {
    paddingBottom: 90,
  },
  topHeaderCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    backgroundColor: "#065F46",
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  farmTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  userRoleText: {
    color: "#D1FAE5",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  batchBadge: {
    backgroundColor: "#047857",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#10B981",
    flexShrink: 0,
  },
  batchBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  kpiRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    padding: 10,
    borderLeftWidth: 4,
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#64748B",
  },
  kpiValue: {
    fontSize: 17,
    fontWeight: "900",
    marginVertical: 2,
  },
  kpiSub: {
    fontSize: 10,
    color: "#94A3B8",
  },
  quickCallPill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#7C3AED",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 3,
  },
  quickCallText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  // 3-BUTTON SECTION SWITCHER (IMAGE 1 FORMAT)
  sectionTabBtnGroup: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
    flexWrap: "wrap",
  },
  sectionTabBtn: {
    flex: 1,
    minWidth: 100,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  sectionTabBtnInactive: {
    backgroundColor: "#FFFFFF",
    borderColor: "#CBD5E1",
  },
  sectionTabBtnActiveFeed: {
    backgroundColor: "#059669",
    borderColor: "#047857",
  },
  sectionTabBtnActiveChooza: {
    backgroundColor: "#2563EB",
    borderColor: "#1D4ED8",
  },
  sectionTabBtnActiveDoctor: {
    backgroundColor: "#7C3AED",
    borderColor: "#6D28D9",
  },
  sectionTabBtnText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#334155",
  },
  sectionTabBtnTextActive: {
    color: "#FFFFFF",
  },
  // DOCTOR TOP ACTION BUTTONS
  doctorActionBtnRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
    flexWrap: "wrap",
  },
  doctorHeaderActionBtn: {
    flex: 1,
    minWidth: 160,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#7C3AED",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    shadowColor: "#7C3AED",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  doctorHeaderActionBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  medicineHeaderActionBtn: {
    flex: 1,
    minWidth: 160,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#059669",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    shadowColor: "#059669",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  medicineHeaderActionBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  // DOCTOR SECTION CARDS
  doctorSectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    padding: 14,
    marginBottom: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  doctorSectionCardHeader: {
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingBottom: 10,
    marginBottom: 12,
  },
  doctorSectionCardTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  doctorSectionCardSub: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },
  doctorCardsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  doctorSingleCard: {
    flex: 1,
    minWidth: 260,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    padding: 12,
  },
  docCardName: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  docCardSpec: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },
  docCardHours: {
    fontSize: 10,
    color: "#475569",
    marginTop: 4,
  },
  docCallBtnBig: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#059669",
    borderRadius: 6,
    paddingVertical: 7,
    marginTop: 10,
  },
  docCallBtnBigText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  // COMMON STYLES
  portionWrapper: {
    marginTop: 2,
  },
  tableToolbar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    marginBottom: 10,
    flexWrap: "wrap",
    gap: 8,
  },
  tableTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  tableSub: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 1,
  },
  recordBadgeGreen: {
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  recordBadgeTextGreen: {
    fontSize: 11,
    fontWeight: "700",
    color: "#065F46",
  },
  recordBadgeDark: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  recordBadgeTextDark: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1E293B",
  },
  inheritBadgeGreen: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  inheritBadgeTextGreen: {
    fontSize: 10,
    fontWeight: "700",
    color: "#059669",
  },
  inheritBadgeBlue: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  inheritBadgeTextBlue: {
    fontSize: 10,
    fontWeight: "700",
    color: "#2563EB",
  },
  recordBadgePurple: {
    backgroundColor: "#F5F3FF",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#DDD6FE",
  },
  recordBadgeTextPurple: {
    fontSize: 11,
    fontWeight: "700",
    color: "#7C3AED",
  },
  actionBtnPrimaryGreen: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#059669",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
  },
  actionBtnPrimaryDark: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1E293B",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
  },
  actionBtnPrimaryPurple: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#7C3AED",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
  },
  actionBtnTextWhite: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  tableContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  tableHeadFeed: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#065F46",
    paddingVertical: 9,
    paddingHorizontal: 6,
  },
  tableHeadChooza: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0F172A",
    paddingVertical: 9,
    paddingHorizontal: 6,
  },
  tableHeadPurple: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#6D28D9",
    paddingVertical: 9,
    paddingHorizontal: 6,
  },
  thCell: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
    textAlign: "center",
    letterSpacing: 0.4,
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    minHeight: 40,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  tdCell: {
    fontSize: 11,
    color: "#1E293B",
    textAlign: "center",
  },
  dayPill: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  dayPillText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#334155",
  },
  usedBadge: {
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  usedBadgeText: {
    color: "#DC2626",
    fontSize: 11,
    fontWeight: "800",
  },
  balanceBadge: {
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  balanceBadgeText: {
    color: "#059669",
    fontSize: 11,
    fontWeight: "800",
  },
  mortBadge: {
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#FCA5A5",
  },
  mortBadgeText: {
    color: "#B91C1C",
    fontSize: 11,
    fontWeight: "800",
  },
  liveBadge: {
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  liveBadgeText: {
    color: "#1E40AF",
    fontSize: 11,
    fontWeight: "800",
  },
  deleteIconBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as any) : {}),
  },
  tableCallBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#059669",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  tableCallBtnText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  tableFooter: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderTopWidth: 2,
    borderTopColor: "#CBD5E1",
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  tfCell: {
    fontSize: 11,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "center",
  },
  searchBarBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  fieldLabelText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#0F172A",
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  blackInputBox: {
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#CBD5E1",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 48,
    justifyContent: "center",
  },
  inputBoxFocused: {
    borderColor: "#059669",
    borderWidth: 1.5,
    ...(Platform.OS === "web"
      ? ({
        boxShadow: "0 0 0 3px rgba(5, 150, 105, 0.15)",
      } as any)
      : {}),
  },
  innerTextInput: {
    fontSize: 15,
    fontWeight: "700",
    color: "#000000",
    backgroundColor: "transparent",
    padding: 0,
    margin: 0,
    width: "100%",
    ...(Platform.OS === "web"
      ? ({
        outlineStyle: "none",
      } as any)
      : {}),
  },
  pickerInputText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#000000",
    backgroundColor: "transparent",
    padding: 0,
    margin: 0,
    width: "100%",
    ...(Platform.OS === "web"
      ? ({
        cursor: "pointer",
        outlineStyle: "none",
        border: "none",
      } as any)
      : {}),
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6,
  },
  quickChip: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#CBD5E1",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  quickChipActiveGreen: {
    backgroundColor: "#059669",
    borderColor: "#059669",
  },
  quickChipText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#0F172A",
  },
  quickChipTextActive: {
    color: "#FFFFFF",
  },
  shiftPresetChip: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 6,
    marginBottom: 6,
  },
  shiftPresetChipActive: {
    backgroundColor: "#1E293B",
    borderColor: "#1E293B",
  },
  shiftPresetTitle: {
    fontSize: 11,
    fontWeight: "800",
    color: "#0F172A",
  },
  shiftPresetTitleActive: {
    color: "#FFFFFF",
  },
  shiftPresetDesc: {
    fontSize: 10,
    color: "#64748B",
    marginTop: 1,
  },
  shiftPresetDescActive: {
    color: "#CBD5E1",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  modalContent: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    width: "100%",
    maxWidth: 540,
    maxHeight: "90%",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  modalTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  formRow: {
    flexDirection: "row",
    marginBottom: 12,
  },
  inputTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1E293B",
    marginBottom: 6,
  },
  textInput: {
    borderWidth: 1.5,
    borderStyle: "solid",
    borderColor: "#475569",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#0F172A",
    backgroundColor: "#FFFFFF",
    minHeight: 46,
  },
  calcSummaryBoxGreen: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#A7F3D0",
    borderRadius: 8,
    padding: 12,
    marginVertical: 12,
  },
  calcSummaryBoxDark: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#CBD5E1",
    borderRadius: 8,
    padding: 12,
    marginVertical: 12,
  },
  calcSummaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
    gap: 16,
  },
  calcBorderTop: {
    borderTopWidth: 1,
    borderTopColor: "#CBD5E1",
    paddingTop: 6,
    marginTop: 4,
  },
  calcLabel: {
    fontSize: 12,
    color: "#475569",
    fontWeight: "600",
    flex: 1,
    flexShrink: 1,
  },
  calcVal: {
    fontSize: 12,
    color: "#0F172A",
    fontWeight: "700",
    textAlign: "right",
    flexShrink: 0,
  },
  calcValBold: {
    fontSize: 13,
    fontWeight: "800",
    textAlign: "right",
    flexShrink: 0,
  },
  modalActionRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 10,
    paddingBottom: 8,
  },
  modalCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  modalCancelText: {
    color: "#475569",
    fontSize: 12,
    fontWeight: "700",
  },
  modalSaveBtnGreen: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#059669",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  modalSaveBtnDark: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0F172A",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  modalSaveBtnPurple: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#7C3AED",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  modalSaveBtnRed: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#DC2626",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  modalSaveBtnBlue: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2563EB",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  modalSaveText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  pickerBox: {
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#CBD5E1",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    overflow: "hidden",
    ...(Platform.OS === "web"
      ? ({
        cursor: "pointer",
        userSelect: "none",
      } as any)
      : {}),
  },
  pickerIconCircleGreen: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#059669",
    alignItems: "center",
    justifyContent: "center",
  },
  pickerIconCircleBlue: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },
  pickerValueBig: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  pickerValueTime: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  pickerValueSub: {
    fontSize: 10,
    color: "#64748B",
    marginTop: 1,
  },
  pickerBadgeGreen: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#059669",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 4,
  },
  pickerBadgeTextGreen: {
    fontSize: 10,
    fontWeight: "800",
    color: "#059669",
  },
  calendarSelectedBanner: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1.5,
    borderColor: "#059669",
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
    alignItems: "center",
  },
  calendarSelectedLabel: {
    fontSize: 11,
    color: "#065F46",
    fontWeight: "700",
  },
  calendarSelectedValue: {
    fontSize: 18,
    fontWeight: "900",
    color: "#065F46",
    marginTop: 2,
  },
  calendarMonthRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  calendarMonthTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  calNavBtn: {
    padding: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
  },
  calendarWeekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#F1F5F9",
    borderRadius: 6,
    paddingVertical: 6,
    marginBottom: 6,
  },
  calWeekCell: {
    flex: 1,
    alignItems: "center",
  },
  calWeekText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#475569",
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
  },
  calDayCellEmpty: {
    width: "14.285%",
    height: 36,
  },
  calDayCell: {
    width: "14.285%",
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    marginVertical: 2,
    ...(Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as any) : {}),
  },
  calDayCellActive: {
    backgroundColor: "#059669",
  },
  calDayText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1E293B",
  },
  calDayTextActive: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  timeClockBanner: {
    backgroundColor: "#EFF6FF",
    borderWidth: 1.5,
    borderColor: "#2563EB",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    alignItems: "center",
  },
  timeClockBannerLabel: {
    fontSize: 11,
    color: "#1E40AF",
    fontWeight: "700",
  },
  timeClockBannerBig: {
    fontSize: 24,
    fontWeight: "900",
    color: "#1E40AF",
    letterSpacing: 1,
    marginTop: 2,
  },
  ampmToggleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as any) : {}),
  },
  ampmToggleBtnActive: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB",
  },
  ampmToggleText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#475569",
  },
  ampmToggleTextActive: {
    color: "#FFFFFF",
  },
  timeNumberGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 6,
  },
  timeNumberBtn: {
    width: "22%",
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as any) : {}),
  },
  timeNumberBtnMinute: {
    width: "22%",
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as any) : {}),
  },
  timeNumberBtnActive: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB",
  },
  timeNumberText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
  },
  timeNumberTextActive: {
    color: "#FFFFFF",
  },
  registerTopFormCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#CBD5E1",
    padding: 14,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  formHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    borderBottomWidth: 1.5,
    borderBottomColor: "#E2E8F0",
    paddingBottom: 10,
  },
  formMainTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#065F46",
    letterSpacing: 0.5,
  },
  formMainSubtitle: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },
  notebookBadge: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#059669",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  notebookBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#059669",
  },
  toggleFormBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#CBD5E1",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  toggleFormText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#0F172A",
  },
  formSectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderLeftWidth: 4,
    borderLeftColor: "#065F46",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 4,
    marginTop: 12,
    marginBottom: 10,
  },
  formSectionTitle: {
    fontSize: 12,
    fontWeight: "900",
    color: "#0F172A",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  formSectionSub: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
  },
  inOutTypeBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#CBD5E1",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  inOutTypeBtnActiveGreen: {
    backgroundColor: "#059669",
    borderColor: "#059669",
  },
  inOutTypeBtnActiveRed: {
    backgroundColor: "#DC2626",
    borderColor: "#DC2626",
  },
  inOutTypeBtnActiveDark: {
    backgroundColor: "#0F172A",
    borderColor: "#0F172A",
  },
  inOutTypeText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#475569",
  },
  inOutTypeTextActive: {
    color: "#FFFFFF",
  },
  submitRegisterBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#065F46",
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#047857",
    paddingVertical: 12,
    paddingHorizontal: 18,
    marginTop: 14,
    shadowColor: "#065F46",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  submitRegisterBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  reasonOptionItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    marginBottom: 8,
  },
  reasonOptionItemActive: {
    borderColor: "#2563EB",
    backgroundColor: "#EFF6FF",
  },
  reasonOptionText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  reasonOptionTextActive: {
    color: "#1E40AF",
    fontWeight: "800",
  },
});
