import { Hono } from "hono";
import { z } from "zod";
import { prisma } from "../db.js";
import { serializeScenario } from "../serializers.js";
import { analyzeWeChatScreenshots } from "../services/geminiService.js";
import { clamp } from "../types.js";

const scenariosRoutes = new Hono();

const createScenarioSchema = z.object({
  title: z.string().min(1).max(80),
  difficulty: z.string().min(1).max(20).default("自定义"),
  category: z.string().min(1).max(40).default("供应链谈判"),
  description: z.string().min(1).max(400).default("自定义谈判演练剧本"),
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
  source: z.enum(["preset", "custom", "screenshot"]).default("custom"),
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
  sellerProfile: z
    .object({
      name: z.string().optional(),
      city: z.string().optional(),
      company: z.string().optional(),
      category: z.string().optional(),
      monthlyVolume: z.string().optional(),
    })
    .optional(),
  autoCreateScenario: z.boolean().default(true),
});

scenariosRoutes.get("/", async (c) => {
  const items = await prisma.scenario.findMany({
    orderBy: [{ isPreset: "desc" }, { createdAt: "desc" }],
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

scenariosRoutes.post("/from-screenshots", async (c) => {
  const body = await c.req.json();
  const parsed = screenshotRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "请上传 1~5 张有效的微信截图", details: parsed.error.flatten() },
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

export default scenariosRoutes;
