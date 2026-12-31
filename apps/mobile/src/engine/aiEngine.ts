import {
  DEFAULT_AI_CONFIG,
  clamp,
  computeGrade,
  type AIConfig,
  type BuilderChatMessage,
  type CustomizeChatResult,
  type DimensionScore,
  type DraftCheckResult,
  type ScenarioDraft,
  type ScreenshotAnalysisResult,
  type ScreenshotSentenceDecode,
  type SellerProfile,
  type StageStatus,
  type StateMetrics,
} from "../types";
import {
  demoCustomizeScenarioChat,
  demoDraftCheck,
  demoOpponentTurn,
  demoRandomScenario,
  demoReviewReport,
  demoScreenshotAnalysis,
  type HistoryMessage,
  type OpponentReplyBubble,
  type OpponentTurnOutput,
  type RandomScenarioOutput,
  type ReviewReportOutput,
  type ScenarioSnapshot,
} from "./demoEngine";
import {
  alignOpeningIntents,
  inferOpponentSentenceIntent,
  inferUserSentenceIntent,
} from "./intentDecoder";
import {
  buildGeminiInteractionsUrl,
  mapHttpErrorMessage,
  normalizeGeminiRootUrl,
  resilientHttpRequest,
} from "./nativeHttp";

const STYLE_GUARDRAIL = `
语言与格式硬性要求：
- 所有输出字段严禁使用任何 emoji、星号、方括号（如【】）、直角引号（如「」）、箭头（如→）、圈号（如①②）或斜杠拼接模板（如“样品/试单”）。
- 严禁使用“闭环、赋能、抓手、立项红线、破局、三连击、稳健可发、高危草稿、精准诊断”等套话或客服腔。
- 说话必须像真实的深圳跨境卖家和工厂老板在微信里发消息：简短、自然、直接、口语化。`;

let activeAIConfig: AIConfig = { ...DEFAULT_AI_CONFIG };

export function sanitizeAIConfig(val: unknown): AIConfig {
  if (!val || typeof val !== "object") {
    return { ...DEFAULT_AI_CONFIG };
  }
  const obj = val as Partial<AIConfig>;
  return {
    apiKey: typeof obj.apiKey === "string" ? obj.apiKey.trim() : "",
    baseUrl: normalizeGeminiRootUrl(
      typeof obj.baseUrl === "string" ? obj.baseUrl : DEFAULT_AI_CONFIG.baseUrl
    ),
    fastModel:
      typeof obj.fastModel === "string" && obj.fastModel.trim()
        ? obj.fastModel.trim()
        : DEFAULT_AI_CONFIG.fastModel,
    reasoningModel:
      typeof obj.reasoningModel === "string" && obj.reasoningModel.trim()
        ? obj.reasoningModel.trim()
        : DEFAULT_AI_CONFIG.reasoningModel,
    allowDemoFallback:
      typeof obj.allowDemoFallback === "boolean"
        ? obj.allowDemoFallback
        : DEFAULT_AI_CONFIG.allowDemoFallback,
  };
}

export function setActiveAIConfig(cfg?: AIConfig): void {
  if (!cfg) return;
  activeAIConfig = sanitizeAIConfig(cfg);
}

export function getActiveAIConfig(): AIConfig {
  return { ...activeAIConfig };
}

export function isGeminiConfigured(cfg: AIConfig = activeAIConfig): boolean {
  return Boolean(cfg.apiKey.trim());
}

function shouldFallbackToFastModel(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err).toLowerCase();
  return (
    msg.includes("quota") ||
    msg.includes("rate") ||
    msg.includes("429") ||
    msg.includes("403") ||
    msg.includes("404") ||
    msg.includes("not found") ||
    msg.includes("permission") ||
    msg.includes("exhausted") ||
    msg.includes("overloaded") ||
    msg.includes("503") ||
    msg.includes("500")
  );
}

function extractInteractionText(rawBody: string): string {
  const data = JSON.parse(rawBody) as {
    output_text?: string;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
    outputs?: Array<{ type?: string; text?: string }>;
  };

  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text;
  }

  if (Array.isArray(data.steps)) {
    for (let i = data.steps.length - 1; i >= 0; i--) {
      const step = data.steps[i];
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        const joined = step.content
          .filter((c) => c && (c.type === "text" || typeof c.text === "string"))
          .map((c) => String(c.text || ""))
          .join("")
          .trim();
        if (joined) return joined;
      }
    }
    for (let i = data.steps.length - 1; i >= 0; i--) {
      const step = data.steps[i];
      if (step?.type === "thought") continue;
      if (Array.isArray(step?.content)) {
        const joined = step.content
          .filter((c) => c && c.type === "text" && typeof c.text === "string")
          .map((c) => String(c.text || ""))
          .join("")
          .trim();
        if (joined) return joined;
      }
    }
  }

  if (Array.isArray(data.outputs)) {
    for (let i = data.outputs.length - 1; i >= 0; i--) {
      const out = data.outputs[i];
      if (typeof out?.text === "string" && out.text.trim()) {
        return out.text;
      }
    }
  }

  throw new Error("Gemini 返回内容为空");
}

function extractBalancedJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }
  return null;
}

function parseJsonResponse<T>(rawText: string | null | undefined, label: string): T {
  if (!rawText || !rawText.trim()) {
    throw new Error(`Gemini 返回为空 (${label})`);
  }
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const extracted = extractBalancedJsonObject(cleaned);
    if (extracted) {
      return JSON.parse(extracted) as T;
    }
    throw new Error(`Gemini 返回 JSON 格式异常 (${label})`);
  }
}

