import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Modal,
  Platform,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "../../src/theme";
import { useAuthStore } from "../../src/store/useAuthStore";
import { Button, Input, Card, Badge, showToast } from "../../src/components/ui";
import { apiFetch, API_BASE_URL } from "../../src/api/client";
import { OfflineStore } from "../../src/db/offlineStore";
import { useSyncStore } from "../../src/store/useSyncStore";
import { bagsToKg } from "@broiler/shared";
import { useTranslation } from "react-i18next";
import { MORTALITY_REASONS } from "./today";

// Real flock historical sample rows matching the farm notebook (Photos 1 & 5)
const SAMPLE_REGISTER_ROWS = [
  {
    date: "18-May-25",
    day: 23,
    sfOpen: 315,
    feedDay: 19,
    feedNight: 19,
    feed24h: 38,
    totalFeed: 508,
    sfClose: 277,
    feedRemarks: "",
    birdsOpen: 19576,
    mortDay: 15,
    mortNight: 8,
    mort24h: 23,
    totalMort: 336,
    birdsClose: 19553,
    es: 5,
  },
  {
    date: "19-May-25",
    day: 24,
    sfOpen: 277,
    feedDay: 19,
    feedNight: 20,
    feed24h: 39,
    totalFeed: 547,
    sfClose: 238,
    feedRemarks: "",
    birdsOpen: 19553,
    mortDay: 13,
    mortNight: 17,
    mort24h: 30,
    totalMort: 366,
    birdsClose: 19523,
    es: "-",
  },
  {
    date: "20-May-25",
    day: 25,
    sfOpen: 238,
    feedDay: 20,
    feedNight: 22,
    feed24h: 42,
    totalFeed: 589,
    sfClose: 196,
    feedRemarks: "",
    birdsOpen: 19523,
    mortDay: 45,
    mortNight: 22,
    mort24h: 67,
    totalMort: 433,
    birdsClose: 19456,
    es: "-",
  },
  {
    date: "21-May-25",
    day: 26,
    sfOpen: 196,
    feedDay: 22,
    feedNight: 23,
    feed24h: 45,
    totalFeed: 634,
    sfClose: 151,
    feedRemarks: "",
    birdsOpen: 19456,
    mortDay: 36,
    mortNight: 36,
    mort24h: 72,
    totalMort: 505,
    birdsClose: 19384,
    es: "-",
  },
  {
    date: "22-May-25",
    day: 27,
    sfOpen: 151,
    feedDay: 23,
    feedNight: 23,
    feed24h: 46,
    totalFeed: 680,
    sfClose: 305,
    feedRemarks: "+200 bags Crystal Grower",
    birdsOpen: 19384,
    mortDay: 45,
    mortNight: 72,
    mort24h: 117,
    totalMort: 622,
    birdsClose: 19267,
    es: 25,
  },
  {
    date: "23-May-25",
    day: 28,
    sfOpen: 305,
    feedDay: 25,
    feedNight: 24,
    feed24h: 49,
    totalFeed: 729,
    sfClose: 356,
    feedRemarks: "+100 Chenab Grower",
    birdsOpen: 19267,
    mortDay: 54,
    mortNight: 78,
    mort24h: 132,
    totalMort: 754,
    birdsClose: 19135,
    es: 8,
  },
  {
    date: "24-May-25",
    day: 29,
    sfOpen: 356,
    feedDay: 25,
    feedNight: 25,
    feed24h: 50,
    totalFeed: 779,
    sfClose: 306,
    feedRemarks: "",
    birdsOpen: 19135,
    mortDay: 54,
    mortNight: 61,
    mort24h: 115,
    totalMort: 869,
    birdsClose: 18935,
    es: "-",
  },
  {
    date: "25-May-25",
    day: 30,
    sfOpen: 306,
    feedDay: 25,
    feedNight: 25,
    feed24h: 50,
    totalFeed: 829,
    sfClose: 181,
    feedRemarks: "-75 bags out (Dr. Ahsan)",
    birdsOpen: 18935,
    mortDay: 56,
    mortNight: 59,
    mort24h: 115,
    totalMort: 954,
    birdsClose: 18820,
    es: 85,
  },
  {
    date: "26-May-25",
    day: 31,
    sfOpen: 181,
    feedDay: 25,
    feedNight: 25,
    feed24h: 50,
    totalFeed: 879,
    sfClose: 131,
    feedRemarks: "",
    birdsOpen: 18820,
    mortDay: 97,
    mortNight: 70,
    mort24h: 167,
    totalMort: 1236,
    birdsClose: 18653,
    es: "-",
  },
  {
    date: "27-May-25",
    day: 32,
    sfOpen: 131,
    feedDay: 25,
    feedNight: 25,
    feed24h: 50,
    totalFeed: 929,
    sfClose: 23,
    feedRemarks: "-58 bags out (Kunjah Farm)",
    birdsOpen: 18653,
    mortDay: 101,
    mortNight: 90,
    mort24h: 258,
    totalMort: 1494,
    birdsClose: 18395,
    es: 67,
  },
];

