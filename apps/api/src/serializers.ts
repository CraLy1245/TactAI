import type { Scenario } from "@prisma/client";
import { safeJsonParse } from "./types.js";
import type { ScenarioSnapshot } from "./services/demoEngine.js";

export function serializeScenario(s: Scenario) {
  return {
    id: s.id,
    slug: s.slug,
    title: s.title,
    difficulty: s.difficulty,
    category: s.category,
    description: s.description,
    opponentName: s.opponentName,
    opponentRole: s.opponentRole,
    opponentCompany: s.opponentCompany,
    opponentAvatar: s.opponentAvatar,
    persona: s.persona,
    dealContext: s.dealContext,
    hiddenTraps: safeJsonParse<string[]>(s.hiddenTrapsJson, []),
    keyQuestions: safeJsonParse<string[]>(s.keyQuestionsJson, []),
    openingMessages: safeJsonParse<string[]>(s.openingMessagesJson, []),
    initialTrust: s.initialTrust,
    initialGuard: s.initialGuard,
    initialConcession: s.initialConcession,
    initialUrgency: s.initialUrgency,
    source: s.source,
    isPreset: s.isPreset,
    createdAt: s.createdAt.toISOString(),
  };
}

export function toScenarioSnapshot(s: Scenario): ScenarioSnapshot {
  return {
    title: s.title,
    difficulty: s.difficulty,
    category: s.category,
    opponentName: s.opponentName,
    opponentRole: s.opponentRole,
    opponentCompany: s.opponentCompany,
    persona: s.persona,
    dealContext: s.dealContext,
    hiddenTraps: safeJsonParse<string[]>(s.hiddenTrapsJson, []),
    keyQuestions: safeJsonParse<string[]>(s.keyQuestionsJson, []),
  };
}