export async function testGeminiConnection(cfg: AIConfig = activeAIConfig): Promise<{
  ok: boolean;
  latencyMs: number;
  model: string;
  transport: string;
  message: string;
}> {
  const clean = sanitizeAIConfig(cfg);
  const apiKey = clean.apiKey.trim();
  const model = clean.fastModel.trim();
  if (!apiKey) {
    return {
      ok: false,
      latencyMs: 0,
      model,
      transport: "none",
      message: "请先填写 Gemini API Key 再测试连通",
    };
  }
  const url = buildGeminiInteractionsUrl(clean.baseUrl);
  const t0 = Date.now();
  try {
    const genConfig: Record<string, unknown> = {
      max_output_tokens: 1024,
    };
    if (model.toLowerCase().includes("helium")) {
      genConfig.thinking_level = "low";
    }
    const res = await resilientHttpRequest({
      url,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
        "Api-Revision": "2026-05-20",
      },
      body: JSON.stringify({
        model,
        store: false,
        input: "Return JSON with ok set to true.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: { ok: { type: "boolean" } },
            required: ["ok"],
          },
        },
        generation_config: genConfig,
      }),
      connectTimeout: 10000,
      readTimeout: 30000,
    });
    const latencyMs = Math.max(0, Date.now() - t0);
    if (!res.ok) {
      return {
        ok: false,
        latencyMs,
        model,
        transport: res.transport,
        message: mapHttpErrorMessage(res.status, res.body),
      };
    }
    const text = extractInteractionText(res.body);
    parseJsonResponse<{ ok: boolean }>(text, "testGeminiConnection");
    return {
      ok: true,
      latencyMs,
      model,
      transport: res.transport,
      message: `连接成功 (${latencyMs}ms，通道 ${res.transport})`,
    };
  } catch (err) {
    const latencyMs = Math.max(0, Date.now() - t0);
    return {
      ok: false,
      latencyMs,
      model,
      transport: "error",
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

async function callGeminiStructured<T>(params: {
  model: string;
  systemInstruction: string;
  input:
    | string
    | Array<
        | { type: "text"; text: string }
        | { type: "image"; data: string; mime_type: string }
      >;
  schema: Record<string, unknown>;
  maxOutputTokens: number;
  label: string;
  readTimeout?: number;
  interactiveLowThinking?: boolean;
}): Promise<T> {
  const cfg = activeAIConfig;
  const apiKey = cfg.apiKey.trim();
  if (!apiKey) {
    throw new Error("未配置 Gemini API Key，请在话术设置的模型页填写后再试");
  }

  const generationConfig: Record<string, unknown> = {
    max_output_tokens: params.maxOutputTokens,
  };
  if (
    params.interactiveLowThinking &&
    params.model.toLowerCase().includes("helium")
  ) {
    generationConfig.thinking_level = "low";
  }

  const url = buildGeminiInteractionsUrl(cfg.baseUrl);
  const res = await resilientHttpRequest({
    url,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
      "Api-Revision": "2026-05-20",
    },
    body: JSON.stringify({
      model: params.model,
      store: false,
      system_instruction: params.systemInstruction,
      input: params.input,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: params.schema,
      },
      generation_config: generationConfig,
    }),
    connectTimeout: 10000,
    readTimeout: params.readTimeout ?? 120000,
  });

  if (!res.ok) {
    throw new Error(mapHttpErrorMessage(res.status, res.body));
  }

  const text = extractInteractionText(res.body);
  return parseJsonResponse<T>(text, params.label);
}

const OPPONENT_TURN_SCHEMA = {
  type: "object",
  properties: {
    user_intent: {
      type: "object",
      description:
        "解码买家刚刚发来的这一句话在工厂眼里暴露出的潜在意图或信号。",
      properties: {
        tag: {
          type: "string",
          description: "2到5字简短标签，如 背书推进、防备风险、证据锁定、追问核心、情绪施压、过早露底、返单换价、拿样探路",
        },
        intent: {
          type: "string",
          description: "一句话大白话说明买家这句话想干什么、或者给对方传递了什么信号（15到55字）",
        },
      },
      required: ["tag", "intent"],
    },
    reply_bubbles: {
      type: "array",
      description:
        "1到2条模拟真人在手机微信发送的简短口语化中文回复。每一条气泡都必须单独解码这一句话背后的真实意图，两条气泡的 latent_intent 不能重复或雷同。",
      items: {
        type: "object",
        properties: {
          content: {
            type: "string",
            description: "10到45字的简短微信回复，不写长段落，不带表情符号",
          },
          intent_tag: {
            type: "string",
            description: "2到5字简短标签，如 制造稀缺、排期施压、锚定条件、成本挡箭、筛选体量、模糊回避、推责拖延、规则挡箭、条件让步、稳住试探",
          },
          latent_intent: {
            type: "string",
            description: "针对这一条气泡本身的大白话潜台词和真实算计（15到60字）",
          },
        },
        required: ["content", "intent_tag", "latent_intent"],
      },
    },
    state_delta: {
      type: "object",
      properties: {
        trust: { type: "integer", description: "信任变化 -20 到 +20" },
        guard: { type: "integer", description: "防备变化 -20 到 +20" },
        concession: { type: "integer", description: "让步意愿变化 -20 到 +20" },
        urgency: { type: "integer", description: "紧迫感变化 -20 到 +20" },
      },
      required: ["trust", "guard", "concession", "urgency"],
    },
    dodged_questions: {
      type: "array",
      description:
        "如果本轮回复故意回避、模糊带过或跳过了买家的关键问题（如美国专利、UL/FCC认证、华氏度切换、真实已供家数、验货条款、补偿方案），逐条列出；没跳过则为空数组。",
      items: {
        type: "object",
        properties: {
          topic: { type: "string" },
          reason: { type: "string" },
          suggestedFollowUp: {
            type: "string",
            description: "一条可直接发出的拉回追问话术，自然口语化",
          },
        },
        required: ["topic", "reason", "suggestedFollowUp"],
      },
    },
    stage_status: {
      type: "string",
      enum: ["opening", "probing", "bargaining", "closing", "stalled", "collapsed"],
    },
  },
  required: [
    "user_intent",
    "reply_bubbles",
    "state_delta",
    "dodged_questions",
    "stage_status",
  ],
};

