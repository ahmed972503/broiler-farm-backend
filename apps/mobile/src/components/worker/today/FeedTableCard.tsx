import React from "react";
import { View, Text, TouchableOpacity, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../theme";
import { useTranslation } from "react-i18next";
import { sectionStyles as styles } from "./sectionStyles";
import { FeedTableCardProps, FeedEntry } from "./types";

export function FeedTableCard({
  feedLog,
  totalDayAll,
  totalNightAll,
  total24hAll,
  currentFeedStock,
  onExportPDF,
  onOpenEdit,
  onDeleteRow,
}: FeedTableCardProps) {
  const { colors, mode } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const totalReceivedAll = feedLog.reduce((acc, f) => acc + f.receivedBags, 0);

  return (
    <>
      {/* Feed Ledger Table Toolbar */}
      <View style={[styles.tableToolbar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={[styles.tableTitle, { color: colors.text }]}>{tx("Feed Stock Ledger Table", "Feed Stock Khata Table")}</Text>
            <View style={styles.recordBadgeGreen}>
              <Text style={styles.recordBadgeTextGreen}>{feedLog.length} {tx("Records", "Entries")}</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          onPress={onExportPDF}
          style={styles.actionBtnPrimaryGreen}
        >
          <Ionicons name="print-outline" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
          <Text style={styles.actionBtnTextWhite}>{tx("Export Feed PDF", "Feed PDF Report")}</Text>
        </TouchableOpacity>
      </View>

      {/* Feed Scrollable Table */}
      <View style={[styles.tableContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={true}>
          <View style={{ minWidth: 1050 }}>
            {/* Table Header */}
            <View style={styles.tableHeadFeed}>
              <Text style={[styles.thCell, { width: 40 }]}>#</Text>
              <Text style={[styles.thCell, { width: 110 }]}>{tx("DATE", "TAREEKH")}</Text>
              <Text style={[styles.thCell, { width: 65 }]}>{tx("DAY", "DIN")}</Text>
              <Text style={[styles.thCell, { width: 140 }]}>{tx("TIME", "WAQT")}</Text>
              <Text style={[styles.thCell, { width: 90 }]}>{tx("SF OPEN", "SF SHURU")}</Text>
              <Text style={[styles.thCell, { width: 100 }]}>{tx("STOCK IN", "AAMAD")}</Text>
              <Text style={[styles.thCell, { width: 85 }]}>{tx("DAY FEED", "DIN FEED")}</Text>
              <Text style={[styles.thCell, { width: 85 }]}>{tx("NIGHT FEED", "RAAT FEED")}</Text>
              <Text style={[styles.thCell, { width: 95 }]}>{tx("24H FEED", "24H FEED")}</Text>
              <Text style={[styles.thCell, { width: 95 }]}>{tx("SF CLOSE", "SF AAKHIR")}</Text>
              <Text style={[styles.thCell, { width: 140, textAlign: "left", paddingLeft: 8 }]}>{tx("BRAND / DETAILS", "BRAND / TAFSEEL")}</Text>
              <Text style={[styles.thCell, { width: 75 }]}>{tx("ACT", "ACT")}</Text>
            </View>

            {/* Table Rows */}
            {feedLog.map((row: FeedEntry, index: number) => (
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
                <Text style={[styles.tdCell, { width: 90, fontWeight: "700", color: colors.text }]}>
                  {row.sfOpen}
                </Text>
                <Text style={[styles.tdCell, { width: 100, color: "#059669", fontWeight: "800" }]}>
                  {row.receivedBags > 0 ? `+${row.receivedBags}` : "-"}
                </Text>
                <Text style={[styles.tdCell, { width: 85, color: "#2563EB", fontWeight: "700" }]}>
                  {row.feedDay}
                </Text>
                <Text style={[styles.tdCell, { width: 85, color: "#2563EB", fontWeight: "700" }]}>
                  {row.feedNight}
                </Text>
                <View style={{ width: 95, alignItems: "center" }}>
                  <View style={[styles.usedBadge, { backgroundColor: mode === "dark" ? "rgba(220, 38, 38, 0.2)" : "#FEF2F2", borderColor: mode === "dark" ? "#EF4444" : "#FECACA" }]}>
                    <Text style={[styles.usedBadgeText, { color: mode === "dark" ? "#FCA5A5" : "#DC2626" }]}>{row.usedBags}</Text>
                  </View>
                </View>
                <View style={{ width: 95, alignItems: "center" }}>
                  <View style={[styles.balanceBadge, { backgroundColor: mode === "dark" ? "rgba(5, 150, 105, 0.2)" : "#ECFDF5", borderColor: mode === "dark" ? "#10B981" : "#A7F3D0" }]}>
                    <Text style={[styles.balanceBadgeText, { color: mode === "dark" ? "#6EE7B7" : "#059669" }]}>{row.remainingBags}</Text>
                  </View>
                </View>
                <Text style={[styles.tdCell, { width: 140, textAlign: "left", paddingLeft: 8, fontSize: 11, color: colors.textSecondary }]}>
                  {row.remarks || row.receivedBrand || "-"}
                </Text>
                <View style={{ width: 75, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 }}>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => onOpenEdit(row)}
                    style={[styles.editIconBtn, { backgroundColor: mode === "dark" ? colors.surface : "#EFF6FF", borderColor: colors.border }]}
                  >
                    <Ionicons name="create-outline" size={15} color="#2563EB" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => onDeleteRow(row)}
                    style={[styles.deleteIconBtn, { backgroundColor: mode === "dark" ? "rgba(220, 38, 38, 0.15)" : "#FEF2F2", borderColor: mode === "dark" ? "#EF4444" : "#FECACA" }]}
                  >
                    <Ionicons name="trash-outline" size={15} color="#DC2626" />
                  </TouchableOpacity>
                </View>
              </View>
            ))}

            {/* Table Footer */}
            <View style={styles.tableFooter}>
              <Text style={[styles.tfCell, { width: 355, textAlign: "right", paddingRight: 10 }]}>
                {tx("TOTALS:", "KUL HISAB:")}
              </Text>
              <Text style={[styles.tfCell, { width: 90 }]}>-</Text>
              <Text style={[styles.tfCell, { width: 100, color: "#059669" }]}>
                {totalReceivedAll} {tx("Bags", "Borian")}
              </Text>
              <Text style={[styles.tfCell, { width: 85, color: "#2563EB" }]}>{totalDayAll}</Text>
              <Text style={[styles.tfCell, { width: 85, color: "#2563EB" }]}>{totalNightAll}</Text>
              <Text style={[styles.tfCell, { width: 95, color: "#DC2626" }]}>{total24hAll} {tx("Bags", "Borian")}</Text>
              <Text style={[styles.tfCell, { width: 95, color: "#059669" }]}>{currentFeedStock} {tx("Bags", "Borian")}</Text>
              <Text style={[styles.tfCell, { width: 195 }]}>-</Text>
            </View>
          </View>
        </ScrollView>
      </View>
    </>
  );
}
