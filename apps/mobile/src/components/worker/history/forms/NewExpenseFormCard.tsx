import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Input, Button } from "../../../ui";
import { WorkerExpensePreset } from "../types";

export interface NewExpenseFormCardProps {
  visible?: boolean;
  expCategory: string;
  setExpCategory: (val: string) => void;
  expAmount: string;
  setExpAmount: (val: string) => void;
  expDesc: string;
  setExpDesc: (val: string) => void;
  expPaidTo: string;
  setExpPaidTo: (val: string) => void;
  expSubmitting: boolean;
  onSave: () => void;
  onCancel?: () => void;
  presets: WorkerExpensePreset[];
  tx: (en: string, ur: string) => string;
  isUrdu?: boolean;
  colors: any;
  borderRadius?: any;
  typography?: any;
  mode?: string;
}

export default function NewExpenseFormCard({
  visible = true,
  expCategory,
  setExpCategory,
  expAmount,
  setExpAmount,
  expDesc,
  setExpDesc,
  expPaidTo,
  setExpPaidTo,
  expSubmitting,
  onSave,
  presets,
  tx,
  isUrdu = false,
  colors,
  borderRadius,
  typography,
}: NewExpenseFormCardProps) {
  if (!visible) return null;

  return (
    <View
      style={[
        styles.addCardBox,
        {
          backgroundColor: colors.card,
          borderColor: "#D97706",
          borderRadius: borderRadius?.md ?? 8,
        },
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
        <Ionicons name="add-circle" size={18} color="#D97706" style={{ marginRight: 6 }} />
        <Text style={{ fontSize: typography?.sizes?.base ?? 14, fontWeight: typography?.weights?.bold ?? "700", color: "#D97706" }}>
          {tx("Record Farm Petty Expense", "Naya Roz-Marra Kharcha Darj Karein")}
        </Text>
      </View>

      {/* 1-Tap Presets */}
      <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginBottom: 6 }}>
        {tx("Quick 1-Tap Presets (Jaldi Darj Karein):", "Asaan 1-Tap Presets (Jaldi Darj Karein):")}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {presets.map((p, idx) => (
            <TouchableOpacity
              key={idx}
              onPress={() => {
                setExpCategory(p.category);
                setExpAmount(p.suggestedAmount);
                setExpDesc(isUrdu ? p.defaultDescUr : p.defaultDesc);
              }}
              style={[
                styles.workerPresetChip,
                {
                  backgroundColor: expCategory === p.category && expAmount === p.suggestedAmount ? "#FEF3C7" : colors.surface,
                  borderColor: expCategory === p.category && expAmount === p.suggestedAmount ? "#D97706" : colors.border,
                },
              ]}
            >
              <Ionicons name={p.icon as any} size={13} color="#D97706" style={{ marginRight: 4 }} />
              <Text style={{ fontSize: 11, fontWeight: "700", color: colors.text }}>
                {isUrdu ? p.labelUr : p.label} (Rs. {p.suggestedAmount})
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Amount Input */}
      <Input
        label={tx("Amount (Rs.) *", "Raqam (Rs.) *")}
        placeholder="e.g. 250"
        keyboardType="numeric"
        value={expAmount}
        onChangeText={setExpAmount}
      />

      {/* Category Pills */}
      <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginTop: 4, marginBottom: 6 }}>
        {tx("Expense Category *", "Kharche Ki Qisam *")}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
        {[
          { id: "food_tea", label: tx("Tea & Meals", "Chai / Khana"), icon: "cafe" },
          { id: "fuel_generator", label: tx("Diesel / Fuel", "Generator Diesel"), icon: "speedometer" },
          { id: "cleaning_disinfection", label: tx("Cleaning / Lime", "Safai / Choona"), icon: "sparkles" },
          { id: "transport", label: tx("Fare / Transport", "Kiraya / Rickshaw"), icon: "bicycle" },
          { id: "maintenance", label: tx("Repair / Bijli", "Marammat / Bijli"), icon: "hammer" },
          { id: "misc", label: tx("Misc Petty Cash", "Mutafarriq"), icon: "receipt" },
        ].map((cat) => {
          const isSel = expCategory === cat.id;
          return (
            <TouchableOpacity
              key={cat.id}
              onPress={() => setExpCategory(cat.id)}
              style={[
                styles.catPill,
                {
                  backgroundColor: isSel ? "#D97706" : colors.surface,
                  borderColor: isSel ? "#D97706" : colors.border,
                },
              ]}
            >
              <Ionicons name={cat.icon as any} size={12} color={isSel ? "#FFFFFF" : colors.textSecondary} style={{ marginRight: 4 }} />
              <Text style={{ fontSize: 11, fontWeight: isSel ? "800" : "600", color: isSel ? "#FFFFFF" : colors.text }}>
                {cat.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Description Input */}
      <Input
        label={tx("Description / Remarks", "Tafseel / Wajah")}
        placeholder={tx("e.g. Sham ki chai labor ke liye", "e.g. Sham ki chai labor ke liye")}
        value={expDesc}
        onChangeText={setExpDesc}
      />

      {/* Paid To Input */}
      <Input
        label={tx("Paid To / Shop Name", "Kis Ko Ada Kiye / Dukan")}
        placeholder={tx("e.g. Local Hotel / PSO Pump", "e.g. Hotel / PSO Pump / Dukan")}
        value={expPaidTo}
        onChangeText={setExpPaidTo}
      />

      <View style={{ marginTop: 10 }}>
        <Button
          title={expSubmitting ? tx("Saving...", "Mehfooz Ho Raha Hai...") : tx("Save Expense", "Kharcha Mehfooz Karein")}
          onPress={onSave}
          loading={expSubmitting}
          size="md"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  addCardBox: {
    borderWidth: 1.5,
    padding: 12,
    marginBottom: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  workerPresetChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  catPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
});
