import { useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  Copy,
  Database,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  RotateCcw,
  ShieldAlert,
  SunMoon,
  Trash2,
  UserCheck,
  Wifi,
  X,
} from "lucide-react-native";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../../src/api/client";
import { ConfirmModal } from "../../src/components/ConfirmModal";
import { SegmentedControl } from "../../src/components/SegmentedControl";
import { useAppSettings } from "../../src/context/AppSettingsContext";
import {
  isGeminiConfigured,
  testGeminiConnection,
} from "../../src/engine/aiEngine";
import {
  diagnoseGeminiNetwork,
  isNativeProxyAvailable,
} from "../../src/engine/nativeHttp";
import { PLAYBOOK_TAGS, useAppTheme, useCompactLayout, useThemedStyles, type AppTheme, type ThemeModePreference } from "../../src/theme";
import {
  DEFAULT_AI_CONFIG,
  PROXY_PRESET_OPTIONS,
  type AIConfig,
  type ConnectionTestResult,
  type NetworkDiagnosticReport,
  type NetworkProxyMode,
  type NetworkProxySettings,
  type PlaybookItem,
  type SellerProfile,
} from "../../src/types";
import { copyText, triggerHaptic } from "../../src/utils/native";

type SettingsTab = "playbook" | "ai" | "network" | "profile";

function resolveTabParam(raw?: string | string[]): SettingsTab | null {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (
    val === "playbook" ||
    val === "ai" ||
    val === "network" ||
    val === "profile"
  ) {
    return val;
  }
  return null;
}

