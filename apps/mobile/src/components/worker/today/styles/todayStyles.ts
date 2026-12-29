import { StyleSheet, Platform } from "react-native";
import { brandColors, onBrandPaletteChange } from "../../../../theme";

const createStyles = () => StyleSheet.create({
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
    backgroundColor: brandColors.primary,
    borderColor: brandColors.primary,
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
    backgroundColor: brandColors.primaryAlpha15,
    borderWidth: 1,
    borderColor: brandColors.primary,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  notebookBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: brandColors.primaryLight,
  },
});

export const styles = createStyles();
// Rebuild captured brand colors when the owner changes the app theme.
onBrandPaletteChange(() => Object.assign(styles, createStyles()));
