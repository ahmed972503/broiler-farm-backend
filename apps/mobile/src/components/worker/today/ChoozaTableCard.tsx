import React from "react";
import { View, Text, TouchableOpacity, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../theme";
import { useTranslation } from "react-i18next";
import { sectionStyles as styles } from "./sectionStyles";
import { ChoozaTableCardProps, ChoozaEntry } from "./types";

export function ChoozaTableCard({
  choozaLog,
  totalMortDayAll,
  totalMortNightAll,
  totalMort24hAll,
  currentLiveBirds,
  onExportPDF,
  onOpenEdit,
  onDeleteRow,
}: ChoozaTableCardProps) {
  const { colors, mode } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  return (
    <>
      {/* Chooza Table Toolbar */}
      <View style={[styles.tableToolbar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={[styles.tableTitle, { color: colors.text }]}>{tx("Chooza & Mortality Register Table", "Chooza Aur Amwaat Register Table")}</Text>
            <View style={[styles.recordBadgeDark, { backgroundColor: mode === "dark" ? "rgba(37, 99, 235, 0.15)" : "#EFF6FF", borderColor: "#BFDBFE" }]}>
              <Text style={[styles.recordBadgeTextDark, { color: mode === "dark" ? "#93C5FD" : "#1E40AF" }]}>{choozaLog.length} {tx("Records", "Entries")}</Text>
            </View>
          </View>
          <Text style={[styles.tableSub, { color: colors.textSecondary }]}>
            {tx("Flock placement, daily mortalities, and surviving count", "Shuru chooza, rozana amwaat aur zinda choozay ka hisab")}
          </Text>
        </View>

        <TouchableOpacity
          onPress={onExportPDF}
          style={[styles.actionBtnPrimaryDark, { backgroundColor: "#1E40AF" }]}
        >
          <Ionicons name="print-outline" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
          <Text style={styles.actionBtnTextWhite}>{tx("Export Chooza PDF", "Chooza PDF Report")}</Text>
        </TouchableOpacity>
      </View>

      {/* Chooza Scrollable Table */}
      <View style={[styles.tableContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={true}>
          <View style={{ minWidth: 1050 }}>
            {/* Table Header */}
            <View style={[styles.tableHeadChooza, { backgroundColor: "#1E40AF" }]}>
              <Text style={[styles.thCell, { width: 40 }]}>#</Text>
              <Text style={[styles.thCell, { width: 110 }]}>{tx("DATE", "TAREEKH")}</Text>
              <Text style={[styles.thCell, { width: 65 }]}>{tx("DAY", "DIN")}</Text>
              <Text style={[styles.thCell, { width: 140 }]}>{tx("TIME", "WAQT")}</Text>
              <Text style={[styles.thCell, { width: 110 }]}>{tx("STARTING BIRDS", "SHURU CHOOZA")}</Text>
              <Text style={[styles.thCell, { width: 85 }]}>{tx("DAY MORT", "DIN MOUT")}</Text>
              <Text style={[styles.thCell, { width: 85 }]}>{tx("NIGHT MORT", "RAAT MOUT")}</Text>
              <Text style={[styles.thCell, { width: 95 }]}>{tx("24H MORT", "24H MOUT")}</Text>
              <Text style={[styles.thCell, { width: 65 }]}>{tx("CULLS", "KAAT")}</Text>
              <Text style={[styles.thCell, { width: 160, textAlign: "left", paddingLeft: 8 }]}>{tx("REASON / NOTES", "MOUT KI WAJAH")}</Text>
              <Text style={[styles.thCell, { width: 110 }]}>{tx("SURVIVING BIRDS", "ZINDA CHOOZA")}</Text>
              <Text style={[styles.thCell, { width: 75 }]}>{tx("ACT", "ACT")}</Text>
            </View>

            {/* Table Rows */}
            {choozaLog.map((row: ChoozaEntry, index: number) => (
              <View
                key={row.id}
                style={[
                  styles.tableRow,
                  { backgroundColor: index % 2 === 0 ? colors.card : colors.surface, borderBottomColor: colors.border },
                ]}
              >
                <Text style={[styles.tdCell, { width: 40, color: colors.textMuted, fontWeight: "600" }]}>
                  {index + 1}
                </Text>
                <Text style={[styles.tdCell, { width: 110, fontWeight: "800", color: colors.text }]}>
                  {row.date}
                </Text>
                <View style={{ width: 65, alignItems: "center" }}>
                  <View style={[styles.dayPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Text style={[styles.dayPillText, { color: colors.text }]}>{row.dayNumber}</Text>
                  </View>
                </View>
                <Text style={[styles.tdCell, { width: 140, fontSize: 10, color: colors.textSecondary }]}>
                  {row.timeRange}
                </Text>
                <Text style={[styles.tdCell, { width: 110, fontWeight: "700", color: colors.text }]}>
                  {row.chicksPlaced.toLocaleString()}
                </Text>
                <Text style={[styles.tdCell, { width: 85, color: "#DC2626", fontWeight: "700" }]}>
                  {row.mortDay}
                </Text>
                <Text style={[styles.tdCell, { width: 85, color: "#DC2626", fontWeight: "700" }]}>
                  {row.mortNight}
                </Text>
                <View style={{ width: 95, alignItems: "center" }}>
                  <View style={[styles.mortBadge, { backgroundColor: mode === "dark" ? "rgba(185, 28, 28, 0.2)" : "#FEF2F2", borderColor: mode === "dark" ? "#EF4444" : "#FCA5A5" }]}>
                    <Text style={[styles.mortBadgeText, { color: mode === "dark" ? "#FCA5A5" : "#B91C1C" }]}>{row.totalMort24h}</Text>
                  </View>
                </View>
                <Text style={[styles.tdCell, { width: 65, fontWeight: "700", color: colors.text }]}>
                  {row.es || "-"}
                </Text>
                <Text style={[styles.tdCell, { width: 160, textAlign: "left", paddingLeft: 8, fontSize: 11, color: colors.textSecondary }]}>
                  {row.deathReason}
                </Text>
                <View style={{ width: 110, alignItems: "center" }}>
                  <View style={[styles.liveBadge, { backgroundColor: mode === "dark" ? "rgba(37, 99, 235, 0.2)" : "#EFF6FF", borderColor: mode === "dark" ? "#3B82F6" : "#BFDBFE" }]}>
                    <Text style={[styles.liveBadgeText, { color: mode === "dark" ? "#93C5FD" : "#1E40AF" }]}>{row.remainingBirds.toLocaleString()}</Text>
                  </View>
                </View>
                <View style={{ width: 75, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 }}>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => onOpenEdit(row)}
                    style={styles.editIconBtn}
                  >
                    <Ionicons name="create-outline" size={15} color="#2563EB" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => onDeleteRow(row)}
                    style={styles.deleteIconBtn}
                  >
                    <Ionicons name="trash-outline" size={15} color="#DC2626" />
                  </TouchableOpacity>
                </View>
              </View>
            ))}

            {/* Table Footer */}
            <View style={[styles.tableFooter, { backgroundColor: mode === "dark" ? colors.surface : "#F1F5F9", borderTopColor: colors.border }]}>
              <Text style={[styles.tfCell, { width: 355, textAlign: "right", paddingRight: 10, color: colors.text }]}>
                {tx("TOTALS:", "KUL HISAB:")}
              </Text>
              <Text style={[styles.tfCell, { width: 110, color: colors.text }]}>19,888 {tx("Placed", "Shuru")}</Text>
              <Text style={[styles.tfCell, { width: 85, color: "#DC2626" }]}>{totalMortDayAll}</Text>
              <Text style={[styles.tfCell, { width: 85, color: "#DC2626" }]}>{totalMortNightAll}</Text>
              <Text style={[styles.tfCell, { width: 95, color: "#B91C1C" }]}>{totalMort24hAll} {tx("Dead", "Mout")}</Text>
              <Text style={[styles.tfCell, { width: 65, color: colors.text }]}>-</Text>
              <Text style={[styles.tfCell, { width: 160, color: colors.text }]}>-</Text>
              <Text style={[styles.tfCell, { width: 110, color: "#059669" }]}>{currentLiveBirds.toLocaleString()} {tx("Live", "Zinda")}</Text>
              <Text style={[styles.tfCell, { width: 55, color: colors.text }]}>-</Text>
            </View>
          </View>
        </ScrollView>
      </View>
    </>
  );
}
