import React, { useState, useEffect } from "react";
import { View, Text, ScrollView, StyleSheet, Alert, Switch, TouchableOpacity, RefreshControl } from "react-native";
import { useTheme, brandColors, brandPaletteOptions, darkBackgroundOptions } from "../../../src/theme";
import { Card, Button, Input, showToast, FormModal } from "../../../src/components/ui";
import { apiFetch, getCachedApiData, beginPullRefresh } from "../../../src/api/client";
import { Ionicons } from "@expo/vector-icons";
import { useNotifications } from "../../../src/hooks/useNotifications";
import { useTranslation } from "react-i18next";
import { showDialog } from "../../../src/components/ui/AppDialog";
import { DEFAULT_FARM_SETTINGS } from "@broiler/shared";
import { setCachedFarmName } from "../../../src/services/farmName";

function textOrDefault(value: unknown, fallback: string, min = 1) {
  const text = String(value ?? "").trim();
  return text.length >= min ? text : fallback;
}

function formatSettingsError(res: { error?: string; details?: Array<{ path?: string; message?: string }> }) {
  const detail = res.details?.[0];
  if (detail?.path === "farmName") {
    return "Farm name must be at least 2 characters.";
  }
  if (detail?.message) return detail.message;
  const raw = String(res.error || "").trim();
  if (raw.startsWith("[") || raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw);
      const first = Array.isArray(parsed) ? parsed[0] : parsed;
      if (first?.path?.[0] === "farmName" || first?.path === "farmName") {
        return "Farm name must be at least 2 characters.";
      }
      if (first?.message) return first.message;
    } catch {
      // Keep the original server message if it is not JSON.
    }
  }
  return raw || "Failed to update settings";
}

