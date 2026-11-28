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
import { Button, Card, Badge, Input, showToast } from "../../src/components/ui";
import { MaterialCommunityIcons, Ionicons } from "@expo/vector-icons";
import { compareWithTargetWeight } from "@broiler/shared";
import { useTranslation } from "react-i18next";
import AsyncStorage from "@react-native-async-storage/async-storage";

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
  weeklyData: FlockWeeklyRecord[];
  samples: WeightSampleItem[];
}

// ---------------------------------------------------------------------------
// DEFAULT MULTI-YEAR FLOCK ARCHIVE (COBB 500, ROSS 308, HUBBARD OVER 2025-2026)
// ---------------------------------------------------------------------------
export const DEFAULT_FLOCKS_DATABASE: FlockProfile[] = [
  {
    id: "flock-14",
    flockNumber: "Flock #14",
    batchCode: "FLOCK-2026-14",
    breed: "Cobb 500",
    placementDate: "27-Oct-2026",
    year: 2026,
    status: "active",
    chicksPlaced: 19888,
    currentOrFinalBirds: 19135,
    currentAgeDays: 28,
    finalAvgWeightGrams: 1404,
    overallFcr: "1.36",
    weeklyData: [
      {
        weekTitle: "1st Week",
        weekTitleUr: "Pehla Hafta",
        day: 7,
        totalChicks: 19888,
        remainingChicks: 19744,
        weeklyFeedBags: 63,
        totalFeedBags: 63,
        weeklyMort: 144,
        totalMort: 144,
        avgWeightGrams: 200,
        totalWeightKg: 3948.8,
        fcrFarmMethod: "62.67",
        trueFcr: "0.80",
      },
      {
        weekTitle: "2nd Week",
        weekTitleUr: "Doosra Hafta",
        day: 14,
        totalChicks: 19888,
        remainingChicks: 19666,
        weeklyFeedBags: 147,
        totalFeedBags: 210,
        weeklyMort: 79,
        totalMort: 223,
        avgWeightGrams: 493,
        totalWeightKg: 9695.3,
        fcrFarmMethod: "46.16",
        trueFcr: "1.08",
      },
      {
        weekTitle: "3rd Week",
        weekTitleUr: "Teesra Hafta",
        day: 21,
        totalChicks: 19888,
        remainingChicks: 19582,
        weeklyFeedBags: 226,
        totalFeedBags: 436,
        weeklyMort: 84,
        totalMort: 307,
        avgWeightGrams: 883,
        totalWeightKg: 17290.9,
        fcrFarmMethod: "39.65",
        trueFcr: "1.26",
      },
      {
        weekTitle: "4th Week",
        weekTitleUr: "Chautha Hafta",
        day: 28,
        totalChicks: 19888,
        remainingChicks: 19135,
        weeklyFeedBags: 293,
        totalFeedBags: 729,
        weeklyMort: 447,
        totalMort: 754,
        avgWeightGrams: 1404,
        totalWeightKg: 26865.5,
        fcrFarmMethod: "36.85",
        trueFcr: "1.36",
      },
      {
        weekTitle: "5th Week (Projected)",
        weekTitleUr: "Panchwan Hafta (Andaza)",
        day: 35,
        totalChicks: 19888,
        remainingChicks: 18850,
        weeklyFeedBags: 320,
        totalFeedBags: 1049,
        weeklyMort: 285,
        totalMort: 1039,
        avgWeightGrams: 2020,
        totalWeightKg: 38077.0,
        fcrFarmMethod: "34.40",
        trueFcr: "1.48",
      },
      {
        weekTitle: "6th Week (Harvest Target)",
        weekTitleUr: "Chhata Hafta (Tayari Target)",
        day: 42,
        totalChicks: 19888,
        remainingChicks: 18550,
        weeklyFeedBags: 345,
        totalFeedBags: 1394,
        weeklyMort: 300,
        totalMort: 1339,
        avgWeightGrams: 2450,
        totalWeightKg: 45447.5,
        fcrFarmMethod: "28.10",
        trueFcr: "1.65",
      },
    ],
    samples: [
      {
        id: "s-14-1",
        date: "03-Nov-2026",
        ageInDays: 7,
        sampleSize: 50,
        avgWeightGrams: 200,
        targetWeightGrams: 195,
        deviationGrams: 5,
        status: "above_target",
        notes: "Good early brooding weight",
      },
      {
        id: "s-14-2",
        date: "10-Nov-2026",
        ageInDays: 14,
        sampleSize: 60,
        avgWeightGrams: 493,
        targetWeightGrams: 480,
        deviationGrams: 13,
        status: "above_target",
        notes: "Vaccine day weigh-in",
      },
      {
        id: "s-14-3",
        date: "17-Nov-2026",
        ageInDays: 21,
        sampleSize: 60,
        avgWeightGrams: 883,
        targetWeightGrams: 870,
        deviationGrams: 13,
        status: "above_target",
        notes: "Consistent uniform flock",
      },
      {
        id: "s-14-4",
        date: "24-Nov-2026",
        ageInDays: 28,
        sampleSize: 70,
        avgWeightGrams: 1404,
        targetWeightGrams: 1390,
        deviationGrams: 14,
        status: "above_target",
        notes: "Strong weekly gain achieved",
      },
    ],
  },
  {
    id: "flock-13",
    flockNumber: "Flock #13",
    batchCode: "FLOCK-2026-13",
    breed: "Ross 308",
    placementDate: "01-Sep-2026",
    closeDate: "13-Oct-2026",
    year: 2026,
    status: "closed",
    chicksPlaced: 20000,
    currentOrFinalBirds: 18920,
    currentAgeDays: 42,
    finalAvgWeightGrams: 2420,
    overallFcr: "1.58",
    weeklyData: [
      {
        weekTitle: "1st Week",
        weekTitleUr: "Pehla Hafta",
        day: 7,
        totalChicks: 20000,
        remainingChicks: 19850,
        weeklyFeedBags: 64,
        totalFeedBags: 64,
        weeklyMort: 150,
        totalMort: 150,
        avgWeightGrams: 198,
        totalWeightKg: 3930.3,
        fcrFarmMethod: "61.41",
        trueFcr: "0.81",
      },
      {
        weekTitle: "2nd Week",
        weekTitleUr: "Doosra Hafta",
        day: 14,
        totalChicks: 20000,
        remainingChicks: 19760,
        weeklyFeedBags: 145,
        totalFeedBags: 209,
        weeklyMort: 90,
        totalMort: 240,
        avgWeightGrams: 485,
        totalWeightKg: 9583.6,
        fcrFarmMethod: "45.85",
        trueFcr: "1.09",
      },
      {
        weekTitle: "3rd Week",
        weekTitleUr: "Teesra Hafta",
        day: 21,
        totalChicks: 20000,
        remainingChicks: 19680,
        weeklyFeedBags: 220,
        totalFeedBags: 429,
        weeklyMort: 80,
        totalMort: 320,
        avgWeightGrams: 875,
        totalWeightKg: 17220.0,
        fcrFarmMethod: "40.14",
        trueFcr: "1.25",
      },
      {
        weekTitle: "4th Week",
        weekTitleUr: "Chautha Hafta",
        day: 28,
        totalChicks: 20000,
        remainingChicks: 19350,
        weeklyFeedBags: 290,
        totalFeedBags: 719,
        weeklyMort: 330,
        totalMort: 650,
        avgWeightGrams: 1390,
        totalWeightKg: 26896.5,
        fcrFarmMethod: "37.40",
        trueFcr: "1.34",
      },
      {
        weekTitle: "5th Week",
        weekTitleUr: "Panchwan Hafta",
        day: 35,
        totalChicks: 20000,
        remainingChicks: 19120,
        weeklyFeedBags: 325,
        totalFeedBags: 1044,
        weeklyMort: 230,
        totalMort: 880,
        avgWeightGrams: 1980,
        totalWeightKg: 37857.6,
        fcrFarmMethod: "36.26",
        trueFcr: "1.46",
      },
      {
        weekTitle: "6th Week (Harvested)",
        weekTitleUr: "Chhata Hafta (Tayar/Farokht)",
        day: 42,
        totalChicks: 20000,
        remainingChicks: 18920,
        weeklyFeedBags: 340,
        totalFeedBags: 1384,
        weeklyMort: 200,
        totalMort: 1080,
        avgWeightGrams: 2420,
        totalWeightKg: 45786.4,
        fcrFarmMethod: "33.08",
        trueFcr: "1.58",
      },
    ],
    samples: [
      {
        id: "s-13-1",
        date: "08-Sep-2026",
        ageInDays: 7,
        sampleSize: 50,
        avgWeightGrams: 198,
        targetWeightGrams: 190,
        deviationGrams: 8,
        status: "above_target",
        notes: "Good initial growth",
      },
      {
        id: "s-13-2",
        date: "13-Oct-2026",
        ageInDays: 42,
        sampleSize: 100,
        avgWeightGrams: 2420,
        targetWeightGrams: 2400,
        deviationGrams: 20,
        status: "above_target",
        notes: "Final market lifting weight",
      },
    ],
  },
  {
    id: "flock-12",
    flockNumber: "Flock #12",
    batchCode: "FLOCK-2026-12",
    breed: "Cobb 500",
    placementDate: "05-Jul-2026",
    closeDate: "15-Aug-2026",
    year: 2026,
    status: "closed",
    chicksPlaced: 19500,
    currentOrFinalBirds: 18480,
    currentAgeDays: 41,
    finalAvgWeightGrams: 2380,
    overallFcr: "1.62",
    weeklyData: [
      {
        weekTitle: "1st Week",
        weekTitleUr: "Pehla Hafta",
        day: 7,
        totalChicks: 19500,
        remainingChicks: 19320,
        weeklyFeedBags: 62,
        totalFeedBags: 62,
        weeklyMort: 180,
        totalMort: 180,
        avgWeightGrams: 195,
        totalWeightKg: 3767.4,
        fcrFarmMethod: "60.76",
        trueFcr: "0.82",
      },
      {
        weekTitle: "4th Week",
        weekTitleUr: "Chautha Hafta",
        day: 28,
        totalChicks: 19500,
        remainingChicks: 18890,
        weeklyFeedBags: 288,
        totalFeedBags: 708,
        weeklyMort: 280,
        totalMort: 610,
        avgWeightGrams: 1380,
        totalWeightKg: 26068.2,
        fcrFarmMethod: "36.81",
        trueFcr: "1.36",
      },
      {
        weekTitle: "6th Week (Harvested)",
        weekTitleUr: "Chhata Hafta (Tayar/Farokht)",
        day: 41,
        totalChicks: 19500,
        remainingChicks: 18480,
        weeklyFeedBags: 335,
        totalFeedBags: 1360,
        weeklyMort: 220,
        totalMort: 1020,
        avgWeightGrams: 2380,
        totalWeightKg: 43982.4,
        fcrFarmMethod: "32.34",
        trueFcr: "1.62",
      },
    ],
    samples: [
      {
        id: "s-12-1",
        date: "15-Aug-2026",
        ageInDays: 41,
        sampleSize: 80,
        avgWeightGrams: 2380,
        targetWeightGrams: 2350,
        deviationGrams: 30,
        status: "above_target",
        notes: "Summer flock final lifting",
      },
    ],
  },
  {
    id: "flock-11",
    flockNumber: "Flock #11",
    batchCode: "FLOCK-2026-11",
    breed: "Hubbard Classic",
    placementDate: "10-May-2026",
    closeDate: "21-Jun-2026",
    year: 2026,
    status: "closed",
    chicksPlaced: 19000,
    currentOrFinalBirds: 17950,
    currentAgeDays: 42,
    finalAvgWeightGrams: 2450,
    overallFcr: "1.65",
    weeklyData: [
      {
        weekTitle: "1st Week",
        weekTitleUr: "Pehla Hafta",
        day: 7,
        totalChicks: 19000,
        remainingChicks: 18840,
        weeklyFeedBags: 60,
        totalFeedBags: 60,
        weeklyMort: 160,
        totalMort: 160,
        avgWeightGrams: 192,
        totalWeightKg: 3617.2,
        fcrFarmMethod: "60.28",
        trueFcr: "0.83",
      },
      {
        weekTitle: "6th Week (Harvested)",
        weekTitleUr: "Chhata Hafta (Tayar/Farokht)",
        day: 42,
        totalChicks: 19000,
        remainingChicks: 17950,
        weeklyFeedBags: 340,
        totalFeedBags: 1375,
        weeklyMort: 250,
        totalMort: 1050,
        avgWeightGrams: 2450,
        totalWeightKg: 43977.5,
        fcrFarmMethod: "31.98",
        trueFcr: "1.65",
      },
    ],
    samples: [
      {
        id: "s-11-1",
        date: "21-Jun-2026",
        ageInDays: 42,
        sampleSize: 75,
        avgWeightGrams: 2450,
        targetWeightGrams: 2420,
        deviationGrams: 30,
        status: "above_target",
        notes: "Excellent market price harvest",
      },
    ],
  },
  {
    id: "flock-9",
    flockNumber: "Flock #9",
    batchCode: "FLOCK-2025-09",
    breed: "Cobb 500",
    placementDate: "15-Dec-2025",
    closeDate: "26-Jan-2026",
    year: 2025,
    status: "closed",
    chicksPlaced: 19000,
    currentOrFinalBirds: 18100,
    currentAgeDays: 42,
    finalAvgWeightGrams: 2410,
    overallFcr: "1.59",
    weeklyData: [
      {
        weekTitle: "1st Week",
        weekTitleUr: "Pehla Hafta",
        day: 7,
        totalChicks: 19000,
        remainingChicks: 18860,
        weeklyFeedBags: 61,
        totalFeedBags: 61,
        weeklyMort: 140,
        totalMort: 140,
        avgWeightGrams: 201,
        totalWeightKg: 3790.8,
        fcrFarmMethod: "62.14",
        trueFcr: "0.80",
      },
      {
        weekTitle: "6th Week (Harvested)",
        weekTitleUr: "Chhata Hafta (Tayar/Farokht)",
        day: 42,
        totalChicks: 19000,
        remainingChicks: 18100,
        weeklyFeedBags: 338,
        totalFeedBags: 1352,
        weeklyMort: 220,
        totalMort: 900,
        avgWeightGrams: 2410,
        totalWeightKg: 43621.0,
        fcrFarmMethod: "32.26",
        trueFcr: "1.59",
      },
    ],
    samples: [
      {
        id: "s-9-1",
        date: "26-Jan-2026",
        ageInDays: 42,
        sampleSize: 85,
        avgWeightGrams: 2410,
        targetWeightGrams: 2400,
        deviationGrams: 10,
        status: "above_target",
        notes: "Winter batch harvest",
      },
    ],
  },
  {
    id: "flock-8",
    flockNumber: "Flock #8",
    batchCode: "FLOCK-2025-08",
    breed: "Ross 308",
    placementDate: "20-Oct-2025",
    closeDate: "30-Nov-2025",
    year: 2025,
    status: "closed",
    chicksPlaced: 19000,
    currentOrFinalBirds: 18050,
    currentAgeDays: 41,
    finalAvgWeightGrams: 2390,
    overallFcr: "1.61",
    weeklyData: [
      {
        weekTitle: "1st Week",
        weekTitleUr: "Pehla Hafta",
        day: 7,
        totalChicks: 19000,
        remainingChicks: 18870,
        weeklyFeedBags: 60,
        totalFeedBags: 60,
        weeklyMort: 130,
        totalMort: 130,
        avgWeightGrams: 196,
        totalWeightKg: 3698.5,
        fcrFarmMethod: "61.64",
        trueFcr: "0.81",
      },
      {
        weekTitle: "6th Week (Harvested)",
        weekTitleUr: "Chhata Hafta (Tayar/Farokht)",
        day: 41,
        totalChicks: 19000,
        remainingChicks: 18050,
        weeklyFeedBags: 335,
        totalFeedBags: 1350,
        weeklyMort: 210,
        totalMort: 950,
        avgWeightGrams: 2390,
        totalWeightKg: 43139.5,
        fcrFarmMethod: "31.95",
        trueFcr: "1.61",
      },
    ],
    samples: [
      {
        id: "s-8-1",
        date: "30-Nov-2025",
        ageInDays: 41,
        sampleSize: 80,
        avgWeightGrams: 2390,
        targetWeightGrams: 2370,
        deviationGrams: 20,
        status: "above_target",
        notes: "Autumn batch final weigh-in",
      },
    ],
  },
];

