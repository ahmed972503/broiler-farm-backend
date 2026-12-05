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
          "Per shed: issued − used = estimated bags remaining (current flock).",
          "Har shed: issue − use = baqi bags (current flock).",
        )}
      </Text>

      {rows.length === 0 ? (
        <Text style={{ color: colors.textMuted, textAlign: "center" }}>
          {tx("No sheds found", "Koi shed nahi")}
        </Text>
      ) : null}

      {rows.map((s) => {
        const remaining =
          s.latestClosingFeedStockBags != null
            ? s.latestClosingFeedStockBags
            : s.estimatedRemainingBags;
        const low = Number(remaining) < 20;
        const types = Object.entries(s.byFeedType || {}) as [string, number][];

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
                  {s.currentBatchId ? " · active flock" : " · no flock"}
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
                label={tx("Issued", "Issue")}
                value={fmt(s.issuedBags)}
                colors={colors}
              />
              <Metric
                label={tx("Used", "Use")}
                value={fmt(s.usedBags)}
                colors={colors}
              />
              <Metric
                label={tx("Received", "Receive")}
                value={fmt(s.receivedOnShed)}
                colors={colors}
              />
              <Metric
                label={tx("Out", "Transfer out")}
                value={fmt(s.transferredOut)}
                colors={colors}
              />
            </View>

            {types.length > 0 ? (
              <View style={{ marginTop: 10 }}>
                <Text
                  style={{
                    color: colors.textMuted,
                    fontSize: 11,
                    fontWeight: "700",
                    marginBottom: 4,
                  }}
                >
                  {tx("By feed type (issued)", "Feed type (issued)")}
                </Text>
                {types.map(([ft, bags]) => (
                  <Text
                    key={ft}
                    style={{ color: colors.text, fontSize: 13, marginTop: 2 }}
                  >
                    {ft}: {fmt(bags)} bags
                  </Text>
                ))}
              </View>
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
