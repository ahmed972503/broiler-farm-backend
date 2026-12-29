import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Animated,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useToastStore, ToastItem, ToastType, showToast } from "../../store/useToastStore";
import { brandColors } from "../../theme";

export { showToast, useToastStore };
export type { ToastItem, ToastType };

const TOAST_THEMES: Record<
  ToastType,
  {
    bg: string;
    border: string;
    iconName: keyof typeof Ionicons.glyphMap;
    iconColor: string;
    titleColor: string;
    msgColor: string;
  }
> = {
  success: {
    bg: brandColors.primaryBg,
    border: brandColors.primary,
    iconName: "checkmark-circle",
    iconColor: brandColors.primary,
    titleColor: brandColors.primaryDarker,
    msgColor: brandColors.primaryDark,
  },
  error: {
    bg: "#FEF2F2",
    border: "#DC2626",
    iconName: "alert-circle",
    iconColor: "#DC2626",
    titleColor: "#991B1B",
    msgColor: "#B91C1C",
  },
  info: {
    bg: "#EFF6FF",
    border: "#2563EB",
    iconName: "information-circle",
    iconColor: "#2563EB",
    titleColor: "#1E40AF",
    msgColor: "#1D4ED8",
  },
  warning: {
    bg: "#FFFBEB",
    border: "#D97706",
    iconName: "warning",
    iconColor: "#D97706",
    titleColor: "#92400E",
    msgColor: "#B45309",
  },
};

function ToastCard({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const theme = TOAST_THEMES[item.type] || TOAST_THEMES.info;

  return (
    <View
      style={[
        styles.toastCard,
        {
          backgroundColor: theme.bg,
          borderColor: theme.border,
        },
      ]}
    >
      {/* Icon Badge */}
      <View style={styles.iconWrapper}>
        <Ionicons name={theme.iconName} size={22} color={theme.iconColor} />
      </View>

      {/* Text Info */}
      <View style={styles.textContainer}>
        <Text style={[styles.toastTitle, { color: theme.titleColor }]}>
          {item.title}
        </Text>
        {item.message ? (
          <Text style={[styles.toastMessage, { color: theme.msgColor }]}>
            {item.message}
          </Text>
        ) : null}
      </View>

      {/* Close Button */}
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => onDismiss(item.id)}
        style={styles.closeBtn}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Ionicons name="close" size={18} color={theme.titleColor} />
      </TouchableOpacity>
    </View>
  );
}

export function GlobalToastContainer() {
  const { toasts, hideToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <View pointerEvents="box-none" style={styles.container}>
      {toasts.map((toast) => (
        <ToastCard key={toast.id} item={toast} onDismiss={hideToast} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: Platform.OS === "web" ? 20 : 50,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 999999,
    paddingHorizontal: 16,
    gap: 8,
  },
  toastCard: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    maxWidth: 480,
    borderRadius: 10,
    borderWidth: 2,
    borderStyle: "solid",
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
    ...(Platform.OS === "web"
      ? ({
          boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
        } as any)
      : {}),
  },
  iconWrapper: {
    marginRight: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  textContainer: {
    flex: 1,
    marginRight: 8,
  },
  toastTitle: {
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  toastMessage: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
    lineHeight: 16,
  },
  closeBtn: {
    padding: 4,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as any) : {}),
  },
});
