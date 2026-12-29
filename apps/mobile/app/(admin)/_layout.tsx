import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  Platform,
  StatusBar as RNStatusBar,
  Image,
} from "react-native";
import { Slot, useRouter, usePathname } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme, brandColors } from "../../src/theme";
import { useAuthStore } from "../../src/store/useAuthStore";
import { useTranslation } from "react-i18next";
import { changeLanguage } from "../../src/i18n";
import { SyncStatusBanner } from "../../src/components/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFarmName, shortFarmName } from "../../src/services/farmName";

interface NavItem {
  name: string;
  labelKey: string;
  fallbackLabel: string;
  renderIcon: (color: string) => React.ReactNode;
  path: string;
}

/** Expo strips route groups from pathname — match without `/(admin)`. */
function stripRouteGroups(path: string): string {
  return path.replace(/\/\([^/]+\)/g, "") || "/";
}

function isNavActive(pathname: string, itemPath: string): boolean {
  const current = stripRouteGroups(pathname);
  const target = stripRouteGroups(itemPath);
  if (target === "/" || target === "/dashboard") {
    return (
      current === "/" ||
      current === "/dashboard" ||
      current.startsWith("/dashboard/")
    );
  }
  return current === target || current.startsWith(`${target}/`);
}

const NAV_ITEMS: NavItem[] = [
  {
    name: "dashboard",
    labelKey: "nav.dashboard",
    fallbackLabel: "Dashboard",
    renderIcon: (color) => (
      <Ionicons name="stats-chart" size={18} color={color} />
    ),
    path: "/(admin)/dashboard",
  },
  {
    name: "sheds",
    labelKey: "nav.sheds",
    fallbackLabel: "Sheds",
    renderIcon: (color) => (
      <Ionicons name="business-outline" size={18} color={color} />
    ),
    path: "/(admin)/sheds",
  },
  {
    name: "batches",
    labelKey: "nav.batches",
    fallbackLabel: "Flocks",
    renderIcon: (color) => (
      <MaterialCommunityIcons name="egg-outline" size={18} color={color} />
    ),
    path: "/(admin)/batches",
  },
  // TEMPORARILY COMMENTED OUT 2026-12-27 (owner: "daily records wala
  // page comment out kar do filhal k liye"). Restore: uncomment this
  // nav item, uncomment the Daily Logs button in sheds/[id].tsx, and
  // restore daily-records/index.tsx (see header comment in that file).
  // {
  //   name: "daily-records",
  //   labelKey: "nav.dailyEntry",
  //   fallbackLabel: "Daily Records",
  //   renderIcon: (color) => (
  //     <Ionicons name="clipboard-outline" size={18} color={color} />
  //   ),
  //   path: "/(admin)/daily-records",
  // },
  {
    name: "feed",
    labelKey: "nav.feed",
    fallbackLabel: "Feed Stock",
    renderIcon: (color) => (
      <MaterialCommunityIcons name="barley" size={18} color={color} />
    ),
    path: "/(admin)/feed",
  },
  {
    name: "sales",
    labelKey: "nav.sales",
    fallbackLabel: "Sales & Buyers",
    renderIcon: (color) => (
      <Ionicons name="cash-outline" size={18} color={color} />
    ),
    path: "/(admin)/sales",
  },
  {
    name: "expenses",
    labelKey: "nav.expenses",
    fallbackLabel: "Expenses",
    renderIcon: (color) => (
      <Ionicons name="wallet-outline" size={18} color={color} />
    ),
    path: "/(admin)/expenses",
  },
  {
    name: "sheets",
    labelKey: "nav.sheets",
    fallbackLabel: "Nayi Sheets",
    renderIcon: (color) => (
      <Ionicons name="documents-outline" size={18} color={color} />
    ),
    path: "/(admin)/sheets",
  },
  {
    name: "staff",
    labelKey: "nav.staff",
    fallbackLabel: "Labour",
    renderIcon: (color) => (
      <Ionicons name="people-outline" size={18} color={color} />
    ),
    path: "/(admin)/staff",
  },
  // TEMPORARILY COMMENTED OUT 2026-12-28 (owner: "reports and
  // exports walay page ko comment out kar do"). Restore: uncomment
  // this nav item, the Dashboard "Reports" button, the shed "Full
  // Report" button, and reports/index.tsx (see header comment there).
  // {
  //   name: "reports",
  //   labelKey: "nav.reports",
  //   fallbackLabel: "Reports",
  //   renderIcon: (color) => (
  //     <Ionicons name="document-text-outline" size={18} color={color} />
  //   ),
  //   path: "/(admin)/reports",
  // },
  // TEMPORARILY COMMENTED OUT 2026-12-27 (owner: "alerts walay page
  // ko hi comment out kar do"). Restore: uncomment this nav item,
  // restore alerts/index.tsx and the dashboard alerts section
  // (see header comments in those files).
//   {
//     name: "alerts",
//     labelKey: "nav.alerts",
//     fallbackLabel: "Alerts Engine",
//     renderIcon: (color) => (
//       <Ionicons name="notifications-outline" size={18} color={color} />
//     ),
//     path: "/(admin)/alerts",
//   },
  {
    name: "users",
    labelKey: "nav.users",
    fallbackLabel: "User Management",
    renderIcon: (color) => (
      <Ionicons name="person-circle-outline" size={18} color={color} />
    ),
    path: "/(admin)/users",
  },
  // TEMPORARILY COMMENTED OUT 2026-12-27 (owner: "inventory page ko
  // comment out kar do"). Restore: uncomment this nav item and
  // restore inventory/index.tsx (see header comment in that file).
  // {
  //   name: "inventory",
  //   labelKey: "nav.inventory",
  //   fallbackLabel: "Inventory",
  //   renderIcon: (color) => (
  //     <Ionicons name="cube-outline" size={18} color={color} />
  //   ),
  //   path: "/(admin)/inventory",
  // },
  {
    name: "settings",
    labelKey: "nav.settings",
    fallbackLabel: "Settings",
    renderIcon: (color) => (
      <Ionicons name="settings-outline" size={18} color={color} />
    ),
    path: "/(admin)/settings",
  },
];

