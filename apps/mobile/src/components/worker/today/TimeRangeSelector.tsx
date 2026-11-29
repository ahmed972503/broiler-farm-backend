import React, { useState } from "react";
import { View, Text, TouchableOpacity, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../theme";
import { useTranslation } from "react-i18next";
import { TimePickerModal } from "./TimePickerModal";
import { sectionStyles as styles } from "./sectionStyles";
import { TimeRangeSelectorProps } from "./types";

export function TimeRangeSelector({
  start24,
  end24,
  start12,
  end12,
  onSelectTimes,
}: TimeRangeSelectorProps) {
  const { colors } = useTheme();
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