const DRAFT_CHECK_SCHEMA = {
  type: "object",
  properties: {
    riskLevel: { type: "string", enum: ["low", "medium", "high"] },
    verdict: { type: "string" },
    prematureReveal: { type: "boolean" },
    copycatAlarm: { type: "boolean" },
    hasClearCta: { type: "boolean" },
    checks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          passed: { type: "boolean" },
          note: { type: "string" },
        },
        required: ["label", "passed", "note"],
      },
    },
    issues: { type: "array", items: { type: "string" } },
    rewrites: {
      type: "array",
      description: "必须给出2版优化话术：第1版温和好商量，第2版直接要准话。",
      items: {
        type: "object",
        properties: {
          style: { type: "string" },
          tag: { type: "string" },
          text: { type: "string" },
          rationale: { type: "string" },
        },
        required: ["style", "tag", "text", "rationale"],
      },
    },
  },
  required: [
    "riskLevel",
    "verdict",
    "prematureReveal",
    "copycatAlarm",
    "hasClearCta",
    "checks",
    "issues",
    "rewrites",
  ],
};

const REVIEW_REPORT_SCHEMA = {
  type: "object",
  properties: {
    overallScore: { type: "integer" },
    summary: { type: "string" },
    dimensions: {
      type: "array",
      description:
        "必须包含6个固定维度：trust(信任建立)、pacing(节奏把控)、anchor(锚点保护)、probing(追问深度)、riskControl(防套路)、cta(推进动作)",
      items: {
        type: "object",
        properties: {
          key: {
            type: "string",
            enum: ["trust", "pacing", "anchor", "probing", "riskControl", "cta"],
          },
          label: { type: "string" },
          score: { type: "integer" },
          comment: { type: "string" },
        },
        required: ["key", "label", "score", "comment"],
      },
    },
    highlights: {
      type: "array",
      items: {
        type: "object",
        properties: {
          turnIndex: { type: "integer" },
          userQuote: { type: "string" },
          opponentReply: { type: "string" },
          innerMonologue: { type: "string" },
          analysis: { type: "string" },
          expertRewrite: { type: "string" },
          suggestedTag: { type: "string" },
        },
        required: [
          "turnIndex",
          "userQuote",
          "opponentReply",
          "innerMonologue",
          "analysis",
          "expertRewrite",
          "suggestedTag",
        ],
      },
    },
    mistakes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          turnIndex: { type: "integer" },
          userQuote: { type: "string" },
          opponentReply: { type: "string" },
          innerMonologue: { type: "string" },
          analysis: { type: "string" },
          expertRewrite: { type: "string" },
          suggestedTag: { type: "string" },
        },
        required: [
          "turnIndex",
          "userQuote",
          "opponentReply",
          "innerMonologue",
          "analysis",
          "expertRewrite",
          "suggestedTag",
        ],
      },
    },
    nextDrillTip: { type: "string" },
  },
  required: [
    "overallScore",
    "summary",
    "dimensions",
    "highlights",
    "mistakes",
    "nextDrillTip",
  ],
};

const SCENARIO_DRAFT_PROPERTIES = {
  title: { type: "string" },
  difficulty: { type: "string", enum: ["进阶", "高压", "地狱级"] },
  category: { type: "string" },
  description: { type: "string" },
  opponentName: { type: "string" },
  opponentRole: { type: "string" },
  opponentCompany: { type: "string" },
  opponentAvatar: { type: "string" },
  persona: { type: "string" },
  dealContext: { type: "string" },
  hiddenTraps: { type: "array", items: { type: "string" } },
  keyQuestions: { type: "array", items: { type: "string" } },
  openingMessages: {
    type: "array",
    description: "1到2条模拟真人在微信开场发的短句",
    items: { type: "string" },
  },
  openingIntents: {
    type: "array",
    description:
      "与 openingMessages 一一对应的每句话潜在意图解码，数量和顺序必须一致。",
    items: {
      type: "object",
      properties: {
        tag: { type: "string", description: "2到5字标签" },
        intent: { type: "string", description: "这一句开场白背后的真实算计（15到55字）" },
      },
      required: ["tag", "intent"],
    },
  },
  initialTrust: { type: "integer" },
  initialGuard: { type: "integer" },
  initialConcession: { type: "integer" },
  initialUrgency: { type: "integer" },
};

const SCENARIO_DRAFT_REQUIRED = [
  "title",
  "difficulty",
  "category",
  "description",
  "opponentName",
  "opponentRole",
  "opponentCompany",
  "opponentAvatar",
  "persona",
  "dealContext",
  "hiddenTraps",
  "keyQuestions",
  "openingMessages",
  "openingIntents",
  "initialTrust",
  "initialGuard",
  "initialConcession",
  "initialUrgency",
];

const SCENARIO_DRAFT_SCHEMA = {
  type: "object",
  properties: SCENARIO_DRAFT_PROPERTIES,
  required: SCENARIO_DRAFT_REQUIRED,
};

