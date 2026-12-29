/**
 * Brand palettes — single source of truth for the app theme color.
 * The owner picks a palette in Farm Settings > App Theme; the choice
 * is stored on the device (see theme/index.ts) and applied here.
 *
 * `brandColors` is a live object: applyBrandPalette() rewrites its
 * values in place, so every screen reading brandColors.primary etc.
 * during render shows the selected palette. Module-level
 * StyleSheet.create blocks that captured brand values subscribe via
 * onBrandPaletteChange() and rebuild themselves.
 */
export interface BrandPalette {
  primary: string;
  primaryLight: string;
  primaryDark: string;
  primaryDarker: string;
  primarySoft: string;
  primaryBorder: string;
  primaryBorderLight: string;
  primaryBg: string;
  primaryBgSoft: string;
  primaryBgFaint: string;
  primaryAlpha12: string;
  primaryAlpha15: string;
  primaryAlpha20: string;
  primaryLightAlpha15: string;
  primaryLightAlpha20: string;
  primaryLightAlpha30: string;
  primaryAlphaHex20: string;
  primaryLightAlphaHex15: string;
  primaryLightAlphaHex40: string;
}

export type BrandPaletteId = "green" | "teal" | "purple" | "terracotta" | "blue";

export const DEFAULT_BRAND_PALETTE: BrandPaletteId = "green";

/** Primary shades are the 600/700 step of each scale. White text on a
 *  primary button is >= 4.5:1 for teal/purple/terracotta/blue; the
 *  default green keeps the long-standing #059669 (3.8:1) unchanged. */
