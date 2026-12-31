import { AlertTriangle, CornerDownLeft, X } from "lucide-react-native";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAppTheme, useThemedStyles, type AppTheme } from "../theme";
import type { DodgedQuestion } from "../types";

interface DodgeAlertBannerProps {
  dodged: DodgedQuestion[];
  onApplyFollowUp: (text: string) => void;
  onDismiss: () => void;
}

export function DodgeAlertBanner({
  dodged,
  onApplyFollowUp,
  onDismiss,
}: DodgeAlertBannerProps) {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);

  if (!dodged.length) return null;
  const primary = dodged[0];

  return (
    <View style={styles.container}>
      <Pressable
        style={styles.main}
        onPress={() => onApplyFollowUp(primary.suggestedFollowUp)}
      >
        <View style={styles.headerRow}>
          <AlertTriangle size={14} color={theme.colors.danger} />
          <Text style={styles.title} numberOfLines={1}>
            漏题预警：{primary.topic}
            {dodged.length > 1 ? `（共 ${dodged.length} 项）` : ""}
          </Text>
          <View style={styles.ctaPill}>
            <CornerDownLeft size={10} color={theme.colors.onAccent} />
            <Text style={styles.ctaText}>拉回追问</Text>
          </View>
        </View>
        <Text style={styles.reason} numberOfLines={2}>
          {primary.reason}
        </Text>
      </Pressable>
      <Pressable style={styles.closeBtn} onPress={onDismiss} hitSlop={8}>
        <X size={14} color={theme.colors.dangerText} />
      </Pressable>
    </View>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    container: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: theme.colors.dangerSurface,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.dangerBorder,
      paddingLeft: 12,
      paddingRight: 8,
      paddingVertical: 8,
      gap: 8,
    },
    main: {
      flex: 1,
      gap: 3,
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    title: {
      color: theme.colors.dangerText,
      fontSize: 12,
      fontWeight: "700",
      flex: 1,
    },
    ctaPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      backgroundColor: theme.colors.danger,
      borderRadius: theme.radius.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    ctaText: {
      color: theme.colors.onAccent,
      fontSize: 10,
      fontWeight: "700",
    },
    reason: {
      color: theme.colors.dangerTextMuted,
      fontSize: 11,
      lineHeight: 15,
    },
    closeBtn: {
      padding: 4,
    },
  });
