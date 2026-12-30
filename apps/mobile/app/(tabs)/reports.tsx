import { router, useFocusEffect } from "expo-router";
import { Award, ChevronRight, TrendingUp } from "lucide-react-native";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "../../src/api/client";
import { ScoreTrendChart } from "../../src/components/ScoreTrendChart";
import { useAppSettings } from "../../src/context/AppSettingsContext";
import { theme } from "../../src/theme";
import type { SessionSummary } from "../../src/types";
import { formatShortTime } from "../../src/utils/native";

export default function ReportsScreen() {
  const { apiBaseUrl } = useAppSettings();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadReports = useCallback(async () => {
    try {
      const data = await api.getSessions(apiBaseUrl, "completed");
      setSessions(data.sessions.filter((s) => Boolean(s.review)));
    } catch {
      // ignore
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiBaseUrl]);

  useFocusEffect(
    useCallback(() => {
      loadReports();
    }, [loadReports])
  );

  const orderedAsc = [...sessions].reverse();
  const scores = orderedAsc.map((s) => s.review?.overallScore ?? 0);
  const avgScore =
    scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : 0;
  const bestScore = scores.length > 0 ? Math.max(...scores) : 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadReports();
          }}
          tintColor={theme.colors.primary}
        />
      }
    >
      {/* Summary & Trend Card */}
      <View style={styles.trendCard}>
        <View style={styles.trendHeader}>
          <TrendingUp size={16} color={theme.colors.primary} />
          <Text style={styles.trendTitle}>总分成长趋势</Text>
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiVal}>{sessions.length}</Text>
            <Text style={styles.kpiLbl}>已完成复盘</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiVal, { color: theme.colors.primary }]}>
              {avgScore || "--"}
            </Text>
            <Text style={styles.kpiLbl}>平均得分</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiVal, { color: theme.colors.gold }]}>
              {bestScore || "--"}
            </Text>
            <Text style={styles.kpiLbl}>历史最高</Text>
          </View>
        </View>

        <ScoreTrendChart scores={scores.slice(-8)} width={320} height={110} />
      </View>

      <Text style={styles.sectionTitle}>历史成绩单</Text>

      {loading ? (
        <View style={styles.emptyWrap}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      ) : sessions.length === 0 ? (
        <View style={styles.emptyCard}>
          <Award size={36} color={theme.colors.textTertiary} />
          <Text style={styles.emptyTitle}>还没有战后复盘报告</Text>
          <Text style={styles.emptyDesc}>
            在聊天室右上角点击结束并复盘，即可查看 6 维能力雷达图、原文分析和参考改法。
          </Text>
          <Pressable
            style={styles.goBtn}
            onPress={() => router.push("/(tabs)")}
          >
            <Text style={styles.goBtnText}>前往实战大厅</Text>
          </Pressable>
        </View>
      ) : (
        sessions.map((s) => {
          const r = s.review!;
          const gradeColor =
            r.grade === "S" || r.grade === "A"
              ? theme.colors.primary
              : r.grade === "B"
                ? theme.colors.gold
                : theme.colors.danger;

          return (
            <Pressable
              key={s.id}
              style={({ pressed }) => [styles.reportCard, pressed && { opacity: 0.85 }]}
              onPress={() => router.push(`/report/${s.id}`)}
            >
              <View style={[styles.gradeBox, { borderColor: gradeColor }]}>
                <Text style={[styles.gradeText, { color: gradeColor }]}>
                  {r.grade}
                </Text>
                <Text style={styles.scoreSub}>{r.overallScore}分</Text>
              </View>
              <View style={styles.reportMid}>
                <Text style={styles.reportTitle} numberOfLines={1}>
                  {s.scenario.title}
                </Text>
                <Text style={styles.reportSummary} numberOfLines={2}>
                  {r.summary}
                </Text>
                <Text style={styles.reportMeta}>
                  {formatShortTime(r.createdAt)} · {s.turnCount} 轮 ·{" "}
                  {r.aiMode === "gemini" ? r.modelUsed : "演示引擎"}
                </Text>
              </View>
              <ChevronRight size={18} color={theme.colors.textTertiary} />
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  trendCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
    gap: 12,
  },
  trendHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  trendTitle: {
    color: theme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  kpiRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.md,
    paddingVertical: 10,
  },
  kpiBox: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  kpiDivider: {
    width: 1,
    height: 28,
    backgroundColor: theme.colors.border,
  },
  kpiVal: {
    color: theme.colors.textPrimary,
    fontSize: 20,
    fontWeight: "800",
  },
  kpiLbl: {
    color: theme.colors.textTertiary,
    fontSize: 11,
  },
  sectionTitle: {
    color: theme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "700",
    marginTop: 2,
  },
  emptyWrap: {
    paddingVertical: 30,
    alignItems: "center",
  },
  emptyCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 28,
    alignItems: "center",
    gap: 10,
  },
  emptyTitle: {
    color: theme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  emptyDesc: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    textAlign: "center",
    lineHeight: 18,
  },
  goBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 18,
    paddingVertical: 9,
    marginTop: 4,
  },
  goBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  reportCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 13,
    gap: 12,
  },
  gradeBox: {
    width: 54,
    height: 54,
    borderRadius: 12,
    borderWidth: 1.5,
    backgroundColor: theme.colors.bgElevated,
    alignItems: "center",
    justifyContent: "center",
  },
  gradeText: {
    fontSize: 22,
    fontWeight: "900",
    lineHeight: 24,
  },
  scoreSub: {
    color: theme.colors.textSecondary,
    fontSize: 10,
    fontWeight: "600",
  },
  reportMid: {
    flex: 1,
    gap: 4,
  },
  reportTitle: {
    color: theme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  reportSummary: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  reportMeta: {
    color: theme.colors.textTertiary,
    fontSize: 10,
  },
});