export default function DailyEntryScreen() {
  const { colors, spacing, typography, borderRadius, mode } = useTheme();
  const { user, token } = useAuthStore();
  const { syncWithServer } = useSyncStore();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const todayStr = new Date().toISOString().split("T")[0];

  const rawShed = user?.assignedShedId;
  const shedId =
    (typeof rawShed === "object" && rawShed ? (rawShed.id || rawShed._id) : null) ||
    (typeof rawShed === "string" ? rawShed : null) ||
    (typeof user?.shed === "string" ? user?.shed : user?.shed?.id) ||
    (user?.username === "worker2" || user?.name?.toLowerCase().includes("two") ? "shed_002" : "shed_001");

  const isShed1 =
    shedId === "shed_001" ||
    shedId === "1" ||
    user?.username === "worker1" ||
    user?.name?.toLowerCase().includes("bashir");

  const currentShedName =
    user?.shed?.name ||
    (shedId === "shed_002" ? "Shed 2" : "Shed 1");

  const [date, setDate] = useState(todayStr);
  const [shift, setShift] = useState<"day" | "night" | "full">("day");

  // Show / Hide Fast Entry Form (expanded by default for quick logging)
  const [showEntryCard, setShowEntryCard] = useState(true);

  // Shift-specific Feed
  const [feedDayBags, setFeedDayBags] = useState("");
  const [feedNightBags, setFeedNightBags] = useState("");
  const [openingStockBags, setOpeningStockBags] = useState("");
  const [receivedBags, setReceivedBags] = useState("");
  const [transferredOutBags, setTransferredOutBags] = useState("");
  const [reportedClosingBags, setReportedClosingBags] = useState("");
  const [feedRemarks, setFeedRemarks] = useState("");

  // Shift-specific Mortality
  const [mortDay, setMortDay] = useState("");
  const [mortDayCause, setMortDayCause] = useState("Normal");
  const [isCustomDayReason, setIsCustomDayReason] = useState(false);
  const [customDayReasonNote, setCustomDayReasonNote] = useState("");

  const [mortNight, setMortNight] = useState("");
  const [mortNightCause, setMortNightCause] = useState("Normal");
  const [isCustomNightReason, setIsCustomNightReason] = useState(false);
  const [customNightReasonNote, setCustomNightReasonNote] = useState("");

  const [activeReasonTarget, setActiveReasonTarget] = useState<"day" | "night" | null>(null);
  const [culls, setCulls] = useState("");

  // Auto-load accurate Opening Stock from saved farm history / live calculations
  useEffect(() => {
    const loadOpeningStock = async () => {
      try {
        const storedDailyClose = await AsyncStorage.getItem(`@broiler_farm_daily_closing_stock_${shedId}`);
        if (storedDailyClose && !isNaN(parseFloat(storedDailyClose))) {
          setOpeningStockBags(storedDailyClose);
          return;
        }

        const storedFeed = await AsyncStorage.getItem(`@broiler_farm_feed_log_${shedId}`);
        if (storedFeed) {
          const parsed = JSON.parse(storedFeed);
          if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.remainingBags !== undefined) {
            setOpeningStockBags(`${parsed[0].remainingBags}`);
            return;
          }
        }
      } catch (err) {
        console.warn("Error loading opening stock", err);
      }

      setOpeningStockBags(isShed1 ? "191" : "0");
    };

    loadOpeningStock();
  }, [shedId]);

  // Paper column "E.S"
  const [customColumnES, setCustomColumnES] = useState("");

  const [feedType, setFeedType] = useState<"starter" | "grower" | "finisher">(
    "grower",
  );
  const [waterLiters, setWaterLiters] = useState("600");
  const [minTemp, setMinTemp] = useState("24.0");
  const [maxTemp, setMaxTemp] = useState("30.5");
  const [litter, setLitter] = useState<"dry" | "normal" | "wet">("normal");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [batchId, setBatchId] = useState<string>("");
  const [savedOfflineNotice, setSavedOfflineNotice] = useState(false);

  // Catching calculator state (from bottom of paper register)
  const [catchingTotalKg, setCatchingTotalKg] = useState("3475");
  const [catchingAvgWeightKg, setCatchingAvgWeightKg] = useState("2.25");

  useEffect(() => {
    const fetchShedBatch = async () => {
      const shedId = user?.assignedShedId || user?.shed?.id;
      if (shedId) {
        try {
          const res = await apiFetch(`/api/sheds/${shedId}`);
          if (res.success && res.data?.currentBatchId) {
            setBatchId(res.data.currentBatchId);
          } else if (res.data?.activeBatch?._id) {
            setBatchId(res.data.activeBatch._id);
          }
        } catch {
          setBatchId("active-batch-offline");
        }
      }
    };
    fetchShedBatch();
  }, [user]);

  // 24h Totals
  const numFeedDay = parseFloat(feedDayBags) || 0;
  const numFeedNight = parseFloat(feedNightBags) || 0;
  const totalFeed24h =
    shift === "day"
      ? numFeedDay
      : shift === "night"
        ? numFeedNight
        : numFeedDay + numFeedNight;
  const calculatedKg = bagsToKg(totalFeed24h);

  const numMortDay = parseInt(mortDay, 10) || 0;
  const numMortNight = parseInt(mortNight, 10) || 0;
  const totalMort24h =
    shift === "day"
      ? numMortDay
      : shift === "night"
        ? numMortNight
        : numMortDay + numMortNight;

  // Stock Reconciliation
  const numOpening = parseFloat(openingStockBags) || 0;
  const numReceived = parseFloat(receivedBags) || 0;
  const numTransferOut = parseFloat(transferredOutBags) || 0;
  const expectedClosing = Math.max(
    0,
    numOpening - totalFeed24h + numReceived - numTransferOut,
  );
  const reportedClosingNum =
    reportedClosingBags !== ""
      ? parseFloat(reportedClosingBags)
      : expectedClosing;
  const hasShortage =
    reportedClosingBags !== "" && reportedClosingNum < expectedClosing - 0.01;

  // Catching birds calculation
  const totalKgNum = parseFloat(catchingTotalKg) || 0;
  const avgKgNum = parseFloat(catchingAvgWeightKg) || 0;
  const calculatedBirds =
    avgKgNum > 0 ? Math.round(totalKgNum / avgKgNum) : 0;

  const handleSubmit = async () => {
    const shedId = user?.assignedShedId || user?.shed?.id;
    if (!shedId) {
      showToast({
        type: "warning",
        title: "Shed Assigned Nahi",
        message: "Worker has no assigned shed.",
      });
      Alert.alert("Error", "Worker has no assigned shed.");
      return;
    }

    setLoading(true);

    const payload = {
      batchId: batchId || "batch-active",
      shedId,
      date,
      shift,
      feedUsedDayShiftBags: shift === "night" ? 0 : numFeedDay,
      feedUsedNightShiftBags: shift === "day" ? 0 : numFeedNight,
      feedUsedBags: totalFeed24h,
      feedUsedKg: calculatedKg,
      openingFeedStockBags: numOpening,
      feedReceivedBags: numReceived,
      feedTransferredOutBags: numTransferOut,
      closingFeedStockBags: reportedClosingNum,
      feedRemarks: feedRemarks.trim(),
      mortalityDayShift: shift === "night" ? 0 : numMortDay,
      mortalityDayCause: mortDayCause.trim(),
      mortalityNightShift: shift === "day" ? 0 : numMortNight,
      mortalityNightCause: mortNightCause.trim(),
      mortalityCount: totalMort24h,
      culls: parseInt(culls, 10) || 0,
      customColumnES: customColumnES !== "" ? parseFloat(customColumnES) : null,
      feedType,
      waterLiters: parseFloat(waterLiters) || 0,
      minTemp: parseFloat(minTemp) || 24,
      maxTemp: parseFloat(maxTemp) || 30,
      litterCondition: litter,
      notes: notes.trim(),
    };

    try {
      await OfflineStore.enqueueMutation("DAILY_RECORD", "CREATE", payload);
      await AsyncStorage.setItem(
        "@broiler_farm_daily_closing_stock",
        `${reportedClosingNum}`,
      );
      setSavedOfflineNotice(true);

      if (token && user) {
        syncWithServer(API_BASE_URL, token, user.id).catch((e) =>
          console.warn("Background sync", e),
        );
      }

      showToast({
        type: "success",
        title: "Rozana Khata Mehfooz Ho Gaya!",
        message: `Tareekh ${date} ka khata kamyabi se save ho chuka hai.`,
      });

      Alert.alert(
        tx("Saved", "Mehfooz Ho Gaya!"),
        tx("Daily register entry saved successfully.", "Rozana khata kamyabi se phone mein mehfooz ho gaya hai."),
        [
          {
            text: tx("OK", "Theek Hai"),
            onPress: () => router.replace("/(worker)/today"),
          },
        ],
      );
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Save Failed",
        message: err.message || "Failed to save daily entry",
      });
      Alert.alert("Error", err.message || "Failed to save entry");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.container,
        {
          padding: spacing.base,
          maxWidth: 900,
          alignSelf: "center",
          width: "100%",
        },
      ]}
      testID="daily-entry-scroll-view"
    >
      {/* Top Header Bar */}
      <View style={styles.topBar}>
        <View style={{ flex: 1, marginRight: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <MaterialCommunityIcons
              name="book-open-page-variant"
              size={24}
              color={colors.primary}
              style={{ marginRight: 6 }}
            />
            <Text
              style={[
                styles.screenTitle,
                {
                  color: colors.text,
                  fontSize: typography.sizes.lg,
                  fontWeight: typography.weights.bold,
                },
              ]}
            >
              {tx("Daily Flock Record", "Rozana Choozon Ka Khata")}
            </Text>
          </View>

        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>


          <TouchableOpacity
            onPress={() => setShowEntryCard(!showEntryCard)}
            style={[
              styles.toggleEntryBtn,
              {
                backgroundColor: showEntryCard ? colors.primary : colors.card,
                borderColor: colors.primary,
              },
            ]}
          >
            <Ionicons
              name={showEntryCard ? "chevron-up" : "add-circle-outline"}
              size={16}
              color={showEntryCard ? "#FFFFFF" : colors.primary}
              style={{ marginRight: 4 }}
            />
            <Text
              style={{
                color: showEntryCard ? "#FFFFFF" : colors.primary,
                fontWeight: "700",
                fontSize: 12,
              }}
            >
              {showEntryCard ? tx("Hide Entry", "Entry Chhupayein") : tx("Write Daily Entry", "Rozana Entry Likhein")}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Saved Offline Banner */}
      {savedOfflineNotice && (
        <Card
          testID="saved-offline-banner"
          style={{
            backgroundColor: colors.successBg,
            borderColor: colors.success,
            marginBottom: spacing.md,
            borderWidth: 1.5,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Ionicons
              name="checkmark-circle"
              size={16}
              color={colors.success}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{ color: colors.success, fontWeight: "700", fontSize: 14 }}
            >
              {tx("Saved Offline", "Mehfooz Ho Gaya")}
            </Text>
          </View>
          <Text
            style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}
          >
            {tx(
              "Record saved in local offline storage and will sync when online.",
              "Record phone mein mehfooz ho gaya hai aur online hote hi sync ho jaye ga."
            )}
          </Text>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* FAST DAILY ENTRY CARD (Minimal 5-second entry like handwriting in register) */}
      {/* ========================================================================= */}
      {showEntryCard && (
        <View
          style={[
            styles.paperEntryBox,
            {
              backgroundColor: colors.card,
              borderColor: colors.primary,
              borderRadius: borderRadius.md,
            },
          ]}
        >
          <View style={styles.entryHeaderRow}>
            <View>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <MaterialCommunityIcons
                  name="pencil-outline"
                  size={18}
                  color={colors.primary}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={{
                    fontSize: typography.sizes.base,
                    fontWeight: typography.weights.bold,
                    color: colors.primary,
                  }}
                >
                  {tx("Today's Daily Entry", "Aaj Ki Rozana Entry")}
                </Text>
              </View>

            </View>
            <Badge label={tx("Active Shed", "Active Shed")} variant="info" size="sm" />
          </View>

          {/* Shift Switcher */}
          <View style={[styles.shiftRow, { marginVertical: spacing.sm }]}>
            {[
              { key: "day", label: tx("Day Shift", "Din Ka Shift") },
              { key: "night", label: tx("Night Shift", "Raat Ka Shift") },
              { key: "full", label: tx("Full Day", "Poora Din") },
            ].map((s) => (
              <TouchableOpacity
                key={s.key}
                onPress={() => setShift(s.key as any)}
                testID={`shift-tab-${s.key}`}
                style={[
                  styles.shiftTab,
                  {
                    backgroundColor:
                      shift === s.key ? colors.primary : colors.surface,
                    borderColor:
                      shift === s.key ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: shift === s.key ? "#fff" : colors.text,
                    fontWeight: "700",
                    fontSize: 11,
                  }}
                >
                  {s.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* 1. Feed & Mortality Quick Inputs Side-by-Side */}
          <View style={styles.twoColumnGrid}>
            {/* Feed Column */}
            <View style={[styles.columnBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.columnHeader}>
                <MaterialCommunityIcons
                  name="barley"
                  size={18}
                  color={colors.primary}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={{
                    fontWeight: "700",
                    color: colors.primary,
                    fontSize: 13,
                  }}
                >
                  {tx("Feed Used Bags", "Istemaal Shuda Feed")}
                </Text>
              </View>

              {/* Feed Type Selector */}
              <View style={styles.selectorRow}>
                {(["starter", "grower", "finisher"] as const).map((type) => (
                  <TouchableOpacity
                    key={type}
                    onPress={() => setFeedType(type)}
                    style={[
                      styles.typeChip,
                      {
                        backgroundColor:
                          feedType === type ? colors.primary : colors.card,
                        borderColor:
                          feedType === type ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: feedType === type ? "#fff" : colors.text,
                        fontWeight: "700",
                        fontSize: 11,
                        textTransform: "capitalize",
                      }}
                    >
                      {type}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {(shift === "day" || shift === "full") && (
                <View style={{ marginVertical: 4 }}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                    {tx("Used Day Feed (Bags):", "Din Ki Khorak (Borian):")}
                  </Text>
                  <Input
                    testID="feed-day-input"
                    placeholder="0"
                    value={feedDayBags}
                    onChangeText={setFeedDayBags}
                    keyboardType="numeric"
                    suffix={tx("Bags", "Borian")}
                    inputStyle={styles.bigNumericInput}
                  />
                </View>
              )}

              {(shift === "night" || shift === "full") && (
                <View style={{ marginVertical: 4 }}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                    {tx("Used Night Feed (Bags):", "Raat Ki Khorak (Borian):")}
                  </Text>
                  <Input
                    testID="feed-night-input"
                    placeholder="0"
                    value={feedNightBags}
                    onChangeText={setFeedNightBags}
                    keyboardType="numeric"
                    suffix={tx("Bags", "Borian")}
                    inputStyle={styles.bigNumericInput}
                  />
                </View>
              )}

              <View
                style={[
                  styles.metricCallout,
                  { backgroundColor: colors.card, borderColor: colors.border, marginTop: 6 },
                ]}
              >
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                  {tx("24h Feed:", "24h Feed:")}{" "}
                  <Text style={{ fontWeight: "700", color: colors.primary }}>
                    {totalFeed24h} {tx("Bags", "Borian")}
                  </Text>{" "}
                  ({calculatedKg} kg)
                </Text>
              </View>
            </View>

            {/* Mortality Column */}
            <View style={[styles.columnBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.columnHeader}>
                <MaterialCommunityIcons
                  name="heart-broken"
                  size={18}
                  color={colors.danger}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={{
                    fontWeight: "700",
                    color: colors.danger,
                    fontSize: 13,
                  }}
                >
                  {tx("Mortality Count", "Amwaat Ki Tadaad")}
                </Text>
              </View>

              {(shift === "day" || shift === "full") && (
                <View style={{ marginVertical: 4 }}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                    {tx("Day Mortality Count:", "Din Ki Mout:")}
                  </Text>
                  <Input
                    testID="mort-day-input"
                    placeholder="0"
                    value={mortDay}
                    onChangeText={setMortDay}
                    keyboardType="number-pad"
                    suffix={tx("birds", "choozay")}
                    inputStyle={styles.bigNumericInput}
                  />

                  {/* Day Death Reason Dropdown */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setActiveReasonTarget("day")}
                    {...(Platform.OS === "web" ? ({ onClick: () => setActiveReasonTarget("day"), cursor: "pointer" } as any) : {})}
                    style={[
                      styles.reasonSelectBox,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
                      <Ionicons name="list" size={16} color={colors.primary} />
                      <Text
                        style={[
                          styles.reasonSelectText,
                          { color: mortDayCause ? colors.text : colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {mortDayCause || tx("Select Death Reason", "Mout Ki Wajah Chunein")}
                      </Text>
                    </View>
                    <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
                  </TouchableOpacity>

                  {isCustomDayReason && (
                    <Input
                      testID="mort-day-cause-input"
                      placeholder={tx("Type custom reason...", "Wajah likhein...")}
                      value={customDayReasonNote}
                      onChangeText={(val) => {
                        setCustomDayReasonNote(val);
                        setMortDayCause(val);
                      }}
                      containerStyle={{ marginTop: 6 }}
                    />
                  )}
                </View>
              )}

              {(shift === "night" || shift === "full") && (
                <View style={{ marginVertical: 4 }}>
                  <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
                    {tx("Night Mortality Count:", "Raat Ki Mout:")}
                  </Text>
                  <Input
                    testID="mort-night-input"
                    placeholder="0"
                    value={mortNight}
                    onChangeText={setMortNight}
                    keyboardType="number-pad"
                    suffix={tx("birds", "choozay")}
                    inputStyle={styles.bigNumericInput}
                  />

                  {/* Night Death Reason Dropdown */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setActiveReasonTarget("night")}
                    {...(Platform.OS === "web" ? ({ onClick: () => setActiveReasonTarget("night"), cursor: "pointer" } as any) : {})}
                    style={[
                      styles.reasonSelectBox,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
                      <Ionicons name="list" size={16} color={colors.primary} />
                      <Text
                        style={[
                          styles.reasonSelectText,
                          { color: mortNightCause ? colors.text : colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {mortNightCause || tx("Select Death Reason", "Mout Ki Wajah Chunein")}
                      </Text>
                    </View>
                    <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
                  </TouchableOpacity>

                  {isCustomNightReason && (
                    <Input
                      testID="mort-night-cause-input"
                      placeholder={tx("Type custom reason...", "Wajah likhein...")}
                      value={customNightReasonNote}
                      onChangeText={(val) => {
                        setCustomNightReasonNote(val);
                        setMortNightCause(val);
                      }}
                      containerStyle={{ marginTop: 6 }}
                    />
                  )}
                </View>
              )}

              <Input
                testID="culls-input"
                label={tx("Culls & Weak Birds", "Zaya / Kamzor Choozay")}
                placeholder="0"
                value={culls}
                onChangeText={setCulls}
                keyboardType="number-pad"
                suffix={tx("birds", "choozay")}
              />

              <View
                style={[
                  styles.metricCallout,
                  {
                    backgroundColor: colors.dangerBg,
                    borderColor: colors.danger,
                    marginTop: 6,
                  },
                ]}
              >
                <Text
                  style={{
                    color: colors.danger,
                    fontWeight: "700",
                    fontSize: 12,
                  }}
                >
                  {tx("24h Mortality Total:", "24h Kul Amwaat:")} {totalMort24h} {tx("birds", "choozay")}
                </Text>
              </View>
            </View>
          </View>

          {/* 2. Stock Reconciliation & Remarks */}
          <View
            style={[
              styles.ledgerDetailsBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
              <MaterialCommunityIcons
                name="package-variant-closed"
                size={16}
                color={colors.text}
                style={{ marginRight: 6 }}
              />
              <Text
                style={{
                  fontWeight: "700",
                  color: colors.text,
                  fontSize: 13,
                }}
              >
                {tx("Feed Stock & Movement", "Khorak Ka Stock Aur Khata")}
              </Text>
            </View>

            <View style={styles.stockRow}>
              <View style={{ flex: 1, marginRight: 6 }}>
                <Input
                  testID="feed-opening-input"
                  label={tx("Opening Stock", "Shuru Stock")}
                  placeholder="0"
                  value={openingStockBags}
                  onChangeText={setOpeningStockBags}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1, marginRight: 6 }}>
                <Input
                  testID="feed-received-input"
                  label={tx("+ Stock IN", "+ Feed Aayi")}
                  placeholder="0"
                  value={receivedBags}
                  onChangeText={setReceivedBags}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Input
                  testID="feed-transfer-out-input"
                  label={tx("- Stock OUT", "- Feed Bheji")}
                  placeholder="0"
                  value={transferredOutBags}
                  onChangeText={setTransferredOutBags}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <Input
              testID="feed-closing-input"
              label={tx("Reported Closing Stock", "Baqi Bachi Hui Feed")}
              placeholder={expectedClosing.toString()}
              value={reportedClosingBags}
              onChangeText={setReportedClosingBags}
              keyboardType="numeric"
              suffix={tx("Bags", "Borian")}
            />

            {hasShortage && (
              <Badge
                testID="feed-shortage-badge"
                label={tx(
                  `Stock Shortage Detected (Expected: ${expectedClosing} bags, Reported: ${reportedClosingNum} bags)`,
                  `Stock Ki Kami (Chahiye: ${expectedClosing} borian, Darj: ${reportedClosingNum} borian)`
                )}
                variant="danger"
                style={{ marginTop: 4, marginBottom: 4 }}
              />
            )}

            <Input
              testID="feed-remarks-input"
              label={tx("Feed Remarks", "Feed Ke Remarks")}
              placeholder={tx("e.g. +200 bags Star Feed", "e.g. +200 borian Star Feed")}
              value={feedRemarks}
              onChangeText={setFeedRemarks}
            />

            <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
              <View style={{ flex: 1 }}>
                <Input
                  testID="custom-column-es-input"
                  label={tx("Register Col 'E.S'", "Register Column 'E.S'")}
                  placeholder="0"
                  value={customColumnES}
                  onChangeText={setCustomColumnES}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Input
                  testID="water-liters-input"
                  label={tx("Water Consumed", "Paani Ki Miqdaar")}
                  placeholder="600"
                  value={waterLiters}
                  onChangeText={setWaterLiters}
                  keyboardType="numeric"
                  suffix={tx("L", "Litre")}
                />
              </View>
            </View>

            {/* Hidden/minimal environment inputs to maintain full backward compatibility */}
            <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
              <View style={{ flex: 1 }}>
                <Input
                  testID="min-temp-input"
                  label={tx("Min Temp (°C)", "Kam Tareen Temp (°C)")}
                  value={minTemp}
                  onChangeText={setMinTemp}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Input
                  testID="max-temp-input"
                  label={tx("Max Temp (°C)", "Ziada Tareen Temp (°C)")}
                  value={maxTemp}
                  onChangeText={setMaxTemp}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <Input
              testID="daily-notes-input"
              label={tx("Notes", "Tafseelat")}
              placeholder={tx("Any observation or symptoms", "Koi ajeeb baat ya alamaat")}
              value={notes}
              onChangeText={setNotes}
            />
          </View>

          {/* Save Button */}
          <View style={{ marginTop: spacing.md }}>
            <Button
              testID="submit-daily-entry-btn"
              title={
                loading
                  ? t("common.loading")
                  : tx("Save Daily Entry", "Register Mein Darj Karein")
              }
              onPress={handleSubmit}
              loading={loading}
              size="lg"
            />
          </View>
        </View>
      )}

      {/* ========================================================================= */}
      {/* 16-COLUMN DIGITAL ROZANA REGISTER (EXACT NOTEBOOK VIEW FROM PHOTOS 1 & 5) */}
      {/* ========================================================================= */}
      <View style={styles.registerSheetContainer}>
        <View style={styles.sheetHeaderBanner}>
          <View>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <MaterialCommunityIcons
                name="book-open-page-variant"
                size={18}
                color={colors.text}
                style={{ marginRight: 6 }}
              />
              <Text
                style={[
                  styles.sheetTitle,
                  { color: colors.text, fontSize: typography.sizes.md },
                ]}
              >
                {tx("16-Column Daily Register", "Rozana 16-Column Register")}
              </Text>
            </View>
            <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
              {tx("Farm notebook ledger • Daily flock intake & consumption", "Notebook khata • Choozay ki rozana aamad aur kharch")}
            </Text>
          </View>
          <Badge label={tx("Days 1 - 45", "Din 1 - 45")} variant="neutral" size="sm" />
        </View>

        {/* Horizontal Scroll Table */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={true}
          style={[styles.tableScrollView, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={styles.paperTable}>
            {/* Table Header 1: Column Groups */}
            <View style={[styles.tableHeaderRow, { backgroundColor: "#1E293B" }]}>
              <View style={[styles.cellStickyHeader, { width: 90 }]}>
                <Text style={styles.headerTextLight}>{tx("DATE", "TAREEKH")}</Text>
              </View>
              <View style={[styles.cellHeader, { width: 50 }]}>
                <Text style={styles.headerTextLight}>{tx("DAY", "DIN")}</Text>
              </View>
              <View style={[styles.cellHeader, { width: 75 }]}>
                <Text style={styles.headerTextLight}>{tx("SF (Open)", "SF (Shuru)")}</Text>
              </View>

              {/* Feed Group */}
              <View style={[styles.cellHeaderGroup, { width: 280 }]}>
                <Text style={styles.headerTextLight}>{tx("USED FEED", "ISTEMAAL FEED")}</Text>
                <View style={styles.subHeaderRow}>
                  <Text style={[styles.subHeaderText, { width: 65 }]}>{tx("DAY", "DIN")}</Text>
                  <Text style={[styles.subHeaderText, { width: 65 }]}>{tx("NIGHT", "RAAT")}</Text>
                  <Text style={[styles.subHeaderText, { width: 75 }]}>{tx("24h Feed", "24h Feed")}</Text>
                  <Text style={[styles.subHeaderText, { width: 75 }]}>{tx("Total Feed", "Kul Feed")}</Text>
                </View>
              </View>

              <View style={[styles.cellHeader, { width: 75 }]}>
                <Text style={styles.headerTextLight}>{tx("SF (Close)", "SF (Baqi)")}</Text>
              </View>
              <View style={[styles.cellHeader, { width: 140 }]}>
                <Text style={styles.headerTextLight}>{tx("Stock IN / OUT", "Aamad / Rawangi")}</Text>
              </View>
              <View style={[styles.cellHeader, { width: 85 }]}>
                <Text style={styles.headerTextLight}>{tx("Open Birds", "Shuru Chooza")}</Text>
              </View>

              {/* Mortality Group */}
              <View style={[styles.cellHeaderGroup, { width: 280 }]}>
                <Text style={styles.headerTextLight}>{tx("MORTALITY", "AMWAAT")}</Text>
                <View style={styles.subHeaderRow}>
                  <Text style={[styles.subHeaderText, { width: 65 }]}>{tx("DAY", "DIN")}</Text>
                  <Text style={[styles.subHeaderText, { width: 65 }]}>{tx("NIGHT", "RAAT")}</Text>
                  <Text style={[styles.subHeaderText, { width: 75 }]}>{tx("24h Mort", "24h Maut")}</Text>
                  <Text style={[styles.subHeaderText, { width: 75 }]}>{tx("Total Mort", "Kul Maut")}</Text>
                </View>
              </View>

              <View style={[styles.cellHeader, { width: 85 }]}>
                <Text style={styles.headerTextLight}>{tx("Close Birds", "Baqi Chooza")}</Text>
              </View>
              <View style={[styles.cellHeader, { width: 60 }]}>
                <Text style={styles.headerTextLight}>{tx("E.S", "E.S")}</Text>
              </View>
            </View>

            {/* Table Rows: Ruled ledger style */}
            {isShed1 && SAMPLE_REGISTER_ROWS.map((row, idx) => {
              const isToday = row.day === 28;
              const rowBg = isToday
                ? (mode === "dark" ? "rgba(16, 185, 129, 0.2)" : "#ECFDF5")
                : idx % 2 === 0
                  ? colors.card
                  : colors.surface;

              return (
                <View
                  key={row.day}
                  style={[
                    styles.tableRow,
                    {
                      backgroundColor: rowBg,
                      borderBottomColor: colors.border,
                    },
                  ]}
                >
                  <View style={[styles.cellSticky, { width: 90, backgroundColor: rowBg, borderColor: colors.border }]}>
                    <Text
                      style={[
                        styles.cellTextBold,
                        { color: isToday ? colors.primary : colors.text },
                      ]}
                    >
                      {row.date}
                    </Text>
                  </View>
                  <View style={[styles.cell, { width: 50, borderColor: colors.border }]}>
                    <Text style={[styles.cellTextBold, { color: colors.text }]}>{row.day}</Text>
                  </View>
                  <View style={[styles.cell, { width: 75, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.textSecondary }]}>{row.sfOpen}</Text>
                  </View>

                  {/* Feed columns */}
                  <View style={[styles.cell, { width: 65, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.textSecondary }]}>{row.feedDay}</Text>
                  </View>
                  <View style={[styles.cell, { width: 65, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.textSecondary }]}>{row.feedNight}</Text>
                  </View>
                  <View
                    style={[
                      styles.cell,
                      {
                        width: 75,
                        borderColor: colors.border,
                        backgroundColor: isToday
                          ? (mode === "dark" ? "rgba(16, 185, 129, 0.3)" : "#D1FAE5")
                          : (mode === "dark" ? "rgba(51, 65, 85, 0.5)" : "#F1F5F9"),
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.cellTextBold,
                        { color: mode === "dark" ? "#34D399" : "#0F766E" },
                      ]}
                    >
                      {row.feed24h}
                    </Text>
                  </View>
                  <View style={[styles.cell, { width: 75, borderColor: colors.border }]}>
                    <Text style={[styles.cellTextBold, { color: colors.text }]}>{row.totalFeed}</Text>
                  </View>

                  <View style={[styles.cell, { width: 75, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.textSecondary }]}>{row.sfClose}</Text>
                  </View>
                  <View style={[styles.cell, { width: 140, borderColor: colors.border }]}>
                    <Text
                      numberOfLines={1}
                      style={[styles.cellTextItalic, { color: colors.secondary }]}
                    >
                      {row.feedRemarks || "-"}
                    </Text>
                  </View>
                  <View style={[styles.cell, { width: 85, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.textSecondary }]}>{row.birdsOpen}</Text>
                  </View>

                  {/* Mortality columns */}
                  <View style={[styles.cell, { width: 65, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.danger }]}>
                      {row.mortDay}
                    </Text>
                  </View>
                  <View style={[styles.cell, { width: 65, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.danger }]}>
                      {row.mortNight}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.cell,
                      {
                        width: 75,
                        borderColor: colors.border,
                        backgroundColor: mode === "dark" ? "rgba(239, 68, 68, 0.2)" : "#FEE2E2",
                      },
                    ]}
                  >
                    <Text style={[styles.cellTextBold, { color: colors.danger }]}>
                      {row.mort24h}
                    </Text>
                  </View>
                  <View style={[styles.cell, { width: 75, borderColor: colors.border }]}>
                    <Text style={[styles.cellTextBold, { color: mode === "dark" ? "#FCA5A5" : "#991B1B" }]}>
                      {row.totalMort}
                    </Text>
                  </View>

                  <View style={[styles.cell, { width: 85, borderColor: colors.border }]}>
                    <Text style={[styles.cellTextBold, { color: colors.text }]}>{row.birdsClose}</Text>
                  </View>
                  <View style={[styles.cell, { width: 60, borderColor: colors.border }]}>
                    <Text style={[styles.cellText, { color: colors.textSecondary }]}>{row.es}</Text>
                  </View>
                </View>
              );
            })}

            {!isShed1 && (
              <View style={{ padding: 24, alignItems: "center", justifyContent: "center", width: 800 }}>
                <MaterialCommunityIcons name="information-outline" size={24} color={colors.textSecondary} />
                <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 6, fontWeight: "600" }}>
                  {tx(`${currentShedName} is empty. No daily records yet.`, `${currentShedName} khali hai. Rozana ka koi record nahi.`)}
                </Text>
              </View>
            )}
          </View>
        </ScrollView>

        {/* ========================================================================= */}
        {/* BOTTOM CATCHING / LIFTING CALCULATOR (MATCHING PHOTOS 1 & 5 NOTEBOOK NOTE) */}
        {/* ========================================================================= */}
        <View
          style={[
            styles.catchingCard,
            {
              backgroundColor: mode === "dark" ? "rgba(245, 158, 11, 0.12)" : "#FEF3C7",
              borderColor: mode === "dark" ? "#B45309" : "#F59E0B",
            },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <MaterialCommunityIcons
              name="truck-fast"
              size={20}
              color={mode === "dark" ? "#FBBF24" : "#B45309"}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{
                fontWeight: "700",
                color: mode === "dark" ? "#FDE68A" : "#92400E",
                fontSize: 14,
              }}
            >
              {tx("Catching & Sales Calculation", "Gari Aur Farokht Ka Hisab")}
            </Text>
          </View>
          <Text style={{ fontSize: 11, color: mode === "dark" ? "#FCD34D" : "#78350F", marginTop: 2 }}>
            {tx(
              "Formula: Total Weight (kg) ÷ Average Weight (kg) = Birds Sold",
              "Formula: Kul Wazan (kg) ÷ Ausat Wazan (kg) = Chooza"
            )}
          </Text>

          <View style={styles.catchingInputsRow}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={{ fontSize: 11, fontWeight: "600", color: mode === "dark" ? "#FDE68A" : "#92400E" }}>
                {tx("Total Weight (kg):", "Kul Wazan (kg):")}
              </Text>
              <Input
                placeholder="3475"
                value={catchingTotalKg}
                onChangeText={setCatchingTotalKg}
                keyboardType="numeric"
                suffix="kg"
              />
            </View>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={{ fontSize: 11, fontWeight: "600", color: mode === "dark" ? "#FDE68A" : "#92400E" }}>
                {tx("Average Weight (kg):", "Ausat Wazan (kg):")}
              </Text>
              <Input
                placeholder="2.25"
                value={catchingAvgWeightKg}
                onChangeText={setCatchingAvgWeightKg}
                keyboardType="numeric"
                suffix="kg"
              />
            </View>
            <View
              style={[
                styles.catchingResultBox,
                {
                  backgroundColor: mode === "dark" ? "rgba(217, 119, 6, 0.25)" : "#FDE68A",
                  borderColor: "#D97706",
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: "700", color: mode === "dark" ? "#FEF3C7" : "#78350F" }}>
                {tx("Birds Sold:", "Gari Mein Gaye:")}
              </Text>
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "800",
                  color: mode === "dark" ? "#FBBF24" : "#92400E",
                }}
              >
                {calculatedBirds}
              </Text>
            </View>
          </View>
          <Text style={{ fontSize: 11, color: mode === "dark" ? "#FCD34D" : "#92400E", fontStyle: "italic" }}>
            {tx(
              `Example: ${totalKgNum} kg ÷ ${avgKgNum} kg = ${calculatedBirds} Birds`,
              `Misaal: ${totalKgNum} kg ÷ ${avgKgNum} kg = ${calculatedBirds} Chooza`
            )}
          </Text>
        </View>
      </View>

      {/* Mortality Reason Dropdown Modal */}
      <Modal
        visible={!!activeReasonTarget}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setActiveReasonTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContent,
              {
                maxWidth: 440,
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
              },
            ]}
          >
            <View style={[styles.modalHeader, { backgroundColor: "#1E40AF" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Ionicons name="list" size={20} color="#FFFFFF" />
                <Text style={styles.modalTitle}>
                  {tx(
                    activeReasonTarget === "day" ? "Select Day Mortality Reason" : "Select Night Mortality Reason",
                    activeReasonTarget === "day" ? "Din Ki Mout Ki Wajah Chunein" : "Raat Ki Mout Ki Wajah Chunein"
                  )}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setActiveReasonTarget(null)}
                {...(Platform.OS === "web" ? ({ onClick: () => setActiveReasonTarget(null), cursor: "pointer" } as any) : {})}
              >
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: 14, maxHeight: 420 }}>
              {MORTALITY_REASONS.map((r, idx) => {
                const reasonLabel = isUrdu ? r.ur : r.en;
                const currentVal = activeReasonTarget === "day" ? mortDayCause : mortNightCause;
                const isSelected = currentVal === reasonLabel;
                return (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => {
                      if (r.en === "Other / Custom") {
                        if (activeReasonTarget === "day") {
                          setIsCustomDayReason(true);
                          setMortDayCause(customDayReasonNote || (isUrdu ? "Koi Aur Wajah" : "Other / Custom"));
                        } else {
                          setIsCustomNightReason(true);
                          setMortNightCause(customNightReasonNote || (isUrdu ? "Koi Aur Wajah" : "Other / Custom"));
                        }
                      } else {
                        if (activeReasonTarget === "day") {
                          setIsCustomDayReason(false);
                          setMortDayCause(reasonLabel);
                        } else {
                          setIsCustomNightReason(false);
                          setMortNightCause(reasonLabel);
                        }
                      }
                      setActiveReasonTarget(null);
                    }}
                    {...(Platform.OS === "web" ? ({ onClick: () => {
                      if (r.en === "Other / Custom") {
                        if (activeReasonTarget === "day") {
                          setIsCustomDayReason(true);
                          setMortDayCause(customDayReasonNote || (isUrdu ? "Koi Aur Wajah" : "Other / Custom"));
                        } else {
                          setIsCustomNightReason(true);
                          setMortNightCause(customNightReasonNote || (isUrdu ? "Koi Aur Wajah" : "Other / Custom"));
                        }
                      } else {
                        if (activeReasonTarget === "day") {
                          setIsCustomDayReason(false);
                          setMortDayCause(reasonLabel);
                        } else {
                          setIsCustomNightReason(false);
                          setMortNightCause(reasonLabel);
                        }
                      }
                      setActiveReasonTarget(null);
                    }, cursor: "pointer" } as any) : {})}
                    style={[
                      styles.reasonOptionItem,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                      isSelected && [
                        styles.reasonOptionItemActive,
                        {
                          backgroundColor: mode === "dark" ? "rgba(37, 99, 235, 0.2)" : "#EFF6FF",
                          borderColor: "#3B82F6",
                        },
                      ],
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <Ionicons
                        name={isSelected ? "radio-button-on" : (r.icon as any) || "help-circle-outline"}
                        size={18}
                        color={isSelected ? "#2563EB" : colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.reasonOptionText,
                          { color: colors.text },
                          isSelected && { color: mode === "dark" ? "#93C5FD" : "#1E40AF", fontWeight: "700" },
                        ]}
                      >
                        {reasonLabel}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 90,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  screenTitle: {},
  screenSubtitle: {},

  toggleEntryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  paperEntryBox: {
    borderWidth: 1.5,
    padding: 12,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  entryHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  shiftRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  shiftTab: {
    flex: 1,
    marginHorizontal: 2,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: "center",
  },
  twoColumnGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 10,
  },
  columnBox: {
    flex: 1,
    minWidth: 260,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  columnHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 3,
  },
  quickCounterRow: {
    flexDirection: "row",
    marginBottom: 4,
  },
  stepperButton: {
    flex: 1,
    paddingVertical: 4,
    alignItems: "center",
    borderRadius: 4,
    borderWidth: 1,
    marginHorizontal: 2,
  },
  stepperText: {
    fontWeight: "700",
    fontSize: 12,
  },
  bigNumericInput: {
    fontSize: 16,
    fontWeight: "700",
  },
  selectorRow: {
    flexDirection: "row",
    marginBottom: 6,
  },
  typeChip: {
    flex: 1,
    marginHorizontal: 2,
    paddingVertical: 6,
    alignItems: "center",
    borderRadius: 4,
    borderWidth: 1,
  },
  metricCallout: {
    padding: 6,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: "center",
  },
  ledgerDetailsBox: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginTop: 6,
  },
  stockRow: {
    flexDirection: "row",
    marginBottom: 4,
  },
  registerSheetContainer: {
    marginTop: 8,
  },
  sheetHeaderBanner: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  sheetTitle: {
    fontWeight: "800",
  },
  tableScrollView: {
    borderWidth: 1,
    borderRadius: 8,
    overflow: "hidden",
  },
  paperTable: {
    flexDirection: "column",
  },
  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  cellHeader: {
    padding: 8,
    borderRightWidth: 1,
    borderColor: "#334155",
    justifyContent: "center",
    alignItems: "center",
  },
  cellStickyHeader: {
    padding: 8,
    borderRightWidth: 1,
    borderColor: "#334155",
    justifyContent: "center",
    alignItems: "center",
  },
  cellHeaderGroup: {
    borderRightWidth: 1,
    borderColor: "#334155",
    alignItems: "center",
    paddingTop: 4,
  },
  subHeaderRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#334155",
    marginTop: 4,
  },
  subHeaderText: {
    color: "#94A3B8",
    fontSize: 10,
    fontWeight: "700",
    textAlign: "center",
    paddingVertical: 3,
    borderRightWidth: 0.5,
    borderRightColor: "#334155",
  },
  headerTextLight: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
  },
  cell: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRightWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  cellSticky: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRightWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  cellText: {
    fontSize: 11,
    textAlign: "center",
  },
  cellTextBold: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  cellTextItalic: {
    fontSize: 10,
    fontStyle: "italic",
    textAlign: "center",
  },
  catchingCard: {
    borderWidth: 1.5,
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  catchingInputsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 6,
  },
  catchingResultBox: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 90,
  },
  reasonSelectBox: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
    ...(Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as any) : {}),
  },
  reasonSelectText: {
    fontSize: 14,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  modalContent: {
    width: "100%",
    borderRadius: 12,
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  modalTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  reasonOptionItem: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 8,
    ...(Platform.OS === "web" ? ({ cursor: "pointer", userSelect: "none" } as any) : {}),
  },
  reasonOptionItemActive: {
    borderWidth: 1.5,
  },
  reasonOptionText: {
    fontSize: 14,
  },
});
