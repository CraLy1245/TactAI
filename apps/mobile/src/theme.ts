export const theme = {
  colors: {
    // WeChat Dark Business Theme
    bg: "#111111",
    bgElevated: "#181818",
    chrome: "#191919",
    surface: "#1E1E1E",
    surfaceRaised: "#262626",
    border: "#2E2E2E",
    borderLight: "#3A3A3A",

    // Bubbles
    bubbleOpponent: "#2C2C2C",
    bubbleOpponentText: "#EDEDED",
    bubbleUser: "#2B9953",
    bubbleUserText: "#FFFFFF",

    // Accents
    primary: "#07C160",
    primaryDark: "#059A4C",
    primaryMuted: "rgba(7, 193, 96, 0.14)",
    gold: "#F0B90B",
    goldMuted: "rgba(240, 185, 11, 0.14)",
    goldBorder: "rgba(240, 185, 11, 0.35)",
    danger: "#FA5151",
    dangerMuted: "rgba(250, 81, 81, 0.15)",
    dangerBorder: "rgba(250, 81, 81, 0.4)",
    info: "#4C9AFF",
    infoMuted: "rgba(76, 154, 255, 0.14)",
    orange: "#FF8A3D",
    orangeMuted: "rgba(255, 138, 61, 0.15)",

    // Text
    textPrimary: "#F2F2F2",
    textSecondary: "#9E9E9E",
    textTertiary: "#6B6B6B",
    textInverse: "#111111",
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
    sm: 6,
    md: 10,
    lg: 14,
    xl: 18,
    pill: 999,
  },
};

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
      border: "rgba(255, 138, 61, 0.38)",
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
    border: "rgba(7, 193, 96, 0.35)",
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
