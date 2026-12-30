import { router } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../src/api/client";
import { useAppSettings } from "../src/context/AppSettingsContext";
import { theme } from "../src/theme";

const DIFFICULTIES = ["进阶", "高压", "地狱级", "自定义"];

export default function ScenarioCreateScreen() {
  const { apiBaseUrl, sellerProfile, showToast } = useAppSettings();
  const [title, setTitle] = useState("");
  const [difficulty, setDifficulty] = useState("进阶");
  const [opponentName, setOpponentName] = useState("");
  const [opponentRole, setOpponentRole] = useState("销售经理");
  const [opponentCompany, setOpponentCompany] = useState("");
  const [dealContext, setDealContext] = useState("");
  const [traps, setTraps] = useState("");
  const [opening, setOpening] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!title.trim() || !opponentName.trim() || !dealContext.trim()) {
      showToast("请填写剧本名称、对手称呼与谈判背景", "warning");
      return;
    }

    setSubmitting(true);
    try {
      const { scenario } = await api.createScenario(apiBaseUrl, {
        title: title.trim(),
        difficulty,
        category: "自定义供应链谈判",
        description: dealContext.trim().slice(0, 120),
        opponentName: opponentName.trim(),
        opponentRole: opponentRole.trim() || "销售经理",
        opponentCompany: opponentCompany.trim() || "自定义供应商工厂",
        persona: `${opponentName.trim()}，${opponentRole.trim() || "工厂销售"}。说话简短口语化，像微信日常聊天，注重单量、利润和防抄板。`,
        dealContext: dealContext.trim(),
        hiddenTraps: traps
          .split(/\n|；|;/)
          .map((s) => s.trim())
          .filter(Boolean),
        keyQuestions: [],
        openingMessages: opening.trim()
          ? opening
              .split(/\n/)
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 2)
          : ["你好，这款常规起订量不低，你先说下店铺体量吧"],
        source: "custom",
      });

      const { session } = await api.createSession(apiBaseUrl, {
        scenarioId: scenario.id,
        mode: "training",
        sellerProfile,
      });

      showToast("已创建副本并进入模拟室");
      router.replace(`/chat/${session.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "创建失败", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.label}>副本名称 *</Text>
      <TextInput
        style={styles.input}
        value={title}
        onChangeText={setTitle}
        placeholder="例如：义乌模具厂加急交期博弈"
        placeholderTextColor={theme.colors.textTertiary}
      />

      <Text style={styles.label}>难度分级</Text>
      <View style={styles.diffRow}>
        {DIFFICULTIES.map((d) => {
          const active = difficulty === d;
          return (
            <Pressable
              key={d}
              style={[styles.diffPill, active && styles.diffPillActive]}
              onPress={() => setDifficulty(d)}
            >
              <Text style={[styles.diffText, active && styles.diffTextActive]}>
                {d}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.row}>
        <View style={styles.half}>
          <Text style={styles.label}>对手称呼 *</Text>
          <TextInput
            style={styles.input}
            value={opponentName}
            onChangeText={setOpponentName}
            placeholder="例如：张老板"
            placeholderTextColor={theme.colors.textTertiary}
          />
        </View>
        <View style={styles.half}>
          <Text style={styles.label}>职位</Text>
          <TextInput
            style={styles.input}
            value={opponentRole}
            onChangeText={setOpponentRole}
            placeholder="销售总监"
            placeholderTextColor={theme.colors.textTertiary}
          />
        </View>
      </View>

      <Text style={styles.label}>工厂名称</Text>
      <TextInput
        style={styles.input}
        value={opponentCompany}
        onChangeText={setOpponentCompany}
        placeholder="例如：佛山某智能家电工厂"
        placeholderTextColor={theme.colors.textTertiary}
      />

      <Text style={styles.label}>产品与谈判背景 *</Text>
      <TextInput
        style={[styles.input, styles.area]}
        value={dealContext}
        onChangeText={setDealContext}
        multiline
        textAlignVertical="top"
        placeholder="填入MOQ、报价、限价、交期和你的核心目标..."
        placeholderTextColor={theme.colors.textTertiary}
      />

      <Text style={styles.label}>隐藏底牌/陷阱（每行一条，选填）</Text>
      <TextInput
        style={[styles.input, styles.area]}
        value={traps}
        onChangeText={setTraps}
        multiline
        textAlignVertical="top"
        placeholder="例如：专利其实还在申请中&#10;淡季实际可以降价10%"
        placeholderTextColor={theme.colors.textTertiary}
      />

      <Text style={styles.label}>对手开场白（每行一条，最多2条）</Text>
      <TextInput
        style={[styles.input, styles.area]}
        value={opening}
        onChangeText={setOpening}
        multiline
        textAlignVertical="top"
        placeholder="你好，这款常规2000起订&#10;先说说你们预计首批拿多少？"
        placeholderTextColor={theme.colors.textTertiary}
      />

      <Pressable
        style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
        disabled={submitting}
        onPress={handleSubmit}
      >
        {submitting ? (
          <ActivityIndicator color="#FFFFFF" size="small" />
        ) : (
          <Text style={styles.submitText}>创建副本并立刻开练</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  content: {
    padding: 16,
    gap: 8,
    paddingBottom: 34,
  },
  row: {
    flexDirection: "row",
    gap: 10,
  },
  half: {
    flex: 1,
    gap: 6,
  },
  label: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 4,
  },
  input: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.radius.sm,
    color: theme.colors.textPrimary,
    fontSize: 14,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  area: {
    minHeight: 78,
  },
  diffRow: {
    flexDirection: "row",
    gap: 8,
    marginVertical: 2,
  },
  diffPill: {
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  diffPillActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primaryMuted,
  },
  diffText: {
    color: theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  diffTextActive: {
    color: theme.colors.primary,
  },
  submitBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.sm,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 10,
  },
  submitText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});
