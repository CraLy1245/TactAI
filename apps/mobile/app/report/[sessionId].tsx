import { router, useLocalSearchParams } from "expo-router";
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  Copy,
  MessageSquareQuote,
  RotateCcw,
} from "lucide-react-native";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "../../src/api/client";
import { RadarChart } from "../../src/components/RadarChart";
import { SegmentedControl } from "../../src/components/SegmentedControl";
import { useAppSettings } from "../../src/context/AppSettingsContext";
import { getMessageIntentDecode } from "../../src/engine/intentDecoder";
import { useAppTheme, useCompactLayout, useThemedStyles, type AppTheme } from "../../src/theme";
import type { ReviewMoment, SessionDetail } from "../../src/types";
import { copyText, triggerHaptic } from "../../src/utils/native";

type ReportDetailTab = "overview" | "moments" | "timeline";

export default function ReportDetailScreen() {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { padX, cardPad, gap } = useCompactLayout();
  const { sellerProfile, refreshStorageStats, showToast } = useAppSettings();
  const [subTab, setSubTab] = useState<ReportDetailTab>("overview");
  const [session, setSession] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savedKeys, setSavedKeys] = useState<Record<string, boolean>>({});
  const [restarting, setRestarting] = useState(false);

  useEffect(() => {
    (async () => {
      if (!sessionId) return;
      try {
        const data = await api.getSession(sessionId);
        if (!data.session.review) {
          const rev = await api.generateReview(sessionId);
          setSession({ ...data.session, review: rev.review });
          refreshStorageStats();
        } else {
          setSession(data.session);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : "加载复盘失败", "error");
      } finally {
        setLoading(false);
      }
    })();
  }, [sessionId, refreshStorageStats, showToast]);

  const handleSaveToPlaybook = async (moment: ReviewMoment, key: string) => {
    if (savedKeys[key] || savingKey) return;
    setSavingKey(key);
    try {
      await api.createPlaybookItem({
        tag: moment.suggestedTag || "拉回追问",
        title: `复盘参考 - ${moment.suggestedTag || "实战话术"}`,
        content: moment.expertRewrite,
        scenarioNote: session?.scenario.title || "战后复盘收藏",
        source: "review",
      });
      setSavedKeys((prev) => ({ ...prev, [key]: true }));
      refreshStorageStats();
      triggerHaptic("success");
      showToast("已保存到话术库");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "收藏失败", "error");
    } finally {
      setSavingKey(null);
    }
  };

  const handleRestart = async () => {
    if (!session || restarting) return;
    setRestarting(true);
    try {
      const { session: next } = await api.createSession({
        scenarioId: session.scenarioId,
        mode: "blind",
        sellerProfile,
      });
      await refreshStorageStats();
      router.replace(`/chat/${next.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "重启失败", "error");
    } finally {
      setRestarting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={theme.colors.primary} size="large" />
        <Text style={styles.muted}>正在生成 6 维能力复盘报告...</Text>
      </View>
    );
  }

  if (!session?.review) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>未找到复盘数据</Text>
      </View>
    );
  }

  const r = session.review;
  const momentCount = r.highlights.length + r.mistakes.length;
  const timelineMessages = session.messages.filter((m) => m.role !== "system");
  const gradeColor =
    r.grade === "S" || r.grade === "A"
      ? theme.colors.primary
      : r.grade === "B"
        ? theme.colors.gold
        : theme.colors.danger;

  const renderMomentCard = (
    moment: ReviewMoment,
    kind: "highlight" | "mistake",
    idx: number
  ) => {
    const key = `${kind}-${idx}`;
    const isHighlight = kind === "highlight";
    const isSaved = Boolean(savedKeys[key]);

    return (
      <View
        key={key}
        style={[
          styles.momentCard,
          { padding: cardPad },
          isHighlight ? styles.highlightBorder : styles.mistakeBorder,
        ]}
      >
        <View style={styles.momentHead}>
          {isHighlight ? (
            <CheckCircle2 size={15} color={theme.colors.primary} />
          ) : (
            <AlertTriangle size={15} color={theme.colors.danger} />
          )}
          <Text
            style={[
              styles.momentTitle,
              { color: isHighlight ? theme.colors.primary : theme.colors.danger },
            ]}
          >
            {isHighlight ? "做得好的地方" : "问题点"} · 第 {moment.turnIndex} 轮
          </Text>
        </View>

        <View style={styles.quoteBox}>
          <Text style={styles.quoteLbl}>我方原文</Text>
          <Text style={styles.quoteText}>{moment.userQuote}</Text>
        </View>

        <View style={styles.quoteBox}>
          <Text style={styles.quoteLbl}>对手回复</Text>
          <Text style={styles.quoteSub}>{moment.opponentReply}</Text>
        </View>

        <View style={styles.osBox}>
          <Text style={styles.osLbl}>当时对方意图</Text>
          <Text style={styles.osText}>{moment.innerMonologue}</Text>
        </View>

        <Text style={styles.analysisText}>{moment.analysis}</Text>

        <View style={styles.rewriteBox}>
          <View style={styles.rewriteHead}>
            <MessageSquareQuote size={13} color={theme.colors.gold} />
            <Text style={styles.rewriteLbl}>
              参考改法（{moment.suggestedTag}）
            </Text>
          </View>
          <Text style={styles.rewriteText}>{moment.expertRewrite}</Text>
          <View style={styles.momentActions}>
            <Pressable
              style={[styles.saveScriptBtn, isSaved && styles.savedBtn]}
              onPress={() => handleSaveToPlaybook(moment, key)}
            >
              <BookmarkPlus size={13} color={theme.colors.onAccent} />
              <Text style={styles.btnText}>
                {isSaved ? "已保存到话术库" : "保存到话术库"}
              </Text>
            </Pressable>
            <Pressable
              style={styles.copyBtn}
              onPress={async () => {
                const ok = await copyText(moment.expertRewrite);
                showToast(
                  ok ? "参考话术已复制" : "复制失败",
                  ok ? "success" : "error"
                );
              }}
            >
              <Copy size={13} color={theme.colors.textPrimary} />
              <Text style={styles.copyBtnText}>复制</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={{ paddingHorizontal: padX, paddingTop: 10, paddingBottom: 8 }}>
        <SegmentedControl<ReportDetailTab>
          size="sm"
          value={subTab}
          onChange={setSubTab}
          items={[
            { id: "overview", label: "能力总览" },
            { id: "moments", label: "重点复盘", badge: momentCount },
            { id: "timeline", label: "全句解码", badge: timelineMessages.length },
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
      >
        {subTab === "overview" ? (
          <>
            {/* Overall Score Badge Card */}
            <View style={[styles.heroCard, { padding: cardPad }]}>
              <View style={[styles.badgeCircle, { borderColor: gradeColor }]}>
                <Text style={[styles.gradeText, { color: gradeColor }]}>
                  {r.grade}
                </Text>
                <Text style={styles.scoreVal}>{r.overallScore}分</Text>
              </View>
              <View style={styles.heroMeta}>
                <Text style={styles.scenarioName}>{session.scenario.title}</Text>
                <Text style={styles.summary}>{r.summary}</Text>
                <Text style={styles.modelMeta}>
                  {r.aiMode === "gemini" ? `模型：${r.modelUsed}` : "本地演示模式"}
                  {r.fallbackUsed ? "（已降级）" : ""}
                </Text>
              </View>
            </View>

            {/* 6-Axis SVG Radar Chart */}
            <View style={[styles.radarCard, { padding: cardPad }]}>
              <Text style={styles.sectionTitle}>6 维谈判能力雷达图</Text>
              <RadarChart dimensions={r.dimensions} size={280} />

              <View style={styles.dimList}>
                {r.dimensions.map((d) => (
                  <View key={d.key} style={styles.dimRow}>
                    <View style={styles.dimHead}>
                      <Text style={styles.dimLabel}>{d.label}</Text>
                      <Text style={styles.dimScore}>{d.score}</Text>
                    </View>
                    <View style={styles.dimTrack}>
                      <View
                        style={[
                          styles.dimFill,
                          {
                            width: `${d.score}%`,
                            backgroundColor:
                              d.score >= 80
                                ? theme.colors.primary
                                : d.score >= 60
                                  ? theme.colors.gold
                                  : theme.colors.danger,
                          },
                        ]}
                      />
                    </View>
                    <Text style={styles.dimComment}>{d.comment}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Next Drill Tip */}
            <View style={[styles.tipCard, { padding: cardPad }]}>
              <Text style={styles.tipTitle}>下次练习重点</Text>
              <Text style={styles.tipText}>{r.nextDrillTip}</Text>
              <Pressable
                style={styles.retryBtn}
                disabled={restarting}
                onPress={handleRestart}
              >
                <RotateCcw size={14} color={theme.colors.onAccent} />
                <Text style={styles.btnText}>用盲测模式再战一场</Text>
              </Pressable>
            </View>
          </>
        ) : subTab === "moments" ? (
          <>
            {r.highlights.length > 0 ? (
              <>
                <Text style={styles.sectionTitle}>做得好的地方</Text>
                {r.highlights.map((m, i) => renderMomentCard(m, "highlight", i))}
              </>
            ) : null}

            {r.mistakes.length > 0 ? (
              <>
                <Text style={styles.sectionTitle}>问题与改法</Text>
                {r.mistakes.map((m, i) => renderMomentCard(m, "mistake", i))}
              </>
            ) : null}

            {momentCount === 0 ? (
              <View style={styles.emptyMoments}>
                <Text style={styles.muted}>本场暂无重点分析记录</Text>
              </View>
            ) : null}
          </>
        ) : (
          <>
            {timelineMessages.length > 0 ? (
              timelineMessages.map((msg) => {
                const isUser = msg.role === "user";
                const decode = getMessageIntentDecode(msg, session.scenario);
                const turnLabel =
                  msg.turnIndex === 0 ? "开场" : `第 ${msg.turnIndex} 轮`;
                return (
                  <View
                    key={msg.id}
                    style={[
                      styles.timelineCard,
                      { padding: cardPad },
                      isUser ? styles.timelineCardUser : styles.timelineCardOpp,
                    ]}
                  >
                    <View style={styles.timelineHead}>
                      <Text style={styles.timelineTurn}>{turnLabel}</Text>
                      <View
                        style={[
                          styles.timelineSpeakerPill,
                          isUser
                            ? styles.timelineSpeakerUser
                            : styles.timelineSpeakerOpp,
                        ]}
                      >
                        <Text
                          style={[
                            styles.timelineSpeakerText,
                            {
                              color: isUser
                                ? theme.colors.info
                                : theme.colors.gold,
                            },
                          ]}
                        >
                          {isUser ? "我方" : "对方"}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.timelineTagPill,
                          isUser
                            ? styles.timelineTagUser
                            : styles.timelineTagOpp,
                        ]}
                      >
                        <Text
                          style={[
                            styles.timelineTagText,
                            {
                              color: isUser
                                ? theme.colors.info
                                : theme.colors.gold,
                            },
                          ]}
                        >
                          {decode.tag}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.timelineQuote}>{msg.content}</Text>
                    <Text
                      style={[
                        styles.timelineIntent,
                        { color: isUser ? theme.colors.infoText : theme.colors.goldText },
                      ]}
                    >
                      {decode.intent}
                    </Text>
                  </View>
                );
              })
            ) : (
              <View style={styles.emptyMoments}>
                <Text style={styles.muted}>本场暂无对话消息</Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingBottom: 34,
  },
  emptyMoments: {
    paddingVertical: 40,
    alignItems: "center",
  },
  center: {
    flex: 1,
    backgroundColor: theme.colors.bg,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  muted: {
    color: theme.colors.textSecondary,
    fontSize: 13,
  },
  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 15,
  },
  badgeCircle: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 3,
    backgroundColor: theme.colors.bgElevated,
    alignItems: "center",
    justifyContent: "center",
  },
  gradeText: {
    fontSize: 28,
    fontWeight: "900",
    lineHeight: 30,
  },
  scoreVal: {
    color: theme.colors.textPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  heroMeta: {
    flex: 1,
    gap: 4,
  },
  scenarioName: {
    color: theme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "800",
  },
  summary: {
    color: theme.colors.textBody,
    fontSize: 12,
    lineHeight: 18,
  },
  modelMeta: {
    color: theme.colors.textTertiary,
    fontSize: 10,
  },
  radarCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
    gap: 10,
  },
  sectionTitle: {
    color: theme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "800",
  },
  dimList: {
    gap: 10,
    marginTop: 4,
  },
  dimRow: {
    gap: 4,
  },
  dimHead: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  dimLabel: {
    color: theme.colors.textPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  dimScore: {
    color: theme.colors.primary,
    fontSize: 12,
    fontWeight: "700",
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
  dimComment: {
    color: theme.colors.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  momentCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    padding: 14,
    gap: 9,
  },
  highlightBorder: {
    borderColor: theme.colors.primaryBorder,
  },
  mistakeBorder: {
    borderColor: theme.colors.dangerBorder,
  },
  momentHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  momentTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  quoteBox: {
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.sm,
    padding: 9,
    gap: 2,
  },
  quoteLbl: {
    color: theme.colors.textTertiary,
    fontSize: 10,
    fontWeight: "600",
  },
  quoteText: {
    color: theme.colors.textPrimary,
    fontSize: 13,
    lineHeight: 18,
  },
  quoteSub: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  osBox: {
    backgroundColor: theme.colors.goldMuted,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    borderRadius: theme.radius.sm,
    padding: 9,
    gap: 3,
  },
  osLbl: {
    color: theme.colors.gold,
    fontSize: 11,
    fontWeight: "700",
  },
  osText: {
    color: theme.colors.goldText,
    fontSize: 12,
    lineHeight: 17,
  },
  analysisText: {
    color: theme.colors.textBody,
    fontSize: 12,
    lineHeight: 18,
  },
  rewriteBox: {
    backgroundColor: theme.colors.rewriteBg,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.primaryBorder,
    padding: 11,
    gap: 8,
  },
  rewriteHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  rewriteLbl: {
    color: theme.colors.gold,
    fontSize: 12,
    fontWeight: "700",
  },
  rewriteText: {
    color: theme.colors.textPrimary,
    fontSize: 13,
    lineHeight: 19,
  },
  momentActions: {
    flexDirection: "row",
    gap: 8,
  },
  saveScriptBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.sm,
    paddingVertical: 9,
  },
  savedBtn: {
    backgroundColor: theme.colors.savedBtnBg,
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: theme.colors.surfaceRaised,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  copyBtnText: {
    color: theme.colors.textPrimary,
    fontSize: 12,
    fontWeight: "600",
  },
  btnText: {
    color: theme.colors.onAccent,
    fontSize: 12,
    fontWeight: "700",
  },
  tipCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    padding: 14,
    gap: 8,
  },
  tipTitle: {
    color: theme.colors.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  tipText: {
    color: theme.colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.colors.bubbleUser,
    borderRadius: theme.radius.sm,
    paddingVertical: 11,
    marginTop: 4,
  },
  timelineCard: {
    borderRadius: theme.radius.md,
    borderWidth: 1,
    gap: 6,
  },
  timelineCardOpp: {
    backgroundColor: theme.colors.goldSurface,
    borderColor: theme.colors.goldBorder,
  },
  timelineCardUser: {
    backgroundColor: theme.colors.infoSurface,
    borderColor: theme.colors.infoBorder,
  },
  timelineHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  timelineTurn: {
    color: theme.colors.textTertiary,
    fontSize: 11,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  timelineSpeakerPill: {
    borderRadius: theme.radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
  },
  timelineSpeakerOpp: {
    backgroundColor: theme.colors.goldMuted,
    borderColor: theme.colors.goldBorder,
  },
  timelineSpeakerUser: {
    backgroundColor: theme.colors.infoMuted,
    borderColor: theme.colors.infoBorder,
  },
  timelineSpeakerText: {
    fontSize: 10,
    fontWeight: "800",
  },
  timelineTagPill: {
    borderRadius: theme.radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  timelineTagOpp: {
    backgroundColor: theme.colors.goldTagBg,
  },
  timelineTagUser: {
    backgroundColor: theme.colors.infoTagBg,
  },
  timelineTagText: {
    fontSize: 10,
    fontWeight: "700",
  },
  timelineQuote: {
    color: theme.colors.textPrimary,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
  },
  timelineIntent: {
    fontSize: 12,
    lineHeight: 17,
  },
});
