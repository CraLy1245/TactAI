export type SessionMode = "training" | "blind";
export type SessionStatus = "active" | "completed";
export type StageStatus =
  | "opening"
  | "probing"
  | "bargaining"
  | "closing"
  | "stalled"
  | "collapsed";

export interface SellerProfile {
  name?: string;
  city?: string;
  company?: string;
  category?: string;
  monthlyVolume?: string;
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

export interface OpponentTurnResult {
  reply_messages: string[];
  inner_monologue: string;
  state_delta: StateDelta;
  dodged_questions: DodgedQuestion[];
  stage_status: StageStatus;
  aiMode: "gemini" | "demo";
  modelUsed: string;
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

export interface DimensionScore {
  key:
    | "trust"
    | "pacing"
    | "anchor"
    | "probing"
    | "riskControl"
    | "cta";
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

export interface ReviewResult {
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
}

export interface ExtractedScenarioInput {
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

export interface ScreenshotSuggestion {
  style: string;
  text: string;
  rationale: string;
  tag: string;
}

export interface ScreenshotAnalysisResult {
  situationSummary: string;
  opponentIntent: string;
  detectedStage: string;
  riskFlags: string[];
  suggestedReplies: ScreenshotSuggestion[];
  extractedScenario: ExtractedScenarioInput;
  aiMode: "gemini" | "demo";
  modelUsed: string;
}

export interface BuilderChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface RandomScenarioResult {
  scenario: ExtractedScenarioInput;
  aiMode: "gemini" | "demo";
  modelUsed: string;
}

export interface CustomizeChatResult {
  reply: string;
  ready: boolean;
  missingHints: string[];
  scenarioDraft: ExtractedScenarioInput | null;
  aiMode: "gemini" | "demo";
  modelUsed: string;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function computeGrade(score: number): "S" | "A" | "B" | "C" | "D" {
  if (score >= 90) return "S";
  if (score >= 80) return "A";
  if (score >= 70) return "B";
  if (score >= 60) return "C";
  return "D";
}
