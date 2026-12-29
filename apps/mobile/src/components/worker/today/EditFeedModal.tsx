import React from "react";
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, brandColors } from "../../../theme";
import { useTranslation } from "react-i18next";
import { FeedEntry } from "./types";
import { FeedBrandItem } from "../../../services/feedBrandService";
import { FormField } from "./FormField";
import { DateSelector } from "./DateSelector";
import { formattedDateToISO, calculateFlockDay } from "./helpers";
import { modalStyles as styles } from "./modalStyles";

export interface EditFeedModalProps {
  visible: boolean;
  target: FeedEntry | null;
  onClose: () => void;
  onUpdate: () => void;
  date: string;
  dateISO: string;
  day: string;
  sfOpen: string;
  dayUsed: string;
  nightUsed: string;
  receivedBags: string;
  receivedBrand: string;
  remarks: string;
  showBrandDropdown: boolean;
  brandsList: FeedBrandItem[];
  onChangeDate: (iso: string, formatted: string) => void;
  onChangeDay: (v: string) => void;
  onChangeSfOpen: (v: string) => void;
  onChangeDayUsed: (v: string) => void;
  onChangeNightUsed: (v: string) => void;
  onChangeReceivedBags: (v: string) => void;
  onChangeReceivedBrand: (v: string) => void;
  onChangeRemarks: (v: string) => void;
  onToggleBrandDropdown: () => void;
  onSelectBrand: (brand: string) => void;
}

export function EditFeedModal({
  visible,
  target,
  onClose,
  onUpdate,
  date,
  dateISO,
  day,
  sfOpen,
  dayUsed,
  nightUsed,
  receivedBags,
  receivedBrand,
  remarks,
  showBrandDropdown,
  brandsList,
  onChangeDate,
  onChangeDay,
  onChangeSfOpen,
  onChangeDayUsed,
  onChangeNightUsed,
  onChangeReceivedBags,
  onChangeReceivedBrand,
  onChangeRemarks,
  onToggleBrandDropdown,
  onSelectBrand,
}: EditFeedModalProps) {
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
          <View style={[styles.modalHeader, { backgroundColor: brandColors.primaryDarker }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="create" size={20} color="#FFFFFF" />
              <Text style={styles.modalTitle}>
                {tx(
                  `Edit Feed Record (Day ${target?.dayNumber || ""})`,
                  `Feed Record Edit Karein (Day ${target?.dayNumber || ""})`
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

            <FormField
              label={tx("Opening Stock (Bags, server)", "Shuru Stock (Borian, server)")}
              value={sfOpen}
              onChangeText={onChangeSfOpen}
              editable={false}
              placeholder="0"
              keyboardType="number-pad"
            />

            <View style={[styles.formRow, { gap: 10 }]}>
              <View style={{ flex: 1 }}>
                <FormField
                  label={tx("Day Feed (Bags)", "Din Ki Feed (Borian)")}
                  value={dayUsed}
                  onChangeText={onChangeDayUsed}
                  placeholder="0"
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <FormField
                  label={tx("Night Feed (Bags)", "Raat Ki Feed (Borian)")}
                  value={nightUsed}
                  onChangeText={onChangeNightUsed}
                  placeholder="0"
                  keyboardType="number-pad"
                />
              </View>
            </View>

            <View style={[styles.formRow, { gap: 10 }]}>
              <View style={{ flex: 1 }}>
                <FormField
                  label={tx("Stock IN Bags (+)", "Feed Aayi (+ Borian)")}
                  value={receivedBags}
                  onChangeText={onChangeReceivedBags}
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
                  onPress={onToggleBrandDropdown}
                  {...(Platform.OS === "web" ? ({ onClick: onToggleBrandDropdown, cursor: "pointer" } as any) : {})}
                  style={[
                    styles.pickerBox,
                    {
                      minHeight: 46,
                      borderColor: showBrandDropdown ? colors.primary : colors.border,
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
                          color: receivedBrand ? colors.text : colors.textMuted,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {receivedBrand || tx("Select Brand...", "Brand Chunein...")}
                    </Text>
                  </View>
                  <Ionicons
                    name={showBrandDropdown ? "chevron-up" : "chevron-down"}
                    size={16}
                    color={colors.textSecondary}
                  />
                </TouchableOpacity>

                {showBrandDropdown && (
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
                      {brandsList.map((item) => {
                        const isSelected = receivedBrand === item.name;
                        return (
                          <TouchableOpacity
                            key={item.id}
                            onPress={() => onSelectBrand(item.name)}
                            {...(Platform.OS === "web" ? ({ onClick: () => onSelectBrand(item.name), cursor: "pointer" } as any) : {})}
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
              value={remarks}
              onChangeText={onChangeRemarks}
              placeholder="-"
            />

            {/* Live Preview Summary */}
            <View style={[styles.calcSummaryBoxGreen, { backgroundColor: mode === "dark" ? brandColors.primaryLightAlpha15 : brandColors.primaryBg, borderColor: mode === "dark" ? brandColors.primaryLight : brandColors.primaryBorderLight }]}>
              <View style={styles.calcSummaryRow}>
                <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>{tx("24h Used Feed:", "24h Istemaal Feed:")}</Text>
                <Text style={[styles.calcValBold, { color: "#DC2626" }]}>
                  {(parseInt(dayUsed, 10) || 0) + (parseInt(nightUsed, 10) || 0)} {tx("Bags", "Borian")}
                </Text>
              </View>
              <View style={[styles.calcSummaryRow, styles.calcBorderTop, { borderTopColor: colors.border }]}>
                <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>{tx("Calculated Closing Stock:", "Baqi Stock:")}</Text>
                <Text style={[styles.calcValBold, { color: mode === "dark" ? brandColors.primaryBorder : brandColors.primaryDarker }]}>
                  {Math.max(
                    0,
                    (parseInt(sfOpen, 10) || 0) +
                      (parseInt(receivedBags, 10) || 0) -
                      ((parseInt(dayUsed, 10) || 0) + (parseInt(nightUsed, 10) || 0))
                  )}{" "}
                  {tx("Bags", "Borian")}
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
  );
}
