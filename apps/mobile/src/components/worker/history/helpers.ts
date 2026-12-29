import React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { showToast } from "../../ui";
import { WorkerCategoryDetail } from "./types";
import { lightColors } from "../../../theme";

/**
 * Maps petty cash expense category codes to localized labels, icons, and theme colors.
 */
export const getWorkerCategoryDetails = (cat: string): WorkerCategoryDetail => {
  switch (cat) {
    case "food_tea":
      return { labelUr: "Chai / Khana", labelEn: "Tea & Meals", color: "#D97706", icon: "cafe" };
    case "fuel_generator":
      return { labelUr: "Generator Diesel", labelEn: "Generator Fuel", color: "#2563EB", icon: "speedometer" };
    case "cleaning_disinfection":
      return { labelUr: "Safai / Choona", labelEn: "Cleaning & Lime", color: lightColors.success, icon: "sparkles" };
    case "maintenance":
      return { labelUr: "Farm Marammat", labelEn: "Maintenance", color: "#7C3AED", icon: "hammer" };
    case "transport":
      return { labelUr: "Kiraya / Transport", labelEn: "Transport", color: "#0891B2", icon: "bicycle" };
    case "medicine":
    case "vaccine":
      return { labelUr: "Dawai / Medical", labelEn: "Medicine", color: "#DC2626", icon: "medkit" };
    default:
      return { labelUr: "Mutafarriq Kharcha", labelEn: "Misc Petty Cash", color: "#64748B", icon: "receipt" };
  }
};

/**
 * Toggles collapse state for a specific month section in the monthly expenses accordion.
 */
export const toggleMonthCollapse = (
  setCollapsedMonths: React.Dispatch<React.SetStateAction<Record<string, boolean>>>,
  monthKey: string
) => {
  setCollapsedMonths((prev) => ({
    ...prev,
    [monthKey]: !prev[monthKey],
  }));
};

/**
 * Toggles all monthly sections open or collapsed.
 */
export const toggleAllMonths = (
  groupedRozMarraByMonth: Array<{ key: string }>,
  collapsedMonths: Record<string, boolean>,
  setCollapsedMonths: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
) => {
  const areAllCollapsed =
    groupedRozMarraByMonth.length > 0 &&
    groupedRozMarraByMonth.every((g) => collapsedMonths[g.key]);

  if (areAllCollapsed) {
    setCollapsedMonths({});
  } else {
    const allCollapsed: Record<string, boolean> = {};
    for (const g of groupedRozMarraByMonth) {
      allCollapsed[g.key] = true;
    }
    setCollapsedMonths(allCollapsed);
  }
};

/**
 * Toggles hiding / unhiding an expense item in the local ledger and persists to AsyncStorage.
 */
export const toggleHideExpense = async (
  itemId: string,
  hiddenExpenseIds: string[],
  setHiddenExpenseIds: (ids: string[]) => void,
  storageKey: string,
  tx: (en: string, ur: string) => string
) => {
  const isHidden = hiddenExpenseIds.includes(itemId);
  const next = isHidden
    ? hiddenExpenseIds.filter((id) => id !== itemId)
    : [...hiddenExpenseIds, itemId];
  setHiddenExpenseIds(next);

  try {
    await AsyncStorage.setItem(storageKey, JSON.stringify(next));
  } catch (e) {
    console.warn("Error saving hidden expenses", e);
  }

  showToast({
    type: isHidden ? "success" : "info",
    title: isHidden ? tx("Entry Unhidden", "Entry Dikhayi Gayi") : tx("Entry Hidden", "Entry Chhupa Di Gayi"),
    message: isHidden
      ? tx("Entry is now visible in the active ledger.", "Entry ab wapas khata register mein shamil hai.")
      : tx("Entry has been hidden. Tap 'Hidden' to restore anytime.", "Entry chhupa di gayi hai. 'Chhupi Hui' button se kisi waqt wapas la sakte hain."),
  });
};