export default function SettingsScreen() {
  const { colors, typography, spacing, mode, paletteId, setPalette, darkBackgroundId, setDarkBackground } = useTheme();
  const { scheduledCount, enableDefaultRoutineReminders, testInstantAlert } = useNotifications();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const cached = getCachedApiData("/api/settings");
  const [farmName, setFarmName] = useState(
    textOrDefault(cached?.farmName, DEFAULT_FARM_SETTINGS.farmName, 2),
  );
  const [ownerName, setOwnerName] = useState(
    textOrDefault(cached?.ownerName, DEFAULT_FARM_SETTINGS.ownerName),
  );
  const [location, setLocation] = useState(
    textOrDefault(cached?.location, DEFAULT_FARM_SETTINGS.location),
  );
  const [phone, setPhone] = useState(
    textOrDefault(cached?.phone, DEFAULT_FARM_SETTINGS.phone),
  );

  // Paper Register & Architecture Customizations
  const [batchScope, setBatchScope] = useState<"multi_shed" | "per_shed">(
    cached?.batchScope || "multi_shed",
  );

  // Alert Thresholds
  const [mortalitySpike, setMortalitySpike] = useState(
    cached?.alertThresholds?.mortalitySpikePercentDaily?.toString() || "0.8"
  );
  const [lowFeedBags, setLowFeedBags] = useState(
    cached?.alertThresholds?.lowFeedStockBags?.toString() || "20"
  );
  const [medExpiryDays, setMedExpiryDays] = useState(
    cached?.alertThresholds?.medicineExpiryWarningDays?.toString() || "30"
  );
  const [paymentOverdueDays, setPaymentOverdueDays] = useState(
    cached?.alertThresholds?.paymentOverdueDays?.toString() || "14"
  );

  const [showFeedBrandManagement, setShowFeedBrandManagement] = useState(
    cached?.showFeedBrandManagement ?? true,
  );
  const [savingBrandToggle, setSavingBrandToggle] = useState(false);
  const [showHatcheriesBreedsCatalog, setShowHatcheriesBreedsCatalog] = useState(
    cached?.showHatcheriesBreedsCatalog ?? true,
  );
  const [savingCatalogToggle, setSavingCatalogToggle] = useState(false);

  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showSettingsForm, setShowSettingsForm] = useState(false);

  const fetchSettings = async () => {
      const res = await apiFetch("/api/settings"); // cache-first; save invalidates
      if (res.success && res.data) {
        const d = res.data;
        setFarmName(textOrDefault(d.farmName, DEFAULT_FARM_SETTINGS.farmName, 2));
        setCachedFarmName(d.farmName);
        setOwnerName(textOrDefault(d.ownerName, DEFAULT_FARM_SETTINGS.ownerName));
        setLocation(textOrDefault(d.location, DEFAULT_FARM_SETTINGS.location));
        setPhone(textOrDefault(d.phone, DEFAULT_FARM_SETTINGS.phone));
        if (d.batchScope) setBatchScope(d.batchScope);
        if (d.showFeedBrandManagement !== undefined)
          setShowFeedBrandManagement(d.showFeedBrandManagement);
        if (d.showHatcheriesBreedsCatalog !== undefined)
          setShowHatcheriesBreedsCatalog(d.showHatcheriesBreedsCatalog);

        if (d.alertThresholds) {
          const t = d.alertThresholds;
          if (t.mortalitySpikePercentDaily)
            setMortalitySpike(t.mortalitySpikePercentDaily.toString());
          if (t.lowFeedStockBags) setLowFeedBags(t.lowFeedStockBags.toString());
          if (t.medicineExpiryWarningDays)
            setMedExpiryDays(t.medicineExpiryWarningDays.toString());
          if (t.paymentOverdueDays)
            setPaymentOverdueDays(t.paymentOverdueDays.toString());
        }
      }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleToggleFeedBrandManagement = async (value: boolean) => {
    setShowFeedBrandManagement(value);
    setSavingBrandToggle(true);
    try {
      const res = await apiFetch("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ showFeedBrandManagement: value }),
      });
      if (res.success) {
        showToast({
          type: "success",
          title: tx("Settings Saved", "Settings Mehfooz Ho Gayi"),
          message: value
            ? tx("Feed Brand Management is now visible.", "Feed Brand Management ab nazar aayega.")
            : tx("Feed Brand Management is now hidden.", "Feed Brand Management ab chhupa diya gaya hai."),
        });
      } else {
        setShowFeedBrandManagement(!value);
        showDialog("Error", formatSettingsError(res));
      }
    } catch (err: any) {
      setShowFeedBrandManagement(!value);
      showDialog("Error", err.message);
    } finally {
      setSavingBrandToggle(false);
    }
  };

  const handleToggleHatcheriesBreedsCatalog = async (value: boolean) => {
    setShowHatcheriesBreedsCatalog(value);
    setSavingCatalogToggle(true);
    try {
      const res = await apiFetch("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ showHatcheriesBreedsCatalog: value }),
      });
      if (res.success) {
        showToast({
          type: "success",
          title: tx("Settings Saved", "Settings Mehfooz Ho Gayi"),
          message: value
            ? tx("Hatcheries & Breeds Catalog is now visible.", "Hatcheries & Breeds Catalog ab nazar aayega.")
            : tx("Hatcheries & Breeds Catalog is now hidden.", "Hatcheries & Breeds Catalog ab chhupa diya gaya hai."),
        });
      } else {
        setShowHatcheriesBreedsCatalog(!value);
        showDialog("Error", formatSettingsError(res));
      }
    } catch (err: any) {
      setShowHatcheriesBreedsCatalog(!value);
      showDialog("Error", err.message);
    } finally {
      setSavingCatalogToggle(false);
    }
  };

  const handleSave = async () => {
    const nextFarmName = farmName.trim();
    if (nextFarmName.length < 2) {
      showDialog(
        "Error",
        tx(
          "Farm name must be at least 2 characters.",
          "Farm ka naam kam az kam 2 huroof ka hona chahiye.",
        ),
      );
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch("/api/settings", {
        method: "PUT",
        body: JSON.stringify({
          farmName: nextFarmName,
          ownerName: ownerName.trim(),
          location: location.trim(),
          phone: phone.trim(),
          batchScope: batchScope,
          showFeedBrandManagement: showFeedBrandManagement,
          showHatcheriesBreedsCatalog: showHatcheriesBreedsCatalog,
          alertThresholds: {
            mortalitySpikePercentDaily: parseFloat(mortalitySpike) || 0.8,
            lowFeedStockBags: parseInt(lowFeedBags, 10) || 20,
            medicineExpiryWarningDays: parseInt(medExpiryDays, 10) || 30,
            paymentOverdueDays: parseInt(paymentOverdueDays, 10) || 14,
          },
        }),
      });

      if (res.success) {
        setCachedFarmName(res.data?.farmName || nextFarmName);
        setShowSettingsForm(false);
        showToast({
          type: "success",
          title: "Settings Saved",
          message: "Farm profile and alert thresholds updated.",
        });
        showDialog(
          "Settings Saved",
          "Farm profile and alert thresholds updated.",
        );
      } else {
        const message = formatSettingsError(res);
        showToast({
          type: "error",
          title: "Save Failed",
          message,
        });
        showDialog("Error", message);
      }
    } catch (err: any) {
      showToast({
        type: "error",
        title: "Error",
        message: err.message,
      });
      showDialog("Error", err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
    <ScrollView
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            beginPullRefresh(); // pull = server-fresh, bypass 3-min cache
            await fetchSettings();
            setRefreshing(false);
          }}
          colors={[colors.primary]}
        />
      }
      contentContainerStyle={[
        styles.container,
        {
          padding: spacing.base,
          maxWidth: 1000,
          alignSelf: "center",
          width: "100%",
        },
      ]}
    >
      <View style={{ marginBottom: spacing.md }}>
        <Text
          style={{
            color: colors.text,
            fontSize: typography.sizes.xl,
            fontWeight: typography.weights.heavy,
          }}
        >
          {tx("Farm Settings & Operational Thresholds", "Farm Ki Settings Aur Hadood")}
        </Text>
        {/* Subtitle removed (owner 2026-12-29): Configure farm identity line EN/UR preserved commented.
        <Text
          style={{ color: colors.textSecondary, fontSize: typography.sizes.sm }}
        >
          {tx(
            "Configure farm identity, default bag weight, and automated alert trigger levels",
            "Farm ki pehchan, bori ka wazan aur khudkar alerts ki tarteeb"
          )}
        </Text> */}
      </View>

      {/* Veterinary Verification Required card removed (owner 2026-12-29): EN/UR preserved commented.
      {/ * Veterinary Verification Required Banner * /}
      <Card
        style={{
          backgroundColor: colors.warningBg,
          borderColor: colors.warning,
          marginBottom: spacing.md,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginBottom: 4,
          }}
        >
          <Ionicons
            name="alert-circle-outline"
            size={18}
            color={colors.warning}
            style={{ marginRight: 6 }}
          />
          <Text
            style={{
              color: colors.warning,
              fontWeight: typography.weights.bold,
              fontSize: typography.sizes.sm,
            }}
          >
            {tx("Veterinary Verification Required", "Doctor Ki Tasdeeq Zaroori Hai")}
          </Text>
        </View>
        <Text
          style={{ color: colors.textSecondary, fontSize: typography.sizes.xs }}
        >
          {tx(
            "Standard broiler vaccination calendar and Cobb 500 growth curves are reference baselines and must be verified by a licensed poultry veterinarian for specific flock conditions.",
            "Vaccine calendar aur Cobb 500 growth charts sirf rehnumai ke liye hain. Inhein licensed poultry doctor se tasdeeq karwayein."
          )}
        </Text>
      </Card> */}

      {/* Farm Notifications & Routine Reminders card removed (owner 2026-12-29): EN/UR preserved commented; scheduled reminders keep working, only card UI hidden.
      {/ * Push & Local Notifications Center * /}
      <Card elevated style={{ backgroundColor: mode === "dark" ? brandColors.primaryAlpha15 : brandColors.primaryBgFaint, borderColor: brandColors.primary, borderWidth: 2, marginBottom: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
          <Ionicons name="notifications" size={22} color={colors.primary} style={{ marginRight: 8 }} />
          <Text style={{ color: mode === "dark" ? brandColors.primarySoft : brandColors.primaryDarker, fontSize: 16, fontWeight: "700" }}>
            {tx("Farm Notifications & Routine Reminders", "Farm Notifications Aur Mamool Ke Reminders")}
          </Text>
        </View>

        <Text style={{ fontSize: 13, color: mode === "dark" ? brandColors.primaryBorderLight : brandColors.primaryDark, marginBottom: 12 }}>
          {tx(
            "Android notification channels and daily routine reminders (Morning 7:30 AM Feed reminder & Evening 7:00 PM Register reminder).",
            "Android notification channels aur rozana mamool ke reminders (Subah 7:30 baje khorak aur Shaam 7:00 baje register)."
          )}
        </Text>

        <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
          <Button
            title={tx("Activate Routine Reminders", "Mamool Ke Reminders Chalu Karein")}
            variant="primary"
            size="sm"
            onPress={enableDefaultRoutineReminders}
            style={{ flex: 1, minWidth: 200 }}
          />
          <Button
            title={tx("🚨 Test Emergency Alert", "🚨 Hangami Alert Test Karein")}
            variant="outline"
            size="sm"
            onPress={testInstantAlert}
            style={{ flex: 1, minWidth: 180, borderColor: "#DC2626" }}
          />
        </View>

        <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 4 }}>
          {tx("Active Scheduled Reminders: ", "Active Scheduled Reminders: ")}<Text style={{ fontWeight: "bold", color: colors.text }}>{scheduledCount}</Text>
        </Text>
      </Card> */}

      {/* App Theme: owner picks the app color; applies immediately and
          is saved on this device (admin + worker screens). */}
      <Card elevated style={{ marginBottom: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
          <Ionicons name="color-palette-outline" size={22} color={colors.primary} style={{ marginRight: 8 }} />
          <Text style={{ color: colors.primary, fontSize: 16, fontWeight: "700" }}>
            {tx("App Theme", "App Ka Rang")}
          </Text>
        </View>
        {/* Description removed at owner request 2026-12-29.
        <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 12 }}>
          {tx(
            "Choose the app color. It applies immediately on this phone and stays after reopening the app.",
            "App ka rang chunein. Isi phone par foran lag jayega aur app dobara kholne par bhi rahega."
          )}
        </Text> */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {brandPaletteOptions.map((option) => {
            const selected = paletteId === option.id;
            return (
              <TouchableOpacity
                key={option.id}
                onPress={() => setPalette(option.id)}
                activeOpacity={0.8}
                style={{
                  width: "30%",
                  minWidth: 96,
                  alignItems: "center",
                  paddingVertical: 12,
                  paddingHorizontal: 6,
                  borderRadius: 14,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? option.swatch : colors.border,
                  backgroundColor: colors.surface,
                }}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: option.swatch,
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 6,
                  }}
                >
                  {selected ? <Ionicons name="checkmark" size={22} color="#FFFFFF" /> : null}
                </View>
                <Text
                  style={{
                    color: selected ? colors.text : colors.textSecondary,
                    fontSize: 12,
                    fontWeight: selected ? "800" : "600",
                    textAlign: "center",
                  }}
                >
                  {tx(option.nameEn, option.nameUr)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Dark Background: owner picks the dark-mode background;
            applies immediately in dark mode, saved on this device.
            Light mode is unaffected. */}
        <View style={{ flexDirection: "row", alignItems: "center", marginTop: 18, marginBottom: 12 }}>
          <Ionicons name="moon-outline" size={20} color={colors.primary} style={{ marginRight: 8 }} />
          <Text style={{ color: colors.primary, fontSize: 15, fontWeight: "700" }}>
            {tx("Dark Background", "Dark Background Ka Rang")}
          </Text>
        </View>
        {/* Description removed at owner request 2026-12-29.
        <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 12 }}>
          {tx(
            "Choose the background for dark mode. It applies immediately in dark mode and stays after reopening the app.",
            "Dark mode ka background chunein. Dark mode mein foran lag jayega aur app dobara kholne par bhi rahega."
          )}
        </Text> */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {darkBackgroundOptions.map((option) => {
            const selected = darkBackgroundId === option.id;
            return (
              <TouchableOpacity
                key={option.id}
                onPress={() => setDarkBackground(option.id)}
                activeOpacity={0.8}
                style={{
                  width: "30%",
                  minWidth: 96,
                  alignItems: "center",
                  paddingVertical: 12,
                  paddingHorizontal: 6,
                  borderRadius: 14,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: colors.surface,
                }}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: option.swatch,
                    borderWidth: 1,
                    borderColor: colors.borderLight,
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 6,
                  }}
                >
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      backgroundColor: option.cardSwatch,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {selected ? <Ionicons name="checkmark" size={16} color="#FFFFFF" /> : null}
                  </View>
                </View>
                <Text
                  style={{
                    color: selected ? colors.text : colors.textSecondary,
                    fontSize: 12,
                    fontWeight: selected ? "800" : "600",
                    textAlign: "center",
                  }}
                >
                  {tx(option.nameEn, option.nameUr)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </Card>

      {/* UI Display Settings */}
      <Card elevated style={{ marginBottom: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
          <Ionicons name="eye-outline" size={22} color={colors.primary} style={{ marginRight: 8 }} />
          <Text style={{ color: colors.primary, fontSize: 16, fontWeight: "700" }}>
            {tx("UI Display Settings", "UI Display Settings")}
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: "600" }}>
              {tx("Show Feed Brand Management", "Feed Brand Management Dikhayein")}
            </Text>
            {/* Feed Brands toggle description removed (owner 2026-12-29): EN/UR preserved commented; toggle title/switch unchanged.
            <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
              {tx(
                "Hide or show the Feed Brands Management section on the Admin Dashboard. Brand data and feed purchase brand selection keep working.",
                "Admin Dashboard par Feed Brands Management section chhupayein ya dikhayein. Brand data aur feed khareed mein brand selection chalta rahega."
              )}
            </Text> */}
          </View>
          <Switch
            value={showFeedBrandManagement}
            onValueChange={handleToggleFeedBrandManagement}
            disabled={savingBrandToggle}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>
        {/* Feed Brands toggle Status line removed (owner 2026-12-29): EN/UR preserved commented.
        <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 8 }}>
          {showFeedBrandManagement
            ? tx("Status: Visible on Dashboard", "Status: Dashboard par nazar aa raha hai")
            : tx("Status: Hidden from Dashboard", "Status: Dashboard se chhupa hua hai")}
        </Text> */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 16 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: "600" }}>
              {tx("Show Hatcheries & Breeds Catalog", "Hatcheries & Breeds Catalog Dikhayein")}
            </Text>
            {/* Hatcheries toggle description removed (owner 2026-12-29): EN/UR preserved commented; toggle title/switch unchanged.
            <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
              {tx(
                "Hide or show the Hatcheries & Breeds Catalog section on the Admin Dashboard. Hatchery/breed data and flock form selection keep working.",
                "Admin Dashboard par Hatcheries & Breeds Catalog section chhupayein ya dikhayein. Hatchery/breed data aur flock form mein selection chalta rahega."
              )}
            </Text> */}
          </View>
          <Switch
            value={showHatcheriesBreedsCatalog}
            onValueChange={handleToggleHatcheriesBreedsCatalog}
            disabled={savingCatalogToggle}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>
        {/* Hatcheries toggle Status line removed (owner 2026-12-29): EN/UR preserved commented.
        <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 8 }}>
          {showHatcheriesBreedsCatalog
            ? tx("Status: Visible on Dashboard", "Status: Dashboard par nazar aa raha hai")
            : tx("Status: Hidden from Dashboard", "Status: Dashboard se chhupa hua hai")}
        </Text> */}
      </Card>

      {/* Current Settings Summary (form opens in a pop-up) */}
      <Card elevated>
        <Text
          style={{
            color: colors.primary,
            fontSize: 16,
            fontWeight: "700",
            marginBottom: 8,
          }}
        >
          {tx("Farm Identity & Profile", "Farm Ki Pehchan Aur Profile")}
        </Text>
        {[
          [tx("Farm Name", "Farm Ka Naam"), farmName],
          [tx("Owner / Manager Name", "Malik / Manager Ka Naam"), ownerName],
          [tx("Location / Address", "Pata / Location"), location],
          [tx("Contact Phone", "Rabta Number"), phone],
          [
            tx("Batch & Shed Architecture:", "Flock Aur Shed Ka Nizaam:"),
            batchScope === "multi_shed"
              ? tx("Multi-Shed Flock (Combined)", "Tamam Sheds Ka Mushtarka Flock")
              : tx("Per-Shed Batches (Isolated)", "Har Shed Ka Alag Flock"),
          ],
          [
            tx("Daily Mortality Spike Trigger (%)", "Rozana Mortality Spike Trigger (%)"),
            `${mortalitySpike}%`,
          ],
          [
            tx("Low Feed Stock Warning Level", "Khorak Kam Honay Ka Alert Level"),
            `${lowFeedBags} bags`,
          ],
          [
            tx("Medicine Expiry Warning Window", "Dawai Khatam Honay Ka Alert Window"),
            `${medExpiryDays} days`,
          ],
          [
            tx("Pending Payment Overdue Window", "Baqaya Payment Overdue Window"),
            `${paymentOverdueDays} days`,
          ],
        ].map(([label, value]) => (
          <View
            key={label}
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              paddingVertical: 4,
              gap: 12,
            }}
          >
            <Text style={{ color: colors.textSecondary, fontSize: 13, flex: 1 }}>
              {label}
            </Text>
            <Text
              style={{
                color: colors.text,
                fontSize: 13,
                fontWeight: "600",
                flex: 1,
                textAlign: "right",
              }}
            >
              {value || "—"}
            </Text>
          </View>
        ))}
        <Button
          title={tx("Edit Settings", "Settings Edit Karein")}
          onPress={() => setShowSettingsForm(true)}
          size="lg"
          style={{ marginTop: spacing.sm }}
        />
      </Card>
    </ScrollView>

      {/* Farm Settings Form (pop-up) */}
      <FormModal
        visible={showSettingsForm}
        title={tx("Farm Settings & Operational Thresholds", "Farm Ki Settings Aur Hadood")}
        onClose={() => setShowSettingsForm(false)}
      >
      {/* Farm Profile Card */}
      <Card elevated>
        <Text
          style={{
            color: colors.primary,
            fontSize: 16,
            fontWeight: "700",
            marginBottom: 8,
          }}
        >
          {tx("Farm Identity & Profile", "Farm Ki Pehchan Aur Profile")}
        </Text>
        <Input label={tx("Farm Name", "Farm Ka Naam")} value={farmName} onChangeText={setFarmName} />
        <Input
          label={tx("Owner / Manager Name", "Malik / Manager Ka Naam")}
          value={ownerName}
          onChangeText={setOwnerName}
        />
        <Input
          label={tx("Location / Address", "Pata / Location")}
          value={location}
          onChangeText={setLocation}
        />
        <Input label={tx("Contact Phone", "Rabta Number")} value={phone} onChangeText={setPhone} />
      </Card>

      {/* Paper Register & Shed Customizations */}
      <Card elevated style={{ marginTop: spacing.md }}>
        <Text
          style={{
            color: colors.primary,
            fontSize: 16,
            fontWeight: "700",
            marginBottom: 8,
          }}
        >
          {tx("Paper Register & Shed Structure", "Register Aur Shed Ki Tarteeb")}
        </Text>

        <Text
          style={{ fontSize: 13, color: colors.textSecondary, marginBottom: 8 }}
        >
          {tx("Batch & Shed Architecture:", "Flock Aur Shed Ka Nizaam:")}
        </Text>
        <View style={{ flexDirection: "row", marginBottom: 12 }}>
          <Button
            title={tx("Multi-Shed Flock (Combined)", "Tamam Sheds Ka Mushtarka Flock")}
            variant={batchScope === "multi_shed" ? "primary" : "outline"}
            size="sm"
            onPress={() => setBatchScope("multi_shed")}
            style={{ marginRight: 8, flex: 1 }}
          />
          <Button
            title={tx("Per-Shed Batches (Isolated)", "Har Shed Ka Alag Flock")}
            variant={batchScope === "per_shed" ? "primary" : "outline"}
            size="sm"
            onPress={() => setBatchScope("per_shed")}
            style={{ flex: 1 }}
          />
        </View>

      </Card>

      {/* Automated Alert Thresholds */}
      <Card elevated style={{ marginTop: spacing.md }}>
        <Text
          style={{
            color: colors.secondary,
            fontSize: 16,
            fontWeight: "700",
            marginBottom: 8,
          }}
        >
          {tx("Automated Alert Thresholds", "Khudkar Alert Ki Hadood")}
        </Text>

        <Input
          label={tx("Daily Mortality Spike Trigger (%)", "Rozana Mortality Spike Trigger (%)")}
          value={mortalitySpike}
          onChangeText={setMortalitySpike}
          keyboardType="decimal-pad"
          suffix="%"
          helperText={tx("Triggers critical alert if single-day mortality exceeds this rate", "Agar ek din ki mortality is se barh jaye to emergency alert chalega")}
        />

        <Input
          label={tx("Low Feed Stock Warning Level", "Khorak Kam Honay Ka Alert Level")}
          value={lowFeedBags}
          onChangeText={setLowFeedBags}
          keyboardType="numeric"
          suffix="bags"
        />

        <Input
          label={tx("Medicine Expiry Warning Window", "Dawai Khatam Honay Ka Alert Window")}
          value={medExpiryDays}
          onChangeText={setMedExpiryDays}
          keyboardType="numeric"
          suffix="days"
        />

        <Input
          label={tx("Pending Payment Overdue Window", "Baqaya Payment Overdue Window")}
          value={paymentOverdueDays}
          onChangeText={setPaymentOverdueDays}
          keyboardType="numeric"
          suffix="days"
        />

        <Button
          title={saving ? tx("Saving Settings...", "Settings Mehfooz Ho Rahi Hain...") : tx("Save Settings & Thresholds", "Settings Mehfooz Karein")}
          onPress={handleSave}
          loading={saving}
          size="lg"
          style={{ marginTop: spacing.sm }}
        />
      </Card>
      </FormModal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 40,
  },
});
