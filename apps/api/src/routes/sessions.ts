import { Hono } from "hono";
import { z } from "zod";
import { prisma } from "../db.js";
import { serializeScenario, toScenarioSnapshot } from "../serializers.js";
import {
  generateOpponentTurn,
  generateReviewReport,
} from "../services/geminiService.js";
import {
  clamp,
  safeJsonParse,
  type DimensionScore,
  type DodgedQuestion,
  type ReviewMoment,
  type SellerProfile,
  type StateDelta,
} from "../types.js";

const sessionsRoutes = new Hono();

const createSessionSchema = z.object({
  scenarioId: z.string().min(1),
  mode: z.enum(["training", "blind"]).default("training"),
  sellerProfile: z
    .object({
      name: z.string().optional(),
      city: z.string().optional(),
      company: z.string().optional(),
      category: z.string().optional(),
      monthlyVolume: z.string().optional(),
    })
    .optional(),
});

const patchSessionSchema = z.object({
  mode: z.enum(["training", "blind"]).optional(),
});

const messageSchema = z.object({
  content: z.string().min(1).max(2000),
  sellerProfile: z
    .object({
      name: z.string().optional(),
      city: z.string().optional(),
      company: z.string().optional(),
      category: z.string().optional(),
      monthlyVolume: z.string().optional(),
    })
    .optional(),
});

function serializeMessage(m: {
  id: string;
  sessionId: string;
  role: string;
  content: string;
  turnIndex: number;
  bubbleIndex: number;
  innerMonologue: string | null;
  stateDeltaJson: string | null;
  dodgedQuestionsJson: string | null;
  stageStatus: string | null;
  aiMode: string | null;
  createdAt: Date;
}) {
  return {
    id: m.id,
    sessionId: m.sessionId,
    role: m.role,
    content: m.content,
    turnIndex: m.turnIndex,
    bubbleIndex: m.bubbleIndex,
    innerMonologue: m.innerMonologue,
    stateDelta: safeJsonParse<StateDelta | null>(m.stateDeltaJson, null),
    dodgedQuestions: safeJsonParse<DodgedQuestion[]>(m.dodgedQuestionsJson, []),
    stageStatus: m.stageStatus,
    aiMode: m.aiMode,
    createdAt: m.createdAt.toISOString(),
  };
}

function serializeReview(r: {
  id: string;
  sessionId: string;
  overallScore: number;
  grade: string;
  summary: string;
  dimensionsJson: string;
  highlightsJson: string;
  mistakesJson: string;
  nextDrillTip: string;
  modelUsed: string;
  fallbackUsed: boolean;
  aiMode: string;
  createdAt: Date;
}) {
  return {
    id: r.id,
    sessionId: r.sessionId,
    overallScore: r.overallScore,
    grade: r.grade,
    summary: r.summary,
    dimensions: safeJsonParse<DimensionScore[]>(r.dimensionsJson, []),
    highlights: safeJsonParse<ReviewMoment[]>(r.highlightsJson, []),
    mistakes: safeJsonParse<ReviewMoment[]>(r.mistakesJson, []),
    nextDrillTip: r.nextDrillTip,
    modelUsed: r.modelUsed,
    fallbackUsed: r.fallbackUsed,
    aiMode: r.aiMode,
    createdAt: r.createdAt.toISOString(),
  };
}

sessionsRoutes.post("/", async (c) => {
  const body = await c.req.json();
  const parsed = createSessionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "参数校验失败", details: parsed.error.flatten() }, 400);
  }

  const scenario = await prisma.scenario.findUnique({
    where: { id: parsed.data.scenarioId },
  });
  if (!scenario) {
    return c.json({ error: "未找到对应的谈判剧本" }, 404);
  }

  const openings = safeJsonParse<string[]>(scenario.openingMessagesJson, []);
  const seedMessages =
    openings.length > 0
      ? openings
      : ["你好，关于你问的款，咱们先确认下你的店铺体量吧"];

  const session = await prisma.session.create({
    data: {
      scenarioId: scenario.id,
      mode: parsed.data.mode,
      status: "active",
      stageStatus: "opening",
      trust: scenario.initialTrust,
      guard: scenario.initialGuard,
      concession: scenario.initialConcession,
      urgency: scenario.initialUrgency,
      sellerProfileJson: JSON.stringify(parsed.data.sellerProfile || {}),
      turnCount: 0,
      messages: {
        create: seedMessages.map((content, idx) => ({
          role: "opponent",
          content,
          turnIndex: 0,
          bubbleIndex: idx,
          innerMonologue:
            idx === 0
              ? "先甩出强势条件摸摸底，看对方是正经跨境大卖还是套图纸同行。"
              : null,
          stageStatus: "opening",
          aiMode: "preset",
        })),
      },
    },
    include: {
      scenario: true,
      messages: { orderBy: { createdAt: "asc" } },
      review: true,
    },
  });

  return c.json(
    {
      session: {
        id: session.id,
        scenarioId: session.scenarioId,
        mode: session.mode,
        status: session.status,
        stageStatus: session.stageStatus,
        metrics: {
          trust: session.trust,
          guard: session.guard,
          concession: session.concession,
          urgency: session.urgency,
        },
        lastDelta: safeJsonParse<StateDelta | null>(session.lastDeltaJson, null),
        lastDodgedQuestions: safeJsonParse<DodgedQuestion[]>(
          session.lastDodgedJson,
          []
        ),
        turnCount: session.turnCount,
        sellerProfile: safeJsonParse<SellerProfile>(
          session.sellerProfileJson,
          {}
        ),
        createdAt: session.createdAt.toISOString(),
        updatedAt: session.updatedAt.toISOString(),
        scenario: serializeScenario(session.scenario),
        messages: session.messages.map(serializeMessage),
        review: session.review ? serializeReview(session.review) : null,
      },
    },
    201
  );
});

