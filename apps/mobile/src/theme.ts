import { createContext, useContext, useMemo } from "react";
import { Appearance, useColorScheme, useWindowDimensions } from "react-native";

export type ThemeModePreference = "system" | "light" | "dark";

const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
};

const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
};

const DARK_COLORS = {
  // Numa-inspired OLED pure-black obsidian palette with WeChat business emerald & tactical gold
  bg: "#000000",
  chrome: "#08090C",
  bgElevated: "#101116",
  surface: "#14151B",
  surfaceHero: "#181A22",
  surfaceRaised: "#20222C",
  border: "rgba(255, 255, 255, 0.08)",
  borderLight: "rgba(255, 255, 255, 0.14)",

  // Chat bubbles
  bubbleOpponent: "#1D1F27",
  bubbleOpponentText: "#F2F2F5",
  bubbleUser: "#1F8A4C",
  bubbleUserText: "#FFFFFF",

  // Accents
  primary: "#07C160",
  primaryBright: "#10B981",
  primaryDark: "#059649",
  primaryMuted: "rgba(7, 193, 96, 0.14)",
  primaryBorder: "rgba(7, 193, 96, 0.34)",
  gold: "#F0B90B",
  goldMuted: "rgba(240, 185, 11, 0.14)",
  goldBorder: "rgba(240, 185, 11, 0.34)",
  goldSurface: "rgba(240, 185, 11, 0.08)",
  goldTagBg: "rgba(240, 185, 11, 0.16)",
  goldText: "#EFE0B1",
  danger: "#FA5151",
  dangerMuted: "rgba(250, 81, 81, 0.14)",
  dangerBorder: "rgba(250, 81, 81, 0.38)",
  dangerSurface: "#1D1012",
  dangerText: "#FFD2D2",
  dangerTextMuted: "#E0A5A5",
  info: "#60A5FA",
  infoMuted: "rgba(96, 165, 250, 0.14)",
  infoBorder: "rgba(96, 165, 250, 0.34)",
  infoSurface: "rgba(96, 165, 250, 0.08)",
  infoTagBg: "rgba(96, 165, 250, 0.16)",
  infoText: "#C7DDFB",
  orange: "#FF8A3D",
  orangeMuted: "rgba(255, 138, 61, 0.14)",
  orangeBorder: "rgba(255, 138, 61, 0.36)",

  // Text
  textPrimary: "#FAFAFA",
  textBody: "#D4D4D8",
  textSecondary: "#A1A1AA",
  textTertiary: "#71717A",
  textInverse: "#09090B",
  onAccent: "#FFFFFF",
  onGold: "#09090B",

  // Surface semantics
  avatarOppBg: "#2C3531",
  avatarUserBg: "#1F5D38",
  trackBg: "#232530",
  chartGrid: "#27272E",
  chartAxis: "#383842",
  chartRadarFill: "rgba(7, 193, 96, 0.24)",
  chartRadarRingFill: "rgba(255, 255, 255, 0.02)",
  tabCapsuleBg: "rgba(255, 255, 255, 0.065)",
  tabCapsuleBorder: "rgba(255, 255, 255, 0.06)",
  segmentTrackBg: "#111218",
  segmentPillBg: "#232530",
  segmentPillBorder: "rgba(255, 255, 255, 0.10)",
  badgeInactiveBg: "rgba(255, 255, 255, 0.08)",
  scrim: "rgba(0, 0, 0, 0.70)",
  handle: "#444444",
  rewriteBg: "#16211B",
  sendDisabledBg: "#2A4737",
  savedBtnBg: "#1F5D38",
  toastBg: "#181A22",
  reviewBtnBg: "#C0392B",
};

export type ThemeColors = typeof DARK_COLORS;

