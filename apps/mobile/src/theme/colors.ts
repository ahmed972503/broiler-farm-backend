/**
 * Brand palette — single source of truth for the app theme color.
 * Change the terracotta shades here and every screen that uses
 * brandColors / colors.primary updates with it. Values that were
 * previously hardcoded across worker screens, date picker, login and
 * PDF templates now live here with identical values.
 */
export const brandColors = {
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
} as const;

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

export const lightColors: ThemeColors = {
  primary: brandColors.primary, // Terracotta burnt orange - white text contrast 5.18:1
  primaryLight: brandColors.primaryLight,
  primaryDark: brandColors.primaryDark,
  primaryDarker: brandColors.primaryDarker,
  primarySoft: brandColors.primarySoft,
  primaryBorder: brandColors.primaryBorder,
  primaryBorderLight: brandColors.primaryBorderLight,
  primaryBg: brandColors.primaryBg,
  primaryBgSoft: brandColors.primaryBgSoft,
  primaryBgFaint: brandColors.primaryBgFaint,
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

export const darkColors: ThemeColors = {
  primary: brandColors.primaryLight, // Terracotta light - readable on dark background
  primaryLight: brandColors.primarySoft,
  primaryDark: brandColors.primary,
  primaryDarker: brandColors.primaryDarker,
  primarySoft: brandColors.primarySoft,
  primaryBorder: brandColors.primaryBorder,
  primaryBorderLight: brandColors.primaryBorderLight,
  primaryBg: "#431407",
  primaryBgSoft: "#7C2D12",
  primaryBgFaint: "#2A1508",
  secondary: "#38BDF8",
  background: "#0B0F19", // Deep Midnight
  card: "#131C2E", // Navy Slate
  cardElevated: "#1E293B",
  surface: "#1E293B",
  border: "#27354A",
  borderLight: "#334155",
  text: "#F8FAFC",
  textSecondary: "#94A3B8",
  textMuted: "#64748B",
  success: "#22C55E",
  successDark: "#4ADE80",
  successBg: "rgba(34, 197, 94, 0.15)",
  warning: "#F59E0B",
  warningBg: "rgba(245, 158, 11, 0.15)",
  danger: "#EF4444",
  dangerBg: "rgba(239, 68, 68, 0.15)",
  info: "#3B82F6",
  infoBg: "rgba(59, 130, 246, 0.15)",
  headerBg: "#131C2E",
  accent: "#FBBF24",
  white: "#FFFFFF",
  black: "#000000",
};
