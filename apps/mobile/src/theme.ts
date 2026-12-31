import { useWindowDimensions } from "react-native";

export const theme = {
  colors: {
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
    danger: "#FA5151",
    dangerMuted: "rgba(250, 81, 81, 0.14)",
    dangerBorder: "rgba(250, 81, 81, 0.38)",
    info: "#60A5FA",
    infoMuted: "rgba(96, 165, 250, 0.14)",
    infoBorder: "rgba(96, 165, 250, 0.34)",
    orange: "#FF8A3D",
    orangeMuted: "rgba(255, 138, 61, 0.14)",

    // Text
    textPrimary: "#FAFAFA",
    textSecondary: "#A1A1AA",
    textTertiary: "#71717A",
    textInverse: "#09090B",
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
  },
  radius: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    pill: 999,
  },
};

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

export function getDifficultyBadgeStyle(difficulty: string): {
  bg: string;
  text: string;
  border: string;
} {
  if (difficulty.includes("地狱")) {
    return {
      bg: theme.colors.dangerMuted,
      text: theme.colors.danger,
      border: theme.colors.dangerBorder,
    };
  }
  if (difficulty.includes("高压")) {
    return {
      bg: theme.colors.orangeMuted,
      text: theme.colors.orange,
      border: "rgba(255, 138, 61, 0.36)",
    };
  }
  if (difficulty.includes("实战") || difficulty.includes("克隆")) {
    return {
      bg: theme.colors.goldMuted,
      text: theme.colors.gold,
      border: theme.colors.goldBorder,
    };
  }
  return {
    bg: theme.colors.primaryMuted,
    text: theme.colors.primary,
    border: theme.colors.primaryBorder,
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
