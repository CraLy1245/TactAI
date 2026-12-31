import { router, useFocusEffect } from "expo-router";
import {
  Camera,
  ChevronRight,
  Flame,
  MessageSquarePlus,
  Play,
  RefreshCw,
  ShieldAlert,
  Shuffle,
  SlidersHorizontal,
  Trash2,
} from "lucide-react-native";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../../src/api/client";
import { ConfirmModal } from "../../src/components/ConfirmModal";
import { SegmentedControl } from "../../src/components/SegmentedControl";
import { useAppSettings } from "../../src/context/AppSettingsContext";
import { isGeminiConfigured } from "../../src/engine/aiEngine";
import {
  getDifficultyBadgeStyle,
  useAppTheme,
  useCompactLayout,
  useThemedStyles,
  type AppTheme,
} from "../../src/theme";
import type { Scenario, ScenarioDraft } from "../../src/types";
import { triggerHaptic } from "../../src/utils/native";

type LobbyTab = "quick" | "saved";

const RANDOM_DIFFICULTIES = ["随机", "进阶", "高压", "地狱级"] as const;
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
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { padX, cardPad, gap, btnHeight, isShort } = useCompactLayout();
  const {
    aiConfig,
    sellerProfile,
    storageStats,
    refreshStorageStats,
    showToast,
  } = useAppSettings();

  const [subTab, setSubTab] = useState<LobbyTab>("quick");
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [sourceFilter, setSourceFilter] = useState("全部");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Random scenario generator state
  const [randomDiff, setRandomDiff] =
    useState<(typeof RANDOM_DIFFICULTIES)[number]>("随机");
  const [rolling, setRolling] = useState(false);
  const [rolledDraft, setRolledDraft] = useState<ScenarioDraft | null>(null);
  const [rolledHistory, setRolledHistory] = useState<string[]>([]);
  const [startingRolled, setStartingRolled] = useState(false);

  // Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState<Scenario | null>(null);

  const hasApiKey = isGeminiConfigured(aiConfig);

  const loadScenarios = useCallback(async () => {
    try {
      setError(null);
      const [data] = await Promise.all([
        api.getScenarios(),
        refreshStorageStats(),
      ]);
      setScenarios(data.scenarios);
    } catch (err) {
      setError(err instanceof Error ? err.message : "读取本地场景失败");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshStorageStats]);

  useFocusEffect(
    useCallback(() => {
      loadScenarios();
    }, [loadScenarios])
  );

  const handleRollRandom = async () => {
    if (rolling) return;
    setRolling(true);
    try {
      const res = await api.generateRandomScenario({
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
      const { scenario } = await api.createScenario({
        title: rolledDraft.title,
        difficulty: rolledDraft.difficulty,
        category: rolledDraft.category,
        description: rolledDraft.description,
        opponentName: rolledDraft.opponentName,
        opponentRole: rolledDraft.opponentRole,
        opponentCompany: rolledDraft.opponentCompany,
        opponentAvatar: rolledDraft.opponentAvatar,
        persona: rolledDraft.persona,
        dealContext: rolledDraft.dealContext,
        hiddenTraps: rolledDraft.hiddenTraps,
        keyQuestions: rolledDraft.keyQuestions,
        openingMessages: rolledDraft.openingMessages,
        openingIntents: rolledDraft.openingIntents,
        initialTrust: rolledDraft.initialTrust,
        initialGuard: rolledDraft.initialGuard,
        initialConcession: rolledDraft.initialConcession,
        initialUrgency: rolledDraft.initialUrgency,
        source: "random",
      });
      const { session } = await api.createSession({
        scenarioId: scenario.id,
        mode: "training",
        sellerProfile,
      });
      await refreshStorageStats();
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
      const { session } = await api.createSession({
        scenarioId: scenario.id,
        mode: "training",
        sellerProfile,
      });
      await refreshStorageStats();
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
      await api.deleteScenario(deleteTarget.id);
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
    ? getDifficultyBadgeStyle(rolledDraft.difficulty, theme)
    : null;

  return (
    <View style={styles.screen}>
      {/* Single-Row Numa-style Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, 10) + (isShort ? 2 : 6),
            paddingHorizontal: padX,
          },
        ]}
      >
        <View style={styles.brandCol}>
          <View style={styles.brandRow}>
            <Text style={styles.brandTitle}>TactAI</Text>
            <View
              style={[
                styles.brandDot,
                {
                  backgroundColor: hasApiKey
                    ? theme.colors.primary
                    : theme.colors.gold,
                },
              ]}
            />
          </View>
          <Text style={styles.brandSub} numberOfLines={1}>
            {hasApiKey
              ? `在线 Gemini · 已保存 ${scenarios.length} 场景`
              : aiConfig.allowDemoFallback
                ? "本地演示模式 · 点右侧配密钥"
                : "未填密钥 · 请前往模型页配置"}
          </Text>
        </View>

        <Pressable
          style={({ pressed }) => [styles.modePill, pressed && styles.pressed]}
          onPress={() =>
            router.push({
              pathname: "/(tabs)/playbook",
              params: { tab: "ai" },
            })
          }
          accessibilityLabel="打开模型与密钥设置"
        >
          <View
            style={[
              styles.modePillDot,
              {
                backgroundColor: hasApiKey
                  ? theme.colors.primary
                  : theme.colors.gold,
              },
            ]}
          />
          <Text style={styles.modePillText}>
            {hasApiKey ? "Gemini" : "演示"}
          </Text>
          <SlidersHorizontal size={13} color={theme.colors.textSecondary} />
        </Pressable>
      </View>

      {/* Segmented Feature Switcher */}
      <View style={{ paddingHorizontal: padX, paddingBottom: 8 }}>
        <SegmentedControl<LobbyTab>
          value={subTab}
          onChange={setSubTab}
          items={[
            { id: "quick", label: "快速开局" },
            { id: "saved", label: "我的场景", badge: scenarios.length },
          ]}
        />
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
              loadScenarios();
            }}
            tintColor={theme.colors.primary}
          />
        }
      >
        {subTab === "quick" ? (
          <>
            {/* 1x4 Compact KPI Strip (modeled on Numa TrainView) */}
            <View style={styles.kpiStrip}>
              <View style={styles.kpiCell}>
                <Text style={styles.kpiLabel}>场景数</Text>
                <Text style={styles.kpiVal}>{storageStats.scenarios}</Text>
              </View>
              <View style={styles.kpiDivider} />
              <View style={styles.kpiCell}>
                <Text style={styles.kpiLabel}>实战场次</Text>
                <Text style={styles.kpiVal}>{storageStats.sessions}</Text>
              </View>
              <View style={styles.kpiDivider} />
              <View style={styles.kpiCell}>
                <Text style={styles.kpiLabel}>已完成复盘</Text>
                <Text style={[styles.kpiVal, { color: theme.colors.primary }]}>
                  {storageStats.reports}
                </Text>
              </View>
              <View style={styles.kpiDivider} />
              <View style={styles.kpiCell}>
                <Text style={styles.kpiLabel}>话术收藏</Text>
                <Text style={[styles.kpiVal, { color: theme.colors.gold }]}>
                  {storageStats.playbook}
                </Text>
              </View>
            </View>

            {/* Hero Random Scenario Generator Card */}
            <View style={[styles.heroCard, { padding: cardPad, gap: isShort ? 8 : 11 }]}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroIconWrap}>
                  <Shuffle size={18} color={theme.colors.primary} />
                </View>
                <View style={styles.heroTopText}>
                  <Text style={styles.heroTitle}>随机场景开练</Text>
                  <Text style={styles.heroSub}>
                    每次随机生成地区、品类、底牌与谈判冲突
                  </Text>
                </View>
              </View>

              <SegmentedControl
                size="sm"
                value={randomDiff}
                onChange={setRandomDiff}
                items={RANDOM_DIFFICULTIES.map((d) => ({ id: d, label: d }))}
              />

              {!rolledDraft ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    { height: btnHeight },
                    pressed && styles.pressed,
                    rolling && { opacity: 0.7 },
                  ]}
                  disabled={rolling}
                  onPress={handleRollRandom}
                >
                  {rolling ? (
                    <ActivityIndicator size="small" color={theme.colors.onAccent} />
                  ) : (
                    <>
                      <Shuffle size={15} color={theme.colors.onAccent} />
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
                  <Text style={styles.cardDesc} numberOfLines={3}>
                    {rolledDraft.description}
                  </Text>

                  <View style={styles.rolledActions}>
                    <Pressable
                      style={({ pressed }) => [
                        styles.rerollBtn,
                        pressed && styles.pressed,
                        rolling && { opacity: 0.7 },
                      ]}
                      disabled={rolling}
                      onPress={handleRollRandom}
                    >
                      {rolling ? (
                        <ActivityIndicator
                          size="small"
                          color={theme.colors.textPrimary}
                        />
                      ) : (
                        <>
                          <RefreshCw size={13} color={theme.colors.textPrimary} />
                          <Text style={styles.rerollText}>换一个</Text>
                        </>
                      )}
                    </Pressable>
                    <Pressable
                      style={({ pressed }) => [
                        styles.startRolledBtn,
                        pressed && styles.pressed,
                        startingRolled && { opacity: 0.7 },
                      ]}
                      disabled={startingRolled}
                      onPress={handleStartRolled}
                    >
                      {startingRolled ? (
                        <ActivityIndicator size="small" color={theme.colors.onAccent} />
                      ) : (
                        <>
                          <Play size={14} color={theme.colors.onAccent} fill={theme.colors.onAccent} />
                          <Text style={styles.primaryBtnText}>开始实战</Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>

            {/* 2-Column Compact Action Grid */}
            <View style={styles.actionGrid}>
              <Pressable
                style={({ pressed }) => [
                  styles.gridCard,
                  { padding: cardPad },
                  pressed && styles.pressed,
                ]}
                onPress={() => router.push("/scenario-builder")}
              >
                <View style={styles.gridTop}>
                  <View style={styles.blueIconWrap}>
                    <MessageSquarePlus size={18} color={theme.colors.info} />
                  </View>
                  <ChevronRight size={16} color={theme.colors.textTertiary} />
                </View>
                <Text style={styles.gridTitle}>对话定制</Text>
                <Text style={styles.gridSub} numberOfLines={2}>
                  聊一两句说明产品与冲突，生成专属对手
                </Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.gridCard,
                  { padding: cardPad },
                  pressed && styles.pressed,
                ]}
                onPress={() => router.push("/screenshot-import")}
              >
                <View style={styles.gridTop}>
                  <View style={styles.goldIconWrap}>
                    <Camera size={18} color={theme.colors.gold} />
                  </View>
                  <ChevronRight size={16} color={theme.colors.textTertiary} />
                </View>
                <Text style={styles.gridTitle}>微信截图</Text>
                <Text style={styles.gridSub} numberOfLines={2}>
                  导入聊天截图分析意图或还原真实对手
                </Text>
              </Pressable>
            </View>

            {/* Compact Recent Saved Preview Link */}
            {scenarios.length > 0 ? (
              <Pressable
                style={({ pressed }) => [
                  styles.recentStrip,
                  pressed && styles.pressed,
                ]}
                onPress={() => setSubTab("saved")}
              >
                <View style={styles.recentLeft}>
                  <Text style={styles.recentLabel}>最近保存</Text>
                  <Text style={styles.recentTitle} numberOfLines={1}>
                    {scenarios[0].title}
                  </Text>
                </View>
                <View style={styles.recentRight}>
                  <Text style={styles.recentLink}>全部 {scenarios.length}</Text>
                  <ChevronRight size={14} color={theme.colors.primary} />
                </View>
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            <View style={styles.savedToolbar}>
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
                      style={[
                        styles.filterPill,
                        active && styles.filterPillActive,
                      ]}
                      onPress={() => setSourceFilter(f.key)}
                    >
                      <Text
                        style={[
                          styles.filterText,
                          active && styles.filterTextActive,
                        ]}
                      >
                        {f.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {loading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator color={theme.colors.primary} />
                <Text style={styles.mutedText}>正在加载场景...</Text>
              </View>
            ) : error ? (
              <View style={styles.errorCard}>
                <ShieldAlert size={20} color={theme.colors.danger} />
                <Text style={styles.errorTitle}>读取本地场景失败</Text>
                <Text style={styles.errorDesc}>{error}。请点击重试。</Text>
                <Pressable style={styles.retryBtn} onPress={loadScenarios}>
                  <Text style={styles.retryText}>重试</Text>
                </Pressable>
              </View>
            ) : visibleScenarios.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>暂无匹配的场景</Text>
                <Text style={styles.emptyDesc}>
                  去快速开局随机生成一局，或通过对话定制和微信截图保存场景。
                </Text>
                <Pressable
                  style={styles.emptyBtn}
                  onPress={() => setSubTab("quick")}
                >
                  <Text style={styles.emptyBtnText}>前往快速开局</Text>
                </Pressable>
              </View>
            ) : (
              visibleScenarios.map((scenario) => {
                const diff = getDifficultyBadgeStyle(scenario.difficulty, theme);
                const isStarting = startingId === scenario.id;

                return (
                  <View
                    key={scenario.id}
                    style={[styles.card, { padding: cardPad }]}
                  >
                    <View style={styles.cardHeader}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {scenario.opponentAvatar}
                        </Text>
                      </View>
                      <View style={styles.cardMeta}>
                        <View style={styles.titleRow}>
                          <View
                            style={[
                              styles.diffBadge,
                              {
                                backgroundColor: diff.bg,
                                borderColor: diff.border,
                              },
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
                        hitSlop={10}
                        accessibilityLabel="删除场景"
                      >
                        <Trash2 size={16} color={theme.colors.textTertiary} />
                      </Pressable>
                    </View>

                    <Text style={styles.cardDesc} numberOfLines={3}>
                      {scenario.description}
                    </Text>

                    <View style={styles.metricsRow}>
                      <View style={styles.metricChip}>
                        <Text style={styles.metricLabel}>信任</Text>
                        <Text style={styles.metricVal}>
                          {scenario.initialTrust}
                        </Text>
                      </View>
                      <View style={styles.metricChip}>
                        <Text style={styles.metricLabel}>防备</Text>
                        <Text
                          style={[
                            styles.metricVal,
                            { color: theme.colors.danger },
                          ]}
                        >
                          {scenario.initialGuard}
                        </Text>
                      </View>
                      <View style={styles.metricChip}>
                        <Text style={styles.metricLabel}>让步</Text>
                        <Text style={styles.metricVal}>
                          {scenario.initialConcession}
                        </Text>
                      </View>
                      <View style={styles.metricChip}>
                        <Text style={styles.metricLabel}>紧迫</Text>
                        <Text style={styles.metricVal}>
                          {scenario.initialUrgency}
                        </Text>
                      </View>
                    </View>

                    <Pressable
                      style={({ pressed }) => [
                        styles.startBtn,
                        { height: Math.max(38, btnHeight - 2) },
                        pressed && styles.pressed,
                        isStarting && { opacity: 0.7 },
                      ]}
                      disabled={isStarting}
                      onPress={() => handleStartSaved(scenario)}
                    >
                      {isStarting ? (
                        <ActivityIndicator size="small" color={theme.colors.onAccent} />
                      ) : (
                        <>
                          <Play size={14} color={theme.colors.onAccent} fill={theme.colors.onAccent} />
                          <Text style={styles.primaryBtnText}>开始实战</Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      <ConfirmModal
        visible={Boolean(deleteTarget)}
        title="删除场景"
        message={`确定要删除 ${deleteTarget?.title || ""} 吗？相关练习记录也会一并删除。`}
        confirmText="删除"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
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
    justifyContent: "space-between",
    paddingBottom: 10,
    gap: 12,
  },
  brandCol: {
    flex: 1,
    gap: 2,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  brandTitle: {
    color: theme.colors.textPrimary,
    fontSize: 21,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  brandSub: {
    color: theme.colors.textSecondary,
    fontSize: 12,
  },
  modePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: 10,
    height: 34,
  },
  modePillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  modePillText: {
    color: theme.colors.textPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  content: {
    paddingBottom: 24,
  },
  kpiStrip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: 10,
  },
  kpiCell: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  kpiDivider: {
    width: 1,
    height: 24,
    backgroundColor: theme.colors.border,
  },
  kpiLabel: {
    color: theme.colors.textTertiary,
    fontSize: 10,
    fontWeight: "500",
  },
  kpiVal: {
    color: theme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  heroCard: {
    backgroundColor: theme.colors.surfaceHero,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  heroIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: theme.colors.primaryMuted,
    borderWidth: 1,
    borderColor: theme.colors.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  heroTopText: {
    flex: 1,
    gap: 2,
  },
  heroTitle: {
    color: theme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  heroSub: {
    color: theme.colors.textSecondary,
    fontSize: 12,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
  },
  primaryBtnText: {
    color: theme.colors.onAccent,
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
    borderRadius: theme.radius.md,
    paddingHorizontal: 14,
    height: 40,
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
    borderRadius: theme.radius.md,
    height: 40,
  },
  actionGrid: {
    flexDirection: "row",
    gap: 10,
  },
  gridCard: {
    flex: 1,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 6,
  },
  gridTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  blueIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: theme.colors.infoMuted,
    borderWidth: 1,
    borderColor: theme.colors.infoBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  goldIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: theme.colors.goldMuted,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  gridTitle: {
    color: theme.colors.textPrimary,
    fontSize: 14.5,
    fontWeight: "700",
  },
  gridSub: {
    color: theme.colors.textSecondary,
    fontSize: 11.5,
    lineHeight: 16,
  },
  recentStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 10,
  },
  recentLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  recentLabel: {
    color: theme.colors.textTertiary,
    fontSize: 11,
    fontWeight: "600",
  },
  recentTitle: {
    flex: 1,
    color: theme.colors.textPrimary,
    fontSize: 13,
    fontWeight: "600",
  },
  recentRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  recentLink: {
    color: theme.colors.primary,
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  savedToolbar: {
    marginBottom: 2,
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
    paddingVertical: 36,
    alignItems: "center",
    gap: 8,
  },
  mutedText: {
    color: theme.colors.textSecondary,
    fontSize: 13,
  },
  emptyCard: {
    backgroundColor: theme.colors.surfaceHero,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 24,
    alignItems: "center",
    gap: 8,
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
  emptyBtn: {
    marginTop: 4,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  emptyBtnText: {
    color: theme.colors.onAccent,
    fontSize: 13,
    fontWeight: "700",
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
    borderRadius: theme.radius.md,
    paddingHorizontal: 18,
    paddingVertical: 8,
    marginTop: 4,
  },
  retryText: {
    color: theme.colors.onAccent,
    fontSize: 13,
    fontWeight: "700",
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 10,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 11,
    backgroundColor: theme.colors.primaryMuted,
    borderWidth: 1,
    borderColor: theme.colors.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: theme.colors.primary,
    fontSize: 17,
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
    borderRadius: 5,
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
    borderRadius: 5,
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
    fontSize: 15,
    fontWeight: "700",
  },
  opponentLine: {
    color: theme.colors.textSecondary,
    fontSize: 11,
  },
  cardDesc: {
    color: theme.colors.textBody,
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
    borderColor: theme.colors.border,
  },
  metricLabel: {
    color: theme.colors.textTertiary,
    fontSize: 10,
  },
  metricVal: {
    color: theme.colors.textPrimary,
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  startBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
  },
  pressed: {
    opacity: 0.84,
  },
});
