import { useFocusEffect } from "expo-router";
import {
  CheckCircle2,
  Copy,
  Edit3,
  Plus,
  Server,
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
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../../src/api/client";
import { ConfirmModal } from "../../src/components/ConfirmModal";
import { useAppSettings } from "../../src/context/AppSettingsContext";
import { PLAYBOOK_TAGS, theme } from "../../src/theme";
import type { HealthResponse, PlaybookItem, SellerProfile } from "../../src/types";
import { copyText, triggerHaptic } from "../../src/utils/native";

export default function PlaybookAndSettingsScreen() {
  const {
    apiBaseUrl,
    sellerProfile,
    setApiBaseUrl,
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

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<PlaybookItem | null>(null);

  // Settings form
  const [profileDraft, setProfileDraft] = useState<SellerProfile>(sellerProfile);
  const [urlDraft, setUrlDraft] = useState(apiBaseUrl);
  const [testingHealth, setTestingHealth] = useState(false);
  const [healthResult, setHealthResult] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    try {
      const data = await api.getPlaybook(apiBaseUrl, selectedTag);
      setItems(data.items);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, selectedTag]);

  useFocusEffect(
    useCallback(() => {
      loadItems();
      setProfileDraft(sellerProfile);
      setUrlDraft(apiBaseUrl);
    }, [loadItems, sellerProfile, apiBaseUrl])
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
        await api.updatePlaybookItem(apiBaseUrl, editingItem.id, {
          tag: formTag,
          title: formTitle.trim(),
          content: formContent.trim(),
          scenarioNote: formNote.trim(),
        });
        showToast("话术已更新");
      } else {
        await api.createPlaybookItem(apiBaseUrl, {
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
      await api.deletePlaybookItem(apiBaseUrl, deleteTarget.id);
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
    showToast(ok ? "已复制，可切回真微信发送" : "复制失败，请长按手动复制", ok ? "success" : "error");
  };

  const handleSaveProfile = async () => {
    await setSellerProfile(profileDraft);
    showToast("卖家身份名片已保存");
  };

  const handleSaveUrlAndTest = async () => {
    const cleaned = urlDraft.trim().replace(/\/+$/, "");
    await setApiBaseUrl(cleaned);
    setTestingHealth(true);
    setHealthError(null);
    setHealthResult(null);
    try {
      const res = await api.health(cleaned);
      setHealthResult(res);
      showToast(
        res.geminiConfigured
          ? "后端与 Gemini API 连通正常"
          : "后端连通正常（当前为演示引擎）",
        "success"
      );
    } catch (err) {
      setHealthError(err instanceof Error ? err.message : "无法连接到该地址");
      showToast("连通性测试失败", "error");
    } finally {
      setTestingHealth(false);
    }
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
            <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 24 }} />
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
                  onChangeText={(v) => setProfileDraft({ ...profileDraft, name: v })}
                  placeholder="例如：林总"
                  placeholderTextColor={theme.colors.textTertiary}
                />
              </View>
              <View style={styles.fieldHalf}>
                <Text style={styles.label}>所在城市</Text>
                <TextInput
                  style={styles.input}
                  value={profileDraft.city}
                  onChangeText={(v) => setProfileDraft({ ...profileDraft, city: v })}
                  placeholder="例如：深圳"
                  placeholderTextColor={theme.colors.textTertiary}
                />
              </View>
            </View>

            <Text style={styles.label}>公司/团队名称</Text>
            <TextInput
              style={styles.input}
              value={profileDraft.company}
              onChangeText={(v) => setProfileDraft({ ...profileDraft, company: v })}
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

            <Text style={styles.label}>体量/背书补充</Text>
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

          {/* Backend API & Gemini Diagnostics */}
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Server size={17} color={theme.colors.gold} />
              <Text style={styles.cardTitle}>后端与 Gemini 连接设置</Text>
            </View>
            <Text style={styles.cardSub}>
              真机使用 Expo Go 联调时，请填入电脑局域网 IP，例如 http://192.168.1.8:3001
            </Text>

            <Text style={styles.label}>API_BASE_URL</Text>
            <TextInput
              style={styles.input}
              value={urlDraft}
              onChangeText={setUrlDraft}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="http://localhost:3001"
              placeholderTextColor={theme.colors.textTertiary}
            />

            <Pressable
              style={[styles.testBtn, testingHealth && { opacity: 0.7 }]}
              disabled={testingHealth}
              onPress={handleSaveUrlAndTest}
            >
              {testingHealth ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Wifi size={15} color="#FFFFFF" />
                  <Text style={styles.saveBtnText}>测试后端与 Gemini 连通性</Text>
                </>
              )}
            </Pressable>

            {healthResult ? (
              <View style={styles.diagOk}>
                <View style={styles.diagRow}>
                  <CheckCircle2 size={15} color={theme.colors.primary} />
                  <Text style={styles.diagTitle}>
                    服务在线 · 数据库正常（{healthResult.scenarioCount} 个剧本）
                  </Text>
                </View>
                <Text style={styles.diagLine}>
                  运行模式：
                  {healthResult.geminiConfigured
                    ? "在线 Gemini API"
                    : "本地演示模式（在 apps/api/.env 配置 GEMINI_API_KEY 后切换在线模型）"}
                </Text>
                <Text style={styles.diagLine}>
                  快速模型：{healthResult.models.fast} · 复盘模型：
                  {healthResult.models.reasoning}
                </Text>
              </View>
            ) : null}

            {healthError ? (
              <View style={styles.diagErr}>
                <Text style={styles.diagErrText}>连接失败：{healthError}</Text>
              </View>
            ) : null}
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
    paddingBottom: 30,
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
  },
  cardSub: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 4,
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
  diagOk: {
    backgroundColor: theme.colors.primaryMuted,
    borderWidth: 1,
    borderColor: "rgba(7,193,96,0.35)",
    borderRadius: theme.radius.md,
    padding: 11,
    gap: 4,
    marginTop: 4,
  },
  diagRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  diagTitle: {
    color: theme.colors.primary,
    fontSize: 13,
    fontWeight: "700",
  },
  diagLine: {
    color: "#C8E8D6",
    fontSize: 12,
    lineHeight: 17,
  },
  diagErr: {
    backgroundColor: theme.colors.dangerMuted,
    borderRadius: theme.radius.md,
    padding: 11,
    marginTop: 4,
  },
  diagErrText: {
    color: theme.colors.danger,
    fontSize: 12,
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
