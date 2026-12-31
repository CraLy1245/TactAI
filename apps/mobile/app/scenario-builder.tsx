import { router } from "expo-router";
import { Play, Send } from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../src/api/client";
import { useAppSettings } from "../src/context/AppSettingsContext";
import { isGeminiConfigured } from "../src/engine/aiEngine";
import { getDifficultyBadgeStyle, useAppTheme, useThemedStyles, type AppTheme } from "../src/theme";
import type { BuilderChatMessage, ScenarioDraft } from "../src/types";
import { triggerHaptic } from "../src/utils/native";

const STARTER_PROMPTS = [
  "深圳私模厂咬死1000起订，问专利总打太极",
  "佛山灯具厂报价85元，想压到72元加300台试单",
  "大货退货率12%，工厂甩锅海运不愿赔",
];

const INITIAL_GREETING: BuilderChatMessage = {
  role: "assistant",
  content:
    "说说你想练什么谈判，比如产品、对方报价或起订量、你最担心对方卡你哪一点。说一两句就行，我帮你搭好场景。",
};

export default function ScenarioBuilderScreen() {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { aiConfig, sellerProfile, refreshStorageStats, showToast } =
    useAppSettings();
  const scrollRef = useRef<any>(null);
  const hasApiKey = isGeminiConfigured(aiConfig);

  const [messages, setMessages] = useState<BuilderChatMessage[]>([
    INITIAL_GREETING,
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [starting, setStarting] = useState(false);
  const [draft, setDraft] = useState<ScenarioDraft | null>(null);
  const [missingHints, setMissingHints] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  const userTurnCount = messages.filter((m) => m.role === "user").length;

  useEffect(() => {
    const t = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 80);
    return () => clearTimeout(t);
  }, [messages.length, sending, draft]);

  const sendConversation = async (
    nextMessages: BuilderChatMessage[],
    forceGenerate = false
  ): Promise<boolean> => {
    setSending(true);
    try {
      const { result } = await api.customizeScenarioChat({
        messages: nextMessages,
        sellerProfile,
        forceGenerate,
      });

      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: result.reply },
      ]);
      setReady(result.ready);
      setMissingHints(result.missingHints || []);
      if (result.scenarioDraft) {
        setDraft(result.scenarioDraft);
        triggerHaptic("success");
      }
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : "生成失败，请重试", "error");
      return false;
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (presetText?: string) => {
    const text = (presetText ?? input).trim();
    if (!text || sending) return;
    const prevMessages = messages;
    setInput("");
    const next: BuilderChatMessage[] = [
      ...prevMessages,
      { role: "user", content: text },
    ];
    setMessages(next);
    const ok = await sendConversation(next, false);
    if (!ok) {
      setMessages(prevMessages);
      setInput(text);
    }
  };

  const handleForceGenerate = async () => {
    if (sending || userTurnCount === 0) return;
    await sendConversation(messages, true);
  };

  const handleConfirmStart = async () => {
    if (!draft || starting) return;
    setStarting(true);
    try {
      const { scenario } = await api.createScenario({
        title: draft.title,
        difficulty: draft.difficulty,
        category: draft.category,
        description: draft.description,
        opponentName: draft.opponentName,
        opponentRole: draft.opponentRole,
        opponentCompany: draft.opponentCompany,
        opponentAvatar: draft.opponentAvatar,
        persona: draft.persona,
        dealContext: draft.dealContext,
        hiddenTraps: draft.hiddenTraps,
        keyQuestions: draft.keyQuestions,
        openingMessages: draft.openingMessages,
        openingIntents: draft.openingIntents,
        initialTrust: draft.initialTrust,
        initialGuard: draft.initialGuard,
        initialConcession: draft.initialConcession,
        initialUrgency: draft.initialUrgency,
        source: "chat_custom",
      });
      const { session } = await api.createSession({
        scenarioId: scenario.id,
        mode: "training",
        sellerProfile,
      });
      await refreshStorageStats();
      triggerHaptic("success");
      router.replace(`/chat/${session.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "创建场景失败", "error");
    } finally {
      setStarting(false);
    }
  };

  const diffStyle = draft ? getDifficultyBadgeStyle(draft.difficulty, theme) : null;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior="padding"
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 80}
    >
      {!hasApiKey ? (
        <View style={styles.demoNotice}>
          <Text style={styles.demoNoticeText}>
            当前为本地演示模式，基于关键词生成场景草案。填写 Gemini 密钥后可自由对话定制。
          </Text>
        </View>
      ) : null}
      <ScrollView
        ref={scrollRef}
        style={styles.chatArea}
        contentContainerStyle={styles.chatContent}
        keyboardShouldPersistTaps="handled"
      >
        {messages.map((msg, idx) => {
          const isUser = msg.role === "user";
          return (
            <View
              key={`${idx}-${msg.role}`}
              style={isUser ? styles.userRow : styles.assistantRow}
            >
              {!isUser ? (
                <View style={styles.assistantAvatar}>
                  <Text style={styles.avatarText}>助</Text>
                </View>
              ) : null}
              <View
                style={isUser ? styles.userBubble : styles.assistantBubble}
              >
                <Text
                  style={
                    isUser
                      ? styles.userBubbleText
                      : styles.assistantBubbleText
                  }
                >
                  {msg.content}
                </Text>
              </View>
              {isUser ? (
                <View style={styles.userAvatar}>
                  <Text style={styles.userAvatarText}>我</Text>
                </View>
              ) : null}
            </View>
          );
        })}

        {userTurnCount === 0 && !sending ? (
          <View style={styles.starterWrap}>
            <Text style={styles.starterLabel}>也可以点下面直接开始</Text>
            {STARTER_PROMPTS.map((prompt) => (
              <Pressable
                key={prompt}
                style={({ pressed }) => [
                  styles.starterPill,
                  pressed && { opacity: 0.8 },
                ]}
                onPress={() => handleSend(prompt)}
              >
                <Text style={styles.starterText}>{prompt}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {missingHints.length > 0 && !ready && !sending ? (
          <View style={styles.hintsWrap}>
            <Text style={styles.hintsText}>
              建议补充：{missingHints.join("、")}
            </Text>
            <Pressable
              style={styles.forceBtn}
              onPress={handleForceGenerate}
            >
              <Text style={styles.forceBtnText}>按目前聊的直接生成</Text>
            </Pressable>
          </View>
        ) : null}

        {sending ? (
          <View style={styles.assistantRow}>
            <View style={styles.assistantAvatar}>
              <Text style={styles.avatarText}>助</Text>
            </View>
            <View style={styles.typingBubble}>
              <ActivityIndicator size="small" color={theme.colors.textSecondary} />
              <Text style={styles.typingText}>正在整理场景...</Text>
            </View>
          </View>
        ) : null}

        {draft && diffStyle ? (
          <View style={styles.previewCard}>
            <View style={styles.previewHead}>
              <View
                style={[
                  styles.diffBadge,
                  { backgroundColor: diffStyle.bg, borderColor: diffStyle.border },
                ]}
              >
                <Text style={[styles.diffText, { color: diffStyle.text }]}>
                  {draft.difficulty}
                </Text>
              </View>
              <Text style={styles.previewCategory}>{draft.category}</Text>
            </View>

            <Text style={styles.previewTitle}>{draft.title}</Text>
            <Text style={styles.previewOpp}>
              {draft.opponentName}，{draft.opponentRole}，{draft.opponentCompany}
            </Text>
            <Text style={styles.previewDesc}>{draft.description}</Text>

            <View style={styles.metricsRow}>
              <View style={styles.metricChip}>
                <Text style={styles.metricLabel}>信任</Text>
                <Text style={styles.metricVal}>{draft.initialTrust}</Text>
              </View>
              <View style={styles.metricChip}>
                <Text style={styles.metricLabel}>防备</Text>
                <Text style={[styles.metricVal, { color: theme.colors.danger }]}>
                  {draft.initialGuard}
                </Text>
              </View>
              <View style={styles.metricChip}>
                <Text style={styles.metricLabel}>让步</Text>
                <Text style={styles.metricVal}>{draft.initialConcession}</Text>
              </View>
              <View style={styles.metricChip}>
                <Text style={styles.metricLabel}>紧迫</Text>
                <Text style={styles.metricVal}>{draft.initialUrgency}</Text>
              </View>
            </View>

            <View style={styles.openingBox}>
              <Text style={styles.openingLabel}>对方开场消息</Text>
              {draft.openingMessages.map((line, i) => (
                <Text key={i} style={styles.openingLine}>
                  {line}
                </Text>
              ))}
            </View>

            <Pressable
              style={[styles.startBtn, starting && { opacity: 0.7 }]}
              disabled={starting}
              onPress={handleConfirmStart}
            >
              {starting ? (
                <ActivityIndicator size="small" color={theme.colors.onAccent} />
              ) : (
                <>
                  <Play size={14} color={theme.colors.onAccent} fill={theme.colors.onAccent} />
                  <Text style={styles.startBtnText}>确认创建并开始实战</Text>
                </>
              )}
            </Pressable>

            <Text style={styles.tweakHint}>
              想调整难度、价格或隐性坑点，可以直接继续发消息修改。
            </Text>
          </View>
        ) : null}
      </ScrollView>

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
          placeholder="描述你想练的产品、条件或难点"
          placeholderTextColor={theme.colors.textTertiary}
          multiline
          maxLength={600}
        />
        <Pressable
          style={[
            styles.sendBtn,
            (!input.trim() || sending) && styles.sendBtnDisabled,
          ]}
          disabled={!input.trim() || sending}
          onPress={() => handleSend()}
        >
          <Send size={14} color={theme.colors.onAccent} />
          <Text style={styles.sendBtnText}>发送</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  demoNotice: {
    backgroundColor: theme.colors.goldSurface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.goldBorder,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  demoNoticeText: {
    color: theme.colors.gold,
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
  },
  chatArea: {
    flex: 1,
  },
  chatContent: {
    padding: 14,
    gap: 12,
    paddingBottom: 24,
  },
  assistantRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    maxWidth: "88%",
  },
  assistantAvatar: {
    width: 34,
    height: 34,
    borderRadius: 6,
    backgroundColor: theme.colors.avatarOppBg,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: theme.colors.primary,
    fontSize: 13,
    fontWeight: "700",
  },
  assistantBubble: {
    backgroundColor: theme.colors.bubbleOpponent,
    borderWidth: theme.isDark ? 0 : StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    borderRadius: 8,
    borderTopLeftRadius: 2,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexShrink: 1,
  },
  assistantBubbleText: {
    color: theme.colors.bubbleOpponentText,
    fontSize: 14,
    lineHeight: 20,
  },
  userRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "flex-start",
    gap: 8,
  },
  userBubble: {
    backgroundColor: theme.colors.bubbleUser,
    borderRadius: 8,
    borderTopRightRadius: 2,
    paddingHorizontal: 12,
    paddingVertical: 9,
    maxWidth: "74%",
  },
  userBubbleText: {
    color: theme.colors.bubbleUserText,
    fontSize: 14,
    lineHeight: 20,
  },
  userAvatar: {
    width: 34,
    height: 34,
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
  starterWrap: {
    gap: 8,
    marginTop: 4,
    paddingLeft: 42,
  },
  starterLabel: {
    color: theme.colors.textTertiary,
    fontSize: 11,
  },
  starterPill: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  starterText: {
    color: theme.colors.textBody,
    fontSize: 13,
    lineHeight: 18,
  },
  hintsWrap: {
    paddingLeft: 42,
    gap: 8,
  },
  hintsText: {
    color: theme.colors.textSecondary,
    fontSize: 12,
  },
  forceBtn: {
    alignSelf: "flex-start",
    backgroundColor: theme.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  forceBtnText: {
    color: theme.colors.gold,
    fontSize: 12,
    fontWeight: "700",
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
  previewCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.primaryBorder,
    padding: 14,
    gap: 8,
    marginTop: 4,
  },
  previewHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  diffBadge: {
    borderRadius: 4,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  diffText: {
    fontSize: 10,
    fontWeight: "700",
  },
  previewCategory: {
    color: theme.colors.textTertiary,
    fontSize: 11,
  },
  previewTitle: {
    color: theme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "800",
  },
  previewOpp: {
    color: theme.colors.textSecondary,
    fontSize: 12,
  },
  previewDesc: {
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
  },
  openingBox: {
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.sm,
    padding: 10,
    gap: 4,
  },
  openingLabel: {
    color: theme.colors.textTertiary,
    fontSize: 10,
    fontWeight: "600",
  },
  openingLine: {
    color: theme.colors.textBody,
    fontSize: 12,
    lineHeight: 17,
  },
  startBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.sm,
    paddingVertical: 11,
    marginTop: 2,
  },
  startBtnText: {
    color: theme.colors.onAccent,
    fontSize: 14,
    fontWeight: "700",
  },
  tweakHint: {
    color: theme.colors.textTertiary,
    fontSize: 11,
    textAlign: "center",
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
