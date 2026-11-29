import { StyleSheet, Platform } from "react-native";

export const styles = StyleSheet.create({
  container: {
    paddingBottom: 90,
  },
  portionWrapper: {
    marginTop: 2,
  },
  pickerInputText: {
    fontSize: 15,
    fontWeight: "700",
    backgroundColor: "transparent",
    padding: 0,
    margin: 0,
    width: "100%",
    ...(Platform.OS === "web"
      ? ({
        cursor: "pointer",
        outlineStyle: "none",
        border: "none",
      } as any)
      : {}),
  },
  quickChipActiveGreen: {
    backgroundColor: "#059669",
    borderColor: "#059669",
  },
  quickChipTextActive: {
    color: "#FFFFFF",
  },
  inputTitle: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
  },
  textInput: {
    borderWidth: 1.5,
    borderStyle: "solid",
    borderColor: "#475569",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    minHeight: 46,
  },
  notebookBadge: {
    backgroundColor: "rgba(5, 150, 105, 0.15)",
    borderWidth: 1,
    borderColor: "#059669",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  notebookBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#10B981",
  },
});
