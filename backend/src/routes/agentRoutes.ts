import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { detectLlmProvider } from "../config.js";
import { getUserFavorites } from "../services/commerceService.js";
import { runGenieAgent } from "../agent/genieAgent.js";
import { resetAgentSession } from "../agent/sessionStore.js";

export const agentRouter = Router();

const chatSchema = z.object({
  message: z.string().min(1).max(2000),
});

agentRouter.get("/suggestions", requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const hour = new Date().getHours();
  const meal =
    hour >= 6 && hour < 11
      ? "Breakfast"
      : hour >= 11 && hour < 15
        ? "Lunch"
        : hour >= 15 && hour < 18
          ? "Evening Snacks"
          : hour >= 18 && hour < 23
            ? "Dinner"
            : "Late-Night Cravings";

  const favorites = getUserFavorites(user, 3);
  const prompts: string[] = [];

  if (favorites.length > 0) {
    prompts.push(`Order my usual (${favorites[0].dishName} from ${favorites[0].restaurantName})`);
  }
  if (user.diet === "jain") {
    prompts.push(`Light Jain ${meal.toLowerCase()} under ₹350`);
  } else if (user.diet === "veg") {
    prompts.push(`Something spicy under ₹300 that arrives in 30 minutes`);
  } else {
    prompts.push(`Chicken biryani for two`);
  }
  prompts.push(`Dessert under ₹150`);
  prompts.push(`Order 10 paneer biryanis for the office`);

  res.json({
    mealPeriod: meal,
    engine: detectLlmProvider(),
    favorites,
    prompts,
  });
});

agentRouter.post("/reset", requireAuth, (req: AuthenticatedRequest, res) => {
  resetAgentSession(req.user!.id);
  res.json({ ok: true });
});

/**
 * Streaming SSE chat endpoint (G1).
 * Emits: tool_start, tool_result, delta, done, error.
 */
agentRouter.post("/chat", requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please send a non-empty message." });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const result = await runGenieAgent(req.user!, parsed.data.message, (evt) => {
      send(evt.type, evt.data);
    });

    // Stream assistant text immediately with zero artificial lag
    const words = result.reply.split(/(\s+)/);
    for (let i = 0; i < words.length; i += 8) {
      send("delta", { text: words.slice(i, i + 8).join("") });
    }

    send("done", result);
    res.end();
  } catch (err) {
    send("error", { error: (err as Error).message || "Agent error" });
    res.end();
  }
});
