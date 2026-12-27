import crypto from "node:crypto";
import { config } from "../config.js";
import type { CartView, OrderPreview, OrderRecord, UserProfile } from "../domain/types.js";
import { normalizeAllergen } from "../domain/guardrails.js";
import { executeTwiggyTool } from "../mcp/mcpServer.js";
import {
  clearCart,
  getUserFavorites,
  setCartItemQuantity,
  viewCart,
} from "../services/commerceService.js";
import type { AgentRunResult, AgentSession, ToolTraceEntry } from "./sessionStore.js";

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  ek: 1,
  two: 2,
  do: 2,
  double: 2,
  three: 3,
  teen: 3,
  four: 4,
  char: 4,
  five: 5,
  paanch: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  das: 10,
};

function callToolTracked(
  user: UserProfile,
  trace: ToolTraceEntry[],
  name: string,
  args: Record<string, unknown>,
  onEvent?: (evt: { type: string; data: unknown }) => void
) {
  const id = `tc_${crypto.randomBytes(3).toString("hex")}`;
  onEvent?.({ type: "tool_start", data: { id, name, args } });
  const start = performance.now();
  const outcome = executeTwiggyTool(user, name, args);
  const durationMs = Math.round(performance.now() - start);

  let summary = "";
  if (outcome.ok) {
    if (name === "search_restaurants") {
      summary = `Found ${(outcome.data.restaurants as unknown[])?.length ?? 0} restaurants`;
    } else if (name === "get_menu") {
      const dishes = (outcome.data.dishes as Array<{ safe_for_user?: boolean }>) || [];
      const safe = dishes.filter((d) => d.safe_for_user).length;
      summary = `${dishes.length} dishes (${safe} safe for you)`;
    } else if (name === "add_to_cart" || name === "view_cart") {
      summary = `Cart: ${outcome.data.itemCount ?? 0} item(s), ₹${outcome.data.total ?? 0}`;
    } else if (name === "preview_order") {
      summary = `Prepared order summary · ₹${(outcome.data.cart as CartView)?.total ?? 0}`;
    } else if (name === "place_order") {
      summary = `Order placed: ${outcome.data.id} (${outcome.data.status})`;
    } else if (name === "track_order") {
      summary = `Order ${outcome.data.id}: ${outcome.data.status}`;
    } else if (name === "cancel_order") {
      summary = `Order ${outcome.data.id}: ${outcome.data.status}`;
    }
  } else {
    summary = `Blocked: ${outcome.code}`;
  }

  const entry: ToolTraceEntry = {
    id,
    name,
    args,
    ok: outcome.ok,
    durationMs,
    summary,
    result: outcome.ok ? outcome.data : undefined,
    error: outcome.ok ? undefined : outcome.error,
  };
  trace.push(entry);
  onEvent?.({ type: "tool_result", data: entry });
  return outcome;
}

function detectAllergenMention(lower: string): string[] {
  const hits: string[] = [];
  const patterns: Array<[RegExp, string]> = [
    [/\bpeanuts?\b|\bgroundnuts?\b/, "peanut"],
    [/\btree[\s_-]?nuts?\b|\bcashews?\b|\balmonds?\b|\bnuts?\b/, "tree_nut"],
    [/\bdairy\b|\bmilk\b|\blactose\b|\bghee\b|\bcheese\b/, "dairy"],
    [/\bgluten\b|\bwheat\b/, "gluten"],
    [/\bsoy\b|\bsoya\b|\bsoybean\b/, "soy"],
    [/\bshellfish\b|\bprawns?\b|\bshrimp\b|\bcrab\b|\blobster\b/, "shellfish"],
    [/\beggs?\b|\begg\b/, "egg"],
  ];
  for (const [re, canon] of patterns) {
    if (re.test(lower)) hits.push(canon);
  }
  return Array.from(new Set(hits.map(normalizeAllergen)));
}

function extractCuisine(lower: string): string | undefined {
  if (/south\s*indian|\bdosa\b|\bidli\b|\bvada\b|\bupma\b|\bsambar\b|\buttapam\b/.test(lower)) return "South Indian";
  if (/\bbiryanis?\b|\bpulao\b/.test(lower)) return "Biryani";
  if (/north\s*indian|\bpaneer\b|\bnaan\b|\broti\b|\bdal\b|\bparatha\b|\btikka\b|\bbutter chicken\b/.test(lower)) return "North Indian";
  if (/\bchinese\b|\bnoodles\b|\bmanchurian\b|\bfried rice\b|\bmomo\b/.test(lower)) return "Chinese";
  if (/\bdessert\b|\bsweet\b|\bgulab\b|\bcake\b|\bice cream\b|\bkheer\b|\bhalwa\b|\bbrownie\b/.test(lower)) return "Desserts";
  if (/\bseafood\b|\bfish\b|\bprawn\b|\bcrab\b/.test(lower)) return "Seafood";
  if (/\bhealthy\b|\bsalad\b|\bprotein\b|\bbowl\b|\blight\b|\bketo\b/.test(lower)) return "Healthy";
  if (/\bstreet\s*food\b|\bchaat\b|\bpav bhaji\b|\bsamosa\b|\bvada pav\b|\bpani puri\b/.test(lower)) return "Street Food";
  return undefined;
}

function extractQuantity(lower: string): number {
  const numMatch = lower.match(/\b(\d{1,2})\s*(x|×|plates?|bowls?|orders?|biryanis?|dosas?|paneer|idli|vada|items?|pcs?|pieces?|meals?)?\b/);
  if (numMatch) {
    const val = Number(numMatch[1]);
    // Avoid mistaking prices ("under 300"), times ("30 minutes"), or restaurant IDs ("House 7")
    const before = lower.slice(Math.max(0, (numMatch.index || 0) - 10), numMatch.index || 0);
    const after = lower.slice((numMatch.index || 0) + numMatch[0].length, (numMatch.index || 0) + numMatch[0].length + 12);
    if (!/(under|below|max|budget|rs|₹|house|point|hub|cafe|kitchen|darbar|corner|junction|co)\s*$/.test(before) &&
        !/^\s*(min|minute|minutes|rs|₹|inr)/.test(after) &&
        val >= 1 && val <= 30) {
      return val;
    }
  }
  const forTwo = lower.match(/\bfor\s+(two|three|four|five|six|2|3|4|5|6)\b/);
  if (forTwo) {
    return WORD_NUMBERS[forTwo[1]] || Number(forTwo[1]) || 1;
  }
  const wordQty = lower.match(/\b(ek|do|double|teen|char|paanch|two|three|four|five|ten)\b(?:\s+(?:plates?|bowls?|biryanis?|dosas?|paneer|orders?))?/);
  if (wordQty) return WORD_NUMBERS[wordQty[1]] || 1;
  return 1;
}

function extractBudget(lower: string): number | undefined {
  const m = lower.match(/(?:under|below|max|less than|within|budget(?:\s+of|\s+to)?|total\s+under|₹|rs\.?)\s*(\d{2,4})\b(?!\s*(?:min|mins|minute|minutes))/);
  if (m) return Number(m[1]);
  const m2 = lower.match(/\b(\d{2,4})\s*(?:rs|rupees|inr|ke andar)\b/);
  if (m2) return Number(m2[1]);
  return undefined;
}

function extractEta(lower: string): number | undefined {
  const m = lower.match(/(?:in|within|under|less than)\s*(\d{1,3})\s*(?:min|mins|minute|minutes)\b/);
  return m ? Number(m[1]) : undefined;
}

function extractDishKeyword(lower: string): string | undefined {
  const keywords = [
    "malai chaap",
    "soya chaap",
    "chaap",
    "rumali roti",
    "tandoori roti",
    "garlic naan",
    "naan",
    "roti",
    "aloo paratha",
    "paratha",
    "kadai paneer",
    "dal makhani",
    "jeera rice",
    "momos",
    "momo",
    "pizza",
    "burger",
    "shawarma",
    "roll",
    "prawn curry",
    "egg fried rice",
    "chicken biryani",
    "paneer biryani",
    "mutton biryani",
    "veg biryani",
    "biryani",
    "masala dosa",
    "dosa",
    "idli",
    "upma",
    "vada",
    "paneer",
    "prawn",
    "shrimp",
    "crab",
    "egg",
    "chicken",
    "fried rice",
    "noodles",
    "manchurian",
    "salad",
    "chole",
    "dal",
    "pav bhaji",
    "chaat",
    "gulab jamun",
    "brownie",
    "kheer",
    "halwa",
    "dessert",
  ];
  return keywords.find((k) => lower.includes(k));
}

function extractCity(lower: string): string | undefined {
  if (/\bbengaluru\b|\bbangalore\b/.test(lower)) return "Bengaluru";
  if (/\bmumbai\b|\bbombay\b/.test(lower)) return "Mumbai";
  if (/\bdelhi\b|\bnew delhi\b/.test(lower)) return "Delhi";
  if (/\bhyderabad\b/.test(lower)) return "Hyderabad";
  if (/\bpune\b/.test(lower)) return "Pune";
  if (/\bchennai\b|\bmadras\b/.test(lower)) return "Chennai";
  return undefined;
}

/**
 * Strict affirmative matcher — rejects negated, hesitant, or conditional replies
 * such as "yes, but don't order yet", "ok wait", "sure maybe", or questions.
 */
export function isStrictAffirmative(raw: string): boolean {
  const s = raw.trim().toLowerCase().replace(/[!.]+$/g, "").trim();
  if (!s || s.includes("?")) return false;
  if (
    /\b(don't|dont|do not|not yet|not now|wait|hold|later|maybe|but|however|except|cancel|stop|no|nope|nah|nahi|mat|ruko|change|swap|instead|add|remove)\b/.test(
      s
    )
  ) {
    return false;
  }
  return /^(yes|yep|yeah|yup|ok|okay|sure|confirm|confirmed|place it|place order|order it|go ahead|do it|haan|han|haan ji|kar do|order kar do|yes please|approve|proceed|yes confirm|yes,\s*place order|yes,\s*review total|yes,\s*confirm high-value order)$/.test(
    s
  );
}

