import type { Tabs } from "expo-router";
import {
  BarChart3,
  BookOpen,
  MessageSquare,
  Swords,
} from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { useAppSettings } from "../context/AppSettingsContext";
import { isGeminiConfigured } from "../engine/aiEngine";
import {
  useAppTheme,
  useCompactLayout,
  useThemedStyles,
  type AppTheme,
} from "../theme";
import { triggerHaptic } from "../utils/native";

type TabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>
>[0];

const TAB_META: Record<
  string,
  {
    label: string;
    renderIcon: (color: string, active: boolean) => React.ReactNode;
  }
> = {
  index: {
    label: "实战大厅",
    renderIcon: (color, active) => (
      <Swords size={19} color={color} strokeWidth={active ? 2.2 : 1.75} />
    ),
  },
  chats: {
    label: "模拟聊天",
    renderIcon: (color, active) => (
      <MessageSquare size={19} color={color} strokeWidth={active ? 2.2 : 1.75} />
    ),
  },
  reports: {
    label: "战绩复盘",
    renderIcon: (color, active) => (
      <BarChart3 size={19} color={color} strokeWidth={active ? 2.2 : 1.75} />
    ),
  },
  playbook: {
    label: "话术设置",
    renderIcon: (color, active) => (
      <BookOpen size={19} color={color} strokeWidth={active ? 2.2 : 1.75} />
    ),
  },
};

export function CustomTabBar({
  state,
  emitter,
  navigateToTab,
  insets,
}: TabBarProps) {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { navHeight } = useCompactLayout();
  const { aiConfig, storageStats } = useAppSettings();
  const [barWidth, setBarWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;

  const count = Math.max(1, state.routes.length);
  const horizontalPad = 6;
  const innerWidth = Math.max(0, barWidth - horizontalPad * 2);
  const slotWidth = innerWidth / count;
  const activeIndex = state.index;

  const hasApiKey = isGeminiConfigured(aiConfig);

  useEffect(() => {
    if (slotWidth <= 0) return;
    Animated.spring(translateX, {
      toValue: activeIndex * slotWidth,
      useNativeDriver: Platform.OS !== "web",
      tension: 240,
      friction: 24,
    }).start();
  }, [activeIndex, slotWidth, translateX]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w !== barWidth) {
      setBarWidth(w);
      const nextSlot = Math.max(0, w - horizontalPad * 2) / count;
      translateX.setValue(activeIndex * nextSlot);
    }
  };

  return (
    <View
      style={[
        styles.dock,
        { paddingBottom: Math.max(insets.bottom, 6) },
      ]}
    >
      <View
        onLayout={handleLayout}
        style={[
          styles.row,
          { height: navHeight, paddingHorizontal: horizontalPad },
        ]}
      >
        {slotWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sliderSlot,
              {
                width: slotWidth,
                left: horizontalPad,
                transform: [{ translateX }],
              },
            ]}
          >
            <View style={styles.topBeam} />
            <View style={styles.capsule} />
          </Animated.View>
        ) : null}

        {state.routes.map((route, idx) => {
          const focused = state.index === idx;
          const meta = TAB_META[route.name] || {
            label: route.name,
            renderIcon: (color: string, active: boolean) => (
              <Swords size={19} color={color} strokeWidth={active ? 2.2 : 1.75} />
            ),
          };
          const iconColor = focused
            ? theme.colors.primary
            : theme.colors.textTertiary;

          const onPress = () => {
            const event = emitter.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              triggerHaptic("light");
              navigateToTab(route.key);
            }
          };

          const onLongPress = () => {
            emitter.emit({
              type: "tabLongPress",
              target: route.key,
            });
          };

          const showChatsBadge =
            route.name === "chats" && storageStats.activeSessions > 0;
          const showModeDot = route.name === "playbook";

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              onPress={onPress}
              onLongPress={onLongPress}
              style={styles.tabBtn}
            >
              <View style={styles.iconWrap}>
                {meta.renderIcon(iconColor, focused)}
                {showChatsBadge ? (
                  <View style={styles.countBadge}>
                    <Text style={styles.countBadgeText}>
                      {storageStats.activeSessions > 99
                        ? "99+"
                        : storageStats.activeSessions}
                    </Text>
                  </View>
                ) : null}
                {showModeDot ? (
                  <View
                    style={[
                      styles.statusDot,
                      {
                        backgroundColor: hasApiKey
                          ? theme.colors.primary
                          : theme.colors.gold,
                      },
                    ]}
                  />
                ) : null}
              </View>
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  focused ? styles.labelActive : styles.labelInactive,
                ]}
              >
                {meta.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    dock: {
      backgroundColor: theme.colors.chrome,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      position: "relative",
    },
    sliderSlot: {
      position: "absolute",
      top: 0,
      bottom: 0,
      alignItems: "center",
      justifyContent: "center",
    },
    topBeam: {
      position: "absolute",
      top: 0,
      width: 24,
      height: 2,
      borderRadius: 1,
      backgroundColor: theme.colors.primary,
    },
    capsule: {
      width: "84%",
      height: "78%",
      borderRadius: 12,
      backgroundColor: theme.colors.tabCapsuleBg,
      borderWidth: 1,
      borderColor: theme.colors.tabCapsuleBorder,
    },
    tabBtn: {
      flex: 1,
      height: "100%",
      alignItems: "center",
      justifyContent: "center",
      gap: 3,
      zIndex: 1,
    },
    iconWrap: {
      position: "relative",
      alignItems: "center",
      justifyContent: "center",
    },
    countBadge: {
      position: "absolute",
      top: -4,
      right: -10,
      minWidth: 15,
      height: 14,
      borderRadius: 7,
      paddingHorizontal: 3,
      backgroundColor: theme.colors.primary,
      borderWidth: 1.5,
      borderColor: theme.colors.chrome,
      alignItems: "center",
      justifyContent: "center",
    },
    countBadgeText: {
      color: theme.isDark ? "#050706" : "#FFFFFF",
      fontSize: 9,
      fontWeight: "800",
      fontVariant: ["tabular-nums"],
    },
    statusDot: {
      position: "absolute",
      top: -1,
      right: -4,
      width: 7,
      height: 7,
      borderRadius: 3.5,
      borderWidth: 1.5,
      borderColor: theme.colors.chrome,
    },
    label: {
      fontSize: 10.5,
      fontWeight: "600",
    },
    labelActive: {
      color: theme.colors.textPrimary,
    },
    labelInactive: {
      color: theme.colors.textTertiary,
    },
  });