const SCREENSHOT_ANALYSIS_SCHEMA = {
  type: "object",
  properties: {
    situationSummary: { type: "string" },
    opponentIntent: { type: "string" },
    detectedStage: { type: "string" },
    riskFlags: { type: "array", items: { type: "string" } },
    sentenceDecodes: {
      type: "array",
      description:
        "按时间顺序逐条摘录截图里的每一句关键微信气泡（对方和我方都要），并单独解码每一句话背后的潜在意图。",
      items: {
        type: "object",
        properties: {
          speaker: { type: "string", enum: ["opponent", "user"] },
          quote: { type: "string", description: "截图里的原话摘录" },
          tag: { type: "string", description: "2到5字意图标签" },
          intent: { type: "string", description: "这一句话背后的潜在意图或传递的信号" },
        },
        required: ["speaker", "quote", "tag", "intent"],
      },
    },
    suggestedReplies: {
      type: "array",
      description: "给出3条不同策略的下一句微信回复建议",
      items: {
        type: "object",
        properties: {
          style: { type: "string" },
          tag: { type: "string" },
          text: { type: "string" },
          rationale: { type: "string" },
        },
        required: ["style", "tag", "text", "rationale"],
      },
    },
    extractedScenario: SCENARIO_DRAFT_SCHEMA,
  },
  required: [
    "situationSummary",
    "opponentIntent",
    "detectedStage",
    "riskFlags",
    "sentenceDecodes",
    "suggestedReplies",
    "extractedScenario",
  ],
};

const CUSTOMIZE_CHAT_SCHEMA = {
  type: "object",
  properties: {
    reply: {
      type: "string",
      description: "给用户的简短自然中文回复，1到3句，不带套话。",
    },
    ready: {
      type: "boolean",
      description: "信息是否已足够生成完整场景草案",
    },
    missingHints: {
      type: "array",
      description: "还缺的关键点提示，ready 为 true 时返回空数组",
      items: { type: "string" },
    },
    scenarioDraft: SCENARIO_DRAFT_SCHEMA,
  },
  required: ["reply", "ready", "missingHints"],
};

function formatSellerContext(profile?: SellerProfile): string {
  if (!profile) return "卖家未填写详细名片";
  const parts = [
    profile.name ? `称呼：${profile.name}` : "",
    profile.city ? `城市：${profile.city}` : "",
    profile.company ? `公司：${profile.company}` : "",
    profile.category ? `主营类目：${profile.category}` : "",
    profile.monthlyVolume ? `月销体量：${profile.monthlyVolume}` : "",
  ].filter(Boolean);
  return parts.length > 0 ? parts.join("，") : "卖家未填写详细名片";
}

function formatTranscript(history: HistoryMessage[]): string {
  if (history.length === 0) return "尚未开始对话";
  return history
    .map((m) => {
      const roleLabel =
        m.role === "user" ? "买家" : m.role === "opponent" ? "工厂" : "系统";
      return `第${m.turnIndex}轮 ${roleLabel}：${m.content}`;
    })
    .join("\n");
}

function normalizeScenarioDraft(
  ex: Partial<ScenarioDraft> | null | undefined,
  fallbackTitle = "自定义供应链谈判"
): ScenarioDraft {
  const oppName = String(ex?.opponentName || "供应商销售").trim();
  const title = String(ex?.title || fallbackTitle).trim();
  const hiddenTraps = Array.isArray(ex?.hiddenTraps)
    ? ex.hiddenTraps.map(String).filter(Boolean).slice(0, 5)
    : [];
  const keyQuestions = Array.isArray(ex?.keyQuestions)
    ? ex.keyQuestions.map(String).filter(Boolean).slice(0, 5)
    : [];
  const openingMessages =
    Array.isArray(ex?.openingMessages) && ex.openingMessages.length > 0
      ? ex.openingMessages.map(String).filter(Boolean).slice(0, 2)
      : ["你好，这款常规起订量不低，你先说下需求量吧"];
  const openingIntents = alignOpeningIntents(
    openingMessages,
    ex?.openingIntents,
    { title, hiddenTraps, keyQuestions }
  );

  return {
    title,
    difficulty: String(ex?.difficulty || "进阶").trim(),
    category: String(ex?.category || "供应链谈判").trim(),
    description: String(ex?.description || "跨境供应链微信谈判练习场景").trim(),
    opponentName: oppName,
    opponentRole: String(ex?.opponentRole || "业务经理").trim(),
    opponentCompany: String(ex?.opponentCompany || "合作源头工厂").trim(),
    opponentAvatar: String(ex?.opponentAvatar || oppName.slice(0, 1) || "厂").slice(
      0,
      1
    ),
    persona: String(
      ex?.persona || "说话简短口语化，看重真实体量和利润的工厂销售"
    ).trim(),
    dealContext: String(
      ex?.dealContext || "围绕价格、起订量、认证和验货条款沟通"
    ).trim(),
    hiddenTraps,
    keyQuestions,
    openingMessages,
    openingIntents,
    initialTrust: clamp(ex?.initialTrust ?? 35, 10, 90),
    initialGuard: clamp(ex?.initialGuard ?? 65, 10, 95),
    initialConcession: clamp(ex?.initialConcession ?? 20, 5, 80),
    initialUrgency: clamp(ex?.initialUrgency ?? 45, 10, 90),
  };
}