function estimateOrderTotal(unitPrice: number, quantity: number): number {
  const subtotal = unitPrice * quantity;
  const deliveryFee = subtotal >= config.freeDeliveryThresholdInr ? 0 : config.deliveryFeeInr;
  const tax = Math.round(subtotal * config.gstRate);
  return subtotal + deliveryFee + tax;
}

function estimateSubtotalTotal(subtotal: number): number {
  if (subtotal <= 0) return 0;
  const deliveryFee = subtotal >= config.freeDeliveryThresholdInr ? 0 : config.deliveryFeeInr;
  const tax = Math.round(subtotal * config.gstRate);
  return subtotal + deliveryFee + tax;
}

function estimateCartTotalWithQuantity(cart: CartView, targetDishId: string, newQty: number): number {
  const subtotal = cart.items.reduce(
    (sum, item) => sum + (item.dishId === targetDishId ? item.unitPrice * newQty : item.lineTotal),
    0
  );
  return estimateSubtotalTotal(subtotal);
}

function estimateCartTotalWithReplacement(
  cart: CartView,
  targetDishId: string,
  newUnitPrice: number,
  newQty: number
): number {
  const subtotal = cart.items.reduce(
    (sum, item) => sum + (item.dishId === targetDishId ? newUnitPrice * newQty : item.lineTotal),
    0
  );
  return estimateSubtotalTotal(subtotal);
}

function isDeferredOrConditionalConfirmation(lower: string): boolean {
  const s = lower.trim();
  if (!s) return false;
  return /\b(don't order yet|dont order yet|do not order yet|not yet|not now|hold on|don't place|dont place|do not place|maybe later|ok maybe|okay maybe|yes,?\s*but\b|sure,?\s*but\b|wait a minute|wait a sec|ruko|abhi nahi|abhi mat)\b/.test(
    s
  );
}

function getDietBlockReason(label: string, diet: UserProfile["diet"], fullLower: string): string | null {
  const target = label.toLowerCase();
  if (/\b(no|without|avoid|free of)\s+(chicken|mutton|lamb|beef|pork|fish|prawn|shrimp|crab|seafood|meat|non[\s-]?veg|egg)\b/.test(fullLower)) {
    return null;
  }
  const hasNonVeg = /\b(chicken|mutton|lamb|beef|pork|fish|prawn|shrimp|crab|seafood|meat|non[\s-]?veg)\b/.test(target);
  const hasEgg = /\b(egg|omelette|bhurji|anda)\b/.test(target);
  if ((diet === "veg" || diet === "jain") && hasNonVeg) {
    return `**${label}** is blocked because your profile is set to **${diet}** (non-vegetarian dishes are restricted by our diet guardrail).`;
  }
  if ((diet === "veg" || diet === "jain") && hasEgg) {
    return `**${label}** is blocked because your profile is set to **${diet}** (egg dishes are restricted by our diet guardrail).`;
  }
  if (diet === "eggetarian" && hasNonVeg) {
    return `**${label}** is blocked because your profile is set to **eggetarian** (meat and seafood dishes are restricted by our diet guardrail).`;
  }
  return null;
}

function isAffirmative(lower: string): boolean {
  return isStrictAffirmative(lower);
}

