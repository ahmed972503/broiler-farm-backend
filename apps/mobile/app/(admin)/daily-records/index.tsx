import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  Alert,
  TouchableOpacity,
  useWindowDimensions,
} from "react-native";
import { useTheme } from "../../../src/theme";
import { Card, Badge, Button, Input, showToast, LoadingScreen } from "../../../src/components/ui";
import { apiFetch, getCachedApiData } from "../../../src/api/client";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

export default function AdminDailyRecordsScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const cachedRecords = getCachedApiData("/api/daily-records");
  const [records, setRecords] = useState<any[]>(cachedRecords || []);
  const [loading, setLoading] = useState(!cachedRecords);
  const [refreshing, setRefreshing] = useState(false);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [unlockReason, setUnlockReason] = useState("Admin approved correction");

  const loadRecords = async () => {
    try {
      const res = await apiFetch("/api/daily-records");
      if (res.success && Array.isArray(res.data)) {
        setRecords(res.data);
      }
    } catch (err) {
      console.warn("Failed to load daily records:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadRecords();
  }, []);

  const handleUnlock = async (recordId: string) => {
    try {
      const res = await apiFetch(`/api/daily-records/${recordId}/unlock`, {
        method: "POST",
        body: JSON.stringify({ reason: unlockReason }),
      });
      if (res.success) {
        showToast({
          type: "success",
          title: "Record Unlocked!",
          message: "Daily record has been unlocked for worker editing.",
        });
        Alert.alert(
          "Unlocked!",
          "Daily record has been unlocked for worker editing.",
        );
        setUnlockingId(null);
        loadRecords();
      } else {
        showToast({
          type: "error",
          title: "Unlock Failed",
          message: res.error || "Failed to unlock record",
        });
        Alert.alert("Error", res.error || "Failed to unlock record");
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      Alert.alert("Error", err.message);
    }
  };

  // Calculations for summary stats
  const totalMortality = records.reduce((sum, r) => sum + (r.mortalityCount || 0), 0);
  const totalFeedBags = records.reduce((sum, r) => sum + (r.feedUsedBags || 0), 0);
  const totalWater = records.reduce((sum, r) => sum + (r.waterLiters || 0), 0);

  if (loading && records.length === 0) {
    return (
      <LoadingScreen
        message={tx("Loading Daily Flock Register...", "Rozana Flock Khata Register Load Ho Raha Hai...")}
        subMessage={tx("Fetching daily feed, mortality and environment logs", "Rozana feed, amwaat aur maholiyat ka record...")}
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
            loadRecords();
          }}
          colors={[colors.primary]}
        />
      }
    >
      {/* ========================================================================= */}
      {/* 1. SCREEN HEADER */}
      {/* ========================================================================= */}
      <View style={{ marginBottom: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Ionicons name="newspaper-outline" size={26} color={colors.primary} />
          <Text
            style={{
              color: colors.text,
              fontSize: typography.sizes.xl,
              fontWeight: typography.weights.heavy,
            }}
          >
            {tx("Daily Flock Register", "Rozana Flock Khata Register")}
          </Text>
        </View>

      </View>

      {/* ========================================================================= */}
      {/* 2. SUMMARY KPI ROW */}
      {/* ========================================================================= */}
      <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap", marginBottom: spacing.md }}>
        <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: "600" }}>{tx("TOTAL ENTRIES", "KUL ENTRIES")}</Text>
          <Text style={{ fontSize: 20, fontWeight: "800", color: colors.text, marginTop: 2 }}>
            {records.length} {tx("Days", "Din")}
          </Text>
        </View>

        <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: "600" }}>{tx("TOTAL MORTALITY", "KUL MORTALITY")}</Text>
          <Text style={{ fontSize: 20, fontWeight: "800", color: colors.danger, marginTop: 2 }}>
            {totalMortality.toLocaleString()} {tx("Birds", "Choozay")}
          </Text>
        </View>

        <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: "600" }}>{tx("TOTAL FEED CONSUMED", "KUL KHORAK")}</Text>
          <Text style={{ fontSize: 20, fontWeight: "800", color: "#3B82F6", marginTop: 2 }}>
            {totalFeedBags.toLocaleString()} {tx("Bags", "Borian")}
          </Text>
        </View>

        <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: "600" }}>{tx("TOTAL WATER USED", "KUL PAANI")}</Text>
          <Text style={{ fontSize: 20, fontWeight: "800", color: colors.primary, marginTop: 2 }}>
            {totalWater.toLocaleString()} L
          </Text>
        </View>
      </View>

      {/* ========================================================================= */}
      {/* 3. DAILY FLOCK REGISTER TABLE */}
      {/* ========================================================================= */}
      <Card style={{ padding: 0, overflow: "hidden", borderColor: colors.border, borderWidth: 1 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={true} contentContainerStyle={{ minWidth: "100%" }}>
          <View style={{ minWidth: "100%", flex: 1 }}>
            {/* Table Header Row */}
            <View style={[styles.tableHeaderRow, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
              <Text style={[styles.headerCol, { width: 140, color: colors.textSecondary }]}>{tx("DATE & DAY", "TAREEKH AUR DIN")}</Text>
              <Text style={[styles.headerCol, { width: 110, textAlign: "center", color: colors.textSecondary }]}>{tx("MORTALITY", "MORTALITY")}</Text>
              <Text style={[styles.headerCol, { width: 130, textAlign: "center", color: colors.textSecondary }]}>{tx("FEED USED", "KHORAK")}</Text>
              <Text style={[styles.headerCol, { width: 100, textAlign: "center", color: colors.textSecondary }]}>{tx("WATER", "PAANI")}</Text>
              <Text style={[styles.headerCol, { width: 110, textAlign: "center", color: colors.textSecondary }]}>{tx("TEMP", "TEMPERATURE")}</Text>
              <Text style={[styles.headerCol, { flex: 1, minWidth: 180, color: colors.textSecondary }]}>{tx("DIAGNOSIS / NOTES", "TAFSEELAT / NOTES")}</Text>
              <Text style={[styles.headerCol, { width: 100, textAlign: "center", color: colors.textSecondary }]}>{tx("STATUS", "HALAT")}</Text>
            </View>

            {/* Table Data Rows */}
            {records.length === 0 && !loading ? (
              <View style={{ padding: 30, alignItems: "center" }}>
                <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                  No daily records found.
                </Text>
              </View>
            ) : (
              records.map((record, index) => {
                const isEven = index % 2 === 0;
                const mort = record.mortalityCount || 0;
                const feed = record.feedUsedBags || 0;
                const feedKg = record.feedUsedKg || (feed * 50);
                const isUnlockingThis = unlockingId === record._id;

                return (
                  <View key={record._id || record.id || `rec-${index}`}>
                    <View
                      style={[
                        styles.tableDataRow,
                        {
                          backgroundColor: isEven ? colors.surface : colors.background,
                          borderBottomColor: colors.border,
                        },
                      ]}
                    >
                      {/* 1. Date & Day */}
                      <View style={{ width: 140, justifyContent: "center" }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <Text style={{ fontSize: 13, fontWeight: "700", color: colors.text }}>
                            {record.date}
                          </Text>
                          <View style={{ backgroundColor: `${colors.primary}20`, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 }}>
                            <Text style={{ fontSize: 10, fontWeight: "700", color: colors.primary }}>
                              D{record.ageInDays}
                            </Text>
                          </View>
                        </View>
                        <Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 1 }}>
                          {record.createdBy?.name ? `By: ${record.createdBy.name}` : ""}
                        </Text>
                      </View>

                      {/* 2. Mortality */}
                      <View style={{ width: 110, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ fontSize: 15, fontWeight: "800", color: mort > 50 ? colors.danger : colors.text }}>
                          {mort}
                        </Text>
                        <Text style={{ fontSize: 10, color: colors.textMuted }}>Birds</Text>
                      </View>

                      {/* 3. Feed Used */}
                      <View style={{ width: 130, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ fontSize: 15, fontWeight: "800", color: "#3B82F6" }}>
                          {feed} Bags
                        </Text>
                        <Text style={{ fontSize: 10, color: colors.textMuted }}>
                          {feedKg.toLocaleString()} kg
                        </Text>
                      </View>

                      {/* 4. Water */}
                      <View style={{ width: 100, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>
                          {record.waterLiters ? `${record.waterLiters} L` : "-"}
                        </Text>
                      </View>

                      {/* 5. Temp */}
                      <View style={{ width: 110, alignItems: "center", justifyContent: "center" }}>
                        <Text style={{ fontSize: 13, fontWeight: "600", color: colors.text }}>
                          {record.minTemp ? `${record.minTemp}°-${record.maxTemp}°C` : "24°-30°C"}
                        </Text>
                      </View>

                      {/* 6. Notes / Diagnosis */}
                      <View style={{ flex: 1, minWidth: 180, justifyContent: "center", paddingRight: 8 }}>
                        <Text style={{ fontSize: 12, color: colors.text, fontWeight: "500" }} numberOfLines={2}>
                          {record.notes || "Normal"}
                        </Text>
                      </View>

                      {/* 7. Status & Unlock Action */}
                      <View style={{ width: 100, alignItems: "center", justifyContent: "center" }}>
                        {record.isLocked ? (
                          <TouchableOpacity
                            onPress={() => setUnlockingId(isUnlockingThis ? null : record._id)}
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: 4,
                              backgroundColor: "#F59E0B20",
                              borderWidth: 1,
                              borderColor: "#F59E0B",
                            }}
                          >
                            <Text style={{ fontSize: 10, fontWeight: "700", color: "#F59E0B" }}>
                              LOCKED (Unlock)
                            </Text>
                          </TouchableOpacity>
                        ) : (
                          <View
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderRadius: 4,
                              backgroundColor: "#10B98120",
                            }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: "700", color: "#10B981" }}>
                              OPEN
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>

                    {/* Inline Unlock Form if active */}
                    {isUnlockingThis && (
                      <View
                        style={{
                          backgroundColor: `${colors.surface}`,
                          padding: 12,
                          borderBottomWidth: 1,
                          borderBottomColor: colors.border,
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: "600", color: colors.text, marginBottom: 4 }}>
                          Unlock Reason for Record {record.date}:
                        </Text>
                        <Input
                          placeholder="e.g. Admin approved worker correction"
                          value={unlockReason}
                          onChangeText={setUnlockReason}
                        />
                        <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                          <Button
                            title="Cancel"
                            variant="ghost"
                            size="sm"
                            onPress={() => setUnlockingId(null)}
                          />
                          <Button
                            title="Confirm Unlock"
                            size="sm"
                            onPress={() => handleUnlock(record._id)}
                          />
                        </View>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 50,
  },
  summaryCard: {
    flex: 1,
    minWidth: 140,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  tableHeaderRow: {
    flexDirection: "row",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1.5,
    width: "100%",
  },
  headerCol: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  tableDataRow: {
    flexDirection: "row",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    width: "100%",
  },
});
