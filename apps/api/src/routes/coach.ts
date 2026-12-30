import { Hono } from "hono";
import { z } from "zod";
import { prisma } from "../db.js";
import { toScenarioSnapshot } from "../serializers.js";
import { analyzeDraftCheck } from "../services/geminiService.js";
import { safeJsonParse, type DodgedQuestion, type SellerProfile } from "../types.js";

const coachRoutes = new Hono();

const draftCheckSchema = z.object({
  draft: z.string().min(1).max(2000),
  sessionId: z.string().optional(),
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

coachRoutes.post("/draft-check", async (c) => {
  const body = await c.req.json();
  const parsed = draftCheckSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "请先在输入框填写草稿内容", details: parsed.error.flatten() },
      400
    );
  }

  let scenario = undefined;
  let history = undefined;
  let dodgedTopics: string[] = [];
  let sellerProfile: SellerProfile | undefined = parsed.data.sellerProfile;

  if (parsed.data.sessionId) {
    const session = await prisma.session.findUnique({
      where: { id: parsed.data.sessionId },
      include: {
        scenario: true,
        messages: { orderBy: [{ createdAt: "asc" }, { bubbleIndex: "asc" }] },
      },
    });
    if (session) {
      scenario = toScenarioSnapshot(session.scenario);
      history = session.messages.map((m) => ({
        role: m.role,
        content: m.content,
        turnIndex: m.turnIndex,
        innerMonologue: m.innerMonologue,
      }));
      const dodged = safeJsonParse<DodgedQuestion[]>(session.lastDodgedJson, []);
      dodgedTopics = dodged.map((d) => d.topic);
      const savedProfile = safeJsonParse<SellerProfile>(
        session.sellerProfileJson,
        {}
      );
      sellerProfile = { ...savedProfile, ...parsed.data.sellerProfile };
    }
  }

  const result = await analyzeDraftCheck({
    draft: parsed.data.draft,
    scenario,
    history,
    sellerProfile,
    dodgedTopics,
  });

  return c.json({ result });
});

export default coachRoutes;
