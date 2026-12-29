import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
} from "react-native";
import { useTheme } from "../../../src/theme";
import { Card, LoadingScreen } from "../../../src/components/ui";
import { apiFetch, beginPullRefresh } from "../../../src/api/client";
import { useTranslation } from "react-i18next";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

function fmt(n: number) {
  return Number(n || 0).toLocaleString("en-PK");
}

/** Other expenses: server field, else residual total − blank − chick. */
function otherExpenses(f: any) {
  if (f.otherExpenses != null) return Number(f.otherExpenses) || 0;
  return Math.max(
    0,
    (Number(f.totalCost) || 0) -
      (Number(f.blankKharchaTotal) || 0) -
      (Number(f.chickCost) || 0),
  );
}

export default function FlockPnLScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);
  const router = useRouter();

  const [rows, setRows] = useState<any[]>([]);
  const [filter, setFilter] = useState<"all" | "active" | "closed">("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async (force = false) => {
    try {
      const res = await apiFetch("/api/sheets/flock-pnl", { forceRefresh: force });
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

  const filtered = rows.filter((r) => {
    if (filter === "active") return r.status === "active";
    if (filter === "closed") return r.status === "closed";
    return true;
  });

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.base, paddingBottom: 48 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            beginPullRefresh(); // pull = server-fresh, bypass 3-min cache
            load(true);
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
        {tx("Flock Start / End + P&L", "Flock Start / End + P&L")}
      </Text>
      {/* Subtitle removed (owner 2026-12-29): 1 flock = 35-45 days line EN/UR preserved commented; title/tabs/totals/cards unchanged.
      <Text
        style={{
          color: colors.textSecondary,
          fontSize: typography.sizes.sm,
          marginTop: 4,
          marginBottom: spacing.md,
        }}
      >
        {tx(
          "1 flock = 35–45 days. Start = placement, End = close. Kharcha + sales = profit.",
          "1 flock = 35–45 din. Start = placement, End = close. Kharcha + sales = profit.",
        )}
      </Text> */}

      <View style={{ flexDirection: "row", gap: 8, marginBottom: spacing.md }}>
        {(["all", "active", "closed"] as const).map((f) => (
          <TouchableOpacity
            key={f}
            onPress={() => setFilter(f)}
            style={{
              flex: 1,
              paddingVertical: 10,
              borderRadius: borderRadius.md,
              backgroundColor: filter === f ? colors.primary : colors.card,
              borderWidth: 1.5,
              borderColor: filter === f ? colors.primary : colors.border,
              alignItems: "center",
            }}
          >
            <Text
              style={{
                color: filter === f ? "#fff" : colors.text,
                fontWeight: "700",
                fontSize: 12,
                textTransform: "capitalize",
              }}
            >
              {f}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {filtered.length > 0 ? (
        <Card style={{ marginBottom: spacing.md, padding: spacing.base }}>
          <Text
            style={{
              color: colors.text,
              fontWeight: "800",
              fontSize: 14,
              marginBottom: 6,
            }}
          >
            {tx("Totals", "Total")} ({filtered.length}{" "}
            {tx("flocks", "flock")})
          </Text>
          <Row
            label={tx("Chick cost", "Chick cost")}
            value={`Rs ${fmt(filtered.reduce((a, f) => a + (Number(f.chickCost) || 0), 0))}`}
            colors={colors}
          />
          <Row
            label={tx("Blank kharcha", "Blank kharcha")}
            value={`Rs ${fmt(filtered.reduce((a, f) => a + (Number(f.blankKharchaTotal) || 0), 0))}`}
            colors={colors}
          />
          <Row
            label={tx("Other expenses", "Deegar kharchay")}
            value={`Rs ${fmt(filtered.reduce((a, f) => a + otherExpenses(f), 0))}`}
            colors={colors}
          />
          <Row
            label={tx("Total cost", "Total cost")}
            value={`Rs ${fmt(filtered.reduce((a, f) => a + (Number(f.totalCost) || 0), 0))}`}
            colors={colors}
            bold
          />
          <Row
            label={tx("Sales revenue", "Sales")}
            value={`Rs ${fmt(filtered.reduce((a, f) => a + (Number(f.salesRevenue) || 0), 0))}`}
            colors={colors}
            bold
          />
        </Card>
      ) : null}

      {filtered.map((f) => {
        const profitPositive = Number(f.netProfit) >= 0;
        return (
          <Card
            key={f.batchId}
            style={{ marginBottom: spacing.sm, padding: spacing.base }}
            onPress={() => router.push(`/(admin)/batches/${f.batchId}` as any)}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginBottom: 8,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}
                >
                  {f.batchNumber}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                  {f.shedName} · {f.chicksPlaced?.toLocaleString?.() || f.chicksPlaced}{" "}
                  chicks
                </Text>
              </View>
              <View
                style={{
                  backgroundColor:
                    f.status === "active" ? colors.primary : colors.textMuted,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 8,
                  height: 28,
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: "#fff", fontSize: 11, fontWeight: "700" }}>
                  {f.status}
                </Text>
              </View>
            </View>

            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 8,
                padding: 10,
                marginBottom: 10,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              <Text style={{ color: colors.text, fontSize: 13 }}>
                <Text style={{ fontWeight: "700" }}>
                  {tx("Start", "Start")}:{" "}
                </Text>
                {f.placementDate || "—"}
              </Text>
              <Text style={{ color: colors.text, fontSize: 13, marginTop: 4 }}>
                <Text style={{ fontWeight: "700" }}>
                  {tx("Expected end", "Expected end")}:{" "}
                </Text>
                {f.expectedCloseDate || "—"}
              </Text>
              <Text style={{ color: colors.text, fontSize: 13, marginTop: 4 }}>
                <Text style={{ fontWeight: "700" }}>
                  {tx("Closed", "Closed")}:{" "}
                </Text>
                {f.closedAt || tx("Still running", "Abhi chal raha")}
              </Text>
              <Text
                style={{
                  color: colors.primary,
                  fontSize: 14,
                  fontWeight: "800",
                  marginTop: 6,
                }}
              >
                Day {f.ageDays} / ~45
              </Text>
            </View>

            <Row
              label={tx("Blank kharcha", "Blank kharcha")}
              value={`Rs ${fmt(f.blankKharchaTotal)}`}
              colors={colors}
            />
            <Row
              label={tx("Other expenses", "Deegar kharchay")}
              value={`Rs ${fmt(otherExpenses(f))}`}
              colors={colors}
            />
            <Row
              label={tx("Chick cost", "Chick cost")}
              value={`Rs ${fmt(f.chickCost)}`}
              colors={colors}
            />
            <Row
              label={tx("Total cost", "Total cost")}
              value={`Rs ${fmt(f.totalCost)}`}
              colors={colors}
              bold
            />
            <Row
              label={tx("Sales revenue", "Sales")}
              value={`Rs ${fmt(f.salesRevenue)}`}
              colors={colors}
            />
            <Row
              label={tx("Received (Khata+sale)", "Wasool (Khata+sale)")}
              value={`Rs ${fmt(f.salesPaid)}`}
              colors={colors}
            />
            <Row
              label={tx("Outstanding", "Baqaya")}
              value={`Rs ${fmt(f.salesOutstanding ?? Math.max(0, Number(f.salesRevenue) - Number(f.salesPaid)))}`}
              colors={colors}
            />
            <Row
              label={tx("Net profit", "Net profit")}
              value={`Rs ${fmt(f.netProfit)}`}
              colors={colors}
              bold
              valueColor={profitPositive ? colors.primary : colors.danger}
            />
            {f.fcr != null ? (
              <Text
                style={{ color: colors.textMuted, fontSize: 12, marginTop: 6 }}
              >
                FCR: {Number(f.fcr).toFixed(3)}
              </Text>
            ) : null}
            <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8 }}>
              <Text style={{ color: colors.primary, fontSize: 12 }}>
                {tx("Tap for flock detail / close", "Flock detail / close ke liye tap karein")}
              </Text>
              <Ionicons name="arrow-forward" size={13} color={colors.primary} style={{ marginLeft: 4 }} />
            </View>
          </Card>
        );
      })}

      {filtered.length === 0 ? (
        <Text style={{ color: colors.textMuted, textAlign: "center" }}>
          {tx("No flocks", "Koi flock nahi")}
        </Text>
      ) : null}
    </ScrollView>
  );
}

function Row({
  label,
  value,
  colors,
  bold,
  valueColor,
}: {
  label: string;
  value: string;
  colors: any;
  bold?: boolean;
  valueColor?: string;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        paddingVertical: 3,
      }}
    >
      <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{label}</Text>
      <Text
        style={{
          color: valueColor || colors.text,
          fontSize: 13,
          fontWeight: bold ? "800" : "600",
        }}
      >
        {value}
      </Text>
    </View>
  );
}
