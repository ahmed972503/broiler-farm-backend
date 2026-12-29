import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ScrollView,
  Platform,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, brandColors, onBrandPaletteChange } from "../../theme";
import { useTranslation } from "react-i18next";

export function formatISODate(iso: string): string {
  if (!iso) return "";
  const parts = iso.split("-").map(Number);
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    const months = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    const day = parts[2] < 10 ? `0${parts[2]}` : `${parts[2]}`;
    const month = months[Math.max(0, Math.min(11, parts[1] - 1))];
    return `${day}-${month}-${parts[0]}`;
  }
  return iso;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1 < 10 ? `0${now.getMonth() + 1}` : `${now.getMonth() + 1}`;
  const d = now.getDate() < 10 ? `0${now.getDate()}` : `${now.getDate()}`;
  return `${y}-${m}-${d}`;
}

export function addDaysToISO(iso: string, days: number): string {
  if (!iso) return getTodayISO();
  const parts = iso.split("-").map(Number);
  if (parts.length === 3) {
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    date.setDate(date.getDate() + days);
    const y = date.getFullYear();
    const m = date.getMonth() + 1 < 10 ? `0${date.getMonth() + 1}` : `${date.getMonth() + 1}`;
    const d = date.getDate() < 10 ? `0${date.getDate()}` : `${date.getDate()}`;
    return `${y}-${m}-${d}`;
  }
  return iso;
}

export interface DatePickerModalProps {
  visible: boolean;
  currentISO: string;
  title?: string;
  onClose: () => void;
  onSelectDate: (iso: string) => void;
  quickPresets?: { label: string; iso: string }[];
}

