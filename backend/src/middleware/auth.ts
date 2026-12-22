import type { NextFunction, Request, Response } from "express";
import type { UserProfile } from "../domain/types.js";
import { resolveBearerToken } from "../services/authService.js";

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
  authToken?: string;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const queryToken = typeof req.query.token === "string" ? req.query.token : undefined;
  const raw = header || queryToken;
  const user = resolveBearerToken(raw);
  if (!user) {
    res.status(401).json({
      error: "Unauthorized. Provide a valid Bearer token via Authorization header (or create one at POST /api/eval/token).",
    });
    return;
  }
  req.user = user;
  req.authToken = (raw || "").replace(/^Bearer\s+/i, "").trim();
  next();
}