export default function WorkerWeightScreen() {
  const { colors, spacing, typography, borderRadius, mode } = useTheme();
  const { user } = useAuthStore();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  // Multi-Flock State
  const [flocksList, setFlocksList] = useState<FlockProfile[]>(DEFAULT_FLOCKS_DATABASE);
  const [selectedFlockId, setSelectedFlockId] = useState<string>("flock-14");
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [activeSubTab, setActiveSubTab] = useState<"weekly" | "samples">("weekly");
  const [refreshing, setRefreshing] = useState(false);

  // Form toggles & fields
  const [showSampleForm, setShowSampleForm] = useState(false);
  const [ageInDays, setAgeInDays] = useState("28");
  const [sampleSize, setSampleSize] = useState("50");
  const [avgWeightGrams, setAvgWeightGrams] = useState("1404");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Load from AsyncStorage
  const loadStoredFlocks = async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY_MULTI_FLOCK_WEIGHTS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setFlocksList(parsed);
          return;
        }
      }
    } catch (e) {
      console.warn("Error reading multi flock weights", e);
    }
    setFlocksList(DEFAULT_FLOCKS_DATABASE);
  };

  useEffect(() => {
    loadStoredFlocks();
  }, []);

  const persistFlocks = async (updated: FlockProfile[]) => {
    setFlocksList(updated);
    try {
      await AsyncStorage.setItem(STORAGE_KEY_MULTI_FLOCK_WEIGHTS, JSON.stringify(updated));
    } catch (e) {
      console.warn("Error saving multi flock weights", e);
    }
  };

  // Selected Flock Details
  const selectedFlock =
    flocksList.find((f) => f.id === selectedFlockId) || flocksList[0] || DEFAULT_FLOCKS_DATABASE[0];

  // Filtered Flocks by Year
  const filteredFlocks = flocksList.filter((f) => {
    if (selectedYear === "all") return true;
    return String(f.year) === selectedYear;
  });

  // Target standard comparison for live sample form
  const currentAge = parseInt(ageInDays, 10) || 28;
  const currentWeight = parseInt(avgWeightGrams, 10) || 1404;
  const comparison = compareWithTargetWeight(currentAge, currentWeight);

  // Save new weight sample for the active flock
  const handleSaveWeight = async () => {
    const age = parseInt(ageInDays, 10);
    const size = parseInt(sampleSize, 10);
    const weight = parseInt(avgWeightGrams, 10);

    if (!age || !size || !weight) {
      Alert.alert(tx("Error", "Ghalti"), tx("Please fill in valid numbers", "Sahih numbers darj karein"));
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
    setSubmitting(false);
    setShowSampleForm(false);
    setNotes("");

    showToast({
      type: "success",
      title: tx("Sample Weight Saved!", "Sample Wazan Mehfooz!"),
      message: tx(
        `${weight}g sample recorded for ${selectedFlock.flockNumber} (Day ${age}).`,
        `${selectedFlock.flockNumber} ke Din ${age} ka sample wazan ${weight}g mehfooz ho gaya.`
      ),
    });
  };

  // Distinct Years in database
  const yearsList = ["all", ...Array.from(new Set(flocksList.map((f) => String(f.year))))];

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
            onPress={() => setShowSampleForm(!showSampleForm)}
            style={[
              styles.actionBtn,
              {
                backgroundColor: showSampleForm ? colors.surface : colors.primary,
                borderColor: colors.primary,
              },
            ]}
          >
            <Ionicons name={showSampleForm ? "close-circle-outline" : "add-circle-outline"} size={16} color={showSampleForm ? colors.primary : "#FFFFFF"} style={{ marginRight: 5 }} />
            <Text style={{ color: showSampleForm ? colors.primary : "#FFFFFF", fontWeight: "700", fontSize: 12 }}>
              {showSampleForm ? tx("Close Form", "Band Karein") : tx("Record Sample", "Sample Wazan")}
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
            const isSelected = flock.id === selectedFlock.id;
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
              {((selectedFlock.currentOrFinalBirds / selectedFlock.chicksPlaced) * 100).toFixed(1)}%
            </Text>
            <Text style={{ fontSize: 10, color: "#DC2626" }}>
              {(100 - (selectedFlock.currentOrFinalBirds / selectedFlock.chicksPlaced) * 100).toFixed(1)}% {tx("Mortality", "Amwaat")}
            </Text>
          </View>
        </View>
      </View>

      {/* ========================================================================= */}
      {/* 4. RECORD SAMPLE FORM (COLLAPSIBLE) */}
      {/* ========================================================================= */}
      {showSampleForm && (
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
                placeholder="28"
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
                placeholder="1404"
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
      )}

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
            const isCurrentWeek = selectedFlock.status === "active" && week.day === 28;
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
                        {tx("Total kg ÷ Bags", "Kul kg ÷ Borian")}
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
                        {tx("Feed kg ÷ Live kg", "Feed kg ÷ Zinda kg")}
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
