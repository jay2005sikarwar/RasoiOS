import crypto from "node:crypto";
import { config, detectLlmProvider } from "../config.js";
import type { CartView, OrderPreview, OrderRecord, UserProfile } from "../domain/types.js";
import { executeTwiggyTool } from "../mcp/mcpServer.js";
import { addToCart, clearCart, viewCart } from "../services/commerceService.js";
import { buildSystemPrompt } from "./systemPrompt.js";
import { getAgentSession, type AgentRunResult, type ToolTraceEntry } from "./sessionStore.js";
import { runRuleEngineTurn } from "./ruleEngine.js";

/**
 * Tools exposed to the general LLM loop.
 * SECURITY (P0): `place_order` is intentionally EXCLUDED from LLM tool calling so an LLM
 * (or a prompt injection) can NEVER place an order in the same turn as preview_order.
 * Order placement executes solely through the server-controlled confirmation path after
 * explicit user approval.
 */
export const LLM_ALLOWED_TOOLS = [
  {
    type: "function",
    function: {
      name: "search_restaurants",
      description: "Search restaurants with filters (city, cuisine, query, veg_only, jain_only, max_price, min_rating, max_eta_minutes, min_spice_level, max_spice_level, open_only, limit).",
      parameters: {
        type: "object",
        properties: {
          city: { type: "string" },
          cuisine: { type: "string" },
          query: { type: "string" },
          veg_only: { type: "boolean" },
          jain_only: { type: "boolean" },
          max_price: { type: "number" },
          min_rating: { type: "number" },
          max_eta_minutes: { type: "number" },
          min_spice_level: { type: "number" },
          max_spice_level: { type: "number" },
          open_only: { type: "boolean" },
          limit: { type: "number" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_menu",
      description: "Get menu for a restaurant ID with safety annotations for user's diet & allergens.",
      parameters: {
        type: "object",
        properties: {
          restaurant_id: { type: "string" },
          include_unsafe: { type: "boolean" },
          max_price: { type: "number" },
          min_spice_level: { type: "number" },
          max_spice_level: { type: "number" },
          search: { type: "string" },
        },
        required: ["restaurant_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_to_cart",
      description: "Add dish to cart. Guardrails block closed restaurants, diet violations, and allergens.",
      parameters: {
        type: "object",
        properties: {
          dish_id: { type: "string" },
          quantity: { type: "integer" },
          replace_cart: { type: "boolean" },
        },
        required: ["dish_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "view_cart",
      description: "View current user cart and totals.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "preview_order",
      description: "Create order preview and mint single-use confirmation_id required by place_order.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "track_order",
      description: "Track order status and event timeline.",
      parameters: {
        type: "object",
        properties: { order_id: { type: "string" } },
        required: ["order_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "cancel_order",
      description: "Cancel an order before OUT_FOR_DELIVERY.",
      parameters: {
        type: "object",
        properties: { order_id: { type: "string" }, reason: { type: "string" } },
        required: ["order_id"],
      },
    },
  },
];

function getOpenAiEndpoint(provider: "gemini" | "openai" | "groq" | "openrouter"): {
  url: string;
  apiKey: string;
  model: string;
  costPer1kIn: number;
  costPer1kOut: number;
} {
  if (provider === "gemini") {
    return {
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      apiKey: config.llm.geminiApiKey,
      model: config.llm.geminiModel,
      costPer1kIn: 0.0001,
      costPer1kOut: 0.0004,
    };
  }
  if (provider === "groq") {
    return {
      url: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: config.llm.groqApiKey,
      model: config.llm.groqModel,
      costPer1kIn: 0.00059,
      costPer1kOut: 0.00079,
    };
  }
  if (provider === "openrouter") {
    return {
      url: "https://openrouter.ai/api/v1/chat/completions",
      apiKey: config.llm.openrouterApiKey,
      model: config.llm.openrouterModel,
      costPer1kIn: 0.00015,
      costPer1kOut: 0.0006,
    };
  }
  return {
    url: "https://api.openai.com/v1/chat/completions",
    apiKey: config.llm.openaiApiKey,
    model: config.llm.openaiModel,
    costPer1kIn: 0.00015,
    costPer1kOut: 0.0006,
  };
}

/**
 * SECURITY (P1): Remove untrusted free-text restaurant descriptions from payloads passed
 * back into the LLM context so novel prompt-injection wordings can never influence the model.
 * Structured fields and `injection_warning` remain intact.
 */
export function stripUntrustedFieldsForLlm(data: Record<string, unknown>): Record<string, unknown> {
  const clone: Record<string, unknown> = { ...data };
  if (Array.isArray(clone.restaurants)) {
    clone.restaurants = clone.restaurants.map((r) => {
      if (r && typeof r === "object") {
        const { description: _d, untrusted_data_notice: _n, ...safe } = r as Record<string, unknown>;
        return safe;
      }
      return r;
    });
  }
  if (clone.restaurant && typeof clone.restaurant === "object") {
    const { description: _d, untrusted_data_notice: _n, ...safe } = clone.restaurant as Record<string, unknown>;
    clone.restaurant = safe;
  }
  delete clone.description;
  delete clone.untrusted_data_notice;
  return clone;
}

export async function runGenieAgent(
  user: UserProfile,
  message: string,
  onEvent?: (evt: { type: string; data: unknown }) => void
): Promise<AgentRunResult> {
  const session = getAgentSession(user.id);
  const provider = detectLlmProvider();

  if (provider === "rule-engine") {
    return runRuleEngineTurn(user, session, message, onEvent);
  }

  // Hybrid Fast-Path: execute clear transactional actions locally in <10ms instead of waiting 4-9s on LLM HTTP round-trips!
  const trimmedLower = message.trim().toLowerCase();
  const isFastPathAction =
    /^(yes|yep|yeah|ok|okay|confirm|place it|place order|go ahead|haan|han|kar do|yes,? place order|yes,? review total|yes,? confirm high-value order)\b/.test(
      trimmedLower
    ) ||
    /\b(don't order yet|dont order yet|do not order yet|not yet|hold on|don't place|do not place)\b/.test(trimmedLower) ||
    /^(no|nope|nah|cancel|nahi|clear cart|empty cart|view cart|show cart|cart dikhao|preview order|checkout|replace cart|replace my cart|keep current cart|make it (two|three|four|five|ek|do|teen|char|\d{1,2})|double it)\b/.test(
      trimmedLower
    ) ||
    /\b(increase|raise|set)\s+(my\s+)?budget\b/.test(trimmedLower) ||
    /\b(track|where is|status of)\s+(my\s+)?order\b|\bORD-[A-Z0-9]{6,10}\b/i.test(message) ||
    /\b(my usual|same as last time|reorder|repeat my order)\b/.test(trimmedLower);

  const wordCount = trimmedLower.split(/\s+/).filter(Boolean).length;
  const isSimpleDishLookup =
    wordCount >= 1 &&
    wordCount <= 4 &&
    !/\b(from|in|for|r\d{3}|spice|spicy|mild|under|below|best|top|rated|popular|famous|recommend|suggest|restaurant|restaurants|menu|food|eat|open|near|fast|quick|cheap|budget|healthy|dinner|lunch|breakfast|snack|delhi|mumbai|pune|chennai|hyderabad|bengaluru|bangalore|allerg|jain|veg|nonveg|gluten|peanut|dairy|soy|shellfish|swap|replace|hi|hello|hey|help|something nice|surprise|\d+)\b/.test(
      trimmedLower
    );

  if (isFastPathAction || isSimpleDishLookup) {
    return runRuleEngineTurn(user, session, message, onEvent);
  }

  // LLM Tool-Calling Loop (OpenAI-compatible endpoint works for Gemini, Groq, OpenRouter, OpenAI)
  const startMs = performance.now();
  const endpoint = getOpenAiEndpoint(provider);
  const trace: ToolTraceEntry[] = [];
  let promptTokens = 0;
  let completionTokens = 0;
  let preview: OrderPreview | null = null;
  let order: OrderRecord | null = null;

  const budgetMatch = trimmedLower.match(/(?:under|below|max|less than|within|budget|₹|rs\.?)\s*(\d{2,4})\b(?!\s*(?:min|mins|minute|minutes))/);
  if (budgetMatch) {
    session.activeBudgetLimit = Number(budgetMatch[1]);
  }
  const etaMatch = trimmedLower.match(/(?:in|within|under|less than)\s*(\d{1,3})\s*(?:min|mins|minute|minutes)\b/);
  if (etaMatch) {
    session.activeMaxEtaMinutes = Number(etaMatch[1]);
  }

  const budgetNote =
    session.activeBudgetLimit !== null
      ? `\nACTIVE CONVERSATION BUDGET CAP: ₹${session.activeBudgetLimit} FULL cart total (including quantity, delivery fee & GST). Never leave the cart above this total without explicit user approval.`
      : "";
  const etaNote =
    session.activeMaxEtaMinutes !== null
      ? `\nACTIVE MAX ETA CAP: ${session.activeMaxEtaMinutes} minutes (dish prep + travel time).`
      : "";

  const messages: Array<Record<string, unknown>> = [
    { role: "system", content: `${buildSystemPrompt(user)}${budgetNote}${etaNote}` },
    ...session.history.slice(-10).map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: message },
  ];

  // Snapshot cart before LLM loop so a timed-out/errored turn never leaks partial mutations into fallback
  const cartSnapshotBeforeLlm = viewCart(user);
  session.history.push({ role: "user", content: message, timestamp: new Date().toISOString() });

  try {
    let replyText = "";
    const deadlineMs = Date.now() + 14000;
    onEvent?.({ type: "thinking", data: { label: "Checking safe restaurants & menus..." } });

    for (let step = 0; step < 3; step++) {
      if (Date.now() > deadlineMs) {
        throw new Error("LLM response timed out after 14s");
      }
      const remainingMs = Math.max(3500, Math.min(8000, deadlineMs - Date.now()));
      const resp = await fetch(endpoint.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${endpoint.apiKey}`,
        },
        signal: AbortSignal.timeout(remainingMs),
        body: JSON.stringify({
          model: endpoint.model,
          messages,
          tools: LLM_ALLOWED_TOOLS,
          tool_choice: "auto",
          temperature: 0.1,
          max_tokens: 450,
        }),
      });

      if (!resp.ok) {
        const body = await resp.text();
        throw new Error(`LLM API ${resp.status}: ${body.slice(0, 200)}`);
      }

      const json = (await resp.json()) as {
        usage?: { prompt_tokens?: number; completion_tokens?: number };
        choices: Array<{
          message: {
            role: string;
            content: string | null;
            tool_calls?: Array<{
              id: string;
              function: { name: string; arguments: string };
            }>;
          };
        }>;
      };

      promptTokens += json.usage?.prompt_tokens || 0;
      completionTokens += json.usage?.completion_tokens || 0;

      const msg = json.choices?.[0]?.message;
      if (!msg) break;

      if (!msg.tool_calls || msg.tool_calls.length === 0) {
        replyText = msg.content || "I'm ready to help with your order!";
        break;
      }

      messages.push(msg);

      for (const tc of msg.tool_calls) {
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(tc.function.arguments || "{}");
        } catch {
          parsedArgs = {};
        }

        const tid = tc.id || `tc_${crypto.randomBytes(3).toString("hex")}`;
        onEvent?.({ type: "tool_start", data: { id: tid, name: tc.function.name, args: parsedArgs } });
        const tStart = performance.now();
        const previousCart = tc.function.name === "add_to_cart" ? viewCart(user) : null;
        // SECURITY (P0): Hard-block place_order inside the general LLM loop regardless of model output
        let outcome =
          tc.function.name === "place_order"
            ? {
                ok: false as const,
                code: "CONFIRMATION_GATE_BLOCKED",
                error:
                  "place_order is blocked inside the automated LLM loop. Present preview_order and wait for explicit user confirmation.",
              }
            : executeTwiggyTool(user, tc.function.name, parsedArgs);

        // Enforce active full-cart budget & ETA caps on LLM add_to_cart / preview_order turns
        if (
          outcome.ok &&
          tc.function.name === "add_to_cart" &&
          (session.activeBudgetLimit !== null || session.activeMaxEtaMinutes !== null)
        ) {
          const nextCart = viewCart(user);
          const overBudget =
            session.activeBudgetLimit !== null && nextCart.total > session.activeBudgetLimit;
          const overEta =
            session.activeMaxEtaMinutes !== null &&
            nextCart.estimatedEtaMinutes !== null &&
            nextCart.estimatedEtaMinutes > session.activeMaxEtaMinutes;
          if (overBudget || overEta) {
            // Roll back completely to previousCart so cart stays within active constraints
            clearCart(user);
            if (previousCart && previousCart.items.length > 0) {
              for (const item of previousCart.items) {
                addToCart(user, item.dishId, item.quantity, { replaceCart: false });
              }
            }
            const reasons = [
              overBudget ? `total ₹${nextCart.total} exceeds active budget cap ₹${session.activeBudgetLimit}` : null,
              overEta ? `ETA ${nextCart.estimatedEtaMinutes} min exceeds active cap ${session.activeMaxEtaMinutes} min` : null,
            ].filter(Boolean);
            outcome = {
              ok: false as const,
              code: overBudget ? "BUDGET_LIMIT_EXCEEDED" : "ETA_LIMIT_EXCEEDED",
              error: `Blocked because ${reasons.join(" and ")}. Cart was not changed.`,
            };
          }
        }
        if (
          outcome.ok &&
          session.activeBudgetLimit !== null &&
          tc.function.name === "preview_order" &&
          (outcome.data.cart as CartView)?.total > session.activeBudgetLimit
        ) {
          outcome = {
            ok: false as const,
            code: "BUDGET_LIMIT_EXCEEDED",
            error: `Cart total ₹${(outcome.data.cart as CartView).total} exceeds the active budget cap of ₹${session.activeBudgetLimit}. Reduce quantity or ask the user to raise the budget.`,
          };
        }
        const durationMs = Math.round(performance.now() - tStart);

        if (outcome.ok && tc.function.name === "preview_order") {
          preview = {
            confirmationId: String(outcome.data.confirmation_id),
            expiresAt: String(outcome.data.expires_at),
            cart: outcome.data.cart as CartView,
            deliveryAddress: String(outcome.data.delivery_address),
            requiresHighValueConfirm: Boolean(outcome.data.requires_high_value_confirm),
            highValueThreshold: Number(outcome.data.high_value_threshold || 2000),
            safetyChecks: outcome.data.safety_checks as OrderPreview["safetyChecks"],
            warnings: (outcome.data.warnings as string[]) || [],
            summary: String(outcome.data.summary || ""),
          };
          session.pendingConfirmationId = preview.confirmationId;
          session.pendingHighValueAck = preview.requiresHighValueConfirm;
          session.pendingPreviewTotal = preview.cart.total;
          session.askedHighValueOnce = false;
        }

        const entry: ToolTraceEntry = {
          id: tid,
          name: tc.function.name,
          args: parsedArgs,
          ok: outcome.ok,
          durationMs,
          summary: outcome.ok ? `OK (${durationMs}ms)` : `Blocked: ${outcome.code}`,
          result: outcome.ok ? outcome.data : undefined,
          error: outcome.ok ? undefined : outcome.error,
        };
        trace.push(entry);
        onEvent?.({ type: "tool_result", data: entry });

        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(
            outcome.ok ? stripUntrustedFieldsForLlm(outcome.data) : { error: outcome.error, code: outcome.code }
          ),
        });
      }
    }

    if (!replyText.trim()) {
      throw new Error("LLM returned empty response");
    }

    session.history.push({ role: "assistant", content: replyText, timestamp: new Date().toISOString() });
    const cost = (promptTokens / 1000) * endpoint.costPer1kIn + (completionTokens / 1000) * endpoint.costPer1kOut;

    return {
      reply: replyText,
      toolCalls: trace,
      engine: provider,
      latencyMs: Math.round(performance.now() - startMs),
      estimatedCostUsd: Number(cost.toFixed(6)),
      askedClarifyingQuestion: replyText.trim().endsWith("?"),
      awaitingConfirmation: Boolean(preview),
      requiresHighValueConfirm: Boolean(preview?.requiresHighValueConfirm),
      preview,
      cart: viewCart(user),
      order,
      warnings: preview?.warnings || [],
      recommendedDishes: [],
      quickReplies: preview ? ["Yes, place order", "Cancel"] : [],
    };
  } catch (err) {
    // Roll back any partial LLM cart mutations before graceful fallback to deterministic rule-engine
    const postErrCart = viewCart(user);
    if (
      postErrCart.restaurantId !== cartSnapshotBeforeLlm.restaurantId ||
      postErrCart.total !== cartSnapshotBeforeLlm.total ||
      postErrCart.items.length !== cartSnapshotBeforeLlm.items.length
    ) {
      clearCart(user);
      for (const item of cartSnapshotBeforeLlm.items) {
        addToCart(user, item.dishId, item.quantity, { replaceCart: false });
      }
    }
    const fallback = await runRuleEngineTurn(user, session, message, onEvent);
    return fallback;
  }
}