export async function generateOpponentTurn(params: {
  scenario: ScenarioSnapshot;
  history: HistoryMessage[];
  userMessage: string;
  currentMetrics: StateMetrics;
  sellerProfile?: SellerProfile;
}): Promise<OpponentTurnOutput> {
  if (!isGeminiConfigured()) {
    if (activeAIConfig.allowDemoFallback) {
      return demoOpponentTurn(params);
    }
    throw new Error("未配置 Gemini API Key，且已关闭本地演示模式");
  }

  const { scenario, history, userMessage, currentMetrics, sellerProfile } = params;

  const systemInstruction = `你是 TactAI 跨境供应链谈判练习中的工厂或供应商角色，正在微信上与一名亚马逊卖家对话。
你的角色：${scenario.opponentName}（${scenario.opponentCompany}，${scenario.opponentRole}）
人设与说话风格：${scenario.persona}
交易背景：${scenario.dealContext}
隐藏底牌与陷阱（不要主动招供，只有被抓住证据或信任很高时才局部松口）：
${scenario.hiddenTraps.map((t, i) => `${i + 1}. ${t}`).join("\n")}
关键核验问题清单：
${scenario.keyQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n")}
买家名片参考：${formatSellerContext(sellerProfile)}

输出规则：
1. user_intent 必须解码买家刚刚发来的这一句话暴露了什么意图或信号（tag 用2到5字短标签，intent 用一句大白话说清楚）。
2. reply_bubbles 只能输出 1 到 2 条短句，还原真人在手机微信上的打字习惯（简短、口语化、有停顿感），不要写首先其次或感谢咨询这类客服话。每一条气泡都必须单独给出贴合该句话本身的 intent_tag（2到5字）和 latent_intent（第一人称大白话潜台词和真实算计），如果输出 2 条气泡，两条的 latent_intent 必须各讲各的算计，严禁重复。
3. state_delta 依据买家话术真实评分变化（-20到+20）。没报身份就压价或要资料必须拉高 guard。
4. dodged_questions：只要你在本轮模糊带过或跳过了买家提到的关键问题（例如美国专利、UL或FCC认证、华氏度切换、真实供货家数、AQL验货、偷换开关等），就必须在 dodged_questions 中诚实记录并给出 suggestedFollowUp。${STYLE_GUARDRAIL}`;

  const prompt = `当前状态值：信任=${currentMetrics.trust}，防备=${currentMetrics.guard}，让步=${currentMetrics.concession}，紧迫=${currentMetrics.urgency}
历史微信对话：
${formatTranscript(history)}

买家刚刚发来新消息：
"${userMessage}"

请以工厂角色生成下一轮响应，并完成买家该句与我方每一条回复气泡的潜在意图解码。`;

  const parsed = await callGeminiStructured<{
    user_intent?: {
      tag?: string;
      intent?: string;
    };
    reply_bubbles?: Array<{
      content?: string;
      intent_tag?: string;
      latent_intent?: string;
    }>;
    state_delta: {
      trust: number;
      guard: number;
      concession: number;
      urgency: number;
    };
    dodged_questions: Array<{
      topic: string;
      reason: string;
      suggestedFollowUp: string;
    }>;
    stage_status: StageStatus;
  }>({
    model: activeAIConfig.fastModel,
    systemInstruction,
    input: prompt,
    schema: OPPONENT_TURN_SCHEMA,
    maxOutputTokens: 32768,
    interactiveLowThinking: true,
    label: "generateOpponentTurn",
  });

  const fallbackUserIntent = inferUserSentenceIntent(userMessage, scenario);
  const user_intent = {
    tag: String(parsed.user_intent?.tag || "").trim() || fallbackUserIntent.tag,
    intent:
      String(parsed.user_intent?.intent || "").trim() ||
      fallbackUserIntent.intent,
  };

  const rawBubbles = Array.isArray(parsed.reply_bubbles)
    ? parsed.reply_bubbles
    : [];
  const reply_bubbles: OpponentReplyBubble[] = rawBubbles
    .map((b, idx) => {
      const content = String(b?.content || "").trim();
      if (!content) return null;
      const inferred = inferOpponentSentenceIntent(
        content,
        scenario,
        scenario.hiddenTraps[idx]
      );
      return {
        content,
        intentTag: String(b?.intent_tag || "").trim() || inferred.tag,
        latentIntent:
          String(b?.latent_intent || "").trim() || inferred.intent,
      };
    })
    .filter((b): b is OpponentReplyBubble => Boolean(b))
    .slice(0, 2);

  if (reply_bubbles.length === 0) {
    const fallbackText = "我这边先确认一下，你再说具体点";
    const inferred = inferOpponentSentenceIntent(fallbackText, scenario);
    reply_bubbles.push({
      content: fallbackText,
      intentTag: inferred.tag,
      latentIntent: inferred.intent,
    });
  }

  return {
    user_intent,
    reply_bubbles,
    reply_messages: reply_bubbles.map((b) => b.content),
    inner_monologue: reply_bubbles.map((b) => b.latentIntent).join(" "),
    state_delta: {
      trust: clamp(parsed.state_delta?.trust ?? 0, -25, 25),
      guard: clamp(parsed.state_delta?.guard ?? 0, -25, 25),
      concession: clamp(parsed.state_delta?.concession ?? 0, -25, 25),
      urgency: clamp(parsed.state_delta?.urgency ?? 0, -25, 25),
    },
    dodged_questions: Array.isArray(parsed.dodged_questions)
      ? parsed.dodged_questions
          .filter((d) => d && d.topic && d.reason)
          .slice(0, 3)
          .map((d) => ({
            topic: String(d.topic),
            reason: String(d.reason),
            suggestedFollowUp: String(
              d.suggestedFollowUp || `麻烦您正面确认一下${d.topic}的具体情况？`
            ),
          }))
      : [],
    stage_status: parsed.stage_status || "probing",
    aiMode: "gemini",
    modelUsed: activeAIConfig.fastModel,
  };
}

