export type SessionMode = "training" | "blind";
export type SessionStatus = "active" | "completed";

export interface SellerProfile {
  name: string;
  city: string;
  company: string;
  category: string;
  monthlyVolume: string;
}

export interface StateMetrics {
  trust: number;
  guard: number;
  concession: number;
  urgency: number;
}

export interface StateDelta {
  trust: number;
  guard: number;
  concession: number;
  urgency: number;
}

export interface DodgedQuestion {
  topic: string;
  reason: string;
  suggestedFollowUp: string;
}

export interface Scenario {
  id: string;
  slug?: string | null;
  title: string;
  difficulty: string;
  category: string;
  description: string;
  opponentName: string;
  opponentRole: string;
  opponentCompany: string;
  opponentAvatar: string;
  persona: string;
  dealContext: string;
  hiddenTraps: string[];
  keyQuestions: string[];
  openingMessages: string[];
  initialTrust: number;
  initialGuard: number;
  initialConcession: number;
  initialUrgency: number;
  source: string;
  isPreset: boolean;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: "user" | "opponent" | "system";
  content: string;
  turnIndex: number;
  bubbleIndex: number;
  innerMonologue?: string | null;
  stateDelta?: StateDelta | null;
  dodgedQuestions?: DodgedQuestion[];
  stageStatus?: string | null;
  aiMode?: string | null;
  createdAt: string;
}

export interface DimensionScore {
  key: "trust" | "pacing" | "anchor" | "probing" | "riskControl" | "cta";
  label: string;
  score: number;
  comment: string;
}

export interface ReviewMoment {
  turnIndex: number;
  userQuote: string;
  opponentReply: string;
  innerMonologue: string;
  analysis: string;
  expertRewrite: string;
  suggestedTag: string;
}

export interface ReviewReport {
  id: string;
  sessionId: string;
  overallScore: number;
  grade: "S" | "A" | "B" | "C" | "D";
  summary: string;
  dimensions: DimensionScore[];
  highlights: ReviewMoment[];
  mistakes: ReviewMoment[];
  nextDrillTip: string;
  modelUsed: string;
  fallbackUsed: boolean;
  aiMode: "gemini" | "demo";
  createdAt: string;
}

export interface SessionDetail {
  id: string;
  scenarioId: string;
  mode: SessionMode;
  status: SessionStatus;
  stageStatus: string;
  metrics: StateMetrics;
  lastDelta?: StateDelta | null;
  lastDodgedQuestions?: DodgedQuestion[];
  turnCount: number;
  sellerProfile?: SellerProfile;
  createdAt: string;
  updatedAt: string;
  scenario: Scenario;
  messages: ChatMessage[];
  review: ReviewReport | null;
}

export interface SessionSummary {
  id: string;
  scenarioId: string;
  mode: SessionMode;
  status: SessionStatus;
  stageStatus: string;
  turnCount: number;
  metrics: StateMetrics;
  lastMessage: ChatMessage | null;
  scenario: Scenario;
  review: ReviewReport | null;
  createdAt: string;
  updatedAt: string;
}

export interface DraftCheckItem {
  label: string;
  passed: boolean;
  note: string;
}

export interface DraftRewrite {
  style: string;
  tag: string;
  text: string;
  rationale: string;
}

export interface DraftCheckResult {
  riskLevel: "low" | "medium" | "high";
  verdict: string;
  prematureReveal: boolean;
  copycatAlarm: boolean;
  hasClearCta: boolean;
  checks: DraftCheckItem[];
  issues: string[];
  rewrites: DraftRewrite[];
  aiMode: "gemini" | "demo";
  modelUsed: string;
}

export interface ScreenshotSuggestion {
  style: string;
  text: string;
  rationale: string;
  tag: string;
}

export interface ScenarioDraft {
  title: string;
  difficulty: string;
  category: string;
  description: string;
  opponentName: string;
  opponentRole: string;
  opponentCompany: string;
  opponentAvatar: string;
  persona: string;
  dealContext: string;
  hiddenTraps: string[];
  keyQuestions: string[];
  openingMessages: string[];
  initialTrust: number;
  initialGuard: number;
  initialConcession: number;
  initialUrgency: number;
}

export interface ScreenshotAnalysisResult {
  situationSummary: string;
  opponentIntent: string;
  detectedStage: string;
  riskFlags: string[];
  suggestedReplies: ScreenshotSuggestion[];
  extractedScenario: ScenarioDraft;
  aiMode: "gemini" | "demo";
  modelUsed: string;
}

export interface BuilderChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface RandomScenarioResult {
  draft: ScenarioDraft;
  scenario: Scenario | null;
  aiMode: "gemini" | "demo";
  modelUsed: string;
}

export interface CustomizeChatResult {
  reply: string;
  ready: boolean;
  missingHints: string[];
  scenarioDraft: ScenarioDraft | null;
  aiMode: "gemini" | "demo";
  modelUsed: string;
}

export interface PlaybookItem {
  id: string;
  tag: string;
  title: string;
  content: string;
  scenarioNote: string;
  source: string;
  createdAt: string;
  updatedAt: string;
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  timestamp: string;
  dbOk: boolean;
  scenarioCount: number;
  geminiConfigured: boolean;
  aiMode: "gemini" | "demo";
  demoFallbackEnabled: boolean;
  models: {
    fast: string;
    reasoning: string;
  };
}
