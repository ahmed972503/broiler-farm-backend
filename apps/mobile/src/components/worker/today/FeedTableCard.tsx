import React, { useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../theme";
import { useTranslation } from "react-i18next";
import { sectionStyles as styles } from "./sectionStyles";
import { FeedTableCardProps, FeedEntry } from "./types";
import { WORKER_SHIFT_TIME_ENABLED } from "../../../features/flags";
import { isFeedEntryEditLocked, isFeedEntryDeleteLocked } from "./helpers";

const BASE_COLS = WORKER_SHIFT_TIME_ENABLED
  ? [40, 110, 65, 140, 90, 100, 85, 85, 95, 95, 140, 75]
  : [40, 110, 65, 90, 100, 85, 85, 95, 95, 140, 75];
const BASE_TOTAL = BASE_COLS.reduce((a, b) => a + b, 0);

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
  const { width: winW } = useWindowDimensions();

  // Fill available width (page padding ~32); keep horizontal scroll only if needed
  const tableWidth = Math.max(BASE_TOTAL, winW - 32);
  const scale = tableWidth / BASE_TOTAL;
  const w = useMemo(
    () => BASE_COLS.map((c) => Math.round(c * scale)),
    [scale],
  );
  // Column index map depends on TIME column
  const iDate = 1;
  const iDay = 2;
  const iTime = WORKER_SHIFT_TIME_ENABLED ? 3 : -1;
  const iSfOpen = WORKER_SHIFT_TIME_ENABLED ? 4 : 3;
  const iStockIn = iSfOpen + 1;
  const iDayFeed = iStockIn + 1;
  const iNightFeed = iDayFeed + 1;
  const i24h = iNightFeed + 1;
  const iSfClose = i24h + 1;
  const iBrand = iSfClose + 1;
  const iAct = iBrand + 1;
  const totalsLabelWidth = w[0] + w[iDate] + w[iDay] + (iTime >= 0 ? w[iTime] : 0);

  const totalReceivedAll = feedLog.reduce((acc, f) => acc + Math.max(0, f.receivedBags || 0), 0);
  const safeStock = Math.max(0, Number(currentFeedStock) || 0);

  return (
    <>
      {/* Feed Ledger Table Toolbar */}
      <View style={[styles.tableToolbar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={[styles.tableTitle, { color: colors.text }]}>{tx("Flock Feed Ledger", "Flock Feed Khata")}</Text>
            <View style={styles.recordBadgeGreen}>
              <Text style={styles.recordBadgeTextGreen}>
                {feedLog.length > 0
                  ? tx(
                      `Day ${feedLog[0]?.dayNumber || 1} → ${feedLog[feedLog.length - 1]?.dayNumber || feedLog.length} · ${feedLog.length} days`,
                      `Din ${feedLog[0]?.dayNumber || 1} → ${feedLog[feedLog.length - 1]?.dayNumber || feedLog.length} · ${feedLog.length} din`,
                    )
                  : tx("No entries", "Koi entry nahi")}
              </Text>
            </View>
          </View>
          <Text style={[styles.tableSub, { color: colors.textSecondary }]}>
            {tx(
              "Same flock data as Admin (Day 1 upward). One entry per flock day.",
              "Wahi flock data jo Admin dekhta hai (Din 1 se upar). Har flock din pe ek entry.",
            )}
          </Text>
        </View>

        <TouchableOpacity
          onPress={onExportPDF}
          style={styles.actionBtnPrimaryGreen}
        >
          <Ionicons name="print-outline" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
          <Text style={styles.actionBtnTextWhite}>{tx("Export Feed PDF", "Feed PDF Report")}</Text>
        </TouchableOpacity>
      </View>

      {/* Feed Scrollable Table — full width */}
      <View style={[styles.tableContainer, { backgroundColor: colors.card, borderColor: colors.border, width: "100%" }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={true} contentContainerStyle={{ flexGrow: 1 }}>
          <View style={{ width: tableWidth, minWidth: "100%" }}>
            {/* Table Header */}
            <View style={styles.tableHeadFeed}>
              <Text style={[styles.thCell, { width: w[0] }]}>#</Text>
              <Text style={[styles.thCell, { width: w[iDate] }]}>{tx("DATE", "TAREEKH")}</Text>
              <Text style={[styles.thCell, { width: w[iDay] }]}>{tx("DAY", "DIN")}</Text>
              {WORKER_SHIFT_TIME_ENABLED ? (
              <Text style={[styles.thCell, { width: w[iTime] }]}>{tx("TIME", "WAQT")}</Text>
              ) : null}
              <Text style={[styles.thCell, { width: w[iSfOpen] }]}>{tx("SF OPEN", "SF SHURU")}</Text>
              <Text style={[styles.thCell, { width: w[iStockIn] }]}>{tx("STOCK IN", "AAMAD")}</Text>
              <Text style={[styles.thCell, { width: w[iDayFeed] }]}>{tx("DAY FEED", "DIN FEED")}</Text>
              <Text style={[styles.thCell, { width: w[iNightFeed] }]}>{tx("NIGHT FEED", "RAAT FEED")}</Text>
              <Text style={[styles.thCell, { width: w[i24h] }]}>{tx("24H FEED", "24H FEED")}</Text>
              <Text style={[styles.thCell, { width: w[iSfClose] }]}>{tx("SF CLOSE", "SF AAKHIR")}</Text>
              <Text style={[styles.thCell, { width: w[iBrand], textAlign: "left", paddingLeft: 8 }]}>{tx("BRAND / DETAILS", "BRAND / TAFSEEL")}</Text>
              <Text style={[styles.thCell, { width: w[iAct] }]}>{tx("ACT", "ACT")}</Text>
            </View>

            {/* Table Rows */}
            {feedLog.map((row: FeedEntry, index: number) => {
              const sfClose = Math.max(0, Number(row.remainingBags) || 0);
              const sfOpen = Math.max(0, Number(row.sfOpen) || 0);
              const recv = Math.max(0, Number(row.receivedBags) || 0);
              return (
              <View
                key={row.id}
                style={[
                  styles.tableRow,
                  { backgroundColor: index % 2 === 0 ? colors.card : colors.surface, borderBottomColor: colors.border },
                ]}
              >
                <Text style={[styles.tdCell, { width: w[0], color: colors.textMuted, fontWeight: "600" }]}>
                  {index + 1}
                </Text>
                <Text style={[styles.tdCell, { width: w[iDate], fontWeight: "800", color: colors.text }]}>
                  {row.date}
                </Text>
                <View style={{ width: w[iDay], alignItems: "center" }}>
                  <View style={[styles.dayPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Text style={[styles.dayPillText, { color: colors.text }]}>{row.dayNumber}</Text>
                  </View>
                </View>
                {WORKER_SHIFT_TIME_ENABLED ? (
                <Text style={[styles.tdCell, { width: w[iTime], fontSize: 10, color: colors.textSecondary }]}>
                  {row.timeRange}
                </Text>
                ) : null}
                <Text style={[styles.tdCell, { width: w[iSfOpen], fontWeight: "700", color: colors.text }]}>
                  {sfOpen}
                </Text>
                <Text style={[styles.tdCell, { width: w[iStockIn], color: "#059669", fontWeight: "800" }]}>
                  {recv > 0 ? `+${recv}` : "-"}
                </Text>
                <Text style={[styles.tdCell, { width: w[iDayFeed], color: "#2563EB", fontWeight: "700" }]}>
                  {Math.max(0, row.feedDay)}
                </Text>
                <Text style={[styles.tdCell, { width: w[iNightFeed], color: "#2563EB", fontWeight: "700" }]}>
                  {Math.max(0, row.feedNight)}
                </Text>
                <View style={{ width: w[i24h], alignItems: "center" }}>
                  <View style={[styles.usedBadge, { backgroundColor: mode === "dark" ? "rgba(220, 38, 38, 0.2)" : "#FEF2F2", borderColor: mode === "dark" ? "#EF4444" : "#FECACA" }]}>
                    <Text style={[styles.usedBadgeText, { color: mode === "dark" ? "#FCA5A5" : "#DC2626" }]}>{Math.max(0, row.usedBags)}</Text>
                  </View>
                </View>
                <View style={{ width: w[iSfClose], alignItems: "center" }}>
                  <View style={[styles.balanceBadge, { backgroundColor: mode === "dark" ? "rgba(5, 150, 105, 0.2)" : "#ECFDF5", borderColor: mode === "dark" ? "#10B981" : "#A7F3D0" }]}>
                    <Text style={[styles.balanceBadgeText, { color: mode === "dark" ? "#6EE7B7" : "#059669" }]}>{sfClose}</Text>
                  </View>
                </View>
                <Text style={[styles.tdCell, { width: w[iBrand], textAlign: "left", paddingLeft: 8, fontSize: 11, color: colors.textSecondary }]}>
                  {row.remarks || row.receivedBrand || "-"}
                </Text>
                <View style={{ width: w[iAct], flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 }}>
                  {isFeedEntryEditLocked(row) ? (
                    <Ionicons name="lock-closed" size={15} color={colors.textMuted} />
                  ) : (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => onOpenEdit(row)}
                      style={[styles.editIconBtn, { backgroundColor: mode === "dark" ? colors.surface : "#EFF6FF", borderColor: colors.border }]}
                    >
                      <Ionicons name="create-outline" size={15} color="#2563EB" />
                    </TouchableOpacity>
                  )}
                  {isFeedEntryDeleteLocked(row) ? null : (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => onDeleteRow(row)}
                      style={[styles.deleteIconBtn, { backgroundColor: mode === "dark" ? "rgba(220, 38, 38, 0.15)" : "#FEF2F2", borderColor: mode === "dark" ? "#EF4444" : "#FECACA" }]}
                    >
                      <Ionicons name="trash-outline" size={15} color="#DC2626" />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
              );
            })}

            {/* Table Footer */}
            <View style={styles.tableFooter}>
              <Text
                style={[
                  styles.tfCell,
                  {
                    width: totalsLabelWidth,
                    textAlign: "right",
                    paddingRight: 10,
                  },
                ]}
              >
                {tx("TOTALS:", "KUL HISAB:")}
              </Text>
              <Text style={[styles.tfCell, { width: w[iSfOpen] }]}>-</Text>
              <Text style={[styles.tfCell, { width: w[iStockIn], color: "#059669" }]}>
                {totalReceivedAll} {tx("Bags", "Borian")}
              </Text>
              <Text style={[styles.tfCell, { width: w[iDayFeed], color: "#2563EB" }]}>{totalDayAll}</Text>
              <Text style={[styles.tfCell, { width: w[iNightFeed], color: "#2563EB" }]}>{totalNightAll}</Text>
              <Text style={[styles.tfCell, { width: w[i24h], color: "#DC2626" }]}>{total24hAll} {tx("Bags", "Borian")}</Text>
              <Text style={[styles.tfCell, { width: w[iSfClose], color: "#059669" }]}>{safeStock} {tx("Bags", "Borian")}</Text>
              <Text style={[styles.tfCell, { width: w[iBrand] + w[iAct] }]}>-</Text>
            </View>
          </View>
        </ScrollView>
      </View>
    </>
  );
}
