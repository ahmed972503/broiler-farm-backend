import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "../../../theme";
import { useTranslation } from "react-i18next";
import { FormField } from "./FormField";
import { DateSelector } from "./DateSelector";
import { TimeRangeSelector } from "./TimeRangeSelector";
import { sectionStyles as styles } from "./sectionStyles";
import { ChoozaFormCardProps } from "./types";
import { WORKER_SHIFT_TIME_ENABLED } from "../../../features/flags";

export function ChoozaFormCard({
  showForm,
  onToggleForm,
  dateISO,
  dateFormatted,
  onSelectDate,
  day,
  onChangeDay,
  timeStartISO,
  timeEndISO,
  timeStart12,
  timeEnd12,
  onSelectTimes,
  startingBirds,
  onChangeStartingBirds,
  lastSurvivingBirds,
  culls,
  onChangeCulls,
  mortDay,
  onChangeMortDay,
  mortNight,
  onChangeMortNight,
  deathReason,
  onOpenReasonModal,
  isCustomReason,
  customReasonNote,
  onChangeCustomReasonNote,
  numMort24h,
  numMortDay,
  numMortNight,
  numTotalMortCumulative,
  numSurviving,
  onSaveCalculation,
}: ChoozaFormCardProps) {
  const { colors, mode } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  return (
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
          onPress={onToggleForm}
          style={[styles.toggleFormBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Ionicons
            name={showForm ? "chevron-up" : "chevron-down"}
            size={16}
            color={colors.text}
            style={{ marginRight: 4 }}
          />
          <Text style={[styles.toggleFormText, { color: colors.text }]}>
            {showForm ? tx("Hide Form", "Form Chhupayein") : tx("+ Open Chooza Form", "+ Naya Chooza Form Kholein")}
          </Text>
        </TouchableOpacity>
      </View>

      {showForm && (
        <View style={{ marginTop: 14 }}>
          {/* 1. Tareekh & Din */}
          <View style={[styles.formSectionHeader, { backgroundColor: mode === "dark" ? colors.surface : "#F1F5F9", borderLeftColor: "#2563EB" }]}>
            <Text style={[styles.formSectionTitle, { color: colors.text }]}>{tx("1. Date & Flock Day", "1. Tareekh Aur Choozay Ka Din")}</Text>
          </View>

          <View style={[styles.formRow, { alignItems: "flex-start", gap: 12, marginBottom: 6 }]}>
            <View style={{ flex: 2.2, minWidth: 155 }}>
              <DateSelector
                label={tx("DATE", "TAREEKH")}
                isoValue={dateISO}
                formattedValue={dateFormatted}
                showChips={false}
                containerStyle={{ marginBottom: 0 }}
                onSelectDate={onSelectDate}
              />
            </View>
            <View style={{ flex: 1, minWidth: 90, maxWidth: 140 }}>
              <FormField
                label={tx("FLOCK DAY", "CHOOZAY KA DIN")}
                value={day}
                onChangeText={onChangeDay}
                placeholder="29"
                keyboardType="number-pad"
                containerStyle={{ marginBottom: 0 }}
              />
            </View>
          </View>

          {/* 2. Shift / Time Range — COMMENTED OUT when WORKER_SHIFT_TIME_ENABLED=false */}
          {WORKER_SHIFT_TIME_ENABLED ? (
          <TimeRangeSelector
            start24={timeStartISO}
            end24={timeEndISO}
            start12={timeStart12}
            end12={timeEnd12}
            onSelectTimes={onSelectTimes}
          />
          ) : null}

          {/* 3. Starting Birds Count */}
          <View style={[styles.formSectionHeader, { backgroundColor: mode === "dark" ? colors.surface : "#F1F5F9", borderLeftColor: "#2563EB" }]}>
            <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
              <Text style={[styles.formSectionTitle, { color: colors.text }]}>{tx("2. Chooza & Mortality", "2. Chooza Aur Amwaat")}</Text>
            </View>
            {lastSurvivingBirds !== undefined && (
              <TouchableOpacity
                onPress={() => onChangeStartingBirds(`${lastSurvivingBirds}`)}
                style={styles.inheritBadgeBlue}
                activeOpacity={0.7}
              >
                <Ionicons name="sparkles" size={11} color="#2563EB" />
                <Text style={styles.inheritBadgeTextBlue}>
                  {tx("Yesterday Balance:", "Kal Ke Baqi:")} {lastSurvivingBirds.toLocaleString()}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={[styles.formRow, { gap: 10, alignItems: "flex-end" }]}>
            <View style={{ flex: 1.3, minWidth: 0 }}>
              <FormField
                label={tx("STARTING LIVE BIRDS", "SHURU ZINDA CHOOZA")}
                value={startingBirds}
                onChangeText={onChangeStartingBirds}
                placeholder={lastSurvivingBirds !== undefined ? `${lastSurvivingBirds}` : "0"}
                keyboardType="number-pad"
                containerStyle={{ marginBottom: 0 }}
              />
            </View>
            <View style={{ flex: 0.7, minWidth: 0 }}>
              <FormField
                label={tx("CULLS / DISCARDS", "KAAT / DISCARDS")}
                value={culls}
                onChangeText={onChangeCulls}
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
                value={mortDay}
                onChangeText={onChangeMortDay}
                placeholder="0"
                keyboardType="number-pad"
                textColor="#DC2626"
                containerStyle={{ marginBottom: 0 }}
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <FormField
                label={tx("NIGHT MORTALITY", "RAAT KI MOUT")}
                value={mortNight}
                onChangeText={onChangeMortNight}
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
              onPress={onOpenReasonModal}
              style={[styles.pickerBox, { minHeight: 48, borderColor: colors.border, backgroundColor: colors.surface }]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                <View style={[styles.pickerIconCircleBlue, { backgroundColor: "#1E40AF", width: 28, height: 28, borderRadius: 14 }]}>
                  <Ionicons name="list" size={15} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.pickerValueBig, { fontSize: 14, color: colors.text }]} numberOfLines={1}>
                    {deathReason || "Normal"}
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
                  onChangeText={onChangeCustomReasonNote}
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
                {numMort24h} {tx("Birds", "Choozay")} ({numMortDay} {tx("Day", "Din")} + {numMortNight} {tx("Night", "Raat")})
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
                {numSurviving.toLocaleString()} {tx("Birds", "Choozay")}
              </Text>
            </View>
          </View>

          {/* Submit Chooza Calculation */}
          <TouchableOpacity
            onPress={onSaveCalculation}
            style={[styles.submitRegisterBtn, { backgroundColor: "#1E40AF", borderColor: "#1D4ED8" }]}
          >
            <Ionicons name="checkmark-done-circle" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.submitRegisterBtnText}>{tx("Save Chooza Calculation", "Chooza Hisab Save Karein")}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
