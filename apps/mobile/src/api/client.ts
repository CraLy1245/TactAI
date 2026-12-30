import type {
  BuilderChatMessage,
  ChatMessage,
  CustomizeChatResult,
  DodgedQuestion,
  DraftCheckResult,
  HealthResponse,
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

async function requestJson<T>(
  baseUrl: string,
  path: string,
  init?: RequestInit
): Promise<T> {
  const url = `${baseUrl.replace(/\/+$/, "")}${path}`;
  const resp = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.error || data?.message || `请求失败 (${resp.status})`);
  }
  return data as T;
}

export const api = {
  health(baseUrl: string) {
    return requestJson<HealthResponse>(baseUrl, "/api/health");
  },

  getScenarios(baseUrl: string) {
    return requestJson<{ scenarios: Scenario[] }>(baseUrl, "/api/scenarios");
  },

  createScenario(
    baseUrl: string,
    payload: {
      title: string;
      difficulty: string;
      category: string;
      description: string;
      opponentName: string;
      opponentRole: string;
      opponentCompany: string;
      persona: string;
      dealContext: string;
      hiddenTraps: string[];
      keyQuestions: string[];
      openingMessages: string[];
      initialTrust?: number;
      initialGuard?: number;
      initialConcession?: number;
      initialUrgency?: number;
      source?: "random" | "chat_custom" | "custom" | "screenshot";
    }
  ) {
    return requestJson<{ scenario: Scenario }>(baseUrl, "/api/scenarios", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  generateRandomScenario(
    baseUrl: string,
    payload: {
      difficulty?: string;
      category?: string;
      excludeTitles?: string[];
      sellerProfile?: SellerProfile;
      autoSave?: boolean;
    }
  ) {
    return requestJson<RandomScenarioResult>(baseUrl, "/api/scenarios/random", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  customizeScenarioChat(
    baseUrl: string,
    payload: {
      messages: BuilderChatMessage[];
      sellerProfile?: SellerProfile;
      forceGenerate?: boolean;
    }
  ) {
    return requestJson<{ result: CustomizeChatResult }>(
      baseUrl,
      "/api/scenarios/customize-chat",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },

  deleteScenario(baseUrl: string, id: string) {
    return requestJson<{ ok: boolean; id: string }>(
      baseUrl,
      `/api/scenarios/${id}`,
      {
        method: "DELETE",
      }
    );
  },

  analyzeScreenshots(
    baseUrl: string,
    payload: {
      images: Array<{ base64: string; mimeType: string }>;
      note?: string;
      sellerProfile?: SellerProfile;
      autoCreateScenario?: boolean;
    }
  ) {
    return requestJson<{
      analysis: ScreenshotAnalysisResult;
      scenario: Scenario | null;
    }>(baseUrl, "/api/scenarios/from-screenshots", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  createSession(
    baseUrl: string,
    payload: {
      scenarioId: string;
      mode?: SessionMode;
      sellerProfile?: SellerProfile;
    }
  ) {
    return requestJson<{ session: SessionDetail }>(baseUrl, "/api/sessions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getSessions(baseUrl: string, status?: "active" | "completed") {
    const query = status ? `?status=${status}` : "";
    return requestJson<{ sessions: SessionSummary[] }>(
      baseUrl,
      `/api/sessions${query}`
    );
  },

  getSession(baseUrl: string, id: string) {
    return requestJson<{ session: SessionDetail }>(
      baseUrl,
      `/api/sessions/${id}`
    );
  },

  updateSessionMode(baseUrl: string, id: string, mode: SessionMode) {
    return requestJson<{ id: string; mode: SessionMode }>(
      baseUrl,
      `/api/sessions/${id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ mode }),
      }
    );
  },

  sendMessage(
    baseUrl: string,
    sessionId: string,
    payload: { content: string; sellerProfile?: SellerProfile }
  ) {
    return requestJson<{
      userMessage: ChatMessage;
      opponentMessages: ChatMessage[];
      metrics: StateMetrics;
      turnResult: {
        reply_messages: string[];
        inner_monologue: string;
        state_delta: StateDelta;
        dodged_questions: DodgedQuestion[];
        stage_status: string;
        aiMode: "gemini" | "demo";
        modelUsed: string;
      };
    }>(baseUrl, `/api/sessions/${sessionId}/message`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  generateReview(baseUrl: string, sessionId: string) {
    return requestJson<{ review: ReviewReport; scenario: Scenario }>(
      baseUrl,
      `/api/sessions/${sessionId}/review`,
      {
        method: "POST",
      }
    );
  },

  draftCheck(
    baseUrl: string,
    payload: {
      draft: string;
      sessionId?: string;
      sellerProfile?: SellerProfile;
    }
  ) {
    return requestJson<{ result: DraftCheckResult }>(
      baseUrl,
      "/api/coach/draft-check",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },

  getPlaybook(baseUrl: string, tag?: string) {
    const query =
      tag && tag !== "全部" ? `?tag=${encodeURIComponent(tag)}` : "";
    return requestJson<{ items: PlaybookItem[] }>(
      baseUrl,
      `/api/playbook${query}`
    );
  },

  createPlaybookItem(
    baseUrl: string,
    payload: {
      tag: string;
      title: string;
      content: string;
      scenarioNote?: string;
      source?: "custom" | "review" | "screenshot";
    }
  ) {
    return requestJson<{ item: PlaybookItem }>(baseUrl, "/api/playbook", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updatePlaybookItem(
    baseUrl: string,
    id: string,
    payload: {
      tag?: string;
      title?: string;
      content?: string;
      scenarioNote?: string;
    }
  ) {
    return requestJson<{ item: PlaybookItem }>(baseUrl, `/api/playbook/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  deletePlaybookItem(baseUrl: string, id: string) {
    return requestJson<{ ok: boolean; id: string }>(
      baseUrl,
      `/api/playbook/${id}`,
      {
        method: "DELETE",
      }
    );
  },
};
