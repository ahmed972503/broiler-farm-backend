import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme, brandColors } from "../../../theme";
import { useTranslation } from "react-i18next";
import { sectionStyles as styles } from "./sectionStyles";
import { TodayHeaderKpiProps } from "./types";
import { useFarmName } from "../../../services/farmName";

export function TodayHeaderKpi({
  isShed1,
  currentShedName,
  feedLog,
  choozaLog,
  currentFeedStock,
  currentLiveBirds,
  doctorsList,
  onCallDoctor,
  flockBreed = "Cobb 500",
  flockDay,
  initialPlaced,
  serverReady = true,
}: TodayHeaderKpiProps) {
  void isShed1;
  const { colors, mode } = useTheme();
  const farmName = useFarmName();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const primaryDoctor = doctorsList[0];
  const doctorPhone = primaryDoctor?.phone || "0300-5551234";
  const doctorName = primaryDoctor?.name || "Dr. Ahsan";
  // Day comes from placement date only — a stale log row's day
  // (yesterday's Day 2) must never paint as today.
  const dayNum = flockDay;
  const hasFlock =
    (initialPlaced != null && initialPlaced > 0) ||
    feedLog.length > 0 ||
    choozaLog.length > 0;
  const batchLabel = hasFlock
    ? dayNum
      ? tx(
          `Batch: ${flockBreed} • Day ${dayNum}`,
          `Batch: ${flockBreed} • Din ${dayNum}`,
        )
      : tx(`Batch: ${flockBreed}`, `Batch: ${flockBreed}`)
    : serverReady
      ? `${currentShedName} • ${tx("Empty (No Active Flock)", "Khali (Koi Active Flock Nahi)")}`
      : `${currentShedName} • ${tx("Offline", "Offline")}`;

  return (
    <>
      {/* 1. PROFESSIONAL TOP HEADER */}
      <View style={styles.topHeaderCard}>
        <View style={{ flex: 1, minWidth: 180, marginRight: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MaterialCommunityIcons name="home-analytics" size={24} color={brandColors.primaryBorderLight} />
            <Text style={styles.farmTitle}>{farmName.toUpperCase()}</Text>
          </View>
        </View>

        <View style={styles.batchBadge}>
          <Text style={styles.batchBadgeText}>{batchLabel}</Text>
        </View>
      </View>

      {/* 2. STATS & KPI BAR */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border, borderLeftColor: brandColors.primary }]}>
          <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>{tx("REMAINING FEED STOCK", "BAQI FEED STOCK")}</Text>
          <Text style={[styles.kpiValue, { color: mode === "dark" ? brandColors.primaryBorder : brandColors.primaryDarker }]}>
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
            {doctorName}
          </Text>
          <TouchableOpacity
            onPress={() => onCallDoctor(doctorPhone, doctorName)}
            style={styles.quickCallPill}
          >
            <Ionicons name="call" size={11} color="#FFFFFF" style={{ marginRight: 4 }} />
            <Text style={styles.quickCallText} numberOfLines={2}>{tx(`Direct Call (${doctorPhone})`, `Direct Call (${doctorPhone})`)}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Empty Shed Notification Card: only when the assigned shed truly
          has no active flock. A placed flock with no entries yet (e.g.
          Shed 2 Day 2, Live 5,000, Feed 10) is NOT empty — banner must
          agree with the KPI cards above on every shed, Shed 1 included. */}
      {serverReady && !hasFlock && currentLiveBirds === 0 && currentFeedStock === 0 && (
        <View
          style={{
            marginHorizontal: 16,
            marginBottom: 16,
            padding: 14,
            borderRadius: 12,
            backgroundColor: mode === "dark" ? "#064E3B22" : brandColors.primaryBg,
            borderWidth: 1,
            borderColor: mode === "dark" ? brandColors.primaryDarker : brandColors.primaryBorderLight,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
          }}
        >
          <MaterialCommunityIcons name="information" size={24} color={brandColors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: "700", color: mode === "dark" ? brandColors.primaryBorder : brandColors.primaryDarker }}>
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
    </>
  );
}
