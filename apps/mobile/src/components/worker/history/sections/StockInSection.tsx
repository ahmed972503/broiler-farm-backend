import React from "react";
import { View, Text } from "react-native";
import { brandColors } from "../../../../theme";
import { LoadMoreFooter, useVisibleCount } from "../../../LoadMore";

export interface StockInSectionProps {
  feedState: any;
  tx: (en: string, ur: string) => string;
  colors: any;
  mode: string;
  styles: any;
}

export default function StockInSection({
  feedState,
  tx,
  colors,
  mode,
  styles,
}: StockInSectionProps) {
  const { feedInList } = feedState;
  const page = useVisibleCount();

  return (
    <View style={[styles.tableCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.tableHeader, { backgroundColor: mode === "dark" ? colors.surface : "#1E293B" }]}>
        <View style={[styles.tCol, { width: 85 }]}>
          <Text style={styles.tHeadText}>{tx("DATE", "TAREEKH")}</Text>
        </View>
        <View style={[styles.tCol, { flex: 1 }]}>
          <Text style={[styles.tHeadText, { textAlign: "left" }]}>
            {tx("DESCRIPTION & PARTY", "TAFSEEL AUR PARTY")}
          </Text>
        </View>
        <View style={[styles.tCol, { width: 75 }]}>
          <Text style={styles.tHeadText}>{tx("BAGS", "BORIAN")}</Text>
        </View>
        <View style={[styles.tCol, { width: 90 }]}>
          <Text style={styles.tHeadText}>{tx("VEHICLE", "GARI")}</Text>
        </View>
      </View>

      {feedInList.slice(0, page.visibleCount).map((item: any, idx: number) => (
        <View
          key={item.id}
          style={[
            styles.tableRow,
            {
              backgroundColor: idx % 2 === 0 ? colors.card : colors.surface,
              borderBottomColor: colors.border,
            },
          ]}
        >
          <View style={[styles.tCol, { width: 85 }]}>
            <Text style={[styles.tCellBold, { color: colors.text }]}>{item.date}</Text>
          </View>
          <View style={[styles.tCol, { flex: 1, alignItems: "flex-start" }]}>
            <Text style={[styles.tCellText, { color: colors.textSecondary }]}>{item.millParty}</Text>
        {item.syncLabel ? <Text style={{ color: "#D97706", fontSize: 11, fontWeight: "700" }}>{item.syncLabel}</Text> : null}
          </View>
          <View style={[styles.tCol, { width: 75 }]}>
            <Text
              style={[
                styles.tCellBold,
                { color: brandColors.primary, fontSize: 13 },
              ]}
            >
              +{item.bags}
            </Text>
          </View>
          <View style={[styles.tCol, { width: 90 }]}>
            <Text style={[styles.tCellMuted, { color: colors.textMuted }]}>{item.vehicleNo}</Text>
          </View>
        </View>
      ))}
      <LoadMoreFooter shown={Math.min(page.visibleCount, feedInList.length)} total={feedInList.length} onLoadMore={page.loadMore} />
    </View>
  );
}
