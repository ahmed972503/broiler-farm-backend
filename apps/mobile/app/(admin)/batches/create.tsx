import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTheme } from "../../../src/theme";
import { Button, Input, Card, showToast, DatePickerField, addDaysToISO, getTodayISO, FormModal } from "../../../src/components/ui";
import { apiFetch, getCachedApiData } from "../../../src/api/client";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import {
  getFarmSuppliers,
  getFarmBreeds,
  SupplierItem,
  BreedItem,
  DEFAULT_SUPPLIERS,
  DEFAULT_BREEDS,
} from "../../../src/services/farmCatalogService";
import { showDialog } from "../../../src/components/ui/AppDialog";

export default function CreateBatchScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);
  const router = useRouter();
  const params = useLocalSearchParams<{ shedId?: string }>();

  // Local calendar date (UTC date is yesterday in PKT early morning,
  // which made a new flock start at Day 2).
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();
  const expectedDate = new Date();
  expectedDate.setDate(expectedDate.getDate() + 38);
  const expectedDateStr = expectedDate.toISOString().split("T")[0];

  const cachedSheds = getCachedApiData("/api/sheds") || [];
  const [sheds, setSheds] = useState<any[]>(cachedSheds);
  const [selectedShedId, setSelectedShedId] = useState<string>(() => {
    if (params.shedId) return params.shedId;
    if (cachedSheds.length > 0) {
      const emptyShed = cachedSheds.find((s: any) => s.status !== "active");
      return emptyShed ? (emptyShed.id || emptyShed._id) : (cachedSheds[0].id || cachedSheds[0]._id);
    }
    return "";
  });
  const [batchNumber, setBatchNumber] = useState(
    () => `FLOCK-${new Date().getFullYear()}-COBB-01`
  );
  const [chicksPlaced, setChicksPlaced] = useState("5000");
  const [placementDate, setPlacementDate] = useState(todayStr);
  const [expectedCloseDate, setExpectedCloseDate] = useState(expectedDateStr);
  const [supplier, setSupplier] = useState("Jadeed Chicks");
  const [breed, setBreed] = useState("Cobb 500");
  const [chickRate, setChickRate] = useState("115");
  const [submitting, setSubmitting] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const handlePlacementDateChange = (newDate: string) => {
    setPlacementDate(newDate);
    const newExpected = addDaysToISO(newDate, 42);
    setExpectedCloseDate(newExpected);
  };

  // Farm Catalog Dropdown States
  const [suppliersList, setSuppliersList] = useState<SupplierItem[]>(DEFAULT_SUPPLIERS);
  const [breedsList, setBreedsList] = useState<BreedItem[]>(DEFAULT_BREEDS);
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false);
  const [showBreedDropdown, setShowBreedDropdown] = useState(false);
  const [isCustomSupplier, setIsCustomSupplier] = useState(false);
  const [isCustomBreed, setIsCustomBreed] = useState(false);

  useEffect(() => {
    const fetchSheds = async () => {
      const res = await apiFetch("/api/sheds");
      if (res.success && res.data) {
        setSheds(res.data);
        if (!selectedShedId && res.data.length > 0) {
          // Select first available empty shed if possible
          const emptyShed = res.data.find((s: any) => s.status !== "active");
          const firstId = res.data[0].id || res.data[0]._id;
          setSelectedShedId(emptyShed ? (emptyShed.id || emptyShed._id) : firstId);
        }
      }
    };

    const fetchCatalog = async () => {
      const loadedSups = await getFarmSuppliers();
      if (loadedSups && loadedSups.length > 0) {
        setSuppliersList(loadedSups);
        if (!supplier && loadedSups[0]) {
          setSupplier(loadedSups[0].name);
        }
      }
      const loadedBreeds = await getFarmBreeds();
      if (loadedBreeds && loadedBreeds.length > 0) {
        setBreedsList(loadedBreeds);
        if (!breed && loadedBreeds[0]) {
          setBreed(loadedBreeds[0].name);
        }
      }
    };

    const fetchBatchesCount = async () => {
      try {
        const res = await apiFetch("/api/batches");
        const count = res.success && Array.isArray(res.data) ? res.data.length : 0;
        const year = new Date().getFullYear();
        const cleanBreed = (breed || "COBB").trim().split(" ")[0].toUpperCase();
        const seq = (count + 1).toString().padStart(2, "0");
        setBatchNumber(`FLOCK-${year}-${cleanBreed}-${seq}`);
      } catch {}
    };

    fetchSheds();
    fetchCatalog();
    fetchBatchesCount();
  }, []);

  const totalInitialCost =
    (parseInt(chicksPlaced, 10) || 0) * (parseFloat(chickRate) || 0);

  const handleSubmit = async () => {
    if (!selectedShedId) {
      showToast({
        type: "warning",
        title: "Required Field",
        message: "Please select a shed for this batch.",
      });
      showDialog("Required", "Please select a shed for this batch.");
      return;
    }
    if (!batchNumber.trim() || !supplier.trim()) {
      showToast({
        type: "warning",
        title: "Required Fields",
        message: "Flock number and supplier name are required.",
      });
      showDialog("Required", "Flock number and supplier name are required.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch("/api/batches", {
        method: "POST",
        body: JSON.stringify({
          batchNumber: batchNumber.trim(),
          shedId: selectedShedId,
          chicksPlaced: parseInt(chicksPlaced, 10),
          placementDate,
          expectedCloseDate,
          supplier: supplier.trim(),
          breed: breed.trim(),
          chickRate: parseFloat(chickRate),
        }),
      });

      if (res.success) {
        showToast({
          type: "success",
          title: "Flock Placed!",
          message: "New flock successfully placed! Vaccination schedule automatically seeded.",
        });
        showDialog(
          "Success",
          "New flock successfully placed! Vaccination schedule automatically seeded.",
        );
        setShowCreateForm(false);
        router.replace("/(admin)/batches");
      } else {
        showToast({
          type: "error",
          title: "Placement Error",
          message: res.error || "Failed to place batch",
        });
        showDialog("Error", res.error || "Failed to place batch");
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      showDialog("Error", err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={[styles.container, { padding: spacing.base }]}
    >
      <Text
        style={{
          color: colors.text,
          fontSize: typography.sizes.xl,
          fontWeight: typography.weights.heavy,
          marginBottom: 4,
        }}
      >
        {tx("Place New Flock", "Naya Flock Shamil Karein")}
      </Text>
      <Text
        style={{
          color: colors.textSecondary,
          fontSize: typography.sizes.sm,
          marginBottom: spacing.md,
        }}
      >
        {tx("Setup new broiler flock batch and auto-seed vaccination schedule", "Naye broiler flock ka indraj aur auto vaccine schedule")}
      </Text>

      <Card elevated style={{ marginBottom: spacing.md }}>
        <Text
          style={{
            color: colors.text,
            fontSize: typography.sizes.md,
            fontWeight: typography.weights.bold,
            marginBottom: 4,
          }}
        >
          {batchNumber}
        </Text>
        <Text
          style={{
            color: colors.textSecondary,
            fontSize: typography.sizes.sm,
            marginBottom: spacing.md,
          }}
        >
          {supplier} • {breed} • {chicksPlaced} {tx("chicks", "choozay")}
        </Text>
        <Button
          title={tx("Place New Flock", "Naya Flock Shamil Karein")}
          size="lg"
          onPress={() => setShowCreateForm(true)}
        />
      </Card>

      <FormModal
        visible={showCreateForm}
        title={tx("Place New Flock", "Naya Flock Shamil Karein")}
        onClose={() => setShowCreateForm(false)}
      >
        {/* Shed Selector */}
        <Text
          style={{
            color: colors.text,
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.semibold,
            marginBottom: 8,
          }}
        >
          {tx("Select Shed", "Shed Muntakhib Karein")}
        </Text>
        <View style={styles.shedChipRow}>
          {sheds.map((shed) => {
            const sId = shed.id || shed._id;
            const isSelected = selectedShedId === sId;
            return (
              <TouchableOpacity
                key={sId}
                onPress={() => setSelectedShedId(sId)}
                style={[
                  styles.shedChip,
                  {
                    backgroundColor: isSelected
                      ? colors.primary
                      : colors.surface,
                    borderColor: isSelected
                      ? colors.primary
                      : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: isSelected ? colors.white : colors.text,
                    fontWeight: "600",
                    fontSize: typography.sizes.xs,
                  }}
                >
                  {shed.name} {shed.status === "active" ? (isUrdu ? "(Masroof)" : "(Busy)") : (isUrdu ? "(Tayyar)" : "(Ready)")}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Input
          label={tx("Flock Number", "Flock Number")}
          value={batchNumber}
          onChangeText={setBatchNumber}
        />

        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Input
              label={tx("Chicks Placed", "Choozon Ki Tadaad")}
              value={chicksPlaced}
              onChangeText={setChicksPlaced}
              keyboardType="numeric"
              placeholder="e.g. 5000"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Input
              label={tx("Chick Rate (PKR)", "Choozay Ka Rate (PKR)")}
              value={chickRate}
              onChangeText={setChickRate}
              keyboardType="decimal-pad"
              placeholder="e.g. 115"
            />
          </View>
        </View>

        <View
          style={[
            styles.costPreview,
            {
              backgroundColor: colors.surface,
              borderRadius: 8,
              padding: 10,
              marginBottom: 12,
            },
          ]}
        >
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: typography.sizes.xs,
            }}
          >
            Initial Flock Cost:
          </Text>
          <Text
            style={{ color: colors.primary, fontSize: 18, fontWeight: "800" }}
          >
            Rs. {totalInitialCost.toLocaleString()}
          </Text>
        </View>

        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 150 }}>
            <DatePickerField
              label={tx("Placement Date", "Chooza Daakhil Tareekh")}
              value={placementDate}
              onChangeDate={handlePlacementDateChange}
              quickPresets={[
                { label: tx("Today (Aaj)", "Aaj"), iso: getTodayISO() },
                { label: tx("Yesterday", "Kal"), iso: addDaysToISO(getTodayISO(), -1) },
                { label: tx("2 Days Ago", "2 Din Pehle"), iso: addDaysToISO(getTodayISO(), -2) },
              ]}
            />
          </View>
          <View style={{ flex: 1, minWidth: 150 }}>
            <DatePickerField
              label={tx("Expected Close Date", "Flock Khatam Tareekh")}
              value={expectedCloseDate}
              onChangeDate={setExpectedCloseDate}
              quickPresets={[
                { label: tx("+38 Days", "+38 Din"), iso: addDaysToISO(placementDate, 38) },
                { label: tx("+42 Days", "+42 Din"), iso: addDaysToISO(placementDate, 42) },
                { label: tx("+45 Days", "+45 Din"), iso: addDaysToISO(placementDate, 45) },
              ]}
            />
          </View>
        </View>

        {/* Hatchery / Supplier Dropdown Selector */}
        <View style={{ marginBottom: spacing.md, zIndex: 20 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <Text style={{ fontSize: typography.sizes.sm, fontWeight: typography.weights.semibold, color: colors.text }}>
              Hatchery / Supplier Name
            </Text>
            <TouchableOpacity
              onPress={() => {
                setIsCustomSupplier(!isCustomSupplier);
                setShowSupplierDropdown(false);
              }}
            >
              <Text style={{ fontSize: 11, color: colors.primary, fontWeight: "600" }}>
                {isCustomSupplier ? "← Choose from List" : "+ Enter Custom"}
              </Text>
            </TouchableOpacity>
          </View>

          {isCustomSupplier ? (
            <Input
              placeholder="e.g. Jadeed Chicks, Big Bird Hatchery"
              value={supplier}
              onChangeText={setSupplier}
            />
          ) : (
            <View>
              <TouchableOpacity
                onPress={() => {
                  setShowSupplierDropdown(!showSupplierDropdown);
                  setShowBreedDropdown(false);
                }}
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                  borderRadius: borderRadius.md,
                  borderWidth: 1.5,
                  borderColor: showSupplierDropdown ? colors.primary : colors.border,
                  backgroundColor: colors.surface,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                  <Ionicons name="business-outline" size={18} color={colors.primary} />
                  <Text style={{ fontSize: 14, fontWeight: "600", color: supplier ? colors.text : colors.textMuted }}>
                    {supplier || "Select Hatchery / Supplier"}
                  </Text>
                </View>
                <Ionicons
                  name={showSupplierDropdown ? "chevron-up" : "chevron-down"}
                  size={18}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>

              {showSupplierDropdown && (
                <View
                  style={{
                    marginTop: 4,
                    borderRadius: borderRadius.md,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    maxHeight: 220,
                    overflow: "hidden",
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.15,
                    shadowRadius: 8,
                    elevation: 5,
                  }}
                >
                  <ScrollView nestedScrollEnabled style={{ maxHeight: 220 }}>
                    {suppliersList.map((sup) => {
                      const isSelected = supplier.toLowerCase() === sup.name.toLowerCase();
                      return (
                        <TouchableOpacity
                          key={sup.id}
                          onPress={() => {
                            setSupplier(sup.name);
                            setShowSupplierDropdown(false);
                          }}
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            alignItems: "center",
                            paddingVertical: 10,
                            paddingHorizontal: 14,
                            borderBottomWidth: 1,
                            borderBottomColor: colors.border,
                            backgroundColor: isSelected ? `${colors.primary}15` : "transparent",
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 13, fontWeight: isSelected ? "700" : "500", color: isSelected ? colors.primary : colors.text }}>
                              {sup.name}
                            </Text>
                            {sup.phone ? (
                              <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 1 }}>
                                📞 {sup.phone}
                              </Text>
                            ) : null}
                          </View>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                            <View
                              style={{
                                paddingHorizontal: 6,
                                paddingVertical: 2,
                                borderRadius: 4,
                                backgroundColor: `${colors.primary}20`,
                              }}
                            >
                              <Text style={{ fontSize: 10, fontWeight: "600", color: colors.primary }}>
                                {sup.type || "Hatchery"}
                              </Text>
                            </View>
                            {isSelected && (
                              <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Breed Dropdown Selector */}
        <View style={{ marginBottom: spacing.md, zIndex: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <Text style={{ fontSize: typography.sizes.sm, fontWeight: typography.weights.semibold, color: colors.text }}>
              Breed
            </Text>
            <TouchableOpacity
              onPress={() => {
                setIsCustomBreed(!isCustomBreed);
                setShowBreedDropdown(false);
              }}
            >
              <Text style={{ fontSize: 11, color: colors.primary, fontWeight: "600" }}>
                {isCustomBreed ? "← Choose from List" : "+ Enter Custom"}
              </Text>
            </TouchableOpacity>
          </View>

          {isCustomBreed ? (
            <Input
              placeholder="e.g. Cobb 500, Ross 308, Hubbard"
              value={breed}
              onChangeText={setBreed}
            />
          ) : (
            <View>
              <TouchableOpacity
                onPress={() => {
                  setShowBreedDropdown(!showBreedDropdown);
                  setShowSupplierDropdown(false);
                }}
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                  borderRadius: borderRadius.md,
                  borderWidth: 1.5,
                  borderColor: showBreedDropdown ? colors.primary : colors.border,
                  backgroundColor: colors.surface,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                  <Ionicons name="egg-outline" size={18} color={colors.primary} />
                  <Text style={{ fontSize: 14, fontWeight: "600", color: breed ? colors.text : colors.textMuted }}>
                    {breed || "Select Breed"}
                  </Text>
                </View>
                <Ionicons
                  name={showBreedDropdown ? "chevron-up" : "chevron-down"}
                  size={18}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>

              {showBreedDropdown && (
                <View
                  style={{
                    marginTop: 4,
                    borderRadius: borderRadius.md,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    maxHeight: 220,
                    overflow: "hidden",
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.15,
                    shadowRadius: 8,
                    elevation: 5,
                  }}
                >
                  <ScrollView nestedScrollEnabled style={{ maxHeight: 220 }}>
                    {breedsList.map((br) => {
                      const isSelected = breed.toLowerCase() === br.name.toLowerCase();
                      return (
                        <TouchableOpacity
                          key={br.id}
                          onPress={() => {
                            setBreed(br.name);
                            setShowBreedDropdown(false);
                            setBatchNumber((prev) => {
                              const match = prev.match(/^FLOCK-(\d{4})-[A-Z0-9]+-(\d+)$/i);
                              if (match) {
                                const cleanBreed = br.name.trim().split(" ")[0].toUpperCase();
                                return `FLOCK-${match[1]}-${cleanBreed}-${match[2]}`;
                              }
                              return prev;
                            });
                          }}
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            alignItems: "center",
                            paddingVertical: 10,
                            paddingHorizontal: 14,
                            borderBottomWidth: 1,
                            borderBottomColor: colors.border,
                            backgroundColor: isSelected ? `${colors.primary}15` : "transparent",
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 13, fontWeight: isSelected ? "700" : "500", color: isSelected ? colors.primary : colors.text }}>
                              {br.name}
                            </Text>
                            {br.description ? (
                              <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 1 }}>
                                {br.description}
                              </Text>
                            ) : null}
                          </View>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                            {br.standardGrowthDays ? (
                              <View
                                style={{
                                  paddingHorizontal: 6,
                                  paddingVertical: 2,
                                  borderRadius: 4,
                                  backgroundColor: colors.card,
                                  borderWidth: 1,
                                  borderColor: colors.border,
                                }}
                              >
                                <Text style={{ fontSize: 10, fontWeight: "600", color: colors.textSecondary }}>
                                  {br.standardGrowthDays} Days
                                </Text>
                              </View>
                            ) : null}
                            {isSelected && (
                              <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}
            </View>
          )}
        </View>

        <Button
          title={
            submitting ? "Placing Flock..." : "Place Chicks & Seed Schedule"
          }
          onPress={handleSubmit}
          loading={submitting}
          size="lg"
          style={{ marginTop: spacing.md }}
        />
      </FormModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 40,
  },
  shedChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 14,
  },
  shedChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginRight: 6,
    marginBottom: 6,
  },
  costPreview: {},
});
