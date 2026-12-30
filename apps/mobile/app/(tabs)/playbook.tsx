import { useFocusEffect } from "expo-router";
import {
  Activity,
  Copy,
  Database,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  ShieldAlert,
  Trash2,
  UserCheck,
  Wifi,
  X,
} from "lucide-react-native";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../../src/api/client";
import { ConfirmModal } from "../../src/components/ConfirmModal";
import { useAppSettings } from "../../src/context/AppSettingsContext";
import {
  diagnoseGeminiNetwork,
  isNativeProxyAvailable,
} from "../../src/engine/nativeHttp";
import { PLAYBOOK_TAGS, theme } from "../../src/theme";
import {
  DEFAULT_AI_CONFIG,
  PROXY_PRESET_OPTIONS,
  type AIConfig,
  type LocalStorageCounts,
  type NetworkDiagnosticReport,
  type NetworkProxyMode,
  type NetworkProxySettings,
  type PlaybookItem,
  type SellerProfile,
} from "../../src/types";
import { copyText, triggerHaptic } from "../../src/utils/native";

export default function PlaybookAndSettingsScreen() {
  const {
    aiConfig,
    networkProxy,
    sellerProfile,
    setAIConfig,
    setNetworkProxy,
    setSellerProfile,
    showToast,
  } = useAppSettings();

  const [section, setSection] = useState<"playbook" | "settings">("playbook");
  const [selectedTag, setSelectedTag] = useState<string>("全部");
  const [items, setItems] = useState<PlaybookItem[]>([]);
  const [loading, setLoading] = useState(true);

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

  // Settings drafts
  const [profileDraft, setProfileDraft] = useState<SellerProfile>(sellerProfile);
  const [aiDraft, setAiDraft] = useState<AIConfig>(aiConfig);
  const [showApiKey, setShowApiKey] = useState(false);
  const [proxyDraft, setProxyDraft] =
    useState<NetworkProxySettings>(networkProxy);
  const [portInput, setPortInput] = useState(String(networkProxy.port));
  const [diagnosing, setDiagnosing] = useState(false);
  const [diagReport, setDiagReport] = useState<NetworkDiagnosticReport | null>(
    null
  );
  const [counts, setCounts] = useState<LocalStorageCounts>({
    scenarios: 0,
    sessions: 0,
    reports: 0,
    playbook: 0,
  });

  const nativeProxyReady = isNativeProxyAvailable();

  const loadItems = useCallback(async () => {
    try {
      const [data, localCounts] = await Promise.all([
        api.getPlaybook(selectedTag),
        api.getStorageCounts(),
      ]);
      setItems(data.items);
      setCounts(localCounts);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [selectedTag]);

  useFocusEffect(
    useCallback(() => {
      loadItems();
      setProfileDraft(sellerProfile);
      setAiDraft(aiConfig);
      setProxyDraft(networkProxy);
      setPortInput(String(networkProxy.port));
    }, [loadItems, sellerProfile, aiConfig, networkProxy])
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

  const handleSaveAIConfig = async () => {
    const clean: AIConfig = {
      apiKey: aiDraft.apiKey.trim(),
      baseUrl: aiDraft.baseUrl.trim() || DEFAULT_AI_CONFIG.baseUrl,
      fastModel: aiDraft.fastModel.trim() || DEFAULT_AI_CONFIG.fastModel,
      reasoningModel:
        aiDraft.reasoningModel.trim() || DEFAULT_AI_CONFIG.reasoningModel,
      allowDemoFallback: aiDraft.allowDemoFallback,
    };
    await setAIConfig(clean);
    setAiDraft(clean);
    showToast(
      clean.apiKey ? "Gemini 本地配置已保存" : "已保存（当前使用本地演示模式）"
    );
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
    setProxyDraft(safeProxy);
    setPortInput(String(safeProxy.port));

    try {
      const report = await diagnoseGeminiNetwork(aiDraft, safeProxy);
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
    <View style={styles.container}>
      {/* Segmented Control */}
      <View style={styles.segmentWrap}>
        <View style={styles.segment}>
          <Pressable
            style={[
              styles.segBtn,
              section === "playbook" && styles.segBtnActive,
            ]}
            onPress={() => setSection("playbook")}
          >
            <Text
              style={[
                styles.segText,
                section === "playbook" && styles.segTextActive,
              ]}
            >
              个人话术库
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.segBtn,
              section === "settings" && styles.segBtnActive,
            ]}
            onPress={() => setSection("settings")}
          >
            <Text
              style={[
                styles.segText,
                section === "settings" && styles.segTextActive,
              ]}
            >
              名片与设置
            </Text>
          </Pressable>
        </View>
      </View>

      {section === "playbook" ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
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
            <Plus size={16} color={theme.colors.primary} />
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
              <View key={item.id} style={styles.scriptCard}>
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
                  <Copy size={14} color="#FFFFFF" />
                  <Text style={styles.copyFullText}>一键复制去微信发送</Text>
                </Pressable>
              </View>
            ))
          )}
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Seller Profile Card */}
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <UserCheck size={17} color={theme.colors.primary} />
              <Text style={styles.cardTitle}>我的卖家身份名片</Text>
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

            <Text style={styles.label}>公司或团队名称</Text>
            <TextInput
              style={styles.input}
              value={profileDraft.company}
              onChangeText={(v) =>
                setProfileDraft({ ...profileDraft, company: v })
              }
              placeholder="例如：星途跨境科技"
              placeholderTextColor={theme.colors.textTertiary}
            />

            <Text style={styles.label}>主营平台与类目</Text>
            <TextInput
              style={styles.input}
              value={profileDraft.category}
              onChangeText={(v) =>
                setProfileDraft({ ...profileDraft, category: v })
              }
              placeholder="例如：亚马逊美亚家居小家电"
              placeholderTextColor={theme.colors.textTertiary}
            />

            <Text style={styles.label}>体量与背书补充</Text>
            <TextInput
              style={styles.input}
              value={profileDraft.monthlyVolume}
              onChangeText={(v) =>
                setProfileDraft({ ...profileDraft, monthlyVolume: v })
              }
              placeholder="例如：核心链接月销3000+台"
              placeholderTextColor={theme.colors.textTertiary}
            />

            <Pressable style={styles.saveBtn} onPress={handleSaveProfile}>
              <Text style={styles.saveBtnText}>保存身份名片</Text>
            </Pressable>
          </View>

          {/* Local Gemini API Settings */}
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <KeyRound size={17} color={theme.colors.gold} />
              <Text style={styles.cardTitle}>本地模型与 Gemini 密钥</Text>
              <View
                style={[
                  styles.modeChip,
                  aiDraft.apiKey.trim()
                    ? styles.modeChipOk
                    : styles.modeChipDemo,
                ]}
              >
                <Text
                  style={[
                    styles.modeChipText,
                    aiDraft.apiKey.trim()
                      ? { color: theme.colors.primary }
                      : { color: theme.colors.gold },
                  ]}
                >
                  {aiDraft.apiKey.trim() ? "在线 Gemini" : "本地演示"}
                </Text>
              </View>
            </View>
            <Text style={styles.cardSub}>
              全部功能直接在手机本地运行，不依赖电脑或外部后端。填写 Gemini API Key 后直连官方接口；密钥仅保存在本机。
            </Text>

            <Text style={styles.label}>Gemini API Key</Text>
            <View style={styles.secretRow}>
              <TextInput
                style={[styles.input, styles.secretInput]}
                value={aiDraft.apiKey}
                onChangeText={(v) => setAiDraft({ ...aiDraft, apiKey: v })}
                secureTextEntry={!showApiKey}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="AIza... 或留空使用本地演示模式"
                placeholderTextColor={theme.colors.textTertiary}
              />
              <Pressable
                style={styles.eyeBtn}
                onPress={() => setShowApiKey((prev) => !prev)}
                accessibilityLabel="切换密钥显示"
              >
                {showApiKey ? (
                  <EyeOff size={16} color={theme.colors.textSecondary} />
                ) : (
                  <Eye size={16} color={theme.colors.textSecondary} />
                )}
              </Pressable>
            </View>

            <Text style={styles.label}>接口地址（一般保持默认）</Text>
            <TextInput
              style={styles.input}
              value={aiDraft.baseUrl}
              onChangeText={(v) => setAiDraft({ ...aiDraft, baseUrl: v })}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="https://generativelanguage.googleapis.com"
              placeholderTextColor={theme.colors.textTertiary}
            />

            <View style={styles.fieldRow}>
              <View style={styles.fieldHalf}>
                <Text style={styles.label}>快速模型</Text>
                <TextInput
                  style={styles.input}
                  value={aiDraft.fastModel}
                  onChangeText={(v) => setAiDraft({ ...aiDraft, fastModel: v })}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="gemini-helium"
                  placeholderTextColor={theme.colors.textTertiary}
                />
              </View>
              <View style={styles.fieldHalf}>
                <Text style={styles.label}>复盘模型</Text>
                <TextInput
                  style={styles.input}
                  value={aiDraft.reasoningModel}
                  onChangeText={(v) =>
                    setAiDraft({ ...aiDraft, reasoningModel: v })
                  }
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="gemini-4-neon"
                  placeholderTextColor={theme.colors.textTertiary}
                />
              </View>
            </View>

            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <Text style={styles.switchTitle}>未填密钥时启用本地演示引擎</Text>
                <Text style={styles.switchDesc}>
                  开启后无需网络也可离线练完所有流程
                </Text>
              </View>
              <Switch
                value={aiDraft.allowDemoFallback}
                onValueChange={(val) =>
                  setAiDraft({ ...aiDraft, allowDemoFallback: val })
                }
                trackColor={{ false: "#3A3A3A", true: theme.colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <Pressable style={styles.saveBtn} onPress={handleSaveAIConfig}>
              <Text style={styles.saveBtnText}>保存模型配置</Text>
            </Pressable>
          </View>

          {/* Native Proxy Settings & Network Diagnostics (adapted from Numa) */}
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Wifi size={17} color={theme.colors.info} />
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
                ? "Android APK 内置纯 TCP 通道，自动探测本机 Karing (3066 或 3067)、Clash (7890)、v2rayNG (10809 或 10808)、NekoBox (2080) 与 VPN TUN 直连。"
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

            <View style={styles.segment}>
              {(
                [
                  { id: "auto", label: "自动探测" },
                  { id: "custom", label: "手动代理" },
                  { id: "direct", label: "纯直连" },
                ] as Array<{ id: NetworkProxyMode; label: string }>
              ).map((item) => {
                const active = proxyDraft.mode === item.id;
                return (
                  <Pressable
                    key={item.id}
                    style={[styles.segBtn, active && styles.segBtnActive]}
                    onPress={() => updateProxyDraft({ mode: item.id })}
                  >
                    <Text
                      style={[styles.segText, active && styles.segTextActive]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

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
                  <View style={styles.protoToggle}>
                    {(["http", "socks"] as const).map((proto) => {
                      const active = proxyDraft.protocol === proto;
                      return (
                        <Pressable
                          key={proto}
                          style={[
                            styles.protoBtn,
                            active && styles.protoBtnActive,
                          ]}
                          onPress={() => updateProxyDraft({ protocol: proto })}
                        >
                          <Text
                            style={[
                              styles.protoText,
                              active && styles.protoTextActive,
                            ]}
                          >
                            {proto === "http" ? "HTTP" : "SOCKS5"}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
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
              style={[styles.testBtn, diagnosing && { opacity: 0.7 }]}
              disabled={diagnosing}
              onPress={handleRunDiagnostics}
            >
              {diagnosing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Activity size={15} color="#FFFFFF" />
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

          {/* Local Data Storage Card */}
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Database size={17} color={theme.colors.textSecondary} />
              <Text style={styles.cardTitle}>本机数据管理</Text>
            </View>
            <Text style={styles.cardSub}>
              所有场景、聊天记录、复盘报告与话术都保存在本机，卸载 App 前可手动复制导出常用话术。
            </Text>

            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{counts.scenarios}</Text>
                <Text style={styles.statLbl}>场景</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{counts.sessions}</Text>
                <Text style={styles.statLbl}>会话</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{counts.reports}</Text>
                <Text style={styles.statLbl}>复盘</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{counts.playbook}</Text>
                <Text style={styles.statLbl}>话术</Text>
              </View>
            </View>

            <Pressable
              style={styles.dangerOutlineBtn}
              onPress={() => setClearConfirmVisible(true)}
            >
              <Trash2 size={14} color={theme.colors.danger} />
              <Text style={styles.dangerOutlineText}>
                清空本地练习记录（保留话术库与配置）
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      )}

      {/* Create / Edit Modal */}
      <Modal
        visible={editorVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditorVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setEditorVisible(false)}
        >
          <Pressable
            style={styles.modalCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingItem ? "编辑话术" : "新增实战话术"}
              </Text>
              <Pressable onPress={() => setEditorVisible(false)}>
                <X size={20} color={theme.colors.textSecondary} />
              </Pressable>
            </View>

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
              style={[styles.saveBtn, savingItem && { opacity: 0.7 }]}
              disabled={savingItem}
              onPress={handleSaveItem}
            >
              <Text style={styles.saveBtnText}>
                {savingItem ? "保存中..." : "保存话术"}
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  flex: {
    flex: 1,
  },
  segmentWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
    backgroundColor: theme.colors.bg,
  },
  segment: {
    flexDirection: "row",
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: 3,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
  },
  segBtnActive: {
    backgroundColor: theme.colors.surfaceRaised,
  },
  segText: {
    color: theme.colors.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  segTextActive: {
    color: theme.colors.primary,
    fontWeight: "700",
  },
  scrollContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 32,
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
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primaryMuted,
    borderRadius: theme.radius.md,
    paddingVertical: 11,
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
  scriptCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 13,
    gap: 8,
  },
  scriptHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  scriptBadge: {
    backgroundColor: theme.colors.goldMuted,
    borderRadius: 4,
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
    color: "#E3E3E3",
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
    borderRadius: theme.radius.sm,
    paddingVertical: 9,
    marginTop: 2,
  },
  copyFullText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 15,
    gap: 8,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cardTitle: {
    color: theme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "700",
    flex: 1,
  },
  modeChip: {
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surfaceRaised,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  modeChipOk: {
    backgroundColor: theme.colors.primaryMuted,
  },
  modeChipDemo: {
    backgroundColor: theme.colors.goldMuted,
  },
  modeChipText: {
    color: theme.colors.textSecondary,
    fontSize: 10,
    fontWeight: "700",
  },
  cardSub: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 2,
  },
  fieldRow: {
    flexDirection: "row",
    gap: 10,
  },
  fieldHalf: {
    flex: 1,
    gap: 6,
  },
  label: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  input: {
    backgroundColor: theme.colors.bgElevated,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.radius.sm,
    color: theme.colors.textPrimary,
    fontSize: 14,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  secretRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  secretInput: {
    flex: 1,
  },
  eyeBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.bgElevated,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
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
    fontSize: 13,
    fontWeight: "600",
  },
  switchDesc: {
    color: theme.colors.textTertiary,
    fontSize: 11,
  },
  textArea: {
    minHeight: 88,
  },
  saveBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.sm,
    paddingVertical: 11,
    alignItems: "center",
    marginTop: 6,
  },
  testBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#2563EB",
    borderRadius: theme.radius.sm,
    paddingVertical: 11,
    marginTop: 6,
  },
  saveBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  hintBox: {
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.sm,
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
  protoToggle: {
    flexDirection: "row",
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 2,
    width: 140,
  },
  protoBtn: {
    flex: 1,
    paddingVertical: 5,
    borderRadius: 6,
    alignItems: "center",
  },
  protoBtnActive: {
    backgroundColor: theme.colors.surfaceRaised,
  },
  protoText: {
    color: theme.colors.textSecondary,
    fontSize: 11,
    fontWeight: "600",
  },
  protoTextActive: {
    color: theme.colors.textPrimary,
    fontWeight: "700",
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
  },
  diagBox: {
    backgroundColor: theme.colors.bgElevated,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.radius.md,
    padding: 12,
    gap: 10,
    marginTop: 4,
  },
  geoWarnBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: theme.colors.goldMuted,
    borderWidth: 1,
    borderColor: "rgba(245,158,11,0.35)",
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
    borderTopWidth: 1,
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
    backgroundColor: "#2563EB",
    borderRadius: theme.radius.sm,
    paddingVertical: 9,
    alignItems: "center",
  },
  applyRecText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  statsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
  },
  statBox: {
    flex: 1,
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: 10,
    alignItems: "center",
    gap: 2,
  },
  statNum: {
    color: theme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
  statLbl: {
    color: theme.colors.textSecondary,
    fontSize: 11,
  },
  dangerOutlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "rgba(250,81,81,0.4)",
    backgroundColor: theme.colors.dangerMuted,
    borderRadius: theme.radius.sm,
    paddingVertical: 10,
    marginTop: 4,
  },
  dangerOutlineText: {
    color: theme.colors.danger,
    fontSize: 12,
    fontWeight: "700",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: theme.colors.bgElevated,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: theme.colors.borderLight,
    padding: 16,
    gap: 8,
    paddingBottom: 26,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  modalTitle: {
    color: theme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "700",
  },
});
