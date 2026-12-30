import { Hono } from "hono";
import { z } from "zod";
import { prisma } from "../db.js";
import { serializeScenario } from "../serializers.js";
import {
  analyzeWeChatScreenshots,
  customizeScenarioChat,
  generateRandomScenario,
} from "../services/geminiService.js";
import { clamp } from "../types.js";

const scenariosRoutes = new Hono();

const sellerProfileSchema = z
  .object({
    name: z.string().optional(),
    city: z.string().optional(),
    company: z.string().optional(),
    category: z.string().optional(),
    monthlyVolume: z.string().optional(),
  })
  .optional();

const createScenarioSchema = z.object({
  title: z.string().min(1).max(80),
  difficulty: z.string().min(1).max(20).default("进阶"),
  category: z.string().min(1).max(40).default("供应链谈判"),
  description: z.string().min(1).max(400).default("自定义供应链谈判场景"),
  opponentName: z.string().min(1).max(30).default("工厂销售"),
  opponentRole: z.string().min(1).max(30).default("销售经理"),
  opponentCompany: z.string().min(1).max(60).default("供应商工厂"),
  opponentAvatar: z.string().max(4).optional(),
  persona: z.string().min(1).max(1200).default("语气口语化、防备心强、看重单量与利润的供应商。"),
  dealContext: z.string().min(1).max(1200).default("围绕价格、MOQ、交期和合规认证进行微信谈判。"),
  hiddenTraps: z.array(z.string()).default([]),
  keyQuestions: z.array(z.string()).default([]),
  openingMessages: z.array(z.string()).min(1).max(3).default(["老板你好，这块我们常规起订量不低，你先说下需求吧"]),
  initialTrust: z.number().min(0).max(100).default(35),
  initialGuard: z.number().min(0).max(100).default(65),
  initialConcession: z.number().min(0).max(100).default(20),
  initialUrgency: z.number().min(0).max(100).default(40),
  source: z.enum(["random", "chat_custom", "custom", "screenshot"]).default("custom"),
});

const randomScenarioSchema = z.object({
  difficulty: z.string().max(20).optional(),
  category: z.string().max(40).optional(),
  excludeTitles: z.array(z.string()).max(30).optional(),
  sellerProfile: sellerProfileSchema,
  autoSave: z.boolean().default(false),
});

const customizeChatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(1500),
      })
    )
    .min(1)
    .max(20),
  sellerProfile: sellerProfileSchema,
  forceGenerate: z.boolean().default(false),
});

const screenshotRequestSchema = z.object({
  images: z
    .array(
      z.object({
        base64: z.string().min(1),
        mimeType: z.string().default("image/jpeg"),
      })
    )
    .min(1)
    .max(5),
  note: z.string().max(500).optional(),
  sellerProfile: sellerProfileSchema,
  autoCreateScenario: z.boolean().default(true),
});

scenariosRoutes.get("/", async (c) => {
  const items = await prisma.scenario.findMany({
    orderBy: { createdAt: "desc" },
  });
  return c.json({
    scenarios: items.map(serializeScenario),
  });
});

scenariosRoutes.post("/", async (c) => {
  const body = await c.req.json();
  const parsed = createScenarioSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "参数校验失败", details: parsed.error.flatten() },
      400
    );
  }

  const d = parsed.data;
  const created = await prisma.scenario.create({
    data: {
      title: d.title.trim(),
      difficulty: d.difficulty,
      category: d.category,
      description: d.description.trim(),
      opponentName: d.opponentName.trim(),
      opponentRole: d.opponentRole.trim(),
      opponentCompany: d.opponentCompany.trim(),
      opponentAvatar: (d.opponentAvatar || d.opponentName.slice(0, 1) || "厂").slice(0, 1),
      persona: d.persona.trim(),
      dealContext: d.dealContext.trim(),
      hiddenTrapsJson: JSON.stringify(d.hiddenTraps),
      keyQuestionsJson: JSON.stringify(d.keyQuestions),
      openingMessagesJson: JSON.stringify(d.openingMessages.filter(Boolean).slice(0, 2)),
      initialTrust: clamp(d.initialTrust, 0, 100),
      initialGuard: clamp(d.initialGuard, 0, 100),
      initialConcession: clamp(d.initialConcession, 0, 100),
      initialUrgency: clamp(d.initialUrgency, 0, 100),
      source: d.source,
      isPreset: false,
    },
  });

  return c.json({ scenario: serializeScenario(created) }, 201);
});

