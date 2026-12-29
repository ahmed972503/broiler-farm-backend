import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  applyBrandPalette,
  brandPalettes,
  buildDarkColors,
  buildLightColors,
  DEFAULT_BRAND_PALETTE,
  isBrandPaletteId,
  BrandPaletteId,
  darkBackgrounds,
  DEFAULT_DARK_BACKGROUND,
  isDarkBackgroundId,
  DarkBackgroundId,
  ThemeColors,
} from "./colors";
import { spacing, borderRadius, typography } from "./spacing";

export type ThemeMode = "light" | "dark";

const THEME_KEY = "@broiler_farm_theme_mode";
const PALETTE_KEY = "@broiler_farm_theme_palette";
const DARK_BG_KEY = "@broiler_farm_dark_background";

interface ThemeState {
  mode: ThemeMode;
  paletteId: BrandPaletteId;
  darkBackgroundId: DarkBackgroundId;
  colors: ThemeColors;
  spacing: typeof spacing;
  borderRadius: typeof borderRadius;
  typography: typeof typography;
  hydrated: boolean;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  setPalette: (paletteId: BrandPaletteId) => void;
  setDarkBackground: (darkBackgroundId: DarkBackgroundId) => void;
  hydrateTheme: () => Promise<void>;
}

function applyTheme(
  mode: ThemeMode,
  paletteId: BrandPaletteId,
  darkBackgroundId: DarkBackgroundId
) {
  // Rewrite the live brandColors object first so screens and static
  // style sheets that read it during render pick up the new palette,
  // then publish fresh colors so useTheme subscribers re-render.
  applyBrandPalette(paletteId);
  const palette = brandPalettes[paletteId];
  return {
    mode,
    paletteId,
    darkBackgroundId,
    colors:
      mode === "light"
        ? buildLightColors(palette)
        : buildDarkColors(palette, darkBackgrounds[darkBackgroundId]),
  };
}

export const useTheme = create<ThemeState>((set, get) => ({
  mode: "light",
  paletteId: DEFAULT_BRAND_PALETTE,
  darkBackgroundId: DEFAULT_DARK_BACKGROUND,
  colors: buildLightColors(brandPalettes[DEFAULT_BRAND_PALETTE]),
  spacing,
  borderRadius,
  typography,
  hydrated: false,
  toggleTheme: () => {
    const next = get().mode === "light" ? "dark" : "light";
    set(applyTheme(next, get().paletteId, get().darkBackgroundId));
    AsyncStorage.setItem(THEME_KEY, next).catch(() => {});
  },
  setTheme: (mode: ThemeMode) => {
    set(applyTheme(mode, get().paletteId, get().darkBackgroundId));
    AsyncStorage.setItem(THEME_KEY, mode).catch(() => {});
  },
  setPalette: (paletteId: BrandPaletteId) => {
    set(applyTheme(get().mode, paletteId, get().darkBackgroundId));
    AsyncStorage.setItem(PALETTE_KEY, paletteId).catch(() => {});
  },
  setDarkBackground: (darkBackgroundId: DarkBackgroundId) => {
    set(applyTheme(get().mode, get().paletteId, darkBackgroundId));
    AsyncStorage.setItem(DARK_BG_KEY, darkBackgroundId).catch(() => {});
  },
  hydrateTheme: async () => {
    try {
      const [savedMode, savedPalette, savedDarkBg] = await Promise.all([
        AsyncStorage.getItem(THEME_KEY),
        AsyncStorage.getItem(PALETTE_KEY),
        AsyncStorage.getItem(DARK_BG_KEY),
      ]);
      const mode: ThemeMode = savedMode === "dark" ? "dark" : "light";
      const paletteId = isBrandPaletteId(savedPalette)
        ? savedPalette
        : DEFAULT_BRAND_PALETTE;
      const darkBackgroundId = isDarkBackgroundId(savedDarkBg)
        ? savedDarkBg
        : DEFAULT_DARK_BACKGROUND;
      set({ ...applyTheme(mode, paletteId, darkBackgroundId), hydrated: true });
      return;
    } catch {
      // keep defaults
    }
    set({ hydrated: true });
  },
}));

export * from "./colors";
export * from "./spacing";
