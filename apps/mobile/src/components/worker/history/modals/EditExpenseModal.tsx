import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Input } from "../../../components/ui";

export interface EditExpenseModalProps {
  editingExpense: any;
  editExpAmount: string;
  setEditExpAmount: (val: string) => void;
  editExpCategory: string;
  setEditExpCategory: (val: string) => void;
  editExpDesc: string;
  setEditExpDesc: (val: string) => void;
  editExpPaidTo: string;
  setEditExpPaidTo: (val: string) => void;
  editSubmitting: boolean;
  onSave: () => void;
  onClose: () => void;
  tx: (en: string, ur: string) => string;
  colors: any;
  mode?: string;
}

export default function EditExpenseModal({
  editingExpense,
  editExpAmount,
  setEditExpAmount,
  editExpCategory,
  setEditExpCategory,
  editExpDesc,
  setEditExpDesc,
  editExpPaidTo,
  setEditExpPaidTo,
  editSubmitting,
  onSave,
  onClose,
  tx,
  colors,
}: EditExpenseModalProps) {
  if (!editingExpense) return null;

  return (
    <Modal
      visible={true}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View
          style={[
            styles.modalContainer,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              maxWidth: 480,
              width: "92%",
            },
          ]}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Ionicons name="create-outline" size={20} color="#D97706" />
              <Text style={{ fontSize: 16, fontWeight: "800", color: colors.text }}>
                {tx("Edit Expense Record", "Kharcha Tabdeel Karein")}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close-outline" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <Input
            label={tx("Amount (Rs.) *", "Raqam (Rs.) *")}
            placeholder="Amount"
            keyboardType="numeric"
            value={editExpAmount}
            onChangeText={setEditExpAmount}
          />

          {/* Category Pills */}
          <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textSecondary, marginTop: 4, marginBottom: 6 }}>
            {tx("Category *", "Kharche Ki Qisam *")}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
            {[
              { id: "food_tea", label: tx("Tea & Meals", "Chai / Khana") },
              { id: "fuel_generator", label: tx("Diesel / Fuel", "Generator Diesel") },
              { id: "cleaning_disinfection", label: tx("Cleaning", "Safai / Choona") },
              { id: "transport", label: tx("Transport", "Kiraya") },
              { id: "maintenance", label: tx("Maintenance", "Marammat") },
              { id: "misc", label: tx("Misc", "Mutafarriq") },
            ].map((cat) => {
              const isSel = editExpCategory === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => setEditExpCategory(cat.id)}
                  style={[
                    styles.catPill,
                    {
                      backgroundColor: isSel ? "#D97706" : colors.surface,
                      borderColor: isSel ? "#D97706" : colors.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: isSel ? "800" : "600", color: isSel ? "#FFFFFF" : colors.text }}>
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Input
            label={tx("Description / Remarks", "Tafseel / Wajah")}
            value={editExpDesc}
            onChangeText={setEditExpDesc}
          />

          <Input
            label={tx("Paid To / Recipient", "Kis Ko Ada Kiye")}
            value={editExpPaidTo}
            onChangeText={setEditExpPaidTo}
          />

          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.modalCancelBtn, { borderColor: colors.border }]}
            >
              <Text style={{ color: colors.textSecondary, fontWeight: "700", fontSize: 13 }}>
                {tx("Cancel", "Radd Karein")}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onSave}
              disabled={editSubmitting}
              style={[styles.modalSaveBtn, { backgroundColor: "#D97706" }]}
            >
              <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 13 }}>
                {editSubmitting ? tx("Saving...", "Mehfooz...") : tx("Save Changes", "Tabdeeli Mehfooz Karein")}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  modalContainer: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 6,
  },
  catPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  modalSaveBtn: {
    flex: 1.5,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
});
