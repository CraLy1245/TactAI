import {
  AlertCircle,
  CheckCircle2,
  Copy,
  CornerDownLeft,
  ShieldCheck,
  X,
} from "lucide-react-native";
import React from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme, useThemedStyles, type AppTheme } from "../theme";
import type { DraftCheckResult } from "../types";

interface CoachSheetProps {
  visible: boolean;
  loading: boolean;
  error: string | null;
  draft: string;
  result: DraftCheckResult | null;
  onClose: () => void;
  onApplyText: (text: string) => void;
  onCopyText: (text: string) => void;
}

export function CoachSheet({
  visible,
  loading,
  error,
  draft,
  result,
  onClose,
  onApplyText,
  onCopyText,
}: CoachSheetProps) {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const riskMeta =
    result?.riskLevel === "high"
      ? { label: "风险较高", color: theme.colors.danger, bg: theme.colors.dangerMuted }
      : result?.riskLevel === "medium"
        ? { label: "建议修改", color: theme.colors.gold, bg: theme.colors.goldMuted }
        : { label: "可以直接发", color: theme.colors.primary, bg: theme.colors.primaryMuted };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 16) + 6 },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <ShieldCheck size={18} color={theme.colors.gold} />
              <Text style={styles.title}>发前检查</Text>
              {result ? (
                <View style={[styles.riskBadge, { backgroundColor: riskMeta.bg }]}>
                  <Text style={[styles.riskText, { color: riskMeta.color }]}>
                    {riskMeta.label}
                  </Text>
                </View>
              ) : null}
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={20} color={theme.colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {draft ? (
              <View style={styles.draftPreview}>
                <Text style={styles.draftLabel}>待检草稿</Text>
                <Text style={styles.draftContent}>{draft}</Text>
              </View>
            ) : null}

            {loading ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator color={theme.colors.gold} size="small" />
                <Text style={styles.loadingText}>正在检查表述风险...</Text>
              </View>
            ) : error ? (
              <View style={styles.errorBox}>
                <AlertCircle size={16} color={theme.colors.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : result ? (
              <>
                <Text style={styles.verdict}>{result.verdict}</Text>

                <View style={styles.checksCard}>
                  {result.checks.map((item, idx) => (
                    <View
                      key={`${item.label}-${idx}`}
                      style={[
                        styles.checkRow,
                        idx < result.checks.length - 1 && styles.checkBorder,
                      ]}
                    >
                      {item.passed ? (
                        <CheckCircle2 size={15} color={theme.colors.primary} />
                      ) : (
                        <AlertCircle size={15} color={theme.colors.danger} />
                      )}
                      <View style={styles.checkTextWrap}>
                        <Text style={styles.checkLabel}>{item.label}</Text>
                        <Text style={styles.checkNote}>{item.note}</Text>
                      </View>
                    </View>
                  ))}
                </View>

                <Text style={styles.sectionTitle}>建议改法</Text>
                {result.rewrites.map((rw, idx) => (
                  <View key={`${rw.style}-${idx}`} style={styles.rewriteCard}>
                    <View style={styles.rewriteHeader}>
                      <Text style={styles.rewriteStyle}>{rw.style}</Text>
                      <View style={styles.tagPill}>
                        <Text style={styles.tagText}>{rw.tag}</Text>
                      </View>
                    </View>
                    <Text style={styles.rewriteText}>{rw.text}</Text>
                    <Text style={styles.rewriteRationale}>{rw.rationale}</Text>
                    <View style={styles.actionRow}>
                      <Pressable
                        style={styles.applyBtn}
                        onPress={() => onApplyText(rw.text)}
                      >
                        <CornerDownLeft size={13} color={theme.colors.onAccent} />
                        <Text style={styles.applyBtnText}>填入输入框</Text>
                      </Pressable>
                      <Pressable
                        style={styles.copyBtn}
                        onPress={() => onCopyText(rw.text)}
                      >
                        <Copy size={13} color={theme.colors.textPrimary} />
                        <Text style={styles.copyBtnText}>复制</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}

                <Text style={styles.engineHint}>
                  {result.aiMode === "gemini"
                    ? `模型：${result.modelUsed}`
                    : "当前为本地演示模式，配置 API Key 后启用在线模型"}
                </Text>
              </>
            ) : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: theme.colors.scrim,
      justifyContent: "flex-end",
    },
    sheet: {
      backgroundColor: theme.colors.bgElevated,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderTopWidth: 1,
      borderColor: theme.colors.borderLight,
      maxHeight: "82%",
      paddingBottom: 20,
    },
    handle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.colors.handle,
      alignSelf: "center",
      marginTop: 8,
      marginBottom: 4,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    titleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    title: {
      color: theme.colors.textPrimary,
      fontSize: 16,
      fontWeight: "700",
    },
    riskBadge: {
      borderRadius: theme.radius.pill,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    riskText: {
      fontSize: 11,
      fontWeight: "700",
    },
    body: {
      maxHeight: 520,
    },
    bodyContent: {
      padding: 16,
      gap: 12,
    },
    draftPreview: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.md,
      padding: 10,
      borderWidth: 1,
      borderColor: theme.colors.border,
      gap: 4,
    },
    draftLabel: {
      color: theme.colors.textTertiary,
      fontSize: 11,
      fontWeight: "600",
    },
    draftContent: {
      color: theme.colors.textSecondary,
      fontSize: 13,
      lineHeight: 18,
    },
    loadingWrap: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 24,
      justifyContent: "center",
    },
    loadingText: {
      color: theme.colors.textSecondary,
      fontSize: 13,
    },
    errorBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: theme.colors.dangerMuted,
      padding: 12,
      borderRadius: theme.radius.md,
    },
    errorText: {
      color: theme.colors.danger,
      fontSize: 13,
      flex: 1,
    },
    verdict: {
      color: theme.colors.gold,
      fontSize: 13,
      fontWeight: "700",
    },
    checksCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      overflow: "hidden",
    },
    checkRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 8,
      padding: 11,
    },
    checkBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    checkTextWrap: {
      flex: 1,
      gap: 2,
    },
    checkLabel: {
      color: theme.colors.textPrimary,
      fontSize: 13,
      fontWeight: "600",
    },
    checkNote: {
      color: theme.colors.textSecondary,
      fontSize: 12,
      lineHeight: 17,
    },
    sectionTitle: {
      color: theme.colors.textPrimary,
      fontSize: 14,
      fontWeight: "700",
      marginTop: 4,
    },
    rewriteCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.borderLight,
      padding: 12,
      gap: 8,
    },
    rewriteHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    rewriteStyle: {
      color: theme.colors.gold,
      fontSize: 13,
      fontWeight: "700",
    },
    tagPill: {
      backgroundColor: theme.colors.goldMuted,
      borderRadius: theme.radius.pill,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    tagText: {
      color: theme.colors.gold,
      fontSize: 10,
      fontWeight: "600",
    },
    rewriteText: {
      color: theme.colors.textPrimary,
      fontSize: 14,
      lineHeight: 20,
    },
    rewriteRationale: {
      color: theme.colors.textSecondary,
      fontSize: 11,
      lineHeight: 16,
    },
    actionRow: {
      flexDirection: "row",
      gap: 8,
      marginTop: 2,
    },
    applyBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: theme.colors.primary,
      borderRadius: theme.radius.sm,
      paddingVertical: 9,
    },
    applyBtnText: {
      color: theme.colors.onAccent,
      fontSize: 13,
      fontWeight: "700",
    },
    copyBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      backgroundColor: theme.colors.surfaceRaised,
      borderWidth: 1,
      borderColor: theme.colors.borderLight,
      borderRadius: theme.radius.sm,
      paddingHorizontal: 14,
      paddingVertical: 9,
    },
    copyBtnText: {
      color: theme.colors.textPrimary,
      fontSize: 13,
      fontWeight: "600",
    },
    engineHint: {
      color: theme.colors.textTertiary,
      fontSize: 10,
      textAlign: "center",
      marginTop: 4,
    },
  });
