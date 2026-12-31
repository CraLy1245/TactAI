import { router } from "expo-router";
import {
  BookmarkPlus,
  Copy,
  ImagePlus,
  Play,
  ScanLine,
  Trash2,
} from "lucide-react-native";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../src/api/client";
import { useAppSettings } from "../src/context/AppSettingsContext";
import { isGeminiConfigured } from "../src/engine/aiEngine";
import { useAppTheme, useThemedStyles, type AppTheme } from "../src/theme";
import type { Scenario, ScreenshotAnalysisResult } from "../src/types";
import {
  copyText,
  pickWeChatScreenshots,
  triggerHaptic,
  type PickedScreenshot,
} from "../src/utils/native";

// Tiny valid 1x1 PNG used only when the user clicks "示例体验" on simulators/web
const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

export default function ScreenshotImportScreen() {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { aiConfig, sellerProfile, refreshStorageStats, showToast } =
    useAppSettings();
  const hasApiKey = isGeminiConfigured(aiConfig);

  const [images, setImages] = useState<PickedScreenshot[]>([]);
  const [note, setNote] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [startingDrill, setStartingDrill] = useState(false);
  const [analysis, setAnalysis] = useState<ScreenshotAnalysisResult | null>(null);
  const [clonedScenario, setClonedScenario] = useState<Scenario | null>(null);
  const [savedReplyIdxs, setSavedReplyIdxs] = useState<Record<number, boolean>>(
    {}
  );

  const resetAnalysisState = () => {
    setAnalysis(null);
    setClonedScenario(null);
    setSavedReplyIdxs({});
  };

  const handlePickImages = async () => {
    const remaining = 5 - images.length;
    if (remaining <= 0) {
      showToast("最多选择 5 张微信聊天截图", "warning");
      return;
    }
    try {
      const picked = await pickWeChatScreenshots(remaining);
      if (picked.length > 0) {
        setImages((prev) => [...prev, ...picked].slice(0, 5));
        resetAnalysisState();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "选择截图失败", "error");
    }
  };

  const handleLoadSample = () => {
    setImages([
      {
        uri: `data:image/png;base64,${SAMPLE_PNG_BASE64}`,
        base64: SAMPLE_PNG_BASE64,
        mimeType: "image/png",
      },
    ]);
    setNote("对手称只剩最后一个名额，1000起订95不含税，问专利一直打太极");
    resetAnalysisState();
    showToast("已载入示例截图，点击开始分析即可体验", "info");
  };

  const handleAnalyze = async () => {
    if (images.length === 0) {
      showToast("请先从相册选择 1 到 5 张微信截图", "warning");
      return;
    }
    setAnalyzing(true);
    setSavedReplyIdxs({});
    setClonedScenario(null);
    try {
      const res = await api.analyzeScreenshots({
        images: images.map((i) => ({ base64: i.base64, mimeType: i.mimeType })),
        note: note.trim(),
        sellerProfile,
        autoCreateScenario: false,
      });
      setAnalysis(res.analysis);
      triggerHaptic("success");
      showToast("截图局势分析完成");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "分析失败", "error");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveReply = async (
    reply: ScreenshotAnalysisResult["suggestedReplies"][number],
    idx: number
  ) => {
    if (savedReplyIdxs[idx]) return;
    try {
      await api.createPlaybookItem({
        tag: reply.tag || "拉回追问",
        title: `截图建议 - ${reply.style}`,
        content: reply.text,
        scenarioNote: "微信截图分析生成",
        source: "screenshot",
      });
      setSavedReplyIdxs((prev) => ({ ...prev, [idx]: true }));
      refreshStorageStats();
      triggerHaptic("success");
      showToast("已保存到话术库");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "收藏失败", "error");
    }
  };

  const handleStartClonedDrill = async () => {
    if (!analysis || startingDrill) return;
    setStartingDrill(true);
    try {
      let targetScenario = clonedScenario;
      if (!targetScenario) {
        const ex = analysis.extractedScenario;
        const created = await api.createScenario({
          ...ex,
          source: "screenshot",
        });
        targetScenario = created.scenario;
        setClonedScenario(targetScenario);
      }
      const { session } = await api.createSession({
        scenarioId: targetScenario.id,
        mode: "training",
        sellerProfile,
      });
      await refreshStorageStats();
      router.replace(`/chat/${session.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "进入演练室失败", "error");
    } finally {
      setStartingDrill(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {!hasApiKey ? (
        <View style={styles.demoWarnCard}>
          <Text style={styles.demoWarnText}>
            当前未填写 Gemini API Key，截图分析会返回离线演示模板，不会真实识别图片内容。
          </Text>
          <Pressable
            style={styles.demoWarnBtn}
            onPress={() =>
              router.push({
                pathname: "/(tabs)/playbook",
                params: { tab: "ai" },
              })
            }
          >
            <Text style={styles.demoWarnBtnText}>去填密钥</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.introCard}>
        <Text style={styles.introTitle}>上传 1 到 5 张微信聊天截图</Text>
        <Text style={styles.introDesc}>
          识别聊天里的报价施压、隐瞒点和对方意图，直接给出一句可发送的回复，也可以还原这位对手进聊天室继续练。
        </Text>

        <View style={styles.pickRow}>
          <Pressable style={styles.pickBtn} onPress={handlePickImages}>
            <ImagePlus size={18} color={theme.colors.gold} />
            <Text style={styles.pickBtnText}>
              从相册选择 ({images.length}/5)
            </Text>
          </Pressable>
          <Pressable style={styles.sampleBtn} onPress={handleLoadSample}>
            <Text style={styles.sampleBtnText}>示例体验</Text>
          </Pressable>
        </View>

        {images.length > 0 ? (
          <View style={styles.thumbGrid}>
            {images.map((img, idx) => (
              <View key={`${idx}-${img.uri.slice(0, 16)}`} style={styles.thumbWrap}>
                <Image source={{ uri: img.uri }} style={styles.thumb} />
                <Pressable
                  style={styles.removeBtn}
                  onPress={() => {
                    setImages((prev) => prev.filter((_, i) => i !== idx));
                    resetAnalysisState();
                  }}
                >
                  <Trash2 size={12} color={theme.colors.onAccent} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={styles.label}>补充背景（选填）</Text>
        <TextInput
          style={styles.input}
          value={note}
          onChangeText={setNote}
          multiline
          placeholder="例如：我想压到 300 台试单，对方刚发语音说不可能..."
          placeholderTextColor={theme.colors.textTertiary}
        />

        <Pressable
          style={[
            styles.analyzeBtn,
            (images.length === 0 || analyzing) && { opacity: 0.6 },
          ]}
          disabled={images.length === 0 || analyzing}
          onPress={handleAnalyze}
        >
          {analyzing ? (
            <ActivityIndicator color={theme.colors.onGold} size="small" />
          ) : (
            <>
              <ScanLine size={16} color={theme.colors.onGold} />
              <Text style={styles.analyzeBtnText}>开始分析</Text>
            </>
          )}
        </Pressable>
      </View>

      {analysis ? (
        <>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>当前情况：{analysis.detectedStage}</Text>
            <Text style={styles.bodyText}>{analysis.situationSummary}</Text>
            <View style={styles.intentBox}>
              <Text style={styles.intentLbl}>对方意图</Text>
              <Text style={styles.intentText}>{analysis.opponentIntent}</Text>
            </View>
            {analysis.riskFlags.map((flag, idx) => (
              <View key={idx} style={styles.riskRow}>
                <View style={styles.riskDot} />
                <Text style={styles.riskLine}>{flag}</Text>
              </View>
            ))}
          </View>

          {analysis.sentenceDecodes.length > 0 ? (
            <>
              <Text style={styles.sectionTitle}>逐句意图解码</Text>
              <View style={styles.decodeList}>
                {analysis.sentenceDecodes.map((item, idx) => {
                  const isUser = item.speaker === "user";
                  return (
                    <View
                      key={`${item.speaker}-${idx}`}
                      style={[
                        styles.decodeCard,
                        isUser ? styles.decodeCardUser : styles.decodeCardOpp,
                      ]}
                    >
                      <View style={styles.decodeHead}>
                        <View
                          style={[
                            styles.speakerPill,
                            isUser
                              ? styles.speakerPillUser
                              : styles.speakerPillOpp,
                          ]}
                        >
                          <Text
                            style={[
                              styles.speakerPillText,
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
                            styles.decodeTagPill,
                            isUser
                              ? styles.decodeTagPillUser
                              : styles.decodeTagPillOpp,
                          ]}
                        >
                          <Text
                            style={[
                              styles.decodeTagText,
                              {
                                color: isUser
                                  ? theme.colors.info
                                  : theme.colors.gold,
                              },
                            ]}
                          >
                            {item.tag}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.decodeQuote}>{item.quote}</Text>
                      <Text
                        style={[
                          styles.decodeIntent,
                          { color: isUser ? theme.colors.infoText : theme.colors.goldText },
                        ]}
                      >
                        {item.intent}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </>
          ) : null}

          <Text style={styles.sectionTitle}>推荐回复（切回微信发送）</Text>
          {analysis.suggestedReplies.map((reply, idx) => {
            const isSaved = Boolean(savedReplyIdxs[idx]);
            return (
              <View key={idx} style={styles.replyCard}>
                <View style={styles.replyHead}>
                  <Text style={styles.replyStyle}>{reply.style}</Text>
                  <Text style={styles.replyTag}>{reply.tag}</Text>
                </View>
                <Text style={styles.replyText}>{reply.text}</Text>
                <Text style={styles.replyWhy}>{reply.rationale}</Text>
                <View style={styles.actionRow}>
                  <Pressable
                    style={styles.copyBtn}
                    onPress={async () => {
                      const ok = await copyText(reply.text);
                      showToast(
                        ok ? "已复制，可切回微信发送" : "复制失败",
                        ok ? "success" : "error"
                      );
                    }}
                  >
                    <Copy size={13} color={theme.colors.onAccent} />
                    <Text style={styles.copyText}>一键复制</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.favBtn,
                      isSaved && { opacity: 0.6 },
                    ]}
                    disabled={isSaved}
                    onPress={() => handleSaveReply(reply, idx)}
                  >
                    <BookmarkPlus size={13} color={theme.colors.gold} />
                    <Text style={styles.favText}>
                      {isSaved ? "已收藏" : "收藏"}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}

          <Text style={styles.sectionTitle}>还原对手继续练</Text>
          <View style={styles.cloneCard}>
            <Text style={styles.cloneTitle}>
              {analysis.extractedScenario.title}
            </Text>
            <Text style={styles.bodyText}>
              {analysis.extractedScenario.opponentName} ·{" "}
              {analysis.extractedScenario.opponentCompany}
            </Text>
            <Pressable
              style={styles.cloneBtn}
              disabled={startingDrill}
              onPress={handleStartClonedDrill}
            >
              {startingDrill ? (
                <ActivityIndicator color={theme.colors.onAccent} size="small" />
              ) : (
                <>
                  <Play size={14} color={theme.colors.onAccent} fill={theme.colors.onAccent} />
                  <Text style={styles.copyText}>一键克隆对手并开练</Text>
                </>
              )}
            </Pressable>
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  content: {
    padding: 16,
    gap: 12,
    paddingBottom: 34,
  },
  demoWarnCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: theme.colors.goldSurface,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  demoWarnText: {
    flex: 1,
    color: theme.colors.gold,
    fontSize: 11.5,
    lineHeight: 16,
  },
  demoWarnBtn: {
    backgroundColor: theme.colors.gold,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  demoWarnBtnText: {
    color: theme.colors.onGold,
    fontSize: 11.5,
    fontWeight: "700",
  },
  introCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    padding: 15,
    gap: 10,
  },
  introTitle: {
    color: theme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "800",
  },
  introDesc: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  pickRow: {
    flexDirection: "row",
    gap: 8,
  },
  pickBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.colors.goldMuted,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    borderRadius: theme.radius.sm,
    paddingVertical: 11,
  },
  pickBtnText: {
    color: theme.colors.gold,
    fontSize: 13,
    fontWeight: "700",
  },
  sampleBtn: {
    justifyContent: "center",
    paddingHorizontal: 14,
    backgroundColor: theme.colors.surfaceRaised,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
  },
  sampleBtnText: {
    color: theme.colors.textPrimary,
    fontSize: 12,
    fontWeight: "600",
  },
  thumbGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  thumbWrap: {
    width: 64,
    height: 64,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: theme.colors.surfaceRaised,
    position: "relative",
  },
  thumb: {
    width: "100%",
    height: "100%",
  },
  removeBtn: {
    position: "absolute",
    top: 3,
    right: 3,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: theme.colors.scrim,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  input: {
    backgroundColor: theme.colors.bgElevated,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.radius.sm,
    color: theme.colors.textPrimary,
    fontSize: 13,
    paddingHorizontal: 10,
    paddingVertical: 9,
    minHeight: 62,
    textAlignVertical: "top",
  },
  analyzeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.colors.gold,
    borderRadius: theme.radius.sm,
    paddingVertical: 12,
    marginTop: 2,
  },
  analyzeBtnText: {
    color: theme.colors.onGold,
    fontSize: 14,
    fontWeight: "800",
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
    gap: 8,
  },
  cardTitle: {
    color: theme.colors.gold,
    fontSize: 14,
    fontWeight: "800",
  },
  bodyText: {
    color: theme.colors.textBody,
    fontSize: 13,
    lineHeight: 19,
  },
  intentBox: {
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.sm,
    padding: 9,
    gap: 2,
  },
  intentLbl: {
    color: theme.colors.textTertiary,
    fontSize: 10,
    fontWeight: "700",
  },
  intentText: {
    color: theme.colors.textPrimary,
    fontSize: 12,
    lineHeight: 17,
  },
  riskRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  riskDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.colors.danger,
    marginTop: 6,
  },
  riskLine: {
    flex: 1,
    color: theme.colors.dangerText,
    fontSize: 12,
    lineHeight: 17,
  },
  sectionTitle: {
    color: theme.colors.textPrimary,
    fontSize: 14,
    fontWeight: "800",
    marginTop: 4,
  },
  decodeList: {
    gap: 8,
  },
  decodeCard: {
    borderRadius: theme.radius.md,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  decodeCardOpp: {
    backgroundColor: theme.colors.goldSurface,
    borderColor: theme.colors.goldBorder,
  },
  decodeCardUser: {
    backgroundColor: theme.colors.infoSurface,
    borderColor: theme.colors.infoBorder,
  },
  decodeHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  speakerPill: {
    borderRadius: theme.radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
  },
  speakerPillOpp: {
    backgroundColor: theme.colors.goldMuted,
    borderColor: theme.colors.goldBorder,
  },
  speakerPillUser: {
    backgroundColor: theme.colors.infoMuted,
    borderColor: theme.colors.infoBorder,
  },
  speakerPillText: {
    fontSize: 10,
    fontWeight: "800",
  },
  decodeTagPill: {
    borderRadius: theme.radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  decodeTagPillOpp: {
    backgroundColor: theme.colors.goldTagBg,
  },
  decodeTagPillUser: {
    backgroundColor: theme.colors.infoTagBg,
  },
  decodeTagText: {
    fontSize: 10,
    fontWeight: "700",
  },
  decodeQuote: {
    color: theme.colors.textPrimary,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
  },
  decodeIntent: {
    fontSize: 12,
    lineHeight: 17,
  },
  replyCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    padding: 13,
    gap: 7,
  },
  replyHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  replyStyle: {
    color: theme.colors.primary,
    fontSize: 13,
    fontWeight: "700",
  },
  replyTag: {
    color: theme.colors.gold,
    fontSize: 10,
    fontWeight: "700",
  },
  replyText: {
    color: theme.colors.textPrimary,
    fontSize: 13,
    lineHeight: 19,
  },
  replyWhy: {
    color: theme.colors.textSecondary,
    fontSize: 11,
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
  },
  copyBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.sm,
    paddingVertical: 9,
  },
  copyText: {
    color: theme.colors.onAccent,
    fontSize: 13,
    fontWeight: "700",
  },
  favBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: theme.colors.goldMuted,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  favText: {
    color: theme.colors.gold,
    fontSize: 12,
    fontWeight: "700",
  },
  cloneCard: {
    backgroundColor: theme.colors.rewriteBg,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.primaryBorder,
    padding: 14,
    gap: 8,
  },
  cloneTitle: {
    color: theme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "800",
  },
  cloneBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.sm,
    paddingVertical: 11,
  },
});