const LIGHT_COLORS: ThemeColors = {
  // Numa-inspired crisp alabaster light palette with WeChat emerald & contrast-tuned amber/cobalt
  bg: "#F2F3F6",
  chrome: "#FFFFFF",
  bgElevated: "#F6F7F9",
  surface: "#FFFFFF",
  surfaceHero: "#FFFFFF",
  surfaceRaised: "#E9EBEF",
  border: "rgba(9, 9, 11, 0.08)",
  borderLight: "rgba(9, 9, 11, 0.14)",

  // Chat bubbles
  bubbleOpponent: "#FFFFFF",
  bubbleOpponentText: "#111827",
  bubbleUser: "#07A853",
  bubbleUserText: "#FFFFFF",

  // Accents
  primary: "#07A853",
  primaryBright: "#059669",
  primaryDark: "#047857",
  primaryMuted: "rgba(7, 168, 83, 0.11)",
  primaryBorder: "rgba(7, 168, 83, 0.28)",
  gold: "#B47B00",
  goldMuted: "rgba(217, 146, 0, 0.12)",
  goldBorder: "rgba(217, 146, 0, 0.30)",
  goldSurface: "rgba(245, 158, 11, 0.08)",
  goldTagBg: "rgba(217, 146, 0, 0.15)",
  goldText: "#784F00",
  danger: "#DC2626",
  dangerMuted: "rgba(220, 38, 38, 0.10)",
  dangerBorder: "rgba(220, 38, 38, 0.28)",
  dangerSurface: "#FEF2F2",
  dangerText: "#991B1B",
  dangerTextMuted: "#B91C1C",
  info: "#2563EB",
  infoMuted: "rgba(37, 99, 235, 0.10)",
  infoBorder: "rgba(37, 99, 235, 0.26)",
  infoSurface: "rgba(37, 99, 235, 0.07)",
  infoTagBg: "rgba(37, 99, 235, 0.14)",
  infoText: "#1E3A8A",
  orange: "#EA580C",
  orangeMuted: "rgba(234, 88, 12, 0.10)",
  orangeBorder: "rgba(234, 88, 12, 0.28)",

  // Text
  textPrimary: "#09090B",
  textBody: "#27272A",
  textSecondary: "#52525B",
  textTertiary: "#71717A",
  textInverse: "#FFFFFF",
  onAccent: "#FFFFFF",
  onGold: "#FFFFFF",

  // Surface semantics
  avatarOppBg: "#E6F4EC",
  avatarUserBg: "#07A853",
  trackBg: "#E4E4E7",
  chartGrid: "rgba(9, 9, 11, 0.12)",
  chartAxis: "rgba(9, 9, 11, 0.22)",
  chartRadarFill: "rgba(7, 168, 83, 0.20)",
  chartRadarRingFill: "rgba(9, 9, 11, 0.02)",
  tabCapsuleBg: "rgba(9, 9, 11, 0.06)",
  tabCapsuleBorder: "rgba(9, 9, 11, 0.08)",
  segmentTrackBg: "#E6E8ED",
  segmentPillBg: "#FFFFFF",
  segmentPillBorder: "rgba(9, 9, 11, 0.09)",
  badgeInactiveBg: "rgba(9, 9, 11, 0.08)",
  scrim: "rgba(9, 9, 11, 0.42)",
  handle: "#D4D4D8",
  rewriteBg: "#ECFDF5",
  sendDisabledBg: "#A7D9BD",
  savedBtnBg: "#047857",
  toastBg: "#FFFFFF",
  reviewBtnBg: "#DC2626",
};

export interface AppTheme {
  isDark: boolean;
  mode: "dark" | "light";
  colors: ThemeColors;
  spacing: typeof spacing;
  radius: typeof radius;
}

export const DARK_THEME: AppTheme = {
  isDark: true,
  mode: "dark",
  colors: DARK_COLORS,
  spacing,
  radius,
};

export const LIGHT_THEME: AppTheme = {
  isDark: false,
  mode: "light",
  colors: LIGHT_COLORS,
  spacing,
  radius,
};

// Backwards-compatible dark default for non-UI helpers
export const theme: AppTheme = DARK_THEME;

export const ThemeContext = createContext<AppTheme | null>(null);

export function useAppTheme(): AppTheme {
  const ctx = useContext(ThemeContext);
  const systemScheme = useColorScheme();
  if (ctx) return ctx;
  const resolved = systemScheme ?? Appearance.getColorScheme();
  return resolved === "light" ? LIGHT_THEME : DARK_THEME;
}

export function useThemedStyles<T>(factory: (t: AppTheme) => T): T {
  const t = useAppTheme();
  return useMemo(() => factory(t), [t, factory]);
}

export function useCompactLayout() {
  const { height, width } = useWindowDimensions();
  const isShort = height <= 740;
  const isNarrow = width <= 360;
  return {
    isShort,
    isNarrow,
    padX: isShort ? 12 : 16,
    cardPad: isShort ? 12 : 14,
    gap: isShort ? 9 : 12,
    btnHeight: isShort ? 40 : 44,
    navHeight: isShort ? 52 : 58,
  };
}

export const PLAYBOOK_TAGS = [
  "开场背书",
  "拿样话术",
  "拉回追问",
  "淡季砍 MOQ",
  "体面撤退",
] as const;

export type PlaybookTag = (typeof PLAYBOOK_TAGS)[number];

export function getDifficultyBadgeStyle(
  difficulty: string,
  t: AppTheme = DARK_THEME
): {
  bg: string;
  text: string;
  border: string;
} {
  if (difficulty.includes("地狱")) {
    return {
      bg: t.colors.dangerMuted,
      text: t.colors.danger,
      border: t.colors.dangerBorder,
    };
  }
  if (difficulty.includes("高压")) {
    return {
      bg: t.colors.orangeMuted,
      text: t.colors.orange,
      border: t.colors.orangeBorder,
    };
  }
  if (difficulty.includes("实战") || difficulty.includes("克隆")) {
    return {
      bg: t.colors.goldMuted,
      text: t.colors.gold,
      border: t.colors.goldBorder,
    };
  }
  return {
    bg: t.colors.primaryMuted,
    text: t.colors.primary,
    border: t.colors.primaryBorder,
  };
}

export function getStageLabel(stage: string): string {
  const map: Record<string, string> = {
    opening: "开场试探",
    probing: "摸底核验",
    bargaining: "核心博弈",
    closing: "临门收口",
    stalled: "谈判僵持",
    collapsed: "濒临谈崩",
  };
  return map[stage] || "实战中";
}
