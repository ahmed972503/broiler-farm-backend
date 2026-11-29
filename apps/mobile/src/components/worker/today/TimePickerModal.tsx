import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../theme";
import { useTranslation } from "react-i18next";
import { modalStyles as styles } from "./modalStyles";

export interface TimePickerModalProps {
  visible: boolean;
  title: string;
  initialTime12: string;
  onClose: () => void;
  onSelectTime: (time12: string, time24: string) => void;
}

export function TimePickerModal({
  visible,
  title,
  initialTime12,
  onClose,
  onSelectTime,
}: TimePickerModalProps) {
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

  useEffect(() => {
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
    const formattedHourStr = q.h < 10 ? `0${q.h}` : `${q.h}`;
    const time12 = `${formattedHourStr}:${q.m} ${q.ap}`;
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