export function DatePickerModal({
  visible,
  currentISO,
  title,
  onClose,
  onSelectDate,
  quickPresets,
}: DatePickerModalProps) {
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
  // Monday as index 0
  const startOffset = (firstDayIndex + 6) % 7;

  const handleSelectDay = (cellISO: string) => {
    setTempSelectedISO(cellISO);
    onSelectDate(cellISO);
    onClose();
  };

  const handleConfirmDate = () => {
    const targetISO = tempSelectedISO || currentISO || getTodayISO();
    onSelectDate(targetISO);
    onClose();
  };

  return (
    <Modal visible={visible} transparent={true} animationType="fade" onRequestClose={onClose}>
      <View style={modalStyles.overlay}>
        <View style={[modalStyles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {/* Header */}
          <View style={[modalStyles.header, { backgroundColor: brandColors.primaryDarker }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="calendar" size={19} color="#FFFFFF" />
              <Text style={modalStyles.title}>
                {title || tx("Select Date", "Tareekh Chunein")}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={{ maxHeight: 440 }}
            contentContainerStyle={{ padding: 14 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Selected Date Preview Banner */}
            <View
              style={[
                modalStyles.previewBanner,
                {
                  backgroundColor: mode === "dark" ? brandColors.primaryLightAlpha15 : brandColors.primaryBg,
                  borderColor: brandColors.primaryLight,
                },
              ]}
            >
              <Text
                style={[
                  modalStyles.previewLabel,
                  { color: mode === "dark" ? brandColors.primaryBorderLight : brandColors.primaryDarker },
                ]}
              >
                {tx("Selected Date:", "Muntakhab Shuda Tareekh:")}
              </Text>
              <Text
                style={[
                  modalStyles.previewValue,
                  { color: mode === "dark" ? brandColors.primaryBorder : brandColors.primaryDarker },
                ]}
              >
                {formatISODate(tempSelectedISO)} ({tempSelectedISO})
              </Text>
            </View>

            {/* Quick Presets if provided */}
            {quickPresets && quickPresets.length > 0 && (
              <View style={{ marginBottom: 12 }}>
                <Text style={[modalStyles.sectionLabel, { color: colors.textSecondary }]}>
                  {tx("QUICK SELECTION:", "JALDI INTIKHAB:")}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: "row", gap: 6 }}>
                  {quickPresets.map((preset, idx) => (
                    <TouchableOpacity
                      key={idx}
                      onPress={() => handleSelectDay(preset.iso)}
                      style={[
                        modalStyles.presetChip,
                        {
                          backgroundColor: tempSelectedISO === preset.iso ? brandColors.primaryDarker : colors.surface,
                          borderColor: tempSelectedISO === preset.iso ? brandColors.primaryDarker : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          modalStyles.presetChipText,
                          { color: tempSelectedISO === preset.iso ? "#FFFFFF" : colors.text },
                        ]}
                      >
                        {preset.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Month & Year Navigation */}
            <View style={modalStyles.navRow}>
              <TouchableOpacity
                onPress={handlePrevMonth}
                style={[modalStyles.navBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </TouchableOpacity>
              <Text style={[modalStyles.navTitle, { color: colors.text }]}>
                {monthNames[viewMonth]} {viewYear}
              </Text>
              <TouchableOpacity
                onPress={handleNextMonth}
                style={[modalStyles.navBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="chevron-forward" size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            {/* Weekdays Header */}
            <View style={[modalStyles.weekRow, { backgroundColor: colors.surface }]}>
              {weekDays.map((wd) => (
                <View key={wd} style={modalStyles.weekCell}>
                  <Text style={[modalStyles.weekText, { color: colors.textSecondary }]}>{wd}</Text>
                </View>
              ))}
            </View>

            {/* Days Grid */}
            <View style={modalStyles.grid}>
              {Array.from({ length: startOffset }).map((_, idx) => (
                <View key={`empty-${idx}`} style={modalStyles.emptyCell} />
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
                    style={({ pressed }) => [
                      modalStyles.dayCell,
                      isSelected && modalStyles.dayCellActive,
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text
                      style={[
                        modalStyles.dayText,
                        { color: colors.text },
                        isSelected && modalStyles.dayTextActive,
                      ]}
                    >
                      {dayNum}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Action Buttons */}
            <View style={modalStyles.actionRow}>
              <TouchableOpacity
                onPress={onClose}
                style={[modalStyles.cancelBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={[modalStyles.cancelText, { color: colors.textSecondary }]}>
                  {tx("Cancel", "Radd Karein")}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleConfirmDate} style={modalStyles.confirmBtn}>
                <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={modalStyles.confirmText}>
                  {tx("Confirm Date", "Tareekh Tay Karein")}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export interface DatePickerFieldProps {
  label: string;
  value: string; // ISO format: YYYY-MM-DD
  onChangeDate: (iso: string) => void;
  containerStyle?: ViewStyle;
  modalTitle?: string;
  quickPresets?: { label: string; iso: string }[];
}

export function DatePickerField({
  label,
  value,
  onChangeDate,
  containerStyle,
  modalTitle,
  quickPresets,
}: DatePickerFieldProps) {
  const { colors, typography, spacing } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);
  const [showModal, setShowModal] = useState(false);

  // Web: native date input — RN Modal leaves invisible overlays that block all fields
  if (Platform.OS === "web") {
    return (
      <View style={[{ marginBottom: spacing.md }, containerStyle]}>
        {label ? (
          <Text
            style={{
              fontSize: typography.sizes.sm,
              fontWeight: typography.weights.semibold,
              color: colors.text,
              marginBottom: spacing.xs,
            }}
          >
            {label}
          </Text>
        ) : null}
        <View
          style={[
            fieldStyles.inputBox,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              gap: 8,
            },
          ]}
        >
          <View style={fieldStyles.iconBadge}>
            <Ionicons name="calendar-outline" size={17} color="#FFFFFF" />
          </View>
          {React.createElement("input", {
            type: "date",
            value: value || getTodayISO(),
            onChange: (e: any) => onChangeDate(e?.target?.value || getTodayISO()),
            style: {
              flex: 1,
              minWidth: 0,
              border: "none",
              outline: "none",
              background: "transparent",
              color: colors.text,
              fontSize: 14,
              fontWeight: 700,
              fontFamily: "inherit",
              padding: "4px 0",
              cursor: "pointer",
            },
          })}
        </View>
        {quickPresets && quickPresets.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {quickPresets.map((preset, idx) => (
              <TouchableOpacity
                key={idx}
                onPress={() => onChangeDate(preset.iso)}
                style={[
                  fieldStyles.webPreset,
                  {
                    backgroundColor:
                      value === preset.iso ? brandColors.primaryDarker : colors.surface,
                    borderColor:
                      value === preset.iso ? brandColors.primaryDarker : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: value === preset.iso ? "#FFFFFF" : colors.text,
                  }}
                >
                  {preset.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={[{ marginBottom: spacing.md }, containerStyle]}>
      {label && (
        <Text
          style={{
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.semibold,
            color: colors.text,
            marginBottom: spacing.xs,
          }}
        >
          {label}
        </Text>
      )}

      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setShowModal(true)}
        style={[
          fieldStyles.inputBox,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
        ]}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
          <View style={fieldStyles.iconBadge}>
            <Ionicons name="calendar-outline" size={17} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[fieldStyles.mainValue, { color: colors.text }]} numberOfLines={1}>
              {value || getTodayISO()}
            </Text>
            <Text style={[fieldStyles.subValue, { color: colors.textSecondary }]} numberOfLines={1}>
              {formatISODate(value) || tx("Tap to choose date", "Tareekh chunein")}
            </Text>
          </View>
        </View>

        <Ionicons name="chevron-down" size={16} color={colors.textSecondary} style={{ marginRight: 4 }} />
      </TouchableOpacity>

      {showModal ? (
        <DatePickerModal
          visible={showModal}
          currentISO={value || getTodayISO()}
          title={modalTitle || label}
          onClose={() => setShowModal(false)}
          onSelectDate={onChangeDate}
          quickPresets={quickPresets}
        />
      ) : null}
    </View>
  );
}

const createModalStyles = () => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
    zIndex: 9999,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  title: {
    fontSize: 15,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  previewBanner: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  previewLabel: {
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 2,
  },
  previewValue: {
    fontSize: 15,
    fontWeight: "900",
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: "800",
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    marginRight: 6,
  },
  presetChipText: {
    fontSize: 11,
    fontWeight: "700",
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  navTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  weekRow: {
    flexDirection: "row",
    borderRadius: 6,
    paddingVertical: 6,
    marginBottom: 6,
  },
  weekCell: {
    flex: 1,
    alignItems: "center",
  },
  weekText: {
    fontSize: 11,
    fontWeight: "700",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 10,
  },
  emptyCell: {
    width: "14.28%",
    height: 38,
  },
  dayCell: {
    width: "14.28%",
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 6,
  },
  dayCellActive: {
    backgroundColor: brandColors.primary,
  },
  dayText: {
    fontSize: 13,
    fontWeight: "600",
  },
  dayTextActive: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  actionRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 8,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  cancelText: {
    fontSize: 12,
    fontWeight: "600",
  },
  confirmBtn: {
    backgroundColor: brandColors.primary,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  confirmText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});

const modalStyles = createModalStyles();
// Rebuild captured brand colors when the owner changes the app theme.
onBrandPaletteChange(() => Object.assign(modalStyles, createModalStyles()));

const fieldStyles = StyleSheet.create({
  inputBox: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: brandColors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  mainValue: {
    fontSize: 14,
    fontWeight: "800",
  },
  subValue: {
    fontSize: 11,
    marginTop: 1,
  },
  webPreset: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
});
