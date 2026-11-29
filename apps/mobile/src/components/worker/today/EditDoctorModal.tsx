import React from "react";
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../theme";
import { useTranslation } from "react-i18next";
import { DoctorContactItem } from "./types";
import { FormField } from "./FormField";
import { modalStyles as styles } from "./modalStyles";

export interface EditDoctorModalProps {
  visible: boolean;
  target: DoctorContactItem | null;
  onClose: () => void;
  onUpdate: () => void;
  name: string;
  onChangeName: (v: string) => void;
  phone: string;
  onChangePhone: (v: string) => void;
  specialization: string;
  onChangeSpecialization: (v: string) => void;
  availableHours: string;
  onChangeAvailableHours: (v: string) => void;
}

export function EditDoctorModal({
  visible,
  target,
  onClose,
  onUpdate,
  name,
  onChangeName,
  phone,
  onChangePhone,
  specialization,
  onChangeSpecialization,
  availableHours,
  onChangeAvailableHours,
}: EditDoctorModalProps) {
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
        <View style={[styles.modalContent, { maxWidth: 500, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
          <View style={[styles.modalHeader, { backgroundColor: "#7C3AED" }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="create" size={20} color="#FFFFFF" />
              <Text style={styles.modalTitle}>{tx("Edit Doctor Information", "Doctor Ki Maloomat Edit Karein")}</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ padding: 14, maxHeight: 460 }}>
            <FormField
              label={tx("Doctor Name", "Doctor Ka Naam")}
              value={name}
              onChangeText={onChangeName}
              placeholder="Dr. Ahsan"
            />

            <FormField
              label={tx("Phone Number", "Phone Number")}
              value={phone}
              onChangeText={onChangePhone}
              placeholder="0300-5551234"
              keyboardType="phone-pad"
            />

            <FormField
              label={tx("Specialization / Specialty", "Shoba / Specialization")}
              value={specialization}
              onChangeText={onChangeSpecialization}
              placeholder="Poultry Specialist"
            />

            <FormField
              label={tx("Available Hours / Clinic", "Auqaat-e-Kaar")}
              value={availableHours}
              onChangeText={onChangeAvailableHours}
              placeholder="09:00 AM - 08:00 PM"
            />

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                onPress={onClose}
                style={[styles.modalCancelBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{tx("Cancel", "Radd Karein")}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={onUpdate}
                style={styles.modalSaveBtnPurple}
              >
                <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={styles.modalSaveText}>{tx("Update Doctor", "Doctor Update Karein")}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
