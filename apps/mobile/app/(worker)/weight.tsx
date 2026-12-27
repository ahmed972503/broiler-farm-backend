import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Alert,
  RefreshControl,
  TouchableOpacity,
  Platform,
} from "react-native";
import { useTheme } from "../../src/theme";
import { useAuthStore } from "../../src/store/useAuthStore";
import { Button, Card, Badge, Input, showToast, FormModal, LoadingScreen } from "../../src/components/ui";
import { MaterialCommunityIcons, Ionicons } from "@expo/vector-icons";
import {
  compareWithTargetWeight,
  summarizeFlock,
  recordMortality,
  calculateLivabilityPercent,
  calculateWeeklyFlockSummaryRow,
  calculateTrueFCR,
} from "@broiler/shared";
import { useTranslation } from "react-i18next";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiFetch, API_BASE_URL } from "../../src/api/client";
import { OfflineStore } from "../../src/db/offlineStore";
import { useSyncStore, syncAndConfirm } from "../../src/store/useSyncStore";
import { resolveWorkerShed } from "../../src/utils/shedHelper";
import {
  flockDayFromPlacement,
  getTodayISO,
  isoToFormattedDate,
} from "../../src/components/worker/today/helpers";
import { showDialog } from "../../src/components/ui/AppDialog";

export const STORAGE_KEY_MULTI_FLOCK_WEIGHTS = "@broiler_farm_multi_flock_weights_v2";

export interface FlockWeeklyRecord {
  weekTitle: string;
  weekTitleUr: string;
  day: number;
  totalChicks: number;
  remainingChicks: number;
  weeklyFeedBags: number;
  totalFeedBags: number;
  weeklyMort: number;
  totalMort: number;
  avgWeightGrams: number;
  totalWeightKg: number;
  fcrFarmMethod: string;
  trueFcr: string;
}

export interface WeightSampleItem {
  id: string;
  date: string;
  ageInDays: number;
  sampleSize: number;
  avgWeightGrams: number;
  targetWeightGrams: number;
  deviationGrams: number;
  status: "above_target" | "below_target" | "on_target";
  notes?: string;
}

export interface FlockProfile {
  id: string;
  flockNumber: string;
  batchCode: string;
  breed: string;
  placementDate: string;
  closeDate?: string;
  year: number;
  status: "active" | "closed";
  chicksPlaced: number;
  currentOrFinalBirds: number;
  currentAgeDays: number;
  finalAvgWeightGrams: number;
  overallFcr: string;
  /** Cumulative mortality as a bird COUNT (never a %). Lifted birds are
   *  NOT mortality and are tracked separately. */
  totalMortality?: number;
  totalLifted?: number;
  weeklyData: FlockWeeklyRecord[];
  samples: WeightSampleItem[];
}


