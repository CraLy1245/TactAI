import { router, useFocusEffect } from "expo-router";
import { ChevronRight, MessageSquarePlus } from "lucide-react-native";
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
import { useAppSettings } from "../../src/context/AppSettingsContext";
import { getStageLabel, theme } from "../../src/theme";
import type { SessionSummary } from "../../src/types";
import { formatShortTime } from "../../src/utils/native";

export default function ChatsListScreen() {
  const { apiBaseUrl } = useAppSettings();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const data = await api.getSessions(apiBaseUrl);
      setSessions(data.sessions);
    } catch {
      // silent refresh fallback
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiBaseUrl]);

  useFocusEffect(
    useCallback(() => {
      loadSessions();
    }, [loadSessions])
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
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
      ) : sessions.length === 0 ? (
        <View style={styles.emptyWrap}>
          <MessageSquarePlus size={40} color={theme.colors.textTertiary} />
          <Text style={styles.emptyTitle}>暂无模拟谈判会话</Text>
          <Text style={styles.emptyDesc}>
            到实战大厅随机生成一局、对话定制场景，或导入微信截图开始练习。
          </Text>
          <Pressable
            style={styles.goBtn}
            onPress={() => router.push("/(tabs)")}
          >
            <Text style={styles.goBtnText}>去实战大厅开练</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.list}>
          {sessions.map((s, idx) => {
            const completed = s.status === "completed";
            return (
              <Pressable
                key={s.id}
                style={({ pressed }) => [
                  styles.row,
                  idx < sessions.length - 1 && styles.rowDivider,
                  pressed && { backgroundColor: "#1D1D1D" },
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
                  </View>
                </View>
                <ChevronRight size={16} color={theme.colors.textTertiary} />
              </Pressable>
            );
          })}
        </View>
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
    flexGrow: 1,
    paddingBottom: 24,
  },
  list: {
    backgroundColor: theme.colors.chrome,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  rowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: "#2C3531",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  avatarText: {
    color: theme.colors.primary,
    fontSize: 19,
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
    color: "#111111",
    fontSize: 9,
    fontWeight: "800",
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
    fontSize: 15,
    fontWeight: "700",
    flex: 1,
  },
  time: {
    color: theme.colors.textTertiary,
    fontSize: 11,
  },
  preview: {
    color: theme.colors.textSecondary,
    fontSize: 13,
  },
  tagsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 1,
  },
  statusPill: {
    borderRadius: 4,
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
  },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 10,
  },
  emptyTitle: {
    color: theme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  emptyDesc: {
    color: theme.colors.textSecondary,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  goBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginTop: 6,
  },
  goBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
