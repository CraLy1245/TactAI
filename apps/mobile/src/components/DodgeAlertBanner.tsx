import { AlertTriangle, CornerDownLeft, X } from "lucide-react-native";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "../theme";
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
            <CornerDownLeft size={10} color="#FFFFFF" />
            <Text style={styles.ctaText}>拉回追问</Text>
          </View>
        </View>
        <Text style={styles.reason} numberOfLines={2}>
          {primary.reason}
        </Text>
      </Pressable>
      <Pressable style={styles.closeBtn} onPress={onDismiss} hitSlop={8}>
        <X size={14} color="#FFB3B3" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1D1012",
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
    color: "#FFD2D2",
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
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  reason: {
    color: "#E0A5A5",
    fontSize: 11,
    lineHeight: 15,
  },
  closeBtn: {
    padding: 4,
  },
});
