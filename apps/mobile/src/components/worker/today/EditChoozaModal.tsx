import React from "react";
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  Platform,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "../../../theme";
import { useTranslation } from "react-i18next";
import { ChoozaEntry, MORTALITY_REASONS } from "./types";
import { FormField } from "./FormField";
import { DateSelector } from "./DateSelector";
import { formattedDateToISO, calculateFlockDay } from "./helpers";
import { modalStyles as styles } from "./modalStyles";

export interface EditChoozaModalProps {
  visible: boolean;
  target: ChoozaEntry | null;
  onClose: () => void;
  onUpdate: () => void;
  date: string;
  dateISO: string;
  day: string;
  placed: string;
  mortDay: string;
  mortNight: string;
  culls: string;
  reason: string;
  showReasonList: boolean;
  onChangeDate: (iso: string, formatted: string) => void;
  onChangeDay: (v: string) => void;
  onChangePlaced: (v: string) => void;
  onChangeMortDay: (v: string) => void;
  onChangeMortNight: (v: string) => void;
  onChangeCulls: (v: string) => void;
  onChangeReason: (v: string) => void;
  onToggleReasonList: () => void;
}

export function EditChoozaModal({
  visible,
  target,
  onClose,
  onUpdate,
  date,
  dateISO,
  day,
  placed,
  mortDay,
  mortNight,
  culls,
  reason,
  showReasonList,
  onChangeDate,
  onChangeDay,
  onChangePlaced,
  onChangeMortDay,
  onChangeMortNight,
  onChangeCulls,
  onChangeReason,
  onToggleReasonList,
}: EditChoozaModalProps) {
  const { colors, mode } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { maxWidth: 500, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
          <View style={[styles.modalHeader, { backgroundColor: "#1E40AF" }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <MaterialCommunityIcons name="bird" size={20} color="#FFFFFF" />
              <Text style={styles.modalTitle}>
                {tx(
                  `Edit Chick Record (Day ${target?.dayNumber || ""})`,
                  `Chooza Record Edit Karein (Day ${target?.dayNumber || ""})`
                )}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ padding: 14, maxHeight: 460 }}>
            <View style={[styles.formRow, { alignItems: "flex-start", gap: 12, marginBottom: 14 }]}>
              <View style={{ flex: 2.2, minWidth: 155 }}>
                <DateSelector
                  label={tx("DATE", "TAREEKH")}
                  isoValue={dateISO || formattedDateToISO(date)}
                  formattedValue={date}
                  showChips={false}
                  containerStyle={{ marginBottom: 0 }}
                  onSelectDate={(iso, formatted) => {
                    onChangeDate(iso, formatted);
                    onChangeDay(calculateFlockDay(iso));
                  }}
                />
              </View>
              <View style={{ flex: 1, minWidth: 90, maxWidth: 140 }}>
                <FormField
                  label={tx("FLOCK DAY", "CHOOZAY KA DIN")}
                  value={day}
                  onChangeText={onChangeDay}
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
                  value={placed}
                  onChangeText={onChangePlaced}
                  placeholder="0"
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: 0.7 }}>
                <FormField
                  label={tx("Culls", "Kaat")}
                  value={culls}
                  onChangeText={onChangeCulls}
                  placeholder="0"
                  keyboardType="number-pad"
                />
              </View>
            </View>

            <View style={[styles.formRow, { gap: 10 }]}>
              <View style={{ flex: 1 }}>
                <FormField
                  label={tx("Day Mortality", "Din Ki Maut")}
                  value={mortDay}
                  onChangeText={onChangeMortDay}
                  placeholder="0"
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <FormField
                  label={tx("Night Mortality", "Raat Ki Maut")}
                  value={mortNight}
                  onChangeText={onChangeMortNight}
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
                onPress={onToggleReasonList}
                {...(Platform.OS === "web" ? ({ onClick: onToggleReasonList, cursor: "pointer" } as any) : {})}
                style={[
                  styles.pickerBox,
                  {
                    minHeight: 46,
                    borderColor: showReasonList ? colors.primary : colors.border,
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
                      {reason || "Normal"}
                    </Text>
                  </View>
                </View>
                <Ionicons name={showReasonList ? "chevron-up" : "chevron-down"} size={16} color={colors.textSecondary} />
              </TouchableOpacity>

              {showReasonList && (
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
                      const isSelected = reason === reasonLabel;
                      return (
                        <TouchableOpacity
                          key={idx}
                          onPress={() => {
                            onChangeReason(reasonLabel);
                            onToggleReasonList();
                          }}
                          {...(Platform.OS === "web" ? ({ onClick: () => {
                            onChangeReason(reasonLabel);
                            onToggleReasonList();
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
                  {(parseInt(mortDay, 10) || 0) + (parseInt(mortNight, 10) || 0)} {tx("Birds", "Chooza")}
                </Text>
              </View>
              <View style={[styles.calcSummaryRow, styles.calcBorderTop, { borderTopColor: colors.border }]}>
                <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>{tx("Surviving Live Birds:", "Baqi Zinda Chooza:")}</Text>
                <Text style={[styles.calcValBold, { color: mode === "dark" ? "#93C5FD" : "#2563EB" }]}>
                  {Math.max(
                    0,
                    (parseInt(placed, 10) || 0) -
                      ((parseInt(mortDay, 10) || 0) + (parseInt(mortNight, 10) || 0))
                  ).toLocaleString()}{" "}
                  {tx("Birds", "Chooza")}
                </Text>
              </View>
            </View>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                onPress={onClose}
                style={[styles.modalCancelBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{tx("Cancel", "Radd Karein")}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={onUpdate}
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
  );
}
