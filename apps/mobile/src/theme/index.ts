import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { lightColors, darkColors, ThemeColors } from "./colors";
import { spacing, borderRadius, typography } from "./spacing";

export type ThemeMode = "light" | "dark";

const THEME_KEY = "@broiler_farm_theme_mode";

interface ThemeState {
  mode: ThemeMode;
  colors: ThemeColors;
  spacing: typeof spacing;
  borderRadius: typeof borderRadius;
  typography: typeof typography;
  hydrated: boolean;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  hydrateTheme: () => Promise<void>;
}

function applyMode(mode: ThemeMode) {
  return {
    mode,
    colors: mode === "light" ? lightColors : darkColors,
  };
}

export const useTheme = create<ThemeState>((set, get) => ({
  mode: "light",
  colors: lightColors,
  spacing,
  borderRadius,
  typography,
  hydrated: false,
  toggleTheme: () => {
    const next = get().mode === "light" ? "dark" : "light";
    set(applyMode(next));
    AsyncStorage.setItem(THEME_KEY, next).catch(() => {});
  },
  setTheme: (mode: ThemeMode) => {
    set(applyMode(mode));
    AsyncStorage.setItem(THEME_KEY, mode).catch(() => {});
  },
  hydrateTheme: async () => {
    try {
      const saved = await AsyncStorage.getItem(THEME_KEY);
      if (saved === "light" || saved === "dark") {
        set({ ...applyMode(saved), hydrated: true });
        return;
      }
    } catch {
      // keep default
    }
    set({ hydrated: true });
  },
}));

export * from "./colors";
export * from "./spacing";
