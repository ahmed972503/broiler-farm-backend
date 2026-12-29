import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "../../../src/theme";
import { useTranslation } from "react-i18next";

const SHEETS = [
  {
    key: "shed-feed",
    path: "/(admin)/sheets/shed-feed",
    titleEn: "Shed-wise Feed Stock",
    titleUr: "Shed-wise Feed Stock",
    descEn: "Har shed pe kitni feed pari / issue / use / baqi",
    descUr: "Har shed pe kitni feed pari / issue / use / baqi",
    icon: "home-outline" as const,
  },
  {
    key: "kharcha",
    path: "/(admin)/sheets/kharcha",
    titleEn: "Flock-wise Blank Kharcha",
    titleUr: "Flock-wise Blank Kharcha",
    descEn: "Kharcha flock se linked — 35–45 din ka hisab",
    descUr: "Kharcha flock se linked — 35–45 din ka hisab",
    icon: "wallet-outline" as const,
  },
  {
    key: "flock-pnl",
    path: "/(admin)/sheets/flock-pnl",
    titleEn: "Flock Start / End + P&L",
    titleUr: "Flock Start / End + P&L",
    descEn: "Placement, close date, age days, cost, sales, profit",
    descUr: "Start, end, din, cost, sales, profit",
    icon: "stats-chart-outline" as const,
  },
  {
    key: "medicine",
    path: "/(admin)/sheets/medicine",
    titleEn: "Medicine Receive / Out",
    titleUr: "Medicine Receive / Out",
    descEn: "Stock in from supplier + out to other farm",
    descUr: "Supplier se receive + doosre farm pe out",
    icon: "medkit-outline" as const,
  },
  {
    key: "buyer-khata",
    path: "/(admin)/sheets/buyer-khata",
    titleEn: "Buyer Cash Khata",
    titleUr: "Buyer Cash Khata",
    descEn: "Excel-style: Weight×Rate, payments, running balance",
    descUr: "Excel jaisa: Weight×Rate, payment, running balance",
    icon: "cash-outline" as const,
  },
  {
    key: "feed-bags",
    path: "/(admin)/sheets/feed-bags",
    titleEn: "Feed Bags Receive / Out",
    titleUr: "Feed Bags Receive / Out",
    descEn: "Bags in with rate + bags out to other farm",
    descUr: "Bags receive + doosre farm pe out",
    icon: "barley" as const,
    mci: true,
  },
];

export default function SheetsHubScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const router = useRouter();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.base, paddingBottom: 40 }}
    >
      <Text
        style={{
          color: colors.text,
          fontSize: typography.sizes.lg,
          fontWeight: typography.weights.bold,
          marginBottom: spacing.base,
        }}
      >
        {isUrdu ? "Nayi Sheets" : "New Sheets"}
      </Text>
      {/* Subtitle commented out (owner 2026-12-29):
      <Text
        style={{
          color: colors.textSecondary,
          fontSize: typography.sizes.sm,
          marginBottom: spacing.base,
        }}
      >
        {isUrdu
          ? "Purani screens bilkul same — yeh alag nayi sheets hain."
          : "Existing screens unchanged — these are separate new sheets."}
      </Text>
      */}

      {SHEETS.map((s) => (
        <TouchableOpacity
          key={s.key}
          activeOpacity={0.75}
          onPress={() => router.push(s.path as any)}
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderRadius: borderRadius.md,
              marginBottom: spacing.sm,
              padding: spacing.base,
            },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 10,
                backgroundColor: colors.surface,
                alignItems: "center",
                justifyContent: "center",
                marginRight: 12,
              }}
            >
              {s.mci ? (
                <MaterialCommunityIcons
                  name={s.icon as any}
                  size={22}
                  color={colors.primary}
                />
              ) : (
                <Ionicons name={s.icon} size={22} color={colors.primary} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: colors.text,
                  fontWeight: typography.weights.bold,
                  fontSize: typography.sizes.base,
                }}
              >
                {isUrdu ? s.titleUr : s.titleEn}
              </Text>
              <Text
                style={{
                  color: colors.textSecondary,
                  fontSize: typography.sizes.xs,
                  marginTop: 2,
                }}
              >
                {isUrdu ? s.descUr : s.descEn}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={colors.textMuted}
            />
          </View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
});