scenariosRoutes.post("/random", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = randomScenarioSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "参数校验失败", details: parsed.error.flatten() }, 400);
  }

  const generated = await generateRandomScenario({
    difficulty: parsed.data.difficulty,
    category: parsed.data.category,
    excludeTitles: parsed.data.excludeTitles,
    sellerProfile: parsed.data.sellerProfile,
  });

  let createdScenario = null;
  if (parsed.data.autoSave) {
    const ex = generated.scenario;
    const saved = await prisma.scenario.create({
      data: {
        title: ex.title,
        difficulty: ex.difficulty,
        category: ex.category,
        description: ex.description,
        opponentName: ex.opponentName,
        opponentRole: ex.opponentRole,
        opponentCompany: ex.opponentCompany,
        opponentAvatar: (ex.opponentAvatar || ex.opponentName.slice(0, 1) || "厂").slice(0, 1),
        persona: ex.persona,
        dealContext: ex.dealContext,
        hiddenTrapsJson: JSON.stringify(ex.hiddenTraps),
        keyQuestionsJson: JSON.stringify(ex.keyQuestions),
        openingMessagesJson: JSON.stringify(ex.openingMessages.slice(0, 2)),
        initialTrust: clamp(ex.initialTrust, 0, 100),
        initialGuard: clamp(ex.initialGuard, 0, 100),
        initialConcession: clamp(ex.initialConcession, 0, 100),
        initialUrgency: clamp(ex.initialUrgency, 0, 100),
        source: "random",
        isPreset: false,
      },
    });
    createdScenario = serializeScenario(saved);
  }

  return c.json(
    {
      draft: generated.scenario,
      scenario: createdScenario,
      aiMode: generated.aiMode,
      modelUsed: generated.modelUsed,
    },
    parsed.data.autoSave ? 201 : 200
  );
});

scenariosRoutes.post("/customize-chat", async (c) => {
  const body = await c.req.json();
  const parsed = customizeChatSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "请先输入你想定制的谈判描述", details: parsed.error.flatten() },
      400
    );
  }

  const result = await customizeScenarioChat({
    messages: parsed.data.messages,
    sellerProfile: parsed.data.sellerProfile,
    forceGenerate: parsed.data.forceGenerate,
  });

  return c.json({ result });
});

scenariosRoutes.post("/from-screenshots", async (c) => {
  const body = await c.req.json();
  const parsed = screenshotRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "请上传 1 到 5 张有效的微信截图", details: parsed.error.flatten() },
      400
    );
  }

  const analysis = await analyzeWeChatScreenshots({
    images: parsed.data.images,
    note: parsed.data.note,
    sellerProfile: parsed.data.sellerProfile,
  });

  let createdScenario = null;
  if (parsed.data.autoCreateScenario) {
    const ex = analysis.extractedScenario;
    const saved = await prisma.scenario.create({
      data: {
        title: ex.title,
        difficulty: ex.difficulty,
        category: ex.category,
        description: ex.description,
        opponentName: ex.opponentName,
        opponentRole: ex.opponentRole,
        opponentCompany: ex.opponentCompany,
        opponentAvatar: (ex.opponentAvatar || ex.opponentName.slice(0, 1) || "微").slice(0, 1),
        persona: ex.persona,
        dealContext: ex.dealContext,
        hiddenTrapsJson: JSON.stringify(ex.hiddenTraps),
        keyQuestionsJson: JSON.stringify(ex.keyQuestions),
        openingMessagesJson: JSON.stringify(ex.openingMessages.slice(0, 2)),
        initialTrust: clamp(ex.initialTrust, 0, 100),
        initialGuard: clamp(ex.initialGuard, 0, 100),
        initialConcession: clamp(ex.initialConcession, 0, 100),
        initialUrgency: clamp(ex.initialUrgency, 0, 100),
        source: "screenshot",
        isPreset: false,
      },
    });
    createdScenario = serializeScenario(saved);
  }

  return c.json(
    {
      analysis,
      scenario: createdScenario,
    },
    201
  );
});

scenariosRoutes.delete("/:id", async (c) => {
  const id = c.req.param("id");
  const exists = await prisma.scenario.findUnique({ where: { id } });
  if (!exists) {
    return c.json({ error: "场景不存在" }, 404);
  }
  await prisma.scenario.delete({ where: { id } });
  return c.json({ ok: true, id });
});

export default scenariosRoutes;