sessionsRoutes.get("/", async (c) => {
  const statusFilter = c.req.query("status");
  const sessions = await prisma.session.findMany({
    where: statusFilter ? { status: statusFilter } : undefined,
    include: {
      scenario: true,
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
      review: true,
    },
    orderBy: { updatedAt: "desc" },
  });

  return c.json({
    sessions: sessions.map((s) => ({
      id: s.id,
      scenarioId: s.scenarioId,
      mode: s.mode,
      status: s.status,
      stageStatus: s.stageStatus,
      turnCount: s.turnCount,
      metrics: {
        trust: s.trust,
        guard: s.guard,
        concession: s.concession,
        urgency: s.urgency,
      },
      lastMessage: s.messages[0] ? serializeMessage(s.messages[0]) : null,
      scenario: serializeScenario(s.scenario),
      review: s.review ? serializeReview(s.review) : null,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    })),
  });
});

sessionsRoutes.get("/:id", async (c) => {
  const id = c.req.param("id");
  const session = await prisma.session.findUnique({
    where: { id },
    include: {
      scenario: true,
      messages: { orderBy: [{ createdAt: "asc" }, { bubbleIndex: "asc" }] },
      review: true,
    },
  });

  if (!session) {
    return c.json({ error: "未找到该谈判会话" }, 404);
  }

  return c.json({
    session: {
      id: session.id,
      scenarioId: session.scenarioId,
      mode: session.mode,
      status: session.status,
      stageStatus: session.stageStatus,
      metrics: {
        trust: session.trust,
        guard: session.guard,
        concession: session.concession,
        urgency: session.urgency,
      },
      lastDelta: safeJsonParse<StateDelta | null>(session.lastDeltaJson, null),
      lastDodgedQuestions: safeJsonParse<DodgedQuestion[]>(
        session.lastDodgedJson,
        []
      ),
      turnCount: session.turnCount,
      sellerProfile: safeJsonParse<SellerProfile>(
        session.sellerProfileJson,
        {}
      ),
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString(),
      scenario: serializeScenario(session.scenario),
      messages: session.messages.map(serializeMessage),
      review: session.review ? serializeReview(session.review) : null,
    },
  });
});

sessionsRoutes.patch("/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  const parsed = patchSessionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "参数校验失败" }, 400);
  }

  const updated = await prisma.session.update({
    where: { id },
    data: {
      ...(parsed.data.mode ? { mode: parsed.data.mode } : {}),
    },
  });

  return c.json({
    id: updated.id,
    mode: updated.mode,
  });
});

