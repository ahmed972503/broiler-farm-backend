import React, { useEffect } from "react";
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../../theme";
import { useTranslation } from "react-i18next";
import { DeleteTarget } from "./types";
import { modalStyles as styles } from "./modalStyles";

export interface DeleteConfirmModalProps {
  visible: boolean;
  target: DeleteTarget | null;
  onClose: () => void;
  onConfirmDelete: () => void;
}

export function DeleteConfirmModal({
  visible,
  target,
  onClose,
  onConfirmDelete,
}: DeleteConfirmModalProps) {
  const { colors, mode } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  // Web: dismiss on Escape. On native, `onRequestClose` already handles the
  // hardware back button.
  useEffect(() => {
    if (!visible || Platform.OS !== "web" || typeof document === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [visible, onClose]);

  // Web-only backdrop click; native taps use the explicit Cancel button.
  const overlayWebProps: any =
    Platform.OS === "web"
      ? {
          onClick: (event: any) => {
            if (event.target === event.currentTarget) onClose();
          },
        }
      : {};

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay} {...overlayWebProps}>
        <View style={[styles.modalContent, { maxWidth: 460, padding: 0, overflow: "hidden", backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
          <View style={[styles.modalHeader, { backgroundColor: "#DC2626" }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="trash" size={20} color="#FFFFFF" />
              <Text style={styles.modalTitle}>{tx("Delete Record?", "Record Delete Karein?")}</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={{ padding: 20 }}>
            <Text style={{ fontSize: 16, fontWeight: "800", color: colors.text, marginBottom: 6 }}>
              {target?.title}
            </Text>
            {target?.subtitle ? (
              <Text style={{ fontSize: 13, color: colors.textSecondary, marginBottom: 14, lineHeight: 18 }}>
                {target.subtitle}
              </Text>
            ) : null}

            <View style={{ backgroundColor: mode === "dark" ? "rgba(220, 38, 38, 0.15)" : "#FEF2F2", padding: 12, borderRadius: 8, borderWidth: 1, borderColor: mode === "dark" ? "#EF4444" : "#FECACA", marginBottom: 20 }}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: mode === "dark" ? "#FCA5A5" : "#B91C1C", lineHeight: 18 }}>
                {tx(
                  "⚠️ Are you sure you want to delete this record? This action cannot be undone.",
                  "⚠️ Kya aap waqai is record ko table se hatana chahtay hain? Yeh amal wapas nahi laya ja sake ga."
                )}
              </Text>
            </View>

            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
              <TouchableOpacity
                onPress={onClose}
                style={[styles.modalCancelBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{tx("No, Cancel", "Nahi, Radd Karein")}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={onConfirmDelete}
                style={styles.modalSaveBtnRed}
              >
                <Ionicons name="trash-outline" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={styles.modalSaveText}>{tx("Yes, Delete", "Haan, Delete Karein")}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
