import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
} from "react-native";
import { useTheme } from "../../../src/theme";
import { Card, LoadingScreen } from "../../../src/components/ui";
import { apiFetch, beginPullRefresh } from "../../../src/api/client";
import { useTranslation } from "react-i18next";

function fmt(n: number) {
  return Number(n || 0).toLocaleString("en-PK");
}

// "2026-12-28" -> "28 Dec 2026" (easy to read, no arrow glyphs)
function fmtDate(d?: string | null) {
  if (!d) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d));
  if (!m) return String(d);
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[1]}`;
}

export default function ShedFeedStockScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async (force = false) => {
    try {
      const res = await apiFetch("/api/sheets/shed-feed-stock", {
        forceRefresh: force,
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
        {tx("Shed-wise Feed Stock", "Shed-wise Feed Stock")}
      </Text>
      {/* Commented out 2026-12-29 (owner: formula line remove):
      <Text
        style={{
          color: colors.textSecondary,
          fontSize: typography.sizes.sm,
          marginTop: 4,
          marginBottom: spacing.md,
        }}
      >
        {tx(
          "Current flock: Opening + Received - Used - Transferred Out = Remaining",
          "Current flock: Opening + Received - Used - Transfer Out = Baqi",
        )}
      </Text>
      */}
      <View style={{ height: spacing.md }} />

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
                    fontSize: 19,
                  }}
                >
                  {s.shedName}
                </Text>
                <Text
                  style={{
                    color: colors.textSecondary,
                    fontSize: 13,
                    marginTop: 2,
                  }}
                >
                  {hasFlock
                    ? tx("Active flock", "Active flock")
                    : tx("No flock", "Flock nahi")}
                </Text>
                {s.period?.from ? (
                  <Text
                    style={{
                      color: colors.textMuted,
                      fontSize: 12,
                      marginTop: 1,
                    }}
                  >
                    {fmtDate(s.period.from)}{" "}
                    {tx("to", "se")}{" "}
                    {s.period.to ? fmtDate(s.period.to) : tx("today", "aaj")}
                    {tx("", " tak")}
                  </Text>
                ) : null}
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
                  style={{ color: "#fff", fontSize: 24, fontWeight: "800" }}
                >
                  {fmt(remaining)}
                </Text>
                <Text style={{ color: "#fff", fontSize: 10 }}>bags</Text>
              </View>
            </View>

            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: colors.border,
                paddingTop: 6,
              }}
            >
              {/* Commented out 2026-12-29 (owner: Opening hamesha zero):
              <Row
                label={tx("Opening", "Opening")}
                value={`${fmt(opening)} bags`}
                colors={colors}
              />
              */}
              <Row
                label={tx("Received", "Received")}
                value={`${fmt(received)} bags`}
                colors={colors}
              />
              <Row
                label={tx("Used", "Use")}
                value={`${fmt(used)} bags`}
                colors={colors}
              />
              <Row
                label={tx("Transferred Out", "Transfer Out")}
                value={`${fmt(out)} bags`}
                colors={colors}
              />
              <Row
                label={tx("Remaining", "Baqi")}
                value={`${fmt(remaining)} bags`}
                colors={colors}
                bold
                last
              />
            </View>

            {/* Commented out 2026-12-29 (owner: cards easy to readable):
                Dispatch/Worker Stock IN line removed from display;
                Received row above already covers these bags.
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
            */}

            {s.today ? (
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: borderRadius.md,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  marginTop: 8,
                }}
              >
                <Text
                  style={{ color: colors.textSecondary, fontSize: 13, lineHeight: 19 }}
                >
                  {tx("Today", "Aaj")}: {tx("Open", "Open")}{" "}
                  {fmt(s.today.sfOpen ?? 0)} · {tx("In", "In")}{" "}
                  {fmt(s.today.stockInBags ?? 0)} · {tx("Used", "Use")}{" "}
                  {fmt(s.today.usedBags ?? 0)} · {tx("Out", "Out")}{" "}
                  {fmt(s.today.transferredOutBags ?? 0)} ·{" "}
                  {tx("Close", "Close")} {fmt(s.today.sfClose ?? 0)} bags
                </Text>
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
                {tx("Latest daily", "Aakhri daily")}: {fmtDate(s.latestRecordDate)}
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

function Row({
  label,
  value,
  colors,
  bold,
  last,
}: {
  label: string;
  value: string;
  colors: any;
  bold?: boolean;
  last?: boolean;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingVertical: 7,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
      }}
    >
      <Text
        style={{
          color: bold ? colors.text : colors.textSecondary,
          fontSize: 14,
          fontWeight: bold ? "700" : "500",
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          color: colors.text,
          fontSize: bold ? 16 : 15,
          fontWeight: bold ? "800" : "700",
        }}
      >
        {value}
      </Text>
    </View>
  );
}
