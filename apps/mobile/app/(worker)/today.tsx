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

// -------------------------------------------------------------------------
// DATE & TIME FORMATTING HELPERS
// -------------------------------------------------------------------------
function getTodayISO(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function calculateFlockDay(iso: string): string {
  const parts = iso.split("-").map(Number);
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    const selectedUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
    const baseUtc = Date.UTC(2026, 10, 23);
    const diffDays = Math.round((selectedUtc - baseUtc) / (1000 * 3600 * 24));
    const calculatedDay = Math.max(1, 28 + diffDays);
    return `${calculatedDay}`;
  }
  return "29";
}

function isoToFormattedDate(iso: string): string {
  const validIso = iso || getTodayISO();
  const parts = validIso.split("-");
  if (parts.length !== 3) return validIso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mIndex = parseInt(parts[1], 10) - 1;
  const month = months[mIndex] || parts[1];
  return `${parts[2]}-${month}-${parts[0]}`;
}

function formattedDateToISO(formatted: string): string {
  if (!formatted) return getTodayISO();
  const trimmed = formatted.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const parts = trimmed.split("-");
  if (parts.length === 3 && parts[2].length === 4) {
    const day = parts[0].padStart(2, "0");
    const year = parts[2];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const mIdx = months.findIndex((m) => m.toLowerCase() === parts[1].toLowerCase());
    if (mIdx !== -1) {
      const month = String(mIdx + 1).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
    const numMonth = parseInt(parts[1], 10);
    if (!isNaN(numMonth) && numMonth >= 1 && numMonth <= 12) {
      return `${year}-${String(numMonth).padStart(2, "0")}-${day}`;
    }
  }
  return getTodayISO();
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
  const { colors, mode } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const parseISOParts = (iso: string) => {
    if (!iso) {
      const now = new Date();
      return { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() };
    }
    const parts = iso.split("-").map(Number);
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      return {
        y: parts[0],
        m: Math.max(0, Math.min(11, parts[1] - 1)),
        d: Math.max(1, Math.min(31, parts[2])),
      };
    }
    const now = new Date();
    return { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() };
  };

  const initial = parseISOParts(currentISO);
  const [viewYear, setViewYear] = useState(initial.y);
  const [viewMonth, setViewMonth] = useState(initial.m);
  const [tempSelectedISO, setTempSelectedISO] = useState(currentISO || getTodayISO());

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

  // Day Selection: Selects date visually, automatically confirms and closes modal instantly
  const handleSelectDay = (cellISO: string) => {
    setTempSelectedISO(cellISO);
    const formatted = isoToFormattedDate(cellISO);
    onSelectDate(cellISO, formatted);
    onClose();
  };

  // Confirm Selection: Applies chosen date to form & closes modal
  const handleConfirmDate = (isoToApply?: string) => {
    const targetISO = isoToApply || tempSelectedISO || currentISO || getTodayISO();
    const formatted = isoToFormattedDate(targetISO);
    onSelectDate(targetISO, formatted);
    onClose();
  };

  return (
    <Modal visible={visible} transparent={true} animationType="fade" onRequestClose={onClose}>
      <View style={[styles.modalOverlay, { zIndex: 9999 }]}>
        <View style={[styles.modalContent, { maxWidth: 400, maxHeight: "94%", backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, zIndex: 10000 }]}>
          {/* Header */}
          <View style={[styles.modalHeader, { backgroundColor: "#065F46", paddingVertical: 10, paddingHorizontal: 14 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="calendar" size={19} color="#FFFFFF" />
              <Text style={styles.modalTitle}>{tx("Select Date", "Tareekh Chunein")}</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              {...(Platform.OS === "web" ? ({ onClick: onClose, cursor: "pointer" } as any) : {})}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={{ maxHeight: 440 }}
            contentContainerStyle={{ padding: 12 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Selected Date Preview Banner */}
            <View style={[styles.calendarSelectedBanner, { backgroundColor: mode === "dark" ? "rgba(16, 185, 129, 0.15)" : "#ECFDF5", borderColor: "#10B981" }]}>
              <Text style={[styles.calendarSelectedLabel, { color: mode === "dark" ? "#A7F3D0" : "#065F46" }]}>{tx("Selected Date:", "Muntakhab Shuda Tareekh:")}</Text>
              <Text style={[styles.calendarSelectedValue, { color: mode === "dark" ? "#6EE7B7" : "#065F46" }]}>
                {isoToFormattedDate(tempSelectedISO)}
              </Text>
            </View>

            {/* Month & Year Navigation */}
            <View style={styles.calendarMonthRow}>
              <TouchableOpacity
                onPress={handlePrevMonth}
                style={[styles.calNavBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                {...(Platform.OS === "web" ? ({ onClick: handlePrevMonth, cursor: "pointer" } as any) : {})}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.calendarMonthTitle, { color: colors.text }]}>
                {monthNames[viewMonth]} {viewYear}
              </Text>
              <TouchableOpacity
                onPress={handleNextMonth}
                style={[styles.calNavBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                {...(Platform.OS === "web" ? ({ onClick: handleNextMonth, cursor: "pointer" } as any) : {})}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="chevron-forward" size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            {/* Weekdays Header */}
            <View style={[styles.calendarWeekRow, { backgroundColor: colors.surface }]}>
              {weekDays.map((wd) => (
                <View key={wd} style={styles.calWeekCell}>
                  <Text style={[styles.calWeekText, { color: colors.textSecondary }]}>{wd}</Text>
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
                      style={[styles.calDayText, { color: colors.text }, isSelected && styles.calDayTextActive]}
                    >
                      {dayNum}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Modal Action Buttons */}
            <View style={[styles.modalActionRow, { marginTop: 10, paddingBottom: 2 }]}>
              <TouchableOpacity
                onPress={onClose}
                {...(Platform.OS === "web" ? ({ onClick: onClose, cursor: "pointer" } as any) : {})}
                style={[styles.modalCancelBtn, { paddingVertical: 7, paddingHorizontal: 14, backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{tx("Cancel", "Radd Karein")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleConfirmDate()}
                {...(Platform.OS === "web" ? ({ onClick: () => handleConfirmDate(), cursor: "pointer" } as any) : {})}
                style={[styles.modalSaveBtnGreen, { paddingVertical: 7, paddingHorizontal: 14 }]}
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
  const { colors, mode } = useTheme();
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
    { label: tx("06:00 AM • Early Morning", "06:00 AM • Subah Sadiq"), h: 6, m: "00", ap: "AM" },
    { label: tx("08:00 AM • Morning", "08:00 AM • Subah"), h: 8, m: "00", ap: "AM" },
    { label: tx("02:00 PM • Afternoon", "02:00 PM • Dopehar"), h: 2, m: "00", ap: "PM" },
    { label: tx("06:00 PM • Evening", "06:00 PM • Sham"), h: 6, m: "00", ap: "PM" },
    { label: tx("09:00 PM • Night", "09:00 PM • Raat"), h: 9, m: "00", ap: "PM" },
    { label: tx("11:59 PM • Midnight", "11:59 PM • Aadhi Raat"), h: 11, m: "59", ap: "PM" },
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
        <View style={[styles.modalContent, { maxWidth: 420, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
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
            <View style={[styles.timeClockBanner, { backgroundColor: mode === "dark" ? "rgba(37, 99, 235, 0.15)" : "#EFF6FF", borderColor: "#2563EB" }]}>
              <Text style={[styles.timeClockBannerLabel, { color: mode === "dark" ? "#93C5FD" : "#1E40AF" }]}>{tx("Selected Time:", "Muntakhab Shuda Waqt:")}</Text>
              <Text style={[styles.timeClockBannerBig, { color: mode === "dark" ? "#60A5FA" : "#1E40AF" }]}>{currentTime12}</Text>
            </View>

            {/* Quick 1-Tap Presets */}
            <Text style={[styles.fieldLabelText, { fontSize: 10, color: colors.text }]}>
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
                      { backgroundColor: colors.surface, borderColor: colors.border },
                      isActive && { backgroundColor: "#2563EB", borderColor: "#2563EB" },
                    ]}
                  >
                    <Text
                      style={[
                        styles.quickChipText,
                        { color: colors.text },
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
            <Text style={[styles.fieldLabelText, { fontSize: 10, color: colors.text }]}>{tx("PERIOD:", "PEHR:")}</Text>
            <View style={{ flexDirection: "row", gap: 10, marginBottom: 12 }}>
              <TouchableOpacity
                onPress={() => setSelectedAmPm("AM")}
                style={[
                  styles.ampmToggleBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                  selectedAmPm === "AM" && styles.ampmToggleBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.ampmToggleText,
                    { color: colors.text },
                    selectedAmPm === "AM" && styles.ampmToggleTextActive,
                  ]}
                >
                  {tx("AM • Morning", "AM • Subah")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setSelectedAmPm("PM")}
                style={[
                  styles.ampmToggleBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                  selectedAmPm === "PM" && styles.ampmToggleBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.ampmToggleText,
                    { color: colors.text },
                    selectedAmPm === "PM" && styles.ampmToggleTextActive,
                  ]}
                >
                  {tx("PM • Afternoon / Night", "PM • Dopehar / Raat")}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Hours Selector Grid */}
            <Text style={[styles.fieldLabelText, { fontSize: 10, color: colors.text }]}>{tx("SELECT HOUR:", "GHANTA CHUNEIN:")}</Text>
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
                      { backgroundColor: colors.surface, borderColor: colors.border },
                      isSelected && styles.timeNumberBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.timeNumberText,
                        { color: colors.text },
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
            <Text style={[styles.fieldLabelText, { fontSize: 10, marginTop: 10, color: colors.text }]}>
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
                      { backgroundColor: colors.surface, borderColor: colors.border },
                      isSelected && styles.timeNumberBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.timeNumberText,
                        { color: colors.text },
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
              <TouchableOpacity onPress={onClose} style={[styles.modalCancelBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{tx("Cancel", "Radd Karein")}</Text>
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
  const { colors, mode } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);
  const [showCalendar, setShowCalendar] = useState(false);

  return (
    <View style={[{ marginBottom: 14 }, containerStyle]}>
      <Text style={[styles.fieldLabelText, { color: colors.text }]}>{label}</Text>

      {/* Pure Touch Picker UI with Sleek Modern Border - Zero TextInput */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setShowCalendar(true)}
        {...(Platform.OS === "web" ? ({ onClick: () => setShowCalendar(true), cursor: "pointer" } as any) : {})}
        style={[styles.pickerBox, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
          <View style={styles.pickerIconCircleGreen}>
            <Ionicons name="calendar" size={17} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.pickerValueBig, { color: colors.text }]} numberOfLines={1}>{formattedValue || isoToFormattedDate(isoValue)}</Text>
            <Text style={[styles.pickerValueSub, { color: colors.textSecondary }]} numberOfLines={1}>{tx("Tap to open Calendar", "Calendar kholne ke liye dabayein")}</Text>
          </View>
        </View>

        <Ionicons name="chevron-down" size={16} color={colors.textSecondary} style={{ marginRight: 4 }} />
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
  const { colors, mode } = useTheme();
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
      <Text style={[styles.fieldLabelText, { color: colors.text }]}>{tx("Time Window Selection:", "Waqt Ki Selection:")}</Text>

      {/* 1-Tap Shift Presets - 4 Equal Size & Equal Space Grid */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
        {shifts.map((s) => {
          const isSelected = start12 === s.s12 && end12 === s.e12;
          return (
            <TouchableOpacity
              key={s.title}
              onPress={() => onSelectTimes(s.s24, s.e24, s.s12, s.e12)}
              {...(Platform.OS === "web" ? ({ onClick: () => onSelectTimes(s.s24, s.e24, s.s12, s.e12), cursor: "pointer" } as any) : {})}
              style={[
                styles.shiftPresetChip,
                {
                  flex: 1,
                  flexBasis: "47%",
                  minWidth: "47%",
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  marginRight: 0,
                  marginBottom: 0,
                  alignItems: "center",
                  justifyContent: "center",
                  paddingVertical: 8,
                },
                isSelected && styles.shiftPresetChipActive,
              ]}
            >
              <Text
                style={[
                  styles.shiftPresetTitle,
                  { color: colors.text, textAlign: "center" },
                  isSelected && styles.shiftPresetTitleActive,
                ]}
              >
                {s.title}
              </Text>
              <Text
                style={[
                  styles.shiftPresetDesc,
                  { color: colors.textSecondary, textAlign: "center" },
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
          <Text style={[styles.fieldLabelText, { fontSize: 10, color: colors.text }]}>{tx("START TIME", "SHURU WAQT")}</Text>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setActivePickerTarget("start")}
            style={[styles.pickerBox, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={styles.pickerIconCircleBlue}>
                <Ionicons name="time" size={16} color="#FFFFFF" />
              </View>
              <View>
                <Text style={[styles.pickerValueTime, { color: colors.text }]}>{start12}</Text>
                <Text style={[styles.pickerValueSub, { color: colors.textSecondary }]}>{tx("Tap to change", "Tabdeel karein")}</Text>
              </View>
            </View>
            <Ionicons name="chevron-down" size={16} color="#2563EB" />
          </TouchableOpacity>
        </View>

        <View style={{ flex: 1 }}>
          <Text style={[styles.fieldLabelText, { fontSize: 10, color: colors.text }]}>{tx("END TIME", "KHATAM WAQT")}</Text>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setActivePickerTarget("end")}
            style={[styles.pickerBox, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={styles.pickerIconCircleBlue}>
                <Ionicons name="time" size={16} color="#FFFFFF" />
              </View>
              <View>
                <Text style={[styles.pickerValueTime, { color: colors.text }]}>{end12}</Text>
                <Text style={[styles.pickerValueSub, { color: colors.textSecondary }]}>{tx("Tap to change", "Tabdeel karein")}</Text>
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
  textColor,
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
  const { colors } = useTheme();
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={[{ marginBottom: 14 }, containerStyle]}>
      {rightHeader ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <Text style={[styles.fieldLabelText, { color: colors.text, marginBottom: 0 }]}>{label}</Text>
          {rightHeader}
        </View>
      ) : (
        <Text style={[styles.fieldLabelText, { color: colors.text }]}>{label}</Text>
      )}
      <View style={[styles.blackInputBox, { backgroundColor: colors.surface, borderColor: isFocused ? colors.primary : colors.border }, isFocused && styles.inputBoxFocused]}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={keyboardType}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          style={[styles.innerTextInput, { color: textColor || colors.text }]}
        />
      </View>
    </View>
  );
}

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
  // 1. DATA STATE & PERSISTENT STORAGE KEYS (ISOLATED PER SHED)
  // -------------------------------------------------------------------------
  const STORAGE_KEY_FEED = `@broiler_farm_feed_log_${assignedShedId}`;
  const STORAGE_KEY_CHOOZA = `@broiler_farm_chooza_log_${assignedShedId}`;
  const STORAGE_KEY_DOCTORS = "@broiler_farm_doctors_list_v2";
  const STORAGE_KEY_MEDICAL = "@broiler_farm_medical_list_v2";
  const STORAGE_KEY_ACTIVE_TAB = `@broiler_farm_today_active_tab_${assignedShedId}`;

  // Default state: Shed 1 has active Cobb 500 flock. Other sheds (Shed 2) are empty by default unless records exist.
  const [feedLog, setFeedLog] = useState<FeedEntry[]>(isShed1 ? INITIAL_FEED_LOG : []);
  const [choozaLog, setChoozaLog] = useState<ChoozaEntry[]>(isShed1 ? INITIAL_CHOOZA_LOG : []);
  const [doctorsList, setDoctorsList] = useState<DoctorContactItem[]>(INITIAL_DOCTORS);
  const [medicalList, setMedicalList] = useState<MedicalGuideItem[]>(INITIAL_MEDICAL_GUIDE);

  const handleSelectActiveTab = (tab: "feed" | "chooza" | "doctor") => {
    setActiveTab(tab);
    AsyncStorage.setItem(STORAGE_KEY_ACTIVE_TAB, tab).catch(() => {});
  };

  // Persistent Storage Save Helpers (Persists immediately across page refreshes)
  const saveAndPersistFeedLog = async (updated: FeedEntry[]) => {
    setFeedLog(updated);
    try {
      await AsyncStorage.setItem(STORAGE_KEY_FEED, JSON.stringify(updated));
      if (updated[0]?.remainingBags !== undefined) {
        await AsyncStorage.setItem("@broiler_farm_daily_closing_stock", `${updated[0].remainingBags}`);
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

  // Form Collapse/Expand Toggles
  const [showFeedForm, setShowFeedForm] = useState(true);
  const [showChoozaForm, setShowChoozaForm] = useState(true);

  // Search in Doctor/Medicine Directory
  const [searchDiseaseQuery, setSearchDiseaseQuery] = useState("");

  // -------------------------------------------------------------------------
  // 2. SECTION 1: FEED CALCULATION FORM INPUTS
  // -------------------------------------------------------------------------
  const [feedDateISO, setFeedDateISO] = useState(getTodayISO());
  const [feedDate, setFeedDate] = useState(isoToFormattedDate(getTodayISO()));
  const [feedDay, setFeedDay] = useState(() => (isShed1 ? calculateFlockDay(getTodayISO()) : "1"));
  const [feedTimeStartISO, setFeedTimeStartISO] = useState("08:00");
  const [feedTimeEndISO, setFeedTimeEndISO] = useState("20:00");
  const [feedTimeStart, setFeedTimeStart] = useState("08:00 AM");
  const [feedTimeEnd, setFeedTimeEnd] = useState("08:00 PM");
  const [feedSfOpen, setFeedSfOpen] = useState(
    feedLog[0]?.remainingBags !== undefined
      ? `${feedLog[0].remainingBags}`
      : isShed1
      ? "191"
      : "0"
  );
  const [feedInOutType, setFeedInOutType] = useState<"NONE" | "IN" | "OUT">("NONE");
  const [feedInOutBags, setFeedInOutBags] = useState("");
  const [feedInOutBrand, setFeedInOutBrand] = useState("");
  const [feedBrandsList, setFeedBrandsList] = useState<FeedBrandItem[]>(DEFAULT_FEED_BRANDS);
  const [showFeedBrandDropdown, setShowFeedBrandDropdown] = useState(false);
  const [showEditFeedBrandDropdown, setShowEditFeedBrandDropdown] = useState(false);
  const [isCustomBrandInput, setIsCustomBrandInput] = useState(false);
  const [feedDayUsed, setFeedDayUsed] = useState(isShed1 ? "25" : "0");
  const [feedNightUsed, setFeedNightUsed] = useState(isShed1 ? "30" : "0");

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
  const currentFeedStock =
    feedLog[0]?.remainingBags !== undefined
      ? feedLog[0].remainingBags
      : isShed1
      ? 191
      : 0;

  // -------------------------------------------------------------------------
  // 3. SECTION 2: CHOOZA CALCULATION FORM INPUTS
  // -------------------------------------------------------------------------
  const [choozaDateISO, setChoozaDateISO] = useState(getTodayISO());
  const [choozaDate, setChoozaDate] = useState(isoToFormattedDate(getTodayISO()));
  const [choozaDay, setChoozaDay] = useState(() => (isShed1 ? calculateFlockDay(getTodayISO()) : "1"));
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
  const prevCumulativeMort = choozaLog.reduce((acc, c) => acc + c.totalMort24h, 0);
  const numTotalMortCumulative = prevCumulativeMort + numChoozaMort24h;

  // Chooza Table Summary Totals
  const totalChoozaMortDayAll = choozaLog.reduce((acc, c) => acc + c.mortDay, 0);
  const totalChoozaMortNightAll = choozaLog.reduce((acc, c) => acc + c.mortNight, 0);
  const totalChoozaMort24hAll = choozaLog.reduce((acc, c) => acc + c.totalMort24h, 0);
  const currentLiveBirds =
    choozaLog[0]?.remainingBirds !== undefined
      ? choozaLog[0].remainingBirds
      : isShed1
      ? 19115
      : 0;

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
  // 5. UNIVERSAL DELETE MODAL STATE (WORKS 100% ON WEB & MOBILE)
  // -------------------------------------------------------------------------
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    type: "feed" | "chooza" | "doctor" | "doctor_contact";
    title: string;
    subtitle: string;
  } | null>(null);

  // -------------------------------------------------------------------------
  // 6. EDIT MODALS STATE (ACROSS ALL 3 SECTIONS)
  // -------------------------------------------------------------------------
  // Section 1: Edit Feed State
  const [editFeedTarget, setEditFeedTarget] = useState<FeedEntry | null>(null);
  const [editFeedDate, setEditFeedDate] = useState("");
  const [editFeedDateISO, setEditFeedDateISO] = useState("");
  const [editFeedDay, setEditFeedDay] = useState("");
  const [editFeedSfOpen, setEditFeedSfOpen] = useState("");
  const [editFeedDayUsed, setEditFeedDayUsed] = useState("");
  const [editFeedNightUsed, setEditFeedNightUsed] = useState("");
  const [editFeedReceivedBags, setEditFeedReceivedBags] = useState("");
  const [editFeedReceivedBrand, setEditFeedReceivedBrand] = useState("");
  const [editFeedRemarks, setEditFeedRemarks] = useState("");

  // Section 2: Edit Chooza State
  const [editChoozaTarget, setEditChoozaTarget] = useState<ChoozaEntry | null>(null);
  const [editChoozaDate, setEditChoozaDate] = useState("");
  const [editChoozaDateISO, setEditChoozaDateISO] = useState("");
  const [editChoozaDay, setEditChoozaDay] = useState("");
  const [editChoozaPlaced, setEditChoozaPlaced] = useState("");
  const [editChoozaMortDay, setEditChoozaMortDay] = useState("");
  const [editChoozaMortNight, setEditChoozaMortNight] = useState("");
  const [editChoozaEs, setEditChoozaEs] = useState("");
  const [editChoozaReason, setEditChoozaReason] = useState("Normal");
  const [showEditReasonList, setShowEditReasonList] = useState(false);

  // Section 3: Edit Doctor Contact State
  const [editDoctorTarget, setEditDoctorTarget] = useState<DoctorContactItem | null>(null);
  const [editDocName, setEditDocName] = useState("");
  const [editDocPhone, setEditDocPhone] = useState("");
  const [editDocSpec, setEditDocSpec] = useState("");
  const [editDocHours, setEditDocHours] = useState("");

  // Section 3: Edit Medicine Guide State
  const [editMedicineTarget, setEditMedicineTarget] = useState<MedicalGuideItem | null>(null);
  const [editMedDisease, setEditMedDisease] = useState("");
  const [editMedSolution, setEditMedSolution] = useState("");
  const [editMedDosage, setEditMedDosage] = useState("");
  const [editMedDoctorName, setEditMedDoctorName] = useState("");
  const [editMedDoctorPhone, setEditMedDoctorPhone] = useState("");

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
      targetFlock: isShed1 ? "Shed 1 (Cobb 500)" : `${currentShedName} (Flock)`,
      sfOpen: numFeedSfOpen,
      receivedBags: feedInOutType === "IN" ? numFeedInOutBags : 0,
      receivedBrand: feedInOutBrand.trim() || "-",
      feedDay: numFeedDayUsed,
      feedNight: numFeedNightUsed,
      usedBags: numFeed24hUsed,
      remainingBags: numFeedSfClose,
      remarks,
    };

    const updatedFeedLog = [newFeed, ...feedLog];
    await saveAndPersistFeedLog(updatedFeedLog);

    // Prepare inputs for next day
    setFeedSfOpen(`${numFeedSfClose}`);
    setFeedDay(`${newFeed.dayNumber + 1}`);
    setFeedInOutType("NONE");
    setFeedInOutBags("");
    setFeedInOutBrand("");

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

    const updatedChoozaLog = [newChooza, ...choozaLog];
    await saveAndPersistChoozaLog(updatedChoozaLog);

    // Prepare inputs for next day
    setChoozaStartingBirds(`${numChoozaSurviving}`);
    setChoozaDay(`${newChooza.dayNumber + 1}`);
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

  const handleExecuteDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    const deletedTitle = deleteTarget.title.replace("?", "");

    if (deleteTarget.type === "feed") {
      const updated = feedLog.filter((item) => item.id !== targetId);
      await saveAndPersistFeedLog(updated);
      if (updated[0]?.remainingBags !== undefined) {
        setFeedSfOpen(`${updated[0].remainingBags}`);
      }
    } else if (deleteTarget.type === "chooza") {
      const updated = choozaLog.filter((item) => item.id !== targetId);
      await saveAndPersistChoozaLog(updated);
      if (updated[0]?.remainingBirds !== undefined) {
        setChoozaStartingBirds(`${updated[0].remainingBirds}`);
      }
    } else if (deleteTarget.type === "doctor_contact") {
      const updated = doctorsList.filter((item) => item.id !== targetId);
      await saveAndPersistDoctorsList(updated);
    } else if (deleteTarget.type === "doctor") {
      const updated = medicalList.filter((item) => item.id !== targetId);
      await saveAndPersistMedicalList(updated);
    }

    setDeleteTarget(null);
    showToast({
      type: "error",
      title: tx("Record Deleted", "Record Delete Ho Gaya"),
      message: tx(`${deletedTitle} removed successfully.`, `${deletedTitle} kamyabi se hata diya gaya hai.`),
    });
  };

  // -------------------------------------------------------------------------
  // EDIT HANDLERS & MODAL OPENERS
  // -------------------------------------------------------------------------
  // 1. Edit Feed Row
  const handleOpenEditFeed = (item: FeedEntry) => {
    setEditFeedTarget(item);
    setShowEditFeedBrandDropdown(false);
    setEditFeedDate(item.date);
    setEditFeedDateISO(formattedDateToISO(item.date));
    setEditFeedDay(`${item.dayNumber}`);
    setEditFeedSfOpen(`${item.sfOpen}`);
    setEditFeedDayUsed(`${item.feedDay}`);
    setEditFeedNightUsed(`${item.feedNight}`);
    setEditFeedReceivedBags(item.receivedBags > 0 ? `${item.receivedBags}` : "");
    setEditFeedReceivedBrand(item.receivedBrand !== "-" ? (item.receivedBrand || "") : "");
    setEditFeedRemarks(item.remarks !== "-" ? (item.remarks || "") : "");
  };

  const handleUpdateFeedRow = async () => {
    if (!editFeedTarget) return;
    const sfOpen = parseInt(editFeedSfOpen, 10) || 0;
    const feedDay = parseInt(editFeedDayUsed, 10) || 0;
    const feedNight = parseInt(editFeedNightUsed, 10) || 0;
    const usedBags = feedDay + feedNight;
    const receivedBags = parseInt(editFeedReceivedBags, 10) || 0;
    const remainingBags = Math.max(0, sfOpen + receivedBags - usedBags);

    const updated = feedLog.map((item) =>
      item.id === editFeedTarget.id
        ? {
            ...item,
            date: editFeedDate || item.date,
            dayNumber: parseInt(editFeedDay, 10) || item.dayNumber,
            sfOpen,
            feedDay,
            feedNight,
            usedBags,
            receivedBags,
            receivedBrand: editFeedReceivedBrand.trim() || "-",
            remainingBags,
            remarks: editFeedRemarks.trim() || "-",
          }
        : item
    );
    await saveAndPersistFeedLog(updated);
    if (updated[0]?.remainingBags !== undefined) {
      setFeedSfOpen(`${updated[0].remainingBags}`);
    }
    setEditFeedTarget(null);
    showToast({
      type: "success",
      title: tx("Record Updated!", "Record Update Ho Gaya!"),
      message: tx("Feed record updated successfully.", "Feed ka record kamyabi se update ho gaya hai."),
    });
  };

  // 2. Edit Chooza Row
  const handleOpenEditChooza = (item: ChoozaEntry) => {
    setEditChoozaTarget(item);
    setShowEditReasonList(false);
    setEditChoozaDate(item.date);
    setEditChoozaDateISO(formattedDateToISO(item.date));
    setEditChoozaDay(`${item.dayNumber}`);
    setEditChoozaPlaced(`${item.chicksPlaced}`);
    setEditChoozaMortDay(`${item.mortDay}`);
    setEditChoozaMortNight(`${item.mortNight}`);
    setEditChoozaEs(item.es !== "-" ? `${item.es || ""}` : "");
    setEditChoozaReason(item.deathReason || "Normal");
  };

  const handleUpdateChoozaRow = async () => {
    if (!editChoozaTarget) return;
    const chicksPlaced = parseInt(editChoozaPlaced, 10) || 0;
    const mortDay = parseInt(editChoozaMortDay, 10) || 0;
    const mortNight = parseInt(editChoozaMortNight, 10) || 0;
    const totalMort24h = mortDay + mortNight;
    const remainingBirds = Math.max(0, chicksPlaced - totalMort24h);

    const updated = choozaLog.map((item) =>
      item.id === editChoozaTarget.id
        ? {
            ...item,
            date: editChoozaDate || item.date,
            dayNumber: parseInt(editChoozaDay, 10) || item.dayNumber,
            chicksPlaced,
            mortDay,
            mortNight,
            totalMort24h,
            es: editChoozaEs.trim() || "-",
            deathReason: editChoozaReason.trim() || "Normal",
            remainingBirds,
          }
        : item
    );
    await saveAndPersistChoozaLog(updated);
    if (updated[0]?.remainingBirds !== undefined) {
      setChoozaStartingBirds(`${updated[0].remainingBirds}`);
    }
    setEditChoozaTarget(null);
    showToast({
      type: "success",
      title: tx("Record Updated!", "Record Update Ho Gaya!"),
      message: tx("Chick record updated successfully.", "Chooza ka record kamyabi se update ho gaya hai."),
    });
  };

  // 3. Edit Doctor Contact
  const handleOpenEditDoctor = (doc: DoctorContactItem) => {
    setEditDoctorTarget(doc);
    setEditDocName(doc.name);
    setEditDocPhone(doc.phone);
    setEditDocSpec(doc.specialization);
    setEditDocHours(doc.availableHours);
  };

  const handleUpdateDoctorContact = async () => {
    if (!editDoctorTarget) return;
    if (!editDocName.trim() || !editDocPhone.trim()) {
      showToast({
        type: "warning",
        title: tx("Enter Doctor Info", "Doctor Ki Maloomat Likhein"),
        message: tx("Name and phone number are required.", "Doctor ka naam aur phone number likhna zaroori hai."),
      });
      return;
    }
    const updated = doctorsList.map((doc) =>
      doc.id === editDoctorTarget.id
        ? {
            ...doc,
            name: editDocName.trim(),
            phone: editDocPhone.trim(),
            specialization: editDocSpec.trim() || doc.specialization,
            availableHours: editDocHours.trim() || doc.availableHours,
          }
        : doc
    );
    await saveAndPersistDoctorsList(updated);
    setEditDoctorTarget(null);
    showToast({
      type: "success",
      title: tx("Doctor Updated!", "Doctor Update Ho Gaya!"),
      message: tx("Doctor details updated successfully.", "Doctor ki maloomat kamyabi se update ho gayi hai."),
    });
  };

  // 4. Edit Medicine Guide
  const handleOpenEditMedicine = (med: MedicalGuideItem) => {
    setEditMedicineTarget(med);
    setEditMedDisease(med.diseaseName);
    setEditMedSolution(med.medicineSolution);
    setEditMedDosage(med.instructions);
    setEditMedDoctorName(med.doctorName);
    setEditMedDoctorPhone(med.doctorPhone);
  };

  const handleUpdateMedicineGuide = async () => {
    if (!editMedicineTarget) return;
    if (!editMedDisease.trim() || !editMedSolution.trim()) {
      showToast({
        type: "warning",
        title: tx("Enter Medicine Info", "Dawaai Ki Maloomat Likhein"),
        message: tx("Disease and medicine solution are required.", "Bimari aur dawaai ka solution zaroori hain."),
      });
      return;
    }
    const updated = medicalList.map((med) =>
      med.id === editMedicineTarget.id
        ? {
            ...med,
            diseaseName: editMedDisease.trim(),
            medicineSolution: editMedSolution.trim(),
            instructions: editMedDosage.trim() || med.instructions,
            doctorName: editMedDoctorName.trim() || med.doctorName,
            doctorPhone: editMedDoctorPhone.trim() || med.doctorPhone,
          }
        : med
    );
    await saveAndPersistMedicalList(updated);
    setEditMedicineTarget(null);
    showToast({
      type: "success",
      title: tx("Medicine Guide Updated!", "Dawaai Guide Update Ho Gayi!"),
      message: tx("Treatment guide updated successfully.", "Dawaai guide kamyabi se update ho gayi hai."),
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
                <th>CULLS / DISCARDS</th>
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
      {/* ========================================================================= */}
      {/* 1. PROFESSIONAL TOP HEADER */}
      {/* ========================================================================= */}
      <View style={styles.topHeaderCard}>
        <View style={{ flex: 1, minWidth: 180, marginRight: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MaterialCommunityIcons name="home-analytics" size={24} color="#A7F3D0" />
            <Text style={styles.farmTitle}>AL-BARAKAH BROILER FARM</Text>
          </View>
        </View>

        <View style={styles.batchBadge}>
          <Text style={styles.batchBadgeText}>
            {isShed1
              ? tx("Batch: Cobb 500 • Day 29", "Batch: Cobb 500 • Din 29")
              : (feedLog.length > 0 || choozaLog.length > 0)
              ? `${currentShedName} • ${tx("Active Flock", "Active Flock")}`
              : `${currentShedName} • ${tx("Empty (No Active Flock)", "Khali (Koi Active Flock Nahi)")}`}
          </Text>
        </View>
      </View>

      {/* 2. STATS & KPI BAR */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border, borderLeftColor: "#059669" }]}>
          <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>{tx("REMAINING FEED STOCK", "BAQI FEED STOCK")}</Text>
          <Text style={[styles.kpiValue, { color: mode === "dark" ? "#6EE7B7" : "#065F46" }]}>
            {currentFeedStock} {tx("Bags", "Borian")}
          </Text>
        </View>

        <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border, borderLeftColor: "#2563EB" }]}>
          <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>{tx("LIVE BIRDS", "ZINDA CHOOZAY")}</Text>
          <Text style={[styles.kpiValue, { color: mode === "dark" ? "#93C5FD" : "#1E40AF" }]}>
            {currentLiveBirds.toLocaleString()}
          </Text>
        </View>

        <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border, borderLeftColor: "#7C3AED" }]}>
          <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>{tx("DOCTOR ON CALL", "DOCTOR SE RABTA")}</Text>
          <Text style={[styles.kpiValue, { color: mode === "dark" ? "#C4B5FD" : "#7C3AED", fontSize: 15 }]}>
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

      {/* Empty Shed Notification Card */}
      {!isShed1 && feedLog.length === 0 && choozaLog.length === 0 && (
        <View
          style={{
            marginHorizontal: 16,
            marginBottom: 16,
            padding: 14,
            borderRadius: 12,
            backgroundColor: mode === "dark" ? "#064E3B22" : "#ECFDF5",
            borderWidth: 1,
            borderColor: mode === "dark" ? "#065F46" : "#A7F3D0",
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
          }}
        >
          <MaterialCommunityIcons name="information" size={24} color="#059669" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: "700", color: mode === "dark" ? "#6EE7B7" : "#065F46" }}>
              {tx(`${currentShedName} is Currently Empty`, `${currentShedName} is Waqt Khali Hai`)}
            </Text>
            <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
              {tx(
                "No active flock currently placed in this shed. Stock is 0 bags and 0 birds. When chicks arrive, record placement below.",
                "Is shedd mein is waqt koi active flock mojud nahi hai. Stock 0 borian aur 0 chooze hain. Jab naya chooza aaye to neeche diye gaye hisab se shuru karein."
              )}
            </Text>
          </View>
        </View>
      )}

      {/* ========================================================================= */}
      {/* 3. THREE BUTTONS SECTION SWITCHER (IMAGE 1 FORMAT) */}
      {/* ========================================================================= */}
      <View style={styles.sectionTabBtnGroup}>
        {/* Button 1: Feed Calculation */}
        <TouchableOpacity
          onPress={() => handleSelectActiveTab("feed")}
          style={[
            styles.sectionTabBtn,
            { backgroundColor: colors.card, borderColor: colors.border },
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
              { color: activeTab === "feed" ? "#FFFFFF" : colors.text },
              activeTab === "feed" && styles.sectionTabBtnTextActive,
            ]}
          >
            {tx("Feed Calculation", "Feed Hisab")}
          </Text>
        </TouchableOpacity>

        {/* Button 2: Chooza Calculation */}
        <TouchableOpacity
          onPress={() => handleSelectActiveTab("chooza")}
          style={[
            styles.sectionTabBtn,
            { backgroundColor: colors.card, borderColor: colors.border },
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
              { color: activeTab === "chooza" ? "#FFFFFF" : colors.text },
              activeTab === "chooza" && styles.sectionTabBtnTextActive,
            ]}
          >
            {tx("Chooza Calculation", "Chooza Hisab")}
          </Text>
        </TouchableOpacity>

        {/* Button 3: Doctor & Medicine */}
        <TouchableOpacity
          onPress={() => handleSelectActiveTab("doctor")}
          style={[
            styles.sectionTabBtn,
            { backgroundColor: colors.card, borderColor: colors.border },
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
              { color: activeTab === "doctor" ? "#FFFFFF" : colors.text },
              activeTab === "doctor" && styles.sectionTabBtnTextActive,
            ]}
          >
            {tx("Doctor & Tibbi Guide", "Doctor & Tibbi Guide")}
          </Text>
        </TouchableOpacity>
      </View>

      {/* ========================================================================= */}
      {/* SECTION 1: FEED CALCULATION */}
      {/* ========================================================================= */}
      {activeTab === "feed" && (
        <View style={styles.portionWrapper}>
          {/* Feed Form Card */}
          <View style={[styles.registerTopFormCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.formHeaderRow, { borderBottomColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <MaterialCommunityIcons name="barley" size={22} color="#065F46" />
                  <Text style={styles.formMainTitle}>{tx("Feed Calculation Form", "Feed Hisab Form")}</Text>
                </View>

              </View>

              <TouchableOpacity
                onPress={() => setShowFeedForm(!showFeedForm)}
                style={[styles.toggleFormBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Ionicons
                  name={showFeedForm ? "chevron-up" : "chevron-down"}
                  size={16}
                  color={colors.text}
                  style={{ marginRight: 4 }}
                />
                <Text style={[styles.toggleFormText, { color: colors.text }]}>
                  {showFeedForm ? tx("Hide Form", "Form Chhupayein") : tx("+ Open Feed Form", "+ Naya Feed Form Kholein")}
                </Text>
              </TouchableOpacity>
            </View>

            {showFeedForm && (
              <View style={{ marginTop: 14 }}>
                {/* 1. Tareekh & Din */}
                <View style={[styles.formSectionHeader, { backgroundColor: mode === "dark" ? colors.surface : "#F1F5F9" }]}>
                  <Text style={[styles.formSectionTitle, { color: colors.text }]}>{tx("1. Date & Flock Day", "1. Tareekh Aur Choozay Ka Din")}</Text>
                </View>

                <View style={[styles.formRow, { alignItems: "flex-start", gap: 12, marginBottom: 6 }]}>
                  <View style={{ flex: 2.2, minWidth: 155 }}>
                    <DateSelector
                      label={tx("DATE", "TAREEKH")}
                      isoValue={feedDateISO}
                      formattedValue={feedDate}
                      showChips={false}
                      containerStyle={{ marginBottom: 0 }}
                      onSelectDate={(iso, formatted) => {
                        setFeedDateISO(iso);
                        setFeedDate(formatted);
                        setFeedDay(calculateFlockDay(iso));
                      }}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 90, maxWidth: 140 }}>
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
                <View style={[styles.formSectionHeader, { backgroundColor: mode === "dark" ? colors.surface : "#F1F5F9" }]}>
                  <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                    <Text style={[styles.formSectionTitle, { color: colors.text }]}>{tx("2. Feed Bags Hisab", "2. Feed Ki Borian")}</Text>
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
                  <Text style={[styles.fieldLabelText, { color: colors.text }]}>{tx("FEED STOCK IN / OUT:", "FEED AAMAD YA RAWANAGI:")}</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                    <TouchableOpacity
                      onPress={() => setFeedInOutType("IN")}
                      style={[
                        styles.inOutTypeBtn,
                        { flex: 1, minWidth: 140, backgroundColor: colors.surface, borderColor: colors.border },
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
                          { color: colors.text },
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
                        { flex: 1, minWidth: 140, backgroundColor: colors.surface, borderColor: colors.border },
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
                          { color: colors.text },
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
                        { width: "100%", justifyContent: "center", backgroundColor: colors.surface, borderColor: colors.border },
                        feedInOutType === "NONE" && styles.inOutTypeBtnActiveDark,
                      ]}
                    >
                      <Text
                        style={[
                          styles.inOutTypeText,
                          { color: colors.text },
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
                        <Text style={[styles.fieldLabelText, { color: colors.text, marginBottom: 4 }]}>
                          {tx("FEED BRAND / DETAILS", "FEED DETAIL / BRAND")}
                        </Text>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          onPress={() => setShowFeedBrandDropdown(!showFeedBrandDropdown)}
                          {...(Platform.OS === "web" ? ({ onClick: () => setShowFeedBrandDropdown(!showFeedBrandDropdown), cursor: "pointer" } as any) : {})}
                          style={[
                            styles.pickerBox,
                            {
                              minHeight: 46,
                              borderColor: showFeedBrandDropdown ? colors.primary : colors.border,
                              backgroundColor: colors.surface,
                            },
                          ]}
                        >
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
                            <View style={[styles.pickerIconCircleGreen, { width: 28, height: 28, borderRadius: 14 }]}>
                              <Ionicons name="bag" size={15} color="#FFFFFF" />
                            </View>
                            <Text
                              style={[
                                styles.pickerValueBig,
                                {
                                  fontSize: 13,
                                  color: feedInOutBrand ? colors.text : colors.textMuted,
                                },
                              ]}
                              numberOfLines={1}
                            >
                              {feedInOutBrand || tx("Select Feed Brand...", "Feed Brand Chunein...")}
                            </Text>
                          </View>
                          <Ionicons
                            name={showFeedBrandDropdown ? "chevron-up" : "chevron-down"}
                            size={16}
                            color={colors.textSecondary}
                          />
                        </TouchableOpacity>

                        {/* Dropdown Options */}
                        {showFeedBrandDropdown && (
                          <View
                            style={{
                              borderWidth: 1,
                              borderColor: colors.border,
                              borderRadius: 8,
                              backgroundColor: mode === "dark" ? colors.surface : "#F8FAFC",
                              padding: 6,
                              marginTop: 6,
                              maxHeight: 220,
                              zIndex: 100,
                            }}
                          >
                            <ScrollView nestedScrollEnabled style={{ maxHeight: 170 }} keyboardShouldPersistTaps="handled">
                              {feedBrandsList.map((item) => {
                                const isSelected = feedInOutBrand === item.name;
                                return (
                                  <TouchableOpacity
                                    key={item.id}
                                    onPress={() => {
                                      setFeedInOutBrand(item.name);
                                      setShowFeedBrandDropdown(false);
                                      setIsCustomBrandInput(false);
                                    }}
                                    {...(Platform.OS === "web" ? ({ onClick: () => {
                                      setFeedInOutBrand(item.name);
                                      setShowFeedBrandDropdown(false);
                                      setIsCustomBrandInput(false);
                                    }, cursor: "pointer" } as any) : {})}
                                    style={{
                                      flexDirection: "row",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      paddingVertical: 8,
                                      paddingHorizontal: 10,
                                      borderRadius: 6,
                                      marginBottom: 2,
                                      backgroundColor: isSelected ? "rgba(37, 99, 235, 0.12)" : "transparent",
                                    }}
                                  >
                                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                                      <Ionicons
                                        name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                                        size={15}
                                        color={isSelected ? colors.primary : colors.textSecondary}
                                      />
                                      <Text
                                        style={{
                                          fontSize: 13,
                                          fontWeight: isSelected ? "700" : "500",
                                          color: isSelected ? colors.primary : colors.text,
                                        }}
                                        numberOfLines={1}
                                      >
                                        {item.name}
                                      </Text>
                                    </View>
                                    {item.category && (
                                      <View
                                        style={{
                                          backgroundColor: mode === "dark" ? "#1E293B" : "#E2E8F0",
                                          paddingHorizontal: 6,
                                          paddingVertical: 2,
                                          borderRadius: 4,
                                        }}
                                      >
                                        <Text style={{ fontSize: 10, color: colors.textSecondary }}>{item.category}</Text>
                                      </View>
                                    )}
                                  </TouchableOpacity>
                                );
                              })}
                            </ScrollView>

                            <TouchableOpacity
                              onPress={() => {
                                setIsCustomBrandInput(true);
                                setShowFeedBrandDropdown(false);
                              }}
                              {...(Platform.OS === "web" ? ({ onClick: () => {
                                setIsCustomBrandInput(true);
                                setShowFeedBrandDropdown(false);
                              }, cursor: "pointer" } as any) : {})}
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 6,
                                paddingVertical: 8,
                                paddingHorizontal: 10,
                                borderTopWidth: 1,
                                borderTopColor: colors.border,
                                marginTop: 4,
                              }}
                            >
                              <Ionicons name="create-outline" size={15} color={colors.primary} />
                              <Text style={{ fontSize: 12, fontWeight: "600", color: colors.primary }}>
                                {tx("+ Enter Other / Custom Brand...", "+ Koi Doosra Brand Likhein...")}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        )}

                        {isCustomBrandInput && (
                          <View style={{ marginTop: 6 }}>
                            <FormField
                              label={tx("TYPE CUSTOM BRAND:", "APNA BRAND LIKHEIN:")}
                              value={feedInOutBrand}
                              onChangeText={setFeedInOutBrand}
                              placeholder="e.g. Master Feeds, Supreme 14"
                              containerStyle={{ marginBottom: 0 }}
                            />
                          </View>
                        )}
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
                <View style={[styles.calcSummaryBoxGreen, { backgroundColor: mode === "dark" ? "rgba(16, 185, 129, 0.15)" : "#ECFDF5", borderColor: mode === "dark" ? "#10B981" : "#A7F3D0" }]}>
                  <View style={styles.calcSummaryRow}>
                    <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>{tx("Today's 24h Feed (Day + Night):", "Aaj Ki 24h Feed (Din + Raat):")}</Text>
                    <Text style={[styles.calcValBold, { color: "#DC2626" }]}>
                      {numFeed24hUsed} {tx("Bags", "Borian")} ({numFeed24hUsed * 50} kg)
                    </Text>
                  </View>
                  <View style={styles.calcSummaryRow}>
                    <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>{tx("Cumulative Total Feed:", "Ab Tak Ki Kul Feed:")}</Text>
                    <Text style={[styles.calcValBold, { color: colors.text }]}>{numTotalFeedCumulative} {tx("Bags", "Borian")} ({numTotalFeedCumulative * 50} kg)</Text>
                  </View>
                  <View style={[styles.calcSummaryRow, styles.calcBorderTop, { borderTopColor: colors.border }]}>
                    <Text style={[styles.calcLabel, { fontWeight: "800", color: mode === "dark" ? "#6EE7B7" : "#065F46" }]}>
                      {tx("Closing Feed Stock Balance:", "Aakhir Baqi Feed Stock:")}
                    </Text>
                    <Text style={[styles.calcValBold, { color: mode === "dark" ? "#6EE7B7" : "#065F46", fontSize: 16 }]}>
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
          <View style={[styles.tableToolbar, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={[styles.tableTitle, { color: colors.text }]}>{tx("Feed Stock Ledger Table", "Feed Stock Khata Table")}</Text>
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
          <View style={[styles.tableContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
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
                  <Text style={[styles.thCell, { width: 75 }]}>{tx("ACT", "ACT")}</Text>
                </View>

                {/* Table Rows */}
                {feedLog.map((row, index) => (
                  <View
                    key={row.id}
                    style={[
                      styles.tableRow,
                      { backgroundColor: index % 2 === 0 ? colors.card : colors.surface, borderBottomColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.tdCell, { width: 40, color: colors.textMuted, fontWeight: "600" }]}>
                      {index + 1}
                    </Text>
                    <Text style={[styles.tdCell, { width: 110, fontWeight: "800", color: colors.text }]}>
                      {row.date}
                    </Text>
                    <View style={{ width: 65, alignItems: "center" }}>
                      <View style={[styles.dayPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                        <Text style={[styles.dayPillText, { color: colors.text }]}>{row.dayNumber}</Text>
                      </View>
                    </View>
                    <Text style={[styles.tdCell, { width: 140, fontSize: 10, color: colors.textSecondary }]}>
                      {row.timeRange}
                    </Text>
                    <Text style={[styles.tdCell, { width: 90, fontWeight: "700", color: colors.text }]}>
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
                      <View style={[styles.usedBadge, { backgroundColor: mode === "dark" ? "rgba(220, 38, 38, 0.2)" : "#FEF2F2", borderColor: mode === "dark" ? "#EF4444" : "#FECACA" }]}>
                        <Text style={[styles.usedBadgeText, { color: mode === "dark" ? "#FCA5A5" : "#DC2626" }]}>{row.usedBags}</Text>
                      </View>
                    </View>
                    <View style={{ width: 95, alignItems: "center" }}>
                      <View style={[styles.balanceBadge, { backgroundColor: mode === "dark" ? "rgba(5, 150, 105, 0.2)" : "#ECFDF5", borderColor: mode === "dark" ? "#10B981" : "#A7F3D0" }]}>
                        <Text style={[styles.balanceBadgeText, { color: mode === "dark" ? "#6EE7B7" : "#059669" }]}>{row.remainingBags}</Text>
                      </View>
                    </View>
                    <Text style={[styles.tdCell, { width: 140, textAlign: "left", paddingLeft: 8, fontSize: 11, color: colors.textSecondary }]}>
                      {row.remarks || row.receivedBrand || "-"}
                    </Text>
                    <View style={{ width: 75, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 }}>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleOpenEditFeed(row)}
                        style={[styles.editIconBtn, { backgroundColor: mode === "dark" ? colors.surface : "#EFF6FF", borderColor: colors.border }]}
                      >
                        <Ionicons name="create-outline" size={15} color="#2563EB" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleDeleteFeedRow(row)}
                        style={[styles.deleteIconBtn, { backgroundColor: mode === "dark" ? "rgba(220, 38, 38, 0.15)" : "#FEF2F2", borderColor: mode === "dark" ? "#EF4444" : "#FECACA" }]}
                      >
                        <Ionicons name="trash-outline" size={15} color="#DC2626" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}

                {/* Table Footer */}
                <View style={styles.tableFooter}>
                  <Text style={[styles.tfCell, { width: 355, textAlign: "right", paddingRight: 10 }]}>
                    {tx("TOTALS:", "KUL HISAB:")}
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
          <View style={[styles.registerTopFormCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.formHeaderRow, { borderBottomColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <MaterialCommunityIcons name="bird" size={22} color="#1E40AF" />
                  <Text style={[styles.formMainTitle, { color: mode === "dark" ? "#93C5FD" : "#1E40AF" }]}>
                    {tx("Chooza & Mortality Calculation Form", "Chooza Aur Amwaat Ka Form")}
                  </Text>
                </View>

              </View>

              <TouchableOpacity
                onPress={() => setShowChoozaForm(!showChoozaForm)}
                style={[styles.toggleFormBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Ionicons
                  name={showChoozaForm ? "chevron-up" : "chevron-down"}
                  size={16}
                  color={colors.text}
                  style={{ marginRight: 4 }}
                />
                <Text style={[styles.toggleFormText, { color: colors.text }]}>
                  {showChoozaForm ? tx("Hide Form", "Form Chhupayein") : tx("+ Open Chooza Form", "+ Naya Chooza Form Kholein")}
                </Text>
              </TouchableOpacity>
            </View>

            {showChoozaForm && (
              <View style={{ marginTop: 14 }}>
                {/* 1. Tareekh & Din */}
                <View style={[styles.formSectionHeader, { backgroundColor: mode === "dark" ? colors.surface : "#F1F5F9", borderLeftColor: "#2563EB" }]}>
                  <Text style={[styles.formSectionTitle, { color: colors.text }]}>{tx("1. Date & Flock Day", "1. Tareekh Aur Choozay Ka Din")}</Text>
                </View>

                <View style={[styles.formRow, { alignItems: "flex-start", gap: 12, marginBottom: 6 }]}>
                  <View style={{ flex: 2.2, minWidth: 155 }}>
                    <DateSelector
                      label={tx("DATE", "TAREEKH")}
                      isoValue={choozaDateISO}
                      formattedValue={choozaDate}
                      showChips={false}
                      containerStyle={{ marginBottom: 0 }}
                      onSelectDate={(iso, formatted) => {
                        setChoozaDateISO(iso);
                        setChoozaDate(formatted);
                        setChoozaDay(calculateFlockDay(iso));
                      }}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 90, maxWidth: 140 }}>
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
                <View style={[styles.formSectionHeader, { backgroundColor: mode === "dark" ? colors.surface : "#F1F5F9", borderLeftColor: "#2563EB" }]}>
                  <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                    <Text style={[styles.formSectionTitle, { color: colors.text }]}>{tx("2. Chooza & Mortality", "2. Chooza Aur Amwaat")}</Text>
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
                      label={tx("CULLS / DISCARDS", "KAAT / DISCARDS")}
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
                  <Text style={[styles.fieldLabelText, { color: colors.text }]}>{tx("MORTALITY REASON", "MOUT KI WAJAH")}</Text>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setShowReasonDropdown(true)}
                    style={[styles.pickerBox, { minHeight: 48, borderColor: colors.border, backgroundColor: colors.surface }]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                      <View style={[styles.pickerIconCircleBlue, { backgroundColor: "#1E40AF", width: 28, height: 28, borderRadius: 14 }]}>
                        <Ionicons name="list" size={15} color="#FFFFFF" />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.pickerValueBig, { fontSize: 14, color: colors.text }]} numberOfLines={1}>
                          {choozaDeathReason || "Normal"}
                        </Text>
                        <Text style={[styles.pickerValueSub, { color: colors.textSecondary }]} numberOfLines={1}>
                          {tx("Tap to select reason from list", "List se wajah chunne ke liye dabayein")}
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.pickerBadgeGreen, { backgroundColor: mode === "dark" ? "rgba(37, 99, 235, 0.15)" : "#EFF6FF", borderColor: "#BFDBFE" }]}>
                      <Text style={[styles.pickerBadgeTextGreen, { color: mode === "dark" ? "#93C5FD" : "#1E40AF" }]}>{tx("SELECT", "LIST")}</Text>
                      <Ionicons name="chevron-down" size={13} color={mode === "dark" ? "#93C5FD" : "#1E40AF"} />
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
                <View style={[styles.calcSummaryBoxDark, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={styles.calcSummaryRow}>
                    <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>{tx("Today's 24h Mortality (Day + Night):", "Aaj Ki 24h Amwaat (Din + Raat):")}</Text>
                    <Text style={[styles.calcValBold, { color: "#DC2626" }]}>
                      {numChoozaMort24h} {tx("Birds", "Choozay")} ({numChoozaMortDay} {tx("Day", "Din")} + {numChoozaMortNight} {tx("Night", "Raat")})
                    </Text>
                  </View>
                  <View style={styles.calcSummaryRow}>
                    <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>{tx("Cumulative Total Mortality:", "Ab Tak Kul Amwaat:")}</Text>
                    <Text style={[styles.calcValBold, { color: "#DC2626" }]}>{numTotalMortCumulative} {tx("Birds", "Choozay")}</Text>
                  </View>
                  <View style={[styles.calcSummaryRow, styles.calcBorderTop, { borderTopColor: colors.border }]}>
                    <Text style={[styles.calcLabel, { fontWeight: "800", color: colors.text }]}>
                      {tx("CLOSING LIVE BIRDS:", "BAQI ZINDA CHOOZA:")}
                    </Text>
                    <Text style={[styles.calcValBold, { color: mode === "dark" ? "#93C5FD" : "#2563EB", fontSize: 16 }]}>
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
          <View style={[styles.tableToolbar, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={[styles.tableTitle, { color: colors.text }]}>{tx("Chooza & Mortality Register Table", "Chooza Aur Amwaat Register Table")}</Text>
                <View style={[styles.recordBadgeDark, { backgroundColor: mode === "dark" ? "rgba(37, 99, 235, 0.15)" : "#EFF6FF", borderColor: "#BFDBFE" }]}>
                  <Text style={[styles.recordBadgeTextDark, { color: mode === "dark" ? "#93C5FD" : "#1E40AF" }]}>{choozaLog.length} {tx("Records", "Entries")}</Text>
                </View>
              </View>
              <Text style={[styles.tableSub, { color: colors.textSecondary }]}>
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
          <View style={[styles.tableContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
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
                  <Text style={[styles.thCell, { width: 65 }]}>{tx("CULLS", "KAAT")}</Text>
                  <Text style={[styles.thCell, { width: 160, textAlign: "left", paddingLeft: 8 }]}>{tx("REASON / NOTES", "MOUT KI WAJAH")}</Text>
                  <Text style={[styles.thCell, { width: 110 }]}>{tx("SURVIVING BIRDS", "ZINDA CHOOZA")}</Text>
                  <Text style={[styles.thCell, { width: 75 }]}>{tx("ACT", "ACT")}</Text>
                </View>

                {/* Table Rows */}
                {choozaLog.map((row, index) => (
                  <View
                    key={row.id}
                    style={[
                      styles.tableRow,
                      { backgroundColor: index % 2 === 0 ? colors.card : colors.surface, borderBottomColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.tdCell, { width: 40, color: colors.textMuted, fontWeight: "600" }]}>
                      {index + 1}
                    </Text>
                    <Text style={[styles.tdCell, { width: 110, fontWeight: "800", color: colors.text }]}>
                      {row.date}
                    </Text>
                    <View style={{ width: 65, alignItems: "center" }}>
                      <View style={[styles.dayPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                        <Text style={[styles.dayPillText, { color: colors.text }]}>{row.dayNumber}</Text>
                      </View>
                    </View>
                    <Text style={[styles.tdCell, { width: 140, fontSize: 10, color: colors.textSecondary }]}>
                      {row.timeRange}
                    </Text>
                    <Text style={[styles.tdCell, { width: 110, fontWeight: "700", color: colors.text }]}>
                      {row.chicksPlaced.toLocaleString()}
                    </Text>
                    <Text style={[styles.tdCell, { width: 85, color: "#DC2626", fontWeight: "700" }]}>
                      {row.mortDay}
                    </Text>
                    <Text style={[styles.tdCell, { width: 85, color: "#DC2626", fontWeight: "700" }]}>
                      {row.mortNight}
                    </Text>
                    <View style={{ width: 95, alignItems: "center" }}>
                      <View style={[styles.mortBadge, { backgroundColor: mode === "dark" ? "rgba(185, 28, 28, 0.2)" : "#FEF2F2", borderColor: mode === "dark" ? "#EF4444" : "#FCA5A5" }]}>
                        <Text style={[styles.mortBadgeText, { color: mode === "dark" ? "#FCA5A5" : "#B91C1C" }]}>{row.totalMort24h}</Text>
                      </View>
                    </View>
                    <Text style={[styles.tdCell, { width: 65, fontWeight: "700", color: colors.text }]}>
                      {row.es || "-"}
                    </Text>
                    <Text style={[styles.tdCell, { width: 160, textAlign: "left", paddingLeft: 8, fontSize: 11, color: colors.textSecondary }]}>
                      {row.deathReason}
                    </Text>
                    <View style={{ width: 110, alignItems: "center" }}>
                      <View style={[styles.liveBadge, { backgroundColor: mode === "dark" ? "rgba(37, 99, 235, 0.2)" : "#EFF6FF", borderColor: mode === "dark" ? "#3B82F6" : "#BFDBFE" }]}>
                        <Text style={[styles.liveBadgeText, { color: mode === "dark" ? "#93C5FD" : "#1E40AF" }]}>{row.remainingBirds.toLocaleString()}</Text>
                      </View>
                    </View>
                    <View style={{ width: 75, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 }}>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleOpenEditChooza(row)}
                        style={styles.editIconBtn}
                      >
                        <Ionicons name="create-outline" size={15} color="#2563EB" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleDeleteChoozaRow(row)}
                        style={styles.deleteIconBtn}
                      >
                        <Ionicons name="trash-outline" size={15} color="#DC2626" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}

                {/* Table Footer */}
                <View style={[styles.tableFooter, { backgroundColor: mode === "dark" ? colors.surface : "#F1F5F9", borderTopColor: colors.border }]}>
                  <Text style={[styles.tfCell, { width: 355, textAlign: "right", paddingRight: 10, color: colors.text }]}>
                    {tx("TOTALS:", "KUL HISAB:")}
                  </Text>
                  <Text style={[styles.tfCell, { width: 110, color: colors.text }]}>19,888 {tx("Placed", "Shuru")}</Text>
                  <Text style={[styles.tfCell, { width: 85, color: "#DC2626" }]}>{totalChoozaMortDayAll}</Text>
                  <Text style={[styles.tfCell, { width: 85, color: "#DC2626" }]}>{totalChoozaMortNightAll}</Text>
                  <Text style={[styles.tfCell, { width: 95, color: "#B91C1C" }]}>{totalChoozaMort24hAll} {tx("Dead", "Mout")}</Text>
                  <Text style={[styles.tfCell, { width: 65, color: colors.text }]}>-</Text>
                  <Text style={[styles.tfCell, { width: 160, color: colors.text }]}>-</Text>
                  <Text style={[styles.tfCell, { width: 110, color: "#059669" }]}>{currentLiveBirds.toLocaleString()} {tx("Live", "Zinda")}</Text>
                  <Text style={[styles.tfCell, { width: 55, color: colors.text }]}>-</Text>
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
                {tx("Add Doctor Information", "Doctor Ki Maloomat")}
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
          <View style={[styles.doctorSectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.doctorSectionCardHeader, { borderBottomColor: colors.border }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <MaterialCommunityIcons name="stethoscope" size={20} color="#7C3AED" />
                <Text style={[styles.doctorSectionCardTitle, { color: colors.text }]}>{tx("On-Call Veterinary Doctors", "Rabtay Ke Liye Doctors")}</Text>
                <View style={styles.recordBadgePurple}>
                  <Text style={styles.recordBadgeTextPurple}>{doctorsList.length} {tx("Doctors", "Doctors")}</Text>
                </View>
              </View>

            </View>

            <View style={styles.doctorCardsGrid}>
              {doctorsList.map((doc) => (
                <View key={doc.id} style={[styles.doctorSingleCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={[styles.docCardName, { color: colors.text }]}>{doc.name}</Text>
                      <Text style={[styles.docCardSpec, { color: colors.textSecondary }]}>{doc.specialization}</Text>
                      <Text style={[styles.docCardHours, { color: colors.textMuted }]}>⏰ {doc.availableHours}</Text>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleOpenEditDoctor(doc)}
                        style={[styles.editIconBtn, { backgroundColor: mode === "dark" ? colors.surface : "#EFF6FF", borderColor: colors.border }]}
                      >
                        <Ionicons name="create-outline" size={15} color="#2563EB" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleDeleteDoctorContact(doc)}
                        style={[styles.deleteIconBtn, { backgroundColor: mode === "dark" ? "rgba(220, 38, 38, 0.15)" : "#FEF2F2", borderColor: mode === "dark" ? "#EF4444" : "#FECACA" }]}
                      >
                        <Ionicons name="trash-outline" size={15} color="#DC2626" />
                      </TouchableOpacity>
                    </View>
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
          <View style={[styles.tableToolbar, { backgroundColor: colors.card, borderColor: colors.border, marginTop: 14 }]}>
            <View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={[styles.tableTitle, { color: colors.text }]}>{tx("Chooza Disease & Treatment Guide", "Choozay Ki Bimari & Dawaai Guide")}</Text>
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
          <View style={[styles.searchBarBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="search" size={18} color={colors.textSecondary} style={{ marginRight: 8 }} />
            <TextInput
              value={searchDiseaseQuery}
              onChangeText={setSearchDiseaseQuery}
              placeholder={tx("Search disease or medicine (e.g. CRD, Colistin, Heat)...", "Bimari ya dawaai talash karein (e.g. CRD, Saans, Colistin)...")}
              placeholderTextColor={colors.textMuted}
              style={[styles.innerTextInput, { color: colors.text }]}
            />
            {searchDiseaseQuery ? (
              <TouchableOpacity onPress={() => setSearchDiseaseQuery("")}>
                <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* SPREADSHEET MEDICINE GUIDE TABLE */}
          <View style={[styles.tableContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={true}>
              <View style={{ minWidth: 1040 }}>
                {/* Table Header */}
                <View style={styles.tableHeadPurple}>
                  <Text style={[styles.thCell, { width: 45 }]}>#</Text>
                  <Text style={[styles.thCell, { width: 190, textAlign: "left", paddingLeft: 8 }]}>{tx("DISEASE NAME", "BIMARI KA NAAM")}</Text>
                  <Text style={[styles.thCell, { width: 230, textAlign: "left", paddingLeft: 8 }]}>{tx("PRESCRIBED MEDICINE", "TAJWEEZ KARDA DAWAAI")}</Text>
                  <Text style={[styles.thCell, { width: 220, textAlign: "left", paddingLeft: 8 }]}>{tx("DOSAGE & USAGE", "TAREEQA-E-ISTEMAAL")}</Text>
                  <Text style={[styles.thCell, { width: 170, textAlign: "left", paddingLeft: 8 }]}>{tx("CONSULTANT DOCTOR", "DOCTOR KA NAAM")}</Text>
                  <Text style={[styles.thCell, { width: 110 }]}>{tx("CONTACT", "RABTA")}</Text>
                  <Text style={[styles.thCell, { width: 75 }]}>{tx("ACT", "ACT")}</Text>
                </View>

                {/* Table Rows */}
                {filteredMedicalList.map((row, index) => (
                  <View
                    key={row.id}
                    style={[
                      styles.tableRow,
                      { backgroundColor: index % 2 === 0 ? colors.card : colors.surface, borderBottomColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.tdCell, { width: 45, color: colors.textMuted, fontWeight: "600" }]}>
                      {index + 1}
                    </Text>
                    <View style={{ width: 190, paddingLeft: 8 }}>
                      <Text style={{ fontSize: 12, fontWeight: "800", color: colors.text }}>
                        {row.diseaseName}
                      </Text>
                    </View>
                    <View style={{ width: 230, paddingLeft: 8 }}>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: mode === "dark" ? "#C4B5FD" : "#7C3AED" }}>
                        {row.medicineSolution}
                      </Text>
                      {row.cost ? (
                        <Text style={{ fontSize: 10, fontWeight: "800", color: "#059669", marginTop: 2 }}>
                          {tx("Cost:", "Kharcha:")} Rs. {row.cost.toLocaleString()}
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ width: 220, paddingLeft: 8 }}>
                      <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                        {row.instructions}
                      </Text>
                    </View>
                    <View style={{ width: 170, paddingLeft: 8 }}>
                      <Text style={{ fontSize: 12, fontWeight: "600", color: colors.text }}>
                        {row.doctorName}
                      </Text>
                      <Text style={{ fontSize: 10, color: colors.textMuted }}>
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
                    <View style={{ width: 75, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleOpenEditMedicine(row)}
                        style={[styles.editIconBtn, { backgroundColor: mode === "dark" ? colors.surface : "#EFF6FF", borderColor: colors.border }]}
                      >
                        <Ionicons name="create-outline" size={15} color="#2563EB" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleDeleteDoctorRow(row)}
                        style={[styles.deleteIconBtn, { backgroundColor: mode === "dark" ? "rgba(220, 38, 38, 0.15)" : "#FEF2F2", borderColor: mode === "dark" ? "#EF4444" : "#FECACA" }]}
                      >
                        <Ionicons name="trash-outline" size={15} color="#DC2626" />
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
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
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
                  style={[styles.modalCancelBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{tx("Cancel", "Radd Karein")}</Text>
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
          <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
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

              <FormField
                label={tx("Medicine / Treatment Cost (Rs.) - Optional", "Dawai / Ilaj Ka Kharcha - Rs. (Ikhtiyari)")}
                value={newMedCost}
                onChangeText={setNewMedCost}
                placeholder="e.g. 3500"
                keyboardType="numeric"
              />

              <View style={styles.modalActionRow}>
                <TouchableOpacity
                  onPress={() => setShowAddMedicineModal(false)}
                  style={[styles.modalCancelBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{tx("Cancel", "Radd Karein")}</Text>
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
          <View style={[styles.modalContent, { maxWidth: 440, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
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
                      { backgroundColor: colors.surface, borderColor: colors.border },
                      isSelected && [styles.reasonOptionItemActive, { backgroundColor: mode === "dark" ? "rgba(37, 99, 235, 0.2)" : "#EFF6FF", borderColor: "#3B82F6" }],
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <Ionicons
                        name={r.icon as any}
                        size={18}
                        color={isSelected ? (mode === "dark" ? "#93C5FD" : "#1E40AF") : colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.reasonOptionText,
                          { color: colors.text },
                          isSelected && [styles.reasonOptionTextActive, { color: mode === "dark" ? "#93C5FD" : "#1E40AF" }],
                        ]}
                      >
                        {reasonLabel}
                      </Text>
                    </View>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={18} color="#2563EB" />
                    ) : (
                      <Ionicons name="chevron-forward" size={14} color={colors.border} />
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
          <View style={[styles.modalContent, { maxWidth: 460, padding: 0, overflow: "hidden", backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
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
              <Text style={{ fontSize: 16, fontWeight: "800", color: colors.text, marginBottom: 6 }}>
                {deleteTarget?.title}
              </Text>
              {deleteTarget?.subtitle ? (
                <Text style={{ fontSize: 13, color: colors.textSecondary, marginBottom: 14, lineHeight: 18 }}>
                  {deleteTarget.subtitle}
                </Text>
              ) : null}

              <View style={{ backgroundColor: mode === "dark" ? "rgba(220, 38, 38, 0.15)" : "#FEF2F2", padding: 12, borderRadius: 8, borderWidth: 1, borderColor: mode === "dark" ? "#EF4444" : "#FECACA", marginBottom: 20 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: mode === "dark" ? "#FCA5A5" : "#B91C1C", lineHeight: 18 }}>
                  {tx(
                    "⚠️ Are you sure you want to delete this record? This action cannot be undone.",
                    "⚠️ Kya aap waqai is record ko table se hatana chahtay hain? Yeh amal wapas nahi laya ja sake ga."
                  )}
                </Text>
              </View>

              <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                <TouchableOpacity
                  onPress={() => setDeleteTarget(null)}
                  style={[styles.modalCancelBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{tx("No, Cancel", "Nahi, Radd Karein")}</Text>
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

      {/* ========================================================================= */}
      {/* MODAL: EDIT FEED ENTRY */}
      {/* ========================================================================= */}
      <Modal
        visible={!!editFeedTarget}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setEditFeedTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 500, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
            <View style={[styles.modalHeader, { backgroundColor: "#065F46" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons name="create" size={20} color="#FFFFFF" />
                <Text style={styles.modalTitle}>
                  {tx(
                    `Edit Feed Record (Day ${editFeedTarget?.dayNumber || ""})`,
                    `Feed Record Edit Karein (Day ${editFeedTarget?.dayNumber || ""})`
                  )}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setEditFeedTarget(null)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: 14, maxHeight: 460 }}>
              <View style={[styles.formRow, { alignItems: "flex-start", gap: 12, marginBottom: 14 }]}>
                <View style={{ flex: 2.2, minWidth: 155 }}>
                  <DateSelector
                    label={tx("DATE", "TAREEKH")}
                    isoValue={editFeedDateISO || formattedDateToISO(editFeedDate)}
                    formattedValue={editFeedDate}
                    showChips={false}
                    containerStyle={{ marginBottom: 0 }}
                    onSelectDate={(iso, formatted) => {
                      setEditFeedDateISO(iso);
                      setEditFeedDate(formatted);
                      setEditFeedDay(calculateFlockDay(iso));
                    }}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 90, maxWidth: 140 }}>
                  <FormField
                    label={tx("FLOCK DAY", "CHOOZAY KA DIN")}
                    value={editFeedDay}
                    onChangeText={setEditFeedDay}
                    placeholder="28"
                    keyboardType="number-pad"
                    containerStyle={{ marginBottom: 0 }}
                  />
                </View>
              </View>

              <FormField
                label={tx("Opening Stock (Bags)", "Shuru Stock (Borian)")}
                value={editFeedSfOpen}
                onChangeText={setEditFeedSfOpen}
                placeholder="0"
                keyboardType="number-pad"
              />

              <View style={[styles.formRow, { gap: 10 }]}>
                <View style={{ flex: 1 }}>
                  <FormField
                    label={tx("Day Feed (Bags)", "Din Ki Feed (Borian)")}
                    value={editFeedDayUsed}
                    onChangeText={setEditFeedDayUsed}
                    placeholder="0"
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <FormField
                    label={tx("Night Feed (Bags)", "Raat Ki Feed (Borian)")}
                    value={editFeedNightUsed}
                    onChangeText={setEditFeedNightUsed}
                    placeholder="0"
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <View style={[styles.formRow, { gap: 10 }]}>
                <View style={{ flex: 1 }}>
                  <FormField
                    label={tx("Stock IN Bags (+)", "Feed Aayi (+ Borian)")}
                    value={editFeedReceivedBags}
                    onChangeText={setEditFeedReceivedBags}
                    placeholder="0"
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabelText, { color: colors.text, marginBottom: 4 }]}>
                    {tx("Feed Brand", "Feed Brand")}
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setShowEditFeedBrandDropdown(!showEditFeedBrandDropdown)}
                    {...(Platform.OS === "web" ? ({ onClick: () => setShowEditFeedBrandDropdown(!showEditFeedBrandDropdown), cursor: "pointer" } as any) : {})}
                    style={[
                      styles.pickerBox,
                      {
                        minHeight: 46,
                        borderColor: showEditFeedBrandDropdown ? colors.primary : colors.border,
                        backgroundColor: colors.surface,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
                      <Ionicons name="bag" size={15} color={colors.primary} />
                      <Text
                        style={[
                          styles.pickerValueBig,
                          {
                            fontSize: 13,
                            color: editFeedReceivedBrand ? colors.text : colors.textMuted,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {editFeedReceivedBrand || tx("Select Brand...", "Brand Chunein...")}
                      </Text>
                    </View>
                    <Ionicons
                      name={showEditFeedBrandDropdown ? "chevron-up" : "chevron-down"}
                      size={16}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>

                  {showEditFeedBrandDropdown && (
                    <View
                      style={{
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 8,
                        backgroundColor: mode === "dark" ? colors.surface : "#F8FAFC",
                        padding: 6,
                        marginTop: 6,
                        maxHeight: 180,
                        zIndex: 100,
                      }}
                    >
                      <ScrollView nestedScrollEnabled style={{ maxHeight: 130 }} keyboardShouldPersistTaps="handled">
                        {feedBrandsList.map((item) => {
                          const isSelected = editFeedReceivedBrand === item.name;
                          return (
                            <TouchableOpacity
                              key={item.id}
                              onPress={() => {
                                setEditFeedReceivedBrand(item.name);
                                setShowEditFeedBrandDropdown(false);
                              }}
                              {...(Platform.OS === "web" ? ({ onClick: () => {
                                setEditFeedReceivedBrand(item.name);
                                setShowEditFeedBrandDropdown(false);
                              }, cursor: "pointer" } as any) : {})}
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                justifyContent: "space-between",
                                paddingVertical: 8,
                                paddingHorizontal: 10,
                                borderRadius: 6,
                                marginBottom: 2,
                                backgroundColor: isSelected ? "rgba(37, 99, 235, 0.12)" : "transparent",
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: isSelected ? "700" : "500",
                                  color: isSelected ? colors.primary : colors.text,
                                }}
                              >
                                {item.name}
                              </Text>
                              {isSelected && <Ionicons name="checkmark" size={14} color={colors.primary} />}
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    </View>
                  )}
                </View>
              </View>

              <FormField
                label={tx("Remarks / Notes", "Tafseelat / Remarks")}
                value={editFeedRemarks}
                onChangeText={setEditFeedRemarks}
                placeholder="-"
              />

              {/* Live Preview Summary */}
              <View style={[styles.calcSummaryBoxGreen, { backgroundColor: mode === "dark" ? "rgba(16, 185, 129, 0.15)" : "#ECFDF5", borderColor: mode === "dark" ? "#10B981" : "#A7F3D0" }]}>
                <View style={styles.calcSummaryRow}>
                  <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>{tx("24h Used Feed:", "24h Istemaal Feed:")}</Text>
                  <Text style={[styles.calcValBold, { color: "#DC2626" }]}>
                    {(parseInt(editFeedDayUsed, 10) || 0) + (parseInt(editFeedNightUsed, 10) || 0)} {tx("Bags", "Borian")}
                  </Text>
                </View>
                <View style={[styles.calcSummaryRow, styles.calcBorderTop, { borderTopColor: colors.border }]}>
                  <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>{tx("Calculated Closing Stock:", "Baqi Stock:")}</Text>
                  <Text style={[styles.calcValBold, { color: mode === "dark" ? "#6EE7B7" : "#065F46" }]}>
                    {Math.max(
                      0,
                      (parseInt(editFeedSfOpen, 10) || 0) +
                        (parseInt(editFeedReceivedBags, 10) || 0) -
                        ((parseInt(editFeedDayUsed, 10) || 0) + (parseInt(editFeedNightUsed, 10) || 0))
                    )}{" "}
                    {tx("Bags", "Borian")}
                  </Text>
                </View>
              </View>

              <View style={styles.modalActionRow}>
                <TouchableOpacity
                  onPress={() => setEditFeedTarget(null)}
                  style={[styles.modalCancelBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{tx("Cancel", "Radd Karein")}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleUpdateFeedRow}
                  style={styles.modalSaveBtnGreen}
                >
                  <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text style={styles.modalSaveText}>{tx("Update Feed", "Feed Update Karein")}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL: EDIT CHOOZA ENTRY */}
      {/* ========================================================================= */}
      <Modal
        visible={!!editChoozaTarget}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setEditChoozaTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 500, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
            <View style={[styles.modalHeader, { backgroundColor: "#1E40AF" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <MaterialCommunityIcons name="bird" size={20} color="#FFFFFF" />
                <Text style={styles.modalTitle}>
                  {tx(
                    `Edit Chick Record (Day ${editChoozaTarget?.dayNumber || ""})`,
                    `Chooza Record Edit Karein (Day ${editChoozaTarget?.dayNumber || ""})`
                  )}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setEditChoozaTarget(null)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: 14, maxHeight: 460 }}>
              <View style={[styles.formRow, { alignItems: "flex-start", gap: 12, marginBottom: 14 }]}>
                <View style={{ flex: 2.2, minWidth: 155 }}>
                  <DateSelector
                    label={tx("DATE", "TAREEKH")}
                    isoValue={editChoozaDateISO || formattedDateToISO(editChoozaDate)}
                    formattedValue={editChoozaDate}
                    showChips={false}
                    containerStyle={{ marginBottom: 0 }}
                    onSelectDate={(iso, formatted) => {
                      setEditChoozaDateISO(iso);
                      setEditChoozaDate(formatted);
                      setEditChoozaDay(calculateFlockDay(iso));
                    }}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 90, maxWidth: 140 }}>
                  <FormField
                    label={tx("FLOCK DAY", "CHOOZAY KA DIN")}
                    value={editChoozaDay}
                    onChangeText={setEditChoozaDay}
                    placeholder="28"
                    keyboardType="number-pad"
                    containerStyle={{ marginBottom: 0 }}
                  />
                </View>
              </View>

              <View style={[styles.formRow, { gap: 10 }]}>
                <View style={{ flex: 1.3 }}>
                  <FormField
                    label={tx("Starting Birds", "Shuru Chooza")}
                    value={editChoozaPlaced}
                    onChangeText={setEditChoozaPlaced}
                    placeholder="0"
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ flex: 0.7 }}>
                  <FormField
                    label={tx("Culls", "Kaat")}
                    value={editChoozaEs}
                    onChangeText={setEditChoozaEs}
                    placeholder="0"
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <View style={[styles.formRow, { gap: 10 }]}>
                <View style={{ flex: 1 }}>
                  <FormField
                    label={tx("Day Mortality", "Din Ki Maut")}
                    value={editChoozaMortDay}
                    onChangeText={setEditChoozaMortDay}
                    placeholder="0"
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <FormField
                    label={tx("Night Mortality", "Raat Ki Maut")}
                    value={editChoozaMortNight}
                    onChangeText={setEditChoozaMortNight}
                    placeholder="0"
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <View style={{ marginBottom: 14 }}>
                <Text style={[styles.fieldLabelText, { color: colors.text, marginBottom: 4 }]}>
                  {tx("Mortality Reason", "Mout Ki Wajah")}
                </Text>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setShowEditReasonList(!showEditReasonList)}
                  {...(Platform.OS === "web" ? ({ onClick: () => setShowEditReasonList(!showEditReasonList), cursor: "pointer" } as any) : {})}
                  style={[
                    styles.pickerBox,
                    {
                      minHeight: 46,
                      borderColor: showEditReasonList ? colors.primary : colors.border,
                      backgroundColor: colors.surface,
                    },
                  ]}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                    <View style={[styles.pickerIconCircleBlue, { backgroundColor: "#1E40AF", width: 28, height: 28, borderRadius: 14 }]}>
                      <Ionicons name="list" size={15} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.pickerValueBig, { fontSize: 14, color: colors.text }]} numberOfLines={1}>
                        {editChoozaReason || "Normal"}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name={showEditReasonList ? "chevron-up" : "chevron-down"} size={16} color={colors.textSecondary} />
                </TouchableOpacity>

                {showEditReasonList && (
                  <View
                    style={{
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 8,
                      backgroundColor: mode === "dark" ? colors.surface : "#F8FAFC",
                      padding: 6,
                      marginTop: 6,
                      maxHeight: 220,
                    }}
                  >
                    <ScrollView nestedScrollEnabled={true} style={{ maxHeight: 200 }}>
                      {MORTALITY_REASONS.map((r, idx) => {
                        const reasonLabel = isUrdu ? r.ur : r.en;
                        const isSelected = editChoozaReason === reasonLabel;
                        return (
                          <TouchableOpacity
                            key={idx}
                            onPress={() => {
                              setEditChoozaReason(reasonLabel);
                              setShowEditReasonList(false);
                            }}
                            {...(Platform.OS === "web" ? ({ onClick: () => {
                              setEditChoozaReason(reasonLabel);
                              setShowEditReasonList(false);
                            }, cursor: "pointer" } as any) : {})}
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "space-between",
                              paddingVertical: 10,
                              paddingHorizontal: 12,
                              borderRadius: 6,
                              marginBottom: 4,
                              backgroundColor: isSelected
                                ? (mode === "dark" ? "rgba(37, 99, 235, 0.25)" : "#EFF6FF")
                                : "transparent",
                            }}
                          >
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                              <Ionicons
                                name={r.icon as any}
                                size={16}
                                color={isSelected ? "#2563EB" : colors.textSecondary}
                              />
                              <Text
                                style={{
                                  color: isSelected ? (mode === "dark" ? "#93C5FD" : "#1E40AF") : colors.text,
                                  fontWeight: isSelected ? "700" : "500",
                                  fontSize: 13,
                                }}
                              >
                                {reasonLabel}
                              </Text>
                            </View>
                            {isSelected && <Ionicons name="checkmark-circle" size={16} color="#2563EB" />}
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                )}
              </View>

              {/* Live Preview Summary */}
              <View style={[styles.calcSummaryBoxDark, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.calcSummaryRow}>
                  <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>{tx("24h Total Mortality:", "24h Kul Amwaat:")}</Text>
                  <Text style={[styles.calcValBold, { color: "#DC2626" }]}>
                    {(parseInt(editChoozaMortDay, 10) || 0) + (parseInt(editChoozaMortNight, 10) || 0)} {tx("Birds", "Chooza")}
                  </Text>
                </View>
                <View style={[styles.calcSummaryRow, styles.calcBorderTop, { borderTopColor: colors.border }]}>
                  <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>{tx("Surviving Live Birds:", "Baqi Zinda Chooza:")}</Text>
                  <Text style={[styles.calcValBold, { color: mode === "dark" ? "#93C5FD" : "#2563EB" }]}>
                    {Math.max(
                      0,
                      (parseInt(editChoozaPlaced, 10) || 0) -
                        ((parseInt(editChoozaMortDay, 10) || 0) + (parseInt(editChoozaMortNight, 10) || 0))
                    ).toLocaleString()}{" "}
                    {tx("Birds", "Chooza")}
                  </Text>
                </View>
              </View>

              <View style={styles.modalActionRow}>
                <TouchableOpacity
                  onPress={() => setEditChoozaTarget(null)}
                  style={[styles.modalCancelBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{tx("Cancel", "Radd Karein")}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleUpdateChoozaRow}
                  style={styles.modalSaveBtnBlue}
                >
                  <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text style={styles.modalSaveText}>{tx("Update Chick", "Chooza Update Karein")}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL: EDIT DOCTOR CONTACT */}
      {/* ========================================================================= */}
      <Modal
        visible={!!editDoctorTarget}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setEditDoctorTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 500, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
            <View style={[styles.modalHeader, { backgroundColor: "#7C3AED" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons name="create" size={20} color="#FFFFFF" />
                <Text style={styles.modalTitle}>{tx("Edit Doctor Information", "Doctor Ki Maloomat Edit Karein")}</Text>
              </View>
              <TouchableOpacity onPress={() => setEditDoctorTarget(null)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: 14, maxHeight: 460 }}>
              <FormField
                label={tx("Doctor Name", "Doctor Ka Naam")}
                value={editDocName}
                onChangeText={setEditDocName}
                placeholder="Dr. Ahsan"
              />

              <FormField
                label={tx("Phone Number", "Phone Number")}
                value={editDocPhone}
                onChangeText={setEditDocPhone}
                placeholder="0300-5551234"
                keyboardType="phone-pad"
              />

              <FormField
                label={tx("Specialization / Specialty", "Shoba / Specialization")}
                value={editDocSpec}
                onChangeText={setEditDocSpec}
                placeholder="Poultry Specialist"
              />

              <FormField
                label={tx("Available Hours / Clinic", "Auqaat-e-Kaar")}
                value={editDocHours}
                onChangeText={setEditDocHours}
                placeholder="09:00 AM - 08:00 PM"
              />

              <View style={styles.modalActionRow}>
                <TouchableOpacity
                  onPress={() => setEditDoctorTarget(null)}
                  style={[styles.modalCancelBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{tx("Cancel", "Radd Karein")}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleUpdateDoctorContact}
                  style={styles.modalSaveBtnPurple}
                >
                  <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text style={styles.modalSaveText}>{tx("Update Doctor", "Doctor Update Karein")}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL: EDIT MEDICINE GUIDE */}
      {/* ========================================================================= */}
      <Modal
        visible={!!editMedicineTarget}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setEditMedicineTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 500, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
            <View style={[styles.modalHeader, { backgroundColor: "#065F46" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <MaterialCommunityIcons name="pill" size={20} color="#FFFFFF" />
                <Text style={styles.modalTitle}>{tx("Edit Medicine Guide", "Dawaai Guide Edit Karein")}</Text>
              </View>
              <TouchableOpacity onPress={() => setEditMedicineTarget(null)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: 14, maxHeight: 460 }}>
              <FormField
                label={tx("Disease Name", "Bimari Ka Naam")}
                value={editMedDisease}
                onChangeText={setEditMedDisease}
                placeholder="e.g. CRD / Saans Ka Masla"
              />

              <FormField
                label={tx("Prescribed Medicine / Solution", "Tajweez Karda Dawaai / Solution")}
                value={editMedSolution}
                onChangeText={setEditMedSolution}
                placeholder="e.g. Ventilin + Mucolator"
                textColor="#059669"
              />

              <FormField
                label={tx("Dosage & Usage Instructions", "Dene Ka Tareeqa / Miqdar")}
                value={editMedDosage}
                onChangeText={setEditMedDosage}
                placeholder="Subah ke 200L taza paani mein 3 din musalsal"
              />

              <View style={styles.formRow}>
                <FormField
                  label={tx("Consultant Doctor", "Doctor Ka Naam")}
                  value={editMedDoctorName}
                  onChangeText={setEditMedDoctorName}
                  placeholder="Dr. Ahsan"
                  containerStyle={{ flex: 1, marginRight: 10, marginBottom: 0 }}
                />
                <FormField
                  label={tx("Doctor Phone", "Doctor Phone")}
                  value={editMedDoctorPhone}
                  onChangeText={setEditMedDoctorPhone}
                  placeholder="0300-5551234"
                  keyboardType="phone-pad"
                  containerStyle={{ flex: 1, marginBottom: 0 }}
                />
              </View>

              <View style={styles.modalActionRow}>
                <TouchableOpacity
                  onPress={() => setEditMedicineTarget(null)}
                  style={[styles.modalCancelBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{tx("Cancel", "Radd Karein")}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleUpdateMedicineGuide}
                  style={styles.modalSaveBtnGreen}
                >
                  <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text style={styles.modalSaveText}>{tx("Update Guide", "Guide Update Karein")}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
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
    borderRadius: 8,
    padding: 10,
    borderLeftWidth: 4,
    borderWidth: 1,
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#94A3B8",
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
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  sectionTabBtnInactive: {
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
    color: "#94A3B8",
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
    borderRadius: 12,
    borderWidth: 1,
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
    paddingBottom: 10,
    marginBottom: 12,
  },
  doctorSectionCardTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  doctorSectionCardSub: {
    fontSize: 11,
    color: "#94A3B8",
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
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
  },
  docCardName: {
    fontSize: 14,
    fontWeight: "800",
  },
  docCardSpec: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 2,
  },
  docCardHours: {
    fontSize: 10,
    color: "#94A3B8",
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
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 10,
    flexWrap: "wrap",
    gap: 8,
  },
  tableTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  tableSub: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 1,
  },
  recordBadgeGreen: {
    backgroundColor: "rgba(5, 150, 105, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#10B981",
  },
  recordBadgeTextGreen: {
    fontSize: 11,
    fontWeight: "700",
    color: "#34D399",
  },
  recordBadgeDark: {
    backgroundColor: "rgba(148, 163, 184, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#475569",
  },
  recordBadgeTextDark: {
    fontSize: 11,
    fontWeight: "700",
    color: "#CBD5E1",
  },
  inheritBadgeGreen: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(5, 150, 105, 0.15)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#10B981",
  },
  inheritBadgeTextGreen: {
    fontSize: 10,
    fontWeight: "700",
    color: "#34D399",
  },
  inheritBadgeBlue: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(37, 99, 235, 0.15)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#3B82F6",
  },
  inheritBadgeTextBlue: {
    fontSize: 10,
    fontWeight: "700",
    color: "#60A5FA",
  },
  recordBadgePurple: {
    backgroundColor: "rgba(124, 58, 237, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#8B5CF6",
  },
  recordBadgeTextPurple: {
    fontSize: 11,
    fontWeight: "700",
    color: "#A78BFA",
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
    backgroundColor: "#334155",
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
    borderRadius: 8,
    borderWidth: 1,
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
    borderBottomColor: "#334155",
    minHeight: 40,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  tdCell: {
    fontSize: 11,
    textAlign: "center",
  },
  dayPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  dayPillText: {
    fontSize: 10,
    fontWeight: "700",
  },
  usedBadge: {
    backgroundColor: "rgba(220, 38, 38, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#EF4444",
  },
  usedBadgeText: {
    color: "#F87171",
    fontSize: 11,
    fontWeight: "800",
  },
  balanceBadge: {
    backgroundColor: "rgba(5, 150, 105, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#10B981",
  },
  balanceBadgeText: {
    color: "#34D399",
    fontSize: 11,
    fontWeight: "800",
  },
  mortBadge: {
    backgroundColor: "rgba(220, 38, 38, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#EF4444",
  },
  mortBadgeText: {
    color: "#F87171",
    fontSize: 11,
    fontWeight: "800",
  },
  liveBadge: {
    backgroundColor: "rgba(37, 99, 235, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#3B82F6",
  },
  liveBadgeText: {
    color: "#60A5FA",
    fontSize: 11,
    fontWeight: "800",
  },
  editIconBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: "rgba(37, 99, 235, 0.15)",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#3B82F6",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as any) : {}),
  },
  deleteIconBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: "rgba(220, 38, 38, 0.15)",
    borderWidth: 1,
    borderColor: "#EF4444",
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
    borderTopWidth: 2,
    borderTopColor: "#334155",
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  tfCell: {
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
  },
  searchBarBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderStyle: "solid",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  fieldLabelText: {
    fontSize: 11,
    fontWeight: "900",
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  blackInputBox: {
    borderWidth: 1,
    borderStyle: "solid",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 0,
    height: 50,
    minHeight: 50,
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
    borderWidth: 1,
    borderStyle: "solid",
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
  },
  quickChipTextActive: {
    color: "#FFFFFF",
  },
  shiftPresetChip: {
    borderWidth: 1,
    borderStyle: "solid",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  shiftPresetChipActive: {
    backgroundColor: "#059669",
    borderColor: "#059669",
  },
  shiftPresetTitle: {
    fontSize: 11,
    fontWeight: "800",
  },
  shiftPresetTitleActive: {
    color: "#FFFFFF",
  },
  shiftPresetDesc: {
    fontSize: 10,
    marginTop: 1,
  },
  shiftPresetDescActive: {
    color: "#E2E8F0",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  modalContent: {
    borderRadius: 12,
    width: "100%",
    maxWidth: 540,
    maxHeight: "94%",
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
    minHeight: 46,
  },
  calcSummaryBoxGreen: {
    backgroundColor: "rgba(5, 150, 105, 0.12)",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "#10B981",
    borderRadius: 8,
    padding: 12,
    marginVertical: 12,
  },
  calcSummaryBoxDark: {
    borderWidth: 1,
    borderStyle: "solid",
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
    borderTopColor: "#334155",
    paddingTop: 6,
    marginTop: 4,
  },
  calcLabel: {
    fontSize: 12,
    color: "#94A3B8",
    fontWeight: "600",
    flex: 1,
    flexShrink: 1,
  },
  calcVal: {
    fontSize: 12,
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
  },
  modalCancelText: {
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
    backgroundColor: "#1E293B",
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
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    height: 50,
    minHeight: 50,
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
    fontSize: 13.5,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  pickerValueTime: {
    fontSize: 14,
    fontWeight: "800",
  },
  pickerValueSub: {
    fontSize: 10,
    color: "#94A3B8",
    marginTop: 1,
  },
  pickerBadgeGreen: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(5, 150, 105, 0.15)",
    borderWidth: 1,
    borderColor: "#059669",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
    gap: 3,
  },
  pickerBadgeTextGreen: {
    fontSize: 10,
    fontWeight: "800",
  },
  calendarSelectedBanner: {
    borderWidth: 1.5,
    borderColor: "#059669",
    borderRadius: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    marginBottom: 7,
    alignItems: "center",
  },
  calendarSelectedLabel: {
    fontSize: 10,
    color: "#10B981",
    fontWeight: "700",
  },
  calendarSelectedValue: {
    fontSize: 15,
    fontWeight: "900",
    color: "#10B981",
    marginTop: 1,
  },
  calendarMonthRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  calendarMonthTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  calNavBtn: {
    padding: 4,
    borderRadius: 5,
    borderWidth: 1,
  },
  calendarWeekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderRadius: 6,
    paddingVertical: 4,
    marginBottom: 4,
  },
  calWeekCell: {
    flex: 1,
    alignItems: "center",
  },
  calWeekText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#94A3B8",
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
  },
  calDayCellEmpty: {
    width: "14.285%",
    height: 30,
  },
  calDayCell: {
    width: "14.285%",
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 6,
    marginVertical: 1,
    ...(Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as any) : {}),
  },
  calDayCellActive: {
    backgroundColor: "#059669",
  },
  calDayText: {
    fontSize: 12,
    fontWeight: "700",
  },
  calDayTextActive: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  timeClockBanner: {
    borderWidth: 1.5,
    borderColor: "#2563EB",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    alignItems: "center",
  },
  timeClockBannerLabel: {
    fontSize: 11,
    fontWeight: "700",
  },
  timeClockBannerBig: {
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: 1,
    marginTop: 2,
  },
  ampmToggleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: "solid",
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
  },
  timeNumberTextActive: {
    color: "#FFFFFF",
  },
  registerTopFormCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "solid",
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
    borderBottomColor: "#334155",
    paddingBottom: 10,
  },
  formMainTitle: {
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  formMainSubtitle: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 2,
  },
  notebookBadge: {
    backgroundColor: "rgba(5, 150, 105, 0.15)",
    borderWidth: 1,
    borderColor: "#059669",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  notebookBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#10B981",
  },
  toggleFormBtn: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderStyle: "solid",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  toggleFormText: {
    fontSize: 11,
    fontWeight: "800",
  },
  formSectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  formSectionSub: {
    fontSize: 10,
    fontWeight: "700",
    color: "#94A3B8",
  },
  inOutTypeBtn: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderStyle: "solid",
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
    backgroundColor: "#334155",
    borderColor: "#334155",
  },
  inOutTypeText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#94A3B8",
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
    marginBottom: 8,
  },
  reasonOptionItemActive: {
    borderColor: "#2563EB",
    backgroundColor: "rgba(37, 99, 235, 0.15)",
  },
  reasonOptionText: {
    fontSize: 13,
    fontWeight: "700",
  },
  reasonOptionTextActive: {
    color: "#60A5FA",
    fontWeight: "800",
  },
});