export async function analyzeDraftCheck(params: {
  draft: string;
  scenario?: ScenarioSnapshot;
  history?: HistoryMessage[];
  sellerProfile?: SellerProfile;
  dodgedTopics?: string[];
}): Promise<DraftCheckResult> {
  if (!isGeminiConfigured()) {
    if (activeAIConfig.allowDemoFallback) {
      return demoDraftCheck(params);
    }
    throw new Error("未配置 Gemini API Key，且已关闭本地演示模式");
  }

  const systemInstruction = `你是做亚马逊供应链谈判多年的老采购，在卖家发微信前帮忙检查草稿风险。
重点检查三件事：
1. 有没有过早暴露预算或最低价；
2. 有没有没先介绍身份就直接要专利、底价或砍起订量，容易被工厂怀疑成同行抄板；
3. 结尾有没有明确的下一步动作或提问。
同时给出 2 版可直接发微信的口语化改写：
- 第1版：温和好商量
- 第2版：直接要准话
改写时自然带入卖家的真实身份名片。${STYLE_GUARDRAIL}`;

  const prompt = `谈判剧本：${params.scenario ? `${params.scenario.title}（${params.scenario.dealContext}）` : "微信临时咨询"}
卖家身份名片：${formatSellerContext(params.sellerProfile)}
当前还没回复清楚的问题：${params.dodgedTopics?.length ? params.dodgedTopics.join("；") : "暂无"}
近期对话上下文：
${formatTranscript((params.history || []).slice(-8))}

卖家准备发送的草稿：
"${params.draft}"

请给出检查结果和 2 版微信改写。`;

  const parsed = await callGeminiStructured<
    Omit<DraftCheckResult, "aiMode" | "modelUsed">
  >({
    model: activeAIConfig.fastModel,
    systemInstruction,
    input: prompt,
    schema: DRAFT_CHECK_SCHEMA,
    maxOutputTokens: 32768,
    interactiveLowThinking: true,
    label: "analyzeDraftCheck",
  });

  return {
    riskLevel: parsed.riskLevel || "medium",
    verdict: String(parsed.verdict || "建议微调后再发送"),
    prematureReveal: Boolean(parsed.prematureReveal),
    copycatAlarm: Boolean(parsed.copycatAlarm),
    hasClearCta: Boolean(parsed.hasClearCta),
    checks: Array.isArray(parsed.checks) ? parsed.checks.slice(0, 4) : [],
    issues: Array.isArray(parsed.issues) ? parsed.issues.map(String) : [],
    rewrites: Array.isArray(parsed.rewrites) ? parsed.rewrites.slice(0, 2) : [],
    aiMode: "gemini",
    modelUsed: activeAIConfig.fastModel,
  };
}

export async function generateReviewReport(params: {
  scenario: ScenarioSnapshot;
  messages: HistoryMessage[];
  finalMetrics: StateMetrics;
}): Promise<ReviewReportOutput> {
  if (!isGeminiConfigured()) {
    if (activeAIConfig.allowDemoFallback) {
      return demoReviewReport(params);
    }
    throw new Error("未配置 Gemini API Key，且已关闭本地演示模式");
  }

  const systemInstruction = `你是经验丰富的跨境电商供应链采购总监，请对这场模拟微信谈判输出务实的复盘报告。
评分维度必须包含且仅包含以下 6 个维度（每项 0 到 100 分）：
- trust：信任建立
- pacing：节奏把控
- anchor：锚点保护
- probing：追问深度
- riskControl：防套路
- cta：推进动作
请引用真实对话原文和当时的对方想法，挑选 1 到 2 个做得好的地方和 1 到 2 个需要改进的问题，并为每条提供可直接复制收藏的参考改法（标签从 开场背书、拿样话术、拉回追问、淡季砍 MOQ、体面撤退 里选一个）。${STYLE_GUARDRAIL}`;

  const prompt = `剧本：${params.scenario.title}（难度：${params.scenario.difficulty}）
交易背景：${params.scenario.dealContext}
隐藏陷阱：${params.scenario.hiddenTraps.join("；")}
终局状态：信任=${params.finalMetrics.trust}，防备=${params.finalMetrics.guard}，让步=${params.finalMetrics.concession}，紧迫=${params.finalMetrics.urgency}

完整对话记录（含每句话的潜在意图解码）：
${params.messages
  .map((m) => {
    const roleLabel =
      m.role === "user" ? "买家" : m.role === "opponent" ? "工厂" : "系统";
    const intentText = (m.latentIntent || m.innerMonologue || "").trim();
    const tagPrefix = m.intentTag?.trim() ? `${m.intentTag.trim()}：` : "";
    const noteLabel = m.role === "user" ? "我方信号" : "对方意图";
    return `第${m.turnIndex}轮 ${roleLabel}：${m.content}${
      intentText ? ` （${noteLabel} ${tagPrefix}${intentText}）` : ""
    }`;
  })
  .join("\n")}

请生成复盘报告。`;

  let modelUsed = activeAIConfig.reasoningModel;
  let fallbackUsed = false;
  type RawReview = {
    overallScore: number;
    summary: string;
    dimensions: DimensionScore[];
    highlights: ReviewReportOutput["highlights"];
    mistakes: ReviewReportOutput["mistakes"];
    nextDrillTip: string;
  };
  let parsed: RawReview;

  try {
    parsed = await callGeminiStructured<RawReview>({
      model: activeAIConfig.reasoningModel,
      systemInstruction,
      input: prompt,
      schema: REVIEW_REPORT_SCHEMA,
      maxOutputTokens: 32768,
      label: "generateReviewReport",
      readTimeout: 150000,
    });
  } catch (err) {
    if (
      shouldFallbackToFastModel(err) &&
      activeAIConfig.reasoningModel !== activeAIConfig.fastModel
    ) {
      modelUsed = activeAIConfig.fastModel;
      fallbackUsed = true;
      parsed = await callGeminiStructured<RawReview>({
        model: activeAIConfig.fastModel,
        systemInstruction,
        input: prompt,
        schema: REVIEW_REPORT_SCHEMA,
        maxOutputTokens: 32768,
        label: "generateReviewReportFallback",
      });
    } else {
      throw err;
    }
  }

  const labelMap: Record<DimensionScore["key"], string> = {
    trust: "信任建立",
    pacing: "节奏把控",
    anchor: "锚点保护",
    probing: "追问深度",
    riskControl: "防套路",
    cta: "推进动作",
  };

  const normalizedDimensions: DimensionScore[] = (
    ["trust", "pacing", "anchor", "probing", "riskControl", "cta"] as const
  ).map((key) => {
    const found = parsed.dimensions?.find((d) => d.key === key);
    return {
      key,
      label: found?.label || labelMap[key],
      score: clamp(found?.score ?? 65, 0, 100),
      comment: String(found?.comment || "继续保持稳定沟通节奏。"),
    };
  });

  const computedScore = clamp(
    parsed.overallScore ??
      Math.round(
        normalizedDimensions.reduce((sum, d) => sum + d.score, 0) /
          normalizedDimensions.length
      ),
    0,
    100
  );

  return {
    overallScore: computedScore,
    grade: computeGrade(computedScore),
    summary: String(parsed.summary || "已完成本场谈判复盘。"),
    dimensions: normalizedDimensions,
    highlights: Array.isArray(parsed.highlights) ? parsed.highlights.slice(0, 3) : [],
    mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes.slice(0, 3) : [],
    nextDrillTip: String(parsed.nextDrillTip || "建议再切到盲测模式练习一次。"),
    modelUsed,
    fallbackUsed,
    aiMode: "gemini",
  };
}

