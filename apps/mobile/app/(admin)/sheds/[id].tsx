import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Alert,
  Modal,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTheme } from "../../../src/theme";
import { Card, Badge, Button, showToast, LoadingScreen } from "../../../src/components/ui";
import { apiFetch, getCachedApiData } from "../../../src/api/client";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useTranslation } from "react-i18next";
import { showDialog } from "../../../src/components/ui/AppDialog";
import { flockDayNumber, recordMortality, summarizeFlock } from "@broiler/shared";

// Fallback register records for Shed 1 (Cobb 500)
const FALLBACK_REGISTER_ROWS: any[] = [];

export default function ShedDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, typography, spacing, borderRadius } = useTheme();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const cachedShed = getCachedApiData(`/api/sheds/${id}`);
  const [shed, setShed] = useState<any>(cachedShed);
  const [dailyRecords, setDailyRecords] = useState<any[]>(
    getCachedApiData(`/api/daily-records?shedId=${id}`) || []
  );
  const [localRegister, setLocalRegister] = useState<any[]>([]);
  const [remainingFeedBags, setRemainingFeedBags] = useState<number>(0);
  const [loading, setLoading] = useState(!cachedShed);
  const [refreshing, setRefreshing] = useState(false);

  // Delete Shed State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingShed, setDeletingShed] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      // 1. Fetch Shed from API
      const res = await apiFetch(`/api/sheds/${id}`);
      let currentShed = null;
      if (res.success && res.data) {
        currentShed = res.data;
        setShed(res.data);
      }

      // 2. Fetch Daily Records from API
      const batchId =
        currentShed?.activeBatch?.id ||
        currentShed?.activeBatch?._id ||
        currentShed?.currentBatchId;
      const recordsRes = await apiFetch(
        batchId
          ? `/api/daily-records?batchId=${batchId}`
          : `/api/daily-records?shedId=${id}`,
      );
      if (
        recordsRes.success &&
        Array.isArray(recordsRes.data) &&
        recordsRes.data.length > 0
      ) {
        const todayKey = new Date().toISOString().slice(0, 10);
        // Day 1 → today (same flock window as worker); hide future seed rows
        const throughToday = recordsRes.data.filter(
          (r: any) => String(r.date || "").slice(0, 10) <= todayKey,
        );
        const sorted = [...throughToday].sort((a: any, b: any) =>
          String(a.date || "").localeCompare(String(b.date || "")),
        ); // Day 1 upward
        setDailyRecords(sorted);
        const latestRec = [...sorted].reverse()[0];
        const closingFeed = Number(
          latestRec?.closingFeedStockBags ??
            latestRec?.closingStockBags ??
            latestRec?.feedClosing ??
            latestRec?.feedRemainingBags ??
            latestRec?.feedClosingBags ??
            0,
        );
        const serverRemaining =
          currentShed?.activeBatch?.feedRemainingBags ??
          currentShed?.currentBatch?.feedRemainingBags;
        setRemainingFeedBags(
          serverRemaining != null
            ? Math.max(0, Number(serverRemaining) || 0)
            : Number.isFinite(closingFeed)
              ? Math.max(0, closingFeed)
              : 0,
        );
      } else {
        setDailyRecords([]);
        const serverRemaining =
          currentShed?.activeBatch?.feedRemainingBags ??
          currentShed?.currentBatch?.feedRemainingBags;
        setRemainingFeedBags(
          serverRemaining != null ? Math.max(0, Number(serverRemaining) || 0) : 0,
        );
      }

      // 3. Check Local Farm Register (only for Shed 1 offline testing if no server records)
      const isShed1 =
        id === "shed_001" ||
        id === "1" ||
        currentShed?.name?.toLowerCase().includes("shed 1") ||
        currentShed?.assignedWorkerId?.name?.toLowerCase().includes("bashir");

      if (isShed1 && (!recordsRes.success || !recordsRes.data || recordsRes.data.length === 0)) {
        try {
          const storedReg = await AsyncStorage.getItem("@broiler_farm_daily_register_v2");
          if (storedReg) {
            const parsed = JSON.parse(storedReg);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setLocalRegister(parsed);
            }
          }

          const storedStock = await AsyncStorage.getItem("@broiler_farm_daily_closing_stock");
          if (storedStock) {
            const parsedStock = parseInt(storedStock, 10);
            if (!isNaN(parsedStock) && parsedStock > 0) {
              setRemainingFeedBags(parsedStock);
            }
          }
        } catch {
          // ignore
        }
      }
    } catch (err) {
      console.warn("Error loading shed detail:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  const isShed1 =
    id === "shed_001" ||
    id === "1" ||
    shed?.name?.toLowerCase().includes("shed 1") ||
    shed?.assignedWorkerId?.name?.toLowerCase().includes("bashir");

  const activeBatch = shed?.activeBatch || shed?.currentBatch;

  const rawRecords = dailyRecords.length > 0 ? dailyRecords : (isShed1 ? localRegister : []);
  // Same flock scope + shared formula as dashboard/reports: old-flock
  // placement-day row excluded, live recomputed from placed (stored
  // closingBirds 5980 on a 5000 flock must never show).
  const displayRecords = (() => {
    if (!activeBatch) return rawRecords;
    const summary = summarizeFlock(rawRecords, {
      batchId: String(activeBatch.id || activeBatch._id || ""),
      shedId: String(shed?.id || shed?._id || id || ""),
      placementDate: activeBatch.placementDate,
      chicksPlaced: activeBatch.chicksPlaced,
      todayStr: new Date().toISOString().slice(0, 10),
    });
    let cumMort = 0;
    let cumLifted = 0;
    return summary.records.map((r: any) => {
      cumMort += recordMortality(r);
      cumLifted += Number(r.liftedBirds) || 0;
      const live = Math.max(0, (Number(activeBatch.chicksPlaced) || 0) - cumMort - cumLifted);
      return { ...r, closingBirds: live, liveBirds: live, cumulativeMortality: cumMort };
    });
  })();
  // dailyRecords are sorted Day 1 → today (ascending); latest = last row
  const latestRecord =
    displayRecords.length > 0
      ? displayRecords[displayRecords.length - 1]
      : null;

  const placedCount = activeBatch?.chicksPlaced || 0;

  // Calculate cumulative mortality accurately
  const totalMortality =
    activeBatch?.cumulativeMortality !== undefined
      ? activeBatch.cumulativeMortality
      : displayRecords.length > 0
      ? displayRecords.reduce((sum, r) => sum + recordMortality(r), 0)
      : 0;

  // Live birds: backend shared summary first (same as worker/admin
  // dashboard). Stored closingBirds on a row can be stale/old-flock.
  const liveBirds =
    activeBatch?.birdsRemaining !== undefined
      ? activeBatch.birdsRemaining
      : Math.max(0, placedCount - totalMortality);

  // Flock age: calculate accurately from placement date if not in daily records
  const calculateFlockAge = (placementDateStr?: string) => {
    if (!placementDateStr) return 1;
    try {
      const pDate = new Date(placementDateStr);
      if (isNaN(pDate.getTime())) return 1;
      const today = new Date();
      const d1 = new Date(pDate.getFullYear(), pDate.getMonth(), pDate.getDate());
      const d2 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const diffDays = Math.floor((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
      return Math.max(1, diffDays + 1);
    } catch {
      return 1;
    }
  };

  const currentAge =
    flockDayNumber(
      activeBatch?.placementDate,
      new Date().toISOString().slice(0, 10),
    ) ??
    activeBatch?.ageInDays ??
    calculateFlockAge(activeBatch?.placementDate);

  const livabilityPercent =
    placedCount > 0
      ? Math.min(100, Math.max(0, ((placedCount - totalMortality) / placedCount) * 100)).toFixed(1)
      : "100.0";

  const workerName = shed?.assignedWorkerId?.name || tx("Unassigned", "Ghair Mutayyan");
  const workerPhone = shed?.assignedWorkerId?.phone || "";

  const handleCall = () => {
    if (!workerPhone) {
      showDialog(
        tx("Worker Info", "Worker Ki Maloomat"),
        `${tx("Worker", "Worker")}: ${workerName}\n${tx("Phone not registered", "Phone number darj nahi hai")}`
      );
      return;
    }
    Linking.openURL(`tel:${workerPhone.replace(/[^0-9+]/g, "")}`).catch(() => {
      showDialog("Contact In-Charge", `Worker: ${workerName}\nPhone: ${workerPhone}`);
    });
  };

  const handleDeleteClick = () => {
    if (activeBatch) {
      const batchNo = activeBatch.batchNumber || "Active Flock";
      showToast({
        type: "error",
        title: tx("Cannot Delete Active Shed", "Active Shed Delete Nahi Ho Sakta"),
        message: tx(
          `This shed has an active flock (${batchNo}). Please close or harvest the flock first.`,
          `Is shed par active flock chal raha hai (${batchNo}). Pehle flock harvest/close karein.`
        ),
      });
      showDialog(
        tx("Cannot Delete Active Shed", "Active Shed Delete Nahi Ho Sakta"),
        tx(
          `This shed currently has an active flock (${batchNo}).\n\nUntil this flock is harvested or closed, this shed cannot be deleted.`,
          `Is shed par active flock (${batchNo}) chal raha hai.\n\nJab tak yeh flock harvest ya close nahi hota, yeh shed delete nahi ho sakta.`
        )
      );
      return;
    }
    setDeleteError(null);
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async () => {
    setDeletingShed(true);
    setDeleteError(null);
    try {
      const res = await apiFetch(`/api/sheds/${id}`, {
        method: "DELETE",
      });
      if (res.success) {
        setShowDeleteModal(false);
        showToast({
          type: "success",
          title: tx("Shed Deleted", "Shed Delete Ho Gaya"),
          message: tx(
            `${shed?.name || "Shed"} has been deleted successfully.`,
            `${shed?.name || "Shed"} kamyabi se delete ho gaya hai.`
          ),
        });
        showDialog(
          tx("Success", "Kamyabi"),
          tx(
            `${shed?.name || "Shed"} has been deleted successfully.`,
            `${shed?.name || "Shed"} kamyabi se delete ho gaya hai.`
          )
        );
        router.replace("/(admin)/sheds" as any);
      } else {
        setDeleteError(res.error || "Failed to delete shed");
        showToast({
          type: "error",
          title: tx("Delete Failed", "Delete Na Ho Saka"),
          message: res.error || "Failed to delete shed",
        });
        showDialog(tx("Error", "Kharabi"), res.error || "Failed to delete shed");
      }
    } catch (err: any) {
      setDeleteError(err.message || "Network error while deleting shed");
      showToast({
        type: "error",
        title: tx("Delete Failed", "Delete Na Ho Saka"),
        message: err.message || "Failed to delete shed",
      });
      showDialog(tx("Error", "Kharabi"), err.message || "Failed to delete shed");
    } finally {
      setDeletingShed(false);
    }
  };

  if (loading && !shed) {
    return (
      <LoadingScreen
        message={tx("Loading Shed Details...", "Shed Ki Maloomat Load Ho Rahi Hain...")}
        subMessage={tx("Fetching live birds, feed and mortality", "Zinda choozay, feed aur amwaat ka record...")}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.container, { padding: spacing.md }]}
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
      {/* ========================================================================= */}
      {/* 1. TOP HEADER: SHED NAME & STATUS */}
      {/* ========================================================================= */}
      <View style={styles.headerContainer}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={[styles.shedTitle, { color: colors.text }]}>
              {shed?.name || "Shed 1"}
            </Text>
            <View style={[styles.statusPill, { backgroundColor: activeBatch ? "#05966920" : "#6B728020" }]}>
              <View style={[styles.statusDot, { backgroundColor: activeBatch ? "#10B981" : "#9CA3AF" }]} />
              <Text style={{ fontSize: 12, fontWeight: "700", color: activeBatch ? "#10B981" : colors.textSecondary }}>
                {activeBatch ? `${tx("Active", "Active")} • ${tx("Day", "Din")} ${currentAge}` : tx("Empty", "Khali")}
              </Text>
            </View>
          </View>
          <Text style={{ fontSize: 13, color: colors.textSecondary, marginTop: 4 }}>
            {activeBatch
              ? `${activeBatch.breed || "Cobb 500"} • ${tx("Placed:", "Choozay:")} ${placedCount.toLocaleString()} ${tx("birds", "choozay")}`
              : tx("No active flock", "Koi active flock nahi")}
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {/* Worker In-charge Quick Pill */}
          <TouchableOpacity
            onPress={handleCall}
            style={[styles.workerPill, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name="person-circle-outline" size={18} color={colors.primary} />
            <Text style={{ fontSize: 12, fontWeight: "600", color: colors.text }} numberOfLines={1}>
              {workerName}
            </Text>
            <Ionicons name="call" size={12} color={colors.primary} />
          </TouchableOpacity>

          {/* Delete Shed Button */}
          <TouchableOpacity
            onPress={handleDeleteClick}
            activeOpacity={0.7}
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 10,
              paddingVertical: 7,
              borderRadius: 20,
              backgroundColor: activeBatch ? colors.surface : "#FEE2E220",
              borderWidth: 1,
              borderColor: activeBatch ? colors.border : "#EF444450",
              gap: 4,
            }}
          >
            <Ionicons
              name={activeBatch ? "lock-closed-outline" : "trash-outline"}
              size={14}
              color={activeBatch ? colors.textMuted : colors.danger}
            />
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: activeBatch ? colors.textMuted : colors.danger,
              }}
            >
              {activeBatch ? tx("Locked", "Locked") : tx("Delete", "Delete")}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ========================================================================= */}
      {/* 2. THREE KEY METRIC CARDS (SPACIOUS, BIG NUMBERS, EASY TO READ) */}
      {/* ========================================================================= */}
      {activeBatch ? (
        <View style={styles.kpiRow}>
          {/* Card 1: Live Birds */}
          <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>Live Birds</Text>
            <Text style={[styles.kpiValue, { color: colors.primary }]}>
              {Number(liveBirds).toLocaleString()}
            </Text>
            <Text style={[styles.kpiSub, { color: colors.textMuted }]}>
              {livabilityPercent}% Livability • Sold {(activeBatch.totalBirdsSold ?? 0).toLocaleString()}{activeBatch.salesExceedPlaced ? " ⚠️ sales exceed placed!" : ""}
            </Text>
          </View>

          {/* Card 2: Remaining Feed */}
          <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>Remaining Feed</Text>
            <Text style={[styles.kpiValue, { color: "#3B82F6" }]}>
              {remainingFeedBags} Bags
            </Text>
            <Text style={[styles.kpiSub, { color: colors.textMuted }]}>
              In Shed Storage
            </Text>
          </View>

          {/* Card 3: Total Mortality */}
          <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>Total Mortality</Text>
            <Text style={[styles.kpiValue, { color: colors.danger }]}>
              {totalMortality}
            </Text>
            <Text style={[styles.kpiSub, { color: colors.textMuted }]}>
              Cumulative Birds
            </Text>
          </View>
        </View>
      ) : (
        <Card style={{ padding: 24, alignItems: "center", marginBottom: spacing.md }}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: "700", marginBottom: 6 }}>
            {tx("Shed is currently empty", "Shed is waqt khali hai")}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 16, textAlign: "center" }}>
            {tx(
              "There is no active flock in this shed right now. You can place a new flock or delete this shed if it was added by mistake.",
              "Is shed par filhal koi active flock mojood nahi hai. Aap naya flock shamil kar saktay hain ya agar yeh shed ghalati se bana tha to delete kar saktay hain."
            )}
          </Text>
          <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            <Button
              title={tx("+ Place New Flock in this Shed", "+ Is Shed Mein Naya Flock Shamil Karein")}
              onPress={() => router.push(`/(admin)/batches/create?shedId=${id}` as any)}
            />
            <TouchableOpacity
              onPress={handleDeleteClick}
              activeOpacity={0.7}
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 8,
                backgroundColor: "#FEE2E220",
                borderWidth: 1,
                borderColor: "#EF444450",
                gap: 6,
              }}
            >
              <Ionicons name="trash-outline" size={16} color={colors.danger} />
              <Text style={{ color: colors.danger, fontWeight: "700", fontSize: 13 }}>
                {tx("Delete This Shed", "Yeh Shed Delete Karein")}
              </Text>
            </TouchableOpacity>
          </View>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* 3. CLEAN ACTION STRIP */}
      {/* ========================================================================= */}
      {activeBatch && (
        <View style={styles.actionStrip}>
          <TouchableOpacity
            onPress={() => router.push(`/(admin)/reports?batchId=${activeBatch.id || activeBatch._id}` as any)}
            style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name="bar-chart-outline" size={16} color={colors.primary} />
            <Text style={[styles.actionBtnText, { color: colors.text }]}>Full Report</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push("/(admin)/feed" as any)}
            style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name="book-outline" size={16} color={colors.primary} />
            <Text style={[styles.actionBtnText, { color: colors.text }]}>Feed Ledger</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push("/(admin)/daily-records" as any)}
            style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name="list-outline" size={16} color={colors.primary} />
            <Text style={[styles.actionBtnText, { color: colors.text }]}>Daily Logs</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push(`/(admin)/batches/${activeBatch.id || activeBatch._id}` as any)}
            style={[styles.actionBtn, { backgroundColor: "#EF444415", borderColor: "#EF444440" }]}
          >
            <Ionicons name="checkmark-done-circle-outline" size={16} color={colors.danger} />
            <Text style={[styles.actionBtnText, { color: colors.danger }]}>Harvest</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ========================================================================= */}
      {/* 4. DAILY FLOCK REGISTER (AUTHENTIC UNIFIED SPREADSHEET TABLE) */}
      {/* ========================================================================= */}
      <View style={{ marginTop: spacing.md, marginBottom: spacing.xl }}>
        {/* Section Heading */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons name="grid-outline" size={18} color={colors.primary} />
            <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }}>
              {tx("Daily Flock Register", "Rozana Flock Register")}
            </Text>
          </View>
          <Text style={{ fontSize: 12, color: colors.textSecondary }}>
            {displayRecords.length} {tx("Days Recorded", "Din Darj Shuda")}
          </Text>
        </View>

        {/* Unified Table Container */}
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 10,
            overflow: "hidden",
            backgroundColor: colors.surface,
          }}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={true} contentContainerStyle={{ minWidth: "100%" }}>
            <View style={{ minWidth: "100%", flex: 1 }}>
              {/* Table Header Row */}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: colors.surface,
                  borderBottomWidth: 1.5,
                  borderBottomColor: colors.border,
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                  width: "100%",
                }}
              >
                <Text style={{ width: 130, fontSize: 11, fontWeight: "700", color: colors.textSecondary, letterSpacing: 0.5 }}>
                  {tx("DATE", "TAREEKH")}
                </Text>
                <Text style={{ width: 80, fontSize: 11, fontWeight: "700", color: colors.textSecondary, textAlign: "center", letterSpacing: 0.5 }}>
                  {tx("FLOCK DAY", "DIN")}
                </Text>
                <Text style={{ width: 100, fontSize: 11, fontWeight: "700", color: colors.textSecondary, textAlign: "center", letterSpacing: 0.5 }}>
                  {tx("MORTALITY", "MORTALITY")}
                </Text>
                <Text style={{ width: 100, fontSize: 11, fontWeight: "700", color: colors.textSecondary, textAlign: "center", letterSpacing: 0.5 }}>
                  {tx("FEED (BAGS)", "KHORAK (BORIAN)")}
                </Text>
                <Text style={{ width: 110, fontSize: 11, fontWeight: "700", color: colors.textSecondary, textAlign: "right", letterSpacing: 0.5 }}>
                  {tx("LIVE BIRDS", "ZINDA CHOOZAY")}
                </Text>
                <Text style={{ flex: 1, minWidth: 150, fontSize: 11, fontWeight: "700", color: colors.textSecondary, paddingLeft: 16, letterSpacing: 0.5 }}>
                  {tx("DIAGNOSIS / NOTES", "TAFSEELAT / NOTES")}
                </Text>
              </View>

              {/* Empty state when no records */}
              {displayRecords.length === 0 && (
                <View style={{ paddingVertical: 32, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name="document-text-outline" size={32} color={colors.textMuted} style={{ marginBottom: 8 }} />
                  <Text style={{ fontSize: 13, color: colors.textSecondary }}>
                    {tx("No daily records logged for this shed yet.", "Is shed ka koi rozana record mojood nahi.")}
                  </Text>
                </View>
              )}

              {/* Table Data Rows */}
              {displayRecords.map((r: any, idx: number) => {
                const recDate = r.date || `Day ${r.day}`;
                const recDay = r.ageInDays || r.day || displayRecords.length - idx;
                const mortCount = r.mortalityCount !== undefined ? r.mortalityCount : (r.mort24h || 0);
                const feedBags = r.feedUsedBags !== undefined ? r.feedUsedBags : (r.feed24h || 0);
                const surviving = r.closingBirds || r.birdsClose;
                const reason = r.notes || r.deathReason || (mortCount > 100 ? "Heat Stress" : "Normal");
                const isEven = idx % 2 === 0;

                return (
                  <View
                    key={r.id || r._id || `row-${idx}`}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      paddingVertical: 12,
                      paddingHorizontal: 12,
                      borderBottomWidth: idx === displayRecords.length - 1 ? 0 : 1,
                      borderBottomColor: colors.border,
                      backgroundColor: isEven ? colors.surface : colors.background,
                    }}
                  >
                    {/* 1. Date */}
                    <Text style={{ width: 130, fontSize: 13, fontWeight: "700", color: colors.text }}>
                      {recDate}
                    </Text>

                    {/* 2. Flock Day */}
                    <View style={{ width: 80, alignItems: "center" }}>
                      <View style={{ backgroundColor: `${colors.primary}20`, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                        <Text style={{ fontSize: 11, fontWeight: "700", color: colors.primary }}>
                          Day {recDay}
                        </Text>
                      </View>
                    </View>

                    {/* 3. Mortality */}
                    <View style={{ width: 100, alignItems: "center" }}>
                      <Text style={{ fontSize: 14, fontWeight: "800", color: mortCount > 50 ? colors.danger : colors.text }}>
                        {mortCount}
                      </Text>
                      <Text style={{ fontSize: 10, color: colors.textMuted }}>Birds</Text>
                    </View>

                    {/* 4. Feed Used */}
                    <View style={{ width: 100, alignItems: "center" }}>
                      <Text style={{ fontSize: 14, fontWeight: "800", color: "#3B82F6" }}>
                        {feedBags}
                      </Text>
                      <Text style={{ fontSize: 10, color: colors.textMuted }}>Bags</Text>
                    </View>

                    {/* 5. Live Birds */}
                    <View style={{ width: 110, alignItems: "flex-end" }}>
                      <Text style={{ fontSize: 14, fontWeight: "800", color: colors.text }}>
                        {surviving ? Number(surviving).toLocaleString() : "-"}
                      </Text>
                      <Text style={{ fontSize: 10, color: colors.textMuted }}>Surviving</Text>
                    </View>

                    {/* 6. Diagnosis / Notes */}
                    <View style={{ flex: 1, minWidth: 150, paddingLeft: 16 }}>
                      <Text style={{ fontSize: 12, color: colors.textSecondary, fontWeight: "500" }} numberOfLines={1}>
                        {reason}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>

      {/* DELETE SHED CONFIRMATION MODAL */}
      <Modal
        visible={showDeleteModal}
        transparent
        animationType="fade"
        onRequestClose={() => !deletingShed && setShowDeleteModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 }}>
          <View
            style={{
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 14,
              padding: 20,
              maxWidth: 500,
              width: "100%",
              alignSelf: "center",
            }}
          >
            <View style={{ alignItems: "center", marginBottom: 16 }}>
              <View
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 26,
                  backgroundColor: "#FEE2E2",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 12,
                }}
              >
                <Ionicons name="trash" size={26} color="#DC2626" />
              </View>
              <Text style={{ fontSize: 18, fontWeight: "700", color: colors.text, textAlign: "center" }}>
                {tx(`Delete Shed (${shed?.name || "Shed"})?`, `Shed Delete Karein (${shed?.name || "Shed"})?`)}
              </Text>
              <Text style={{ fontSize: 13, color: colors.textSecondary, textAlign: "center", marginTop: 8, lineHeight: 18 }}>
                {tx(
                  "Are you sure you want to delete this shed?\nIf this shed was created by mistake, it will be permanently removed from the system.",
                  "Kya aap waqai is shed ko delete karna chahte hain?\nAgar yeh shed ghalati se bana tha to yeh system se mukammal remove ho jayega."
                )}
              </Text>
            </View>

            {deleteError && (
              <View
                style={{
                  backgroundColor: "#FEE2E220",
                  borderColor: "#EF444440",
                  borderWidth: 1,
                  padding: 10,
                  borderRadius: 8,
                  marginBottom: 14,
                }}
              >
                <Text style={{ color: colors.danger, fontSize: 12, textAlign: "center" }}>
                  {deleteError}
                </Text>
              </View>
            )}

            <View style={{ flexDirection: "row", gap: 10 }}>
              <TouchableOpacity
                disabled={deletingShed}
                onPress={() => setShowDeleteModal(false)}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 8,
                  alignItems: "center",
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Text style={{ color: colors.text, fontWeight: "600", fontSize: 14 }}>
                  {tx("Cancel", "Wapis")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                disabled={deletingShed}
                onPress={handleConfirmDelete}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 8,
                  alignItems: "center",
                  backgroundColor: "#DC2626",
                }}
              >
                <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 14 }}>
                  {deletingShed
                    ? tx("Deleting...", "Delete Ho Raha Hai...")
                    : tx("Delete Shed", "Shed Delete Karein")}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 40,
    maxWidth: 900,
    alignSelf: "center",
    width: "100%",
  },
  headerContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 16,
  },
  shedTitle: {
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  workerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  kpiRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  kpiCard: {
    flex: 1,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  kpiValue: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  kpiSub: {
    fontSize: 11,
    marginTop: 2,
  },
  actionStrip: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: "600",
  },
  tableHeader: {
    flexDirection: "row",
    paddingVertical: 8,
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
    borderRadius: 8,
    marginVertical: 1,
  },
  miniDayPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
});
