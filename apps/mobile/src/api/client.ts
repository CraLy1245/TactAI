import {
  analyzeDraftCheck,
  analyzeWeChatScreenshots,
  customizeScenarioChat,
  generateOpponentTurn,
  generateRandomScenario,
  generateReviewReport,
} from "../engine/aiEngine";
import { localStore } from "../engine/localStore";
import type { OpponentReplyBubble } from "../engine/demoEngine";
import type {
  BuilderChatMessage,
  ChatMessage,
  CustomizeChatResult,
  DodgedQuestion,
  DraftCheckResult,
  LocalStorageCounts,
  MessageIntentDecode,
  PlaybookItem,
  RandomScenarioResult,
  ReviewReport,
  Scenario,
  ScreenshotAnalysisResult,
  SellerProfile,
  SessionDetail,
  SessionMode,
  SessionSummary,
  StateDelta,
  StateMetrics,
} from "../types";

export const api = {
  async getScenarios(): Promise<{ scenarios: Scenario[] }> {
    const scenarios = await localStore.getScenarios();
    return { scenarios };
  },

  async createScenario(payload: {
    title: string;
    difficulty: string;
    category: string;
    description: string;
    opponentName: string;
    opponentRole: string;
    opponentCompany: string;
    opponentAvatar?: string;
    persona: string;
    dealContext: string;
    hiddenTraps: string[];
    keyQuestions: string[];
    openingMessages: string[];
    openingIntents?: MessageIntentDecode[];
    initialTrust?: number;
    initialGuard?: number;
    initialConcession?: number;
    initialUrgency?: number;
    source?: "random" | "chat_custom" | "custom" | "screenshot";
  }): Promise<{ scenario: Scenario }> {
    const scenario = await localStore.createScenario(payload);
    return { scenario };
  },

  async generateRandomScenario(payload: {
    difficulty?: string;
    category?: string;
    excludeTitles?: string[];
    sellerProfile?: SellerProfile;
    autoSave?: boolean;
  }): Promise<RandomScenarioResult> {
    const res = await generateRandomScenario({
      difficulty: payload.difficulty,
      category: payload.category,
      excludeTitles: payload.excludeTitles,
      sellerProfile: payload.sellerProfile,
    });
    let saved: Scenario | null = null;
    if (payload.autoSave) {
      saved = await localStore.createScenario({
        ...res.scenario,
        source: "random",
      });
    }
    return {
      draft: res.scenario,
      scenario: saved,
      aiMode: res.aiMode,
      modelUsed: res.modelUsed,
    };
  },

  async customizeScenarioChat(payload: {
    messages: BuilderChatMessage[];
    sellerProfile?: SellerProfile;
    forceGenerate?: boolean;
  }): Promise<{ result: CustomizeChatResult }> {
    const result = await customizeScenarioChat(payload);
    return { result };
  },

  async deleteScenario(id: string): Promise<{ ok: boolean; id: string }> {
    const ok = await localStore.deleteScenario(id);
    if (!ok) {
      throw new Error("未找到要删除的场景");
    }
    return { ok: true, id };
  },

  async analyzeScreenshots(payload: {
    images: Array<{ base64: string; mimeType: string }>;
    note?: string;
    sellerProfile?: SellerProfile;
    autoCreateScenario?: boolean;
  }): Promise<{
    analysis: ScreenshotAnalysisResult;
    scenario: Scenario | null;
  }> {
    if (!payload.images || payload.images.length === 0) {
      throw new Error("请至少选择 1 张微信聊天截图");
    }
    const analysis = await analyzeWeChatScreenshots({
      images: payload.images.slice(0, 5),
      note: payload.note,
      sellerProfile: payload.sellerProfile,
    });
    let scenario: Scenario | null = null;
    if (payload.autoCreateScenario) {
      scenario = await localStore.createScenario({
        ...analysis.extractedScenario,
        source: "screenshot",
      });
    }
    return { analysis, scenario };
  },

  async createSession(payload: {
    scenarioId: string;
    mode?: SessionMode;
    sellerProfile?: SellerProfile;
  }): Promise<{ session: SessionDetail }> {
    const session = await localStore.createSession(payload);
    return { session };
  },

  async getSessions(
    status?: "active" | "completed"
  ): Promise<{ sessions: SessionSummary[] }> {
    const sessions = await localStore.getSessions(status);
    return { sessions };
  },

  async getSession(id: string): Promise<{ session: SessionDetail }> {
    const session = await localStore.getSessionDetail(id);
    return { session };
  },

  async updateSessionMode(
    id: string,
    mode: SessionMode
  ): Promise<{ id: string; mode: SessionMode }> {
    const updated = await localStore.updateSessionMode(id, mode);
    return { id, mode: updated };
  },

  async sendMessage(
    sessionId: string,
    payload: { content: string; sellerProfile?: SellerProfile }
  ): Promise<{
    userMessage: ChatMessage;
    opponentMessages: ChatMessage[];
    metrics: StateMetrics;
    turnResult: {
      user_intent: MessageIntentDecode;
      reply_bubbles: OpponentReplyBubble[];
      reply_messages: string[];
      inner_monologue: string;
      state_delta: StateDelta;
      dodged_questions: DodgedQuestion[];
      stage_status: string;
      aiMode: "gemini" | "demo";
      modelUsed: string;
    };
  }> {
    const trimmed = payload.content.trim();
    if (!trimmed) {
      throw new Error("消息内容不能为空");
    }
    const session = await localStore.getSessionDetail(sessionId);
    const turn = await generateOpponentTurn({
      scenario: session.scenario,
      history: session.messages.map((m) => ({
        role: m.role,
        content: m.content,
        turnIndex: m.turnIndex,
        innerMonologue: m.innerMonologue,
        intentTag: m.intentTag,
        latentIntent: m.latentIntent,
      })),
      userMessage: trimmed,
      currentMetrics: session.metrics,
      sellerProfile: payload.sellerProfile || session.sellerProfile,
    });

    const saved = await localStore.appendTurn({
      sessionId,
      userContent: trimmed,
      userIntent: turn.user_intent,
      replyBubbles: turn.reply_bubbles,
      replyMessages: turn.reply_messages,
      innerMonologue: turn.inner_monologue,
      stateDelta: turn.state_delta,
      dodgedQuestions: turn.dodged_questions,
      stageStatus: turn.stage_status,
      aiMode: turn.aiMode,
    });

    return {
      userMessage: saved.userMessage,
      opponentMessages: saved.opponentMessages,
      metrics: saved.metrics,
      turnResult: turn,
    };
  },

  async generateReview(
    sessionId: string
  ): Promise<{ review: ReviewReport; scenario: Scenario }> {
    const session = await localStore.getSessionDetail(sessionId);
    const report = await generateReviewReport({
      scenario: session.scenario,
      messages: session.messages.map((m) => ({
        role: m.role,
        content: m.content,
        turnIndex: m.turnIndex,
        innerMonologue: m.innerMonologue,
        intentTag: m.intentTag,
        latentIntent: m.latentIntent,
      })),
      finalMetrics: session.metrics,
    });
    return localStore.saveReview({ sessionId, report });
  },

  async draftCheck(payload: {
    draft: string;
    sessionId?: string;
    sellerProfile?: SellerProfile;
  }): Promise<{ result: DraftCheckResult }> {
    const trimmed = payload.draft.trim();
    if (!trimmed) {
      throw new Error("请先输入准备发送的话术草稿");
    }
    let scenario = undefined;
    let history = undefined;
    let dodgedTopics: string[] = [];
    if (payload.sessionId) {
      try {
        const session = await localStore.getSessionDetail(payload.sessionId);
        scenario = session.scenario;
        history = session.messages.map((m) => ({
          role: m.role,
          content: m.content,
          turnIndex: m.turnIndex,
          innerMonologue: m.innerMonologue,
          intentTag: m.intentTag,
          latentIntent: m.latentIntent,
        }));
        dodgedTopics = (session.lastDodgedQuestions || []).map((d) => d.topic);
      } catch {
        // ignore if session missing
      }
    }
    const result = await analyzeDraftCheck({
      draft: trimmed,
      scenario,
      history,
      sellerProfile: payload.sellerProfile,
      dodgedTopics,
    });
    return { result };
  },

  async getPlaybook(tag?: string): Promise<{ items: PlaybookItem[] }> {
    const items = await localStore.getPlaybook(tag);
    return { items };
  },

  async createPlaybookItem(payload: {
    tag: string;
    title: string;
    content: string;
    scenarioNote?: string;
    source?: "custom" | "review" | "screenshot";
  }): Promise<{ item: PlaybookItem }> {
    const item = await localStore.createPlaybookItem(payload);
    return { item };
  },

  async updatePlaybookItem(
    id: string,
    payload: {
      tag?: string;
      title?: string;
      content?: string;
      scenarioNote?: string;
    }
  ): Promise<{ item: PlaybookItem }> {
    const item = await localStore.updatePlaybookItem(id, payload);
    return { item };
  },

  async deletePlaybookItem(id: string): Promise<{ ok: boolean; id: string }> {
    const ok = await localStore.deletePlaybookItem(id);
    return { ok, id };
  },

  getStorageCounts(): Promise<LocalStorageCounts> {
    return localStore.getCounts();
  },

  clearPracticeData(): Promise<void> {
    return localStore.clearPracticeData();
  },
};
