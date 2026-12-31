import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useAppTheme, useThemedStyles, type AppTheme } from "../theme";
import { triggerHaptic } from "../utils/native";

export interface SegmentedItem<T extends string> {
  id: T;
  label: string;
  badge?: number;
  dot?: "emerald" | "gold" | "danger";
}

interface SegmentedControlProps<T extends string> {
  items: Array<SegmentedItem<T>>;
  value: T;
  onChange: (id: T) => void;
  size?: "sm" | "md";
  style?: StyleProp<ViewStyle>;
}

export function SegmentedControl<T extends string>({
  items,
  value,
  onChange,
  size = "md",
  style,
}: SegmentedControlProps<T>) {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [trackWidth, setTrackWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === value)
  );
  const count = Math.max(1, items.length);
  const padding = 3;
  const innerWidth = Math.max(0, trackWidth - padding * 2);
  const pillWidth = innerWidth / count;

  useEffect(() => {
    if (pillWidth <= 0) return;
    Animated.spring(translateX, {
      toValue: activeIndex * pillWidth,
      useNativeDriver: Platform.OS !== "web",
      tension: 260,
      friction: 26,
    }).start();
  }, [activeIndex, pillWidth, translateX]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w !== trackWidth) {
      setTrackWidth(w);
      const nextPill = Math.max(0, w - padding * 2) / count;
      translateX.setValue(activeIndex * nextPill);
    }
  };

  const height = size === "sm" ? 30 : 34;

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.track,
        {
          borderRadius: size === "sm" ? 11 : 12,
          padding,
        },
        style,
      ]}
    >
      {pillWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.activePill,
            {
              width: pillWidth,
              height,
              borderRadius: size === "sm" ? 8 : 9,
              top: padding,
              left: padding,
              transform: [{ translateX }],
            },
          ]}
        />
      ) : null}

      {items.map((item) => {
        const isActive = item.id === value;
        const dotColor =
          item.dot === "emerald"
            ? theme.colors.primary
            : item.dot === "gold"
              ? theme.colors.gold
              : item.dot === "danger"
                ? theme.colors.danger
                : null;
        return (
          <Pressable
            key={item.id}
            style={[styles.btn, { height }]}
            onPress={() => {
              if (item.id !== value) {
                triggerHaptic("light");
                onChange(item.id);
              }
            }}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                size === "sm" ? styles.labelSm : styles.labelMd,
                isActive ? styles.labelActive : styles.labelInactive,
              ]}
            >
              {item.label}
            </Text>
            {typeof item.badge === "number" && item.badge > 0 ? (
              <View
                style={[
                  styles.badge,
                  isActive ? styles.badgeActive : styles.badgeInactive,
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    isActive
                      ? { color: theme.colors.primary }
                      : { color: theme.colors.textSecondary },
                  ]}
                >
                  {item.badge > 99 ? "99+" : item.badge}
                </Text>
              </View>
            ) : null}
            {dotColor ? (
              <View style={[styles.dot, { backgroundColor: dotColor }]} />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    track: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: theme.colors.segmentTrackBg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      position: "relative",
      overflow: "hidden",
    },
    activePill: {
      position: "absolute",
      backgroundColor: theme.colors.segmentPillBg,
      borderWidth: 1,
      borderColor: theme.colors.segmentPillBorder,
    },
    btn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      paddingHorizontal: 4,
      zIndex: 1,
    },
    label: {
      fontWeight: "600",
    },
    labelSm: {
      fontSize: 12,
    },
    labelMd: {
      fontSize: 13,
    },
    labelActive: {
      color: theme.colors.textPrimary,
      fontWeight: "700",
    },
    labelInactive: {
      color: theme.colors.textSecondary,
    },
    badge: {
      minWidth: 16,
      height: 15,
      borderRadius: 8,
      paddingHorizontal: 4,
      alignItems: "center",
      justifyContent: "center",
    },
    badgeActive: {
      backgroundColor: theme.colors.primaryMuted,
    },
    badgeInactive: {
      backgroundColor: theme.colors.badgeInactiveBg,
    },
    badgeText: {
      fontSize: 9,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
  });
