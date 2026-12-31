export type SessionMode = "training" | "blind";
export type SessionStatus = "active" | "completed";
export type StageStatus =
  | "opening"
  | "probing"
  | "bargaining"
  | "closing"
  | "stalled"
  | "collapsed";

export type NetworkProxyMode = "auto" | "custom" | "direct";
export type NetworkProxyProtocol = "http" | "socks";

export interface NetworkProxySettings {
  mode: NetworkProxyMode;
  host: string;
  port: number;
  protocol: NetworkProxyProtocol;
}

export interface NetworkDiagnosticStep {
  channel: string;
  ok: boolean;
  portOpen?: boolean;
  status?: number;
  elapsedMs: number;
  geoBlocked?: boolean;
  detail: string;
}

export interface NetworkRecommendedProxy {
  host: string;
  port: number;
  protocol: NetworkProxyProtocol;
  label: string;
}

export interface NetworkDiagnosticReport {
  targetUrl: string;
  nativeBridgeAvailable: boolean;
  recommendedProxy?: NetworkRecommendedProxy;
  geoBlocked: boolean;
  summary: string;
  steps: NetworkDiagnosticStep[];
}

export interface AIConfig {
  apiKey: string;
  baseUrl: string;
  fastModel: string;
  reasoningModel: string;
  allowDemoFallback: boolean;
}

export const DEFAULT_AI_CONFIG: AIConfig = {
  apiKey: "",
  baseUrl: "https://generativelanguage.googleapis.com",
  fastModel: "gemini-helium",
  reasoningModel: "gemini-4-neon",
  allowDemoFallback: true,
};

export const DEFAULT_NETWORK_PROXY: NetworkProxySettings = {
  mode: "auto",
  host: "127.0.0.1",
  port: 3066,
  protocol: "http",
};

export interface ProxyPresetOption {
  label: string;
  host: string;
  port: number;
  protocol: NetworkProxyProtocol;
}

export const PROXY_PRESET_OPTIONS: ProxyPresetOption[] = [
  { label: "Karing 全局 3066", host: "127.0.0.1", port: 3066, protocol: "http" },
  { label: "Karing 规则 3067", host: "127.0.0.1", port: 3067, protocol: "http" },
  { label: "Clash 7890", host: "127.0.0.1", port: 7890, protocol: "http" },
  { label: "v2rayNG 10809", host: "127.0.0.1", port: 10809, protocol: "http" },
  { label: "v2rayNG SOCKS 10808", host: "127.0.0.1", port: 10808, protocol: "socks" },
  { label: "NekoBox 2080", host: "127.0.0.1", port: 2080, protocol: "http" },
];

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

export interface MessageIntentDecode {
  tag: string;
  intent: string;
}

export interface ScreenshotSentenceDecode {
  speaker: "opponent" | "user";
  quote: string;
  tag: string;
  intent: string;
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
  openingIntents?: MessageIntentDecode[];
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
  intentTag?: string | null;
  latentIntent?: string | null;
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
  openingIntents?: MessageIntentDecode[];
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
  sentenceDecodes: ScreenshotSentenceDecode[];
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

export interface ConnectionTestResult {
  ok: boolean;
  latencyMs: number;
  model: string;
  transport: string;
  message: string;
}

export interface LocalStorageCounts {
  scenarios: number;
  sessions: number;
  activeSessions: number;
  reports: number;
  playbook: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function computeGrade(score: number): "S" | "A" | "B" | "C" | "D" {
  if (score >= 90) return "S";
  if (score >= 80) return "A";
  if (score >= 70) return "B";
  if (score >= 60) return "C";
  return "D";
}
