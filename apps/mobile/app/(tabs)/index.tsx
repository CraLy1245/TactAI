import { router, useFocusEffect, useNavigation } from "expo-router";
import {
  Camera,
  ChevronRight,
  Flame,
  MessageSquarePlus,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  Shuffle,
  Trash2,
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
import { ConfirmModal } from "../../src/components/ConfirmModal";
import { useAppSettings } from "../../src/context/AppSettingsContext";
import { getDifficultyBadgeStyle, theme } from "../../src/theme";
import type { Scenario, ScenarioDraft } from "../../src/types";
import { triggerHaptic } from "../../src/utils/native";

const RANDOM_DIFFICULTIES = ["随机", "进阶", "高压", "地狱级"];
const SOURCE_FILTERS = [
  { key: "全部", label: "全部" },
  { key: "random", label: "随机" },
  { key: "chat_custom", label: "对话定制" },
  { key: "screenshot", label: "截图还原" },
];

function getSourceLabel(source: string): string {
  if (source === "random") return "随机";
  if (source === "chat_custom" || source === "custom") return "对话定制";
  if (source === "screenshot") return "截图还原";
  return "自定义";
}

export default function ScenariosScreen() {
  const navigation = useNavigation();
  const { apiBaseUrl, sellerProfile, showToast } = useAppSettings();

  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [sourceFilter, setSourceFilter] = useState("全部");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Random scenario generator state
  const [randomDiff, setRandomDiff] = useState("随机");
  const [rolling, setRolling] = useState(false);
  const [rolledDraft, setRolledDraft] = useState<ScenarioDraft | null>(null);
  const [rolledHistory, setRolledHistory] = useState<string[]>([]);
  const [startingRolled, setStartingRolled] = useState(false);

  // Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState<Scenario | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={() => router.push("/scenario-builder")}
          style={styles.headerAddBtn}
          accessibilityLabel="对话定制场景"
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

  const handleRollRandom = async () => {
    if (rolling) return;
    setRolling(true);
    try {
      const res = await api.generateRandomScenario(apiBaseUrl, {
        difficulty: randomDiff,
        excludeTitles: rolledHistory.slice(-12),
        sellerProfile,
        autoSave: false,
      });
      setRolledDraft(res.draft);
      setRolledHistory((prev) =>
        prev.includes(res.draft.title) ? prev : [...prev, res.draft.title]
      );
      triggerHaptic("light");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "生成随机场景失败", "error");
    } finally {
      setRolling(false);
    }
  };

  const handleStartRolled = async () => {
    if (!rolledDraft || startingRolled) return;
    setStartingRolled(true);
    try {
      const { scenario } = await api.createScenario(apiBaseUrl, {
        title: rolledDraft.title,
        difficulty: rolledDraft.difficulty,
        category: rolledDraft.category,
        description: rolledDraft.description,
        opponentName: rolledDraft.opponentName,
        opponentRole: rolledDraft.opponentRole,
        opponentCompany: rolledDraft.opponentCompany,
        persona: rolledDraft.persona,
        dealContext: rolledDraft.dealContext,
        hiddenTraps: rolledDraft.hiddenTraps,
        keyQuestions: rolledDraft.keyQuestions,
        openingMessages: rolledDraft.openingMessages,
        initialTrust: rolledDraft.initialTrust,
        initialGuard: rolledDraft.initialGuard,
        initialConcession: rolledDraft.initialConcession,
        initialUrgency: rolledDraft.initialUrgency,
        source: "random",
      });
      const { session } = await api.createSession(apiBaseUrl, {
        scenarioId: scenario.id,
        mode: "training",
        sellerProfile,
      });
      router.push(`/chat/${session.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "创建会话失败", "error");
    } finally {
      setStartingRolled(false);
    }
  };

  const handleStartSaved = async (scenario: Scenario) => {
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
        err instanceof Error ? err.message : "创建会话失败",
        "error"
      );
    } finally {
      setStartingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteScenario(apiBaseUrl, deleteTarget.id);
      setDeleteTarget(null);
      showToast("已删除场景");
      await loadScenarios();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "删除失败", "error");
    }
  };

  const visibleScenarios =
    sourceFilter === "全部"
      ? scenarios
      : scenarios.filter((s) =>
          sourceFilter === "chat_custom"
            ? s.source === "chat_custom" || s.source === "custom"
            : s.source === sourceFilter
        );

  const rolledDiffStyle = rolledDraft
    ? getDifficultyBadgeStyle(rolledDraft.difficulty)
    : null;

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
      {/* Card 1: Random Scenario Generator */}
      <View style={styles.randomCard}>
        <View style={styles.cardTopRow}>
          <View style={styles.randomIconWrap}>
            <Shuffle size={20} color={theme.colors.primary} />
          </View>
          <View style={styles.cardTopText}>
            <Text style={styles.randomTitle}>随机场景</Text>
            <Text style={styles.randomSub}>
              不固定剧本，每次随机生成工厂地区、品类和谈判矛盾
            </Text>
          </View>
        </View>

        <View style={styles.diffChipRow}>
          {RANDOM_DIFFICULTIES.map((d) => {
            const active = randomDiff === d;
            return (
              <Pressable
                key={d}
                style={[styles.diffChip, active && styles.diffChipActive]}
                onPress={() => setRandomDiff(d)}
              >
                <Text
                  style={[
                    styles.diffChipText,
                    active && styles.diffChipTextActive,
                  ]}
                >
                  {d}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {!rolledDraft ? (
          <Pressable
            style={[styles.primaryBtn, rolling && { opacity: 0.7 }]}
            disabled={rolling}
            onPress={handleRollRandom}
          >
            {rolling ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Shuffle size={14} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>随机生成场景</Text>
              </>
            )}
          </Pressable>
        ) : rolledDiffStyle ? (
          <View style={styles.rolledBox}>
            <View style={styles.titleRow}>
              <View
                style={[
                  styles.diffBadge,
                  {
                    backgroundColor: rolledDiffStyle.bg,
                    borderColor: rolledDiffStyle.border,
                  },
                ]}
              >
                {rolledDraft.difficulty.includes("地狱") ? (
                  <Flame size={10} color={rolledDiffStyle.text} />
                ) : null}
                <Text
                  style={[styles.diffText, { color: rolledDiffStyle.text }]}
                >
                  {rolledDraft.difficulty}
                </Text>
              </View>
              <Text style={styles.categoryText} numberOfLines={1}>
                {rolledDraft.category}
              </Text>
            </View>
            <Text style={styles.rolledTitle}>{rolledDraft.title}</Text>
            <Text style={styles.opponentLine}>
              {rolledDraft.opponentName}，{rolledDraft.opponentRole}，
              {rolledDraft.opponentCompany}
            </Text>
            <Text style={styles.cardDesc}>{rolledDraft.description}</Text>

            <View style={styles.rolledActions}>
              <Pressable
                style={[styles.rerollBtn, rolling && { opacity: 0.7 }]}
                disabled={rolling}
                onPress={handleRollRandom}
              >
                {rolling ? (
                  <ActivityIndicator size="small" color={theme.colors.textPrimary} />
                ) : (
                  <>
                    <RefreshCw size={13} color={theme.colors.textPrimary} />
                    <Text style={styles.rerollText}>换一个</Text>
                  </>
                )}
              </Pressable>
              <Pressable
                style={[styles.startRolledBtn, startingRolled && { opacity: 0.7 }]}
                disabled={startingRolled}
                onPress={handleStartRolled}
              >
                {startingRolled ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Play size={14} color="#FFFFFF" fill="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>开始实战</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>

      {/* Card 2: Conversational Scenario Builder */}
      <Pressable
        style={({ pressed }) => [styles.builderCard, pressed && styles.pressed]}
        onPress={() => router.push("/scenario-builder")}
      >
        <View style={styles.builderIconWrap}>
          <MessageSquarePlus size={20} color={theme.colors.info} />
        </View>
        <View style={styles.builderMid}>
          <Text style={styles.builderTitle}>对话定制场景</Text>
          <Text style={styles.builderDesc}>
            聊一两句说明产品、报价、起订量和对方难缠的点，自动搭出专属对手
          </Text>
        </View>
        <ChevronRight size={18} color={theme.colors.textSecondary} />
      </Pressable>

      {/* Card 3: WeChat Screenshot Import */}
      <Pressable
        style={({ pressed }) => [styles.heroCard, pressed && styles.pressed]}
        onPress={() => router.push("/screenshot-import")}
      >
        <View style={styles.heroIconWrap}>
          <Camera size={20} color={theme.colors.gold} />
        </View>
        <View style={styles.builderMid}>
          <Text style={styles.builderTitle}>导入微信截图</Text>
          <Text style={styles.heroDesc}>
            选 1 到 5 张聊天截图，给出下一句回复或还原真实对手继续练
          </Text>
        </View>
        <ChevronRight size={18} color={theme.colors.gold} />
      </Pressable>

      {/* Saved user scenarios section */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>我的场景</Text>
        <Text style={styles.sectionCount}>{visibleScenarios.length} 个</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {SOURCE_FILTERS.map((f) => {
          const active = sourceFilter === f.key;
          return (
            <Pressable
              key={f.key}
              style={[styles.filterPill, active && styles.filterPillActive]}
              onPress={() => setSourceFilter(f.key)}
            >
              <Text
                style={[styles.filterText, active && styles.filterTextActive]}
              >
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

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
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>还没有保存的场景</Text>
          <Text style={styles.emptyDesc}>
            可以从上方随机生成一局，或通过对话定制你的真实谈判场景。
          </Text>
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
                    <View style={styles.sourceBadge}>
                      <Text style={styles.sourceText}>
                        {getSourceLabel(scenario.source)}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {scenario.title}
                  </Text>
                  <Text style={styles.opponentLine} numberOfLines={1}>
                    {scenario.opponentName}，{scenario.opponentRole}，
                    {scenario.opponentCompany}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setDeleteTarget(scenario)}
                  hitSlop={8}
                  accessibilityLabel="删除场景"
                >
                  <Trash2 size={16} color={theme.colors.textTertiary} />
                </Pressable>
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
                onPress={() => handleStartSaved(scenario)}
              >
                {isStarting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Play size={14} color="#FFFFFF" fill="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>开始实战</Text>
                  </>
                )}
              </Pressable>
            </View>
          );
        })
      )}

      <ConfirmModal
        visible={Boolean(deleteTarget)}
        title="删除场景"
        message={`确定要删除 ${deleteTarget?.title || ""} 吗？相关练习记录也会一并删除。`}
        confirmText="删除"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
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
    gap: 12,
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
  randomCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: "rgba(7, 193, 96, 0.35)",
    padding: 14,
    gap: 10,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  randomIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: theme.colors.primaryMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTopText: {
    flex: 1,
    gap: 2,
  },
  randomTitle: {
    color: theme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "800",
  },
  randomSub: {
    color: theme.colors.textSecondary,
    fontSize: 12,
  },
  diffChipRow: {
    flexDirection: "row",
    gap: 8,
  },
  diffChip: {
    flex: 1,
    alignItems: "center",
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: 6,
  },
  diffChipActive: {
    backgroundColor: theme.colors.primaryMuted,
    borderColor: theme.colors.primary,
  },
  diffChipText: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  diffChipTextActive: {
    color: theme.colors.primary,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.sm,
    paddingVertical: 11,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  rolledBox: {
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    padding: 12,
    gap: 6,
  },
  rolledTitle: {
    color: theme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "800",
  },
  rolledActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  rerollBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: theme.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rerollText: {
    color: theme.colors.textPrimary,
    fontSize: 13,
    fontWeight: "600",
  },
  startRolledBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.sm,
    paddingVertical: 10,
  },
  builderCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#141A22",
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: "rgba(76, 154, 255, 0.35)",
    padding: 14,
  },
  builderIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: theme.colors.infoMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  builderMid: {
    flex: 1,
    gap: 3,
  },
  builderTitle: {
    color: theme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  builderDesc: {
    color: "#B4C6DA",
    fontSize: 12,
    lineHeight: 17,
  },
  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#1D1A12",
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    padding: 14,
  },
  heroIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: theme.colors.goldMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  heroDesc: {
    color: "#CFC5A7",
    fontSize: 12,
    lineHeight: 17,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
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
  centerBox: {
    paddingVertical: 30,
    alignItems: "center",
    gap: 8,
  },
  mutedText: {
    color: theme.colors.textSecondary,
    fontSize: 13,
  },
  emptyCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 20,
    alignItems: "center",
    gap: 6,
  },
  emptyTitle: {
    color: theme.colors.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  emptyDesc: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    textAlign: "center",
    lineHeight: 18,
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
  sourceBadge: {
    backgroundColor: theme.colors.surfaceRaised,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  sourceText: {
    color: theme.colors.textSecondary,
    fontSize: 10,
    fontWeight: "600",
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
  pressed: {
    opacity: 0.85,
  },
});
