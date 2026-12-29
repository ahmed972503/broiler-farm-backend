import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { useTheme } from "../../src/theme";
import { Card, Badge, StatCard, Button, Input, LoadingScreen, FormModal } from "../../src/components/ui";
import {
  apiFetch,
  getCachedApiData,
  invalidateApiCache,
  subscribeToApiCache,
  beginPullRefresh,
} from "../../src/api/client";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import {
  getFeedBrands,
  saveFeedBrands,
  FeedBrandItem,
  DEFAULT_FEED_BRANDS,
} from "../../src/services/feedBrandService";
import {
  getFarmSuppliers,
  saveFarmSuppliers,
  getFarmBreeds,
  saveFarmBreeds,
  SupplierItem,
  BreedItem,
  DEFAULT_SUPPLIERS,
  DEFAULT_BREEDS,
} from "../../src/services/farmCatalogService";

export default function AdminDashboardScreen() {
  const { colors, spacing, typography, borderRadius } = useTheme();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);
  const { width } = useWindowDimensions();

  const isWide = width >= 1024;
  const isTablet = width >= 768 && width < 1024;
  const isMobile = width < 768;
  const isSmallMobile = width < 380;

  const cachedDashboard = getCachedApiData("/api/dashboard");
  const [dashboardData, setDashboardData] = useState<any>(cachedDashboard);
  const [loading, setLoading] = useState(!cachedDashboard);
  const [refreshing, setRefreshing] = useState(false);

  // Feed Brands State (Admin can manage which brands are used on the farm)
  const [feedBrands, setFeedBrands] = useState<FeedBrandItem[]>(DEFAULT_FEED_BRANDS);
  const [showAddBrand, setShowAddBrand] = useState(false);
  const [newBrandName, setNewBrandName] = useState("");
  const [newBrandCategory, setNewBrandCategory] = useState<string>("Grower");
  // Settings toggle: hide/unhide Feed Brands Management section (default visible)
  const [showFeedBrandManagement, setShowFeedBrandManagement] = useState(
    getCachedApiData("/api/settings")?.showFeedBrandManagement ?? true,
  );
  // Settings toggle: hide/unhide Hatcheries & Breeds Catalog section (default visible)
  const [showHatcheriesBreedsCatalog, setShowHatcheriesBreedsCatalog] = useState(
    getCachedApiData("/api/settings")?.showHatcheriesBreedsCatalog ?? true,
  );

  // Suppliers & Breeds State (Admin manages suppliers and breeds for the farm)
  const [suppliers, setSuppliers] = useState<SupplierItem[]>(DEFAULT_SUPPLIERS);
  const [breeds, setBreeds] = useState<BreedItem[]>(DEFAULT_BREEDS);
  const [activeCatalogTab, setActiveCatalogTab] = useState<"suppliers" | "breeds">("suppliers");

  // Add Supplier form
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [newSupplierType, setNewSupplierType] = useState<"Hatchery" | "Feed Mill" | "Medicine" | "General">("Hatchery");
  const [newSupplierPhone, setNewSupplierPhone] = useState("");

  // Add Breed form
  const [showAddBreed, setShowAddBreed] = useState(false);
  const [newBreedName, setNewBreedName] = useState("");
  const [newBreedDays, setNewBreedDays] = useState("42");
  const [newBreedDesc, setNewBreedDesc] = useState("");

  const loadFeedBrands = async () => {
    const brands = await getFeedBrands();
    setFeedBrands(brands);
  };

  const loadFarmCatalog = async () => {
    const loadedSuppliers = await getFarmSuppliers();
    setSuppliers(loadedSuppliers);
    const loadedBreeds = await getFarmBreeds();
    setBreeds(loadedBreeds);
  };

  const loadDashboard = async (forceFresh = false) => {
    try {
      if (forceFresh) invalidateApiCache("/api/dashboard");
      // forceRefresh bypasses the fresh copy and goes to server;
      // offline it falls back to the stale copy + banner. (skipCache
      // previously broke that fallback on pull-refresh.)
      const res = await apiFetch("/api/dashboard", {
        forceRefresh: forceFresh,
      });
      if (res.success && res.data) {
        setDashboardData(res.data);
      }
    } catch (err) {
      console.warn("Dashboard fetch error", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadSettingsVisibility = async () => {
    try {
      const res = await apiFetch("/api/settings");
      if (res.success && res.data?.showFeedBrandManagement !== undefined) {
        setShowFeedBrandManagement(res.data.showFeedBrandManagement);
      }
      if (res.success && res.data?.showHatcheriesBreedsCatalog !== undefined) {
        setShowHatcheriesBreedsCatalog(res.data.showHatcheriesBreedsCatalog);
      }
    } catch {}
  };

  useEffect(() => {
    // Cache-first on visit (3-min TTL); pull-refresh forces server.
    // Empty dashboard payloads are never served from cache, so a
    // stale Rs 0 / no-sheds state still re-fetches on mount.
    loadDashboard(false);
    loadFeedBrands();
    loadSettingsVisibility();
    const unsubSettings = subscribeToApiCache("/api/settings", (data) => {
      if (data?.showFeedBrandManagement !== undefined) {
        setShowFeedBrandManagement(data.showFeedBrandManagement);
      }
      if (data?.showHatcheriesBreedsCatalog !== undefined) {
        setShowHatcheriesBreedsCatalog(data.showHatcheriesBreedsCatalog);
      }
    });
    loadFarmCatalog();
    const unsub = subscribeToApiCache("/api/dashboard", (data) => {
      if (data) setDashboardData(data);
    });
    return () => { unsub(); unsubSettings(); };
  }, []);

  const handleAddBrand = async () => {
    const trimmed = newBrandName.trim();
    if (!trimmed) return;
    const newBrand: FeedBrandItem = {
      id: `brand-${Date.now()}`,
      name: trimmed,
      category: newBrandCategory,
    };
    const updated = [newBrand, ...feedBrands];
    setFeedBrands(updated);
    await saveFeedBrands(updated);
    setNewBrandName("");
    setShowAddBrand(false);
  };

  const handleDeleteBrand = async (brandId: string) => {
    const updated = feedBrands.filter((b) => b.id !== brandId);
    setFeedBrands(updated);
    await saveFeedBrands(updated);
  };

  const handleAddSupplier = async () => {
    const trimmed = newSupplierName.trim();
    if (!trimmed) return;
    const newSup: SupplierItem = {
      id: `sup-${Date.now()}`,
      name: trimmed,
      type: newSupplierType,
      phone: newSupplierPhone.trim() || undefined,
    };
    const updated = [newSup, ...suppliers];
    setSuppliers(updated);
    await saveFarmSuppliers(updated);
    setNewSupplierName("");
    setNewSupplierPhone("");
    setShowAddSupplier(false);
  };

  const handleDeleteSupplier = async (supId: string) => {
    const updated = suppliers.filter((s) => s.id !== supId);
    setSuppliers(updated);
    await saveFarmSuppliers(updated);
  };

  const handleAddBreed = async () => {
    const trimmed = newBreedName.trim();
    if (!trimmed) return;
    const newBr: BreedItem = {
      id: `br-${Date.now()}`,
      name: trimmed,
      standardGrowthDays: parseInt(newBreedDays, 10) || 42,
      description: newBreedDesc.trim() || undefined,
    };
    const updated = [newBr, ...breeds];
    setBreeds(updated);
    await saveFarmBreeds(updated);
    setNewBreedName("");
    setNewBreedDesc("");
    setShowAddBreed(false);
  };

  const handleDeleteBreed = async (breedId: string) => {
    const updated = breeds.filter((b) => b.id !== breedId);
    setBreeds(updated);
    await saveFarmBreeds(updated);
  };

  const handleResolveAlert = async (alertId: string) => {
    try {
      const res = await apiFetch(`/api/alerts/${alertId}/resolve`, {
        method: "POST",
      });
      if (res.success) {
        loadDashboard();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const sheds = dashboardData?.sheds || [];
  const alerts = dashboardData?.alerts?.list || [];
  // Normalize aliases — older cache / clients used different key names
  const rawFin = dashboardData?.financials || {};
  const financials = {
    totalSalesRevenue: Number(
      rawFin.totalSalesRevenue ?? rawFin.totalRevenue ?? rawFin.revenue ?? 0,
    ),
    totalExpenses: Number(
      rawFin.totalExpenses ?? rawFin.expenses ?? rawFin.totalExpense ?? 0,
    ),
    netFarmProfit: Number(
      rawFin.netFarmProfit ?? rawFin.netProfit ?? rawFin.profit ?? 0,
    ),
    outstandingReceivables: Number(
      rawFin.outstandingReceivables ??
        rawFin.receivables ??
        rawFin.outstanding ??
        0,
    ),
    totalCashReceived: Number(
      rawFin.totalCashReceived ?? rawFin.cashReceived ?? 0,
    ),
    feedSupplierPayable: Number(rawFin.feedSupplierPayable ?? 0),
  };
  const feedStocks = Array.isArray(dashboardData?.feedStocks)
    ? dashboardData.feedStocks
    : [];
  const shedFeedStocks = Array.isArray(dashboardData?.shedFeedStocks)
    ? dashboardData.shedFeedStocks
    : [];

  if (loading && !dashboardData) {
    return (
      <LoadingScreen
        message={tx("Loading Dashboard KPIs & Farm Data...", "Farm Dashboard Ka Data Load Ho Raha Hai...")}
        subMessage={tx("Fetching sheds, live birds, feed and financials", "Sheds, zinda choozay, feed aur maalyat ka record...")}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        {
          padding: spacing.base,
          maxWidth: 1200,
          alignSelf: "center",
          width: "100%",
        },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            beginPullRefresh(); // pull = server-fresh, bypass 3-min cache
            loadDashboard(true);
            loadFeedBrands();
            loadFarmCatalog();
            loadSettingsVisibility();
          }}
          colors={[colors.primary]}
        />
      }
    >
      {/* Dashboard Top Header & Quick Actions */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Text
            style={[
              styles.heading,
              {
                color: colors.text,
                fontSize: typography.sizes.xxl,
                fontWeight: typography.weights.heavy,
              },
            ]}
          >
            {t("nav.dashboard")}
          </Text>

        </View>

        <View style={[styles.topActionButtons, { width: isMobile ? "100%" : "auto" }]}>
          {/* TEMPORARILY COMMENTED OUT 2026-12-29: + New Batch and
              + Record Sale dashboard buttons (owner request). Restore
              by uncommenting; handlers/routes unchanged.
          <Button
            title="+ New Batch"
            size="sm"
            onPress={() => router.push("/(admin)/batches/create" as any)}
            style={{ flex: isMobile ? 1 : undefined }}
          />
          <Button
            title="+ Record Sale"
            variant="secondary"
            size="sm"
            onPress={() => router.push("/(admin)/sales" as any)}
            style={{ flex: isMobile ? 1 : undefined }}
          /> */}
          {/* TEMPORARILY COMMENTED OUT 2026-12-28: Reports & Export
              page disabled for now (owner request). Restore by
              uncommenting this button together with the nav item in
              (admin)/_layout.tsx and reports/index.tsx.
          <Button
            title="Reports"
            variant="outline"
            size="sm"
            onPress={() => router.push("/(admin)/reports" as any)}
            style={{ flex: isMobile ? 1 : undefined }}
          /> */}
        </View>
      </View>

      {/* Financial Overview Cards */}
      <View style={[styles.gridRow, { marginTop: spacing.md }]}>
        <View style={{ width: isWide ? "25%" : isSmallMobile ? "100%" : "50%", padding: 4 }}>
          <StatCard
            title={t("dashboard.totalRevenue")}
            value={`Rs. ${(financials.totalSalesRevenue || 0).toLocaleString()}`}
            subtitle="Sales invoiced"
            badgeLabel="Sales"
            badgeVariant="success"
            onPress={() => router.push("/(admin)/sales" as any)}
          />
        </View>
        <View style={{ width: isWide ? "25%" : isSmallMobile ? "100%" : "50%", padding: 4 }}>
          <StatCard
            title={t("dashboard.totalExpenses")}
            value={`Rs. ${(financials.totalExpenses || 0).toLocaleString()}`}
            subtitle="Flocks & farm overhead"
            badgeLabel="Expenses"
            badgeVariant="warning"
            onPress={() => router.push("/(admin)/expenses" as any)}
          />
        </View>
        <View style={{ width: isWide ? "25%" : isSmallMobile ? "100%" : "50%", padding: 4 }}>
          <StatCard
            title={t("dashboard.netProfit")}
            value={`Rs. ${(financials.netFarmProfit || 0).toLocaleString()}`}
            subtitle="All-time net margin"
            badgeLabel={financials.netFarmProfit >= 0 ? "Profit" : "Loss"}
            badgeVariant={financials.netFarmProfit >= 0 ? "success" : "danger"}
            onPress={() => router.push("/(admin)/sheets/flock-pnl" as any)}
          />
        </View>
        <View style={{ width: isWide ? "25%" : isSmallMobile ? "100%" : "50%", padding: 4 }}>
          <StatCard
            title={tx("Feed Supplier Payable", "Feed Supplier Ko Dena")}
            value={`Rs. ${(financials.feedSupplierPayable || 0).toLocaleString()}`}
            subtitle={tx("Unpaid feed balance (already in expenses)", "Baqi feed raqam (kharchay mein pehle se shamil)")}
            badgeLabel="Payable"
            badgeVariant="warning"
            onPress={() => router.push("/(admin)/feed" as any)}
          />
        </View>
        <View style={{ width: isWide ? "25%" : isSmallMobile ? "100%" : "50%", padding: 4 }}>
          <StatCard
            title={t("dashboard.receivables")}
            value={`Rs. ${(financials.outstandingReceivables || 0).toLocaleString()}`}
            subtitle="Unpaid buyer balance"
            badgeLabel="Receivables"
            badgeVariant="danger"
            onPress={() => router.push("/(admin)/sheets/buyer-khata" as any)}
          />
        </View>
      </View>

      {/* TEMPORARILY COMMENTED OUT 2026-12-27 (owner: "alerts walay
          page ko hi comment out kar do"). Dashboard Active Farm Alerts
          section hidden with the Alerts page; backend alert generation,
          data and notifications untouched. Restore: remove this JSX
          comment wrapper (and re-wrap the "Critical Alerts Banner
          Section" line below in a JSX comment), uncomment the Alerts
          nav item and restore alerts/index.tsx.
      Critical Alerts Banner Section
      {alerts.length > 0 ? (
        <View style={{ marginTop: spacing.md }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginBottom: 4,
            }}
          >
            <Ionicons
              name="warning-outline"
              size={18}
              color={colors.danger}
              style={{ marginRight: 6 }}
            />
            <Text
              style={[
                styles.sectionTitle,
                {
                  color: colors.danger,
                  fontSize: typography.sizes.md,
                  fontWeight: typography.weights.bold,
                },
              ]}
            >
              Active Farm Alerts ({alerts.length})
            </Text>
          </View>

          {alerts.map((al: any) => (
            <Card
              key={al._id}
              style={{
                borderColor:
                  al.severity === "critical" ? colors.danger : colors.warning,
                marginVertical: 4,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <View style={{ flex: 1, minWidth: 180 }}>
                  <Text
                    style={{
                      color:
                        al.severity === "critical"
                          ? colors.danger
                          : colors.warning,
                      fontWeight: "700",
                      fontSize: 14,
                    }}
                  >
                    {al.title}
                  </Text>
                  <Text
                    style={{
                      color: colors.textSecondary,
                      fontSize: 12,
                      marginTop: 2,
                    }}
                  >
                    {al.message}
                  </Text>
                </View>

                <Button
                  title="Resolve"
                  variant="outline"
                  size="sm"
                  onPress={() => handleResolveAlert(al._id)}
                  style={{ alignSelf: "center" }}
                />
              </View>
            </Card>
          ))}
        </View>
      ) : null}
      */}

      {/* Live Cards for all 5 Sheds */}
      <Text
        style={[
          styles.sectionTitle,
          {
            color: colors.text,
            fontSize: typography.sizes.lg,
            fontWeight: typography.weights.bold,
            marginTop: spacing.lg,
          },
        ]}
      >
        {sheds.length} Sheds Flock Status
      </Text>

      <View style={styles.shedsGrid}>
        {sheds.map((shed: any) => {
          const batch = shed.currentBatch;
          return (
            <View
              key={shed.shedId}
              style={[
                styles.shedCol,
                isWide
                  ? styles.colWide
                  : isTablet
                    ? styles.colTablet
                    : styles.colMobile,
              ]}
            >
              <Card
                elevated
                style={{
                  borderColor: batch?.missingEntryWarning
                    ? colors.warning
                    : colors.border,
                }}
              >
                {/* Shed Header */}
                <View style={styles.shedHeader}>
                  <View>
                    <Text
                      style={{
                        color: colors.text,
                        fontSize: typography.sizes.md,
                        fontWeight: typography.weights.bold,
                      }}
                    >
                      {shed.shedName}
                    </Text>
                    <Text
                      style={{
                        color: colors.textMuted,
                        fontSize: typography.sizes.xs,
                      }}
                    >
                      Worker: {shed.workerName}
                    </Text>
                  </View>

                  <Badge
                    label={shed.status.toUpperCase()}
                    variant={
                      shed.status === "active"
                        ? "success"
                        : shed.status === "cleaning"
                          ? "warning"
                          : "neutral"
                    }
                    size="sm"
                  />
                </View>

                {batch ? (
                  <View style={{ marginTop: 10 }}>
                    <View style={styles.badgeRow}>
                      <Badge
                        label={`Day ${batch.ageInDays}`}
                        variant="info"
                        size="sm"
                      />
                      {batch.missingEntryWarning ? (
                        <Badge
                          label="MISSING TODAY"
                          variant="warning"
                          size="sm"
                        />
                      ) : (
                        <Badge
                          label="TODAY LOGGED"
                          variant="success"
                          size="sm"
                        />
                      )}
                    </View>

                    <Text
                      style={{
                        color: colors.textSecondary,
                        fontSize: typography.sizes.xs,
                        marginTop: 6,
                      }}
                    >
                      Flock:{" "}
                      <Text style={{ fontWeight: "700", color: colors.text }}>
                        {batch.batchNumber}
                      </Text>
                    </Text>

                    <View
                      style={[
                        styles.shedMetricsGrid,
                        {
                          backgroundColor: colors.surface,
                          borderRadius: borderRadius.md,
                          padding: 8,
                          marginTop: 8,
                        },
                      ]}
                    >
                      <View style={styles.metricCell}>
                        <Text
                          style={{
                            color: colors.text,
                            fontWeight: "700",
                            fontSize: 15,
                          }}
                        >
                          {batch.birdsRemaining?.toLocaleString()}{batch.salesExceedPlaced ? ` Sold ${(batch.totalBirdsSold??0).toLocaleString()} > placed!` : ""}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 10 }}>
                          Birds
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text
                          style={{
                            color: colors.danger,
                            fontWeight: "700",
                            fontSize: 15,
                          }}
                        >
                          {(batch.cumulativeMortality ?? 0).toLocaleString()}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 10 }}>
                          Mortality
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text
                          style={{
                            color: colors.primary,
                            fontWeight: "700",
                            fontSize: 15,
                          }}
                        >
                          {batch.feedConsumedTodayBags || 0} bags
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 10 }}>
                          Feed Today
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text
                          style={{
                            color: colors.secondary,
                            fontWeight: "700",
                            fontSize: 15,
                          }}
                        >
                          {batch.fcrEstimate || "-"}
                        </Text>
                        <Text style={{ color: colors.textMuted, fontSize: 10 }}>
                          Est. FCR
                        </Text>
                      </View>
                    </View>

                    <Button
                      title="View Shed Details"
                      variant="outline"
                      size="sm"
                      onPress={() =>
                        router.push(`/(admin)/sheds/${shed.shedId}` as any)
                      }
                      style={{ marginTop: 10 }}
                    />
                  </View>
                ) : (
                  <View style={{ paddingVertical: 20, alignItems: "center" }}>
                    <Text
                      style={{
                        color: colors.textMuted,
                        fontSize: 13,
                        marginBottom: 8,
                      }}
                    >
                      No active flock currently placed
                    </Text>
                    <Button
                      title="Place New Flock"
                      size="sm"
                      onPress={() =>
                        router.push(
                          `/(admin)/batches/create?shedId=${shed.shedId}` as any
                        )
                      }
                    />
                  </View>
                )}
              </Card>
            </View>
          );
        })}
      </View>

      {/* Feed Stock Status Cards */}
      <Text
        style={[
          styles.sectionTitle,
          {
            color: colors.text,
            fontSize: typography.sizes.lg,
            fontWeight: typography.weights.bold,
            marginTop: spacing.lg,
          },
        ]}
      >
        Feed Stock Status
      </Text>

      <View style={styles.gridRow}>
        {feedStocks.map((stock: any) => {
          const isLow = stock.currentBags <= stock.reorderThresholdBags;
          return (
            <View
              key={stock.feedType}
              style={{
                width: isWide ? "33.333%" : isTablet ? "50%" : "100%",
                padding: 4,
              }}
            >
              <Card
                elevated
                style={{
                  borderColor: isLow ? colors.danger : colors.border,
                  flex: 1,
                  justifyContent: "space-between",
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      color: colors.text,
                      fontWeight: "700",
                      textTransform: "capitalize",
                    }}
                  >
                    {stock.feedType}
                  </Text>
                  <Badge
                    label={isLow ? "LOW STOCK" : "OK"}
                    variant={isLow ? "danger" : "success"}
                    size="sm"
                  />
                </View>
                <Text
                  style={{
                    color: isLow ? colors.danger : colors.primary,
                    fontSize: 24,
                    fontWeight: "800",
                    marginVertical: 4,
                  }}
                >
                  {stock.currentBags} bags
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                  Threshold:{" "}
                  {stock.reorderThresholdBags} bags
                </Text>
              </Card>
            </View>
          );
        })}
      </View>

      {/* Shed-wise feed breakdown line commented out at owner request 2026-12-29, restore by uncommenting.
      {shedFeedStocks.length > 0 && (
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
          {shedFeedStocks
            .map((x: any) => `${x.shedName}: ${x.remainingBags} bags`)
            .join("  •  ")}
        </Text>
      )} */}

      {/* ========================================================================= */}
      {/* FARM FEED BRANDS MANAGEMENT (ADMIN CONFIGURES BRANDS FOR WORKERS) */}
      {/* ========================================================================= */}
      {showFeedBrandManagement && (
      <View style={{ marginTop: spacing.xl, marginBottom: spacing.md }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
          <View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="nutrition" size={20} color={colors.primary} />
              <Text style={[styles.sectionTitle, { color: colors.text, fontSize: typography.sizes.lg, fontWeight: typography.weights.bold, marginBottom: 0 }]}>
                Feed Brands Management ({feedBrands.length})
              </Text>
            </View>

          </View>
          <Button
            title="+ Add Feed Brand"
            variant="primary"
            size="sm"
            onPress={() => setShowAddBrand(true)}
          />
        </View>

        <FormModal
          visible={showAddBrand}
          title={tx("Add New Feed Brand", "Naya Feed Brand Shamil Karein")}
          onClose={() => setShowAddBrand(false)}
        >
            <View style={{ flexDirection: isMobile ? "column" : "row", gap: 16, alignItems: isMobile ? "stretch" : "flex-start" }}>
              <View style={{ flex: 1.6 }}>
                <Input
                  label={tx("Brand Name & Variant", "Brand Ka Naam Aur Variant")}
                  value={newBrandName}
                  onChangeText={setNewBrandName}
                  containerStyle={{ marginBottom: 0 }}
                />
              </View>
              <View style={{ flex: 1.2 }}>
                <Text style={{ fontSize: 12, fontWeight: "600", color: colors.textSecondary, marginBottom: 8 }}>
                  {tx("Category / Stage", "Category / Stage")}
                </Text>
                <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  {(["Starter", "Grower", "Finisher", "All"] as const).map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      onPress={() => setNewBrandCategory(cat)}
                      style={{
                        paddingVertical: 7,
                        paddingHorizontal: 12,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: newBrandCategory === cat ? colors.primary : colors.border,
                        backgroundColor: newBrandCategory === cat ? colors.primary : colors.card,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "600", color: newBrandCategory === cat ? "#FFFFFF" : colors.text }}>
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>

            {/* Centered Save Button Below */}
            <View style={{ alignItems: "center", justifyContent: "center", marginTop: 16, paddingTop: 4 }}>
              <Button
                title={tx("Save Brand", "Brand Mehfooz Karein")}
                size="md"
                onPress={handleAddBrand}
                style={{ minWidth: 200 }}
              />
            </View>
        </FormModal>

        <View style={styles.gridRow}>
          {feedBrands.map((b) => (
            <View key={b.id} style={{ width: isWide ? "33.333%" : isTablet ? "50%" : "100%", padding: 4 }}>
              <Card style={{ padding: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderColor: colors.border }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: colors.border }}>
                    <Ionicons name="bag" size={16} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: colors.text, fontWeight: "700", fontSize: 13 }} numberOfLines={1}>
                      {b.name}
                    </Text>
                    <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                      {b.category || "General"}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => handleDeleteBrand(b.id)}
                  style={{ padding: 6, borderRadius: 6, backgroundColor: colors.surface }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.danger} />
                </TouchableOpacity>
              </Card>
            </View>
          ))}
        </View>
      </View>
      )}

      {/* ========================================================================= */}
      {/* FARM CATALOG: HATCHERIES / SUPPLIERS & BROILER BREEDS MANAGEMENT */}
      {/* ========================================================================= */}
      {showHatcheriesBreedsCatalog && (
      <View style={{ marginTop: spacing.xl, marginBottom: spacing.xl }}>
        {/* Section Header */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
          <View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="git-network-outline" size={22} color={colors.primary} />
              <Text style={[styles.sectionTitle, { color: colors.text, fontSize: typography.sizes.lg, fontWeight: typography.weights.bold, marginBottom: 0 }]}>
                Hatcheries & Breeds Catalog
              </Text>
            </View>
          </View>
        </View>

        {/* Catalog Tab Toggle */}
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
          <TouchableOpacity
            onPress={() => setActiveCatalogTab("suppliers")}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              paddingVertical: 8,
              paddingHorizontal: 16,
              borderRadius: borderRadius.md,
              backgroundColor: activeCatalogTab === "suppliers" ? colors.primary : colors.surface,
              borderWidth: 1,
              borderColor: activeCatalogTab === "suppliers" ? colors.primary : colors.border,
            }}
          >
            <Ionicons
              name="business"
              size={16}
              color={activeCatalogTab === "suppliers" ? "#FFFFFF" : colors.text}
            />
            <Text
              style={{
                fontSize: 13,
                fontWeight: "700",
                color: activeCatalogTab === "suppliers" ? "#FFFFFF" : colors.text,
              }}
            >
              Hatcheries & Suppliers ({suppliers.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveCatalogTab("breeds")}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              paddingVertical: 8,
              paddingHorizontal: 16,
              borderRadius: borderRadius.md,
              backgroundColor: activeCatalogTab === "breeds" ? colors.primary : colors.surface,
              borderWidth: 1,
              borderColor: activeCatalogTab === "breeds" ? colors.primary : colors.border,
            }}
          >
            <Ionicons
              name="egg"
              size={16}
              color={activeCatalogTab === "breeds" ? "#FFFFFF" : colors.text}
            />
            <Text
              style={{
                fontSize: 13,
                fontWeight: "700",
                color: activeCatalogTab === "breeds" ? "#FFFFFF" : colors.text,
              }}
            >
              Broiler Breeds ({breeds.length})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Tab 1: SUPPLIERS CONTENT */}
        {activeCatalogTab === "suppliers" && (
          <View>
            <View style={{ flexDirection: "row", justifyContent: "flex-end", marginBottom: 10 }}>
              <Button
                title="+ Add Hatchery / Supplier"
                variant="primary"
                size="sm"
                onPress={() => setShowAddSupplier(true)}
              />
            </View>

            <FormModal
              visible={showAddSupplier}
              title={tx("Add Hatchery or Supplier", "Hatchery Ya Supplier Shamil Karein")}
              onClose={() => setShowAddSupplier(false)}
            >
                <View style={{ flexDirection: isMobile ? "column" : "row", gap: 14, alignItems: isMobile ? "stretch" : "flex-start" }}>
                  <View style={{ flex: 1.3 }}>
                    <Input
                      label={tx("Hatchery / Supplier Name", "Hatchery / Supplier Ka Naam")}
                      placeholder="e.g. Jadeed Chicks, Big Bird Hatchery"
                      value={newSupplierName}
                      onChangeText={setNewSupplierName}
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input
                      label={tx("Contact Phone (Optional)", "Rabta Phone (Ikhtiyari)")}
                      value={newSupplierPhone}
                      onChangeText={setNewSupplierPhone}
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                  <View style={{ flex: 1.2 }}>
                    <Text style={{ fontSize: 12, fontWeight: "600", color: colors.textSecondary, marginBottom: 8 }}>
                      {tx("Type", "Qisam")}
                    </Text>
                    <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                      {(["Hatchery", "Feed Mill", "Medicine", "General"] as const).map((t) => (
                        <TouchableOpacity
                          key={t}
                          onPress={() => setNewSupplierType(t)}
                          style={{
                            paddingVertical: 7,
                            paddingHorizontal: 10,
                            borderRadius: 6,
                            borderWidth: 1,
                            borderColor: newSupplierType === t ? colors.primary : colors.border,
                            backgroundColor: newSupplierType === t ? colors.primary : colors.card,
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: "600", color: newSupplierType === t ? "#FFFFFF" : colors.text }}>
                            {t}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>

                {/* Centered Save Button Below */}
                <View style={{ alignItems: "center", justifyContent: "center", marginTop: 16, paddingTop: 4 }}>
                  <Button
                    title={tx("Save Supplier", "Supplier Mehfooz Karein")}
                    size="md"
                    onPress={handleAddSupplier}
                    style={{ minWidth: 200 }}
                  />
                </View>
            </FormModal>

            <View style={styles.gridRow}>
              {suppliers.map((sup) => (
                <View key={sup.id} style={{ width: isWide ? "33.333%" : isTablet ? "50%" : "100%", padding: 4 }}>
                  <Card style={{ padding: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderColor: colors.border }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: colors.border }}>
                        <Ionicons name="business" size={16} color={colors.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ color: colors.text, fontWeight: "700", fontSize: 13 }} numberOfLines={1}>
                          {sup.name}
                        </Text>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                          <Text style={{ color: colors.primary, fontSize: 11, fontWeight: "600" }}>
                            {sup.type || "Hatchery"}
                          </Text>
                          {sup.phone ? (
                            <Text style={{ color: colors.textSecondary, fontSize: 11 }} numberOfLines={1}>
                              • {sup.phone}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleDeleteSupplier(sup.id)}
                      style={{ padding: 6, borderRadius: 6, backgroundColor: colors.surface }}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.danger} />
                    </TouchableOpacity>
                  </Card>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Tab 2: BREEDS CONTENT */}
        {activeCatalogTab === "breeds" && (
          <View>
            <View style={{ flexDirection: "row", justifyContent: "flex-end", marginBottom: 10 }}>
              <Button
                title="+ Add Broiler Breed"
                variant="primary"
                size="sm"
                onPress={() => setShowAddBreed(true)}
              />
            </View>

            <FormModal
              visible={showAddBreed}
              title={tx("Add Broiler Breed", "Broiler Breed Shamil Karein")}
              onClose={() => setShowAddBreed(false)}
            >
                <View style={{ flexDirection: isMobile ? "column" : "row", gap: 14, alignItems: isMobile ? "stretch" : "flex-start" }}>
                  <View style={{ flex: 1.5 }}>
                    <Input
                      label={tx("Breed Name", "Breed Ka Naam")}
                      value={newBreedName}
                      onChangeText={setNewBreedName}
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input
                      label={tx("Std. Growth Days", "Standard Din")}
                      value={newBreedDays}
                      onChangeText={setNewBreedDays}
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                  <View style={{ flex: 2 }}>
                    <Input
                      label={tx("Characteristics / Notes", "Khasusiyat / Notes")}
                      placeholder="e.g. High breast yield, robust vitality"
                      value={newBreedDesc}
                      onChangeText={setNewBreedDesc}
                      containerStyle={{ marginBottom: 0 }}
                    />
                  </View>
                </View>

                {/* Centered Save Button Below */}
                <View style={{ alignItems: "center", justifyContent: "center", marginTop: 16, paddingTop: 4 }}>
                  <Button
                    title={tx("Save Breed", "Breed Mehfooz Karein")}
                    size="md"
                    onPress={handleAddBreed}
                    style={{ minWidth: 200 }}
                  />
                </View>
            </FormModal>

            <View style={styles.gridRow}>
              {breeds.map((br) => (
                <View key={br.id} style={{ width: isWide ? "33.333%" : isTablet ? "50%" : "100%", padding: 4 }}>
                  <Card style={{ padding: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderColor: colors.border }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
                      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: colors.border }}>
                        <Ionicons name="egg" size={16} color={colors.primary} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <Text style={{ color: colors.text, fontWeight: "700", fontSize: 13 }} numberOfLines={1}>
                            {br.name}
                          </Text>
                          {br.standardGrowthDays ? (
                            <View style={{ backgroundColor: `${colors.primary}20`, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 }}>
                              <Text style={{ color: colors.primary, fontSize: 10, fontWeight: "700" }}>
                                {br.standardGrowthDays}d Cycle
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={{ color: colors.textSecondary, fontSize: 11, marginTop: 2 }} numberOfLines={1}>
                          {br.description || "Broiler commercial meat breed"}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleDeleteBreed(br.id)}
                      style={{ padding: 6, borderRadius: 6, backgroundColor: colors.surface }}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.danger} />
                    </TouchableOpacity>
                  </Card>
                </View>
              ))}
            </View>
          </View>
        )}
      </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 60,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 8,
  },
  heading: {},
  topActionButtons: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  sectionTitle: {
    marginBottom: 8,
  },
  gridRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -4,
  },
  gridCol4: {
    width: "25%",
    minWidth: 160,
  },
  gridCol3: {
    width: "33.333%",
    minWidth: 200,
  },
  shedsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -6,
  },
  shedCol: {
    padding: 6,
  },
  colWide: {
    width: "33.333%",
  },
  colTablet: {
    width: "50%",
  },
  colMobile: {
    width: "100%",
  },
  shedHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  badgeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  shedMetricsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  metricCell: {
    alignItems: "center",
    flex: 1,
  },
});
