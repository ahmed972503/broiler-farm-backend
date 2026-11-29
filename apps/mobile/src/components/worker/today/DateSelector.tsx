import React, { useState } from "react";
import { View, Text, TouchableOpacity, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../theme";
import { useTranslation } from "react-i18next";
import { isoToFormattedDate } from "./helpers";
import { CalendarPickerModal } from "./CalendarPickerModal";
import { modalStyles as styles } from "./modalStyles";

export interface DateSelectorProps {
  label: string;
  isoValue: string;
  formattedValue: string;
  onSelectDate: (iso: string, formatted: string) => void;
  containerStyle?: any;
  showChips?: boolean;
}

export function DateSelector({
  label,
  isoValue,
  formattedValue,
  onSelectDate,
  containerStyle,
  showChips = true,
}: DateSelectorProps) {
  const { colors } = useTheme();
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