sessionsRoutes.post("/:id/message", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  const parsed = messageSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "消息内容不能为空", details: parsed.error.flatten() }, 400);
  }

  const session = await prisma.session.findUnique({
    where: { id },
    include: {
      scenario: true,
      messages: { orderBy: [{ createdAt: "asc" }, { bubbleIndex: "asc" }] },
    },
  });

  if (!session) {
    return c.json({ error: "未找到该谈判会话" }, 404);
  }

  const nextTurnIndex = session.turnCount + 1;
  const savedSellerProfile = safeJsonParse<SellerProfile>(
    session.sellerProfileJson,
    {}
  );
  const sellerProfile = parsed.data.sellerProfile
    ? { ...savedSellerProfile, ...parsed.data.sellerProfile }
    : savedSellerProfile;

  const currentMetrics = {
    trust: session.trust,
    guard: session.guard,
    concession: session.concession,
    urgency: session.urgency,
  };

  const userMsg = await prisma.message.create({
    data: {
      sessionId: session.id,
      role: "user",
      content: parsed.data.content.trim(),
      turnIndex: nextTurnIndex,
      bubbleIndex: 0,
      stageStatus: session.stageStatus,
    },
  });

  const turnResult = await generateOpponentTurn({
    scenario: toScenarioSnapshot(session.scenario),
    history: session.messages.map((m) => ({
      role: m.role,
      content: m.content,
      turnIndex: m.turnIndex,
      innerMonologue: m.innerMonologue,
    })),
    userMessage: parsed.data.content.trim(),
    currentMetrics,
    sellerProfile,
  });

  const newMetrics = {
    trust: clamp(currentMetrics.trust + turnResult.state_delta.trust, 0, 100),
    guard: clamp(currentMetrics.guard + turnResult.state_delta.guard, 0, 100),
    concession: clamp(
      currentMetrics.concession + turnResult.state_delta.concession,
      0,
      100
    ),
    urgency: clamp(
      currentMetrics.urgency + turnResult.state_delta.urgency,
      0,
      100
    ),
  };

  const opponentMsgs = [];
  for (let i = 0; i < turnResult.reply_messages.length; i++) {
    const isLast = i === turnResult.reply_messages.length - 1;
    const saved = await prisma.message.create({
      data: {
        sessionId: session.id,
        role: "opponent",
        content: turnResult.reply_messages[i],
        turnIndex: nextTurnIndex,
        bubbleIndex: i,
        innerMonologue: turnResult.inner_monologue,
        stateDeltaJson: isLast ? JSON.stringify(turnResult.state_delta) : null,
        dodgedQuestionsJson: isLast
          ? JSON.stringify(turnResult.dodged_questions)
          : null,
        stageStatus: turnResult.stage_status,
        aiMode: turnResult.aiMode,
      },
    });
    opponentMsgs.push(saved);
  }

  await prisma.session.update({
    where: { id: session.id },
    data: {
      trust: newMetrics.trust,
      guard: newMetrics.guard,
      concession: newMetrics.concession,
      urgency: newMetrics.urgency,
      stageStatus: turnResult.stage_status,
      lastDeltaJson: JSON.stringify(turnResult.state_delta),
      lastDodgedJson: JSON.stringify(turnResult.dodged_questions),
      sellerProfileJson: JSON.stringify(sellerProfile),
      turnCount: nextTurnIndex,
    },
  });

  return c.json({
    userMessage: serializeMessage(userMsg),
    opponentMessages: opponentMsgs.map(serializeMessage),
    metrics: newMetrics,
    turnResult,
  });
});

sessionsRoutes.post("/:id/review", async (c) => {
  const id = c.req.param("id");
  const session = await prisma.session.findUnique({
    where: { id },
    include: {
      scenario: true,
      messages: { orderBy: [{ createdAt: "asc" }, { bubbleIndex: "asc" }] },
      review: true,
    },
  });

  if (!session) {
    return c.json({ error: "未找到该谈判会话" }, 404);
  }

  const report = await generateReviewReport({
    scenario: toScenarioSnapshot(session.scenario),
    messages: session.messages.map((m) => ({
      role: m.role,
      content: m.content,
      turnIndex: m.turnIndex,
      innerMonologue: m.innerMonologue,
    })),
    finalMetrics: {
      trust: session.trust,
      guard: session.guard,
      concession: session.concession,
      urgency: session.urgency,
    },
  });

  const saved = await prisma.reviewReport.upsert({
    where: { sessionId: session.id },
    update: {
      overallScore: report.overallScore,
      grade: report.grade,
      summary: report.summary,
      dimensionsJson: JSON.stringify(report.dimensions),
      highlightsJson: JSON.stringify(report.highlights),
      mistakesJson: JSON.stringify(report.mistakes),
      nextDrillTip: report.nextDrillTip,
      modelUsed: report.modelUsed,
      fallbackUsed: report.fallbackUsed,
      aiMode: report.aiMode,
    },
    create: {
      sessionId: session.id,
      overallScore: report.overallScore,
      grade: report.grade,
      summary: report.summary,
      dimensionsJson: JSON.stringify(report.dimensions),
      highlightsJson: JSON.stringify(report.highlights),
      mistakesJson: JSON.stringify(report.mistakes),
      nextDrillTip: report.nextDrillTip,
      modelUsed: report.modelUsed,
      fallbackUsed: report.fallbackUsed,
      aiMode: report.aiMode,
    },
  });

  await prisma.session.update({
    where: { id: session.id },
    data: { status: "completed" },
  });

  return c.json({
    review: serializeReview(saved),
    scenario: serializeScenario(session.scenario),
  });
});

export default sessionsRoutes;