export default function PlaybookAndSettingsScreen() {
  const theme = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { padX, cardPad, gap, btnHeight, isShort } = useCompactLayout();
  const {
    aiConfig,
    networkProxy,
    sellerProfile,
    themePreference,
    resolvedThemeMode,
    storageStats,
    setAIConfig,
    setNetworkProxy,
    setSellerProfile,
    setThemePreference,
    refreshStorageStats,
    showToast,
  } = useAppSettings();

  const [section, setSection] = useState<SettingsTab>(
    () => resolveTabParam(params.tab) ?? "playbook"
  );
  const [selectedTag, setSelectedTag] = useState<string>("全部");
  const [items, setItems] = useState<PlaybookItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Sync deep-link tab param (e.g. from Lobby header pill or screenshot banner)
  useEffect(() => {
    const next = resolveTabParam(params.tab);
    if (next) {
      setSection(next);
    }
  }, [params.tab]);

  // Edit / Create modal
  const [editorVisible, setEditorVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<PlaybookItem | null>(null);
  const [formTag, setFormTag] = useState<string>(PLAYBOOK_TAGS[0]);
  const [formTitle, setFormTitle] = useState("");
  const [formContent, setFormContent] = useState("");
  const [formNote, setFormNote] = useState("");
  const [savingItem, setSavingItem] = useState(false);

  // Delete confirms
  const [deleteTarget, setDeleteTarget] = useState<PlaybookItem | null>(null);
  const [clearConfirmVisible, setClearConfirmVisible] = useState(false);

  // Settings drafts (decoupled from playbook tag filtering!)
  const [profileDraft, setProfileDraft] = useState<SellerProfile>(sellerProfile);
  const [aiDraft, setAiDraft] = useState<AIConfig>(aiConfig);
  const [showApiKey, setShowApiKey] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [testingAI, setTestingAI] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<ConnectionTestResult | null>(
    null
  );

  const [proxyDraft, setProxyDraft] =
    useState<NetworkProxySettings>(networkProxy);
  const [portInput, setPortInput] = useState(String(networkProxy.port));
  const [diagnosing, setDiagnosing] = useState(false);
  const [diagReport, setDiagReport] = useState<NetworkDiagnosticReport | null>(
    null
  );

  const nativeProxyReady = isNativeProxyAvailable();
  const hasSavedKey = isGeminiConfigured(aiConfig);
  const isCustomBaseUrl =
    aiDraft.baseUrl.trim() !== "" &&
    aiDraft.baseUrl.trim() !== DEFAULT_AI_CONFIG.baseUrl;

  // Keep drafts synced only when persisted context values actually change
  useEffect(() => {
    setProfileDraft(sellerProfile);
  }, [sellerProfile]);

  useEffect(() => {
    setAiDraft(aiConfig);
  }, [aiConfig]);

  useEffect(() => {
    setProxyDraft(networkProxy);
    setPortInput(String(networkProxy.port));
  }, [networkProxy]);

  const loadItems = useCallback(async () => {
    try {
      const [data] = await Promise.all([
        api.getPlaybook(selectedTag),
        refreshStorageStats(),
      ]);
      setItems(data.items);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [selectedTag, refreshStorageStats]);

  useFocusEffect(
    useCallback(() => {
      loadItems();
    }, [loadItems])
  );

  const openCreateModal = () => {
    setEditingItem(null);
    setFormTag(selectedTag !== "全部" ? selectedTag : PLAYBOOK_TAGS[0]);
    setFormTitle("");
    setFormContent("");
    setFormNote("");
    setEditorVisible(true);
  };

  const openEditModal = (item: PlaybookItem) => {
    setEditingItem(item);
    setFormTag(item.tag);
    setFormTitle(item.title);
    setFormContent(item.content);
    setFormNote(item.scenarioNote || "");
    setEditorVisible(true);
  };

  const handleSaveItem = async () => {
    if (!formTitle.trim() || !formContent.trim()) {
      showToast("请填写话术标题与内容", "warning");
      return;
    }
    setSavingItem(true);
    try {
      if (editingItem) {
        await api.updatePlaybookItem(editingItem.id, {
          tag: formTag,
          title: formTitle.trim(),
          content: formContent.trim(),
          scenarioNote: formNote.trim(),
        });
        showToast("话术已更新");
      } else {
        await api.createPlaybookItem({
          tag: formTag,
          title: formTitle.trim(),
          content: formContent.trim(),
          scenarioNote: formNote.trim(),
          source: "custom",
        });
        showToast("已添加到话术库");
      }
      setEditorVisible(false);
      await loadItems();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存失败", "error");
    } finally {
      setSavingItem(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deletePlaybookItem(deleteTarget.id);
      showToast("已删除该条话术");
      setDeleteTarget(null);
      await loadItems();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "删除失败", "error");
    }
  };

  const handleCopyScript = async (text: string) => {
    const ok = await copyText(text);
    triggerHaptic("light");
    showToast(
      ok ? "已复制，可切回真微信发送" : "复制失败，请长按手动复制",
      ok ? "success" : "error"
    );
  };

  const handleSaveProfile = async () => {
    await setSellerProfile(profileDraft);
    showToast("卖家身份名片已保存");
  };

  const persistAIConfig = async (nextDraft: AIConfig, silent = false) => {
    const clean: AIConfig = {
      apiKey: nextDraft.apiKey.trim(),
      baseUrl: nextDraft.baseUrl.trim() || DEFAULT_AI_CONFIG.baseUrl,
      fastModel: nextDraft.fastModel.trim() || DEFAULT_AI_CONFIG.fastModel,
      reasoningModel:
        nextDraft.reasoningModel.trim() || DEFAULT_AI_CONFIG.reasoningModel,
      allowDemoFallback: nextDraft.allowDemoFallback,
    };
    await setAIConfig(clean);
    setAiDraft(clean);
    if (!silent) {
      showToast(
        clean.apiKey
          ? "Gemini 配置已保存"
          : clean.allowDemoFallback
            ? "已保存（当前为本地演示模式）"
            : "已保存（未填密钥且已关闭演示）"
      );
    }
    return clean;
  };

  const handleTestAIConnection = async () => {
    if (testingAI) return;
    setTestingAI(true);
    setAiTestResult(null);
    const clean = await persistAIConfig(aiDraft, true);
    try {
      const res = await testGeminiConnection(clean);
      setAiTestResult(res);
      if (res.ok) {
        triggerHaptic("success");
        showToast("Gemini 接口连通正常");
      } else {
        triggerHaptic("warning");
        showToast("连通测试未通过", "error");
      }
    } finally {
      setTestingAI(false);
    }
  };

  const updateProxyDraft = async (patch: Partial<NetworkProxySettings>) => {
    const next: NetworkProxySettings = {
      ...proxyDraft,
      ...patch,
    };
    setProxyDraft(next);
    if (patch.port !== undefined) {
      setPortInput(String(patch.port));
    }
    await setNetworkProxy(next);
  };

  const handleRunDiagnostics = async () => {
    setDiagnosing(true);
    setDiagReport(null);
    const parsedPort = parseInt(portInput, 10);
    const safeProxy: NetworkProxySettings = {
      ...proxyDraft,
      host: proxyDraft.host.trim() || "127.0.0.1",
      port:
        Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535
          ? parsedPort
          : 3066,
    };
    await setNetworkProxy(safeProxy);
    const savedAi = await persistAIConfig(aiDraft, true);

    try {
      const report = await diagnoseGeminiNetwork(savedAi, safeProxy);
      setDiagReport(report);
      if (report.geoBlocked) {
        triggerHaptic("warning");
        showToast("节点触发地区限制，请切换节点", "warning");
      } else if (report.steps.some((s) => s.ok)) {
        triggerHaptic("success");
        showToast("已找到可用网络通道");
      } else {
        showToast("未探测到可用通道", "error");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "诊断失败", "error");
    } finally {
      setDiagnosing(false);
    }
  };

  const handleApplyRecommended = async () => {
    if (!diagReport?.recommendedProxy) return;
    const rec = diagReport.recommendedProxy;
    await updateProxyDraft({
      mode: "custom",
      host: rec.host,
      port: rec.port,
      protocol: rec.protocol,
    });
    showToast(`已切换为推荐代理 ${rec.host}:${rec.port}`);
  };

  const handleClearPracticeData = async () => {
    await api.clearPracticeData();
    setClearConfirmVisible(false);
    await loadItems();
    showToast("已清空本地练习记录");
  };

  return (
    <View style={styles.screen}>
      {/* Single-Row Merged 4-Tab Header (modeled on Numa SettingsView) */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, 10) + (isShort ? 2 : 6),
            paddingHorizontal: padX,
          },
        ]}
      >
        <SegmentedControl<SettingsTab>
          size="sm"
          value={section}
          onChange={setSection}
          items={[
            { id: "playbook", label: "话术" },
            {
              id: "ai",
              label: "模型",
              dot: hasSavedKey ? "emerald" : "gold",
            },
            { id: "network", label: "网络" },
            { id: "profile", label: "我的" },
          ]}
        />
      </View>

      {section === "playbook" ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: padX, gap },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tagRow}
          >
            {["全部", ...PLAYBOOK_TAGS].map((tag) => {
              const active = selectedTag === tag;
              return (
                <Pressable
                  key={tag}
                  style={[styles.tagPill, active && styles.tagPillActive]}
                  onPress={() => setSelectedTag(tag)}
                >
                  <Text
                    style={[styles.tagText, active && styles.tagTextActive]}
                  >
                    {tag}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable style={styles.addBanner} onPress={openCreateModal}>
            <Plus size={15} color={theme.colors.primary} />
            <Text style={styles.addBannerText}>新增自定义实战话术</Text>
          </Pressable>

          {loading ? (
            <ActivityIndicator
              color={theme.colors.primary}
              style={{ marginTop: 24 }}
            />
          ) : items.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>该分类下暂无话术</Text>
            </View>
          ) : (
            items.map((item) => (
              <View key={item.id} style={[styles.card, { padding: cardPad }]}>
                <View style={styles.scriptHeader}>
                  <View style={styles.scriptBadge}>
                    <Text style={styles.scriptBadgeText}>{item.tag}</Text>
                  </View>
                  <Text style={styles.scriptTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <View style={styles.iconActions}>
                    <Pressable onPress={() => openEditModal(item)} hitSlop={8}>
                      <Edit3 size={15} color={theme.colors.textSecondary} />
                    </Pressable>
                    <Pressable onPress={() => setDeleteTarget(item)} hitSlop={8}>
                      <Trash2 size={15} color={theme.colors.textTertiary} />
                    </Pressable>
                  </View>
                </View>

                <Text style={styles.scriptBody}>{item.content}</Text>
                {item.scenarioNote ? (
                  <Text style={styles.scriptNote}>{item.scenarioNote}</Text>
                ) : null}

                <Pressable
                  style={styles.copyFullBtn}
                  onPress={() => handleCopyScript(item.content)}
                >
                  <Copy size={13} color={theme.colors.onAccent} />
                  <Text style={styles.copyFullText}>一键复制去微信发送</Text>
                </Pressable>
              </View>
            ))
          )}
        </ScrollView>
      ) : section === "ai" ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: padX, gap },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Active Mode Status Banner */}
          <View
            style={[
              styles.statusCard,
              aiDraft.apiKey.trim()
                ? styles.statusCardOnline
                : aiDraft.allowDemoFallback
                  ? styles.statusCardDemo
                  : styles.statusCardOff,
            ]}
          >
            <View style={styles.statusHead}>
              <KeyRound
                size={15}
                color={
                  aiDraft.apiKey.trim()
                    ? theme.colors.primary
                    : aiDraft.allowDemoFallback
                      ? theme.colors.gold
                      : theme.colors.danger
                }
              />
              <Text style={styles.statusTitle}>
                {aiDraft.apiKey.trim()
                  ? "在线 Gemini 直连模式"
                  : aiDraft.allowDemoFallback
                    ? "当前使用本地演示引擎"
                    : "未填写密钥且已关闭演示"}
              </Text>
            </View>
            <Text style={styles.statusSub}>
              {aiDraft.apiKey.trim()
                ? "所有对话、把关、截图识别和复盘都会通过 Gemini 官方接口实时计算，密钥仅保存在本机。"
                : aiDraft.allowDemoFallback
                  ? "留空 API Key 时默认由内置 demoEngine.ts 提供离线模拟，所以不填 Key 也可练完全部流程。填入 Gemini Key 后自动切为真模型。"
                  : "请填写有效的 Gemini API Key，或在下方高级设置重新开启本地演示模式。"}
            </Text>
          </View>

          {/* Numa-style Inline Label-Left / Input-Right Card */}
          <View style={[styles.card, { padding: cardPad, gap: 10 }]}>
            <View style={styles.inlineRow}>
              <Text style={styles.inlineLabel}>API Key</Text>
              <View style={styles.secretWrap}>
                <TextInput
                  style={[styles.inlineInput, styles.secretInput]}
                  value={aiDraft.apiKey}
                  onChangeText={(v) => {
                    setAiTestResult(null);
                    setAiDraft({ ...aiDraft, apiKey: v });
                  }}
                  secureTextEntry={!showApiKey}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="AIza... 留空走本地演示"
                  placeholderTextColor={theme.colors.textTertiary}
                />
                <Pressable
                  style={styles.eyeInlineBtn}
                  onPress={() => setShowApiKey((prev) => !prev)}
                  accessibilityLabel="切换密钥显示"
                >
                  {showApiKey ? (
                    <EyeOff size={15} color={theme.colors.textSecondary} />
                  ) : (
                    <Eye size={15} color={theme.colors.textSecondary} />
                  )}
                </Pressable>
              </View>
            </View>

            <View style={styles.inlineRow}>
              <Text style={styles.inlineLabel}>快速模型</Text>
              <TextInput
                style={[styles.inlineInput, styles.flex]}
                value={aiDraft.fastModel}
                onChangeText={(v) => {
                  setAiTestResult(null);
                  setAiDraft({ ...aiDraft, fastModel: v });
                }}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="gemini-helium"
                placeholderTextColor={theme.colors.textTertiary}
              />
            </View>

            <View style={styles.inlineRow}>
              <Text style={styles.inlineLabel}>复盘模型</Text>
              <TextInput
                style={[styles.inlineInput, styles.flex]}
                value={aiDraft.reasoningModel}
                onChangeText={(v) => {
                  setAiTestResult(null);
                  setAiDraft({ ...aiDraft, reasoningModel: v });
                }}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="gemini-4-neon"
                placeholderTextColor={theme.colors.textTertiary}
              />
            </View>

            {/* Collapsible Advanced Settings */}
            <View style={styles.advDivider}>
              <Pressable
                style={styles.advHeader}
                onPress={() => setAdvancedOpen((prev) => !prev)}
              >
                <View style={styles.advTitleWrap}>
                  <Text style={styles.advTitle}>高级设置</Text>
                  {isCustomBaseUrl ? (
                    <View style={styles.advBadge}>
                      <Text style={styles.advBadgeText}>已改地址</Text>
                    </View>
                  ) : null}
                  {!aiDraft.allowDemoFallback ? (
                    <View style={styles.advBadgeWarn}>
                      <Text style={styles.advBadgeWarnText}>已关演示</Text>
                    </View>
                  ) : null}
                </View>
                <ChevronDown
                  size={15}
                  color={theme.colors.textSecondary}
                  style={
                    advancedOpen
                      ? { transform: [{ rotate: "180deg" }] }
                      : undefined
                  }
                />
              </Pressable>

              {advancedOpen ? (
                <View style={styles.advBody}>
                  <View style={styles.advLabelRow}>
                    <Text style={styles.label}>接口根地址 Base URL</Text>
                    <Pressable
                      style={styles.resetLink}
                      onPress={() => {
                        setAiTestResult(null);
                        setAiDraft({
                          ...aiDraft,
                          baseUrl: DEFAULT_AI_CONFIG.baseUrl,
                        });
                      }}
                    >
                      <RotateCcw size={11} color={theme.colors.textSecondary} />
                      <Text style={styles.resetLinkText}>恢复默认</Text>
                    </Pressable>
                  </View>
                  <TextInput
                    style={styles.input}
                    value={aiDraft.baseUrl}
                    onChangeText={(v) => {
                      setAiTestResult(null);
                      setAiDraft({ ...aiDraft, baseUrl: v });
                    }}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="https://generativelanguage.googleapis.com"
                    placeholderTextColor={theme.colors.textTertiary}
                  />

                  <View style={styles.switchRow}>
                    <View style={styles.switchTextWrap}>
                      <Text style={styles.switchTitle}>
                        未填密钥时启用本地演示引擎
                      </Text>
                      <Text style={styles.switchDesc}>
                        切换后立即生效，关闭后未填密钥会提示错误
                      </Text>
                    </View>
                    <Switch
                      value={aiDraft.allowDemoFallback}
                      onValueChange={(val) => {
                        const next = { ...aiDraft, allowDemoFallback: val };
                        setAiDraft(next);
                        persistAIConfig(next, true).then(() => {
                          showToast(
                            val ? "已开启本地演示模式" : "已关闭本地演示模式",
                            "info"
                          );
                        });
                      }}
                      trackColor={{
                        false: theme.colors.trackBg,
                        true: theme.colors.primary,
                      }}
                      thumbColor={theme.colors.onAccent}
                    />
                  </View>
                </View>
              ) : null}
            </View>

            {/* Dual Action Row */}
            <View style={styles.dualBtnRow}>
              <Pressable
                style={[
                  styles.secondaryActionBtn,
                  { height: btnHeight },
                  testingAI && { opacity: 0.7 },
                ]}
                disabled={testingAI}
                onPress={handleTestAIConnection}
              >
                {testingAI ? (
                  <ActivityIndicator
                    size="small"
                    color={theme.colors.info}
                  />
                ) : (
                  <>
                    <Activity size={14} color={theme.colors.info} />
                    <Text style={styles.secondaryActionText}>测试连通</Text>
                  </>
                )}
              </Pressable>

              <Pressable
                style={[styles.primaryActionBtn, { height: btnHeight }]}
                onPress={() => persistAIConfig(aiDraft)}
              >
                <Text style={styles.saveBtnText}>保存配置</Text>
              </Pressable>
            </View>

            {aiTestResult ? (
              <View
                style={[
                  styles.testResultBox,
                  aiTestResult.ok
                    ? styles.testResultOk
                    : styles.testResultErr,
                ]}
              >
                {aiTestResult.ok ? (
                  <CheckCircle2 size={15} color={theme.colors.primary} />
                ) : (
                  <ShieldAlert size={15} color={theme.colors.danger} />
                )}
                <View style={styles.flex}>
                  <Text
                    style={[
                      styles.testResultTitle,
                      {
                        color: aiTestResult.ok
                          ? theme.colors.primary
                          : theme.colors.danger,
                      },
                    ]}
                  >
                    {aiTestResult.ok ? "连通成功" : "连通失败"} · {aiTestResult.model}
                  </Text>
                  <Text style={styles.testResultMsg}>
                    {aiTestResult.message}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>
        </ScrollView>
      ) : section === "network" ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: padX, gap },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.card, { padding: cardPad, gap: 10 }]}>
            <View style={styles.cardHead}>
              <Wifi size={16} color={theme.colors.info} />
              <Text style={styles.cardTitle}>网络代理与连通诊断</Text>
              <View style={styles.modeChip}>
                <Text style={styles.modeChipText}>
                  {proxyDraft.mode === "auto"
                    ? "自动探测"
                    : proxyDraft.mode === "custom"
                      ? `${proxyDraft.protocol.toUpperCase()} :${proxyDraft.port}`
                      : "纯直连"}
                </Text>
              </View>
            </View>

            <Text style={styles.cardSub}>
              {proxyDraft.mode === "auto"
                ? "Android APK 内置纯 TCP 通道，自动探测本机 Karing (3066/3067)、Clash (7890)、v2rayNG (10809/10808)、NekoBox (2080) 与 VPN TUN 直连。"
                : proxyDraft.mode === "custom"
                  ? "固定经由指定本机代理端口发起请求，适合代理软件未开启 TUN 时直接走混合端口。"
                  : "只通过纯 TCP 直连，不探测本机代理端口，适合已确认 VPN 全局 TUN 接管的环境。"}
            </Text>

            {!nativeProxyReady ? (
              <View style={styles.hintBox}>
                <Text style={styles.hintText}>
                  当前为网页预览或 Expo Go 环境，网络请求走系统 fetch。安装本仓库构建的 Android APK 后自动启用原生纯 TCP 与代理端口探测。
                </Text>
              </View>
            ) : null}

            <SegmentedControl<NetworkProxyMode>
              size="sm"
              value={proxyDraft.mode}
              onChange={(mode) => updateProxyDraft({ mode })}
              items={[
                { id: "auto", label: "自动探测" },
                { id: "custom", label: "手动代理" },
                { id: "direct", label: "纯直连" },
              ]}
            />

            {proxyDraft.mode === "custom" ? (
              <View style={styles.proxyBox}>
                <Text style={styles.label}>常用代理预设</Text>
                <View style={styles.presetWrap}>
                  {PROXY_PRESET_OPTIONS.map((preset) => {
                    const active =
                      proxyDraft.host === preset.host &&
                      proxyDraft.port === preset.port &&
                      proxyDraft.protocol === preset.protocol;
                    return (
                      <Pressable
                        key={`${preset.protocol}-${preset.port}`}
                        style={[
                          styles.presetChip,
                          active && styles.presetChipActive,
                        ]}
                        onPress={() =>
                          updateProxyDraft({
                            host: preset.host,
                            port: preset.port,
                            protocol: preset.protocol,
                          })
                        }
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            active && styles.presetChipTextActive,
                          ]}
                        >
                          {preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.protoRow}>
                  <Text style={styles.label}>代理协议</Text>
                  <SegmentedControl<"http" | "socks">
                    size="sm"
                    style={{ width: 150 }}
                    value={proxyDraft.protocol}
                    onChange={(protocol) => updateProxyDraft({ protocol })}
                    items={[
                      { id: "http", label: "HTTP" },
                      { id: "socks", label: "SOCKS5" },
                    ]}
                  />
                </View>

                <View style={styles.hostPortRow}>
                  <TextInput
                    style={[styles.input, styles.hostInput]}
                    value={proxyDraft.host}
                    onChangeText={(v) =>
                      setProxyDraft({ ...proxyDraft, host: v })
                    }
                    onBlur={() =>
                      updateProxyDraft({
                        host: proxyDraft.host.trim() || "127.0.0.1",
                      })
                    }
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="127.0.0.1"
                    placeholderTextColor={theme.colors.textTertiary}
                  />
                  <TextInput
                    style={[styles.input, styles.portInput]}
                    value={portInput}
                    keyboardType="number-pad"
                    onChangeText={(v) => setPortInput(v.replace(/[^0-9]/g, ""))}
                    onBlur={() => {
                      const parsed = parseInt(portInput, 10);
                      if (
                        Number.isInteger(parsed) &&
                        parsed >= 1 &&
                        parsed <= 65535
                      ) {
                        updateProxyDraft({ port: parsed });
                      } else {
                        setPortInput(String(proxyDraft.port));
                      }
                    }}
                    placeholder="3066"
                    placeholderTextColor={theme.colors.textTertiary}
                  />
                </View>
              </View>
            ) : null}

            <Pressable
              style={[
                styles.testBtn,
                { height: btnHeight },
                diagnosing && { opacity: 0.7 },
              ]}
              disabled={diagnosing}
              onPress={handleRunDiagnostics}
            >
              {diagnosing ? (
                <ActivityIndicator size="small" color={theme.colors.onAccent} />
              ) : (
                <>
                  <Activity size={15} color={theme.colors.onAccent} />
                  <Text style={styles.saveBtnText}>一键网络诊断</Text>
                </>
              )}
            </Pressable>

            {diagReport ? (
              <View style={styles.diagBox}>
                {diagReport.geoBlocked ? (
                  <View style={styles.geoWarnBox}>
                    <ShieldAlert size={16} color={theme.colors.gold} />
                    <Text style={styles.geoWarnText}>
                      已连上 Google 服务器，但当前代理节点 IP 触发地区限制，请在代理软件切换到日本、美国或新加坡节点。
                    </Text>
                  </View>
                ) : null}

                <Text style={styles.diagSummary}>{diagReport.summary}</Text>

                <View style={styles.stepList}>
                  {diagReport.steps.map((step, idx) => (
                    <View
                      key={`${step.channel}-${idx}`}
                      style={[
                        styles.stepRow,
                        idx > 0 && styles.stepRowBorder,
                      ]}
                    >
                      <View
                        style={[
                          styles.stepDot,
                          {
                            backgroundColor: step.ok
                              ? theme.colors.primary
                              : step.geoBlocked
                                ? theme.colors.gold
                                : theme.colors.danger,
                          },
                        ]}
                      />
                      <View style={styles.stepMain}>
                        <Text style={styles.stepChannel} numberOfLines={1}>
                          {step.channel}
                        </Text>
                        <Text style={styles.stepDetail}>{step.detail}</Text>
                      </View>
                      <Text style={styles.stepLatency}>{step.elapsedMs}ms</Text>
                    </View>
                  ))}
                </View>

                {diagReport.recommendedProxy ? (
                  <Pressable
                    style={styles.applyRecBtn}
                    onPress={handleApplyRecommended}
                  >
                    <Text style={styles.applyRecText}>
                      应用推荐代理 ({diagReport.recommendedProxy.host}:
                      {diagReport.recommendedProxy.port})
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: padX, gap },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Seller Profile Card */}
          <View style={[styles.card, { padding: cardPad, gap: 9 }]}>
            <View style={styles.cardHead}>
              <UserCheck size={16} color={theme.colors.primary} />
              <Text style={styles.cardTitle}>卖家身份名片</Text>
            </View>
            <Text style={styles.cardSub}>
              练习和生成建议话术时，会自动带入这里的身份信息。
            </Text>

            <View style={styles.fieldRow}>
              <View style={styles.fieldHalf}>
                <Text style={styles.label}>称呼</Text>
                <TextInput
                  style={styles.input}
                  value={profileDraft.name}
                  onChangeText={(v) =>
                    setProfileDraft({ ...profileDraft, name: v })
                  }
                  placeholder="例如：林总"
                  placeholderTextColor={theme.colors.textTertiary}
                />
              </View>
              <View style={styles.fieldHalf}>
                <Text style={styles.label}>所在城市</Text>
                <TextInput
                  style={styles.input}
                  value={profileDraft.city}
                  onChangeText={(v) =>
                    setProfileDraft({ ...profileDraft, city: v })
                  }
                  placeholder="例如：深圳"
                  placeholderTextColor={theme.colors.textTertiary}
                />
              </View>
            </View>

            <View style={styles.inlineRow}>
              <Text style={styles.inlineLabel}>公司团队</Text>
              <TextInput
                style={[styles.inlineInput, styles.flex]}
                value={profileDraft.company}
                onChangeText={(v) =>
                  setProfileDraft({ ...profileDraft, company: v })
                }
                placeholder="例如：星途跨境科技"
                placeholderTextColor={theme.colors.textTertiary}
              />
            </View>

            <View style={styles.inlineRow}>
              <Text style={styles.inlineLabel}>主营类目</Text>
              <TextInput
                style={[styles.inlineInput, styles.flex]}
                value={profileDraft.category}
                onChangeText={(v) =>
                  setProfileDraft({ ...profileDraft, category: v })
                }
                placeholder="例如：亚马逊美亚家居小家电"
                placeholderTextColor={theme.colors.textTertiary}
              />
            </View>

            <View style={styles.inlineRow}>
              <Text style={styles.inlineLabel}>体量背书</Text>
              <TextInput
                style={[styles.inlineInput, styles.flex]}
                value={profileDraft.monthlyVolume}
                onChangeText={(v) =>
                  setProfileDraft({ ...profileDraft, monthlyVolume: v })
                }
                placeholder="例如：核心链接月销3000多台"
                placeholderTextColor={theme.colors.textTertiary}
              />
            </View>

            <Pressable
              style={[styles.saveBtn, { height: btnHeight }]}
              onPress={handleSaveProfile}
            >
              <Text style={styles.saveBtnText}>保存身份名片</Text>
            </Pressable>
          </View>

          {/* Theme Appearance Card */}
          <View style={[styles.card, { padding: cardPad, gap: 10 }]}>
            <View style={styles.cardHead}>
              <SunMoon size={16} color={theme.colors.gold} />
              <Text style={styles.cardTitle}>外观主题</Text>
              <View style={styles.versionPill}>
                <Text style={styles.versionText}>
                  {resolvedThemeMode === "dark" ? "当前深色" : "当前浅色"}
                </Text>
              </View>
            </View>
            <Text style={styles.cardSub}>
              {themePreference === "system"
                ? `当前跟随系统：${resolvedThemeMode === "dark" ? "深色模式" : "浅色模式"}`
                : `已手动锁定为${themePreference === "dark" ? "深色模式" : "浅色模式"}`}
            </Text>
            <SegmentedControl<ThemeModePreference>
              size="sm"
              value={themePreference}
              onChange={(mode) => {
                setThemePreference(mode);
                showToast(
                  mode === "system"
                    ? "已设为跟随系统外观"
                    : mode === "light"
                      ? "已切换为浅色模式"
                      : "已切换为深色模式",
                  "info"
                );
              }}
              items={[
                { id: "system", label: "跟随系统" },
                { id: "light", label: "浅色" },
                { id: "dark", label: "深色" },
              ]}
            />
          </View>

          {/* Local Data Storage Card */}
          <View style={[styles.card, { padding: cardPad, gap: 10 }]}>
            <View style={styles.cardHead}>
              <Database size={16} color={theme.colors.textSecondary} />
              <Text style={styles.cardTitle}>本机数据管理</Text>
              <View style={styles.versionPill}>
                <Text style={styles.versionText}>TactAI v1.1.1</Text>
              </View>
            </View>
            <Text style={styles.cardSub}>
              全部场景、聊天记录、复盘报告与话术仅存本机。卸载前可手动复制导出常用话术。
            </Text>

            <View style={styles.statsStrip}>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{storageStats.scenarios}</Text>
                <Text style={styles.statLbl}>场景</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{storageStats.sessions}</Text>
                <Text style={styles.statLbl}>会话</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{storageStats.reports}</Text>
                <Text style={styles.statLbl}>复盘</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{storageStats.playbook}</Text>
                <Text style={styles.statLbl}>话术</Text>
              </View>
            </View>

            <Pressable
              style={styles.dangerOutlineBtn}
              onPress={() => setClearConfirmVisible(true)}
            >
              <Trash2 size={14} color={theme.colors.danger} />
              <Text style={styles.dangerOutlineText}>
                清空练习记录（保留话术与配置）
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      )}

      {/* Create / Edit Playbook Modal (KeyboardAvoiding) */}
      <Modal
        visible={editorVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditorVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior="padding"
        >
          <Pressable
            style={styles.modalScrim}
            onPress={() => setEditorVisible(false)}
          />
          <View
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom, 16) + 8 },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingItem ? "编辑话术" : "新增实战话术"}
              </Text>
              <Pressable onPress={() => setEditorVisible(false)} hitSlop={8}>
                <X size={20} color={theme.colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalBody}
            >
              <Text style={styles.label}>场景标签</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.tagRow}
              >
                {PLAYBOOK_TAGS.map((tag) => {
                  const active = formTag === tag;
                  return (
                    <Pressable
                      key={tag}
                      style={[styles.tagPill, active && styles.tagPillActive]}
                      onPress={() => setFormTag(tag)}
                    >
                      <Text
                        style={[styles.tagText, active && styles.tagTextActive]}
                      >
                        {tag}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={styles.label}>标题</Text>
              <TextInput
                style={styles.input}
                value={formTitle}
                onChangeText={setFormTitle}
                placeholder="例如：私模厂查专利追问句"
                placeholderTextColor={theme.colors.textTertiary}
              />

              <Text style={styles.label}>话术正文</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={formContent}
                onChangeText={setFormContent}
                multiline
                textAlignVertical="top"
                placeholder="输入可直接复制到微信发送的话术..."
                placeholderTextColor={theme.colors.textTertiary}
              />

              <Text style={styles.label}>适用备注（选填）</Text>
              <TextInput
                style={styles.input}
                value={formNote}
                onChangeText={setFormNote}
                placeholder="例如：对方回避认证问题时发送"
                placeholderTextColor={theme.colors.textTertiary}
              />

              <Pressable
                style={[
                  styles.saveBtn,
                  { height: btnHeight, marginTop: 8 },
                  savingItem && { opacity: 0.7 },
                ]}
                disabled={savingItem}
                onPress={handleSaveItem}
              >
                <Text style={styles.saveBtnText}>
                  {savingItem ? "保存中..." : "保存话术"}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <ConfirmModal
        visible={Boolean(deleteTarget)}
        title="删除话术"
        message={`确定要删除 ${deleteTarget?.title || ""} 吗？删除后无法恢复。`}
        confirmText="删除"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <ConfirmModal
        visible={clearConfirmVisible}
        title="清空本地练习记录"
        message="将删除本机保存的所有场景、模拟聊天记录和复盘报告，话术库、身份名片和模型代理配置会保留。"
        confirmText="确认清空"
        destructive
        onCancel={() => setClearConfirmVisible(false)}
        onConfirm={handleClearPracticeData}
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
    paddingBottom: 10,
  },
  scrollContent: {
    paddingBottom: 28,
  },
  tagRow: {
    gap: 8,
    paddingVertical: 2,
  },
  tagPill: {
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tagPillActive: {
    backgroundColor: theme.colors.primaryMuted,
    borderColor: theme.colors.primary,
  },
  tagText: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  tagTextActive: {
    color: theme.colors.primary,
  },
  addBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: theme.colors.primaryBorder,
    backgroundColor: theme.colors.primaryMuted,
    borderRadius: theme.radius.md,
    paddingVertical: 10,
  },
  addBannerText: {
    color: theme.colors.primary,
    fontSize: 13,
    fontWeight: "700",
  },
  emptyBox: {
    paddingVertical: 30,
    alignItems: "center",
  },
  emptyText: {
    color: theme.colors.textTertiary,
    fontSize: 13,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 8,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cardTitle: {
    color: theme.colors.textPrimary,
    fontSize: 14.5,
    fontWeight: "700",
    flex: 1,
  },
  cardSub: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  scriptHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  scriptBadge: {
    backgroundColor: theme.colors.goldMuted,
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  scriptBadgeText: {
    color: theme.colors.gold,
    fontSize: 10,
    fontWeight: "700",
  },
  scriptTitle: {
    color: theme.colors.textPrimary,
    fontSize: 14,
    fontWeight: "700",
    flex: 1,
  },
  iconActions: {
    flexDirection: "row",
    gap: 12,
  },
  scriptBody: {
    color: theme.colors.textBody,
    fontSize: 13,
    lineHeight: 20,
  },
  scriptNote: {
    color: theme.colors.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  copyFullBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.colors.bubbleUser,
    borderRadius: theme.radius.md,
    paddingVertical: 9,
    marginTop: 2,
  },
  copyFullText: {
    color: theme.colors.onAccent,
    fontSize: 12.5,
    fontWeight: "700",
  },
  statusCard: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    padding: 13,
    gap: 5,
  },
  statusCardOnline: {
    backgroundColor: theme.colors.primaryMuted,
    borderColor: theme.colors.primaryBorder,
  },
  statusCardDemo: {
    backgroundColor: theme.colors.goldSurface,
    borderColor: theme.colors.goldBorder,
  },
  statusCardOff: {
    backgroundColor: theme.colors.dangerMuted,
    borderColor: theme.colors.dangerBorder,
  },
  statusHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  statusTitle: {
    color: theme.colors.textPrimary,
    fontSize: 13.5,
    fontWeight: "700",
  },
  statusSub: {
    color: theme.colors.textSecondary,
    fontSize: 11.5,
    lineHeight: 17,
  },
  inlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  inlineLabel: {
    width: 60,
    color: theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  inlineInput: {
    height: 38,
    backgroundColor: theme.colors.bgElevated,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.radius.md,
    color: theme.colors.textPrimary,
    fontSize: 13,
    paddingHorizontal: 11,
  },
  secretWrap: {
    flex: 1,
    position: "relative",
    justifyContent: "center",
  },
  secretInput: {
    paddingRight: 38,
  },
  eyeInlineBtn: {
    position: "absolute",
    right: 4,
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  advDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
    paddingTop: 8,
    marginTop: 2,
    gap: 8,
  },
  advHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 2,
  },
  advTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  advTitle: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  advBadge: {
    backgroundColor: theme.colors.surfaceRaised,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  advBadgeText: {
    color: theme.colors.textSecondary,
    fontSize: 10,
    fontWeight: "600",
  },
  advBadgeWarn: {
    backgroundColor: theme.colors.dangerMuted,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  advBadgeWarnText: {
    color: theme.colors.danger,
    fontSize: 10,
    fontWeight: "700",
  },
  advBody: {
    gap: 8,
    paddingTop: 2,
  },
  advLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  resetLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  resetLinkText: {
    color: theme.colors.textSecondary,
    fontSize: 11,
  },
  dualBtnRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  secondaryActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.infoMuted,
    borderWidth: 1,
    borderColor: theme.colors.infoBorder,
  },
  secondaryActionText: {
    color: theme.colors.info,
    fontSize: 13,
    fontWeight: "700",
  },
  primaryActionBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary,
  },
  testResultBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 10,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    marginTop: 2,
  },
  testResultOk: {
    backgroundColor: theme.colors.primaryMuted,
    borderColor: theme.colors.primaryBorder,
  },
  testResultErr: {
    backgroundColor: theme.colors.dangerMuted,
    borderColor: theme.colors.dangerBorder,
  },
  testResultTitle: {
    fontSize: 12,
    fontWeight: "700",
  },
  testResultMsg: {
    color: theme.colors.textSecondary,
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 1,
  },
  modeChip: {
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surfaceRaised,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  modeChipText: {
    color: theme.colors.textSecondary,
    fontSize: 10,
    fontWeight: "700",
  },
  versionPill: {
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  versionText: {
    color: theme.colors.textSecondary,
    fontSize: 10.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  fieldRow: {
    flexDirection: "row",
    gap: 10,
  },
  fieldHalf: {
    flex: 1,
    gap: 5,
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
    borderRadius: theme.radius.md,
    color: theme.colors.textPrimary,
    fontSize: 13.5,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 4,
  },
  switchTextWrap: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    color: theme.colors.textPrimary,
    fontSize: 12.5,
    fontWeight: "600",
  },
  switchDesc: {
    color: theme.colors.textTertiary,
    fontSize: 11,
  },
  textArea: {
    minHeight: 92,
  },
  saveBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.md,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  testBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.colors.info,
    borderRadius: theme.radius.md,
    marginTop: 2,
  },
  saveBtnText: {
    color: theme.colors.onAccent,
    fontSize: 13.5,
    fontWeight: "700",
  },
  hintBox: {
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 10,
  },
  hintText: {
    color: theme.colors.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  proxyBox: {
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 12,
    gap: 8,
  },
  presetWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
  },
  presetChipActive: {
    backgroundColor: theme.colors.primaryMuted,
    borderColor: theme.colors.primary,
  },
  presetChipText: {
    color: theme.colors.textSecondary,
    fontSize: 11,
    fontWeight: "600",
  },
  presetChipTextActive: {
    color: theme.colors.primary,
  },
  protoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  hostPortRow: {
    flexDirection: "row",
    gap: 8,
  },
  hostInput: {
    flex: 1,
  },
  portInput: {
    width: 90,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  diagBox: {
    backgroundColor: theme.colors.bgElevated,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.radius.md,
    padding: 12,
    gap: 10,
    marginTop: 2,
  },
  geoWarnBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: theme.colors.goldMuted,
    borderWidth: 1,
    borderColor: theme.colors.goldBorder,
    borderRadius: theme.radius.sm,
    padding: 9,
  },
  geoWarnText: {
    color: theme.colors.gold,
    fontSize: 11,
    lineHeight: 16,
    flex: 1,
  },
  diagSummary: {
    color: theme.colors.textPrimary,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "600",
  },
  stepList: {
    gap: 6,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingTop: 6,
  },
  stepRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
  stepDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 5,
  },
  stepMain: {
    flex: 1,
    gap: 2,
  },
  stepChannel: {
    color: theme.colors.textPrimary,
    fontSize: 12,
    fontWeight: "600",
  },
  stepDetail: {
    color: theme.colors.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  stepLatency: {
    color: theme.colors.textTertiary,
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
  applyRecBtn: {
    backgroundColor: theme.colors.info,
    borderRadius: theme.radius.md,
    paddingVertical: 9,
    alignItems: "center",
  },
  applyRecText: {
    color: theme.colors.onAccent,
    fontSize: 12,
    fontWeight: "700",
  },
  statsStrip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: 10,
  },
  statBox: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  statDivider: {
    width: 1,
    height: 22,
    backgroundColor: theme.colors.border,
  },
  statNum: {
    color: theme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  statLbl: {
    color: theme.colors.textSecondary,
    fontSize: 10.5,
  },
  dangerOutlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: theme.colors.dangerBorder,
    backgroundColor: theme.colors.dangerMuted,
    borderRadius: theme.radius.md,
    paddingVertical: 10,
    marginTop: 2,
  },
  dangerOutlineText: {
    color: theme.colors.danger,
    fontSize: 12.5,
    fontWeight: "700",
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  modalScrim: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: theme.colors.scrim,
  },
  modalCard: {
    backgroundColor: theme.colors.surfaceHero,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: theme.colors.borderLight,
    paddingHorizontal: 16,
    paddingTop: 14,
    maxHeight: "86%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  modalTitle: {
    color: theme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  modalBody: {
    gap: 8,
    paddingBottom: 6,
  },
});
