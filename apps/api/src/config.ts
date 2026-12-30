import "dotenv/config";

export const config = {
  port: Number(process.env.PORT || 3001),
  host: process.env.HOST || "0.0.0.0",
  databaseUrl: process.env.DATABASE_URL || "file:./dev.db",
  fastModel: process.env.GEMINI_FAST_MODEL || "gemini-helium",
  reasoningModel: process.env.GEMINI_REASONING_MODEL || "gemini-4-neon",
  allowDemoFallback: process.env.ALLOW_DEMO_FALLBACK !== "false",
};

export function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || "").trim();
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey().length > 0;
}

export function getActiveAiMode(): "gemini" | "demo" {
  return isGeminiConfigured() ? "gemini" : "demo";
}
