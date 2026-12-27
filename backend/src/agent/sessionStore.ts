import type { CartView, OrderPreview, OrderRecord } from "../domain/types.js";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

export interface AgentSession {
  userId: string;
  history: ChatTurn[];
  lastRestaurantId: string | null;
  lastRestaurantName: string | null;
  lastDishId: string | null;
  lastDishName: string | null;
  lastOfferedDishes: Array<{
    dishId: string;
    name: string;
    restaurantId: string;
    restaurantName: string;
    price: number;
    spiceLevel: number;
    vegType: string;
    jainFriendly: boolean;
  }>;
  pendingConfirmationId: string | null;
  pendingHighValueAck: boolean;
  pendingPreviewTotal: number | null;
  activeBudgetLimit: number | null;
  activeMaxEtaMinutes: number | null;
  pendingCartReplacement: {
    dishId: string;
    dishName: string;
    quantity: number;
    restaurantId: string;
    restaurantName: string;
    unitPrice: number;
    etaMinutes: number;
  } | null;
  lastOrderId: string | null;
  askedHighValueOnce: boolean;
  updatedAt: number;
}

const sessions = new Map<string, AgentSession>();

export function getAgentSession(userId: string): AgentSession {
  let s = sessions.get(userId);
  if (!s) {
    s = {
      userId,
      history: [],
      lastRestaurantId: null,
      lastRestaurantName: null,
      lastDishId: null,
      lastDishName: null,
      lastOfferedDishes: [],
      pendingConfirmationId: null,
      pendingHighValueAck: false,
      pendingPreviewTotal: null,
      activeBudgetLimit: null,
      activeMaxEtaMinutes: null,
      pendingCartReplacement: null,
      lastOrderId: null,
      askedHighValueOnce: false,
      updatedAt: Date.now(),
    };
    sessions.set(userId, s);
  }
  s.updatedAt = Date.now();
  return s;
}

export function resetAgentSession(userId: string): void {
  sessions.delete(userId);
}

export interface ToolTraceEntry {
  id: string;
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  durationMs: number;
  summary: string;
  result?: Record<string, unknown>;
  error?: string;
}

export interface AgentRunResult {
  reply: string;
  toolCalls: ToolTraceEntry[];
  engine: "gemini" | "openai" | "groq" | "openrouter" | "rule-engine";
  latencyMs: number;
  estimatedCostUsd: number;
  askedClarifyingQuestion: boolean;
  awaitingConfirmation: boolean;
  requiresHighValueConfirm: boolean;
  preview: OrderPreview | null;
  cart: CartView | null;
  order: OrderRecord | null;
  warnings: string[];
  recommendedDishes: AgentSession["lastOfferedDishes"];
  quickReplies: string[];
}