export const brandPalettes: Record<BrandPaletteId, BrandPalette> = {
  green: {
    primary: "#059669",
    primaryLight: "#10B981",
    primaryDark: "#047857",
    primaryDarker: "#065F46",
    primarySoft: "#34D399",
    primaryBorder: "#6EE7B7",
    primaryBorderLight: "#A7F3D0",
    primaryBg: "#ECFDF5",
    primaryBgSoft: "#D1FAE5",
    primaryBgFaint: "#F0FDF4",
    primaryAlpha12: "rgba(5, 150, 105, 0.12)",
    primaryAlpha15: "rgba(5, 150, 105, 0.15)",
    primaryAlpha20: "rgba(5, 150, 105, 0.2)",
    primaryLightAlpha15: "rgba(16, 185, 129, 0.15)",
    primaryLightAlpha20: "rgba(16, 185, 129, 0.2)",
    primaryLightAlpha30: "rgba(16, 185, 129, 0.3)",
    primaryAlphaHex20: "#05966920",
    primaryLightAlphaHex15: "#10B98115",
    primaryLightAlphaHex40: "#10B98140",
  },
  teal: {
    primary: "#0F766E",
    primaryLight: "#14B8A6",
    primaryDark: "#115E59",
    primaryDarker: "#134E4A",
    primarySoft: "#2DD4BF",
    primaryBorder: "#5EEAD4",
    primaryBorderLight: "#99F6E4",
    primaryBg: "#F0FDFA",
    primaryBgSoft: "#CCFBF1",
    primaryBgFaint: "#F0FDFA",
    primaryAlpha12: "rgba(15, 118, 110, 0.12)",
    primaryAlpha15: "rgba(15, 118, 110, 0.15)",
    primaryAlpha20: "rgba(15, 118, 110, 0.2)",
    primaryLightAlpha15: "rgba(20, 184, 166, 0.15)",
    primaryLightAlpha20: "rgba(20, 184, 166, 0.2)",
    primaryLightAlpha30: "rgba(20, 184, 166, 0.3)",
    primaryAlphaHex20: "#0F766E20",
    primaryLightAlphaHex15: "#14B8A615",
    primaryLightAlphaHex40: "#14B8A640",
  },
  purple: {
    primary: "#7C3AED",
    primaryLight: "#8B5CF6",
    primaryDark: "#6D28D9",
    primaryDarker: "#5B21B6",
    primarySoft: "#A78BFA",
    primaryBorder: "#C4B5FD",
    primaryBorderLight: "#DDD6FE",
    primaryBg: "#F5F3FF",
    primaryBgSoft: "#EDE9FE",
    primaryBgFaint: "#FAF5FF",
    primaryAlpha12: "rgba(124, 58, 237, 0.12)",
    primaryAlpha15: "rgba(124, 58, 237, 0.15)",
    primaryAlpha20: "rgba(124, 58, 237, 0.2)",
    primaryLightAlpha15: "rgba(139, 92, 246, 0.15)",
    primaryLightAlpha20: "rgba(139, 92, 246, 0.2)",
    primaryLightAlpha30: "rgba(139, 92, 246, 0.3)",
    primaryAlphaHex20: "#7C3AED20",
    primaryLightAlphaHex15: "#8B5CF615",
    primaryLightAlphaHex40: "#8B5CF640",
  },
  terracotta: {
    primary: "#C2410C",
    primaryLight: "#EA580C",
    primaryDark: "#9A3412",
    primaryDarker: "#7C2D12",
    primarySoft: "#FB923C",
    primaryBorder: "#FDBA74",
    primaryBorderLight: "#FED7AA",
    primaryBg: "#FFF7ED",
    primaryBgSoft: "#FFEDD5",
    primaryBgFaint: "#FFFBF5",
    primaryAlpha12: "rgba(194, 65, 12, 0.12)",
    primaryAlpha15: "rgba(194, 65, 12, 0.15)",
    primaryAlpha20: "rgba(194, 65, 12, 0.2)",
    primaryLightAlpha15: "rgba(234, 88, 12, 0.15)",
    primaryLightAlpha20: "rgba(234, 88, 12, 0.2)",
    primaryLightAlpha30: "rgba(234, 88, 12, 0.3)",
    primaryAlphaHex20: "#C2410C20",
    primaryLightAlphaHex15: "#EA580C15",
    primaryLightAlphaHex40: "#EA580C40",
  },
  blue: {
    primary: "#0369A1",
    primaryLight: "#0EA5E9",
    primaryDark: "#075985",
    primaryDarker: "#0C4A6E",
    primarySoft: "#38BDF8",
    primaryBorder: "#7DD3FC",
    primaryBorderLight: "#BAE6FD",
    primaryBg: "#F0F9FF",
    primaryBgSoft: "#E0F2FE",
    primaryBgFaint: "#F0F9FF",
    primaryAlpha12: "rgba(3, 105, 161, 0.12)",
    primaryAlpha15: "rgba(3, 105, 161, 0.15)",
    primaryAlpha20: "rgba(3, 105, 161, 0.2)",
    primaryLightAlpha15: "rgba(14, 165, 233, 0.15)",
    primaryLightAlpha20: "rgba(14, 165, 233, 0.2)",
    primaryLightAlpha30: "rgba(14, 165, 233, 0.3)",
    primaryAlphaHex20: "#0369A120",
    primaryLightAlphaHex15: "#0EA5E915",
    primaryLightAlphaHex40: "#0EA5E940",
  },
};

export const brandPaletteOptions: {
  id: BrandPaletteId;
  nameEn: string;
  nameUr: string;
  swatch: string;
}[] = [
  { id: "green", nameEn: "Green", nameUr: "Sabz", swatch: brandPalettes.green.primary },
  { id: "teal", nameEn: "Deep Teal", nameUr: "Gehra Teal", swatch: brandPalettes.teal.primary },
  { id: "purple", nameEn: "Royal Purple", nameUr: "Shahi Jamni", swatch: brandPalettes.purple.primary },
  { id: "terracotta", nameEn: "Terracotta", nameUr: "Mitti Rang", swatch: brandPalettes.terracotta.primary },
  { id: "blue", nameEn: "Ocean Blue", nameUr: "Samandari Neela", swatch: brandPalettes.blue.primary },
];

export function isBrandPaletteId(value: unknown): value is BrandPaletteId {
  return (
    value === "green" ||
    value === "teal" ||
    value === "purple" ||
    value === "terracotta" ||
    value === "blue"
  );
}