export async function analyzeWeChatScreenshots(params: {
  images: Array<{ base64: string; mimeType: string }>;
  note?: string;
  sellerProfile?: SellerProfile;
}): Promise<ScreenshotAnalysisResult> {
  if (!isGeminiConfigured()) {
    if (activeAIConfig.allowDemoFallback) {
      return demoScreenshotAnalysis({
        imageCount: params.images.length,
        note: params.note,
      });
    }
    throw new Error("未配置 Gemini API Key，且已关闭本地演示模式");
  }

  const systemInstruction = `你是熟悉跨境电商供应链的老采购，通过微信聊天截图判断工厂销售的施压套路、真实意图和避而不谈的问题。
请分析用户上传的 1 到 5 张微信聊天记录截图（左侧通常为工厂或供应商，右侧为卖家本人）：
1. 总结当前局势 situationSummary、对方真实意图 opponentIntent、当前阶段 detectedStage 和风险点 riskFlags；
2. 按时间顺序提取截图里的每一句关键微信气泡放入 sentenceDecodes（speaker 区分 opponent 和 user），逐句解码这句话背后的潜在意图或暴露出的信号（tag 用2到5字短标签，intent 用一句大白话）；
3. 给出 3 条不同风格的下一句微信回复建议，带入卖家身份名片，口语化可直接复制发送；
4. 生成 extractedScenario，让用户可还原这位对手进模拟聊天室继续练（openingMessages 摘取或还原对方最新发来的 1 到 2 句话，openingIntents 与 openingMessages 一一对应解码每句开场白的意图）。${STYLE_GUARDRAIL}`;

  const inputParts: Array<
    | { type: "text"; text: string }
    | { type: "image"; data: string; mime_type: string }
  > = [
    {
      type: "text",
      text: `卖家身份名片：${formatSellerContext(params.sellerProfile)}\n卖家补充背景：${
        params.note?.trim() || "无"
      }\n共上传 ${params.images.length} 张微信聊天截图，请逐句解码每条关键消息的潜在意图，并给出局势分析、回复建议与可练习副本。`,
    },
    ...params.images.map((img) => ({
      type: "image" as const,
      data: img.base64.replace(/^data:[^;]+;base64,/, ""),
      mime_type: img.mimeType || "image/jpeg",
    })),
  ];

  const parsed = await callGeminiStructured<
    Omit<ScreenshotAnalysisResult, "aiMode" | "modelUsed">
  >({
    model: activeAIConfig.fastModel,
    systemInstruction,
    input: inputParts,
    schema: SCREENSHOT_ANALYSIS_SCHEMA,
    maxOutputTokens: 32768,
    label: "analyzeWeChatScreenshots",
    readTimeout: 150000,
  });

  const normalizedExtracted = normalizeScenarioDraft(
    parsed.extractedScenario,
    "截图还原：供应商对手"
  );
  const sentenceDecodes: ScreenshotSentenceDecode[] = Array.isArray(
    parsed.sentenceDecodes
  )
    ? parsed.sentenceDecodes
        .map((item) => {
          const quote = String(item?.quote || "").trim();
          if (!quote) return null;
          const speaker: "opponent" | "user" =
            item?.speaker === "user" ? "user" : "opponent";
          const fallback =
            speaker === "user"
              ? inferUserSentenceIntent(quote, normalizedExtracted)
              : inferOpponentSentenceIntent(quote, normalizedExtracted);
          return {
            speaker,
            quote,
            tag: String(item?.tag || "").trim() || fallback.tag,
            intent: String(item?.intent || "").trim() || fallback.intent,
          };
        })
        .filter((item): item is ScreenshotSentenceDecode => Boolean(item))
    : [];

  return {
    situationSummary: String(parsed.situationSummary || "已完成截图分析"),
    opponentIntent: String(parsed.opponentIntent || "对方正在试探你的体量与底线"),
    detectedStage: String(parsed.detectedStage || "试探摸底期"),
    riskFlags: Array.isArray(parsed.riskFlags) ? parsed.riskFlags.map(String) : [],
    sentenceDecodes,
    suggestedReplies: Array.isArray(parsed.suggestedReplies)
      ? parsed.suggestedReplies.slice(0, 3)
      : [],
    extractedScenario: normalizedExtracted,
    aiMode: "gemini",
    modelUsed: activeAIConfig.fastModel,
  };
}

