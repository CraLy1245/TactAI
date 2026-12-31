import { router, useLocalSearchParams } from "expo-router";
import {
  ChevronLeft,
  Eye,
  EyeOff,
  Flag,
  Send,
  ShieldCheck,
} from "lucide-react-native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../../src/api/client";
import { CoachSheet } from "../../src/components/CoachSheet";
import { DodgeAlertBanner } from "../../src/components/DodgeAlertBanner";
import { MetricBar } from "../../src/components/MetricBar";
import { useAppSettings } from "../../src/context/AppSettingsContext";
import { isGeminiConfigured } from "../../src/engine/aiEngine";
import { getMessageIntentDecode } from "../../src/engine/intentDecoder";
import { useAppTheme, useThemedStyles, type AppTheme } from "../../src/theme";
import type {
  ChatMessage,
  DodgedQuestion,
  DraftCheckResult,
  SessionDetail,
  SessionMode,
  StateDelta,
  StateMetrics,
} from "../../src/types";
import { copyText, triggerHaptic } from "../../src/utils/native";

export default function ChatArenaScreen() {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { aiConfig, sellerProfile, refreshStorageStats, showToast } =
    useAppSettings();
  const scrollRef = useRef<any>(null);
  const hasApiKey = isGeminiConfigured(aiConfig);

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [metrics, setMetrics] = useState<StateMetrics>({
    trust: 30,
    guard: 78,
    concession: 12,
    urgency: 35,
  });
  const [lastDelta, setLastDelta] = useState<StateDelta | null>(null);
  const [dodged, setDodged] = useState<DodgedQuestion[]>([]);
  const [mode, setMode] = useState<SessionMode>("training");

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [input, setInput] = useState("");
  const [collapsedIntentIds, setCollapsedIntentIds] = useState<
    Record<string, boolean>
  >({});

  // Coach sheet
  const [coachVisible, setCoachVisible] = useState(false);
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachError, setCoachError] = useState<string | null>(null);
  const [coachResult, setCoachResult] = useState<DraftCheckResult | null>(null);

  const loadSession = useCallback(async () => {
    if (!id) return;
    try {
      const data = await api.getSession(id);
      setSession(data.session);
      setMessages(data.session.messages);
      setMetrics(data.session.metrics);
      setLastDelta(data.session.lastDelta || null);
      setDodged(data.session.lastDodgedQuestions || []);
      setMode(data.session.mode);
      refreshStorageStats();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "会话加载失败", "error");
    } finally {
      setLoading(false);
    }
  }, [id, refreshStorageStats, showToast]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    const t = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 80);
    return () => clearTimeout(t);
  }, [messages.length, sending]);

  const toggleMode = async () => {
    if (!session) return;
    const next: SessionMode = mode === "training" ? "blind" : "training";
    setMode(next);
    setCollapsedIntentIds({});
    try {
      await api.updateSessionMode(session.id, next);
      showToast(
        next === "training"
          ? "已切回训练模式（每句话自动解码潜在意图）"
          : "已开启盲测模式（隐藏数值与实时意图解码）",
        "info"
      );
    } catch {
      // keep local toggle
    }
  };

  const toggleMessageIntent = (msgId: string) => {
    if (mode !== "training" || msgId.startsWith("temp-user-")) return;
    triggerHaptic("light");
    setCollapsedIntentIds((prev) => ({
      ...prev,
      [msgId]: !prev[msgId],
    }));
  };

  const decodableMessages = messages.filter(
    (m) => m.role !== "system" && !m.id.startsWith("temp-user-")
  );
  const allCollapsed =
    decodableMessages.length > 0 &&
    decodableMessages.every((m) => Boolean(collapsedIntentIds[m.id]));

  const toggleAllIntents = () => {
    if (mode !== "training" || decodableMessages.length === 0) return;
    triggerHaptic("light");
    if (allCollapsed) {
      setCollapsedIntentIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const m of decodableMessages) {
        next[m.id] = true;
      }
      setCollapsedIntentIds(next);
    }
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || !session || sending) return;

    setInput("");
    setSending(true);
    const tempId = `temp-user-${Date.now()}`;
    const optimisticUser: ChatMessage = {
      id: tempId,
      sessionId: session.id,
      role: "user",
      content: text,
      turnIndex: session.turnCount + 1,
      bubbleIndex: 0,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await api.sendMessage(session.id, {
        content: text,
        sellerProfile,
      });

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        res.userMessage,
        ...res.opponentMessages,
      ]);
      setMetrics(res.metrics);
      setLastDelta(res.turnResult.state_delta);
      setDodged(res.turnResult.dodged_questions || []);
      setSession((prev) =>
        prev
          ? {
              ...prev,
              status: "active",
              turnCount: prev.turnCount + 1,
              stageStatus: res.turnResult.stage_status,
            }
          : prev
      );
      refreshStorageStats();

      const guardSpike = res.turnResult.state_delta.guard >= 10;
      const hasDodge = (res.turnResult.dodged_questions || []).length > 0;
      if (guardSpike || hasDodge) {
        triggerHaptic("warning");
      } else {
        triggerHaptic("light");
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setInput(text);
      showToast(err instanceof Error ? err.message : "发送失败", "error");
    } finally {
      setSending(false);
    }
  };

  const handleDraftCheck = async () => {
    const draft = input.trim();
    if (!draft) {
      showToast("请先输入内容再点把关", "warning");
      return;
    }
    setCoachVisible(true);
    setCoachLoading(true);
    setCoachError(null);
    setCoachResult(null);

    try {
      const { result } = await api.draftCheck({
        draft,
        sessionId: session?.id,
        sellerProfile,
      });
      setCoachResult(result);
    } catch (err) {
      setCoachError(err instanceof Error ? err.message : "检查失败");
    } finally {
      setCoachLoading(false);
    }
  };

  const handleEndAndReview = async () => {
    if (!session || reviewing) return;
    if (session.status === "completed" && session.review) {
      router.push(`/report/${session.id}`);
      return;
    }
    if (session.turnCount === 0) {
      showToast("至少先发 1 条消息再结束复盘", "warning");
      return;
    }
    setReviewing(true);
    try {
      const rev = await api.generateReview(session.id);
      setSession((prev) =>
        prev ? { ...prev, status: "completed", review: rev.review } : prev
      );
      await refreshStorageStats();
      triggerHaptic("success");
      router.push(`/report/${session.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "生成复盘失败", "error");
    } finally {
      setReviewing(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingPage}>
        <ActivityIndicator color={theme.colors.primary} size="large" />
        <Text style={styles.loadingText}>正在进入微信谈判室...</Text>
      </View>
    );
  }

  if (!session) {
    return (
      <View style={styles.loadingPage}>
        <Text style={styles.loadingText}>未找到该谈判会话</Text>
        <Pressable style={styles.backFallback} onPress={() => router.back()}>
          <Text style={styles.backFallbackText}>返回</Text>
        </Pressable>
      </View>
    );
  }

  const alreadyReviewed = session.status === "completed" && Boolean(session.review);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior="padding"
    >
      {/* WeChat-style Top Navigation Bar */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 8) }]}>
        <Pressable
          style={styles.headerBack}
          onPress={() => router.back()}
          hitSlop={8}
        >
          <ChevronLeft size={22} color={theme.colors.textPrimary} />
        </Pressable>

        <View style={styles.headerMid}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {session.scenario.opponentName}
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {session.scenario.opponentCompany}
          </Text>
        </View>

        <Pressable
          style={[
            styles.modeBtn,
            mode === "blind" && styles.modeBtnBlind,
          ]}
          onPress={toggleMode}
        >
          {mode === "blind" ? (
            <EyeOff size={12} color={theme.colors.gold} />
          ) : (
            <Eye size={12} color={theme.colors.primary} />
          )}
          <Text
            style={[
              styles.modeText,
              {
                color:
                  mode === "blind" ? theme.colors.gold : theme.colors.primary,
              },
            ]}
          >
            {mode === "blind" ? "盲测" : "训练"}
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.reviewBtn,
            alreadyReviewed && { backgroundColor: theme.colors.primaryDark },
            reviewing && { opacity: 0.65 },
          ]}
          disabled={reviewing}
          onPress={handleEndAndReview}
        >
          {reviewing ? (
            <ActivityIndicator size="small" color={theme.colors.onAccent} />
          ) : (
            <>
              <Flag size={11} color={theme.colors.onAccent} />
              <Text style={styles.reviewText}>
                {alreadyReviewed ? "查看复盘" : "结束并复盘"}
              </Text>
            </>
          )}
        </Pressable>
      </View>

      {/* Dynamic 4-Metric Bar */}
      <MetricBar metrics={metrics} delta={lastDelta} mode={mode} />

      {/* Dodge Alert Banner */}
      <DodgeAlertBanner
        dodged={dodged}
        onApplyFollowUp={(text) => {
          setInput(text);
          showToast("已填入拉回追问话术，可微调后发送", "info");
        }}
        onDismiss={() => setDodged([])}
      />

      {/* Chat Stream */}
      <ScrollView
        ref={scrollRef}
        style={styles.chatArea}
        contentContainerStyle={styles.chatContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.systemPill}>
          {!hasApiKey ? (
            <View style={styles.demoTag}>
              <Text style={styles.demoTagText}>演示</Text>
            </View>
          ) : null}
          <Text style={styles.systemText}>
            {session.scenario.difficulty}，{session.scenario.title}
            {mode === "training"
              ? "（每句话已自动解码潜在意图）"
              : "（盲测模式已隐藏实时解码，复盘可查看全部）"}
          </Text>
          {mode === "training" && decodableMessages.length > 0 ? (
            <Pressable
              onPress={toggleAllIntents}
              style={styles.collapseAllBtn}
              hitSlop={6}
            >
              <Text style={styles.collapseAllText}>
                {allCollapsed ? "全部展开" : "全部收起"}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {messages.map((msg) => {
          if (msg.role === "system") return null;
          const isUser = msg.role === "user";
          const isTempUser = msg.id.startsWith("temp-user-");
          const showIntent = mode === "training" && !isTempUser;
          const isCollapsed = Boolean(collapsedIntentIds[msg.id]);
          const decode = showIntent
            ? getMessageIntentDecode(msg, session.scenario)
            : null;

          if (isUser) {
            return (
              <View key={msg.id} style={styles.userRow}>
                <View style={styles.userBubbleWrap}>
                  <Pressable
                    onPress={() => {
                      if (showIntent) toggleMessageIntent(msg.id);
                    }}
                    style={({ pressed }) => [
                      styles.userBubble,
                      pressed && showIntent && { opacity: 0.88 },
                    ]}
                  >
                    <Text style={styles.userBubbleText}>{msg.content}</Text>
                  </Pressable>

                  {mode === "training" && isTempUser ? (
                    <Text style={styles.decodingHintText}>
                      正在解码这句话的潜在意图...
                    </Text>
                  ) : null}

                  {showIntent && decode && isCollapsed ? (
                    <Pressable
                      onPress={() => toggleMessageIntent(msg.id)}
                      style={styles.userChipBtn}
                    >
                      <Text style={styles.userChipText}>
                        我方信号 · {decode.tag} · 展开
                      </Text>
                    </Pressable>
                  ) : null}

                  {showIntent && decode && !isCollapsed ? (
                    <View style={styles.userIntentCard}>
                      <View style={styles.intentHeader}>
                        <View style={styles.intentHeaderLeft}>
                          <Text style={styles.userIntentLabel}>我方信号</Text>
                          <View style={styles.userTagPill}>
                            <Text style={styles.userTagText}>{decode.tag}</Text>
                          </View>
                        </View>
                        <Pressable
                          onPress={() => toggleMessageIntent(msg.id)}
                          hitSlop={6}
                        >
                          <Text style={styles.osHide}>收起</Text>
                        </Pressable>
                      </View>
                      <Text style={styles.userIntentText}>{decode.intent}</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.userAvatar}>
                  <Text style={styles.userAvatarText}>我</Text>
                </View>
              </View>
            );
          }

          return (
            <View key={msg.id} style={styles.oppGroup}>
              <View style={styles.oppRow}>
                <View style={styles.oppAvatar}>
                  <Text style={styles.oppAvatarText}>
                    {session.scenario.opponentAvatar}
                  </Text>
                </View>
                <View style={styles.oppBubbleWrap}>
                  <Pressable
                    onPress={() => toggleMessageIntent(msg.id)}
                    onLongPress={() => toggleMessageIntent(msg.id)}
                    style={({ pressed }) => [
                      styles.oppBubble,
                      pressed && showIntent && { opacity: 0.85 },
                      showIntent && !isCollapsed && styles.oppBubbleActive,
                    ]}
                    accessibilityLabel={
                      showIntent ? "点击展开或收起对方意图解码" : undefined
                    }
                  >
                    <Text style={styles.oppBubbleText}>{msg.content}</Text>
                  </Pressable>

                  {showIntent && decode && isCollapsed ? (
                    <Pressable
                      onPress={() => toggleMessageIntent(msg.id)}
                      style={styles.peekHintBtn}
                    >
                      <Eye size={11} color={theme.colors.gold} />
                      <Text style={styles.peekHintText}>
                        对方意图 · {decode.tag} · 展开
                      </Text>
                    </Pressable>
                  ) : null}

                  {showIntent && decode && !isCollapsed ? (
                    <View style={styles.osCard}>
                      <View style={styles.intentHeader}>
                        <View style={styles.intentHeaderLeft}>
                          <Eye size={11} color={theme.colors.gold} />
                          <Text style={styles.osLabel}>对方意图</Text>
                          <View style={styles.oppTagPill}>
                            <Text style={styles.oppTagText}>{decode.tag}</Text>
                          </View>
                        </View>
                        <Pressable
                          onPress={() => toggleMessageIntent(msg.id)}
                          hitSlop={6}
                        >
                          <Text style={styles.osHide}>收起</Text>
                        </Pressable>
                      </View>
                      <Text style={styles.osText}>{decode.intent}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>
          );
        })}

        {sending ? (
          <View style={styles.typingRow}>
            <View style={styles.oppAvatar}>
              <Text style={styles.oppAvatarText}>
                {session.scenario.opponentAvatar}
              </Text>
            </View>
            <View style={styles.typingBubble}>
              <ActivityIndicator size="small" color={theme.colors.textSecondary} />
              <Text style={styles.typingText}>对方正在输入...</Text>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Bottom WeChat Input Bar */}
      <View
        style={[
          styles.inputBar,
          { paddingBottom: Math.max(insets.bottom, 10) },
        ]}
      >
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="输入消息"
          placeholderTextColor={theme.colors.textTertiary}
          multiline
          maxLength={1000}
        />

        <Pressable
          style={({ pressed }) => [
            styles.coachBtn,
            pressed && { opacity: 0.8 },
          ]}
          onPress={handleDraftCheck}
        >
          <ShieldCheck size={13} color={theme.colors.gold} />
          <Text style={styles.coachBtnText}>把关</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [
            styles.sendBtn,
            (!input.trim() || sending) && styles.sendBtnDisabled,
            pressed && { opacity: 0.85 },
          ]}
          disabled={!input.trim() || sending}
          onPress={handleSend}
        >
          <Send size={14} color={theme.colors.onAccent} />
          <Text style={styles.sendBtnText}>发送</Text>
        </Pressable>
      </View>

      <CoachSheet
        visible={coachVisible}
        loading={coachLoading}
        error={coachError}
        draft={input}
        result={coachResult}
        onClose={() => setCoachVisible(false)}
        onApplyText={(text) => {
          setInput(text);
          setCoachVisible(false);
          showToast("已填入优化话术，点击发送即可发出", "success");
        }}
        onCopyText={async (text) => {
          const ok = await copyText(text);
          showToast(ok ? "话术已复制到剪贴板" : "复制失败", ok ? "success" : "error");
        }}
      />
    </KeyboardAvoidingView>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  loadingPage: {
    flex: 1,
    backgroundColor: theme.colors.bg,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: {
    color: theme.colors.textSecondary,
    fontSize: 13,
  },
  backFallback: {
    backgroundColor: theme.colors.surfaceRaised,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: theme.radius.sm,
  },
  backFallbackText: {
    color: theme.colors.textPrimary,
    fontSize: 13,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.chrome,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
    paddingHorizontal: 8,
    paddingBottom: 10,
    gap: 6,
  },
  headerBack: {
    padding: 4,
  },
  headerMid: {
    flex: 1,
    gap: 1,
  },
  headerTitle: {
    color: theme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  headerSub: {
    color: theme.colors.textTertiary,
    fontSize: 10,
  },
  modeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: theme.colors.primaryMuted,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: theme.colors.primaryBorder,
  },
  modeBtnBlind: {
    backgroundColor: theme.colors.goldMuted,
    borderColor: theme.colors.goldBorder,
  },
  modeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  reviewBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: theme.colors.reviewBtnBg,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  reviewText: {
    color: theme.colors.onAccent,
    fontSize: 11,
    fontWeight: "700",
  },
  chatArea: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  chatContent: {
    paddingHorizontal: 12,
    paddingVertical: 14,
    gap: 12,
    paddingBottom: 22,
  },
  systemPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 6,
    alignSelf: "center",
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: "92%",
  },
  demoTag: {
    backgroundColor: theme.colors.goldMuted,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  demoTagText: {
    color: theme.colors.gold,
    fontSize: 9.5,
    fontWeight: "700",
  },
  systemText: {
    color: theme.colors.textTertiary,
    fontSize: 11,
    textAlign: "center",
    flexShrink: 1,
  },
  collapseAllBtn: {
    backgroundColor: theme.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  collapseAllText: {
    color: theme.colors.textSecondary,
    fontSize: 10,
    fontWeight: "700",
  },
  oppGroup: {
    alignItems: "flex-start",
  },
  oppRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    maxWidth: "88%",
  },
  oppAvatar: {
    width: 36,
    height: 36,
    borderRadius: 6,
    backgroundColor: theme.colors.avatarOppBg,
    alignItems: "center",
    justifyContent: "center",
  },
  oppAvatarText: {
    color: theme.colors.primary,
    fontSize: 15,
    fontWeight: "800",
  },
  oppBubbleWrap: {
    flexShrink: 1,
    alignItems: "flex-start",
    gap: 4,
  },
  oppBubble: {
    alignSelf: "flex-start",
    backgroundColor: theme.colors.bubbleOpponent,
    borderWidth: theme.isDark ? 0 : StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    borderRadius: 8,
    borderTopLeftRadius: 2,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  oppBubbleActive: {
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
  },
  oppBubbleText: {
    color: theme.colors.bubbleOpponentText,
    fontSize: 14,
    lineHeight: 20,
  },
  peekHintBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    backgroundColor: theme.colors.goldSurface,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  peekHintText: {
    color: theme.colors.gold,
    fontSize: 10,
    fontWeight: "700",
  },
  intentHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  intentHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexShrink: 1,
    flexWrap: "wrap",
  },
  osCard: {
    minWidth: 200,
    alignSelf: "stretch",
    backgroundColor: theme.colors.goldSurface,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    borderRadius: 8,
    padding: 9,
    gap: 5,
  },
  osLabel: {
    color: theme.colors.gold,
    fontSize: 10.5,
    fontWeight: "700",
  },
  oppTagPill: {
    backgroundColor: theme.colors.goldTagBg,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  oppTagText: {
    color: theme.colors.gold,
    fontSize: 9.5,
    fontWeight: "800",
  },
  osHide: {
    color: theme.colors.textTertiary,
    fontSize: 10,
  },
  osText: {
    color: theme.colors.goldText,
    fontSize: 12,
    lineHeight: 17,
  },
  userRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "flex-start",
    gap: 8,
  },
  userBubbleWrap: {
    flexShrink: 1,
    maxWidth: "82%",
    alignItems: "flex-end",
    gap: 4,
  },
  userBubble: {
    alignSelf: "flex-end",
    backgroundColor: theme.colors.bubbleUser,
    borderRadius: 8,
    borderTopRightRadius: 2,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  userBubbleText: {
    color: theme.colors.bubbleUserText,
    fontSize: 14,
    lineHeight: 20,
  },
  decodingHintText: {
    color: theme.colors.textTertiary,
    fontSize: 10.5,
    paddingHorizontal: 4,
  },
  userChipBtn: {
    alignSelf: "flex-end",
    backgroundColor: theme.colors.infoSurface,
    borderWidth: 1,
    borderColor: theme.colors.infoBorder,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  userChipText: {
    color: theme.colors.info,
    fontSize: 10,
    fontWeight: "700",
  },
  userIntentCard: {
    minWidth: 200,
    alignSelf: "stretch",
    backgroundColor: theme.colors.infoSurface,
    borderWidth: 1,
    borderColor: theme.colors.infoBorder,
    borderRadius: 8,
    padding: 9,
    gap: 5,
  },
  userIntentLabel: {
    color: theme.colors.info,
    fontSize: 10.5,
    fontWeight: "700",
  },
  userTagPill: {
    backgroundColor: theme.colors.infoTagBg,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  userTagText: {
    color: theme.colors.info,
    fontSize: 9.5,
    fontWeight: "800",
  },
  userIntentText: {
    color: theme.colors.infoText,
    fontSize: 12,
    lineHeight: 17,
  },
  userAvatar: {
    width: 36,
    height: 36,
    borderRadius: 6,
    backgroundColor: theme.colors.avatarUserBg,
    alignItems: "center",
    justifyContent: "center",
  },
  userAvatarText: {
    color: theme.colors.onAccent,
    fontSize: 13,
    fontWeight: "700",
  },
  typingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  typingBubble: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: theme.colors.bubbleOpponent,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  typingText: {
    color: theme.colors.textSecondary,
    fontSize: 12,
  },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: theme.colors.chrome,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
    paddingHorizontal: 10,
    paddingTop: 8,
    gap: 6,
  },
  input: {
    flex: 1,
    minHeight: 38,
    maxHeight: 96,
    backgroundColor: theme.colors.surfaceRaised,
    borderRadius: 8,
    color: theme.colors.textPrimary,
    fontSize: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  coachBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: theme.colors.goldMuted,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
  },
  coachBtnText: {
    color: theme.colors.gold,
    fontSize: 12,
    fontWeight: "700",
  },
  sendBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: theme.colors.primary,
  },
  sendBtnDisabled: {
    backgroundColor: theme.colors.sendDisabledBg,
    opacity: 0.6,
  },
  sendBtnText: {
    color: theme.colors.onAccent,
    fontSize: 12,
    fontWeight: "700",
  },
});
