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
import { MORTALITY_REASONS } from "./types";
import { modalStyles as styles } from "./modalStyles";

export interface MortalityReasonModalProps {
  visible: boolean;
  onClose: () => void;
  selectedReason: string;
  isCustomReason: boolean;
  customReasonNote: string;
  onSelectReason: (reason: string, isCustom: boolean) => void;
}

export function MortalityReasonModal({
  visible,
  onClose,
  selectedReason,
  isCustomReason,
  customReasonNote,
  onSelectReason,
}: MortalityReasonModalProps) {
  const { colors, mode } = useTheme();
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
        <View style={[styles.modalContent, { maxWidth: 440, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
          <View style={[styles.modalHeader, { backgroundColor: "#1E40AF" }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="list-circle" size={20} color="#FFFFFF" />
              <Text style={styles.modalTitle}>{tx("Select Mortality Reason", "Mout Ki Wajah Chunein")}</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ padding: 14, maxHeight: 420 }}>
            {MORTALITY_REASONS.map((r, idx) => {
              const reasonLabel = isUrdu ? r.ur : r.en;
              const isSelected = selectedReason === reasonLabel || (r.en === "Other / Custom" && isCustomReason);
              return (
                <TouchableOpacity
                  key={idx}
                  onPress={() => {
                    if (r.en === "Other / Custom") {
                      onSelectReason(customReasonNote || (isUrdu ? "Koi Aur Wajah" : "Other / Custom"), true);
                    } else {
                      onSelectReason(reasonLabel, false);
                    }
                    onClose();
                  }}
                  style={[
                    styles.reasonOptionItem,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                    isSelected && [styles.reasonOptionItemActive, { backgroundColor: mode === "dark" ? "rgba(37, 99, 235, 0.2)" : "#EFF6FF", borderColor: "#3B82F6" }],
                  ]}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <Ionicons
                      name={r.icon as any}
                      size={18}
                      color={isSelected ? (mode === "dark" ? "#93C5FD" : "#1E40AF") : colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.reasonOptionText,
                        { color: colors.text },
                        isSelected && [styles.reasonOptionTextActive, { color: mode === "dark" ? "#93C5FD" : "#1E40AF" }],
                      ]}
                    >
                      {reasonLabel}
                    </Text>
                  </View>
                  {isSelected ? (
                    <Ionicons name="checkmark-circle" size={18} color="#2563EB" />
                  ) : (
                    <Ionicons name="chevron-forward" size={14} color={colors.border} />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