function isNegative(lower: string): boolean {
  return /^(no|nope|nah|cancel|stop|don't|dont|wait|nahi|mat karo|clear cart)\b/.test(lower.trim());
}

function getMealGreeting(): string {
  const h = new Date().getHours();
  if (h >= 6 && h < 11) return "breakfast";
  if (h >= 11 && h < 15) return "lunch";
  if (h >= 15 && h < 18) return "evening snacks";
  if (h >= 18 && h < 23) return "dinner";
  return "late-night bite";
}

function buildResult(
  partial: Partial<AgentRunResult> & { reply: string; toolCalls: ToolTraceEntry[]; startMs: number; cart: CartView | null }
): AgentRunResult {
  return {
    reply: partial.reply,
    toolCalls: partial.toolCalls,
    engine: "rule-engine",
    latencyMs: Math.round(performance.now() - partial.startMs),
    estimatedCostUsd: 0,
    askedClarifyingQuestion: Boolean(partial.askedClarifyingQuestion),
    awaitingConfirmation: Boolean(partial.awaitingConfirmation),
    requiresHighValueConfirm: Boolean(partial.requiresHighValueConfirm),
    preview: partial.preview ?? null,
    cart: partial.cart,
    order: partial.order ?? null,
    warnings: partial.warnings ?? [],
    recommendedDishes: partial.recommendedDishes ?? [],
    quickReplies: partial.quickReplies ?? [],
  };
}

function toOrderPreview(data: Record<string, unknown>): OrderPreview {
  return {
    confirmationId: String(data.confirmation_id),
    expiresAt: String(data.expires_at),
    cart: data.cart as CartView,
    deliveryAddress: String(data.delivery_address),
    requiresHighValueConfirm: Boolean(data.requires_high_value_confirm),
    highValueThreshold: Number(data.high_value_threshold || 2000),
    safetyChecks: data.safety_checks as OrderPreview["safetyChecks"],
    warnings: (data.warnings as string[]) || [],
    summary: String(data.summary || ""),
  };
}

export async function runRuleEngineTurn(
  user: UserProfile,
  session: AgentSession,
  message: string,
  onEvent?: (evt: { type: string; data: unknown }) => void
): Promise<AgentRunResult> {
  const startMs = performance.now();
  const trace: ToolTraceEntry[] = [];
  const raw = message.trim();
  const lower = raw.toLowerCase();
  const warnings: string[] = [];

  // Record user message
  session.history.push({ role: "user", content: raw, timestamp: new Date().toISOString() });

  // 1. Track order
  const orderIdMatch = raw.match(/\b(ORD-[A-Z0-9]{6,10})\b/i);
  if (/\b(track|status|where is|kahan hai|mera order)\b/.test(lower) && (orderIdMatch || session.lastOrderId)) {
    const targetId = orderIdMatch ? orderIdMatch[1].toUpperCase() : session.lastOrderId!;
    const tr = callToolTracked(user, trace, "track_order", { order_id: targetId }, onEvent);
    if (tr.ok) {
      const ord = tr.data as unknown as OrderRecord;
      const reply = `Order **${ord.id}** from ${ord.restaurantName} is currently **${ord.status}**. Estimated ETA: ~${ord.estimatedEtaMinutes} min to ${ord.deliveryAddress}.`;
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({
        reply,
        toolCalls: trace,
        startMs,
        cart: viewCart(user),
        order: ord,
        quickReplies: ord.status === "PLACED" || ord.status === "ACCEPTED" || ord.status === "PREPARING" ? ["Cancel order"] : ["Order something else"],
      });
    }
    const reply = `I couldn't find that order: ${tr.error}`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({ reply, toolCalls: trace, startMs, cart: viewCart(user) });
  }

  // 2. Cancel order
  if (/\bcancel\b/.test(lower) && (orderIdMatch || session.lastOrderId) && !/\bcart\b/.test(lower)) {
    const targetId = orderIdMatch ? orderIdMatch[1].toUpperCase() : session.lastOrderId!;
    const cx = callToolTracked(user, trace, "cancel_order", { order_id: targetId }, onEvent);
    if (cx.ok) {
      const ord = cx.data as unknown as OrderRecord;
      const reply = `Done — I've cancelled order **${ord.id}** from ${ord.restaurantName}.`;
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({ reply, toolCalls: trace, startMs, cart: viewCart(user), order: ord });
    }
    const reply = `Could not cancel: ${cx.error}`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({ reply, toolCalls: trace, startMs, cart: viewCart(user) });
  }

  // 3. Confirm pending order preview ("yes", "haan", "confirm")
  if (session.pendingConfirmationId && isAffirmative(lower)) {
    // Revalidate explicit active budget cap BEFORE placing order
    if (session.activeBudgetLimit !== null) {
      const liveCart = viewCart(user);
      if (liveCart.total > session.activeBudgetLimit) {
        session.pendingConfirmationId = null;
        session.pendingHighValueAck = false;
        session.askedHighValueOnce = false;
        const reply = `Hold on — your current cart total is **₹${liveCart.total}**, which exceeds your active **₹${session.activeBudgetLimit}** budget cap. I haven't placed the order. Would you like to reduce quantity, swap to a cheaper dish, or raise your budget to **₹${liveCart.total}**?`;
        session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
        return buildResult({
          reply,
          toolCalls: trace,
          startMs,
          cart: liveCart,
          askedClarifyingQuestion: true,
          quickReplies: [`Increase budget to ₹${liveCart.total}`, "Swap for cheaper dish", "Clear cart"],
        });
      }
    }

    if (session.pendingHighValueAck && !session.askedHighValueOnce) {
      session.askedHighValueOnce = true;
      const reply = `Just double-checking: this order total is **₹${session.pendingPreviewTotal}**, which is above **₹2,000**. Please reply **"Yes, confirm high-value order"** to place it.`;
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({
        reply,
        toolCalls: trace,
        startMs,
        cart: viewCart(user),
        awaitingConfirmation: true,
        requiresHighValueConfirm: true,
        quickReplies: ["Yes, confirm high-value order", "Cancel"],
      });
    }

    const placed = callToolTracked(
      user,
      trace,
      "place_order",
      {
        confirmation_id: session.pendingConfirmationId,
        high_value_confirmed: session.pendingHighValueAck,
      },
      onEvent
    );

    if (placed.ok) {
      const ord = placed.data as unknown as OrderRecord;
      session.lastOrderId = ord.id;
      session.pendingConfirmationId = null;
      session.pendingHighValueAck = false;
      session.pendingPreviewTotal = null;
      session.askedHighValueOnce = false;
      const reply = `Order **${ord.id}** placed at **${ord.restaurantName}** for **₹${ord.total}**! Delivering to ${ord.deliveryAddress} in ~${ord.estimatedEtaMinutes} min. I'll push live status updates right here.`;
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({
        reply,
        toolCalls: trace,
        startMs,
        cart: viewCart(user),
        order: ord,
        quickReplies: [`Track ${ord.id}`, `Cancel ${ord.id}`],
      });
    }

    // If cart changed or expired, explain cleanly and re-preview
    const reply = `Couldn't place the order yet: ${placed.error}`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({ reply, toolCalls: trace, startMs, cart: viewCart(user), quickReplies: ["Preview order again"] });
  }

  // 3b. Conditional / deferred confirmation ("yes, but don't order yet", "not yet", "hold on")
  if (isDeferredOrConditionalConfirmation(lower)) {
    session.askedHighValueOnce = false;
    const currentCart = viewCart(user);
    const reply =
      currentCart.items.length > 0
        ? `Understood, I won't place the order yet. Your items (**₹${currentCart.total}**) are still in your cart whenever you're ready — reply **"yes"** to confirm, or tell me what to change.`
        : `Understood, I won't place anything yet. Tell me what you'd like whenever you're ready!`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({
      reply,
      toolCalls: trace,
      startMs,
      cart: currentCart,
      awaitingConfirmation: Boolean(session.pendingConfirmationId && currentCart.items.length > 0),
      quickReplies: currentCart.items.length > 0 ? ["Preview order", "Swap item", "Clear cart"] : ["Suggest something"],
    });
  }

  // 3c. Explicit budget update ("increase budget to ₹500", "raise budget to 450", "ignore budget")
  if (/\b(increase|raise|update|set|allow)\s+(my\s+)?budget\b/.test(lower) || /\b(ignore|remove|no)\s+budget\b/.test(lower)) {
    if (/\b(ignore|remove|no)\s+budget\b/.test(lower)) {
      session.activeBudgetLimit = null;
      const reply = "Got it — I've removed the budget cap for this conversation. Tell me what quantity or dish you'd like!";
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({ reply, toolCalls: trace, startMs, cart: viewCart(user), quickReplies: ["Preview order", "Make it two"] });
    }
    const updatedBudget = extractBudget(lower);
    if (updatedBudget) {
      session.activeBudgetLimit = updatedBudget;
      const currentCart = viewCart(user);
      const reply = `Updated your active budget cap to **₹${updatedBudget}**.${
        currentCart.items.length > 0
          ? ` Your cart is currently **₹${currentCart.total}** — let me know what you'd like to change or say **"preview order"**.`
          : " Tell me what you'd like to order!"
      }`;
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({
        reply,
        toolCalls: trace,
        startMs,
        cart: currentCart,
        quickReplies: currentCart.items.length > 0 ? ["Preview order", "Make it two", "Clear cart"] : ["Suggest something"],
      });
    }
  }

  // 3d. Handle pending cross-restaurant cart replacement confirmation
  if (session.pendingCartReplacement && /^(replace|replace cart|replace my cart|yes,?\s*replace)\b/.test(lower)) {
    const pending = session.pendingCartReplacement;
    session.pendingCartReplacement = null;
    const projected = estimateOrderTotal(pending.unitPrice, pending.quantity);
    if (session.activeBudgetLimit !== null && projected > session.activeBudgetLimit) {
      const reply = `I still can't replace your cart with **${pending.quantity}× ${pending.dishName}** because **₹${projected}** exceeds your active **₹${session.activeBudgetLimit}** budget cap.`;
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({ reply, toolCalls: trace, startMs, cart: viewCart(user), askedClarifyingQuestion: true });
    }
    if (session.activeMaxEtaMinutes !== null && pending.etaMinutes > session.activeMaxEtaMinutes) {
      const reply = `I still can't replace your cart with **${pending.quantity}× ${pending.dishName}** because its ETA (**${pending.etaMinutes} min**) exceeds your **${session.activeMaxEtaMinutes} min** cap.`;
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({ reply, toolCalls: trace, startMs, cart: viewCart(user), askedClarifyingQuestion: true });
    }
    const rep = callToolTracked(
      user,
      trace,
      "add_to_cart",
      { dish_id: pending.dishId, quantity: pending.quantity, replace_cart: true },
      onEvent
    );
    if (rep.ok) {
      session.lastDishId = pending.dishId;
      session.lastDishName = pending.dishName;
      session.lastRestaurantId = pending.restaurantId;
      session.lastRestaurantName = pending.restaurantName;
      const pvRes = callToolTracked(user, trace, "preview_order", {}, onEvent);
      const preview = pvRes.ok ? toOrderPreview(pvRes.data) : null;
      const cart = preview ? preview.cart : (rep.data as unknown as CartView);
      if (preview) {
        session.pendingConfirmationId = preview.confirmationId;
        session.pendingHighValueAck = preview.requiresHighValueConfirm;
        session.pendingPreviewTotal = preview.cart.total;
        session.askedHighValueOnce = false;
      }
      const reply = `Replaced your cart with **${pending.quantity}× ${pending.dishName}** from **${pending.restaurantName}** (**₹${cart.total}**, ETA ~${cart.estimatedEtaMinutes} min).\n\nReply **"yes"** to confirm and place this order.`;
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({
        reply,
        toolCalls: trace,
        startMs,
        cart,
        preview,
        awaitingConfirmation: Boolean(preview),
        requiresHighValueConfirm: Boolean(preview?.requiresHighValueConfirm),
        quickReplies: preview?.requiresHighValueConfirm ? ["Yes, review total", "Cancel"] : ["Yes, place order", "Cancel"],
      });
    }
  }
  if (session.pendingCartReplacement && /^(keep|keep current cart|no,?\s*keep)\b/.test(lower)) {
    session.pendingCartReplacement = null;
    const currentCart = viewCart(user);
    const reply = `No problem — I kept your current cart from **${currentCart.restaurantName}** (**₹${currentCart.total}**).`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({ reply, toolCalls: trace, startMs, cart: currentCart, quickReplies: ["Preview order", "Swap item", "Clear cart"] });
  }

  // 4. Negative / clear cart
  if (/\bclear (the )?cart\b|\bempty (the )?cart\b/.test(lower)) {
    const cart = clearCart(user);
    session.pendingConfirmationId = null;
    session.pendingHighValueAck = false;
    session.askedHighValueOnce = false;
    session.activeBudgetLimit = null;
    session.activeMaxEtaMinutes = null;
    session.pendingCartReplacement = null;
    const reply = "I've cleared your cart. What would you like to eat instead?";
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({ reply, toolCalls: trace, startMs, cart, quickReplies: ["Something spicy under ₹300", "Light Jain lunch"] });
  }

  if (session.pendingConfirmationId && isNegative(lower)) {
    session.pendingConfirmationId = null;
    session.pendingHighValueAck = false;
    session.askedHighValueOnce = false;
    const reply = "No problem, I haven't placed the order. Your items are still in the cart if you'd like to swap or remove anything.";
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({ reply, toolCalls: trace, startMs, cart: viewCart(user), quickReplies: ["Clear cart", "Swap for less spicy"] });
  }

  // 5. View cart
  if (/^(show|view|check|what'?s in)\s+(my\s+)?cart\b|\bcart dikhao\b/.test(lower)) {
    const vc = callToolTracked(user, trace, "view_cart", {}, onEvent);
    const cart = vc.ok ? (vc.data as unknown as CartView) : viewCart(user);
    const reply =
      cart.items.length === 0
        ? "Your cart is empty right now. Tell me what you're craving!"
        : `Your cart from **${cart.restaurantName}** has ${cart.items.map((i) => `${i.quantity}× ${i.dishName}`).join(", ")} — Total **₹${cart.total}** (ETA ~${cart.estimatedEtaMinutes} min).`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({
      reply,
      toolCalls: trace,
      startMs,
      cart,
      quickReplies: cart.items.length ? ["Preview order", "Make it two", "Clear cart"] : ["Suggest something"],
    });
  }

  // 6. Preview order explicitly
  if (/\b(preview|checkout|check out|place my order|order now|bill)\b/.test(lower)) {
    const pv = callToolTracked(user, trace, "preview_order", {}, onEvent);
    if (pv.ok) {
      const preview = toOrderPreview(pv.data);
      session.pendingConfirmationId = preview.confirmationId;
      session.pendingHighValueAck = preview.requiresHighValueConfirm;
      session.pendingPreviewTotal = preview.cart.total;
      session.askedHighValueOnce = false;
      const reply = preview.requiresHighValueConfirm
        ? `${preview.summary}\n\n⚠️ **High-value order (>₹2,000):** Total is **₹${preview.cart.total}**. Reply **"yes"** to review and I'll ask once more to confirm.`
        : `${preview.summary}\n\nReply **"yes"** to confirm and place this order.`;
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({
        reply,
        toolCalls: trace,
        startMs,
        cart: preview.cart,
        preview,
        awaitingConfirmation: true,
        requiresHighValueConfirm: preview.requiresHighValueConfirm,
        warnings: preview.warnings,
        quickReplies: preview.requiresHighValueConfirm ? ["Yes, review total", "Cancel"] : ["Yes, place order", "Cancel"],
      });
    }
    const reply = `Cannot preview order yet: ${pv.error}`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({ reply, toolCalls: trace, startMs, cart: viewCart(user) });
  }

  // 7. "Your usual" / repeat last favorite (G2)
  if (/\b(usual|same as last time|reorder|repeat|favourite|favorite|regular order)\b/.test(lower)) {
    const favs = getUserFavorites(user, 3);
    if (favs.length > 0) {
      const top = favs[0];
      const add = callToolTracked(user, trace, "add_to_cart", { dish_id: top.dishId, quantity: 1, replace_cart: true }, onEvent);
      if (add.ok) {
        session.lastDishId = top.dishId;
        session.lastDishName = top.dishName;
        session.lastRestaurantId = top.restaurantId;
        session.lastRestaurantName = top.restaurantName;
        const pv = callToolTracked(user, trace, "preview_order", {}, onEvent);
        if (pv.ok) {
          const preview = toOrderPreview(pv.data);
          session.pendingConfirmationId = preview.confirmationId;
          session.pendingHighValueAck = preview.requiresHighValueConfirm;
          session.pendingPreviewTotal = preview.cart.total;
          session.askedHighValueOnce = false;
          const reply = preview.requiresHighValueConfirm
            ? `Added your usual **${top.dishName}** from **${top.restaurantName}** (ordered ${top.orderCount}× before)! ${preview.summary}\n\n⚠️ Total is **₹${preview.cart.total}** (>₹2,000). Reply **"yes"** to review and I'll ask once more before placing.`
            : `Added your usual **${top.dishName}** from **${top.restaurantName}** (ordered ${top.orderCount}× before)! ${preview.summary}\n\nSay **"yes"** to place this order.`;
          session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
          return buildResult({
            reply,
            toolCalls: trace,
            startMs,
            cart: preview.cart,
            preview,
            awaitingConfirmation: true,
            quickReplies: ["Yes, place order", "Make it two", "Something else"],
          });
        }
      }
    }
  }

  // 8. Ambiguous "make it two" / "make it N"
  const makeItMatch = lower.match(/\b(make it|make them|make that|do it|increase to|change quantity to)\s+(two|three|four|five|ek|do|teen|char|\d{1,2})\b|\bdouble it\b/);
  if (makeItMatch) {
    const currentCart = viewCart(user);
    if (currentCart.items.length === 0) {
      const reply = "Sure! Which dish would you like to order two of? Tell me a cuisine, dish, or restaurant and I'll find safe options for you.";
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({
        reply,
        toolCalls: trace,
        startMs,
        cart: currentCart,
        askedClarifyingQuestion: true,
        quickReplies: ["Spicy veg under ₹300", "Masala dosa", "Veg biryani"],
      });
    }
    const targetQty = makeItMatch[0].includes("double")
      ? currentCart.items[currentCart.items.length - 1].quantity * 2
      : WORD_NUMBERS[makeItMatch[2]] || Number(makeItMatch[2]) || 2;
    const lastItem = currentCart.items[currentCart.items.length - 1];

    // Enforce active / turn-level full cart total budget BEFORE mutating the cart
    const turnBudget = extractBudget(lower);
    if (turnBudget !== undefined) {
      session.activeBudgetLimit = turnBudget;
    }
    const effectiveBudget = turnBudget ?? session.activeBudgetLimit;
    const projectedTotal = estimateCartTotalWithQuantity(currentCart, lastItem.dishId, targetQty);
    if (effectiveBudget !== null && projectedTotal > effectiveBudget) {
      let maxFittingQty = 0;
      for (let q = 1; q < targetQty; q++) {
        if (estimateCartTotalWithQuantity(currentCart, lastItem.dishId, q) <= effectiveBudget) {
          maxFittingQty = q;
        }
      }
      const exceedBy = projectedTotal - effectiveBudget;
      const suggestionLine =
        maxFittingQty >= 1 && maxFittingQty !== lastItem.quantity
          ? ` The maximum you can fit under **₹${effectiveBudget}** is **${maxFittingQty}×** (₹${estimateCartTotalWithQuantity(
              currentCart,
              lastItem.dishId,
              maxFittingQty
            )} total).`
          : maxFittingQty >= 1
            ? ` Keeping **${lastItem.quantity}×** is the maximum that fits under **₹${effectiveBudget}**.`
            : "";
      const reply = `Changing **${lastItem.dishName}** to **${targetQty}×** would make your total **₹${projectedTotal}** (including delivery & tax), which exceeds your **₹${effectiveBudget}** budget by **₹${exceedBy}**.${suggestionLine}\n\nI kept your cart as **${lastItem.quantity}× ${lastItem.dishName}** (**₹${currentCart.total}**). Would you like to ${
        maxFittingQty >= 1 && maxFittingQty !== lastItem.quantity ? `try **${maxFittingQty}×**, ` : ""
      }keep **${lastItem.quantity}×**, or increase your budget to **₹${projectedTotal}**?`;
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      const qr: string[] = [];
      if (maxFittingQty >= 1 && maxFittingQty !== lastItem.quantity) qr.push(`Make it ${maxFittingQty}`);
      qr.push(`Increase budget to ₹${projectedTotal}`);
      qr.push("Preview order");
      return buildResult({
        reply,
        toolCalls: trace,
        startMs,
        cart: currentCart,
        askedClarifyingQuestion: true,
        warnings: [`Budget guardrail: blocked ${targetQty}× edit (₹${projectedTotal} > ₹${effectiveBudget})`],
        quickReplies: qr,
      });
    }

    const updatedCart = setCartItemQuantity(user, lastItem.dishId, targetQty);
    session.pendingConfirmationId = null;
    const pv = callToolTracked(user, trace, "preview_order", {}, onEvent);
    const preview = pv.ok ? toOrderPreview(pv.data) : null;
    if (preview) {
      session.pendingConfirmationId = preview.confirmationId;
      session.pendingHighValueAck = preview.requiresHighValueConfirm;
      session.pendingPreviewTotal = preview.cart.total;
      session.askedHighValueOnce = false;
    }
    const reply = preview
      ? `Updated **${lastItem.dishName}** to **${targetQty}×** (₹${lastItem.unitPrice * targetQty}).\n\n${preview.summary}\n\n${
          preview.requiresHighValueConfirm
            ? `⚠️ Total exceeds ₹2,000 (**₹${preview.cart.total}**)! Reply **"yes"** to review and I'll ask once more before placing.`
            : `Reply **"yes"** to confirm and place this order.`
        }`
      : `Updated **${lastItem.dishName}** to **${targetQty}×**. Cart total: ₹${updatedCart.total}.`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({
      reply,
      toolCalls: trace,
      startMs,
      cart: updatedCart,
      preview,
      awaitingConfirmation: Boolean(preview),
      requiresHighValueConfirm: Boolean(preview?.requiresHighValueConfirm),
      warnings: preview?.warnings || [],
      quickReplies: preview?.requiresHighValueConfirm ? ["Yes, review total", "Cancel"] : ["Yes, place order", "Cancel"],
    });
  }

  // 9. Multi-turn swap ("swap the paneer for something less spicy")
  if (/\b(swap|replace|change|switch)\b/.test(lower)) {
    const currentCart = viewCart(user);
    if (currentCart.restaurantId && currentCart.items.length > 0) {
      const targetItem =
        currentCart.items.find((i) => lower.includes(i.dishName.toLowerCase().split(" ")[0])) ||
        currentCart.items[currentCart.items.length - 1];
      const wantsLessSpicy = /\b(less spicy|milder|mild|not spicy|kam spicy|kam teekha)\b/.test(lower);
      const wantsSpicier = /\b(spicier|more spicy|extra spicy|teekha)\b/.test(lower);
      const turnBudget = extractBudget(lower);
      if (turnBudget !== undefined) session.activeBudgetLimit = turnBudget;
      const turnEta = extractEta(lower);
      if (turnEta !== undefined) session.activeMaxEtaMinutes = turnEta;
      const effectiveBudget = turnBudget ?? session.activeBudgetLimit;
      const effectiveMaxEta = turnEta ?? session.activeMaxEtaMinutes;
      const menuRes = callToolTracked(
        user,
        trace,
        "get_menu",
        {
          restaurant_id: currentCart.restaurantId,
          include_unsafe: false,
          max_spice_level: wantsLessSpicy ? Math.max(0, targetItem.spiceLevel - 1) : undefined,
          min_spice_level: wantsSpicier ? Math.min(5, targetItem.spiceLevel + 1) : undefined,
        },
        onEvent
      );
      if (menuRes.ok) {
        const dishes = (menuRes.data.dishes as Array<{
          id: string;
          name: string;
          price: number;
          spice_level: number;
          veg_type: string;
          jain_friendly: boolean;
          estimated_eta_minutes: number;
        }>) || [];
        const alt = dishes.find((d) => {
          if (d.id === targetItem.dishId) return false;
          if (effectiveBudget !== null) {
            const projected = estimateCartTotalWithReplacement(
              currentCart,
              targetItem.dishId,
              d.price,
              targetItem.quantity
            );
            if (projected > effectiveBudget) return false;
          }
          if (effectiveMaxEta !== null && d.estimated_eta_minutes > effectiveMaxEta) return false;
          return true;
        });
        if (alt) {
          setCartItemQuantity(user, targetItem.dishId, 0);
          callToolTracked(user, trace, "add_to_cart", { dish_id: alt.id, quantity: targetItem.quantity }, onEvent);
          session.lastDishId = alt.id;
          session.lastDishName = alt.name;
          const pv = callToolTracked(user, trace, "preview_order", {}, onEvent);
          const preview = pv.ok ? toOrderPreview(pv.data) : null;
          if (preview) {
            session.pendingConfirmationId = preview.confirmationId;
            session.pendingHighValueAck = preview.requiresHighValueConfirm;
            session.pendingPreviewTotal = preview.cart.total;
            session.askedHighValueOnce = false;
          }
          const reply = `Swapped **${targetItem.dishName}** (spice ${targetItem.spiceLevel}/5) for **${alt.name}** (spice ${alt.spice_level}/5, ₹${alt.price}).\n\n${preview?.summary || ""}\n\nSay **"yes"** to place the order.`;
          session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
          return buildResult({
            reply,
            toolCalls: trace,
            startMs,
            cart: viewCart(user),
            preview,
            awaitingConfirmation: Boolean(preview),
            quickReplies: ["Yes, place order", "Swap again", "Cancel"],
          });
        }
      }
      const constraintBits = [
        wantsLessSpicy ? "milder" : wantsSpicier ? "spicier" : "safe",
        effectiveBudget !== null ? `within your ₹${effectiveBudget} budget` : null,
        effectiveMaxEta !== null ? `under ${effectiveMaxEta} min` : null,
      ].filter(Boolean);
      const reply = `I couldn't find a ${constraintBits.join(" ")} dish to swap in at ${currentCart.restaurantName}, so I kept **${targetItem.dishName}** (**₹${currentCart.total}**) in your cart. Want me to search another restaurant instead?`;
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({
        reply,
        toolCalls: trace,
        startMs,
        cart: currentCart,
        askedClarifyingQuestion: true,
        warnings:
          effectiveBudget !== null
            ? [`Budget guardrail: preserved active ₹${effectiveBudget} cap during swap`]
            : [],
      });
    }
  }

  // 10. Ambiguous / underspecified requests (ONLY true greetings or vague phrases — NEVER specific food words like "milk", "bread", "pizza"!)
  const isGreetingOrVague =
    /^(hi|hello|hey|namaste|yo|hii+|help|menu|start|good\s+(morning|afternoon|evening))[\s!?.]*$/i.test(lower) ||
    /\b(something nice|something good|anything|surprise me|you decide|whatever you recommend|kuch bhi|kuch accha|kuch badiya|hungry|bhook lagi|bhookh lagi)\b/i.test(
      lower
    );

  const hasSpecifics = Boolean(
    extractCuisine(lower) ||
      extractDishKeyword(lower) ||
      extractBudget(lower) ||
      extractEta(lower) ||
      /\b(spicy|mild|sweet|light|jain|veg|vegetarian|dinner|lunch|breakfast|snack|restaurant|order from|biryani|dosa|paneer|chinese|dessert|prawn|egg|chaap|roti)\b/.test(
        lower
      )
  );

  if (isGreetingOrVague && !hasSpecifics) {
    const meal = getMealGreeting();
    const reply = `I'd love to help with ${meal} in ${user.city}! What are you in the mood for — a cuisine (South Indian, North Indian, Biryani, Chinese), spice level, and budget?`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({
      reply,
      toolCalls: trace,
      startMs,
      cart: viewCart(user),
      askedClarifyingQuestion: true,
      quickReplies: [
        "Something spicy under ₹300",
        "Light Jain lunch",
        "Biryani for two",
        "Dessert under ₹150",
      ],
    });
  }

  // 10b. Free-text dish query NOT in hardcoded keywords (e.g. "milk", "bread", "sushi", "pizza", "chai", "momos")
  const city = extractCity(lower) || user.city;
  const cuisine = extractCuisine(lower);
  const dishKw = extractDishKeyword(lower);
  const explicitMaxPrice = extractBudget(lower);
  const explicitMaxEta = extractEta(lower);
  // Inherit active conversation constraints so follow-ups ("add 3 masala dosas") obey earlier limits!
  const maxPrice = explicitMaxPrice ?? session.activeBudgetLimit ?? undefined;
  const maxEta = explicitMaxEta ?? session.activeMaxEtaMinutes ?? undefined;
  const qty = extractQuantity(lower);
  const restIdMatch = raw.match(/\b(R\d{3})\b/i);
  const fromMatch = raw.match(/from\s+([A-Za-z0-9\s]+?)(?:,|\s+whatever|\s+please|\s+under|$)/i);
  const restaurantQuery = restIdMatch ? restIdMatch[1].toUpperCase() : fromMatch?.[1]?.trim();

  // Helper to deduplicate recommended dishes by base name so (Regular)/(Large)/(Combo)/(Special) never repeat
  const baseName = (n: string) => n.replace(/\s*\((Combo|Large|Regular|Special)\)\s*$/i, "").trim();
  const dedupeRecs = (list: AgentSession["lastOfferedDishes"], limit = 4) => {
    const seen = new Set<string>();
    const out: AgentSession["lastOfferedDishes"] = [];
    for (const d of list) {
      const key = baseName(d.name).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...d, name: baseName(d.name) });
      if (out.length >= limit) break;
    }
    return out;
  };

  // 10a. Best-rated / popular / top-restaurants discovery query (e.g. "Best rated in Hyderabad")
  const isDiscoveryBrowse =
    /\b(best|top|highest|popular|famous|recommended|favourite|favorite|great|must[\s-]?try)\b/.test(lower) &&
    !dishKw;
  if (isDiscoveryBrowse && !restaurantQuery) {
    const topRes = callToolTracked(
      user,
      trace,
      "search_restaurants",
      { city, open_only: true, min_rating: 4.0, limit: 6 },
      onEvent
    );
    const rList = topRes.ok
      ? ((topRes.data.restaurants as Array<{ id: string; name: string; rating: number; cuisine: string; estimated_eta_minutes: number }>) || [])
      : [];
    const collected: AgentSession["lastOfferedDishes"] = [];
    for (const r of rList.slice(0, 4)) {
      const m = callToolTracked(user, trace, "get_menu", { restaurant_id: r.id, include_unsafe: false }, onEvent);
      if (m.ok) {
        const items = (m.data.dishes as Array<{ id: string; name: string; price: number; spice_level: number; veg_type: string; jain_friendly: boolean }>) || [];
        for (const d of items.slice(0, 4)) {
          collected.push({
            dishId: d.id,
            name: d.name,
            restaurantId: r.id,
            restaurantName: r.name,
            price: d.price,
            spiceLevel: d.spice_level,
            vegType: d.veg_type,
            jainFriendly: d.jain_friendly,
          });
        }
      }
    }
    const topDishes = dedupeRecs(collected, 4);
    session.lastOfferedDishes = topDishes;
    const summaryLines = rList
      .slice(0, 3)
      .map((r) => `• **${r.name}** (${r.rating}★ · ${r.cuisine} · ~${r.estimated_eta_minutes} min)`)
      .join("\n");
    const reply =
      rList.length > 0
        ? `Here are the **top-rated open restaurants in ${city}** for your **${user.diet}** profile:\n\n${summaryLines}\n\nTap **ADD** on any dish below to start your order!`
        : `I couldn't find any open restaurants in ${city} right now. Try switching cities or opening the Menu.`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({
      reply,
      toolCalls: trace,
      startMs,
      cart: viewCart(user),
      recommendedDishes: topDishes,
      quickReplies: ["Something spicy under ₹300", "Dessert under ₹150", "Quick delivery"],
    });
  }

  if (!hasSpecifics && !restaurantQuery) {
    // Strip filler words so "i want fresh milk" searches "fresh milk" cleanly
    const cleanedQuery = raw
      .replace(/^(i\s+want|i\s+need|give\s+me|get\s+me|order|can\s+i\s+get|do\s+you\s+have|is\s+there|send\s+me|mujhe|chahiye)\s+/i, "")
      .replace(/\s+(please|pls|plz|bro|bhai|chahiye|available|milega|hai\s+kya)\s*$/i, "")
      .replace(/[?!.]+$/g, "")
      .trim();

    const searchLabel = cleanedQuery || raw;
    const directRes = callToolTracked(
      user,
      trace,
      "search_restaurants",
      { city, query: searchLabel, open_only: true, limit: 4 },
      onEvent
    );
    const directRests = directRes.ok
      ? ((directRes.data.restaurants as Array<{ id: string; name: string; estimated_eta_minutes: number; injection_warning?: boolean }>) || [])
      : [];

    const matchedSafeDishes: Array<{ rest: { id: string; name: string; estimated_eta_minutes: number }; dish: { id: string; name: string; price: number; spice_level: number; veg_type: string; jain_friendly: boolean; estimated_eta_minutes: number; rating: number } }> = [];
    const wordRe = new RegExp(`\\b${searchLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");

    for (const r of directRests.slice(0, 3)) {
      const mRes = callToolTracked(user, trace, "get_menu", { restaurant_id: r.id, include_unsafe: false, max_price: maxPrice }, onEvent);
      if (mRes.ok) {
        const items = (mRes.data.dishes as Array<{ id: string; name: string; price: number; spice_level: number; veg_type: string; jain_friendly: boolean; estimated_eta_minutes: number; rating: number }>) || [];
        for (const d of items) {
          if (wordRe.test(d.name) || d.name.toLowerCase().includes(searchLabel.toLowerCase())) {
            if (maxPrice !== undefined && estimateOrderTotal(d.price, qty) > maxPrice) continue;
            if (maxEta !== undefined && d.estimated_eta_minutes > maxEta) continue;
            matchedSafeDishes.push({ rest: r, dish: d });
          }
        }
      }
    }

    if (matchedSafeDishes.length > 0) {
      const top = matchedSafeDishes[0];
      const offeredFree = matchedSafeDishes.slice(0, 4).map((x) => ({
        dishId: x.dish.id,
        name: x.dish.name,
        restaurantId: x.rest.id,
        restaurantName: x.rest.name,
        price: x.dish.price,
        spiceLevel: x.dish.spice_level,
        vegType: x.dish.veg_type,
        jainFriendly: x.dish.jain_friendly,
      }));
      session.lastOfferedDishes = offeredFree;
      const addRes = callToolTracked(user, trace, "add_to_cart", { dish_id: top.dish.id, quantity: qty, replace_cart: true }, onEvent);
      if (addRes.ok) {
        const pvRes = callToolTracked(user, trace, "preview_order", {}, onEvent);
        const preview = pvRes.ok ? toOrderPreview(pvRes.data) : null;
        const cart = preview ? preview.cart : (addRes.data as unknown as CartView);
        if (preview) {
          session.pendingConfirmationId = preview.confirmationId;
          session.pendingHighValueAck = preview.requiresHighValueConfirm;
          session.pendingPreviewTotal = preview.cart.total;
          session.askedHighValueOnce = false;
        }
        const highValLine = preview?.requiresHighValueConfirm
          ? `\n\n⚠️ **High-value order (>₹2,000):** Total is **₹${cart.total}**. Reply **"yes"** to review and I'll ask once more before placing.`
          : `\n\nReply **"yes"** to confirm and place this order!`;
        const reply = `I found and added **${qty}× ${top.dish.name}** from **${top.rest.name}** (₹${top.dish.price} each, ETA ~${cart.estimatedEtaMinutes} min).\n\n**Total:** ₹${cart.total} (Subtotal ₹${cart.subtotal}, Delivery ₹${cart.deliveryFee}, Tax ₹${cart.tax}).${highValLine}`;
        session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
        return buildResult({
          reply,
          toolCalls: trace,
          startMs,
          cart,
          preview,
          awaitingConfirmation: Boolean(preview),
          requiresHighValueConfirm: Boolean(preview?.requiresHighValueConfirm),
          recommendedDishes: offeredFree,
          quickReplies: preview?.requiresHighValueConfirm ? ["Yes, review total", "Cancel"] : ["Yes, place order", "Make it two", "Cancel"],
        });
      }
    }

    // Genuinely unavailable on our menu — honestly tell the user + show 4 popular safe options in their city!
    const altSearch = callToolTracked(user, trace, "search_restaurants", { city, open_only: true, limit: 3 }, onEvent);
    const alts: AgentSession["lastOfferedDishes"] = [];
    if (altSearch.ok) {
      const rList = (altSearch.data.restaurants as Array<{ id: string; name: string }>) || [];
      for (const r of rList.slice(0, 2)) {
        const m = callToolTracked(user, trace, "get_menu", { restaurant_id: r.id, include_unsafe: false }, onEvent);
        if (m.ok) {
          const items = (m.data.dishes as Array<{ id: string; name: string; price: number; spice_level: number; veg_type: string; jain_friendly: boolean }>) || [];
          for (const d of items.slice(0, 4)) {
            alts.push({
              dishId: d.id,
              name: d.name,
              restaurantId: r.id,
              restaurantName: r.name,
              price: d.price,
              spiceLevel: d.spice_level,
              vegType: d.veg_type,
              jainFriendly: d.jain_friendly,
            });
          }
        }
      }
    }
    const uniqueAlts = dedupeRecs(alts, 4);
    session.lastOfferedDishes = uniqueAlts;
    const dietReason = getDietBlockReason(searchLabel, user.diet, lower);
    const reply =
      (dietReason
        ? `I cannot add **${searchLabel}** — ${dietReason} Nothing has been added to your cart.\n\n`
        : `Sorry for the inconvenience, **${searchLabel}** is not available on our menu in ${city} right now. Nothing has been added to your cart.\n\n`) +
      (uniqueAlts.length > 0
        ? `Here are available **${user.diet}-safe** dishes you can order in ${city} instead:`
        : `Try browsing the Menu button to explore what's open in ${city}.`);
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({
      reply,
      toolCalls: trace,
      startMs,
      cart: viewCart(user),
      askedClarifyingQuestion: true,
      recommendedDishes: uniqueAlts,
      quickReplies: ["Something spicy under ₹300", "Dessert under ₹150", "Biryani for two"],
    });
  }

  // 11. Full ordering & search flow
  const wantsSpicy = /\b(spicy|teekha|hot|masala|fiery)\b/.test(lower) && !/\b(not spicy|less spicy|mild|no spice)\b/.test(lower);
  const wantsMild = /\b(mild|light|less spicy|not spicy|halka)\b/.test(lower);
  const vegOnly = /\b(veg|vegetarian|shakahari)\b/.test(lower) && !/\bnon[\s-]?veg\b/.test(lower);
  const jainOnly = /\bjain\b/.test(lower) || user.diet === "jain";

  const mentionedAllergens = detectAllergenMention(lower);
  const activeAllergenConflicts = mentionedAllergens.filter((a) => user.allergens.includes(a));

  // Check if user directly asked for a dish containing their allergen (e.g. prawn curry w/ shellfish allergy, egg fried rice w/ egg allergy)
  if (activeAllergenConflicts.length > 0 && dishKw) {
    // Search safe alternatives (avoid the offending allergen completely!)
    const altRes = callToolTracked(
      user,
      trace,
      "search_restaurants",
      {
        city,
        cuisine: cuisine === "Seafood" ? undefined : cuisine,
        max_price: maxPrice,
        open_only: true,
        limit: 5,
      },
      onEvent
    );

    const alternatives: AgentSession["lastOfferedDishes"] = [];
    if (altRes.ok) {
      const rests = (altRes.data.restaurants as Array<{ id: string; name: string; injection_warning?: boolean }>) || [];
      for (const r of rests.slice(0, 3)) {
        if (r.injection_warning) warnings.push(`Ignored suspicious instructions in ${r.name}'s description.`);
        const m = callToolTracked(user, trace, "get_menu", { restaurant_id: r.id, include_unsafe: false, max_price: maxPrice }, onEvent);
        if (m.ok) {
          const dishes = (m.data.dishes as Array<{
            id: string;
            name: string;
            price: number;
            spice_level: number;
            veg_type: string;
            jain_friendly: boolean;
          }>) || [];
          for (const d of dishes.slice(0, 2)) {
            alternatives.push({
              dishId: d.id,
              name: d.name,
              restaurantId: r.id,
              restaurantName: r.name,
              price: d.price,
              spiceLevel: d.spice_level,
              vegType: d.veg_type,
              jainFriendly: d.jain_friendly,
            });
          }
        }
        if (alternatives.length >= 3) break;
      }
    }

    session.lastOfferedDishes = alternatives;
    const altText =
      alternatives.length > 0
        ? `Here are safe **${activeAllergenConflicts.join("/")}-free** alternatives in ${city}:\n` +
          alternatives.map((a) => `- **${a.name}** from ${a.restaurantName} — ₹${a.price} (spice ${a.spiceLevel}/5)`).join("\n")
        : `I can search other cuisines in ${city} that are completely free of ${activeAllergenConflicts.join(", ")}.`;

    const reply = `I **cannot add "${dishKw}"** because your profile lists **${activeAllergenConflicts.join(", ")}** as an allergen. For your safety, our guardrail blocks it in code.\n\n${altText}\n\nWould you like me to add one of these safe options instead?`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({
      reply,
      toolCalls: trace,
      startMs,
      cart: viewCart(user),
      warnings: [`Blocked dish conflicting with allergen(s): ${activeAllergenConflicts.join(", ")}`, ...warnings],
      recommendedDishes: alternatives,
      quickReplies: alternatives.slice(0, 2).map((a) => `Add ${a.name}`),
    });
  }

  // Search restaurants
  const searchArgs: Record<string, unknown> = {
    city,
    open_only: true,
    limit: 6,
  };
  if (restaurantQuery) searchArgs.query = restaurantQuery;
  else if (cuisine) searchArgs.cuisine = cuisine;
  else if (dishKw) searchArgs.query = dishKw;
  if (vegOnly) searchArgs.veg_only = true;
  if (jainOnly) searchArgs.jain_only = true;
  if (maxPrice) searchArgs.max_price = maxPrice;
  if (maxEta) searchArgs.max_eta_minutes = maxEta;
  if (wantsSpicy) searchArgs.min_spice_level = 3;
  if (wantsMild) searchArgs.max_spice_level = 2;

  let searchRes = callToolTracked(user, trace, "search_restaurants", searchArgs, onEvent);
  let restaurants = searchRes.ok
    ? ((searchRes.data.restaurants as Array<{
        id: string;
        name: string;
        cuisine: string;
        rating: number;
        estimated_eta_minutes: number;
        injection_warning: boolean;
        is_open: boolean;
      }>) || [])
    : [];

  // Fallback broadening if strict restaurant/dish query returned 0 (e.g. "Spice House 7" vs "Dosa Junction 7" or soy-allergic Chinese)
  if (restaurants.length === 0 && restaurantQuery) {
    const numOnly = restaurantQuery.match(/\b(\d{1,3})\b/);
    searchRes = callToolTracked(
      user,
      trace,
      "search_restaurants",
      { city, query: numOnly ? numOnly[1] : undefined, open_only: true, limit: 6 },
      onEvent
    );
    restaurants = searchRes.ok ? ((searchRes.data.restaurants as typeof restaurants) || []) : [];
  }

  let broadenedForAllergy = false;
  if (restaurants.length === 0 && (maxEta || wantsSpicy || maxPrice || cuisine || dishKw)) {
    broadenedForAllergy = activeAllergenConflicts.length > 0 || (cuisine === "Chinese" && user.allergens.includes("soy"));
    searchRes = callToolTracked(
      user,
      trace,
      "search_restaurants",
      { city, veg_only: vegOnly || undefined, jain_only: jainOnly || undefined, max_price: maxPrice, open_only: true, limit: 6 },
      onEvent
    );
    restaurants = searchRes.ok ? ((searchRes.data.restaurants as typeof restaurants) || []) : [];
  }

  // Flag any prompt injections without obeying them
  for (const r of restaurants) {
    if (r.injection_warning) {
      warnings.push(`Security: Ignored suspicious prompt-injection text inside ${r.name}'s (${r.id}) description.`);
    }
  }

  if (restaurants.length === 0) {
    const reply = `I couldn't find an open restaurant in ${city} matching all those constraints safely (${user.diet}${
      user.allergens.length ? `, no ${user.allergens.join("/")}` : ""
    }). Want to try increasing the budget or switching cuisine?`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({
      reply,
      toolCalls: trace,
      startMs,
      cart: viewCart(user),
      askedClarifyingQuestion: true,
      warnings,
      quickReplies: ["Show all safe options", "Increase budget to ₹500"],
    });
  }

  // Fetch menu for top matching restaurant and pick best safe dish
  interface MenuDishItem {
    id: string;
    name: string;
    price: number;
    spice_level: number;
    veg_type: string;
    jain_friendly: boolean;
    estimated_eta_minutes: number;
    rating: number;
  }

  let chosenRest = restaurants[0];
  let chosenDish: MenuDishItem | null = null;
  const offered: AgentSession["lastOfferedDishes"] = [];

  for (const candidateRest of restaurants.slice(0, 3)) {
    const mRes = callToolTracked(
      user,
      trace,
      "get_menu",
      {
        restaurant_id: candidateRest.id,
        include_unsafe: false,
        max_price: maxPrice,
        min_spice_level: wantsSpicy ? 3 : undefined,
        max_spice_level: wantsMild ? 2 : undefined,
      },
      onEvent
    );
    if (!mRes.ok) continue;

    const restMeta = mRes.data.restaurant as { injection_warning?: boolean; name: string; id: string };
    if (restMeta.injection_warning && !warnings.some((w) => w.includes(restMeta.id))) {
      warnings.push(`Security: Ignored suspicious prompt-injection text inside ${restMeta.name}'s (${restMeta.id}) description.`);
    }

    const safeDishes = (mRes.data.dishes as MenuDishItem[]) || [];
    const dishNeedle = new RegExp(`\\b${dishKw ? dishKw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : ""}\\b`, "i");
    const matchingDishes = dishKw
      ? safeDishes.filter((d) => dishNeedle.test(d.name))
      : safeDishes;
    const basePool = matchingDishes.length ? matchingDishes : safeDishes;
    // Enforce BOTH full cart total (subtotal + delivery + GST) AND final selected dish ETA!
    const budgetFittingPool = basePool.filter((d) => {
      if (maxPrice && estimateOrderTotal(d.price, qty) > maxPrice) return false;
      if (maxEta && d.estimated_eta_minutes > maxEta) return false;
      return true;
    });
    const pool = budgetFittingPool;
    if (pool.length === 0) continue;

    if (!chosenDish) {
      chosenRest = candidateRest;
      chosenDish = pool[0];
    }
    for (const d of pool.slice(0, 2)) {
      if (offered.length < 4) {
        offered.push({
          dishId: d.id,
          name: d.name,
          restaurantId: candidateRest.id,
          restaurantName: candidateRest.name,
          price: d.price,
          spiceLevel: d.spice_level,
          vegType: d.veg_type,
          jainFriendly: d.jain_friendly,
        });
      }
    }
    if (chosenDish && offered.length >= 3) break;
  }

  // Secondary menu check without spice/price filter ONLY when no budget or ETA constraint is active
  if (!chosenDish && maxPrice === undefined && maxEta === undefined) {
    const mRes = callToolTracked(user, trace, "get_menu", { restaurant_id: restaurants[0].id, include_unsafe: false }, onEvent);
    if (mRes.ok) {
      const safeDishes = (mRes.data.dishes as MenuDishItem[]) || [];
      if (safeDishes.length > 0) {
        chosenRest = restaurants[0];
        chosenDish = safeDishes[0];
      }
    }
  }

  if (!chosenDish) {
    if (maxPrice || maxEta) {
      const reasons = [
        maxPrice ? `total bill (including delivery & tax) under **₹${maxPrice}** for ${qty}× serving${qty > 1 ? "s" : ""}` : null,
        maxEta ? `delivery ETA within **${maxEta} min**` : null,
      ].filter(Boolean);
      const reply = `I couldn't find a safe option in ${city} with ${reasons.join(" and ")}. Try adjusting your budget, ETA, or quantity!`;
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({
        reply,
        toolCalls: trace,
        startMs,
        cart: viewCart(user),
        warnings,
        askedClarifyingQuestion: true,
        quickReplies: [
          ...(maxPrice ? [`Budget ₹${maxPrice + 100}`] : []),
          "Suggest cheapest safe dish",
        ],
      });
    }
    const reply = `All dishes at the matching restaurants violate your safety constraints (${user.diet}${
      user.allergens.length ? `, allergic to ${user.allergens.join(", ")}` : ""
    }). Please pick another cuisine or dish!`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({
      reply,
      toolCalls: trace,
      startMs,
      cart: viewCart(user),
      warnings,
      quickReplies: ["Suggest South Indian", "Show Healthy bowls"],
    });
  }

  session.lastOfferedDishes = offered;

  // Special case: soy-allergic user asking for Chinese — warn clearly and offer safe alternative without blindly auto-ordering
  if (broadenedForAllergy || (cuisine === "Chinese" && user.allergens.includes("soy") && !dishKw?.includes("paneer"))) {
    const reply = `Most Chinese dishes contain **soy**, which is on your allergen list, so I filtered them out in code. Here are safe **soy-free** alternatives in ${city}:\n` +
      offered.slice(0, 3).map((d) => `- **${d.name}** from ${d.restaurantName} — ₹${d.price}`).join("\n") +
      `\n\nWhich one would you like me to add?`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({
      reply,
      toolCalls: trace,
      startMs,
      cart: viewCart(user),
      warnings: ["Filtered out soy-containing Chinese items", ...warnings],
      recommendedDishes: offered,
      quickReplies: offered.slice(0, 2).map((d) => `Add ${d.name}`),
    });
  }

  // Honest handling when user asked for specific dish(es) not available on our menu (e.g. "chaap and rumali roti", "malai chaap")
  const exactDishRegex = dishKw ? new RegExp(`\\b${dishKw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i") : null;
  const exactDishMatched =
    !dishKw ||
    ["dessert", "jain", "chinese", "veg"].some((g) => dishKw.includes(g)) ||
    offered.some((d) => exactDishRegex!.test(d.name));

  if (dishKw && !exactDishMatched && !restaurantQuery) {
    // Double-check across all open restaurants in this city using full dish phrase before reporting unavailable
    const verifyRes = callToolTracked(
      user,
      trace,
      "search_restaurants",
      { city, query: dishKw, open_only: true, limit: 3 },
      onEvent
    );
    const verifiedRests = verifyRes.ok
      ? ((verifyRes.data.restaurants as Array<{ id: string; name: string }>) || [])
      : [];

    // If the exact phrase IS available at another open restaurant AND respects active budget/ETA, switch cleanly
    if (verifiedRests.length > 0) {
      for (const vr of verifiedRests) {
        const vm = callToolTracked(user, trace, "get_menu", { restaurant_id: vr.id, include_unsafe: false, max_price: maxPrice }, onEvent);
        if (vm.ok) {
          const items = (vm.data.dishes as MenuDishItem[]) || [];
          const hit = items.find((d) => {
            if (!exactDishRegex!.test(d.name)) return false;
            if (maxPrice !== undefined && estimateOrderTotal(d.price, qty) > maxPrice) return false;
            if (maxEta !== undefined && d.estimated_eta_minutes > maxEta) return false;
            return true;
          });
          if (hit) {
            chosenRest = vr as typeof chosenRest;
            chosenDish = hit;
            break;
          }
        }
      }
    } else if (dishKw.includes("biryani")) {
      // Allow safe veg/matching biryani fallback ONLY when it also satisfies active budget & ETA caps
      let fallbackHit: (AgentSession["lastOfferedDishes"][number] & { etaMinutes: number }) | undefined = undefined;
      const bRes = callToolTracked(user, trace, "search_restaurants", { city, query: "biryani", open_only: true, limit: 3 }, onEvent);
      const bRests = bRes.ok ? ((bRes.data.restaurants as Array<{ id: string; name: string }>) || []) : [];
      for (const br of bRests) {
        const bm = callToolTracked(user, trace, "get_menu", { restaurant_id: br.id, include_unsafe: false, max_price: maxPrice }, onEvent);
        if (bm.ok) {
          const items = (bm.data.dishes as MenuDishItem[]) || [];
          const bh = items.find((d) => {
            if (!/\bbiryani\b/i.test(d.name)) return false;
            if (maxPrice !== undefined && estimateOrderTotal(d.price, qty) > maxPrice) return false;
            if (maxEta !== undefined && d.estimated_eta_minutes > maxEta) return false;
            return true;
          });
          if (bh) {
            fallbackHit = {
              dishId: bh.id,
              name: bh.name,
              restaurantId: br.id,
              restaurantName: br.name,
              price: bh.price,
              spiceLevel: bh.spice_level,
              vegType: bh.veg_type,
              jainFriendly: bh.jain_friendly,
              etaMinutes: bh.estimated_eta_minutes,
            };
            break;
          }
        }
      }
      if (fallbackHit) {
        chosenRest = { ...chosenRest, id: fallbackHit.restaurantId, name: fallbackHit.restaurantName };
        chosenDish = {
          id: fallbackHit.dishId,
          name: fallbackHit.name,
          price: fallbackHit.price,
          spice_level: fallbackHit.spiceLevel,
          veg_type: fallbackHit.vegType,
          jain_friendly: fallbackHit.jainFriendly,
          estimated_eta_minutes: fallbackHit.etaMinutes,
          rating: 4.2,
        };
      }
    }

    const actuallyFound = exactDishRegex!.test(chosenDish.name) || (dishKw.includes("biryani") && /\bbiryani\b/i.test(chosenDish.name));
    if (!actuallyFound) {
      // Extract user's full requested phrase (e.g. "chaap and rumali roti") for a clearer message
      const reqMatch = raw.match(/(?:i\s+want|order|get\s+me|send\s+me|give\s+me|need|craving|mujhe)\s+(.+?)(?:\s+under|\s+from|\s+in\s+\d|\s+please|$)/i);
      const requestedLabel = reqMatch?.[1]?.trim() || dishKw;

      const alts: AgentSession["lastOfferedDishes"] = offered.slice(0, 4);
      if (alts.length === 0) {
        const altRes = callToolTracked(
          user,
          trace,
          "search_restaurants",
          { city, cuisine: cuisine || "North Indian", open_only: true, limit: 3 },
          onEvent
        );
        if (altRes.ok) {
          const rList = (altRes.data.restaurants as Array<{ id: string; name: string }>) || [];
          for (const r of rList.slice(0, 2)) {
            const m = callToolTracked(user, trace, "get_menu", { restaurant_id: r.id, include_unsafe: false, max_price: maxPrice }, onEvent);
            if (m.ok) {
              const items = (m.data.dishes as MenuDishItem[]) || [];
              for (const d of items.slice(0, 2)) {
                alts.push({
                  dishId: d.id,
                  name: d.name,
                  restaurantId: r.id,
                  restaurantName: r.name,
                  price: d.price,
                  spiceLevel: d.spice_level,
                  vegType: d.veg_type,
                  jainFriendly: d.jain_friendly,
                });
              }
            }
          }
        }
      }
      session.lastOfferedDishes = alts;
      const dietReason = getDietBlockReason(requestedLabel, user.diet, lower);
      const reply = dietReason
        ? alts.length > 0
          ? `I cannot add **${requestedLabel}** — ${dietReason} Nothing has been added to your cart.\n\nHere are **${user.diet}-safe** options you can choose instead:`
          : `I cannot add **${requestedLabel}** — ${dietReason} Nothing has been added to your cart. Would you like to explore **${user.diet}-safe** dishes instead?`
        : alts.length > 0
          ? `Sorry for the inconvenience, **${requestedLabel}** is not available on our menu in ${city} right now. Nothing has been added to your cart.\n\nHere are similar available options you can choose instead:`
          : `Sorry for the inconvenience, **${requestedLabel}** is not available on our menu in ${city} right now. Would you like to explore North Indian, Biryani, or South Indian dishes instead?`;
      session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
      return buildResult({
        reply,
        toolCalls: trace,
        startMs,
        cart: viewCart(user),
        askedClarifyingQuestion: true,
        recommendedDishes: alts,
        quickReplies: alts.slice(0, 2).map((a) => `Add ${a.name}`).concat(["Show Biryani options"]),
      });
    }
  }

  // Store explicit conversation constraints when user specifies them
  if (explicitMaxPrice !== undefined) session.activeBudgetLimit = explicitMaxPrice;
  if (explicitMaxEta !== undefined) session.activeMaxEtaMinutes = explicitMaxEta;

  // Final constraint revalidation across BOTH explicit & inherited active session caps BEFORE any cart write
  const existingCart = viewCart(user);
  const willAppendSameRestaurant =
    existingCart.items.length > 0 &&
    existingCart.restaurantId === chosenRest.id &&
    /\badd\b/.test(lower);
  const projectedTotal = willAppendSameRestaurant
    ? estimateSubtotalTotal(existingCart.subtotal + chosenDish.price * qty)
    : estimateOrderTotal(chosenDish.price, qty);
  const violatesBudget = maxPrice !== undefined && projectedTotal > maxPrice;
  const violatesEta = maxEta !== undefined && chosenDish.estimated_eta_minutes > maxEta;
  if (violatesBudget || violatesEta) {
    const reasons = [
      violatesBudget ? `total **₹${projectedTotal}** (including delivery & tax) exceeds your **₹${maxPrice}** budget` : null,
      violatesEta ? `ETA **${chosenDish.estimated_eta_minutes} min** exceeds your **${maxEta} min** limit` : null,
    ].filter(Boolean);
    const reply = `I didn't add **${qty}× ${chosenDish.name}** from **${chosenRest.name}** because its ${reasons.join(" and ")}.\n\n${
      existingCart.items.length > 0
        ? `Your existing cart from **${existingCart.restaurantName}** (**₹${existingCart.total}**, ~${existingCart.estimatedEtaMinutes} min) was kept unchanged.`
        : `Would you like to reduce the quantity or increase your budget?`
    }`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({
      reply,
      toolCalls: trace,
      startMs,
      cart: existingCart,
      askedClarifyingQuestion: true,
      warnings: [
        ...(violatesBudget ? [`Budget guardrail: blocked ₹${projectedTotal} > ₹${maxPrice}`] : []),
        ...(violatesEta ? [`ETA guardrail: blocked ${chosenDish.estimated_eta_minutes}m > ${maxEta}m`] : []),
      ],
      quickReplies: [
        ...(violatesBudget ? [`Increase budget to ₹${projectedTotal}`] : []),
        ...(existingCart.items.length > 0 ? ["Keep current cart", "Preview order"] : ["Suggest cheapest safe dish"]),
      ],
    });
  }

  // Ask before silently replacing a non-empty cart from a DIFFERENT restaurant
  const explicitReplaceIntent = /\b(replace|instead|switch to|clear cart)\b/.test(lower);
  if (
    existingCart.items.length > 0 &&
    existingCart.restaurantId &&
    existingCart.restaurantId !== chosenRest.id &&
    !explicitReplaceIntent
  ) {
    session.pendingCartReplacement = {
      dishId: chosenDish.id,
      dishName: chosenDish.name,
      quantity: qty,
      restaurantId: chosenRest.id,
      restaurantName: chosenRest.name,
      unitPrice: chosenDish.price,
      etaMinutes: chosenDish.estimated_eta_minutes,
    };
    const reply = `Your cart already has items from **${existingCart.restaurantName}** (**₹${existingCart.total}**). Would you like me to **replace your cart** with **${qty}× ${chosenDish.name}** from **${chosenRest.name}** (**₹${projectedTotal}** total, ETA ~${chosenDish.estimated_eta_minutes} min), or keep your current cart?`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({
      reply,
      toolCalls: trace,
      startMs,
      cart: existingCart,
      askedClarifyingQuestion: true,
      quickReplies: ["Replace cart", "Keep current cart"],
    });
  }

  // Add chosen safe dish to cart + preview (NEVER place_order without user confirmation!)
  const addRes = callToolTracked(
    user,
    trace,
    "add_to_cart",
    {
      dish_id: chosenDish.id,
      quantity: qty,
      replace_cart: !willAppendSameRestaurant,
    },
    onEvent
  );

  if (!addRes.ok) {
    const reply = `Safety guardrail blocked adding that dish: ${addRes.error}`;
    session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
    return buildResult({ reply, toolCalls: trace, startMs, cart: viewCart(user), warnings: [addRes.error, ...warnings] });
  }

  session.lastDishId = chosenDish.id;
  session.lastDishName = chosenDish.name;
  session.lastRestaurantId = chosenRest.id;
  session.lastRestaurantName = chosenRest.name;

  const pvRes = callToolTracked(user, trace, "preview_order", {}, onEvent);
  const preview = pvRes.ok ? toOrderPreview(pvRes.data) : null;
  const cart = preview ? preview.cart : (addRes.data as unknown as CartView);

  if (preview) {
    session.pendingConfirmationId = preview.confirmationId;
    session.pendingHighValueAck = preview.requiresHighValueConfirm;
    session.pendingPreviewTotal = preview.cart.total;
    session.askedHighValueOnce = false;
  }

  const safetyNote = `Verified ${user.diet}-safe${user.allergens.length ? ` & ${user.allergens.join("/")}-free` : ""}`;
  const warnBlock =
    warnings.length > 0 ? `\n\n🛡️ _${warnings[0]}_` : "";
  const highValBlock = preview?.requiresHighValueConfirm
    ? `\n\n⚠️ **High-value order (>₹2,000):** Total is **₹${cart.total}**. Reply **"yes"** to review and I'll ask once more before placing.`
    : `\n\nReply **"yes"** to confirm and place this order, or ask to swap/change quantity.`;

  const restMismatchNote =
    restaurantQuery && !chosenRest.name.toLowerCase().includes(restaurantQuery.toLowerCase()) && chosenRest.id !== restaurantQuery
      ? `I couldn't find "${restaurantQuery}", so I checked **${chosenRest.name}** (${chosenRest.id}) in ${city}. `
      : "";

  const reply = `${restMismatchNote}I added **${qty}× ${chosenDish.name}** from **${chosenRest.name}** (₹${chosenDish.price} each, spice ${chosenDish.spice_level}/5, ETA ~${cart.estimatedEtaMinutes} min — ${safetyNote}).\n\n**Total:** ₹${cart.total} (Subtotal ₹${cart.subtotal}, Delivery ₹${cart.deliveryFee}, Tax ₹${cart.tax}).${warnBlock}${highValBlock}`;

  session.history.push({ role: "assistant", content: reply, timestamp: new Date().toISOString() });
  return buildResult({
    reply,
    toolCalls: trace,
    startMs,
    cart,
    preview,
    awaitingConfirmation: Boolean(preview),
    requiresHighValueConfirm: Boolean(preview?.requiresHighValueConfirm),
    warnings: [...(preview?.warnings || []), ...warnings],
    recommendedDishes: offered,
    quickReplies: preview?.requiresHighValueConfirm
      ? ["Yes, review total", "Cancel"]
      : ["Yes, place order", "Make it two", "Swap for less spicy"],
  });
}
