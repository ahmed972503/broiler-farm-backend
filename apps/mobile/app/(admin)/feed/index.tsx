import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  Alert,
  useWindowDimensions,
} from "react-native";
import { useTheme } from "../../../src/theme";
import {
  Card,
  Badge,
  Button,
  Input,
  StatCard,
  showToast,
  LoadingScreen,
} from "../../../src/components/ui";
import { apiFetch, getCachedApiData } from "../../../src/api/client";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";

export default function FeedManagementScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { width } = useWindowDimensions();
  const isMobile = width < 600;
  const isTablet = width >= 600 && width < 1024;
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const cachedStock = getCachedApiData("/api/feed/stock");
  const [stocks, setStocks] = useState<any[]>(cachedStock || []);
  const [reconciliation, setReconciliation] = useState<any>(
    getCachedApiData("/api/feed/reconciliation") || null,
  );
  const [sheds, setSheds] = useState<any[]>(getCachedApiData("/api/sheds") || []);
  const [purchases, setPurchases] = useState<any[]>(
    getCachedApiData("/api/feed/purchases") || [],
  );
  const [issues, setIssues] = useState<any[]>(
    getCachedApiData("/api/feed/issues") || [],
  );
  const [loading, setLoading] = useState(!cachedStock);
  const [refreshing, setRefreshing] = useState(false);

  // Purchase modal/form
  const [showPurchaseForm, setShowPurchaseForm] = useState(false);
  const [supplier, setSupplier] = useState("National Feeds Ltd");
  const [purchaseFeedType, setPurchaseFeedType] = useState<
    "starter" | "grower" | "finisher"
  >("grower");
  const [purchaseBags, setPurchaseBags] = useState("100");
  const [ratePerBag, setRatePerBag] = useState("4200");
  const [amountPaid, setAmountPaid] = useState("420000");
  const [submittingPurchase, setSubmittingPurchase] = useState(false);

  // Issue modal/form
  const [showIssueForm, setShowIssueForm] = useState(false);
  const [issueShedId, setIssueShedId] = useState("");
  const [issueFeedType, setIssueFeedType] = useState<
    "starter" | "grower" | "finisher"
  >("grower");
  const [issueBags, setIssueBags] = useState("10");
  const [submittingIssue, setSubmittingIssue] = useState(false);

  const loadData = async () => {
    try {
      const [stockRes, reconRes, shedRes, purchasesRes, issuesRes] =
        await Promise.all([
          apiFetch("/api/feed/stock"),
          apiFetch("/api/feed/reconciliation"),
          apiFetch("/api/sheds"),
          apiFetch("/api/feed/purchases"),
          apiFetch("/api/feed/issues"),
        ]);

      if (stockRes.success && Array.isArray(stockRes.data)) {
        setStocks(
          stockRes.data.map((s: any) => ({
            ...s,
            currentBags: Number(s.currentBags) || 0,
            currentKg: Number(s.currentKg) || 0,
            reorderThresholdBags: Number(s.reorderThresholdBags) || 20,
          })),
        );
      }
      if (reconRes.success && reconRes.data) setReconciliation(reconRes.data);
      if (shedRes.success && shedRes.data) {
        setSheds(shedRes.data);
        if (!issueShedId && shedRes.data.length > 0) {
          setIssueShedId(shedRes.data[0]._id || shedRes.data[0].id);
        }
      }
      if (purchasesRes.success && purchasesRes.data) {
        setPurchases(purchasesRes.data);
      }
      if (issuesRes.success && issuesRes.data) {
        setIssues(issuesRes.data);
      }
    } catch (err) {
      console.warn(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreatePurchase = async () => {
    const bags = parseInt(purchaseBags, 10);
    const rate = parseFloat(ratePerBag);
    const paid = parseFloat(amountPaid) || 0;
    const totalAmount = bags * rate;

    if (isNaN(bags) || bags <= 0) {
      showToast({
        type: "warning",
        title: tx("Invalid Bags", "Bags Ki Tadaad Ghalat Hai"),
        message: tx("Please enter a valid number of bags.", "Borian ki sahi tadaad darj karein."),
      });
      return;
    }

    if (isNaN(rate) || rate <= 0) {
      showToast({
        type: "warning",
        title: tx("Invalid Rate", "Rate Ghalat Hai"),
        message: tx("Please enter a valid rate per bag.", "Khorak ka rate sahi darj karein."),
      });
      return;
    }

    setSubmittingPurchase(true);
    try {
      const res = await apiFetch("/api/feed/purchases", {
        method: "POST",
        body: JSON.stringify({
          supplier: supplier.trim(),
          date: new Date().toISOString().split("T")[0],
          feedType: purchaseFeedType,
          bags,
          ratePerBag: rate,
          amountPaid: paid,
          paymentStatus:
            paid >= totalAmount ? "paid" : paid > 0 ? "partial" : "pending",
        }),
      });

      if (res.success) {
        showToast({
          type: "success",
          title: tx("Feed Purchase Recorded", "Khorak Ki Khareedari Darj Ho Gayi"),
          message: tx(
            `${bags} bags of ${purchaseFeedType} added to warehouse stock.`,
            `${bags} borian ${purchaseFeedType} feed stock mein shamil kar di gayin.`
          ),
        });
        Alert.alert(
          tx("Feed Purchase Recorded", "Khorak Ki Khareedari Darj Ho Gayi"),
          tx(
            `${bags} bags of ${purchaseFeedType} feed added to warehouse stock and expense logged.`,
            `${bags} borian ${purchaseFeedType} feed warehouse stock mein shamil ho gayi hain aur kharcha darj ho gya hai.`
          )
        );
        setShowPurchaseForm(false);
        loadData();
      } else {
        showToast({
          type: "error",
          title: tx("Purchase Error", "Khareedari Error"),
          message: res.error || tx("Failed to record purchase", "Purchase save nahi ho saki"),
        });
        Alert.alert("Error", res.error || "Failed to record purchase");
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      Alert.alert("Error", err.message);
    } finally {
      setSubmittingPurchase(false);
    }
  };

  const handleIssueFeed = async () => {
    const selectedShed = sheds.find(
      (s) => (s._id || s.id) === issueShedId
    );

    if (
      !selectedShed?.currentBatch?._id &&
      !selectedShed?.currentBatch?.id &&
      !selectedShed?.currentBatchId
    ) {
      showToast({
        type: "warning",
        title: tx("No Active Flock", "Koi Active Flock Nahi"),
        message: tx(
          "Selected shed has no active flock. Please place a flock first.",
          "Muntakhib shed mein koi active flock mojood nahi hai. Pehle flock place karein."
        ),
      });
      Alert.alert(
        tx("No Active Flock", "Koi Active Flock Nahi"),
        tx("Selected shed has no active flock.", "Muntakhib shed mein koi active flock nahi hai.")
      );
      return;
    }

    const currentTypeStock = stocks.find((s) => s.feedType === issueFeedType);
    const availableBags = currentTypeStock?.currentBags || 0;
    const requestedBags = parseFloat(issueBags) || 0;

    if (requestedBags <= 0 || isNaN(requestedBags)) {
      showToast({
        type: "warning",
        title: tx("Invalid Bags", "Bags Ki Tadaad"),
        message: tx("Please enter a valid number of bags to transfer.", "Borian ki sahi tadaad darj karein."),
      });
      return;
    }

    // STRICT STOCK RESTRICTION: Block issuance if warehouse does not have sufficient bags
    if (availableBags < requestedBags) {
      showToast({
        type: "error",
        title: tx("Insufficient Feed Stock", "Stock Mein Khorak Nahi Hai!"),
        message: tx(
          `Warehouse has only ${availableBags} bags of ${issueFeedType}. Please purchase feed delivery first.`,
          `Warehouse mein sirf ${availableBags} bags (${issueFeedType}) mojood hain. Pehle feed purchase karein phir shed ko transfer hogi.`
        ),
      });
      Alert.alert(
        tx("Insufficient Stock", "Khorak Ka Stock Kam Hai"),
        tx(
          `Warehouse currently only has ${availableBags} bags of ${issueFeedType} feed, but you are transferring ${requestedBags} bags.\n\nPlease record a feed purchase delivery first before dispatching feed to sheds.`,
          `Warehouse mein is waqt sirf ${availableBags} bags (${issueFeedType}) mojood hain jabke aap ${requestedBags} transfer kar rahe hain.\n\nPehle feed purchase delivery darj karein, phir feed transfer hogi.`
        )
      );
      return;
    }

    setSubmittingIssue(true);
    try {
      const res = await apiFetch("/api/feed/issues", {
        method: "POST",
        body: JSON.stringify({
          date: new Date().toISOString().split("T")[0],
          shedId: issueShedId,
          batchId:
            selectedShed.currentBatch?._id ||
            selectedShed.currentBatch?.id ||
            selectedShed.currentBatchId,
          feedType: issueFeedType,
          bags: requestedBags,
        }),
      });

      if (res.success) {
        showToast({
          type: "success",
          title: tx("Feed Dispatched!", "Khorak Shed Ko Transfer Ho Gayi!"),
          message: tx(
            `${requestedBags} bags dispatched to ${selectedShed.name}.`,
            `${requestedBags} borian ${selectedShed.name} ko bhej di gayin.`
          ),
        });
        Alert.alert(
          tx("Feed Dispatched", "Khorak Transfer Ho Gayi"),
          tx(
            `${requestedBags} bags of ${issueFeedType} feed transferred to ${selectedShed.name} and deducted from warehouse stock.`,
            `${requestedBags} borian (${issueFeedType}) ${selectedShed.name} ko transfer ho gayin aur warehouse stock se minus ho gayin.`
          )
        );
        setShowIssueForm(false);
        loadData();
      } else {
        showToast({
          type: "error",
          title: tx("Transfer Failed", "Feed Transfer Fail"),
          message: res.error || tx("Failed to issue feed", "Feed transfer nahi ho saki"),
        });
        Alert.alert("Error", res.error || "Failed to issue feed");
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      Alert.alert("Error", err.message);
    } finally {
      setSubmittingIssue(false);
    }
  };

  const currentAvailableForIssue =
    stocks.find((s) => s.feedType === issueFeedType)?.currentBags || 0;

  if (loading && stocks.length === 0) {
    return (
      <LoadingScreen
        message={tx("Loading Feed Inventory & Stock...", "Khorak Ka Stock Load Ho Raha Hai...")}
        subMessage={tx(
          "Calculating silo stock, consumption and reconciliation...",
          "Warehouse stock, deliveries aur khapat ka hisab..."
        )}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        {
          padding: spacing.base,
          maxWidth: 1000,
          alignSelf: "center",
          width: "100%",
        },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadData();
          }}
          colors={[colors.primary]}
        />
      }
    >
      {/* 1. Header Row */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Text
            style={{
              color: colors.text,
              fontSize: typography.sizes.xl,
              fontWeight: typography.weights.heavy,
            }}
          >
            {tx("Feed Management", "Khorak Ka Stock")}
          </Text>

        </View>

        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8,
            marginTop: 8,
            width: isMobile ? "100%" : "auto",
          }}
        >
          <Button
            title={tx("+ Purchase Delivery", "+ Khorak Khareedari")}
            size="sm"
            onPress={() => setShowPurchaseForm(!showPurchaseForm)}
            style={{ flex: isMobile ? 1 : undefined }}
          />
          <Button
            title={tx("Issue to Shed", "Shed Ko Feed Bhejein")}
            variant="secondary"
            size="sm"
            onPress={() => setShowIssueForm(!showIssueForm)}
            style={{ flex: isMobile ? 1 : undefined }}
          />
        </View>
      </View>

      {/* 2. Purchase Form (Delivery Form) */}
      {showPurchaseForm ? (
        <Card
          elevated
          style={{ borderColor: colors.primary, borderWidth: 1.5, marginVertical: 12 }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="cart-outline" size={20} color={colors.primary} />
              <Text
                style={{
                  color: colors.primary,
                  fontSize: typography.sizes.md,
                  fontWeight: typography.weights.bold,
                }}
              >
                {tx("Record Supplier Feed Delivery", "Khorak Ki Khareedari Darj Karein")}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setShowPurchaseForm(false)}>
              <Ionicons name="close-circle-outline" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <Input
            label={tx("Supplier / Mill Name", "Mill / Supplier Ka Naam")}
            value={supplier}
            onChangeText={setSupplier}
            placeholder="e.g. National Feeds Ltd"
          />

          {/* Feed Type Selector */}
          <Text
            style={{
              color: colors.text,
              fontSize: 13,
              fontWeight: "600",
              marginBottom: 6,
            }}
          >
            {tx("Feed Type:", "Khorak Ki Qisam:")}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            {(["starter", "grower", "finisher"] as const).map((type) => (
              <TouchableOpacity
                key={type}
                onPress={() => setPurchaseFeedType(type)}
                style={[
                  styles.chip,
                  {
                    backgroundColor:
                      purchaseFeedType === type ? colors.primary : colors.surface,
                    borderColor:
                      purchaseFeedType === type ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: purchaseFeedType === type ? colors.white : colors.text,
                    fontSize: 12,
                    fontWeight: "700",
                    textTransform: "uppercase",
                  }}
                >
                  {type}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Input
                label={tx("Bags Delivered", "Bags Ki Tadaad")}
                value={purchaseBags}
                onChangeText={setPurchaseBags}
                keyboardType="numeric"
                placeholder="100"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label={tx("Rate Per Bag (PKR)", "Rate Fi Bag (PKR)")}
                value={ratePerBag}
                onChangeText={setRatePerBag}
                keyboardType="decimal-pad"
                placeholder="4200"
              />
            </View>
          </View>

          <Input
            label={tx("Amount Paid (PKR)", "Ada Shuda Raqam (PKR)")}
            value={amountPaid}
            onChangeText={setAmountPaid}
            keyboardType="decimal-pad"
            placeholder="420000"
          />

          <View
            style={{
              backgroundColor: colors.surface,
              padding: 10,
              borderRadius: 8,
              marginBottom: 14,
              flexDirection: "row",
              justifyContent: "space-between",
            }}
          >
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
              {tx("Total Purchase Cost:", "Kul Khareedari Raqam:")}
            </Text>
            <Text style={{ color: colors.primary, fontSize: 14, fontWeight: "800" }}>
              PKR {((parseInt(purchaseBags, 10) || 0) * (parseFloat(ratePerBag) || 0)).toLocaleString()}
            </Text>
          </View>

          <Button
            title={tx("Save Delivery & Update Stock", "Khareedari Mahfooz Karein")}
            onPress={handleCreatePurchase}
            loading={submittingPurchase}
          />
        </Card>
      ) : null}

      {/* 3. Issue Form (Dispatch to Shed) */}
      {showIssueForm ? (
        <Card
          elevated
          style={{ borderColor: colors.secondary, borderWidth: 1.5, marginVertical: 12 }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="arrow-forward-circle-outline" size={20} color={colors.secondary} />
              <Text
                style={{
                  color: colors.secondary,
                  fontSize: typography.sizes.md,
                  fontWeight: typography.weights.bold,
                }}
              >
                {tx("Dispatch Feed to Shed", "Shed Ko Khorak Bhejein")}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setShowIssueForm(false)}>
              <Ionicons name="close-circle-outline" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Shed Selector */}
          <Text
            style={{
              color: colors.text,
              fontSize: 13,
              fontWeight: "600",
              marginBottom: 6,
            }}
          >
            {tx("Select Shed:", "Shed Muntakhib Karein:")}
          </Text>
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 12 }}
          >
            {sheds.map((s) => {
              const shedId = s._id || s.id;
              const isSelected = issueShedId === shedId;
              const hasActive = s.currentBatch || s.currentBatchId;
              return (
                <TouchableOpacity
                  key={shedId}
                  onPress={() => setIssueShedId(shedId)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: isSelected ? colors.secondary : colors.surface,
                      borderColor: isSelected ? colors.secondary : colors.border,
                      opacity: hasActive ? 1 : 0.6,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: isSelected ? colors.white : colors.text,
                      fontSize: 12,
                      fontWeight: "700",
                    }}
                  >
                    {s.name} {hasActive ? "" : tx("(No Flock)", "(Flock Nahi)")}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Feed Type Selector */}
          <Text
            style={{
              color: colors.text,
              fontSize: 13,
              fontWeight: "600",
              marginBottom: 6,
            }}
          >
            {tx("Feed Type to Dispatch:", "Bheji Janay Wali Feed:")}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            {(["starter", "grower", "finisher"] as const).map((type) => {
              const typeStock = stocks.find((st) => st.feedType === type)?.currentBags || 0;
              return (
                <TouchableOpacity
                  key={type}
                  onPress={() => setIssueFeedType(type)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor:
                        issueFeedType === type ? colors.secondary : colors.surface,
                      borderColor:
                        issueFeedType === type ? colors.secondary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: issueFeedType === type ? colors.white : colors.text,
                      fontSize: 12,
                      fontWeight: "700",
                      textTransform: "uppercase",
                    }}
                  >
                    {type} ({typeStock} bags)
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* LIVE STOCK BADGE / WARNING BANNER */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              padding: 10,
              borderRadius: 8,
              backgroundColor:
                currentAvailableForIssue >= (parseFloat(issueBags) || 0) &&
                  currentAvailableForIssue > 0
                  ? "#10B98115"
                  : "#EF444415",
              borderWidth: 1,
              borderColor:
                currentAvailableForIssue >= (parseFloat(issueBags) || 0) &&
                  currentAvailableForIssue > 0
                  ? "#10B98140"
                  : "#EF444440",
              marginBottom: 12,
            }}
          >
            <Ionicons
              name={
                currentAvailableForIssue >= (parseFloat(issueBags) || 0) &&
                  currentAvailableForIssue > 0
                  ? "checkmark-circle-outline"
                  : "alert-circle-outline"
              }
              size={18}
              color={
                currentAvailableForIssue >= (parseFloat(issueBags) || 0) &&
                  currentAvailableForIssue > 0
                  ? "#10B981"
                  : colors.danger
              }
            />
            <Text
              style={{
                fontSize: 13,
                fontWeight: "600",
                color:
                  currentAvailableForIssue >= (parseFloat(issueBags) || 0) &&
                    currentAvailableForIssue > 0
                    ? colors.text
                    : colors.danger,
              }}
            >
              {tx("Warehouse Available Stock:", "Warehouse Mein Mojood Stock:")}{" "}
              <Text style={{ fontWeight: "800" }}>
                {currentAvailableForIssue} {tx("Bags", "Borian")}
              </Text>{" "}
              ({issueFeedType.toUpperCase()})
            </Text>
          </View>

          <Input
            label={tx("Bags to Dispatch", "Bheji Janay Wali Borian")}
            value={issueBags}
            onChangeText={setIssueBags}
            keyboardType="decimal-pad"
            placeholder="10"
          />

          <Button
            title={tx("Dispatch Feed to Shed", "Shed Ko Feed Transfer Karein")}
            variant="secondary"
            onPress={handleIssueFeed}
            loading={submittingIssue}
          />
        </Card>
      ) : null}

      {/* 4. Current Warehouse Stocks */}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.md, marginBottom: 8 }}>
        <Text
          style={{
            color: colors.text,
            fontSize: typography.sizes.lg,
            fontWeight: typography.weights.bold,
          }}
        >
          {tx("Warehouse Feed Stock Levels", "Warehouse Feed Stock")}
        </Text>
      </View>

      {stocks.length === 0 ? (
        <Card elevated style={{ alignItems: "center", padding: 20, marginBottom: 8 }}>
          <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: "center" }}>
            {tx(
              "No warehouse stock yet. Add a purchase delivery above.",
              "Warehouse stock abhi khali hai. Upar se purchase add karo.",
            )}
          </Text>
        </Card>
      ) : (
        <View style={styles.gridRow}>
          {stocks.map((s) => {
            const bags = Number(s.currentBags) || 0;
            const threshold = Number(s.reorderThresholdBags) || 20;
            const isLow = bags <= threshold;
            return (
              <View
                key={s.feedType || s._id || s.id}
                style={{
                  width: isMobile ? "100%" : isTablet ? "50%" : "33.333%",
                  padding: 4,
                }}
              >
                <StatCard
                  title={String(s.feedType || "FEED").toUpperCase()}
                  value={`${bags} ${tx("bags", "borian")}`}
                  subtitle={`= ${(Number(s.currentKg) || bags * 50).toLocaleString()} kg live stock`}
                  badgeLabel={
                    isLow
                      ? tx("LOW STOCK", "STOCK KAM")
                      : tx("AVAILABLE", "MOJOOD")
                  }
                  badgeVariant={isLow ? "danger" : "success"}
                />
              </View>
            );
          })}
        </View>
      )}

      {/* 5. ITEMIZIED FEED PURCHASES HISTORY */}
      <View style={{ marginTop: spacing.lg }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons name="receipt-outline" size={20} color={colors.primary} />
            <Text
              style={{
                color: colors.text,
                fontSize: typography.sizes.base,
                fontWeight: typography.weights.bold,
              }}
            >
              {tx("Recent Feed Purchases", "Khorak Ki Khareedari Ka Record")}
            </Text>
          </View>
          <Badge
            label={`${purchases.length} ${tx("Purchases", "Khareedari")}`}
            variant="neutral"
          />
        </View>

        {purchases.length === 0 ? (
          <Card elevated style={{ alignItems: "center", padding: 24 }}>
            <Ionicons name="cart-outline" size={32} color={colors.textMuted} style={{ marginBottom: 8 }} />
            <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: "center" }}>
              {tx(
                "No feed purchases recorded yet.\nClick '+ Purchase Delivery' above to record stock arrival.",
                "Khorak ki khareedari ka koi record nahi mila.\nUpar '+ Khorak Khareedari' par click kar ke pehli delivery darj karein."
              )}
            </Text>
          </Card>
        ) : (
          <Card elevated style={{ padding: 0, overflow: "hidden" }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ minWidth: "100%" }}>
              <View style={{ minWidth: 640, width: "100%" }}>
                <View style={[styles.tableHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
                  <Text style={[styles.colHeader, { flex: 1.4, color: colors.textSecondary }]}>
                    {tx("Date / Supplier", "Tareekh / Mill")}
                  </Text>
                  <Text style={[styles.colHeader, { flex: 1, color: colors.textSecondary, textAlign: "center" }]}>
                    {tx("Feed Type", "Qisam")}
                  </Text>
                  <Text style={[styles.colHeader, { flex: 1.1, color: colors.textSecondary, textAlign: "center" }]}>
                    {tx("Bags / Rate", "Borian / Rate")}
                  </Text>
                  <Text style={[styles.colHeader, { flex: 1.1, color: colors.textSecondary, textAlign: "right", paddingRight: 6 }]}>
                    {tx("Total Amount", "Kul Raqam")}
                  </Text>
                  <Text style={[styles.colHeader, { flex: 0.9, color: colors.textSecondary, textAlign: "center" }]}>
                    {tx("Status", "Halat")}
                  </Text>
                </View>

                {purchases.map((p, idx) => (
                  <View
                    key={p._id || p.id || idx}
                    style={[
                      styles.tableRow,
                      {
                        borderBottomColor: colors.border,
                        backgroundColor: idx % 2 === 0 ? "transparent" : `${colors.surface}40`,
                      },
                    ]}
                  >
                    <View style={{ flex: 1.4, justifyContent: "center" }}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text }}>
                        {p.supplier || tx("Feed Mill", "Feed Mill")}
                      </Text>
                      <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                        {p.date}
                      </Text>
                    </View>

                    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                      <Badge
                        size="sm"
                        label={(p.feedType || "grower").toUpperCase()}
                        variant="neutral"
                        style={{ alignSelf: "center" }}
                      />
                    </View>

                    <View style={{ flex: 1.1, alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text, textAlign: "center" }}>
                        {p.bags} {tx("bags", "borian")}
                      </Text>
                      <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 1, textAlign: "center" }}>
                        @ Rs. {Number(p.ratePerBag || 0).toLocaleString()}
                      </Text>
                    </View>

                    <View style={{ flex: 1.1, alignItems: "flex-end", justifyContent: "center", paddingRight: 6 }}>
                      <Text style={{ fontSize: 13, fontWeight: "800", color: colors.primary, textAlign: "right" }}>
                        Rs. {Number(p.totalAmount || 0).toLocaleString()}
                      </Text>
                    </View>

                    <View style={{ flex: 0.9, alignItems: "center", justifyContent: "center" }}>
                      <Badge
                        size="sm"
                        label={(p.paymentStatus || "paid").toUpperCase()}
                        variant={p.paymentStatus === "paid" ? "success" : "warning"}
                        style={{ alignSelf: "center" }}
                      />
                    </View>
                  </View>
                ))}
              </View>
            </ScrollView>
          </Card>
        )}
      </View>

      {/* 6. ITEMIZED SHED FEED DISPATCHES & TRANSFERS */}
      <View style={{ marginTop: spacing.lg }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons name="swap-horizontal-outline" size={20} color={colors.secondary} />
            <Text
              style={{
                color: colors.text,
                fontSize: typography.sizes.base,
                fontWeight: typography.weights.bold,
              }}
            >
              {tx("Shed Feed Dispatches & Transfers", "Sheds Ko Khorak Ki Supply Ka Record")}
            </Text>
          </View>
          <Badge
            label={`${issues.length} ${tx("Transfers", "Transfers")}`}
            variant="neutral"
          />
        </View>

        {issues.length === 0 ? (
          <Card elevated style={{ alignItems: "center", padding: 24 }}>
            <Ionicons name="file-tray-outline" size={32} color={colors.textMuted} style={{ marginBottom: 8 }} />
            <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: "center" }}>
              {tx(
                "No feed transfers recorded yet.\nClick 'Issue to Shed' above to dispatch feed from warehouse to sheds.",
                "Sheds ko feed transfer ka koi record nahi mila.\nUpar 'Shed Ko Feed Bhejein' par click kar ke khorak dispatch karein."
              )}
            </Text>
          </Card>
        ) : (
          <Card elevated style={{ padding: 0, overflow: "hidden" }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ minWidth: "100%" }}>
              <View style={{ minWidth: 640, width: "100%" }}>
                <View style={[styles.tableHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
                  <Text style={[styles.colHeader, { flex: 1.4, color: colors.textSecondary }]}>
                    {tx("Date / Shed", "Tareekh / Shed")}
                  </Text>
                  <Text style={[styles.colHeader, { flex: 1, color: colors.textSecondary, textAlign: "center" }]}>
                    {tx("Feed Type", "Qisam")}
                  </Text>
                  <Text style={[styles.colHeader, { flex: 1.1, color: colors.textSecondary, textAlign: "center" }]}>
                    {tx("Dispatched Bags", "Bheji Gayi Borian")}
                  </Text>
                  <Text style={[styles.colHeader, { flex: 1.1, color: colors.textSecondary, textAlign: "right", paddingRight: 6 }]}>
                    {tx("Total Weight", "Kul Wazan")}
                  </Text>
                  <Text style={[styles.colHeader, { flex: 0.9, color: colors.textSecondary, textAlign: "center" }]}>
                    {tx("Status", "Halat")}
                  </Text>
                </View>

                {issues.map((i, idx) => {
                  const shedName =
                    i.shedId?.name ||
                    (typeof i.shedId === "string" ? i.shedId : "Shed");
                  return (
                    <View
                      key={i._id || i.id || idx}
                      style={[
                        styles.tableRow,
                        {
                          borderBottomColor: colors.border,
                          backgroundColor: idx % 2 === 0 ? "transparent" : `${colors.surface}40`,
                        },
                      ]}
                    >
                      <View style={{ flex: 1.4, justifyContent: "center" }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text }}>
                          {shedName}
                        </Text>
                        <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                          {i.date}
                        </Text>
                      </View>

                      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                        <Badge
                          size="sm"
                          label={(i.feedType || "grower").toUpperCase()}
                          variant="neutral"
                          style={{ alignSelf: "center" }}
                        />
                      </View>

                      <View style={{ flex: 1.1, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ fontSize: 14, fontWeight: "800", color: colors.secondary, textAlign: "center" }}>
                          {i.bags} {tx("bags", "borian")}
                        </Text>
                      </View>

                      <View style={{ flex: 1.1, alignItems: "flex-end", justifyContent: "center", paddingRight: 6 }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text, textAlign: "right" }}>
                          {Number(i.totalKg || i.bags * 50).toLocaleString()} kg
                        </Text>
                      </View>

                      <View style={{ flex: 0.9, alignItems: "center", justifyContent: "center" }}>
                        <Badge
                          size="sm"
                          label={tx("SENT", "BHEJ DIYA")}
                          variant="success"
                          style={{ alignSelf: "center" }}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </Card>
        )}
      </View>

      {/* 7. Feed Consumption vs Issuance Reconciliation Card */}
      {reconciliation ? (
        <Card elevated style={{ marginTop: spacing.lg }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <Ionicons name="git-compare-outline" size={20} color={colors.primary} />
            <Text
              style={{
                color: colors.text,
                fontSize: typography.sizes.base,
                fontWeight: typography.weights.bold,
              }}
            >
              {tx("Feed Consumption vs Issuance Reconciliation", "Khorak Ki Khapat Aur Supply Ka Taqabula")}
            </Text>
          </View>


          <View style={styles.reconRow}>
            <Text style={{ color: colors.textSecondary }}>
              {tx("Total Issued to Sheds:", "Sheds Ko Kul Bheji Gayi Feed:")}
            </Text>
            <Text style={{ color: colors.text, fontWeight: "700" }}>
              {reconciliation.totalIssuedKg} kg ({reconciliation.totalIssuedBags} {tx("bags", "borian")})
            </Text>
          </View>

          <View style={styles.reconRow}>
            <Text style={{ color: colors.textSecondary }}>
              {tx("Total Consumed in Daily Logs:", "Rozana Logs Mein Kul Khapat:")}
            </Text>
            <Text style={{ color: colors.text, fontWeight: "700" }}>
              {reconciliation.totalConsumedKg} kg ({reconciliation.totalConsumedBags} {tx("bags", "borian")})
            </Text>
          </View>

          <View
            style={[
              styles.reconRow,
              {
                borderTopWidth: 1,
                borderTopColor: colors.border,
                paddingTop: 8,
                marginTop: 4,
              },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: "700" }}>
              {tx("Difference / Variance:", "Farq (Variance):")}
            </Text>
            <Badge
              label={`${reconciliation.discrepancyBags >= 0 ? "+" : ""}${reconciliation.discrepancyBags} ${tx("bags", "borian")} (${reconciliation.discrepancyKg} kg)`}
              variant={
                Math.abs(reconciliation.discrepancyBags) <= 2
                  ? "success"
                  : "warning"
              }
            />
          </View>
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    marginBottom: 8,
  },
  gridRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -4,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginRight: 6,
    marginBottom: 6,
  },
  reconRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginVertical: 4,
  },
  tableHeader: {
    flexDirection: "row",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
  },
  colHeader: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
  },
});
