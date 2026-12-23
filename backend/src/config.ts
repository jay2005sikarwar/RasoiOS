import path from "node:path";
import dotenv from "dotenv";

dotenv.config();

export const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || "development",
  dbPath: path.resolve(process.cwd(), process.env.DATABASE_PATH || "./backend/data/twiggy.sqlite"),
  dataDir: path.resolve(process.cwd(), "./backend/data"),
  orderSimIntervalMs: Number(process.env.ORDER_SIM_INTERVAL_MS || 18000),
  orderSimStageScale: Number(process.env.ORDER_SIM_STAGE_SCALE || 1),
  confirmationTtlSeconds: Number(process.env.CONFIRMATION_TTL_SECONDS || 600),
  highValueThresholdInr: Number(process.env.HIGH_VALUE_THRESHOLD_INR || 2000),
  deliveryFeeInr: 25,
  freeDeliveryThresholdInr: 499,
  gstRate: 0.05,
  llm: {
    provider: (process.env.LLM_PROVIDER || "").toLowerCase().trim(),
    geminiApiKey: process.env.GEMINI_API_KEY || "",
    geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    openaiApiKey: process.env.OPENAI_API_KEY || "",
    openaiModel: process.env.OPENAI_MODEL || "gpt-4o-mini",
    groqApiKey: process.env.GROQ_API_KEY || "",
    groqModel: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
    openrouterApiKey: process.env.OPENROUTER_API_KEY || "",
    openrouterModel: process.env.OPENROUTER_MODEL || "google/gemini-2.0-flash-001",
  },
};

export function detectLlmProvider(): "gemini" | "openai" | "groq" | "openrouter" | "rule-engine" {
  const explicit = config.llm.provider;
  if (explicit === "gemini" && config.llm.geminiApiKey) return "gemini";
  if (explicit === "openai" && config.llm.openaiApiKey) return "openai";
  if (explicit === "groq" && config.llm.groqApiKey) return "groq";
  if (explicit === "openrouter" && config.llm.openrouterApiKey) return "openrouter";
  if (explicit === "rule-engine") return "rule-engine";
  if (config.llm.geminiApiKey) return "gemini";
  if (config.llm.groqApiKey) return "groq";
  if (config.llm.openrouterApiKey) return "openrouter";
  if (config.llm.openaiApiKey) return "openai";
  return "rule-engine";
}
