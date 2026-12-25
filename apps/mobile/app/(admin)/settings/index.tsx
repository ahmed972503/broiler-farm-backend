import React, { useState, useEffect } from "react";
import { View, Text, ScrollView, StyleSheet, Alert, Switch } from "react-native";
import { useTheme } from "../../../src/theme";
import { Card, Button, Input, showToast, FormModal } from "../../../src/components/ui";
import { apiFetch, getCachedApiData } from "../../../src/api/client";
import { Ionicons } from "@expo/vector-icons";
import { useNotifications } from "../../../src/hooks/useNotifications";
import { useTranslation } from "react-i18next";
import { showDialog } from "../../../src/components/ui/AppDialog";

export default function SettingsScreen() {
  const { colors, typography, spacing, mode } = useTheme();
  const { scheduledCount, enableDefaultRoutineReminders, testInstantAlert } = useNotifications();
  const { t, i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const cached = getCachedApiData("/api/settings");
  // Empty until API/settings hydrate — do not invent owner/phone identity
  const [farmName, setFarmName] = useState(cached?.farmName || "");
  const [ownerName, setOwnerName] = useState(cached?.ownerName || "");
  const [location, setLocation] = useState(cached?.location || "");
  const [phone, setPhone] = useState(cached?.phone || "");
  const [bagWeight, setBagWeight] = useState(cached?.defaultFeedBagWeightKg?.toString() || "50.0");

  // Paper Register & Architecture Customizations
  const [customColumnLabel, setCustomColumnLabel] = useState(cached?.customDailyColumnLabel || "E.S");
  const [customColumnEnabled, setCustomColumnEnabled] = useState(cached?.customDailyColumnEnabled ?? true);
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
  const [showSettingsForm, setShowSettingsForm] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      const res = await apiFetch("/api/settings");
      if (res.success && res.data) {
        const d = res.data;
        if (d.farmName) setFarmName(d.farmName);
        if (d.ownerName) setOwnerName(d.ownerName);
        if (d.location) setLocation(d.location);
        if (d.phone) setPhone(d.phone);
        if (d.defaultFeedBagWeightKg)
          setBagWeight(d.defaultFeedBagWeightKg.toString());
        if (d.customDailyColumnLabel)
          setCustomColumnLabel(d.customDailyColumnLabel);
        if (d.customDailyColumnEnabled !== undefined)
          setCustomColumnEnabled(d.customDailyColumnEnabled);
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
        showDialog("Error", res.error || "Failed to update settings");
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
        showDialog("Error", res.error || "Failed to update settings");
      }
    } catch (err: any) {
      setShowHatcheriesBreedsCatalog(!value);
      showDialog("Error", err.message);
    } finally {
      setSavingCatalogToggle(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await apiFetch("/api/settings", {
        method: "PUT",
        body: JSON.stringify({
          farmName: farmName.trim(),
          ownerName: ownerName.trim(),
          location: location.trim(),
          phone: phone.trim(),
          defaultFeedBagWeightKg: parseFloat(bagWeight) || 50,
          customDailyColumnLabel: customColumnLabel.trim() || "E.S",
          customDailyColumnEnabled: customColumnEnabled,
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
        showToast({
          type: "error",
          title: "Save Failed",
          message: res.error || "Failed to update settings",
        });
        showDialog("Error", res.error || "Failed to update settings");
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
        <Text
          style={{ color: colors.textSecondary, fontSize: typography.sizes.sm }}
        >
          {tx(
            "Configure farm identity, default bag weight, and automated alert trigger levels",
            "Farm ki pehchan, bori ka wazan aur khudkar alerts ki tarteeb"
          )}
        </Text>
      </View>

      {/* Veterinary Verification Required Banner */}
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
      </Card>

      {/* Push & Local Notifications Center */}
      <Card elevated style={{ backgroundColor: mode === "dark" ? "rgba(5, 150, 105, 0.15)" : "#F0FDF4", borderColor: "#059669", borderWidth: 2, marginBottom: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
          <Ionicons name="notifications" size={22} color={colors.primary} style={{ marginRight: 8 }} />
          <Text style={{ color: mode === "dark" ? "#34D399" : "#065F46", fontSize: 16, fontWeight: "700" }}>
            {tx("Farm Notifications & Routine Reminders", "Farm Notifications Aur Mamool Ke Reminders")}
          </Text>
        </View>

        <Text style={{ fontSize: 13, color: mode === "dark" ? "#A7F3D0" : "#047857", marginBottom: 12 }}>
          {tx(
            "Android notification channels and daily routine reminders (Morning 7:30 AM Feed reminder & Evening 7:00 PM Register reminder).",
            "Android notification channels aur rozana mamool ke reminders (Subah 7:30 baje khorak aur Shaam 7:00 baje register)."
          )}
        </Text>

        <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
          <Button
            title={tx("⏰ Activate Routine Reminders", "⏰ Mamool Ke Reminders Chalu Karein")}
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
            <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
              {tx(
                "Hide or show the Feed Brands Management section on the Admin Dashboard. Brand data and feed purchase brand selection keep working.",
                "Admin Dashboard par Feed Brands Management section chhupayein ya dikhayein. Brand data aur feed khareed mein brand selection chalta rahega."
              )}
            </Text>
          </View>
          <Switch
            value={showFeedBrandManagement}
            onValueChange={handleToggleFeedBrandManagement}
            disabled={savingBrandToggle}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>
        <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 8 }}>
          {showFeedBrandManagement
            ? tx("Status: Visible on Dashboard", "Status: Dashboard par nazar aa raha hai")
            : tx("Status: Hidden from Dashboard", "Status: Dashboard se chhupa hua hai")}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 16 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: "600" }}>
              {tx("Show Hatcheries & Breeds Catalog", "Hatcheries & Breeds Catalog Dikhayein")}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
              {tx(
                "Hide or show the Hatcheries & Breeds Catalog section on the Admin Dashboard. Hatchery/breed data and flock form selection keep working.",
                "Admin Dashboard par Hatcheries & Breeds Catalog section chhupayein ya dikhayein. Hatchery/breed data aur flock form mein selection chalta rahega."
              )}
            </Text>
          </View>
          <Switch
            value={showHatcheriesBreedsCatalog}
            onValueChange={handleToggleHatcheriesBreedsCatalog}
            disabled={savingCatalogToggle}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>
        <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 8 }}>
          {showHatcheriesBreedsCatalog
            ? tx("Status: Visible on Dashboard", "Status: Dashboard par nazar aa raha hai")
            : tx("Status: Hidden from Dashboard", "Status: Dashboard se chhupa hua hai")}
        </Text>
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
            tx("Default Feed Bag Weight (kg)", "Khorak Ki Bori Ka Wazan (kg)"),
            `${bagWeight} kg/bag`,
          ],
          [
            tx("Batch & Shed Architecture:", "Flock Aur Shed Ka Nizaam:"),
            batchScope === "multi_shed"
              ? tx("Multi-Shed Flock (Combined)", "Tamam Sheds Ka Mushtarka Flock")
              : tx("Per-Shed Batches (Isolated)", "Har Shed Ka Alag Flock"),
          ],
          [
            tx("Custom Daily Column Header", "Register Ka Izafi Column"),
            `${customColumnLabel} (${customColumnEnabled ? tx("Enabled", "Chalu Hai") : tx("Disabled", "Band Hai")})`,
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
        <Input
          label={tx("Default Feed Bag Weight (kg)", "Khorak Ki Bori Ka Wazan (kg)")}
          value={bagWeight}
          onChangeText={setBagWeight}
          keyboardType="decimal-pad"
          suffix="kg/bag"
          helperText={tx("Pakistan poultry standard is 50.0 kg", "Pakistan poultry standard 50.0 kg hai")}
        />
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

        <Input
          label={tx("Custom Daily Column Header", "Register Ka Izafi Column")}
          value={customColumnLabel}
          onChangeText={setCustomColumnLabel}
          helperText={tx("Default 'E.S' column from paper register. Excluded from automated formulas until assigned.", "Register ka 'E.S' column. Formula se alag rehta hai jab tak mutayyan na ho.")}
        />

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 4,
          }}
        >
          <Text style={{ color: colors.text, fontSize: 14 }}>
            {tx("Enable Custom Daily Column in Register:", "Register Mein Izafi Column Chalu Karein:")}
          </Text>
          <Button
            title={customColumnEnabled ? tx("Enabled", "Chalu Hai") : tx("Disabled", "Band Hai")}
            variant={customColumnEnabled ? "secondary" : "outline"}
            size="sm"
            onPress={() => setCustomColumnEnabled(!customColumnEnabled)}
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
