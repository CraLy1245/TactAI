import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  clamp,
  type ChatMessage,
  type DodgedQuestion,
  type LocalStorageCounts,
  type MessageIntentDecode,
  type PlaybookItem,
  type ReviewReport,
  type Scenario,
  type SellerProfile,
  type SessionDetail,
  type SessionMode,
  type SessionStatus,
  type SessionSummary,
  type StateDelta,
  type StateMetrics,
} from "../types";
import type { OpponentReplyBubble } from "./demoEngine";
import {
  alignOpeningIntents,
  getMessageIntentDecode,
  inferOpponentSentenceIntent,
} from "./intentDecoder";

const KEYS = {
  scenarios: "@tactai/db/scenarios",
  sessions: "@tactai/db/sessions",
  messages: "@tactai/db/messages",
  reviews: "@tactai/db/reviews",
  playbook: "@tactai/db/playbook",
  seeded: "@tactai/db/seeded_v2",
};

const LEGACY_KEYS: Record<string, string> = {
  [KEYS.scenarios]: "@dealforge/db/scenarios",
  [KEYS.sessions]: "@dealforge/db/sessions",
  [KEYS.messages]: "@dealforge/db/messages",
  [KEYS.reviews]: "@dealforge/db/reviews",
  [KEYS.playbook]: "@dealforge/db/playbook",
  [KEYS.seeded]: "@dealforge/db/seeded_v2",
};

interface StoredSession {
  id: string;
  scenarioId: string;
  mode: SessionMode;
  status: SessionStatus;
  stageStatus: string;
  metrics: StateMetrics;
  lastDelta: StateDelta | null;
  lastDodgedQuestions: DodgedQuestion[];
  turnCount: number;
  sellerProfile?: SellerProfile;
  createdAt: string;
  updatedAt: string;
}

const PRESET_PLAYBOOK_SEED: Array<
  Pick<PlaybookItem, "tag" | "title" | "content" | "scenarioNote" | "source">
> = [
  {
    tag: "开场背书",
    title: "表明真实卖家身份",
    content:
      "陈总你好，我们在深圳南山，做了4年美亚家居小家电，主力款现在月销3000多台。这次找新品不是来比价套资料的，主要是想给下个季度补一条线。方便先对两个基础合规问题，合适我们就直接拍样。",
    scenarioNote: "刚加私模厂微信、对方防备心重时发送，先说明自己是谁。",
    source: "preset",
  },
  {
    tag: "拿样话术",
    title: "付费拿样并抵扣大货",
    content:
      "理解你们私模保护，资料和底价先不急。我这边先按零售价拍2台寄到深圳公司测一下，大概测5天，后面大货落地再把样品费抵货款。你看今天顺丰能发吗？",
    scenarioNote: "用付费拿样打破僵局，避免第一轮就直接硬砍起订量。",
    source: "preset",
  },
  {
    tag: "拉回追问",
    title: "把跳过的问题问清楚",
    content:
      "好的，报价和交期我记下了。不过我刚问的美国外观专利和华氏度切换你还没回，这两个我们内部审核必须过。方便给个准话吗，专利是已经下证还是在申请中，认证首页遮住敏感信息发我核对一下就行。",
    scenarioNote: "工厂打太极跳过专利、认证或美规参数时发这句。",
    source: "preset",
  },
  {
    tag: "淡季砍 MOQ",
    title: "用返单计划换小批试单",
    content:
      "林经理，最近淡季车间也在找活干，咱们先把货跑起来。首单1000台我这边资金压得比较紧，你看这样行不行，先按300台用你们现有的标准彩盒做，咱们把300、500、1000三档价签好。跑通了60天内我直接补1000台。尾款按第三方AQL 2.5验货合格当天结清，你看能排吗？",
    scenarioNote: "用现有包装、返单预期和验货标准给工厂台阶。",
    source: "preset",
  },
  {
    tag: "体面撤退",
    title: "谈不拢先留联系方式",
    content:
      "明白你们现在的起订政策，确实跟我们这期试销节奏差一点。先不耽误你忙，我把你备注在备选供应商里，等后续起量或者你们淡季有小批空档的时候我再找你，保持联系。",
    scenarioNote: "谈不拢别互怼，留个好印象，很多工厂淡季会主动回联系。",
    source: "preset",
  },
];

