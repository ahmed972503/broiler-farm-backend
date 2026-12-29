import React from "react";
import {
  View,
  Text,
  Modal,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../theme";
import { GlobalToastContainer } from "./Toast";

interface FormModalProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}

/**
 * Reusable pop-up (modal) wrapper for forms.
 * Matches the existing modal styling used across the app
 * (e.g. Add Shed / Edit User): dimmed overlay, centred card,
 * header with title + close icon, scrollable body so long
 * forms stay fully usable with the keyboard open.
 */
export function FormModal({ visible, title, onClose, children, refreshing, onRefresh }: FormModalProps) {
  const { colors } = useTheme();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[
            styles.content,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              onRefresh ? (
                <RefreshControl
                  refreshing={!!refreshing}
                  onRefresh={onRefresh}
                  colors={[colors.primary]}
                />
              ) : undefined
            }
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
      {/* Toasts must render inside the modal layer, otherwise
          notifications stay hidden behind the pop-up. */}
      <GlobalToastContainer />
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 20,
  },
  content: {
    borderRadius: 14,
    padding: 20,
    maxWidth: 500,
    width: "100%",
    alignSelf: "center",
    borderWidth: 1,
    maxHeight: "92%",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
    flex: 1,
  },
});
