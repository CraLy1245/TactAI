import { router, useFocusEffect, useNavigation } from "expo-router";
import {
  Camera,
  ChevronRight,
  Flame,
  Play,
  Plus,
  ShieldAlert,
} from "lucide-react-native";
import React, { useCallback, useLayoutEffect, useState } from "react";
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
import { useAppSettings } from "../../src/context/AppSettingsContext";
import { getDifficultyBadgeStyle, theme } from "../../src/theme";
import type { Scenario } from "../../src/types";

const FILTERS = ["全部", "地狱级", "高压", "进阶", "实战克隆", "自定义"];

export default function ScenariosScreen() {
  const navigation = useNavigation();
  const { apiBaseUrl, sellerProfile, showToast } = useAppSettings();
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [filter, setFilter] = useState("全部");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={() => router.push("/scenario-create")}
          style={styles.headerAddBtn}
          accessibilityLabel="新建自定义副本"
        >
          <Plus size={20} color={theme.colors.textPrimary} />
        </Pressable>
      ),
    });
  }, [navigation]);

  const loadScenarios = useCallback(async () => {
    try {
      setError(null);
      const data = await api.getScenarios(apiBaseUrl);
      setScenarios(data.scenarios);
    } catch (err) {
      setError(err instanceof Error ? err.message : "无法连接后端服务");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiBaseUrl]);

  useFocusEffect(
    useCallback(() => {
      loadScenarios();
    }, [loadScenarios])
  );

  const handleStart = async (scenario: Scenario) => {
    setStartingId(scenario.id);
    try {
      const { session } = await api.createSession(apiBaseUrl, {
        scenarioId: scenario.id,
        mode: "training",
        sellerProfile,
      });
      router.push(`/chat/${session.id}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "创建演练会话失败",
        "error"
      );
    } finally {
      setStartingId(null);
    }
  };

  const visibleScenarios =
    filter === "全部"
      ? scenarios
      : scenarios.filter((s) => s.difficulty.includes(filter));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadScenarios();
          }}
          tintColor={theme.colors.primary}
        />
      }
    >
      {/* Hero CTA: WeChat Screenshot Multimodal Import */}
      <Pressable
        style={({ pressed }) => [styles.heroCard, pressed && styles.pressed]}
        onPress={() => router.push("/screenshot-import")}
      >
        <View style={styles.heroTopRow}>
          <View style={styles.heroIconWrap}>
            <Camera size={22} color={theme.colors.gold} />
          </View>
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>微信截图辅助</Text>
          </View>
        </View>
        <Text style={styles.heroTitle}>导入微信截图</Text>
        <Text style={styles.heroDesc}>
          选 1 到 5 张微信聊天截图，分析对方真实意图，直接生成下一句回复，或还原对手进聊天室练习。
        </Text>
        <View style={styles.heroFooter}>
          <Text style={styles.heroCtaText}>选择截图</Text>
          <ChevronRight size={16} color={theme.colors.gold} />
        </View>
      </Pressable>

      {/* Filter pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {FILTERS.map((f) => {
          const active = filter === f;
          return (
            <Pressable
              key={f}
              style={[styles.filterPill, active && styles.filterPillActive]}
              onPress={() => setFilter(f)}
            >
              <Text
                style={[styles.filterText, active && styles.filterTextActive]}
              >
                {f}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>实战场景</Text>
        <Text style={styles.sectionCount}>{visibleScenarios.length} 个</Text>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={theme.colors.primary} />
          <Text style={styles.mutedText}>正在加载场景...</Text>
        </View>
      ) : error ? (
        <View style={styles.errorCard}>
          <ShieldAlert size={20} color={theme.colors.danger} />
          <Text style={styles.errorTitle}>后端连接失败</Text>
          <Text style={styles.errorDesc}>
            当前地址：{apiBaseUrl}（{error}）。请确认后端已启动，或到话术设置里修改 API 地址。
          </Text>
          <Pressable style={styles.retryBtn} onPress={loadScenarios}>
            <Text style={styles.retryText}>重新连接</Text>
          </Pressable>
        </View>
      ) : visibleScenarios.length === 0 ? (
        <View style={styles.centerBox}>
          <Text style={styles.mutedText}>该难度暂无副本，可点击右上角 + 新建</Text>
        </View>
      ) : (
        visibleScenarios.map((scenario) => {
          const diff = getDifficultyBadgeStyle(scenario.difficulty);
          const isStarting = startingId === scenario.id;

          return (
            <View key={scenario.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{scenario.opponentAvatar}</Text>
                </View>
                <View style={styles.cardMeta}>
                  <View style={styles.titleRow}>
                    <View
                      style={[
                        styles.diffBadge,
                        { backgroundColor: diff.bg, borderColor: diff.border },
                      ]}
                    >
                      {scenario.difficulty.includes("地狱") ? (
                        <Flame size={10} color={diff.text} />
                      ) : null}
                      <Text style={[styles.diffText, { color: diff.text }]}>
                        {scenario.difficulty}
                      </Text>
                    </View>
                    <Text style={styles.categoryText} numberOfLines={1}>
                      {scenario.category}
                    </Text>
                  </View>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {scenario.title}
                  </Text>
                  <Text style={styles.opponentLine} numberOfLines={1}>
                    {scenario.opponentName} · {scenario.opponentRole} ·{" "}
                    {scenario.opponentCompany}
                  </Text>
                </View>
              </View>

              <Text style={styles.cardDesc}>{scenario.description}</Text>

              <View style={styles.metricsRow}>
                <View style={styles.metricChip}>
                  <Text style={styles.metricLabel}>信任</Text>
                  <Text style={styles.metricVal}>{scenario.initialTrust}</Text>
                </View>
                <View style={styles.metricChip}>
                  <Text style={styles.metricLabel}>防备</Text>
                  <Text style={[styles.metricVal, { color: theme.colors.danger }]}>
                    {scenario.initialGuard}
                  </Text>
                </View>
                <View style={styles.metricChip}>
                  <Text style={styles.metricLabel}>让步</Text>
                  <Text style={styles.metricVal}>{scenario.initialConcession}</Text>
                </View>
                <View style={styles.metricChip}>
                  <Text style={styles.metricLabel}>紧迫</Text>
                  <Text style={styles.metricVal}>{scenario.initialUrgency}</Text>
                </View>
              </View>

              <Pressable
                style={({ pressed }) => [
                  styles.startBtn,
                  pressed && styles.pressed,
                  isStarting && { opacity: 0.7 },
                ]}
                disabled={isStarting}
                onPress={() => handleStart(scenario)}
              >
                {isStarting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Play size={14} color="#FFFFFF" fill="#FFFFFF" />
                    <Text style={styles.startBtnText}>开始实战</Text>
                  </>
                )}
              </Pressable>
            </View>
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
  headerAddBtn: {
    marginRight: 14,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.colors.surfaceRaised,
    alignItems: "center",
    justifyContent: "center",
  },
  heroCard: {
    backgroundColor: "#1D1A12",
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    padding: 16,
    gap: 8,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: theme.colors.goldMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: theme.colors.goldMuted,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  heroBadgeText: {
    color: theme.colors.gold,
    fontSize: 10,
    fontWeight: "700",
  },
  heroTitle: {
    color: theme.colors.textPrimary,
    fontSize: 18,
    fontWeight: "800",
  },
  heroDesc: {
    color: "#CFC5A7",
    fontSize: 12,
    lineHeight: 18,
  },
  heroFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 2,
    marginTop: 2,
  },
  heroCtaText: {
    color: theme.colors.gold,
    fontSize: 13,
    fontWeight: "700",
  },
  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterPill: {
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  filterPillActive: {
    backgroundColor: theme.colors.primaryMuted,
    borderColor: theme.colors.primary,
  },
  filterText: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  filterTextActive: {
    color: theme.colors.primary,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  sectionTitle: {
    color: theme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  sectionCount: {
    color: theme.colors.textTertiary,
    fontSize: 12,
  },
  centerBox: {
    paddingVertical: 40,
    alignItems: "center",
    gap: 8,
  },
  mutedText: {
    color: theme.colors.textSecondary,
    fontSize: 13,
  },
  errorCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.dangerBorder,
    padding: 18,
    alignItems: "center",
    gap: 8,
  },
  errorTitle: {
    color: theme.colors.danger,
    fontSize: 15,
    fontWeight: "700",
  },
  errorDesc: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    textAlign: "center",
    lineHeight: 18,
  },
  retryBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 18,
    paddingVertical: 8,
    marginTop: 4,
  },
  retryText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
    gap: 10,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#2C3531",
    borderWidth: 1,
    borderColor: "#3D4A44",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: theme.colors.primary,
    fontSize: 18,
    fontWeight: "800",
  },
  cardMeta: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  diffBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: 4,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  diffText: {
    fontSize: 10,
    fontWeight: "700",
  },
  categoryText: {
    color: theme.colors.textTertiary,
    fontSize: 11,
    flexShrink: 1,
  },
  cardTitle: {
    color: theme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  opponentLine: {
    color: theme.colors.textSecondary,
    fontSize: 11,
  },
  cardDesc: {
    color: "#BDBDBD",
    fontSize: 12,
    lineHeight: 18,
  },
  metricsRow: {
    flexDirection: "row",
    gap: 6,
  },
  metricChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: "#262626",
  },
  metricLabel: {
    color: theme.colors.textTertiary,
    fontSize: 10,
  },
  metricVal: {
    color: theme.colors.textPrimary,
    fontSize: 11,
    fontWeight: "700",
  },
  startBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.sm,
    paddingVertical: 10,
  },
  startBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.85,
  },
});
