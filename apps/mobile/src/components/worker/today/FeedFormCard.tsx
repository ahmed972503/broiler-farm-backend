import React from "react";
import { View, Text, TouchableOpacity, ScrollView, Platform } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "../../../theme";
import { useTranslation } from "react-i18next";
import { FormField } from "./FormField";
import { DateSelector } from "./DateSelector";
import { TimeRangeSelector } from "./TimeRangeSelector";
import { sectionStyles as styles } from "./sectionStyles";
import { FeedFormCardProps } from "./types";
import {
  WORKER_STOCK_INOUT_ENABLED,
  WORKER_SHIFT_TIME_ENABLED,
} from "../../../features/flags";

export function FeedFormCard({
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
  sfOpen,
  onChangeSfOpen,
  lastClosingStock,
  inOutType,
  onChangeInOutType,
  inOutBags,
  onChangeInOutBags,
  inOutBrand,
  onChangeInOutBrand,
  brandsList,
  showBrandDropdown,
  onToggleBrandDropdown,
  isCustomBrandInput,
  onSetCustomBrandInput,
  dayUsed,
  onChangeDayUsed,
  nightUsed,
  onChangeNightUsed,
  num24hUsed,
  numTotalCumulative,
  numSfClose,
  onSaveCalculation,
}: FeedFormCardProps) {
  const { colors, mode } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  return (
    <View style={[styles.registerTopFormCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.formHeaderRow, { borderBottomColor: colors.border }]}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MaterialCommunityIcons name="barley" size={22} color="#065F46" />
            <Text style={styles.formMainTitle}>{tx("Feed Calculation Form", "Feed Hisab Form")}</Text>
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
            {showForm ? tx("Hide Form", "Form Chhupayein") : tx("+ Open Feed Form", "+ Naya Feed Form Kholein")}
          </Text>
        </TouchableOpacity>
      </View>

      {showForm && (
        <View style={{ marginTop: 14 }}>
          {/* 1. Tareekh & Din */}
          <View style={[styles.formSectionHeader, { backgroundColor: mode === "dark" ? colors.surface : "#F1F5F9" }]}>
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

          {/* 3. Opening Stock Bags */}
          <View style={[styles.formSectionHeader, { backgroundColor: mode === "dark" ? colors.surface : "#F1F5F9" }]}>
            <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
              <Text style={[styles.formSectionTitle, { color: colors.text }]}>{tx("2. Feed Bags Hisab", "2. Feed Ki Borian")}</Text>
            </View>
            {lastClosingStock !== undefined && (
              <TouchableOpacity
                onPress={() => onChangeSfOpen(`${lastClosingStock}`)}
                style={styles.inheritBadgeGreen}
                activeOpacity={0.7}
              >
                <Ionicons name="sparkles" size={11} color="#059669" />
                <Text style={styles.inheritBadgeTextGreen}>
                  {tx("Yesterday Closing:", "Kal Ka Closing:")} {lastClosingStock}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <FormField
            label={tx("OPENING STOCK (BAGS)", "SHURU STOCK (BORIAN)")}
            value={sfOpen}
            onChangeText={onChangeSfOpen}
            placeholder={lastClosingStock !== undefined ? `${lastClosingStock}` : "356"}
            keyboardType="numeric"
            containerStyle={{ marginBottom: 12 }}
          />

          {/* Feed In / Out Controls — COMMENTED OUT when WORKER_STOCK_INOUT_ENABLED=false */}
          {WORKER_STOCK_INOUT_ENABLED ? (
          <View style={{ marginBottom: 12 }}>
            <Text style={[styles.fieldLabelText, { color: colors.text }]}>{tx("FEED STOCK IN / OUT:", "FEED AAMAD YA RAWANAGI:")}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
              <TouchableOpacity
                onPress={() => onChangeInOutType("IN")}
                style={[
                  styles.inOutTypeBtn,
                  { flex: 1, minWidth: 140, backgroundColor: colors.surface, borderColor: colors.border },
                  inOutType === "IN" && styles.inOutTypeBtnActiveGreen,
                ]}
              >
                <Ionicons
                  name="arrow-down-circle"
                  size={16}
                  color={inOutType === "IN" ? "#FFFFFF" : "#059669"}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={[
                    styles.inOutTypeText,
                    { color: colors.text },
                    inOutType === "IN" && styles.inOutTypeTextActive,
                  ]}
                >
                  {tx("+ Stock IN", "+ Feed Aayi")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => onChangeInOutType("OUT")}
                style={[
                  styles.inOutTypeBtn,
                  { flex: 1, minWidth: 140, backgroundColor: colors.surface, borderColor: colors.border },
                  inOutType === "OUT" && styles.inOutTypeBtnActiveRed,
                ]}
              >
                <Ionicons
                  name="arrow-up-circle"
                  size={16}
                  color={inOutType === "OUT" ? "#FFFFFF" : "#DC2626"}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={[
                    styles.inOutTypeText,
                    { color: colors.text },
                    inOutType === "OUT" && styles.inOutTypeTextActive,
                  ]}
                >
                  {tx("- Stock OUT", "- Feed Baahir Bheji")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => onChangeInOutType("NONE")}
                style={[
                  styles.inOutTypeBtn,
                  { width: "100%", justifyContent: "center", backgroundColor: colors.surface, borderColor: colors.border },
                  inOutType === "NONE" && styles.inOutTypeBtnActiveDark,
                ]}
              >
                <Text
                  style={[
                    styles.inOutTypeText,
                    { color: colors.text },
                    inOutType === "NONE" && styles.inOutTypeTextActive,
                  ]}
                >
                  {tx("No Stock Movement", "Koi Aamad/Rawanagi Nahi")}
                </Text>
              </TouchableOpacity>
            </View>

            {inOutType !== "NONE" && (
              <View style={[styles.formRow, { gap: 10, alignItems: "flex-end" }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <FormField
                    label={inOutType === "IN" ? tx("INCOMING BAGS", "AAYI HUI BORIAN") : tx("OUTGOING BAGS", "GAYI HUI BORIAN")}
                    value={inOutBags}
                    onChangeText={onChangeInOutBags}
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
                    onPress={() => onToggleBrandDropdown(!showBrandDropdown)}
                    {...(Platform.OS === "web" ? ({ onClick: () => onToggleBrandDropdown(!showBrandDropdown), cursor: "pointer" } as any) : {})}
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
                      <View style={[styles.pickerIconCircleGreen, { width: 28, height: 28, borderRadius: 14 }]}>
                        <Ionicons name="bag" size={15} color="#FFFFFF" />
                      </View>
                      <Text
                        style={[
                          styles.pickerValueBig,
                          {
                            fontSize: 13,
                            color: inOutBrand ? colors.text : colors.textMuted,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {inOutBrand || tx("Select Feed Brand...", "Feed Brand Chunein...")}
                      </Text>
                    </View>
                    <Ionicons
                      name={showBrandDropdown ? "chevron-up" : "chevron-down"}
                      size={16}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>

                  {/* Dropdown Options */}
                  {showBrandDropdown && (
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
                        {brandsList.map((item) => {
                          const isSelected = inOutBrand === item.name;
                          return (
                            <TouchableOpacity
                              key={item.id}
                              onPress={() => {
                                onChangeInOutBrand(item.name);
                                onToggleBrandDropdown(false);
                                onSetCustomBrandInput(false);
                              }}
                              {...(Platform.OS === "web" ? ({ onClick: () => {
                                onChangeInOutBrand(item.name);
                                onToggleBrandDropdown(false);
                                onSetCustomBrandInput(false);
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
                          onSetCustomBrandInput(true);
                          onToggleBrandDropdown(false);
                        }}
                        {...(Platform.OS === "web" ? ({ onClick: () => {
                          onSetCustomBrandInput(true);
                          onToggleBrandDropdown(false);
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
                        value={inOutBrand}
                        onChangeText={onChangeInOutBrand}
                        placeholder="e.g. Master Feeds, Supreme 14"
                        containerStyle={{ marginBottom: 0 }}
                      />
                    </View>
                  )}
                </View>
              </View>
            )}
          </View>
          ) : null}

          {/* Day and Night Feed Used */}
          <View style={[styles.formRow, { gap: 10, alignItems: "flex-end" }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <FormField
                label={tx("USED DAY FEED (BAGS)", "DIN KI FEED (BORIAN)")}
                value={dayUsed}
                onChangeText={(t) =>
                  onChangeDayUsed(t.replace(/[^0-9.]/g, "").replace(/^-/, ""))
                }
                placeholder="25"
                keyboardType="numeric"
                textColor="#2563EB"
                containerStyle={{ marginBottom: 0 }}
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <FormField
                label={tx("USED NIGHT FEED (BAGS)", "RAAT KI FEED (BORIAN)")}
                value={nightUsed}
                onChangeText={(t) =>
                  onChangeNightUsed(t.replace(/[^0-9.]/g, "").replace(/^-/, ""))
                }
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
                {num24hUsed} {tx("Bags", "Borian")} ({num24hUsed * 50} kg)
              </Text>
            </View>
            <View style={styles.calcSummaryRow}>
              <Text style={[styles.calcLabel, { color: colors.textSecondary }]}>{tx("Cumulative Total Feed:", "Ab Tak Ki Kul Feed:")}</Text>
              <Text style={[styles.calcValBold, { color: colors.text }]}>{numTotalCumulative} {tx("Bags", "Borian")} ({numTotalCumulative * 50} kg)</Text>
            </View>
            <View style={[styles.calcSummaryRow, styles.calcBorderTop, { borderTopColor: colors.border }]}>
              <Text style={[styles.calcLabel, { fontWeight: "800", color: mode === "dark" ? "#6EE7B7" : "#065F46" }]}>
                {tx("Closing Feed Stock Balance:", "Aakhir Baqi Feed Stock:")}
              </Text>
              <Text style={[styles.calcValBold, { color: mode === "dark" ? "#6EE7B7" : "#065F46", fontSize: 16 }]}>
                {numSfClose} {tx("Bags", "Borian")} ({numSfClose * 50} kg)
              </Text>
            </View>
          </View>

          {/* Submit Feed Calculation */}
          <TouchableOpacity
            onPress={onSaveCalculation}
            style={styles.submitRegisterBtn}
          >
            <Ionicons name="checkmark-done-circle" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.submitRegisterBtnText}>{tx("Save Feed Calculation", "Feed Hisab Save Karein")}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