let idCounter = 0;
function makeId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}_${idCounter.toString(36)}`;
}

async function readList<T>(key: string): Promise<T[]> {
  try {
    let raw = await AsyncStorage.getItem(key);
    if (!raw) {
      const legacyKey = LEGACY_KEYS[key];
      if (legacyKey) {
        const legacyRaw = await AsyncStorage.getItem(legacyKey);
        if (legacyRaw) {
          raw = legacyRaw;
          // Migrate legacy payload lazily into @tactai/* namespace
          AsyncStorage.setItem(key, legacyRaw).catch(() => {});
        }
      }
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

async function writeList<T>(key: string, items: T[]): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(items));
}

// Serialize write operations to avoid AsyncStorage read-modify-write races
let writeQueue: Promise<unknown> = Promise.resolve();
function runExclusive<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

let initPromise: Promise<void> | null = null;

async function ensureSeeded(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const seeded =
          (await AsyncStorage.getItem(KEYS.seeded)) ||
          (await AsyncStorage.getItem(LEGACY_KEYS[KEYS.seeded]));
        if (!seeded) {
          const existingPlaybook = await readList<PlaybookItem>(KEYS.playbook);
          if (existingPlaybook.length === 0) {
            const now = new Date().toISOString();
            const items: PlaybookItem[] = PRESET_PLAYBOOK_SEED.map((p) => ({
              id: makeId("pb"),
              tag: p.tag,
              title: p.title,
              content: p.content,
              scenarioNote: p.scenarioNote,
              source: p.source,
              createdAt: now,
              updatedAt: now,
            }));
            await writeList(KEYS.playbook, items);
          }
          await AsyncStorage.setItem(KEYS.seeded, "1");
        } else {
          await AsyncStorage.setItem(KEYS.seeded, "1");
        }
      } catch {
        // Allow retry next call if storage temporarily fails
        initPromise = null;
      }
    })();
  }
  await initPromise;
}

export const localStore = {
  async getScenarios(): Promise<Scenario[]> {
    await ensureSeeded();
    const list = await readList<Scenario>(KEYS.scenarios);
    return [...list].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  },

  async getScenario(id: string): Promise<Scenario | null> {
    await ensureSeeded();
    const list = await readList<Scenario>(KEYS.scenarios);
    return list.find((s) => s.id === id) || null;
  },

  createScenario(input: {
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
  }): Promise<Scenario> {
    return runExclusive(async () => {
      await ensureSeeded();
      const list = await readList<Scenario>(KEYS.scenarios);
      const now = new Date().toISOString();
      const oppName = input.opponentName.trim() || "供应商销售";
      const title = input.title.trim();
      const hiddenTraps = input.hiddenTraps.filter(Boolean);
      const keyQuestions = input.keyQuestions.filter(Boolean);
      const openingMessages =
        input.openingMessages.length > 0
          ? input.openingMessages.filter(Boolean).slice(0, 2)
          : ["你好，这款常规起订量不低，你先说下需求量吧"];
      const openingIntents = alignOpeningIntents(
        openingMessages,
        input.openingIntents,
        { title, hiddenTraps, keyQuestions }
      );
      const scenario: Scenario = {
        id: makeId("sc"),
        slug: null,
        title,
        difficulty: input.difficulty.trim() || "进阶",
        category: input.category.trim() || "供应链谈判",
        description: input.description.trim(),
        opponentName: oppName,
        opponentRole: input.opponentRole.trim() || "业务经理",
        opponentCompany: input.opponentCompany.trim() || "源头工厂",
        opponentAvatar: (input.opponentAvatar || oppName.slice(0, 1) || "厂").slice(
          0,
          1
        ),
        persona: input.persona.trim(),
        dealContext: input.dealContext.trim(),
        hiddenTraps,
        keyQuestions,
        openingMessages,
        openingIntents,
        initialTrust: clamp(input.initialTrust ?? 35, 10, 90),
        initialGuard: clamp(input.initialGuard ?? 65, 10, 95),
        initialConcession: clamp(input.initialConcession ?? 20, 5, 80),
        initialUrgency: clamp(input.initialUrgency ?? 45, 10, 90),
        source: input.source || "custom",
        isPreset: false,
        createdAt: now,
      };
      list.unshift(scenario);
      await writeList(KEYS.scenarios, list);
      return scenario;
    });
  },

  deleteScenario(id: string): Promise<boolean> {
    return runExclusive(async () => {
      await ensureSeeded();
      const scenarios = await readList<Scenario>(KEYS.scenarios);
      const nextScenarios = scenarios.filter((s) => s.id !== id);
      if (nextScenarios.length === scenarios.length) {
        return false;
      }
      const sessions = await readList<StoredSession>(KEYS.sessions);
      const removedSessionIds = new Set(
        sessions.filter((s) => s.scenarioId === id).map((s) => s.id)
      );
      const nextSessions = sessions.filter((s) => s.scenarioId !== id);
      const messages = await readList<ChatMessage>(KEYS.messages);
      const nextMessages = messages.filter(
        (m) => !removedSessionIds.has(m.sessionId)
      );
      const reviews = await readList<ReviewReport>(KEYS.reviews);
      const nextReviews = reviews.filter(
        (r) => !removedSessionIds.has(r.sessionId)
      );

      await Promise.all([
        writeList(KEYS.scenarios, nextScenarios),
        writeList(KEYS.sessions, nextSessions),
        writeList(KEYS.messages, nextMessages),
        writeList(KEYS.reviews, nextReviews),
      ]);
      return true;
    });
  },

  createSession(input: {
    scenarioId: string;
    mode?: SessionMode;
    sellerProfile?: SellerProfile;
  }): Promise<SessionDetail> {
    return runExclusive(async () => {
      await ensureSeeded();
      const scenarios = await readList<Scenario>(KEYS.scenarios);
      const scenario = scenarios.find((s) => s.id === input.scenarioId);
      if (!scenario) {
        throw new Error("未找到对应谈判场景");
      }

      const now = new Date().toISOString();
      const sessionId = makeId("ses");
      const session: StoredSession = {
        id: sessionId,
        scenarioId: scenario.id,
        mode: input.mode === "blind" ? "blind" : "training",
        status: "active",
        stageStatus: "opening",
        metrics: {
          trust: scenario.initialTrust,
          guard: scenario.initialGuard,
          concession: scenario.initialConcession,
          urgency: scenario.initialUrgency,
        },
        lastDelta: null,
        lastDodgedQuestions: [],
        turnCount: 0,
        sellerProfile: input.sellerProfile,
        createdAt: now,
        updatedAt: now,
      };

      const openingList =
        scenario.openingMessages.length > 0
          ? scenario.openingMessages
          : ["你好，这款常规起订量不低，你先说下需求量吧"];
      const openingIntents = alignOpeningIntents(
        openingList,
        scenario.openingIntents,
        scenario
      );
      const openings: ChatMessage[] = openingList.map((content, idx) => {
        const decode =
          openingIntents[idx] ||
          inferOpponentSentenceIntent(content, scenario, scenario.hiddenTraps[idx]);
        return {
          id: makeId("msg"),
          sessionId,
          role: "opponent",
          content,
          turnIndex: 0,
          bubbleIndex: idx,
          innerMonologue: decode.intent,
          intentTag: decode.tag,
          latentIntent: decode.intent,
          stateDelta: null,
          dodgedQuestions: [],
          stageStatus: "opening",
          aiMode: "seed",
          createdAt: new Date(Date.now() + idx).toISOString(),
        };
      });

      const sessions = await readList<StoredSession>(KEYS.sessions);
      const messages = await readList<ChatMessage>(KEYS.messages);
      sessions.unshift(session);
      messages.push(...openings);

      await Promise.all([
        writeList(KEYS.sessions, sessions),
        writeList(KEYS.messages, messages),
      ]);

      return {
        ...session,
        scenario,
        messages: openings,
        review: null,
      };
    });
  },

  async getSessions(status?: SessionStatus): Promise<SessionSummary[]> {
    await ensureSeeded();
    const [sessions, scenarios, messages, reviews] = await Promise.all([
      readList<StoredSession>(KEYS.sessions),
      readList<Scenario>(KEYS.scenarios),
      readList<ChatMessage>(KEYS.messages),
      readList<ReviewReport>(KEYS.reviews),
    ]);

    const scenarioMap = new Map(scenarios.map((s) => [s.id, s]));
    const reviewMap = new Map(reviews.map((r) => [r.sessionId, r]));
    const roleRank = (role: ChatMessage["role"]) =>
      role === "system" ? -1 : role === "user" ? 0 : 1;
    const lastMsgMap = new Map<string, ChatMessage>();
    for (const msg of messages) {
      const prev = lastMsgMap.get(msg.sessionId);
      if (
        !prev ||
        msg.turnIndex > prev.turnIndex ||
        (msg.turnIndex === prev.turnIndex &&
          roleRank(msg.role) > roleRank(prev.role)) ||
        (msg.turnIndex === prev.turnIndex &&
          roleRank(msg.role) === roleRank(prev.role) &&
          msg.bubbleIndex > prev.bubbleIndex) ||
        (msg.turnIndex === prev.turnIndex &&
          roleRank(msg.role) === roleRank(prev.role) &&
          msg.bubbleIndex === prev.bubbleIndex &&
          msg.createdAt.localeCompare(prev.createdAt) > 0)
      ) {
        lastMsgMap.set(msg.sessionId, msg);
      }
    }

    return sessions
      .filter((s) => (status ? s.status === status : true))
      .map((s) => {
        const scenario = scenarioMap.get(s.scenarioId);
        if (!scenario) return null;
        return {
          id: s.id,
          scenarioId: s.scenarioId,
          mode: s.mode,
          status: s.status,
          stageStatus: s.stageStatus,
          turnCount: s.turnCount,
          metrics: s.metrics,
          lastMessage: lastMsgMap.get(s.id) || null,
          scenario,
          review: reviewMap.get(s.id) || null,
          createdAt: s.createdAt,
          updatedAt: s.updatedAt,
        } satisfies SessionSummary;
      })
      .filter((s): s is SessionSummary => Boolean(s))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async getSessionDetail(id: string): Promise<SessionDetail> {
    await ensureSeeded();
    const [sessions, scenarios, messages, reviews] = await Promise.all([
      readList<StoredSession>(KEYS.sessions),
      readList<Scenario>(KEYS.scenarios),
      readList<ChatMessage>(KEYS.messages),
      readList<ReviewReport>(KEYS.reviews),
    ]);

    const session = sessions.find((s) => s.id === id);
    if (!session) {
      throw new Error("未找到对应谈判会话");
    }
    const scenario = scenarios.find((s) => s.id === session.scenarioId);
    if (!scenario) {
      throw new Error("对应谈判场景已被删除");
    }
    const roleRank = (role: ChatMessage["role"]) =>
      role === "system" ? -1 : role === "user" ? 0 : 1;
    const sessionMessages = messages
      .filter((m) => m.sessionId === id)
      .sort(
        (a, b) =>
          a.turnIndex - b.turnIndex ||
          roleRank(a.role) - roleRank(b.role) ||
          a.bubbleIndex - b.bubbleIndex ||
          a.createdAt.localeCompare(b.createdAt)
      )
      .map((m) => {
        if (m.role === "system") return m;
        if (m.intentTag?.trim() && m.latentIntent?.trim()) return m;
        const decoded = getMessageIntentDecode(m, scenario);
        return {
          ...m,
          intentTag: m.intentTag?.trim() || decoded.tag,
          latentIntent: m.latentIntent?.trim() || decoded.intent,
          innerMonologue:
            m.role === "opponent"
              ? m.innerMonologue?.trim() || decoded.intent
              : m.innerMonologue,
        };
      });
    const review = reviews.find((r) => r.sessionId === id) || null;

    return {
      ...session,
      scenario,
      messages: sessionMessages,
      review,
    };
  },

  updateSessionMode(id: string, mode: SessionMode): Promise<SessionMode> {
    return runExclusive(async () => {
      await ensureSeeded();
      const sessions = await readList<StoredSession>(KEYS.sessions);
      const target = sessions.find((s) => s.id === id);
      if (!target) {
        throw new Error("未找到对应谈判会话");
      }
      target.mode = mode === "blind" ? "blind" : "training";
      target.updatedAt = new Date().toISOString();
      await writeList(KEYS.sessions, sessions);
      return target.mode;
    });
  },

  appendTurn(input: {
    sessionId: string;
    userContent: string;
    userIntent: MessageIntentDecode;
    replyBubbles: OpponentReplyBubble[];
    replyMessages: string[];
    innerMonologue: string;
    stateDelta: StateDelta;
    dodgedQuestions: DodgedQuestion[];
    stageStatus: string;
    aiMode: "gemini" | "demo";
  }): Promise<{
    userMessage: ChatMessage;
    opponentMessages: ChatMessage[];
    metrics: StateMetrics;
  }> {
    return runExclusive(async () => {
      await ensureSeeded();
      const sessions = await readList<StoredSession>(KEYS.sessions);
      const session = sessions.find((s) => s.id === input.sessionId);
      if (!session) {
        throw new Error("未找到对应谈判会话");
      }

      const nextTurn = session.turnCount + 1;
      const nowMs = Date.now();
      const userMessage: ChatMessage = {
        id: makeId("msg"),
        sessionId: session.id,
        role: "user",
        content: input.userContent,
        turnIndex: nextTurn,
        bubbleIndex: 0,
        innerMonologue: null,
        intentTag: input.userIntent.tag,
        latentIntent: input.userIntent.intent,
        stateDelta: null,
        dodgedQuestions: [],
        stageStatus: null,
        aiMode: input.aiMode,
        createdAt: new Date(nowMs).toISOString(),
      };

      const bubbles: OpponentReplyBubble[] =
        input.replyBubbles && input.replyBubbles.length > 0
          ? input.replyBubbles
          : input.replyMessages.map((text) => {
              const decoded = inferOpponentSentenceIntent(text);
              return {
                content: text,
                intentTag: decoded.tag,
                latentIntent: decoded.intent,
              };
            });

      const opponentMessages: ChatMessage[] = bubbles.map((bubble, idx) => ({
        id: makeId("msg"),
        sessionId: session.id,
        role: "opponent",
        content: bubble.content,
        turnIndex: nextTurn,
        bubbleIndex: idx,
        innerMonologue: bubble.latentIntent,
        intentTag: bubble.intentTag,
        latentIntent: bubble.latentIntent,
        stateDelta: idx === 0 ? input.stateDelta : null,
        dodgedQuestions: idx === 0 ? input.dodgedQuestions : [],
        stageStatus: input.stageStatus,
        aiMode: input.aiMode,
        createdAt: new Date(nowMs + idx + 1).toISOString(),
      }));

      const nextMetrics: StateMetrics = {
        trust: clamp(session.metrics.trust + input.stateDelta.trust, 0, 100),
        guard: clamp(session.metrics.guard + input.stateDelta.guard, 0, 100),
        concession: clamp(
          session.metrics.concession + input.stateDelta.concession,
          0,
          100
        ),
        urgency: clamp(
          session.metrics.urgency + input.stateDelta.urgency,
          0,
          100
        ),
      };

      session.status = "active";
      session.metrics = nextMetrics;
      session.lastDelta = input.stateDelta;
      session.lastDodgedQuestions = input.dodgedQuestions;
      session.stageStatus = input.stageStatus;
      session.turnCount = nextTurn;
      session.updatedAt = new Date(nowMs + 10).toISOString();

      const messages = await readList<ChatMessage>(KEYS.messages);
      messages.push(userMessage, ...opponentMessages);

      await Promise.all([
        writeList(KEYS.sessions, sessions),
        writeList(KEYS.messages, messages),
      ]);

      return {
        userMessage,
        opponentMessages,
        metrics: nextMetrics,
      };
    });
  },

  saveReview(input: {
    sessionId: string;
    report: Omit<ReviewReport, "id" | "sessionId" | "createdAt">;
  }): Promise<{ review: ReviewReport; scenario: Scenario }> {
    return runExclusive(async () => {
      await ensureSeeded();
      const [sessions, scenarios, reviews] = await Promise.all([
        readList<StoredSession>(KEYS.sessions),
        readList<Scenario>(KEYS.scenarios),
        readList<ReviewReport>(KEYS.reviews),
      ]);

      const session = sessions.find((s) => s.id === input.sessionId);
      if (!session) {
        throw new Error("未找到对应谈判会话");
      }
      const scenario = scenarios.find((s) => s.id === session.scenarioId);
      if (!scenario) {
        throw new Error("对应谈判场景不存在");
      }

      const now = new Date().toISOString();
      const existingIdx = reviews.findIndex(
        (r) => r.sessionId === input.sessionId
      );
      const review: ReviewReport = {
        id: existingIdx >= 0 ? reviews[existingIdx].id : makeId("rev"),
        sessionId: input.sessionId,
        createdAt: now,
        ...input.report,
      };

      if (existingIdx >= 0) {
        reviews[existingIdx] = review;
      } else {
        reviews.unshift(review);
      }

      session.status = "completed";
      session.updatedAt = now;

      await Promise.all([
        writeList(KEYS.sessions, sessions),
        writeList(KEYS.reviews, reviews),
      ]);

      return { review, scenario };
    });
  },

  async getPlaybook(tag?: string): Promise<PlaybookItem[]> {
    await ensureSeeded();
    const list = await readList<PlaybookItem>(KEYS.playbook);
    return list
      .filter((item) => (tag && tag !== "全部" ? item.tag === tag : true))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  createPlaybookItem(input: {
    tag: string;
    title: string;
    content: string;
    scenarioNote?: string;
    source?: "custom" | "review" | "screenshot";
  }): Promise<PlaybookItem> {
    return runExclusive(async () => {
      await ensureSeeded();
      const list = await readList<PlaybookItem>(KEYS.playbook);
      const now = new Date().toISOString();
      const item: PlaybookItem = {
        id: makeId("pb"),
        tag: input.tag.trim() || "开场背书",
        title: input.title.trim(),
        content: input.content.trim(),
        scenarioNote: (input.scenarioNote || "").trim(),
        source: input.source || "custom",
        createdAt: now,
        updatedAt: now,
      };
      list.unshift(item);
      await writeList(KEYS.playbook, list);
      return item;
    });
  },

  updatePlaybookItem(
    id: string,
    patch: {
      tag?: string;
      title?: string;
      content?: string;
      scenarioNote?: string;
    }
  ): Promise<PlaybookItem> {
    return runExclusive(async () => {
      await ensureSeeded();
      const list = await readList<PlaybookItem>(KEYS.playbook);
      const target = list.find((p) => p.id === id);
      if (!target) {
        throw new Error("未找到该条话术");
      }
      if (patch.tag !== undefined) target.tag = patch.tag.trim() || target.tag;
      if (patch.title !== undefined) target.title = patch.title.trim();
      if (patch.content !== undefined) target.content = patch.content.trim();
      if (patch.scenarioNote !== undefined)
        target.scenarioNote = patch.scenarioNote.trim();
      target.updatedAt = new Date().toISOString();
      await writeList(KEYS.playbook, list);
      return target;
    });
  },

  deletePlaybookItem(id: string): Promise<boolean> {
    return runExclusive(async () => {
      await ensureSeeded();
      const list = await readList<PlaybookItem>(KEYS.playbook);
      const next = list.filter((p) => p.id !== id);
      if (next.length === list.length) return false;
      await writeList(KEYS.playbook, next);
      return true;
    });
  },

  async getCounts(): Promise<LocalStorageCounts> {
    await ensureSeeded();
    const [scenarios, sessions, reviews, playbook] = await Promise.all([
      readList<Scenario>(KEYS.scenarios),
      readList<StoredSession>(KEYS.sessions),
      readList<ReviewReport>(KEYS.reviews),
      readList<PlaybookItem>(KEYS.playbook),
    ]);
    return {
      scenarios: scenarios.length,
      sessions: sessions.length,
      activeSessions: sessions.filter((s) => s.status === "active").length,
      reports: reviews.length,
      playbook: playbook.length,
    };
  },

  clearPracticeData(): Promise<void> {
    return runExclusive(async () => {
      await Promise.all([
        writeList(KEYS.scenarios, []),
        writeList(KEYS.sessions, []),
        writeList(KEYS.messages, []),
        writeList(KEYS.reviews, []),
      ]);
    });
  },
};