export default function AdminLayout() {
  const { colors, typography, spacing, borderRadius, mode, toggleTheme } =
    useTheme();
  const { user, logout } = useAuthStore();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const { width } = useWindowDimensions();

  const isWide = width >= 768; // Tablet / Web Laptop breakpoint
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const farmName = useFarmName();
  const insets = useSafeAreaInsets();
  const statusBarHeight =
    Platform.OS === "android"
      ? Math.max(RNStatusBar.currentHeight || 0, insets.top, 24)
      : insets.top;

  const toggleLang = () => {
    changeLanguage(i18n.language === "ur" ? "en" : "ur");
  };

  const renderNavList = () => (
    <ScrollView style={{ flex: 1 }}>
      {NAV_ITEMS.map((item) => {
        const isActive = isNavActive(pathname, item.path);
        const itemColor = isActive ? "#FFFFFF" : colors.textSecondary;
        return (
          <TouchableOpacity
            key={item.name}
            activeOpacity={0.7}
            onPress={() => {
              router.push(item.path as any);
              if (!isWide) setMobileMenuOpen(false);
            }}
            style={[
              styles.navItem,
              {
                backgroundColor: isActive ? colors.primary : "transparent",
                borderLeftColor: isActive ? colors.primaryDark : "transparent",
                borderRadius: borderRadius.md,
                paddingVertical: spacing.sm + 2,
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            <View style={{ marginRight: 12, width: 22, alignItems: "center" }}>
              {item.renderIcon(itemColor)}
            </View>
            <Text
              style={[
                styles.navLabel,
                {
                  color: isActive ? "#FFFFFF" : colors.text,
                  fontWeight: isActive
                    ? typography.weights.bold
                    : typography.weights.medium,
                  fontSize: typography.sizes.sm,
                },
              ]}
              numberOfLines={1}
            >
              {t(item.labelKey, item.fallbackLabel)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );

  return (
    <View
      style={[styles.rootContainer, { backgroundColor: colors.background }]}
    >
      {/* Sidebar for Desktop / Laptop / Tablet */}
      {isWide ? (
        <View
          style={[
            styles.sidebar,
            { backgroundColor: colors.card, borderRightColor: colors.border },
          ]}
        >
          <View style={styles.brandHeader}>
            <Image
              source={require("../../assets/logo.png")}
              style={{ width: 38, height: 38, borderRadius: 19 }}
              resizeMode="contain"
            />
            <View style={{ marginLeft: 10 }}>
              <Text
                style={[
                  styles.brandTitle,
                  {
                    color: colors.text,
                    fontSize: typography.sizes.base,
                    fontWeight: typography.weights.bold,
                  },
                ]}
              >
                {shortFarmName(farmName)}
              </Text>
              <Text
                style={{
                  color: colors.primary,
                  fontSize: typography.sizes.xs,
                  fontWeight: typography.weights.semibold,
                }}
              >
                Admin Portal
              </Text>
            </View>
          </View>

          {renderNavList()}

          {/* User profile footer */}
          <View
            style={[styles.sidebarFooter, { borderTopColor: colors.border }]}
          >
            <Text
              style={{
                color: colors.text,
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.bold,
              }}
            >
              {user?.name || "Farm Owner"}
            </Text>
            <Text
              style={{ color: colors.textMuted, fontSize: typography.sizes.xs }}
            >
              Administrator
            </Text>
            <TouchableOpacity onPress={() => logout()} style={{ marginTop: 8 }}>
              <Text
                style={{
                  color: colors.danger,
                  fontSize: typography.sizes.xs,
                  fontWeight: typography.weights.semibold,
                }}
              >
                Logout
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* Main Content Area */}
      <View style={styles.mainContent}>
        {/* Top Navbar */}
        <View
          style={[
            styles.topNavbar,
            {
              backgroundColor: colors.card,
              borderBottomColor: colors.border,
              paddingTop: statusBarHeight,
              height: 56 + statusBarHeight,
            },
          ]}
        >
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              marginRight: 6,
            }}
          >
            {!isWide ? (
              <TouchableOpacity
                onPress={() => setMobileMenuOpen(!mobileMenuOpen)}
                style={{ padding: 6, marginRight: 6 }}
                accessibilityLabel="Navigation menu"
              >
                <Ionicons name="menu-outline" size={24} color={colors.text} />
              </TouchableOpacity>
            ) : null}
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[
                styles.navTitle,
                {
                  flex: 1,
                  color: colors.text,
                  fontSize: isWide
                    ? typography.sizes.md
                    : typography.sizes.sm + 1,
                  fontWeight: typography.weights.bold,
                },
              ]}
            >
              {isWide
                ? "Broiler Farm Management System"
                : "Broiler Farm Manager"}
            </Text>
          </View>

          <View style={styles.topActions}>
            <TouchableOpacity
              onPress={toggleLang}
              activeOpacity={0.8}
              style={[
                styles.headerButton,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  padding: 2,
                  flexDirection: "row",
                  alignItems: "center",
                  borderRadius: 20,
                  overflow: "hidden",
                },
              ]}
            >
              <View
                style={{
                  backgroundColor: i18n.language === "en" ? brandColors.primary : "transparent",
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 14,
                  overflow: "hidden",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <Text style={{ color: i18n.language === "en" ? "#FFFFFF" : "#64748B", fontSize: typography.sizes.xs, fontWeight: "800" }}>EN</Text>
              </View>
              <View
                style={{
                  backgroundColor: i18n.language === "ur" ? brandColors.primary : "transparent",
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 14,
                  overflow: "hidden",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <Text style={{ color: i18n.language === "ur" ? "#FFFFFF" : "#64748B", fontSize: typography.sizes.xs, fontWeight: "800" }}>UR</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={toggleTheme}
              style={[
                styles.headerButton,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Ionicons
                name={mode === "dark" ? "sunny-outline" : "moon-outline"}
                size={16}
                color={colors.text}
              />
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ paddingHorizontal: spacing.base }}>
          <SyncStatusBanner />
        </View>

        {/* Mobile menu dropdown */}
        {!isWide && mobileMenuOpen ? (
          <View
            style={[
              styles.mobileMenuDrawer,
              {
                top: 56 + statusBarHeight,
                backgroundColor: colors.card,
                borderColor: colors.border,
                paddingBottom: insets.bottom + 16,
              },
            ]}
          >
            {renderNavList()}

            {/* Mobile Sidebar Footer (Bottom Left Logout) */}
            <View
              style={[
                styles.mobileDrawerFooter,
                { borderTopColor: colors.border },
              ]}
            >
              <View style={{ marginBottom: 10 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    color: colors.text,
                    fontSize: typography.sizes.sm,
                    fontWeight: typography.weights.bold,
                  }}
                >
                  {user?.name || "Farm Owner"}
                </Text>
                <Text
                  style={{
                    color: colors.textMuted,
                    fontSize: typography.sizes.xs,
                  }}
                >
                  Administrator
                </Text>
              </View>

              <TouchableOpacity
                onPress={async () => {
                  setMobileMenuOpen(false);
                  await logout();
                  router.replace("/login");
                }}
                activeOpacity={0.7}
                style={[
                  styles.mobileLogoutBtn,
                  {
                    backgroundColor: colors.dangerBg,
                    borderColor: colors.danger,
                    alignSelf: "flex-start",
                  },
                ]}
              >
                <Ionicons
                  name="log-out-outline"
                  size={18}
                  color={colors.danger}
                  style={{ marginRight: 8 }}
                />
                <Text
                  style={{
                    color: colors.danger,
                    fontSize: typography.sizes.sm,
                    fontWeight: typography.weights.bold,
                  }}
                >
                  {i18n.language === "ur" ? "Bahir Niklein" : "Logout"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* Active Page Content */}
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <Slot />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    flexDirection: "row",
  },
  sidebar: {
    width: 250,
    borderRightWidth: 1,
    paddingTop: 16,
    paddingHorizontal: 12,
  },
  brandHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
    paddingHorizontal: 6,
  },
  logoIconBg: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  brandTitle: {},
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 2,
    borderLeftWidth: 3,
  },
  navLabel: {},
  sidebarFooter: {
    borderTopWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 6,
  },
  mainContent: {
    flex: 1,
  },
  topNavbar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  navTitle: {},
  topActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  headerButton: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginLeft: 8,
  },
  mobileMenuDrawer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    borderBottomWidth: 1,
    padding: 16,
  },
  mobileDrawerFooter: {
    borderTopWidth: 1,
    paddingTop: 14,
    marginTop: 8,
  },
  mobileLogoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
});
