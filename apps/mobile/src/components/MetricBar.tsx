import { EyeOff } from "lucide-react-native";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAppTheme, useThemedStyles, type AppTheme } from "../theme";
import type { SessionMode, StateDelta, StateMetrics } from "../types";

interface MetricBarProps {
  metrics: StateMetrics;
  delta?: StateDelta | null;
  mode: SessionMode;
}

const ITEMS: Array<{
  key: keyof StateMetrics;
  label: string;
  invert?: boolean;
}> = [
  { key: "trust", label: "信任" },
  { key: "guard", label: "防备", invert: true },
  { key: "concession", label: "让步" },
  { key: "urgency", label: "紧迫" },
];

export function MetricBar({ metrics, delta, mode }: MetricBarProps) {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);

  if (mode === "blind") {
    return (
      <View style={styles.blindBar}>
        <EyeOff size={13} color={theme.colors.gold} />
        <Text style={styles.blindText}>
          盲测模式：已隐藏数值与实时意图解码
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.bar}>
      {ITEMS.map((item) => {
        const value = metrics[item.key];
        const d = delta?.[item.key] ?? 0;
        const barColor = item.invert
          ? value >= 70
            ? theme.colors.danger
            : value >= 45
              ? theme.colors.orange
              : theme.colors.primary
          : value >= 60
            ? theme.colors.primary
            : value >= 35
              ? theme.colors.gold
              : theme.colors.textSecondary;

        const isGoodDelta = item.invert ? d < 0 : d > 0;
        const deltaText = d > 0 ? `+${d}` : d < 0 ? `${d}` : "";

        return (
          <View key={item.key} style={styles.cell}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>{item.label}</Text>
              <Text style={[styles.value, { color: barColor }]}>{value}</Text>
              {deltaText ? (
                <View
                  style={[
                    styles.deltaPill,
                    {
                      backgroundColor: isGoodDelta
                        ? theme.colors.primaryMuted
                        : theme.colors.dangerMuted,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.deltaText,
                      {
                        color: isGoodDelta
                          ? theme.colors.primary
                          : theme.colors.danger,
                      },
                    ]}
                  >
                    {deltaText}
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={styles.track}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${Math.max(4, Math.min(100, value))}%`,
                    backgroundColor: barColor,
                  },
                ]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    bar: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: theme.colors.bgElevated,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
      paddingHorizontal: 10,
      paddingVertical: 8,
      gap: 8,
    },
    blindBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.colors.goldSurface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.goldBorder,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    blindText: {
      color: theme.colors.gold,
      fontSize: 11,
      fontWeight: "600",
    },
    cell: {
      flex: 1,
      gap: 4,
    },
    labelRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
    },
    label: {
      color: theme.colors.textSecondary,
      fontSize: 10,
      fontWeight: "500",
    },
    value: {
      fontSize: 11,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    deltaPill: {
      borderRadius: 4,
      paddingHorizontal: 3,
      paddingVertical: 1,
    },
    deltaText: {
      fontSize: 9,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    track: {
      height: 3,
      borderRadius: 2,
      backgroundColor: theme.colors.trackBg,
      overflow: "hidden",
    },
    fill: {
      height: 3,
      borderRadius: 2,
    },
  });
