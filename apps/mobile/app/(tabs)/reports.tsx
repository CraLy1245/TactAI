import { router, useFocusEffect } from "expo-router";
import { Award, ChevronRight, TrendingUp } from "lucide-react-native";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../../src/api/client";
import { ScoreTrendChart } from "../../src/components/ScoreTrendChart";
import { SegmentedControl } from "../../src/components/SegmentedControl";
import { useAppSettings } from "../../src/context/AppSettingsContext";
import { useAppTheme, useCompactLayout, useThemedStyles, type AppTheme } from "../../src/theme";
import { computeGrade, type DimensionScore, type SessionSummary } from "../../src/types";
import { formatShortTime } from "../../src/utils/native";

type ReportTab = "overview" | "history";

const DIM_ORDER: Array<{ key: DimensionScore["key"]; label: string }> = [
  { key: "trust", label: "信任建立" },
  { key: "pacing", label: "节奏把控" },
  { key: "anchor", label: "锚点保护" },
  { key: "probing", label: "追问深度" },
  { key: "riskControl", label: "防套路" },
  { key: "cta", label: "推进动作" },
];

export default function ReportsScreen() {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { padX, cardPad, gap, isShort } = useCompactLayout();
  const { refreshStorageStats } = useAppSettings();

  const [subTab, setSubTab] = useState<ReportTab>("overview");
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadReports = useCallback(async () => {
    try {
      const [data] = await Promise.all([
        api.getSessions("completed"),
        refreshStorageStats(),
      ]);
      setSessions(data.sessions.filter((s) => Boolean(s.review)));
    } catch {
      // ignore
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshStorageStats]);

  useFocusEffect(
    useCallback(() => {
      loadReports();
    }, [loadReports])
  );

  const orderedAsc = useMemo(() => [...sessions].reverse(), [sessions]);
  const scores = useMemo(
    () => orderedAsc.map((s) => s.review?.overallScore ?? 0),
    [orderedAsc]
  );
  const slicedScores = scores.slice(-8);
  const trendStartIndex = Math.max(1, scores.length - slicedScores.length + 1);

  const avgScore =
    scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : 0;
  const bestScore = scores.length > 0 ? Math.max(...scores) : 0;
  const bestGrade = bestScore > 0 ? computeGrade(bestScore) : "--";
  const totalTurns = sessions.reduce((sum, s) => sum + s.turnCount, 0);

  const dimAverages = useMemo(() => {
    if (sessions.length === 0) return [];
    const totals: Record<string, { sum: number; count: number }> = {};
    for (const d of DIM_ORDER) {
      totals[d.key] = { sum: 0, count: 0 };
    }
    for (const s of sessions) {
      for (const d of s.review?.dimensions ?? []) {
        if (totals[d.key]) {
          totals[d.key].sum += d.score;
          totals[d.key].count += 1;
        }
      }
    }
    return DIM_ORDER.map((meta) => {
      const bucket = totals[meta.key];
      return {
        key: meta.key,
        label: meta.label,
        avg: bucket.count > 0 ? Math.round(bucket.sum / bucket.count) : 0,
      };
    });
  }, [sessions]);

  const weakestKey = useMemo(() => {
    if (dimAverages.length === 0) return null;
    return dimAverages.reduce((min, cur) => (cur.avg < min.avg ? cur : min))
      .key;
  }, [dimAverages]);

  return (
    <View style={styles.screen}>
      {/* Merged Single-Row Header (modeled on Numa StatsView) */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, 10) + (isShort ? 2 : 6),
            paddingHorizontal: padX,
          },
        ]}
      >
        <SegmentedControl<ReportTab>
          size="sm"
          style={styles.flex}
          value={subTab}
          onChange={setSubTab}
          items={[
            { id: "overview", label: "总览" },
            { id: "history", label: "历史记录", badge: sessions.length },
          ]}
        />
        <View style={styles.bestBadge}>
          <Text style={styles.bestBadgeText}>{bestGrade}</Text>
        </View>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: padX, gap },
        ]}
        showsVerticalScrollIndicator={false}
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
        {loading ? (
          <View style={styles.emptyWrap}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : sessions.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconWrap}>
              <Award size={26} color={theme.colors.gold} />
            </View>
            <Text style={styles.emptyTitle}>还没有战后复盘报告</Text>
            <Text style={styles.emptyDesc}>
              在聊天室右上角点击结束并复盘，即可查看总分趋势、6 维能力分析和参考改法。
            </Text>
            <Pressable
              style={styles.goBtn}
              onPress={() => router.push("/(tabs)")}
            >
              <Text style={styles.goBtnText}>前往实战大厅</Text>
            </Pressable>
          </View>
        ) : subTab === "overview" ? (
          <>
            {/* 1x4 Compact KPI Strip */}
            <View style={styles.kpiStrip}>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLbl}>完成复盘</Text>
                <Text style={styles.kpiVal}>{sessions.length}</Text>
              </View>
              <View style={styles.kpiDivider} />
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLbl}>平均得分</Text>
                <Text style={[styles.kpiVal, { color: theme.colors.primary }]}>
                  {avgScore || "--"}
                </Text>
              </View>
              <View style={styles.kpiDivider} />
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLbl}>历史最高</Text>
                <Text style={[styles.kpiVal, { color: theme.colors.gold }]}>
                  {bestScore || "--"}
                </Text>
              </View>
              <View style={styles.kpiDivider} />
              <View style={styles.kpiBox}>
                <Text style={styles.kpiLbl}>总轮次</Text>
                <Text style={styles.kpiVal}>{totalTurns}</Text>
              </View>
            </View>

            {/* Responsive Area Trend Card */}
            <View style={[styles.card, { padding: cardPad }]}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleRow}>
                  <TrendingUp size={15} color={theme.colors.primary} />
                  <Text style={styles.cardTitle}>总分走势</Text>
                </View>
                <Text style={styles.cardHint}>
                  最近 {slicedScores.length} 场
                </Text>
              </View>
              <ScoreTrendChart
                scores={slicedScores}
                startIndex={trendStartIndex}
                height={138}
              />
            </View>

            {/* 6-Dimension Average Card */}
            <View style={[styles.card, { padding: cardPad, gap: 10 }]}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>6 维平均能力</Text>
                <Text style={styles.cardHint}>基于全部复盘</Text>
              </View>
              <View style={styles.dimList}>
                {dimAverages.map((d) => {
                  const isWeak = d.key === weakestKey && sessions.length >= 1;
                  const barColor =
                    d.avg >= 80
                      ? theme.colors.primary
                      : d.avg >= 60
                        ? theme.colors.gold
                        : theme.colors.danger;
                  return (
                    <View key={d.key} style={styles.dimRow}>
                      <View style={styles.dimHead}>
                        <View style={styles.dimLabelWrap}>
                          <Text style={styles.dimLabel}>{d.label}</Text>
                          {isWeak ? (
                            <View style={styles.weakPill}>
                              <Text style={styles.weakText}>待加强</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={[styles.dimScore, { color: barColor }]}>
                          {d.avg}
                        </Text>
                      </View>
                      <View style={styles.dimTrack}>
                        <View
                          style={[
                            styles.dimFill,
                            {
                              width: `${Math.max(4, Math.min(100, d.avg))}%`,
                              backgroundColor: barColor,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          </>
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
                style={({ pressed }) => [
                  styles.reportCard,
                  { padding: cardPad },
                  pressed && { opacity: 0.85 },
                ]}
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
                <ChevronRight size={17} color={theme.colors.textTertiary} />
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingBottom: 10,
  },
  bestBadge: {
    minWidth: 36,
    height: 36,
    paddingHorizontal: 8,
    borderRadius: 11,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  bestBadgeText: {
    color: theme.colors.primary,
    fontSize: 13,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  content: {
    paddingBottom: 24,
  },
  kpiStrip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surfaceHero,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    paddingVertical: 11,
  },
  kpiBox: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  kpiDivider: {
    width: 1,
    height: 24,
    backgroundColor: theme.colors.border,
  },
  kpiLbl: {
    color: theme.colors.textTertiary,
    fontSize: 10,
    fontWeight: "500",
  },
  kpiVal: {
    color: theme.colors.textPrimary,
    fontSize: 17,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 8,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  cardTitle: {
    color: theme.colors.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  cardHint: {
    color: theme.colors.textTertiary,
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
  dimList: {
    gap: 9,
  },
  dimRow: {
    gap: 4,
  },
  dimHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dimLabelWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  dimLabel: {
    color: theme.colors.textPrimary,
    fontSize: 12.5,
    fontWeight: "600",
  },
  weakPill: {
    backgroundColor: theme.colors.dangerMuted,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  weakText: {
    color: theme.colors.danger,
    fontSize: 9.5,
    fontWeight: "700",
  },
  dimScore: {
    fontSize: 12.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  dimTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: theme.colors.trackBg,
    overflow: "hidden",
  },
  dimFill: {
    height: 5,
    borderRadius: 3,
  },
  emptyWrap: {
    paddingVertical: 40,
    alignItems: "center",
  },
  emptyCard: {
    backgroundColor: theme.colors.surfaceHero,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 26,
    alignItems: "center",
    gap: 10,
    marginTop: 12,
  },
  emptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: theme.colors.goldMuted,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    color: theme.colors.textPrimary,
    fontSize: 15.5,
    fontWeight: "700",
  },
  emptyDesc: {
    color: theme.colors.textSecondary,
    fontSize: 12.5,
    textAlign: "center",
    lineHeight: 18,
  },
  goBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginTop: 4,
  },
  goBtnText: {
    color: theme.colors.onAccent,
    fontSize: 13.5,
    fontWeight: "700",
  },
  reportCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 12,
  },
  gradeBox: {
    width: 52,
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    backgroundColor: theme.colors.bgElevated,
    alignItems: "center",
    justifyContent: "center",
  },
  gradeText: {
    fontSize: 21,
    fontWeight: "900",
    lineHeight: 23,
  },
  scoreSub: {
    color: theme.colors.textSecondary,
    fontSize: 10,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  reportMid: {
    flex: 1,
    gap: 4,
  },
  reportTitle: {
    color: theme.colors.textPrimary,
    fontSize: 14.5,
    fontWeight: "700",
  },
  reportSummary: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  reportMeta: {
    color: theme.colors.textTertiary,
    fontSize: 10.5,
    fontVariant: ["tabular-nums"],
  },
});
