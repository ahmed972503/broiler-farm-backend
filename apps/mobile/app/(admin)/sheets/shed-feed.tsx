import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
} from "react-native";
import { useTheme } from "../../../src/theme";
import { Card, LoadingScreen } from "../../../src/components/ui";
import { apiFetch } from "../../../src/api/client";
import { useTranslation } from "react-i18next";

function fmt(n: number) {
  return Number(n || 0).toLocaleString("en-PK");
}

export default function ShedFeedStockScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const res = await apiFetch("/api/sheets/shed-feed-stock", {
        forceRefresh: true,
      });
      if (res.success) setRows(res.data || []);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingScreen />;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.base, paddingBottom: 48 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
        />
      }
    >
      <Text
        style={{
          color: colors.text,
          fontWeight: typography.weights.bold,
          fontSize: typography.sizes.lg,
        }}
      >
        {tx("Shed-wise Feed Stock", "Shed-wise Feed Stock")}
      </Text>
      <Text
        style={{
          color: colors.textSecondary,
          fontSize: typography.sizes.sm,
          marginTop: 4,
          marginBottom: spacing.md,
        }}
      >
        {tx(
          "Current flock (placement to today): Opening + Received - Used - Out = Remaining",
          "Current flock (placement to today): Opening + Received - Used - Out = Remaining",
        )}
      </Text>

      {rows.length === 0 ? (
        <Text style={{ color: colors.textMuted, textAlign: "center" }}>
          {tx("No sheds found", "Koi shed nahi")}
        </Text>
      ) : null}

      {rows.map((s) => {
        const hasFlock = Boolean(s.currentBatchId);
        // New contract fields, with aliases as old-backend fallback.
        const opening = Number(s.openingBags ?? 0);
        const received = Number(
          s.receivedBags ?? s.receivedOnShed ?? s.issuedBags ?? 0,
        );
        const used = Number(s.usedBags ?? 0);
        const out = Number(s.transferredOutBags ?? s.transferredOut ?? 0);
        const remaining = Number(
          s.remainingBags ?? s.estimatedRemainingBags ?? opening + received - used - out,
        );
        const low = hasFlock && remaining < 20;

        return (
          <Card
            key={s.shedId}
            style={{ marginBottom: spacing.sm, padding: spacing.base }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 8,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: colors.text,
                    fontWeight: "800",
                    fontSize: 16,
                  }}
                >
                  {s.shedName}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                  #{s.shedNumber} · {s.status}
                  {hasFlock
                    ? " · active flock"
                    : tx(" · no flock — 0 bags", " · flock nahi — 0 bags")}
                  {s.period?.from
                    ? `\n${s.period.from} → ${s.period.to || tx("today", "aaj")}`
                    : ""}
                </Text>
              </View>
              <View
                style={{
                  backgroundColor: low ? colors.danger : colors.primary,
                  borderRadius: borderRadius.md,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  alignItems: "center",
                  minWidth: 88,
                }}
              >
                <Text style={{ color: "#fff", fontSize: 10, fontWeight: "600" }}>
                  {tx("Remaining", "Baqi")}
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 20, fontWeight: "800" }}
                >
                  {fmt(remaining)}
                </Text>
                <Text style={{ color: "#fff", fontSize: 10 }}>bags</Text>
              </View>
            </View>

            <View style={styles.grid}>
              <Metric
                label={tx("Opening (flock start)", "Opening (flock start)")}
                value={fmt(opening)}
                colors={colors}
              />
              <Metric
                label={tx(
                  "Received (dispatch/stock-in)",
                  "Received (dispatch/stock-in)",
                )}
                value={fmt(received)}
                colors={colors}
              />
              <Metric
                label={tx("Used", "Use")}
                value={fmt(used)}
                colors={colors}
              />
              <Metric
                label={tx("Out", "Transfer out")}
                value={fmt(out)}
                colors={colors}
              />
            </View>

            {s.issuedBags != null || s.workerReceivedBags != null ? (
              <Text
                style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}
              >
                Dispatch {fmt(s.issuedBags ?? 0)} · Worker Stock IN{" "}
                {fmt(s.workerReceivedBags ?? 0)}{" "}
                {tx(
                  "(same bags counted once)",
                  "(wohii bags, ek dafa count)",
                )}
              </Text>
            ) : null}

            {s.today ? (
              <Text
                style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}
              >
                {tx("Today", "Aaj")}: SF Open {fmt(s.today.sfOpen ?? 0)} ·
                Stock IN {fmt(s.today.stockInBags ?? 0)} · Used{" "}
                {fmt(s.today.usedBags ?? 0)} · Out{" "}
                {fmt(s.today.transferredOutBags ?? 0)} · SF Close{" "}
                {fmt(s.today.sfClose ?? 0)}
              </Text>
            ) : null}

            {s.latestRecordDate ? (
              <Text
                style={{
                  color: colors.textMuted,
                  fontSize: 11,
                  marginTop: 8,
                }}
              >
                {tx("Latest daily", "Aakhri daily")}: {s.latestRecordDate}
                {s.latestClosingFeedStockBags != null
                  ? ` · closing ${fmt(s.latestClosingFeedStockBags)} bags`
                  : ""}
              </Text>
            ) : null}
          </Card>
        );
      })}
    </ScrollView>
  );
}

function Metric({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: any;
}) {
  return (
    <View style={{ width: "48%", marginBottom: 8 }}>
      <Text style={{ color: colors.textMuted, fontSize: 11 }}>{label}</Text>
      <Text style={{ color: colors.text, fontWeight: "700", fontSize: 15 }}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
});
