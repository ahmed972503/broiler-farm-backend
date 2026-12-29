import React from "react";
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme, brandColors } from "../../../theme";
import { useTranslation } from "react-i18next";
import { FormField } from "./FormField";
import { modalStyles as styles } from "./modalStyles";

export interface AddMedicineModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: () => void;
  disease: string;
  onChangeDisease: (v: string) => void;
  solution: string;
  onChangeSolution: (v: string) => void;
  dosage: string;
  onChangeDosage: (v: string) => void;
  doctorName: string;
  onChangeDoctorName: (v: string) => void;
  doctorPhone: string;
  onChangeDoctorPhone: (v: string) => void;
  cost: string;
  onChangeCost: (v: string) => void;
}

export function AddMedicineModal({
  visible,
  onClose,
  onSave,
  disease,
  onChangeDisease,
  solution,
  onChangeSolution,
  dosage,
  onChangeDosage,
  doctorName,
  onChangeDoctorName,
  doctorPhone,
  onChangeDoctorPhone,
  cost,
  onChangeCost,
}: AddMedicineModalProps) {
  const { colors } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
          <View style={[styles.modalHeader, { backgroundColor: brandColors.primaryDarker }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <MaterialCommunityIcons name="pill" size={20} color="#FFFFFF" />
              <Text style={styles.modalTitle}>{tx("Add Medicine About Chooza", "Choozay Ki Dawaai Shamil Karein")}</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ padding: 14 }}>
            <FormField
              label={tx("Disease Name", "Bimari Ka Naam")}
              value={disease}
              onChangeText={onChangeDisease}
              placeholder="e.g. CRD / Saans Ka Masla, Heat Stress, E.Coli"
            />

            <FormField
              label={tx("Prescribed Medicine / Solution", "Tajweez Karda Dawaai / Solution")}
              value={solution}
              onChangeText={onChangeSolution}
              placeholder="e.g. Ventilin + Mucolator + Respifine"
              textColor={brandColors.primary}
            />

            <FormField
              label={tx("Dosage & Usage Instructions", "Dene Ka Tareeqa / Miqdar")}
              value={dosage}
              onChangeText={onChangeDosage}
              placeholder="Subah ke 200L taza paani mein 3 din musalsal"
            />

            <View style={styles.formRow}>
              <FormField
                label={tx("Consultant Doctor", "Doctor Ka Naam")}
                value={doctorName}
                onChangeText={onChangeDoctorName}
                placeholder="Dr. Ahsan"
                containerStyle={{ flex: 1, marginRight: 10, marginBottom: 0 }}
              />
              <FormField
                label={tx("Doctor Phone", "Doctor Phone")}
                value={doctorPhone}
                onChangeText={onChangeDoctorPhone}
                placeholder="0300-5551234"
                keyboardType="phone-pad"
                containerStyle={{ flex: 1, marginBottom: 0 }}
              />
            </View>

            <FormField
              label={tx("Medicine / Treatment Cost (Rs.) - Optional", "Dawai / Ilaj Ka Kharcha - Rs. (Ikhtiyari)")}
              value={cost}
              onChangeText={onChangeCost}
              placeholder="e.g. 3500"
              keyboardType="numeric"
            />

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                onPress={onClose}
                style={[styles.modalCancelBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{tx("Cancel", "Radd Karein")}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={onSave}
                style={styles.modalSaveBtnGreen}
              >
                <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={styles.modalSaveText}>{tx("Save Medicine Guide", "Dawaai Save Karein")}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}


