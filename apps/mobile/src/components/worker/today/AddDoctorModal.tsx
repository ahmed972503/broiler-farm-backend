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
import { FormField } from "./FormField";
import { modalStyles as styles } from "./modalStyles";

export interface AddDoctorModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: () => void;
  name: string;
  onChangeName: (val: string) => void;
  phone: string;
  onChangePhone: (val: string) => void;
  specialization: string;
  onChangeSpecialization: (val: string) => void;
  availableHours: string;
  onChangeAvailableHours: (val: string) => void;
}

export function AddDoctorModal({
  visible,
  onClose,
  onSave,
  name,
  onChangeName,
  phone,
  onChangePhone,
  specialization,
  onChangeSpecialization,
  availableHours,
  onChangeAvailableHours,
}: AddDoctorModalProps) {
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
          <View style={[styles.modalHeader, { backgroundColor: "#7C3AED" }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Ionicons name="person-add" size={20} color="#FFFFFF" />
              <Text style={styles.modalTitle}>{tx("Add Doctor Information", "Doctor Ki Maloomat Shamil Karein")}</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ padding: 14 }}>
            <FormField
              label={tx("Doctor Name", "Doctor Ka Naam")}
              value={name}
              onChangeText={onChangeName}
              placeholder="Dr. Ahsan (Poultry Specialist)"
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
              placeholder="Poultry Specialist / Broiler Consultant"
            />

            <FormField
              label={tx("Available Hours / Clinic", "Auqaat-e-Kaar")}
              value={availableHours}
              onChangeText={onChangeAvailableHours}
              placeholder="08:00 AM - 10:00 PM (Emergency 24/7)"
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
                style={styles.modalSaveBtnPurple}
              >
                <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={styles.modalSaveText}>{tx("Save Doctor", "Doctor Save Karein")}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
