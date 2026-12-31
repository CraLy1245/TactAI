import { router, useFocusEffect } from "expo-router";
import { ChevronRight, MessageSquarePlus, Plus } from "lucide-react-native";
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
import { SegmentedControl } from "../../src/components/SegmentedControl";
import { useAppSettings } from "../../src/context/AppSettingsContext";
import { getStageLabel, useAppTheme, useCompactLayout, useThemedStyles, type AppTheme } from "../../src/theme";
import type { SessionSummary } from "../../src/types";
import { formatShortTime } from "../../src/utils/native";

type ChatFilter = "all" | "active" | "completed";

export default function ChatsListScreen() {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { padX, isShort } = useCompactLayout();
  const { refreshStorageStats } = useAppSettings();

  const [filter, setFilter] = useState<ChatFilter>("all");
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const [data] = await Promise.all([
        api.getSessions(),
        refreshStorageStats(),
      ]);
      setSessions(data.sessions);
    } catch {
      // silent refresh fallback
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshStorageStats]);

  useFocusEffect(
    useCallback(() => {
      loadSessions();
    }, [loadSessions])
  );

  const activeCount = sessions.filter((s) => s.status === "active").length;
  const visible =
    filter === "all"
      ? sessions
      : sessions.filter((s) => s.status === filter);

  return (
    <View style={styles.screen}>
      {/* Single-Row Merged Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, 10) + (isShort ? 2 : 6),
            paddingHorizontal: padX,
          },
        ]}
      >
        <SegmentedControl<ChatFilter>
          size="sm"
          style={styles.flex}
          value={filter}
          onChange={setFilter}
          items={[
            { id: "all", label: "全部" },
            { id: "active", label: "进行中", badge: activeCount },
            { id: "completed", label: "已复盘" },
          ]}
        />
        <Pressable
          style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
          onPress={() => router.push("/scenario-builder")}
          accessibilityLabel="新建对话定制场景"
        >
          <Plus size={18} color={theme.colors.textPrimary} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: padX },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadSessions();
            }}
            tintColor={theme.colors.primary}
          />
        }
      >
        {loading ? (
          <View style={styles.emptyWrap}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : visible.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconWrap}>
              <MessageSquarePlus size={26} color={theme.colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>
              {sessions.length === 0 ? "暂无模拟谈判会话" : "当前筛选下暂无会话"}
            </Text>
            <Text style={styles.emptyDesc}>
              {sessions.length === 0
                ? "到实战大厅随机生成一局、对话定制场景，或导入微信截图开始练习。"
                : "切换上方筛选查看其他场次，或新建一场谈判练习。"}
            </Text>
            <Pressable
              style={styles.goBtn}
              onPress={() =>
                sessions.length === 0
                  ? router.push("/(tabs)")
                  : setFilter("all")
              }
            >
              <Text style={styles.goBtnText}>
                {sessions.length === 0 ? "去实战大厅开练" : "查看全部会话"}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.listCard}>
            {visible.map((s, idx) => {
              const completed = s.status === "completed";
              return (
                <Pressable
                  key={s.id}
                  style={({ pressed }) => [
                    styles.row,
                    idx < visible.length - 1 && styles.rowDivider,
                    pressed && { backgroundColor: theme.colors.surfaceRaised },
                  ]}
                  onPress={() => router.push(`/chat/${s.id}`)}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {s.scenario.opponentAvatar}
                    </Text>
                    {completed && s.review ? (
                      <View style={styles.scoreBadge}>
                        <Text style={styles.scoreBadgeText}>
                          {s.review.overallScore}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.mid}>
                    <View style={styles.topRow}>
                      <Text style={styles.name} numberOfLines={1}>
                        {s.scenario.opponentName} · {s.scenario.title}
                      </Text>
                      <Text style={styles.time}>
                        {formatShortTime(s.updatedAt)}
                      </Text>
                    </View>
                    <Text style={styles.preview} numberOfLines={1}>
                      {s.lastMessage?.content || "点击继续谈判演练"}
                    </Text>
                    <View style={styles.tagsRow}>
                      <View
                        style={[
                          styles.statusPill,
                          completed ? styles.pillDone : styles.pillActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusText,
                            {
                              color: completed
                                ? theme.colors.gold
                                : theme.colors.primary,
                            },
                          ]}
                        >
                          {completed ? "已复盘" : getStageLabel(s.stageStatus)}
                        </Text>
                      </View>
                      <Text style={styles.metaText}>
                        第 {s.turnCount} 轮 · {s.mode === "blind" ? "盲测" : "训练"}
                      </Text>
                      {completed && s.review ? (
                        <Pressable
                          style={styles.reportLinkPill}
                          hitSlop={6}
                          onPress={(e) => {
                            e.stopPropagation();
                            router.push(`/report/${s.id}`);
                          }}
                        >
                          <Text style={styles.reportLinkText}>看复盘</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                  <ChevronRight size={16} color={theme.colors.textTertiary} />
                </Pressable>
              );
            })}
          </View>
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
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flexGrow: 1,
    paddingBottom: 24,
  },
  listCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 13,
    paddingVertical: 12,
    gap: 11,
  },
  rowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 11,
    backgroundColor: theme.colors.primaryMuted,
    borderWidth: 1,
    borderColor: theme.colors.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  avatarText: {
    color: theme.colors.primary,
    fontSize: 17,
    fontWeight: "800",
  },
  scoreBadge: {
    position: "absolute",
    top: -5,
    right: -6,
    backgroundColor: theme.colors.gold,
    borderRadius: 10,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  scoreBadgeText: {
    color: theme.colors.onGold,
    fontSize: 9,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  mid: {
    flex: 1,
    gap: 4,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  name: {
    color: theme.colors.textPrimary,
    fontSize: 14.5,
    fontWeight: "700",
    flex: 1,
  },
  time: {
    color: theme.colors.textTertiary,
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
  preview: {
    color: theme.colors.textSecondary,
    fontSize: 12.5,
  },
  tagsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 1,
  },
  statusPill: {
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  pillActive: {
    backgroundColor: theme.colors.primaryMuted,
  },
  pillDone: {
    backgroundColor: theme.colors.goldMuted,
  },
  statusText: {
    fontSize: 10,
    fontWeight: "700",
  },
  metaText: {
    color: theme.colors.textTertiary,
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
  reportLinkPill: {
    marginLeft: "auto",
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  reportLinkText: {
    color: theme.colors.gold,
    fontSize: 10,
    fontWeight: "700",
  },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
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
    backgroundColor: theme.colors.primaryMuted,
    borderWidth: 1,
    borderColor: theme.colors.primaryBorder,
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
  pressed: {
    opacity: 0.82,
  },
});
