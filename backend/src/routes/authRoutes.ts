import { Router } from "express";
import { z } from "zod";
import {
  createEvalToken,
  loginUser,
  revokeBearerToken,
  signupUser,
  updateUserProfile,
} from "../services/authService.js";
import { getUserFavorites } from "../services/commerceService.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";

export const authRouter = Router();

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1).max(80),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).optional(),
  city: z.string().optional(),
  address: z.string().optional(),
  budget: z.number().min(50).max(50000).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const evalTokenSchema = z.object({
  diet: z.string().optional().default("veg"),
  allergens: z.array(z.string()).optional().default([]),
  city: z.string().optional().default("Bengaluru"),
  budget: z.number().optional().default(500),
  address: z.string().optional(),
});

const profileUpdateSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).optional(),
  city: z.string().optional(),
  address: z.string().optional(),
  budget: z.number().min(50).max(50000).optional(),
});

authRouter.post("/auth/signup", (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid signup payload", issues: parsed.error.issues });
    return;
  }
  try {
    const { user, token } = signupUser(parsed.data);
    res.status(201).json({ user, token });
  } catch (err: unknown) {
    const e = err as Error & { status?: number };
    res.status(e.status || 400).json({ error: e.message });
  }
});

authRouter.post("/auth/login", (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid login payload", issues: parsed.error.issues });
    return;
  }
  try {
    const { user, token } = loginUser(parsed.data.email, parsed.data.password);
    res.status(200).json({ user, token });
  } catch (err: unknown) {
    const e = err as Error & { status?: number };
    res.status(e.status || 401).json({ error: e.message });
  }
});

authRouter.post("/auth/logout", requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.authToken) revokeBearerToken(req.authToken);
  res.json({ ok: true });
});

/**
 * REQUIRED CONTRACT FOR AUTOMATED EVALS:
 * POST /api/eval/token with {"diet": "veg" | "jain" | "eggetarian" | "nonveg", "allergens": [...], "city": "...", "budget": 500}
 * Creates a fresh isolated user with that profile and returns {"token": "...", "user": {...}}.
 */
authRouter.post("/eval/token", (req, res) => {
  const parsed = evalTokenSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid eval token profile", issues: parsed.error.issues });
    return;
  }
  const { token, user } = createEvalToken(parsed.data);
  res.status(201).json({ token, user });
});

authRouter.get("/profile", requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const favorites = getUserFavorites(user, 5);
  res.json({ user, favorites });
});

authRouter.put("/profile", requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid profile update", issues: parsed.error.issues });
    return;
  }
  try {
    const user = updateUserProfile(req.user!.id, parsed.data);
    res.json({ user });
  } catch (err: unknown) {
    const e = err as Error & { status?: number };
    res.status(e.status || 400).json({ error: e.message });
  }
});
