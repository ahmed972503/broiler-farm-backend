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
import { ChoozaTableCardProps, ChoozaEntry } from "./types";
import { WORKER_SHIFT_TIME_ENABLED } from "../../../features/flags";
import { isChoozaEntryLocked } from "./helpers";

const BASE_COLS = WORKER_SHIFT_TIME_ENABLED
  ? [40, 110, 65, 140, 110, 85, 85, 95, 65, 160, 110, 75]
  : [40, 110, 65, 110, 85, 85, 95, 65, 160, 110, 75];
const BASE_TOTAL = BASE_COLS.reduce((a, b) => a + b, 0);

export function ChoozaTableCard({
  choozaLog,
  totalMortDayAll,
  totalMortNightAll,
  totalMort24hAll,
  currentLiveBirds,
  initialPlaced,
  onExportPDF,
  onOpenEdit,
  onDeleteRow,
}: ChoozaTableCardProps) {
  const { colors, mode } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);
  const { width: winW } = useWindowDimensions();
  const tableWidth = Math.max(BASE_TOTAL, winW - 32);
  const scale = tableWidth / BASE_TOTAL;
  const w = useMemo(
    () => BASE_COLS.map((c) => Math.round(c * scale)),
    [scale],
  );
  // Prefer batch chicksPlaced; else earliest flock-day starting birds
  const placedCount =
    initialPlaced && initialPlaced > 0
      ? initialPlaced
      : choozaLog.length > 0
        ? Number(
            [...choozaLog].sort((a, b) => a.dayNumber - b.dayNumber)[0]
              ?.chicksPlaced || 0,
          )
        : 0;
  const iDate = 1;
  const iDay = 2;
  const iTime = WORKER_SHIFT_TIME_ENABLED ? 3 : -1;
  const iStart = WORKER_SHIFT_TIME_ENABLED ? 4 : 3;
  const iMortD = iStart + 1;
  const iMortN = iMortD + 1;
  const iMort24 = iMortN + 1;
  const iCulls = iMort24 + 1;
  const iReason = iCulls + 1;
  const iSurvive = iReason + 1;
  const iAct = iSurvive + 1;
  const totalsLabelWidth =
    w[0] + w[iDate] + w[iDay] + (iTime >= 0 ? w[iTime] : 0);

  return (
    <>
      {/* Chooza Table Toolbar */}
      <View style={[styles.tableToolbar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={[styles.tableTitle, { color: colors.text }]}>{tx("Flock Chooza Ledger", "Flock Chooza Khata")}</Text>
            <View style={[styles.recordBadgeDark, { backgroundColor: mode === "dark" ? "rgba(37, 99, 235, 0.15)" : "#EFF6FF", borderColor: "#BFDBFE" }]}>
              <Text style={[styles.recordBadgeTextDark, { color: mode === "dark" ? "#93C5FD" : "#1E40AF" }]}>
                {choozaLog.length > 0
                  ? tx(
                      `Day ${choozaLog[0]?.dayNumber || 1} → ${choozaLog[choozaLog.length - 1]?.dayNumber || choozaLog.length} · ${choozaLog.length} days`,
                      `Din ${choozaLog[0]?.dayNumber || 1} → ${choozaLog[choozaLog.length - 1]?.dayNumber || choozaLog.length} · ${choozaLog.length} din`,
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
          style={[styles.actionBtnPrimaryDark, { backgroundColor: "#1E40AF" }]}
        >
          <Ionicons name="print-outline" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
          <Text style={styles.actionBtnTextWhite}>{tx("Export Chooza PDF", "Chooza PDF Report")}</Text>
        </TouchableOpacity>
      </View>

      {/* Chooza Scrollable Table — full width */}
      <View style={[styles.tableContainer, { backgroundColor: colors.card, borderColor: colors.border, width: "100%" }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={true} contentContainerStyle={{ flexGrow: 1 }}>
          <View style={{ width: tableWidth, minWidth: "100%" }}>
            {/* Table Header */}
            <View style={[styles.tableHeadChooza, { backgroundColor: "#1E40AF" }]}>
              <Text style={[styles.thCell, { width: w[0] }]}>#</Text>
              <Text style={[styles.thCell, { width: w[iDate] }]}>{tx("DATE", "TAREEKH")}</Text>
              <Text style={[styles.thCell, { width: w[iDay] }]}>{tx("DAY", "DIN")}</Text>
              {WORKER_SHIFT_TIME_ENABLED ? (
              <Text style={[styles.thCell, { width: w[iTime] }]}>{tx("TIME", "WAQT")}</Text>
              ) : null}
              <Text style={[styles.thCell, { width: w[iStart] }]}>{tx("STARTING BIRDS", "SHURU CHOOZA")}</Text>
              <Text style={[styles.thCell, { width: w[iMortD] }]}>{tx("DAY MORT", "DIN MOUT")}</Text>
              <Text style={[styles.thCell, { width: w[iMortN] }]}>{tx("NIGHT MORT", "RAAT MOUT")}</Text>
              <Text style={[styles.thCell, { width: w[iMort24] }]}>{tx("24H MORT", "24H MOUT")}</Text>
              <Text style={[styles.thCell, { width: w[iCulls] }]}>{tx("CULLS", "KAAT")}</Text>
              <Text style={[styles.thCell, { width: w[iReason], textAlign: "left", paddingLeft: 8 }]}>{tx("REASON / NOTES", "MOUT KI WAJAH")}</Text>
              <Text style={[styles.thCell, { width: w[iSurvive] }]}>{tx("SURVIVING BIRDS", "ZINDA CHOOZA")}</Text>
              <Text style={[styles.thCell, { width: w[iAct] }]}>{tx("ACT", "ACT")}</Text>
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
                <Text style={[styles.tdCell, { width: w[iStart], fontWeight: "700", color: colors.text }]}>
                  {Number(row.chicksPlaced || 0).toLocaleString()}
                </Text>
                <Text style={[styles.tdCell, { width: w[iMortD], color: "#DC2626", fontWeight: "700" }]}>
                  {row.mortDay}
                </Text>
                <Text style={[styles.tdCell, { width: w[iMortN], color: "#DC2626", fontWeight: "700" }]}>
                  {row.mortNight}
                </Text>
                <View style={{ width: w[iMort24], alignItems: "center" }}>
                  <View style={[styles.mortBadge, { backgroundColor: mode === "dark" ? "rgba(185, 28, 28, 0.2)" : "#FEF2F2", borderColor: mode === "dark" ? "#EF4444" : "#FCA5A5" }]}>
                    <Text style={[styles.mortBadgeText, { color: mode === "dark" ? "#FCA5A5" : "#B91C1C" }]}>{row.totalMort24h}</Text>
                  </View>
                </View>
                <Text style={[styles.tdCell, { width: w[iCulls], fontWeight: "700", color: colors.text }]}>
                  {row.culls === "-" || row.culls === "" || row.culls == null ? "0" : row.culls}
                </Text>
                <Text style={[styles.tdCell, { width: w[iReason], textAlign: "left", paddingLeft: 8, fontSize: 11, color: colors.textSecondary }]}>
                  {row.deathReason}
                </Text>
                <View style={{ width: w[iSurvive], alignItems: "center" }}>
                  <View style={[styles.liveBadge, { backgroundColor: mode === "dark" ? "rgba(37, 99, 235, 0.2)" : "#EFF6FF", borderColor: mode === "dark" ? "#3B82F6" : "#BFDBFE" }]}>
                    <Text style={[styles.liveBadgeText, { color: mode === "dark" ? "#93C5FD" : "#1E40AF" }]}>
                      {Number(
                        row.remainingBirds ??
                          Math.max(
                            0,
                            Number(row.chicksPlaced || 0) - Number(row.totalMort24h || 0),
                          ),
                      ).toLocaleString()}
                    </Text>
                  </View>
                </View>
                <View style={{ width: w[iAct], flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 }}>
                  {isChoozaEntryLocked(row) ? (
                    <Ionicons name="lock-closed" size={15} color={colors.textMuted} />
                  ) : (
                    <>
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
                    </>
                  )}
                </View>
              </View>
            ))}

            {/* Table Footer */}
            <View style={[styles.tableFooter, { backgroundColor: mode === "dark" ? colors.surface : "#F1F5F9", borderTopColor: colors.border }]}>
              <Text
                style={[
                  styles.tfCell,
                  {
                    width: totalsLabelWidth,
                    textAlign: "right",
                    paddingRight: 10,
                    color: colors.text,
                  },
                ]}
              >
                {tx("TOTALS:", "KUL HISAB:")}
              </Text>
              <Text style={[styles.tfCell, { width: w[iStart], color: colors.text }]}>
                {placedCount > 0
                  ? `${placedCount.toLocaleString()} ${tx("Placed", "Shuru")}`
                  : `— ${tx("Placed", "Shuru")}`}
              </Text>
              <Text style={[styles.tfCell, { width: w[iMortD], color: "#DC2626" }]}>{totalMortDayAll}</Text>
              <Text style={[styles.tfCell, { width: w[iMortN], color: "#DC2626" }]}>{totalMortNightAll}</Text>
              <Text style={[styles.tfCell, { width: w[iMort24], color: "#B91C1C" }]}>{totalMort24hAll} {tx("Dead", "Mout")}</Text>
              <Text style={[styles.tfCell, { width: w[iCulls], color: colors.text }]}>-</Text>
              <Text style={[styles.tfCell, { width: w[iReason], color: colors.text }]}>-</Text>
              <Text style={[styles.tfCell, { width: w[iSurvive], color: "#059669" }]}>{currentLiveBirds.toLocaleString()} {tx("Live", "Zinda")}</Text>
              <Text style={[styles.tfCell, { width: w[iAct], color: colors.text }]}>-</Text>
            </View>
          </View>
        </ScrollView>
      </View>
    </>
  );
}
