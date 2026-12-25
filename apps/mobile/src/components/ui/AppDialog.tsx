import React from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Pressable,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { create } from "zustand";
import { useTheme } from "../../theme";

/**
 * Designed replacement for the plain native Alert.alert dialog.
 * Same call signature: showDialog(title, message?, buttons?, options?).
 * Works on Android, iOS and web (where Alert.alert is a no-op).
 */

export interface DialogButton {
  text?: string;
  onPress?: () => void;
  style?: "default" | "cancel" | "destructive";
}

export type DialogType = "success" | "warning" | "error" | "info" | "confirm";

interface DialogItem {
  id: string;
  title: string;
  message?: string;
  buttons: DialogButton[];
  type: DialogType;
  cancelable: boolean;
  onDismiss?: () => void;
}

interface DialogState {
  queue: DialogItem[];
  push: (item: DialogItem) => void;
  shift: () => void;
}

const useDialogStore = create<DialogState>((set) => ({
  queue: [],
  push: (item) => set((state) => ({ queue: [...state.queue, item] })),
  shift: () => set((state) => ({ queue: state.queue.slice(1) })),
}));

function inferType(title: string, message: string, buttons: DialogButton[]): DialogType {
  const text = `${title} ${message}`.toLowerCase();
  if (buttons.some((b) => b.style === "destructive")) return "warning";
  if (/(error|fail|ghalti|masla|nahi ho|na ho|invalid|wrong)/.test(text)) return "error";
  if (/(ho gaya|ho gayi|success|mehfooz|saved|mukammal|done|shukriya)/.test(text)) return "success";
  if (/(warning|khatra|delete|hatana|band kar|confirm|yaqeen|sure)/.test(text)) return "warning";
  if (buttons.length > 1) return "confirm";
  return "info";
}

export function showDialog(
  title: string,
  message?: string,
  buttons?: DialogButton[],
  options?: { cancelable?: boolean; onDismiss?: () => void },
): void {
  const finalButtons: DialogButton[] =
    buttons && buttons.length > 0 ? buttons : [{ text: "OK", style: "default" }];
  useDialogStore.getState().push({
    id: `dialog-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    title,
    message,
    buttons: finalButtons,
    type: inferType(title, message || "", finalButtons),
    cancelable: options?.cancelable ?? true,
    onDismiss: options?.onDismiss,
  });
}

const TYPE_META: Record<
  DialogType,
  { icon: keyof typeof Ionicons.glyphMap; colorKey: "success" | "warning" | "danger" | "info" | "primary"; bgKey: "successBg" | "warningBg" | "dangerBg" | "infoBg" | "successBg" }
> = {
  success: { icon: "checkmark-circle", colorKey: "success", bgKey: "successBg" },
  warning: { icon: "warning", colorKey: "warning", bgKey: "warningBg" },
  error: { icon: "close-circle", colorKey: "danger", bgKey: "dangerBg" },
  info: { icon: "information-circle", colorKey: "info", bgKey: "infoBg" },
  confirm: { icon: "help-circle", colorKey: "primary", bgKey: "successBg" },
};

export function GlobalDialogContainer() {
  const { colors } = useTheme();
  const queue = useDialogStore((state) => state.queue);
  const shift = useDialogStore((state) => state.shift);
  const dialog = queue[0];

  if (!dialog) return null;

  const meta = TYPE_META[dialog.type];
  const accent = colors[meta.colorKey];

  const close = (button?: DialogButton) => {
    shift();
    if (button?.onPress) {
      // Let the modal close before running the action (e.g. navigation).
      setTimeout(() => button.onPress?.(), 50);
    }
  };

  const dismiss = () => {
    if (!dialog.cancelable) return;
    const cancelButton = dialog.buttons.find((b) => b.style === "cancel");
    shift();
    if (cancelButton?.onPress) setTimeout(() => cancelButton.onPress?.(), 50);
    else dialog.onDismiss?.();
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={dismiss}
      statusBarTranslucent
    >
      <Pressable style={styles.overlay} onPress={dismiss}>
        <Pressable
          style={[styles.card, { backgroundColor: colors.card, borderColor: colors.borderLight }]}
          onPress={() => {}}
        >
          <View style={[styles.topBand, { backgroundColor: colors.primaryDark }]} />
          <View style={[styles.iconCircle, { backgroundColor: colors[meta.bgKey] }]}>
            <Ionicons name={meta.icon} size={40} color={accent} />
          </View>
          <Text style={[styles.title, { color: colors.text }]}>{dialog.title}</Text>
          {dialog.message ? (
            <Text style={[styles.message, { color: colors.textSecondary }]}>
              {dialog.message}
            </Text>
          ) : null}
          <View style={styles.buttonRow}>
            {dialog.buttons.map((button, index) => {
              const isCancel = button.style === "cancel";
              const isDestructive = button.style === "destructive";
              const backgroundColor = isCancel
                ? colors.surface
                : isDestructive
                  ? colors.danger
                  : colors.primary;
              const textColor = isCancel ? colors.text : colors.white;
              return (
                <TouchableOpacity
                  key={`${button.text || "OK"}-${index}`}
                  style={[
                    styles.button,
                    {
                      backgroundColor,
                      borderColor: isCancel ? colors.borderLight : backgroundColor,
                    },
                  ]}
                  activeOpacity={0.85}
                  onPress={() => close(button)}
                >
                  <Text style={[styles.buttonText, { color: textColor }]}>
                    {button.text || "OK"}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(2, 6, 23, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingBottom: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 12,
  },
  topBand: {
    alignSelf: "stretch",
    height: 6,
    marginHorizontal: -24,
    marginBottom: 20,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },
  title: {
    fontSize: 19,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 8,
  },
  message: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginBottom: 20,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 12,
    alignSelf: "stretch",
  },
  button: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "700",
  },
});