export default function WorkerWeightScreen() {
  const { colors, spacing, typography, borderRadius, mode } = useTheme();
  const { user, token } = useAuthStore();
  const { syncWithServer } = useSyncStore();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  // Multi-Flock State
  const [flocksList, setFlocksList] = useState<FlockProfile[]>([]);
  const [selectedFlockId, setSelectedFlockId] = useState<string>("");
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [activeSubTab, setActiveSubTab] = useState<"weekly" | "samples">("weekly");
  const [refreshing, setRefreshing] = useState(false);
  // Loading until server flock answers: empty card must not paint first.
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);

  // Form toggles & fields
  const [showSampleForm, setShowSampleForm] = useState(false);
  const [ageInDays, setAgeInDays] = useState("");
  const [sampleSize, setSampleSize] = useState("50");
  const [avgWeightGrams, setAvgWeightGrams] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Live flock numbers come from the shared flock summary
  // (summarizeFlock over this flock's daily records, reconciled with
  // the shed endpoint's server-side summary which also counts
  // sales-lifted birds). Stored archive numbers are history only:
  // they never override the active flock, and no stale AsyncStorage
  // live-birds value is trusted.
  const archiveKeyFor = (sid: string) =>
    `${STORAGE_KEY_MULTI_FLOCK_WEIGHTS}_${sid || "unassigned"}`;

  const loadStoredFlocks = async () => {
    const { shedId } = resolveWorkerShed(user);
    // Start server fetch immediately; archive read runs alongside it
    // (no waterfall, archive never paints before server answers).
    const serverPromise = shedId
      ? Promise.all([
          apiFetch(`/api/sheds/${shedId}`, { forceRefresh: true }),
          apiFetch(`/api/daily-records?shedId=${encodeURIComponent(shedId)}`, {
            forceRefresh: true,
          }).catch(() => null),
        ]).catch(() => null)
      : Promise.resolve(null);
    let stored: FlockProfile[] = [];
    try {
      // Shed-scoped archive only. The old global key is NOT read:
      // it could hold another shed's flocks (shed isolation rule).
      const raw = await AsyncStorage.getItem(archiveKeyFor(shedId));
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) stored = parsed;
    } catch {
      stored = [];
    }
    // Normalize archive flocks: mortality count from the stored total
    // or the last weekly row; lifted is whatever else left the shed
    // (placed - mortality - remaining), never counted as mortality.
    const archive: FlockProfile[] = stored
      .filter((f) => !(Number(f.chicksPlaced) === 19888 && f.id === "flock-14"))
      .map((f) => {
        const lastWeek = f.weeklyData?.[f.weeklyData.length - 1];
        const mort =
          f.totalMortality != null
            ? Number(f.totalMortality)
            : lastWeek
              ? Number(lastWeek.totalMort)
              : undefined;
        const lifted =
          f.totalLifted != null
            ? Number(f.totalLifted)
            : mort != null
              ? Math.max(
                  0,
                  Number(f.chicksPlaced || 0) -
                    mort -
                    Number(f.currentOrFinalBirds || 0),
                )
              : undefined;
        return { ...f, totalMortality: mort, totalLifted: lifted };
      });

    let liveFlock: FlockProfile | null = null;
    let serverOk = false;
    try {
      if (shedId) {
        const serverRes = await serverPromise;
        const [shedRes, dailyRes] = serverRes || [null, null];
        serverOk = Boolean(shedRes?.success);
        const batch =
          shedRes?.data?.activeBatch || shedRes?.data?.currentBatch;
        if (batch?.chicksPlaced) {
          const batchId = String(batch.id || batch._id || `live-${shedId}`);
          const placeISO = String(batch.placementDate || "").slice(0, 10);
          const age = placeISO
            ? flockDayFromPlacement(getTodayISO(), placeISO)
            : Number(batch.ageInDays) || 1;
          const placed = Number(batch.chicksPlaced) || 0;

          const dailyRecords = Array.isArray(dailyRes?.data)
            ? dailyRes.data
            : Array.isArray(dailyRes?.data?.records)
              ? dailyRes.data.records
              : [];
          const summary = summarizeFlock(dailyRecords, {
            batchId,
            shedId,
            placementDate: placeISO || undefined,
            chicksPlaced: placed,
            ageInDays: age,
            todayStr: getTodayISO(),
          });
          // Server summary (same summarizeFlock, plus sales-lifted
          // birds daily records never carry) is the one source when
          // present; the client summary is the fallback/weekly base.
          const serverMort =
            batch.cumulativeMortality != null
              ? Number(batch.cumulativeMortality)
              : null;
          const totalMortality = serverMort ?? summary.totalMortality;
          const serverRemaining =
            batch.birdsRemaining != null
              ? Number(batch.birdsRemaining)
              : null;
          const liftedFromServer =
            serverRemaining != null
              ? Math.max(0, placed - totalMortality - serverRemaining)
              : 0;
          const totalLifted =
            serverRemaining != null ? liftedFromServer : summary.totalLifted;
          const remaining = Math.max(
            0,
            placed - totalMortality - totalLifted,
          );

          // Weigh-in samples saved on this phone for this flock are
          // kept; only the bird counts are replaced by the live summary.
          const storedSame = archive.find((f) => f.id === batchId);
          const samples = storedSame?.samples || [];
          const latestSample = [...samples].sort(
            (a, b) => b.ageInDays - a.ageInDays,
          )[0];
          const avgWeight = latestSample?.avgWeightGrams || 0;

          const feedBagsOf = (r: any) =>
            Number(r?.feedUsedBags) ||
            (Number(r?.feedUsedDayShiftBags) || 0) +
              (Number(r?.feedUsedNightShiftBags) || 0);
          const totalFeedBags = summary.records.reduce(
            (sum: number, r: any) => sum + feedBagsOf(r),
            0,
          );
          const liveWeightKg = (remaining * avgWeight) / 1000;
          const fcr =
            avgWeight > 0 && totalFeedBags > 0
              ? calculateTrueFCR(totalFeedBags, liveWeightKg, true)
              : 0;

          // Weekly cards rebuilt live from daily records (cumulative
          // mortality/feed/lifted at each week end), not archive rows.
          const weeklyData: FlockWeeklyRecord[] = [];
          const weekCount = Math.max(1, Math.ceil(age / 7));
          let prevCumMort = 0;
          let prevCumFeed = 0;
          for (let wk = 1; wk <= weekCount; wk++) {
            const weekEndDay = Math.min(wk * 7, age);
            const rowsThrough = summary.records.filter(
              (r: any) =>
                !placeISO ||
                flockDayFromPlacement(
                  String(r.date || "").slice(0, 10),
                  placeISO,
                ) <= weekEndDay,
            );
            const cumMort =
              wk === weekCount
                ? totalMortality
                : rowsThrough.reduce(
                    (sum: number, r: any) => sum + recordMortality(r),
                    0,
                  );
            const cumFeed = rowsThrough.reduce(
              (sum: number, r: any) => sum + feedBagsOf(r),
              0,
            );
            const cumLifted =
              wk === weekCount
                ? totalLifted
                : rowsThrough.reduce(
                    (sum: number, r: any) =>
                      sum + (Number(r.liftedBirds) || 0),
                    0,
                  );
            const sampleThrough = [...samples]
              .filter((x) => x.ageInDays <= weekEndDay)
              .sort((a, b) => b.ageInDays - a.ageInDays)[0];
            const row = calculateWeeklyFlockSummaryRow({
              weekNumber: wk,
              ageDays: weekEndDay,
              totalChicksPlaced: placed,
              currentCumulativeFeedBags: cumFeed,
              previousCumulativeFeedBags: prevCumFeed,
              currentCumulativeMortality: cumMort,
              previousCumulativeMortality: prevCumMort,
              averageWeightGrams: sampleThrough?.avgWeightGrams || 0,
              totalLiftedBirds: cumLifted,
            });
            weeklyData.push({
              weekTitle: `Week ${wk}`,
              weekTitleUr: `Hafta ${wk}`,
              day: weekEndDay,
              totalChicks: row.totalChicks,
              remainingChicks: row.remainingChicks,
              weeklyFeedBags: row.weeklyFeedBags,
              totalFeedBags: row.totalFeedBags,
              weeklyMort: row.weeklyMortality,
              totalMort: row.totalMortality,
              avgWeightGrams: row.averageWeightGrams,
              totalWeightKg: row.totalWeightKg,
              fcrFarmMethod:
                row.farmMethodFcr > 0 ? String(row.farmMethodFcr) : "—",
              trueFcr: row.trueFcr > 0 ? String(row.trueFcr) : "—",
            });
            prevCumMort = cumMort;
            prevCumFeed = cumFeed;
          }

          liveFlock = {
            id: batchId,
            flockNumber: batch.batchNumber || "Active Flock",
            batchCode: batch.batchNumber || "ACTIVE",
            breed: batch.breed || "Cobb 500",
            placementDate: placeISO ? isoToFormattedDate(placeISO) : "—",
            year: placeISO
              ? Number(placeISO.slice(0, 4)) || new Date().getFullYear()
              : new Date().getFullYear(),
            status: "active",
            chicksPlaced: placed,
            currentOrFinalBirds: remaining,
            currentAgeDays: age,
            finalAvgWeightGrams: avgWeight,
            overallFcr: fcr > 0 ? String(fcr) : "—",
            totalMortality,
            totalLifted,
            weeklyData,
            samples,
          };
        }
      }
    } catch (e) {
      console.warn("Could not load live flock for weight", e);
    }

    setOffline(!serverOk);
    setLoading(false);
    if (liveFlock) {
      // Archive keeps closed flocks only; a stored "active" flock is
      // stale once the live summary is loaded.
      const merged = [
        liveFlock,
        ...archive.filter(
          (f) => f.id !== liveFlock!.id && f.status !== "active",
        ),
      ];
      setFlocksList(merged);
      setSelectedFlockId(liveFlock.id);
    } else {
      setFlocksList(archive);
      setSelectedFlockId(archive[0]?.id || "");
    }
  };

  useEffect(() => {
    loadStoredFlocks();
  }, [user?.assignedShedId, user?.id]);

  const persistFlocks = async (updated: FlockProfile[]) => {
    setFlocksList(updated);
    try {
      await AsyncStorage.setItem(
        archiveKeyFor(resolveWorkerShed(user).shedId),
        JSON.stringify(updated),
      );
    } catch (e) {
      console.warn("Error saving multi flock weights", e);
    }
  };

  // Selected Flock Details
  const selectedFlock =
    flocksList.find((f) => f.id === selectedFlockId) || flocksList[0] || null;

  // Filtered Flocks by Year
  const filteredFlocks = flocksList.filter((f) => {
    if (selectedYear === "all") return true;
    return String(f.year) === selectedYear;
  });

  // Target standard comparison for live sample form
  const currentAge = parseInt(ageInDays, 10) || 0;
  const currentWeight = parseInt(avgWeightGrams, 10) || 0;
  const comparison = compareWithTargetWeight(currentAge, currentWeight);

  // Save new weight sample for the active flock
  const handleSaveWeight = async () => {
    if (!selectedFlock) {
      showDialog(
        tx("No Flock", "Koi Flock Nahi"),
        tx("No flock selected. Load an active batch first.", "Koi flock muntakhib nahi. Pehle active batch load karein."),
      );
      return;
    }

    const age = parseInt(ageInDays, 10);
    const size = parseInt(sampleSize, 10);
    const weight = parseInt(avgWeightGrams, 10);

    if (!age || !size || !weight) {
      showDialog(tx("Error", "Ghalti"), tx("Please fill in valid numbers", "Sahih numbers darj karein"));
      return;
    }

    setSubmitting(true);
    const todayStr = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    const newSample: WeightSampleItem = {
      id: `sample-${Date.now()}`,
      date: todayStr,
      ageInDays: age,
      sampleSize: size,
      avgWeightGrams: weight,
      targetWeightGrams: comparison.targetGrams,
      deviationGrams: comparison.deviationGrams,
      status: comparison.performanceStatus,
      notes: notes.trim() || undefined,
    };

    const updated = flocksList.map((flock) => {
      if (flock.id === selectedFlock.id) {
        return {
          ...flock,
          finalAvgWeightGrams: weight,
          samples: [newSample, ...(flock.samples || [])],
        };
      }
      return flock;
    });

    await persistFlocks(updated);

    // Queue server sync (WEIGHT_RECORD) — enqueue failure is a save
    // failure, never a success toast. Deterministic id replaces the
    // queued payload on re-save (sampleSize/notes edits included).
    let weightSyncState: "synced" | "pending";
    try {
      const { shedId } = resolveWorkerShed(user);
      const dateISO = getTodayISO();
      const queued = await OfflineStore.enqueueMutation(
        "WEIGHT_RECORD",
        "CREATE",
        {
          batchId: selectedFlock.id,
          shedId: shedId || undefined,
          date: dateISO,
          ageInDays: age,
          sampleSize: size,
          averageWeightGrams: weight,
          targetWeightGrams: comparison.targetGrams,
          deviationGrams: comparison.deviationGrams,
          notes: notes.trim() || undefined,
          id: newSample.id,
        },
        `weight_${selectedFlock.id}_${dateISO}_${age}`,
      );
      weightSyncState = await syncAndConfirm(
        syncWithServer,
        API_BASE_URL,
        token,
        user?.id,
        queued.clientMutationId,
      );
    } catch (e: any) {
      setSubmitting(false);
      showToast({
        type: "error",
        title: tx("Save Failed", "Save Nahi Hua"),
        message: e?.message || tx("Weight entry queue mein save nahi hui.", "Weight entry queue mein save nahi hui."),
      });
      return;
    }

    setSubmitting(false);
    setShowSampleForm(false);
    setNotes("");

    showToast({
      type: weightSyncState === "synced" ? "success" : "warning",
      title: tx("Sample Weight Saved!", "Sample Wazan Mehfooz!"),
      message: tx(
        `${weight}g sample recorded for ${selectedFlock.flockNumber} (Day ${age}).${weightSyncState === "synced" ? " Server par sync ho gaya." : " Sync pending hai."}`,
        `${selectedFlock.flockNumber} ke Din ${age} ka sample wazan ${weight}g mehfooz ho gaya.${weightSyncState === "synced" ? " Server par sync ho gaya." : " Sync pending hai."}`
      ),
    });
  };

  // Distinct Years in database
  const yearsList = ["all", ...Array.from(new Set(flocksList.map((f) => String(f.year))))];

  if (loading) {
    return (
      <LoadingScreen
        message={tx("Loading from server…", "Server se load ho raha hai…")}
      />
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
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
            loadStoredFlocks().finally(() => setRefreshing(false));
          }}
          colors={[colors.primary]}
        />
      }
    >
      {/* ========================================================================= */}
      {offline && (
        <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: "600", marginBottom: 8 }}>
          {tx(
            "Offline — showing flock data saved on phone, it may be old.",
            "Offline — phone par saved flock data dikh raha hai, purana ho sakta hai.",
          )}
        </Text>
      )}
      {/* 1. TOP HEADER & MULTI-YEAR CONTROLS */}
      {/* ========================================================================= */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <MaterialCommunityIcons name="scale-bathroom" size={24} color={colors.primary} />
            <Text style={[styles.title, { color: colors.text, fontSize: typography.sizes.lg, fontWeight: typography.weights.bold }]}>
              {tx("Flock Growth & Weight History", "Flock Wazan Aur Taraqqi Khata")}
            </Text>
          </View>

        </View>

        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <TouchableOpacity
            onPress={() => setShowSampleForm(true)}
            style={[
              styles.actionBtn,
              {
                backgroundColor: colors.primary,
                borderColor: colors.primary,
              },
            ]}
          >
            <Ionicons name="add-circle-outline" size={16} color="#FFFFFF" style={{ marginRight: 5 }} />
            <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 12 }}>
              {tx("Record Sample", "Sample Wazan")}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ========================================================================= */}
      {/* 2. YEAR FILTER & FLOCK ARCHIVE SELECTOR */}
      {/* ========================================================================= */}
      <View style={{ marginBottom: 12 }}>
        {/* Year Filter Chips */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
          <Ionicons name="filter" size={14} color={colors.textSecondary} />
          <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginRight: 4 }}>
            {tx("YEAR:", "SAAL:")}
          </Text>
          {yearsList.map((y) => {
            const isSelected = selectedYear === y;
            const count = flocksList.filter((f) => y === "all" || String(f.year) === y).length;
            return (
              <TouchableOpacity
                key={y}
                onPress={() => setSelectedYear(y)}
                style={[
                  styles.yearChip,
                  {
                    backgroundColor: isSelected ? colors.primary : colors.surface,
                    borderColor: isSelected ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: "700", color: isSelected ? "#FFFFFF" : colors.text }}>
                  {y === "all" ? tx("All Flocks", "Tamam Flocks") : y} ({count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Horizontal Flock Selection Carousel */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
          {filteredFlocks.map((flock) => {
            const isSelected = flock.id === (selectedFlock?.id ?? "");
            return (
              <TouchableOpacity
                key={flock.id}
                onPress={() => setSelectedFlockId(flock.id)}
                activeOpacity={0.8}
                style={[
                  styles.flockSelectCard,
                  {
                    backgroundColor: isSelected ? (mode === "dark" ? "rgba(37, 99, 235, 0.18)" : "#EFF6FF") : colors.card,
                    borderColor: isSelected ? colors.primary : colors.border,
                    borderWidth: isSelected ? 2 : 1,
                  },
                ]}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                  <Text style={{ fontSize: 13, fontWeight: "800", color: isSelected ? colors.primary : colors.text }}>
                    {flock.flockNumber}
                  </Text>
                  <Badge
                    label={flock.status === "active" ? tx("ACTIVE", "JAARI") : tx("CLOSED", "MUKAMMAL")}
                    variant={flock.status === "active" ? "success" : "neutral"}
                    size="sm"
                  />
                </View>

                <Text style={{ fontSize: 11, color: colors.textSecondary, marginBottom: 2 }}>
                  {flock.breed} • {flock.placementDate}
                </Text>

                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4, paddingTop: 4, borderTopWidth: 0.5, borderTopColor: colors.border }}>
                  <Text style={{ fontSize: 10, color: colors.textMuted }}>
                    {flock.chicksPlaced.toLocaleString()} {tx("chicks", "choozay")}
                  </Text>
                  <Text style={{ fontSize: 10, fontWeight: "700", color: "#059669" }}>
                    {flock.finalAvgWeightGrams}g • FCR {flock.overallFcr}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {!selectedFlock ? (
        <Card
          style={{
            padding: 24,
            alignItems: "center",
            borderColor: colors.border,
            marginBottom: 14,
          }}
        >
          <MaterialCommunityIcons
            name="bird"
            size={32}
            color={colors.textMuted}
            style={{ marginBottom: 8 }}
          />
          <Text
            style={{
              fontSize: 14,
              fontWeight: "700",
              color: colors.textSecondary,
              textAlign: "center",
            }}
          >
            {tx(
              "No flock records yet. Pull to refresh or record samples after batch placement.",
              "Abhi koi flock record nahi. Refresh karein ya batch placement ke baad sample darj karein.",
            )}
          </Text>
        </Card>
      ) : (
        <>
      {/* ========================================================================= */}
      {/* 3. SELECTED FLOCK PERFORMANCE KPI BANNER */}
      {/* ========================================================================= */}
      <View
        style={[
          styles.flockBanner,
          {
            backgroundColor: colors.card,
            borderColor: selectedFlock.status === "active" ? "#10B981" : colors.border,
            borderLeftColor: selectedFlock.status === "active" ? "#059669" : colors.primary,
          },
        ]}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
          <View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <MaterialCommunityIcons name="bird" size={20} color={colors.primary} />
              <Text style={{ fontSize: 16, fontWeight: "800", color: colors.text }}>
                {selectedFlock.flockNumber} — {selectedFlock.breed}
              </Text>
            </View>
            <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
              {tx("Placement:", "Shuru:")} {selectedFlock.placementDate} • {selectedFlock.status === "active" ? tx(`Day ${selectedFlock.currentAgeDays} (In Progress)`, `Din ${selectedFlock.currentAgeDays} (Jaari)`) : tx(`Harvested on Day ${selectedFlock.currentAgeDays}`, `Din ${selectedFlock.currentAgeDays} Par Farokht`)}
            </Text>
          </View>

          <View style={{ flexDirection: "row", gap: 6 }}>
            <Badge
              label={selectedFlock.status === "active" ? tx("CURRENT BATCH", "MOJOODA FLOCK") : tx("COMPLETED FLOCK", "PURANA FLOCK")}
              variant={selectedFlock.status === "active" ? "success" : "neutral"}
              size="sm"
            />
          </View>
        </View>

        {/* 4 KPI Cards for the chosen flock */}
        <View style={styles.kpiGrid}>
          <View style={[styles.kpiBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={styles.kpiLabel}>{tx("CHICKS PLACED", "KUL CHOOZAY")}</Text>
            <Text style={[styles.kpiValue, { color: colors.text }]}>
              {selectedFlock.chicksPlaced.toLocaleString()}
            </Text>
            <Text style={{ fontSize: 10, color: "#059669", fontWeight: "600" }}>
              {selectedFlock.currentOrFinalBirds.toLocaleString()} {selectedFlock.status === "active" ? tx("Live Birds", "Zinda") : tx("Sold", "Farokht")}
            </Text>
          </View>

          <View style={[styles.kpiBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={styles.kpiLabel}>{tx("AVERAGE WEIGHT", "AUSAT WAZAN")}</Text>
            <Text style={[styles.kpiValue, { color: "#2563EB" }]}>
              {selectedFlock.finalAvgWeightGrams}g
            </Text>
            <Text style={{ fontSize: 10, color: colors.textSecondary }}>
              Day {selectedFlock.currentAgeDays} {selectedFlock.status === "active" ? tx("Current", "Mojooda") : tx("Final", "Akhri")}
            </Text>
          </View>

          <View style={[styles.kpiBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={styles.kpiLabel}>{tx("OVERALL F.C.R", "KUL F.C.R")}</Text>
            <Text style={[styles.kpiValue, { color: "#D97706" }]}>
              {selectedFlock.overallFcr}
            </Text>
            <Text style={{ fontSize: 10, color: colors.textSecondary }}>
              {tx("Feed : Live Weight", "Feed : Zinda Wazan")}
            </Text>
          </View>

          <View style={[styles.kpiBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={styles.kpiLabel}>{tx("LIVABILITY %", "ZINDA BACHAT %")}</Text>
            <Text style={[styles.kpiValue, { color: "#059669" }]}>
              {selectedFlock.totalMortality != null
                ? `${calculateLivabilityPercent(
                    selectedFlock.chicksPlaced,
                    selectedFlock.currentOrFinalBirds,
                    selectedFlock.totalLifted || 0,
                  ).toFixed(1)}%`
                : "—"}
            </Text>
            {/* Mortality is a bird count, never a %; lifted birds are
                sold, not dead, and are shown separately. */}
            <Text style={{ fontSize: 10, color: "#DC2626", fontWeight: "600" }}>
              {selectedFlock.totalMortality != null
                ? `${selectedFlock.totalMortality.toLocaleString()} ${tx("Mortality", "Amwaat")}`
                : tx("Mortality —", "Amwaat —")}
              {selectedFlock.totalLifted
                ? ` • ${selectedFlock.totalLifted.toLocaleString()} ${tx("Lifted", "Uthaye")}`
                : ""}
            </Text>
          </View>
        </View>
      </View>

      {/* ========================================================================= */}
      {/* 4. RECORD SAMPLE FORM (POP-UP) */}
      {/* ========================================================================= */}
      <FormModal
        visible={showSampleForm}
        title={tx(`Record Weight Sample (${selectedFlock.flockNumber})`, `Sample Wazan Darj Karein (${selectedFlock.flockNumber})`)}
        onClose={() => setShowSampleForm(false)}
      >
        <Card style={{ marginBottom: 14, backgroundColor: colors.card, borderColor: colors.primary, borderWidth: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
            <MaterialCommunityIcons name="scale" size={18} color={colors.primary} />
            <Text style={{ fontSize: 14, fontWeight: "700", color: colors.primary }}>
              {tx(`Record Weight Sample (${selectedFlock.flockNumber})`, `Sample Wazan Darj Karein (${selectedFlock.flockNumber})`)}
            </Text>
          </View>

          <View style={{ flexDirection: "row", gap: 10, marginBottom: 4 }}>
            <View style={{ flex: 1 }}>
              <Input
                label={tx("Age in Days", "Umar (Dino Mein)")}
                placeholder="1"
                value={ageInDays}
                onChangeText={setAgeInDays}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label={tx("Sample Size (Birds)", "Sample Choozay")}
                placeholder="50"
                value={sampleSize}
                onChangeText={setSampleSize}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label={tx("Avg Weight (Grams)", "Ausat Wazan (Grams)")}
                placeholder=""
                value={avgWeightGrams}
                onChangeText={setAvgWeightGrams}
                keyboardType="numeric"
              />
            </View>
          </View>

          {/* Standard Breed Target Comparison */}
          {comparison && (
            <View
              style={[
                styles.comparisonBox,
                {
                  backgroundColor:
                    comparison.performanceStatus === "above_target"
                      ? (mode === "dark" ? "rgba(16, 185, 129, 0.15)" : "#ECFDF5")
                      : comparison.performanceStatus === "below_target"
                        ? (mode === "dark" ? "rgba(239, 68, 68, 0.15)" : "#FEF2F2")
                        : (mode === "dark" ? "rgba(59, 130, 246, 0.15)" : "#EFF6FF"),
                  borderColor:
                    comparison.performanceStatus === "above_target"
                      ? "#10B981"
                      : comparison.performanceStatus === "below_target"
                        ? "#EF4444"
                        : "#3B82F6",
                },
              ]}
            >
              <Text
                style={{
                  fontWeight: "700",
                  fontSize: 12,
                  color:
                    comparison.performanceStatus === "above_target"
                      ? (mode === "dark" ? "#6EE7B7" : "#047857")
                      : comparison.performanceStatus === "below_target"
                        ? (mode === "dark" ? "#FCA5A5" : "#B91C1C")
                        : (mode === "dark" ? "#93C5FD" : "#1D4ED8"),
                }}
              >
                Cobb 500 Standard (Day {currentAge}): {comparison.targetGrams}g •{" "}
                {comparison.performanceStatus === "above_target"
                  ? tx(`+${comparison.deviationGrams}g Above Target`, `+${comparison.deviationGrams}g Target Se Aage`)
                  : comparison.performanceStatus === "below_target"
                    ? tx(`${comparison.deviationGrams}g Below Target`, `${comparison.deviationGrams}g Target Se Peeche`)
                    : tx("On Target", "Target Ke Barabar")}
              </Text>
            </View>
          )}

          <Input
            label={tx("Notes", "Notes")}
            placeholder={tx("e.g. Weigh-in from front and back shed sections...", "Wazan ke mutaliq koi note...")}
            value={notes}
            onChangeText={setNotes}
          />

          <View style={{ marginTop: 8 }}>
            <Button
              title={submitting ? tx("Saving...", "Mehfooz Ho Raha Hai...") : tx("Save Weight Sample", "Sample Wazan Mehfooz Karein")}
              onPress={handleSaveWeight}
              loading={submitting}
              size="md"
            />
          </View>
        </Card>
      </FormModal>

      {/* ========================================================================= */}
      {/* 5. TABS: WEEKLY PROGRESSION vs WEIGH-IN SAMPLES */}
      {/* ========================================================================= */}
      <View style={{ borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: 12 }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ flexDirection: "row", minWidth: "100%" }}
        >
          <TouchableOpacity
            onPress={() => setActiveSubTab("weekly")}
            style={[
              styles.subTabItem,
              activeSubTab === "weekly" && { borderBottomColor: colors.primary, borderBottomWidth: 3 },
            ]}
          >
            <Ionicons
              name="calendar-outline"
              size={15}
              color={activeSubTab === "weekly" ? colors.primary : colors.textSecondary}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{
                fontSize: 13,
                fontWeight: activeSubTab === "weekly" ? "800" : "600",
                color: activeSubTab === "weekly" ? colors.primary : colors.textSecondary,
              }}
            >
              {tx("Weekly Growth", "Haftawar Khata")} ({selectedFlock.weeklyData.length} {tx("Weeks", "Hafte")})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveSubTab("samples")}
            style={[
              styles.subTabItem,
              activeSubTab === "samples" && { borderBottomColor: colors.primary, borderBottomWidth: 3 },
            ]}
          >
            <Ionicons
              name="list-outline"
              size={15}
              color={activeSubTab === "samples" ? colors.primary : colors.textSecondary}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{
                fontSize: 13,
                fontWeight: activeSubTab === "samples" ? "800" : "600",
                color: activeSubTab === "samples" ? colors.primary : colors.textSecondary,
              }}
            >
              {tx("Sample Weigh-Ins", "Sample Wazan Record")} ({selectedFlock.samples?.length || 0})
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* ========================================================================= */}
      {/* SUB-VIEW 1: 6 WEEKLY FLOCK DETAIL CARDS (NOTEBOOK REGISTER FORMAT) */}
      {/* ========================================================================= */}
      {activeSubTab === "weekly" && (
        <View style={styles.weeklyGrid}>
          {selectedFlock.weeklyData.map((week) => {
            const isCurrentWeek =
              selectedFlock.status === "active" &&
              week.day === selectedFlock.currentAgeDays;
            return (
              <View
                key={week.weekTitle}
                style={[
                  styles.weekCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: isCurrentWeek ? "#059669" : colors.border,
                    borderRadius: borderRadius.md,
                  },
                ]}
              >
                {/* Header Banner */}
                <View
                  style={[
                    styles.weekHeaderBanner,
                    {
                      backgroundColor: isCurrentWeek ? "#059669" : (mode === "dark" ? colors.surface : "#1E293B"),
                    },
                  ]}
                >
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <MaterialCommunityIcons name="calendar-check" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
                    <Text style={styles.weekHeaderText}>
                      {tx(week.weekTitle, week.weekTitleUr)} ({tx(`Day ${week.day}`, `Din ${week.day}`)})
                    </Text>
                  </View>
                  {isCurrentWeek && (
                    <Badge label={tx("Current Week", "Mojooda Hafta")} variant="success" size="sm" />
                  )}
                </View>

                {/* Metrics Breakdown (Ruled Lines) */}
                <View style={styles.metricsList}>
                  <View style={[styles.metricRow, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{tx("Total Chicks:", "Kul Choozay:")}</Text>
                    <Text style={[styles.metricValBold, { color: colors.text }]}>{week.totalChicks.toLocaleString()}</Text>
                  </View>

                  <View style={[styles.metricRow, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{tx("Remaining Chicks:", "Baqi Choozay:")}</Text>
                    <Text style={[styles.metricValBold, { color: "#059669" }]}>{week.remainingChicks.toLocaleString()}</Text>
                  </View>

                  <View style={[styles.metricRow, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{tx("Weekly Feed:", "Haftawar Feed:")}</Text>
                    <Text style={[styles.metricVal, { color: colors.text }]}>{week.weeklyFeedBags} {tx("bags", "borian")}</Text>
                  </View>

                  <View style={[styles.metricRow, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{tx("Total Feed:", "Kul Feed:")}</Text>
                    <Text style={[styles.metricValBold, { color: colors.text }]}>{week.totalFeedBags} {tx("bags", "borian")}</Text>
                  </View>

                  <View style={[styles.metricRow, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{tx("Weekly Mortality:", "Haftawar Amwaat:")}</Text>
                    <Text style={[styles.metricVal, { color: "#DC2626" }]}>{week.weeklyMort} {tx("birds", "choozay")}</Text>
                  </View>

                  <View style={[styles.metricRow, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{tx("Total Mortality:", "Kul Amwaat:")}</Text>
                    <Text style={[styles.metricValBold, { color: "#B91C1C" }]}>{week.totalMort} {tx("birds", "choozay")}</Text>
                  </View>

                  <View style={[styles.metricRow, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{tx("Average Weight:", "Ausat Wazan:")}</Text>
                    <Text style={[styles.metricValBold, { color: "#2563EB", fontSize: 13 }]}>{week.avgWeightGrams} {tx("grams", "grams")}</Text>
                  </View>

                  <View style={[styles.metricRow, { borderBottomColor: colors.border }]}>
                    <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{tx("Total Weight (Live):", "Kul Zinda Wazan:")}</Text>
                    <Text style={[styles.metricValBold, { color: colors.text }]}>{week.totalWeightKg.toLocaleString()} kg</Text>
                  </View>

                  {/* FCR Box */}
                  <View
                    style={[
                      styles.fcrRowBox,
                      {
                        backgroundColor: mode === "dark" ? "rgba(245, 158, 11, 0.15)" : "#FEF3C7",
                        borderColor: mode === "dark" ? "#B45309" : "#F59E0B",
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 10, fontWeight: "700", color: mode === "dark" ? "#FDE68A" : "#92400E" }}>
                        {tx("F.C.R (Farm Method):", "F.C.R (Farm Tariqa):")}
                      </Text>
                      <Text style={{ fontSize: 14, fontWeight: "800", color: mode === "dark" ? "#FEF3C7" : "#78350F" }}>
                        {week.fcrFarmMethod}
                      </Text>
                      <Text style={{ fontSize: 9, color: mode === "dark" ? "#FCD34D" : "#B45309" }}>
                        {tx("Live weight ÷ Bags", "Zinda wazan ÷ Borian")}
                      </Text>
                    </View>

                    <View style={{ borderLeftWidth: 1, borderColor: mode === "dark" ? "#B45309" : "#D97706", paddingLeft: 8 }}>
                      <Text style={{ fontSize: 10, fontWeight: "700", color: mode === "dark" ? "#FDE68A" : "#92400E" }}>
                        {tx("True FCR:", "Asal FCR:")}
                      </Text>
                      <Text style={{ fontSize: 14, fontWeight: "800", color: mode === "dark" ? "#6EE7B7" : "#059669" }}>
                        {week.trueFcr}
                      </Text>
                      <Text style={{ fontSize: 9, color: mode === "dark" ? "#A7F3D0" : "#047857" }}>
                        {tx("Feed ÷ Live weight", "Feed ÷ Zinda wazan")}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* ========================================================================= */}
      {/* SUB-VIEW 2: SAMPLE WEIGH-INS LIST */}
      {/* ========================================================================= */}
      {activeSubTab === "samples" && (
        <View style={{ gap: 8 }}>
          {selectedFlock.samples && selectedFlock.samples.length > 0 ? (
            selectedFlock.samples.map((s) => (
              <Card key={s.id} style={{ padding: 12, borderColor: colors.border, overflow: "hidden" }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
                    <Ionicons name="scale-outline" size={17} color={colors.primary} />
                    <Text style={{ fontSize: 14, fontWeight: "800", color: colors.text }}>
                      Day {s.ageInDays} • {s.date}
                    </Text>
                  </View>
                  <Badge
                    label={
                      s.status === "above_target"
                        ? `+${s.deviationGrams}g Target Se Aage`
                        : s.status === "below_target"
                          ? `-${s.deviationGrams}g Target Se Peeche`
                          : "On Target"
                    }
                    variant={s.status === "above_target" ? "success" : s.status === "below_target" ? "danger" : "info"}
                    size="sm"
                  />
                </View>

                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
                  <View style={[styles.sampleStatChip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                      {tx("Avg Weight:", "Ausat Wazan:")}{" "}
                      <Text style={{ fontWeight: "800", color: "#2563EB" }}>{s.avgWeightGrams}g</Text>
                    </Text>
                  </View>
                  <View style={[styles.sampleStatChip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                      {tx("Breed Target:", "Breed Target:")}{" "}
                      <Text style={{ fontWeight: "700", color: colors.text }}>{s.targetWeightGrams}g</Text>
                    </Text>
                  </View>
                  <View style={[styles.sampleStatChip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                      {tx("Sample Size:", "Sample Choozay:")}{" "}
                      <Text style={{ fontWeight: "700", color: colors.text }}>{s.sampleSize} {tx("birds", "choozay")}</Text>
                    </Text>
                  </View>
                </View>

                {s.notes && (
                  <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 6, fontStyle: "italic" }}>
                    "{s.notes}"
                  </Text>
                )}
              </Card>
            ))
          ) : (
            <Card style={{ padding: 24, alignItems: "center", borderColor: colors.border }}>
              <Ionicons name="clipboard-outline" size={32} color={colors.textMuted} style={{ marginBottom: 6 }} />
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontWeight: "600" }}>
                {tx("No weight samples logged yet for this flock.", "Is flock ke liye abhi koi sample wazan darj nahi hua.")}
              </Text>
              <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 4 }}>
                {tx("Click 'Record Sample' above to record a new weigh-in.", "Ooper 'Sample Wazan' par click karke naya sample darj karein.")}
              </Text>
            </Card>
          )}
        </View>
      )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 90,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 12,
  },
  title: {},
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  yearChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
  },
  flockSelectCard: {
    minWidth: 180,
    maxWidth: 220,
    padding: 10,
    borderRadius: 10,
  },
  flockBanner: {
    borderWidth: 1.5,
    borderLeftWidth: 5,
    borderRadius: 10,
    padding: 14,
    marginBottom: 14,
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 8,
  },
  kpiBox: {
    width: "48.5%",
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: "#94A3B8",
    marginBottom: 2,
    textAlign: "center",
    letterSpacing: 0.3,
  },
  kpiValue: {
    fontSize: 16,
    fontWeight: "800",
    marginVertical: 2,
  },
  subTabBar: {
    flexDirection: "row",
    marginBottom: 12,
  },
  subTabItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: -1,
  },
  sampleStatChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  comparisonBox: {
    borderWidth: 1,
    borderRadius: 6,
    padding: 8,
    marginVertical: 6,
  },
  weeklyGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  weekCard: {
    flex: 1,
    minWidth: 260,
    borderWidth: 1.5,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  weekHeaderBanner: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  weekHeaderText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 13,
  },
  metricsList: {
    padding: 10,
  },
  metricRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
    borderBottomWidth: 0.5,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: "500",
  },
  metricVal: {
    fontSize: 12,
    fontWeight: "600",
  },
  metricValBold: {
    fontSize: 12,
    fontWeight: "800",
  },
  fcrRowBox: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: 6,
    padding: 8,
    marginTop: 8,
    alignItems: "center",
  },
});
