import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  Pressable,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, brandColors } from "../../../theme";
import { useTranslation } from "react-i18next";
import { getTodayISO, isoToFormattedDate } from "./helpers";
import { modalStyles as styles } from "./modalStyles";

export interface CalendarPickerModalProps {
  visible: boolean;
  currentISO: string;
  onClose: () => void;
  onSelectDate: (iso: string, formatted: string) => void;
}

export function CalendarPickerModal({
  visible,
  currentISO,
  onClose,
  onSelectDate,
}: CalendarPickerModalProps) {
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
  useEffect(() => {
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
          <View style={[styles.modalHeader, { backgroundColor: brandColors.primaryDarker, paddingVertical: 10, paddingHorizontal: 14 }]}>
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
            <View style={[styles.calendarSelectedBanner, { backgroundColor: mode === "dark" ? brandColors.primaryLightAlpha15 : brandColors.primaryBg, borderColor: brandColors.primaryLight }]}>
              <Text style={[styles.calendarSelectedLabel, { color: mode === "dark" ? brandColors.primaryBorderLight : brandColors.primaryDarker }]}>{tx("Selected Date:", "Muntakhab Shuda Tareekh:")}</Text>
              <Text style={[styles.calendarSelectedValue, { color: mode === "dark" ? brandColors.primaryBorder : brandColors.primaryDarker }]}>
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
