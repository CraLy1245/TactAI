import { Hono } from "hono";
import { config, getActiveAiMode, isGeminiConfigured } from "../config.js";
import { prisma } from "../db.js";

const healthRoutes = new Hono();

healthRoutes.get("/", async (c) => {
  let dbOk = false;
  let scenarioCount = 0;
  try {
    scenarioCount = await prisma.scenario.count();
    dbOk = true;
  } catch {
    dbOk = false;
  }

  return c.json({
    ok: dbOk,
    service: "DealForge Mobile API",
    timestamp: new Date().toISOString(),
    dbOk,
    scenarioCount,
    geminiConfigured: isGeminiConfigured(),
    aiMode: getActiveAiMode(),
    demoFallbackEnabled: config.allowDemoFallback,
    models: {
      fast: config.fastModel,
      reasoning: config.reasoningModel,
    },
  });
});

export default healthRoutes;
