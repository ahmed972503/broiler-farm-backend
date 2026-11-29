import React from "react";
import { View, Text } from "react-native";

export interface StockOutSectionProps {
  feedState: any;
  tx: (en: string, ur: string) => string;
  colors: any;
  mode: string;
  styles: any;
}

export default function StockOutSection({
  feedState,
  tx,
  colors,
  mode,
  styles,
}: StockOutSectionProps) {
  const { feedOutList } = feedState;

  return (
    <View style={[styles.tableCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.tableHeader, { backgroundColor: mode === "dark" ? colors.surface : "#1E293B" }]}>
        <View style={[styles.tCol, { width: 85 }]}>
          <Text style={styles.tHeadText}>{tx("DATE", "TAREEKH")}</Text>
        </View>
        <View style={[styles.tCol, { flex: 1 }]}>
          <Text style={[styles.tHeadText, { textAlign: "left" }]}>
            {tx("PARTY / SHED", "PARTY AUR SHED")}
          </Text>
        </View>
        <View style={[styles.tCol, { width: 75 }]}>
          <Text style={styles.tHeadText}>{tx("BAGS", "BORIAN")}</Text>
        </View>
        <View style={[styles.tCol, { width: 110 }]}>
          <Text style={styles.tHeadText}>{tx("REMARKS", "TAFSEEL / WAJAH")}</Text>
        </View>
      </View>

      {feedOutList.map((item: any, idx: number) => (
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
            <Text style={[styles.tCellText, { color: colors.textSecondary }]}>{item.recipientParty}</Text>
          </View>
          <View style={[styles.tCol, { width: 75 }]}>
            <Text
              style={[
                styles.tCellBold,
                { color: "#DC2626", fontSize: 13 },
              ]}
            >
              -{item.bags}
            </Text>
          </View>
          <View style={[styles.tCol, { width: 110 }]}>
            <Text style={[styles.tCellMuted, { color: colors.textMuted }]} numberOfLines={1}>
              {item.reason}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}