/**
 * Dark-mode background choices — owner picks one in Farm Settings >
 * App Theme > Dark Background; stored on the device (theme/index.ts).
 * Only dark mode uses these; light mode is unaffected. Each option
 * carries its own card/surface/border shades so cards stay readable
 * on the chosen background, with any of the 5 theme colors.
 */
export interface DarkBackground {
  background: string;
  card: string;
  cardElevated: string;
  surface: string;
  border: string;
  borderLight: string;
  headerBg: string;
  textSecondary: string;
  textMuted: string;
}

export type DarkBackgroundId = "midnight" | "black" | "greenBlack" | "charcoal";

export const DEFAULT_DARK_BACKGROUND: DarkBackgroundId = "midnight";

export const darkBackgrounds: Record<DarkBackgroundId, DarkBackground> = {
  midnight: {
    background: "#0B0F19", // Deep Midnight (previous fixed dark bg)
    card: "#131C2E", // Navy Slate
    cardElevated: "#1E293B",
    surface: "#1E293B",
    border: "#27354A",
    borderLight: "#334155",
    headerBg: "#131C2E",
    textSecondary: "#94A3B8",
    textMuted: "#64748B",
  },
  black: {
    background: "#000000", // Pure Black
    card: "#111111",
    cardElevated: "#1A1A1A",
    surface: "#1A1A1A",
    border: "#2A2A2A",
    borderLight: "#3A3A3A",
    headerBg: "#111111",
    textSecondary: "#A3A3A3",
    textMuted: "#737373",
  },
  greenBlack: {
    background: "#07130D", // Deep Green-Black
    card: "#0E2117",
    cardElevated: "#16301F",
    surface: "#16301F",
    border: "#1E3D2A",
    borderLight: "#2A5240",
    headerBg: "#0E2117",
    textSecondary: "#93A89B",
    textMuted: "#647A6C",
  },
  charcoal: {
    background: "#14100C", // Warm Charcoal
    card: "#211A14",
    cardElevated: "#2C231B",
    surface: "#2C231B",
    border: "#3A2F24",
    borderLight: "#4A3D30",
    headerBg: "#211A14",
    textSecondary: "#B0A294",
    textMuted: "#857768",
  },
};

export const darkBackgroundOptions: {
  id: DarkBackgroundId;
  nameEn: string;
  nameUr: string;
  swatch: string;
  cardSwatch: string;
}[] = [
  { id: "midnight", nameEn: "Midnight", nameUr: "Gehri Raat", swatch: darkBackgrounds.midnight.background, cardSwatch: darkBackgrounds.midnight.card },
  { id: "black", nameEn: "Pure Black", nameUr: "Bilkul Kala", swatch: darkBackgrounds.black.background, cardSwatch: darkBackgrounds.black.card },
  { id: "greenBlack", nameEn: "Deep Green-Black", nameUr: "Gehra Sabz-Kala", swatch: darkBackgrounds.greenBlack.background, cardSwatch: darkBackgrounds.greenBlack.card },
  { id: "charcoal", nameEn: "Warm Charcoal", nameUr: "Garam Charcoal", swatch: darkBackgrounds.charcoal.background, cardSwatch: darkBackgrounds.charcoal.card },
];

export function isDarkBackgroundId(value: unknown): value is DarkBackgroundId {
  return (
    value === "midnight" ||
    value === "black" ||
    value === "greenBlack" ||
    value === "charcoal"
  );
}

/** Live palette read by screens during render. Starts as green. */
export const brandColors: BrandPalette = { ...brandPalettes[DEFAULT_BRAND_PALETTE] };

const paletteListeners = new Set<() => void>();

/** For module-level StyleSheet.create blocks: rebuild on palette change. */
export function onBrandPaletteChange(listener: () => void): () => void {
  paletteListeners.add(listener);
  return () => paletteListeners.delete(listener);
}

export function applyBrandPalette(id: BrandPaletteId) {
  Object.assign(brandColors, brandPalettes[id]);
  paletteListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // a broken style rebuild must not block the theme change
    }
  });
}

