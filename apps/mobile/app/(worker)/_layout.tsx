import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  StatusBar as RNStatusBar,
  Image,
} from "react-native";
import { Tabs, useRouter } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme, brandColors, onBrandPaletteChange } from "../../src/theme";
import { useAuthStore } from "../../src/store/useAuthStore";
import { useTranslation } from "react-i18next";
import { changeLanguage } from "../../src/i18n";
import { SyncStatusBanner } from "../../src/components/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { resolveWorkerShed } from "../../src/utils/shedHelper";

export default function WorkerLayout() {
  const { colors, typography, spacing, mode, toggleTheme } = useTheme();
  const { user, logout } = useAuthStore();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const statusBarHeight =
    Platform.OS === "android"
      ? Math.max(RNStatusBar.currentHeight || 0, insets.top, 24)
      : insets.top;

  const toggleLang = () => {
    changeLanguage(i18n.language === "ur" ? "en" : "ur");
  };

  const isUrdu = i18n.language === "ur";

  const { shedName: assignedShedName } = resolveWorkerShed(user);

  return (
    <View
      style={{
        flex: 1,
        height: "100%",
        backgroundColor: colors.background,
      }}
    >
      {/* Top Worker App Header */}
      <View
        style={[
          styles.topHeader,
          {
            backgroundColor: colors.card,
            borderBottomColor: colors.border,
            paddingTop: statusBarHeight + 10,
          },
        ]}
      >
        <View style={{ flexDirection: "row", alignItems: "center", flex: 1, marginRight: 8 }}>
          <Image
            source={require("../../assets/logo.png")}
            style={{ width: 34, height: 34, borderRadius: 17, marginRight: 10 }}
            resizeMode="contain"
          />
          <View style={{ flex: 1 }}>
            <Text
              numberOfLines={1}
              style={[
                styles.shedBadge,
                {
                  color: colors.primary,
                  fontSize: typography.sizes.xs,
                  fontWeight: typography.weights.bold,
                },
              ]}
            >
              {isUrdu ? `${assignedShedName.toUpperCase()} (MUTA'AYAN)` : `${assignedShedName.toUpperCase()} (ASSIGNED)`}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.workerName,
                {
                  color: colors.text,
                  fontSize: typography.sizes.md,
                  fontWeight: typography.weights.bold,
                },
              ]}
            >
              {user?.name || "Worker"}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          {/* Segmented EN / UR Toggle Pill */}
          <TouchableOpacity
            onPress={toggleLang}
            activeOpacity={0.8}
            style={[
              styles.langTogglePill,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.langSegment,
                !isUrdu && styles.langSegmentActive,
              ]}
            >
              <Text
                style={[
                  styles.langSegmentText,
                  !isUrdu && styles.langSegmentTextActive,
                ]}
              >
                EN
              </Text>
            </View>
            <View
              style={[
                styles.langSegment,
                isUrdu && styles.langSegmentActive,
              ]}
            >
              <Text
                style={[
                  styles.langSegmentText,
                  isUrdu && styles.langSegmentTextActive,
                ]}
              >
                UR
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={toggleTheme}
            style={[
              styles.actionChip,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Ionicons
              name={mode === "dark" ? "sunny-outline" : "moon-outline"}
              size={14}
              color={colors.text}
            />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={async () => {
              await logout();
              router.replace("/login");
            }}
            style={[
              styles.logoutButton,
              { backgroundColor: colors.dangerBg, borderColor: colors.danger },
            ]}
          >
            <Ionicons name="log-out-outline" size={13} color={colors.danger} style={{ marginRight: 3 }} />
            <Text
              style={{
                color: colors.danger,
                fontSize: typography.sizes.xs,
                fontWeight: typography.weights.bold,
              }}
            >
              {isUrdu ? "Niklein" : "Logout"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ paddingHorizontal: spacing.base }}>
        <SyncStatusBanner />
      </View>

      {/* Main Tabs Navigation */}
      <Tabs
        sceneContainerStyle={{ backgroundColor: colors.background }}
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
          tabBarStyle: {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            borderTopWidth: 1,
            height: 60 + (insets.bottom > 0 ? insets.bottom : 0),
            paddingBottom: insets.bottom > 0 ? insets.bottom + 4 : 6,
            paddingTop: 6,
          },
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: "600",
            textAlign: "center",
          },
          tabBarItemStyle: {
            paddingHorizontal: 0,
            overflow: "hidden",
          },
        }}
      >
        <Tabs.Screen
          name="today"
          options={{
            title: t("tabs.today", isUrdu ? "Aaj" : "Today"),
            tabBarIcon: ({ color }: { color: string }) => (
              <Ionicons name="home-outline" size={20} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="daily-entry"
          options={{
            title: t("tabs.dailyEntry", isUrdu ? "Rozana" : "Daily"),
            tabBarIcon: ({ color }: { color: string }) => (
              <Ionicons name="book-outline" size={20} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="vaccinations"
          options={{
            title: t("tabs.vaccinations", isUrdu ? "Teekay" : "Vaccines"),
            tabBarIcon: ({ color }: { color: string }) => (
              <MaterialCommunityIcons name="pill" size={20} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="history"
          options={{
            title: t("tabs.history", isUrdu ? "Khata" : "Ledger"),
            tabBarIcon: ({ color }: { color: string }) => (
              <Ionicons name="clipboard-outline" size={20} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="kharcha"
          options={{
            title: t("tabs.kharcha", isUrdu ? "Kharcha" : "Expense"),
            tabBarIcon: ({ color }: { color: string }) => (
              <Ionicons name="wallet-outline" size={20} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="weight"
          options={{
            title: t("tabs.weights", isUrdu ? "Wazan" : "Weight"),
            tabBarIcon: ({ color }: { color: string }) => (
              <MaterialCommunityIcons name="calendar-month-outline" size={20} color={color} />
            ),
          }}
        />
      </Tabs>
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  topHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  shedBadge: {
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  workerName: {
    marginTop: 2,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  langTogglePill: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 20,
    padding: 2,
    marginLeft: 6,
    overflow: "hidden",
  },
  langSegment: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 14,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  langSegmentActive: {
    backgroundColor: brandColors.primary,
    borderRadius: 14,
    overflow: "hidden",
  },
  langSegmentText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
  },
  langSegmentTextActive: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  actionChip: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginLeft: 6,
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginLeft: 6,
  },
});

const styles = createStyles();
// Rebuild captured brand colors when the owner changes the app theme.
onBrandPaletteChange(() => Object.assign(styles, createStyles()));