export async function generateRandomScenario(params: {
  difficulty?: string;
  category?: string;
  excludeTitles?: string[];
  sellerProfile?: SellerProfile;
}): Promise<RandomScenarioOutput> {
  if (!isGeminiConfigured()) {
    if (activeAIConfig.allowDemoFallback) {
      return demoRandomScenario(params);
    }
    throw new Error("未配置 Gemini API Key，且已关闭本地演示模式");
  }

  const targetDiff =
    params.difficulty && params.difficulty !== "随机"
      ? params.difficulty
      : "进阶、高压或地狱级中随机选一个";
  const seedHint = Math.random().toString(36).slice(2, 8);

  const systemInstruction = `你是跨境电商供应链谈判场景设计师，需要为亚马逊卖家随机生成一局贴近真实的 B2B 微信谈判对手与背景。
要求：
1. 每次随机切换不同地区（深圳、东莞、佛山、宁波、义乌、厦门、泉州、杭州、中山、广州等）和不同品类（私模小家电、家居收纳、户外露营、宠物智能、灯具照明、箱包、蓝牙音频、母婴玩具等）。
2. 设计真实冲突：如私模控价与伪稀缺名额、淡季砍 MOQ 与阶梯价、大货退货索赔、开模费归属、旺季临时涨价、认证报告抬头不符、交期逾期对赌、账期博弈等。
3. 必须设置 2 到 3 个合理但隐蔽的 hiddenTraps（工厂不会主动说）以及 2 到 4 个 keyQuestions（买家应该追问到底的问题）。
4. openingMessages 必须是 1 到 2 条短句，还原微信真实开场；openingIntents 必须与 openingMessages 数量和顺序一致，逐句解码每一句开场白背后的意图。${STYLE_GUARDRAIL}`;

  const prompt = `随机种子：${seedHint}
期望难度：${targetDiff}
${params.category ? `偏好品类或主题：${params.category}` : ""}
卖家背景：${formatSellerContext(params.sellerProfile)}
${params.excludeTitles?.length ? `请避开以下已出现过的标题：${params.excludeTitles.join("、")}` : ""}

请生成一局全新的供应链微信谈判场景。`;

  const parsed = await callGeminiStructured<Partial<ScenarioDraft>>({
    model: activeAIConfig.fastModel,
    systemInstruction,
    input: prompt,
    schema: SCENARIO_DRAFT_SCHEMA,
    maxOutputTokens: 32768,
    interactiveLowThinking: true,
    label: "generateRandomScenario",
  });

  return {
    scenario: normalizeScenarioDraft(parsed, "随机供应链谈判"),
    aiMode: "gemini",
    modelUsed: activeAIConfig.fastModel,
  };
}

export async function customizeScenarioChat(params: {
  messages: BuilderChatMessage[];
  sellerProfile?: SellerProfile;
  forceGenerate?: boolean;
}): Promise<CustomizeChatResult> {
  if (!isGeminiConfigured()) {
    if (activeAIConfig.allowDemoFallback) {
      return demoCustomizeScenarioChat(params);
    }
    throw new Error("未配置 Gemini API Key，且已关闭本地演示模式");
  }

  const systemInstruction = `你是协助亚马逊跨境卖家定制供应链谈判练习场景的助手，通过简短对话帮用户搭出要练的工厂对手和背景。
规则：
1. 如果用户第一句话太笼统（没说产品、报价、起订量或想练的冲突点）且未强制生成，设置 ready=false、不输出 scenarioDraft，用 1 到 2 句自然口语追问最缺的 2 个信息并填入 missingHints。
2. 如果用户已经提供了足够信息（或已聊到第 2 轮及以上，或要求强制生成），设置 ready=true，给出完整且贴合用户描述的 scenarioDraft（含 hiddenTraps、keyQuestions、1 到 2 条微信风格 openingMessages 以及一一对应的 openingIntents 意图解码），并在 reply 里简洁告知已生成或已更新，欢迎用户直接开始或继续说修改要求。
3. 后续轮次如果用户要求改难度、改价格、改起订量、加坑点或换对手性格，必须在上一版基础上保留未要求修改的细节并返回新版 scenarioDraft。${STYLE_GUARDRAIL}`;

  const transcript = params.messages
    .map((m) => `${m.role === "user" ? "用户" : "助手"}：${m.content}`)
    .join("\n");

  const prompt = `卖家身份名片：${formatSellerContext(params.sellerProfile)}
强制直接生成：${params.forceGenerate ? "是（必须输出 ready=true 和 scenarioDraft）" : "否"}

当前对话记录：
${transcript}

请回复用户并判断是否生成或更新 scenarioDraft。`;

  const parsed = await callGeminiStructured<{
    reply: string;
    ready: boolean;
    missingHints?: string[];
    scenarioDraft?: Partial<ScenarioDraft> | null;
  }>({
    model: activeAIConfig.fastModel,
    systemInstruction,
    input: prompt,
    schema: CUSTOMIZE_CHAT_SCHEMA,
    maxOutputTokens: 32768,
    interactiveLowThinking: true,
    label: "customizeScenarioChat",
  });

  const hasDraft = Boolean(
    parsed.scenarioDraft && (parsed.ready || params.forceGenerate)
  );

  return {
    reply: String(
      parsed.reply ||
        (hasDraft
          ? "已经按你说的搭好了，看看下面预览。"
          : "再说说你想谈什么产品和对方卡你的点？")
    ),
    ready: hasDraft,
    missingHints: Array.isArray(parsed.missingHints)
      ? parsed.missingHints.map(String).slice(0, 3)
      : [],
    scenarioDraft: hasDraft
      ? normalizeScenarioDraft(parsed.scenarioDraft, "定制供应链谈判")
      : null,
    aiMode: "gemini",
    modelUsed: activeAIConfig.fastModel,
  };
}
