import React from "react";
import { View, Text } from "react-native";
import { LoadMoreFooter, useVisibleCount } from "../../../LoadMore";

export interface StockOutSectionProps {
  feedState: any;
  tx: (en: string, ur: string) => string;
  colors: any;
  mode: string;
  styles: any;
}

/**
 * Stock OUT = feed USED (daily) + transfers OUT. The header card total
 * includes both, so this list shows both sections with subtotals and a
 * grand total — header, subtotals and rows always agree.
 */
export default function StockOutSection({
  feedState,
  tx,
  colors,
  mode,
  styles,
}: StockOutSectionProps) {
  const feedUsedList: any[] = feedState.feedUsedList || [];
  const transferList: any[] = [
    ...(feedState.feedOutList || []),
    ...(feedState.feedDailyOutList || []),
  ];
  const breakdown = feedState.outBreakdown || {
    used: feedUsedList.reduce((s, i) => s + (Number(i.bags) || 0), 0),
    transfers: transferList.reduce((s, i) => s + (Number(i.bags) || 0), 0),
    total: feedState.totalBagsOut || 0,
  };

  const usedPage = useVisibleCount();
  const transferPage = useVisibleCount();
  const byDateDesc = (list: any[]) =>
    [...list].sort((a, b) =>
      String(b.rawDate || "9999-12-31").localeCompare(
        String(a.rawDate || "9999-12-31"),
      ),
    );

  const renderRow = (item: any, idx: number) => (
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
        {item.syncLabel ? <Text style={{ color: "#D97706", fontSize: 11, fontWeight: "700" }}>{item.syncLabel}</Text> : null}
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
  );

  const renderSectionTitle = (label: string, subtotal: number) => (
    <View
      style={[
        styles.tableRow,
        {
          backgroundColor: mode === "dark" ? "rgba(239, 68, 68, 0.15)" : "#FEF2F2",
          borderBottomColor: colors.border,
        },
      ]}
    >
      <View style={[styles.tCol, { flex: 1, alignItems: "flex-start" }]}>
        <Text style={[styles.tCellBold, { color: colors.text }]}>{label}</Text>
      </View>
      <View style={[styles.tCol, { width: 75 }]}>
        <Text style={[styles.tCellBold, { color: "#DC2626", fontSize: 13 }]}>
          -{subtotal}
        </Text>
      </View>
      <View style={[styles.tCol, { width: 110 }]}>
        <Text style={[styles.tCellMuted, { color: colors.textMuted }]}>
          {tx("Subtotal", "Zaili Kul")}
        </Text>
      </View>
    </View>
  );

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

      {renderSectionTitle(
        tx("Feed Used (Daily)", "Istemaal Shuda Feed (Rozana)"),
        breakdown.used,
      )}
      {byDateDesc(feedUsedList).slice(0, usedPage.visibleCount).map(renderRow)}
      <LoadMoreFooter shown={Math.min(usedPage.visibleCount, feedUsedList.length)} total={feedUsedList.length} onLoadMore={usedPage.loadMore} />

      {renderSectionTitle(
        tx("Transfers OUT", "Transfer / Rawangi"),
        breakdown.transfers,
      )}
      {byDateDesc(transferList).slice(0, transferPage.visibleCount).map(renderRow)}
      <LoadMoreFooter shown={Math.min(transferPage.visibleCount, transferList.length)} total={transferList.length} onLoadMore={transferPage.loadMore} />

      {/* Grand total — same number as the TOTAL FEED OUT header card */}
      <View
        style={[
          styles.tableRow,
          {
            backgroundColor: mode === "dark" ? colors.surface : "#1E293B",
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View style={[styles.tCol, { flex: 1, alignItems: "flex-start" }]}>
          <Text style={[styles.tCellBold, { color: "#FFFFFF" }]}>
            {tx("TOTAL FEED OUT", "KUL FEED RAWANGI")}
          </Text>
        </View>
        <View style={[styles.tCol, { width: 75 }]}>
          <Text style={[styles.tCellBold, { color: "#FFFFFF", fontSize: 13 }]}>
            -{breakdown.total}
          </Text>
        </View>
        <View style={[styles.tCol, { width: 110 }]}>
          <Text style={[styles.tCellMuted, { color: "#FFFFFF" }]}>
            {tx("Used + Transfers", "Istemaal + Transfer")}
          </Text>
        </View>
      </View>
    </View>
  );
}