export interface ThemeColors {
  primary: string;
  primaryLight: string;
  primaryDark: string;
  primaryDarker: string;
  primarySoft: string;
  primaryBorder: string;
  primaryBorderLight: string;
  primaryBg: string;
  primaryBgSoft: string;
  primaryBgFaint: string;
  secondary: string;
  background: string;
  card: string;
  cardElevated: string;
  surface: string;
  border: string;
  borderLight: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  success: string;
  successDark: string;
  successBg: string;
  warning: string;
  warningBg: string;
  danger: string;
  dangerBg: string;
  info: string;
  infoBg: string;
  headerBg: string;
  accent: string;
  white: string;
  black: string;
}

export function buildLightColors(palette: BrandPalette): ThemeColors {
  return {
  primary: palette.primary,
  primaryLight: palette.primaryLight,
  primaryDark: palette.primaryDark,
  primaryDarker: palette.primaryDarker,
  primarySoft: palette.primarySoft,
  primaryBorder: palette.primaryBorder,
  primaryBorderLight: palette.primaryBorderLight,
  primaryBg: palette.primaryBg,
  primaryBgSoft: palette.primaryBgSoft,
  primaryBgFaint: palette.primaryBgFaint,
  secondary: "#0284C7", // Sky blue
  background: "#F8FAFC", // Slate 50
  card: "#FFFFFF",
  cardElevated: "#FFFFFF",
  surface: "#F1F5F9", // Slate 100
  border: "#94A3B8", // Slate 400 - clean visible border
  borderLight: "#CBD5E1",
  text: "#0F172A", // Slate 900
  textSecondary: "#475569", // Slate 600
  textMuted: "#94A3B8", // Slate 400
  success: "#16A34A",
  successDark: "#166534",
  successBg: "#DCFCE7",
  warning: "#D97706",
  warningBg: "#FEF3C7",
  danger: "#DC2626",
  dangerBg: "#FEE2E2",
  info: "#2563EB",
  infoBg: "#DBEAFE",
  headerBg: "#FFFFFF",
  accent: "#F59E0B", // Amber
  white: "#FFFFFF",
  black: "#000000",
  };
}

export function buildDarkColors(
  palette: BrandPalette,
  darkBg: DarkBackground = darkBackgrounds[DEFAULT_DARK_BACKGROUND]
): ThemeColors {
  return {
  // primary stays the 600/700 shade in dark mode too (white button text
  // contrast); primaryLight carries the bright shade.
  primary: palette.primary,
  primaryLight: palette.primarySoft,
  primaryDark: palette.primaryDark,
  primaryDarker: palette.primaryDarker,
  primarySoft: palette.primarySoft,
  primaryBorder: palette.primaryBorder,
  primaryBorderLight: palette.primaryBorderLight,
  primaryBg: palette.primaryBg,
  primaryBgSoft: palette.primaryBgSoft,
  primaryBgFaint: palette.primaryBgFaint,
  secondary: "#38BDF8",
  background: darkBg.background,
  card: darkBg.card,
  cardElevated: darkBg.cardElevated,
  surface: darkBg.surface,
  border: darkBg.border,
  borderLight: darkBg.borderLight,
  text: "#F8FAFC",
  textSecondary: darkBg.textSecondary,
  textMuted: darkBg.textMuted,
  success: "#22C55E",
  successDark: "#4ADE80",
  successBg: "rgba(34, 197, 94, 0.15)",
  warning: "#F59E0B",
  warningBg: "rgba(245, 158, 11, 0.15)",
  danger: "#EF4444",
  dangerBg: "rgba(239, 68, 68, 0.15)",
  info: "#3B82F6",
  infoBg: "rgba(59, 130, 246, 0.15)",
  headerBg: darkBg.headerBg,
  accent: "#FBBF24",
  white: "#FFFFFF",
  black: "#000000",
  };
}

/** Green defaults, kept for static consumers (toast, category colors). */
export const lightColors: ThemeColors = buildLightColors(brandPalettes.green);
export const darkColors: ThemeColors = buildDarkColors(brandPalettes.green);
