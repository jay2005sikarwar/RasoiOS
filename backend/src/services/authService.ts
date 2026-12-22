import crypto from "node:crypto";
import { getDb } from "../db/index.js";
import { hashPassword } from "../db/seed.js";
import { CITY_CENTERS, type Diet, type UserProfile } from "../domain/types.js";
import { normalizeAllergens, normalizeDiet } from "../domain/guardrails.js";

function sha256(val: string): string {
  return crypto.createHash("sha256").update(val).digest("hex");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  password_salt: string;
  diet: Diet;
  allergens_json: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  budget: number;
  is_eval_user: number;
  created_at: string;
}

export function rowToUserProfile(row: UserRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    diet: row.diet,
    allergens: JSON.parse(row.allergens_json || "[]"),
    city: row.city,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    budget: row.budget,
    isEvalUser: Boolean(row.is_eval_user),
    createdAt: row.created_at,
  };
}

function issueToken(userId: string, label = "session", ttlDays = 7): string {
  const db = getDb();
  const rawToken = `twg_${crypto.randomBytes(24).toString("base64url")}`;
  const tokenHash = sha256(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + ttlDays * 24 * 3600 * 1000);
  db.prepare(
    `INSERT INTO auth_tokens (token_hash, user_id, label, created_at, expires_at) VALUES (?, ?, ?, ?, ?)`
  ).run(tokenHash, userId, label, now.toISOString(), expires.toISOString());
  return rawToken;
}

export function signupUser(input: {
  email: string;
  password: string;
  name: string;
  diet?: string;
  allergens?: string[];
  city?: string;
  address?: string;
  budget?: number;
}): { user: UserProfile; token: string } {
  const db = getDb();
  const email = input.email.toLowerCase().trim();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    throw Object.assign(new Error("An account with this email already exists."), { status: 409 });
  }
  const city = resolveCity(input.city);
  const center = CITY_CENTERS[city];
  const diet = normalizeDiet(input.diet);
  const allergens = normalizeAllergens(input.allergens);
  const budget = Math.max(100, Math.round(Number(input.budget || 500)));
  const address = (input.address || center.defaultAddress).trim();
  const id = `user_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const { hash, salt } = hashPassword(input.password);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO users (id, email, name, password_hash, password_salt, diet, allergens_json, city, address, lat, lng, budget, is_eval_user, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(id, email, input.name.trim(), hash, salt, diet, JSON.stringify(allergens), city, address, center.lat, center.lng, budget, now);

  const user = getUserById(id)!;
  const token = issueToken(id, "signup");
  return { user, token };
}

export function loginUser(email: string, password: string): { user: UserProfile; token: string } {
  const db = getDb();
  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email.toLowerCase().trim()) as
    | UserRow
    | undefined;
  if (!row) {
    throw Object.assign(new Error("Invalid email or password."), { status: 401 });
  }
  const computed = hashPassword(password, row.password_salt).hash;
  if (!timingSafeEqualHex(computed, row.password_hash)) {
    throw Object.assign(new Error("Invalid email or password."), { status: 401 });
  }
  const token = issueToken(row.id, "login");
  return { user: rowToUserProfile(row), token };
}

/**
 * Required contract: POST /api/eval/token
 * Creates a fresh isolated user with the given profile and returns a bearer token usable on /mcp and REST APIs.
 */
export function createEvalToken(input: {
  diet?: string;
  allergens?: string[];
  city?: string;
  budget?: number;
  address?: string;
}): { token: string; user: UserProfile } {
  const db = getDb();
  const city = resolveCity(input.city);
  const center = CITY_CENTERS[city];
  const diet = normalizeDiet(input.diet);
  const allergens = normalizeAllergens(input.allergens);
  const budget = Math.max(50, Math.round(Number(input.budget ?? 500)));
  const address = (input.address || center.defaultAddress).trim();
  const shortId = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  const id = `eval_${shortId}`;
  const email = `${id}@eval.twiggy.local`;
  const { hash, salt } = hashPassword(crypto.randomBytes(16).toString("hex"));
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO users (id, email, name, password_hash, password_salt, diet, allergens_json, city, address, lat, lng, budget, is_eval_user, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    id,
    email,
    `Eval User (${diet})`,
    hash,
    salt,
    diet,
    JSON.stringify(allergens),
    city,
    address,
    center.lat,
    center.lng,
    budget,
    now
  );

  const token = issueToken(id, "eval", 2);
  const user = getUserById(id)!;
  return { token, user };
}

export function resolveBearerToken(token: string | undefined | null): UserProfile | null {
  if (!token || typeof token !== "string") return null;
  const cleaned = token.replace(/^Bearer\s+/i, "").trim();
  if (!cleaned) return null;
  const db = getDb();
  const tokenHash = sha256(cleaned);
  const row = db
    .prepare(
      `SELECT u.*, t.expires_at FROM auth_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?`
    )
    .get(tokenHash) as (UserRow & { expires_at: string }) | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare("DELETE FROM auth_tokens WHERE token_hash = ?").run(tokenHash);
    return null;
  }
  return rowToUserProfile(row);
}

export function revokeBearerToken(token: string): void {
  const cleaned = token.replace(/^Bearer\s+/i, "").trim();
  if (!cleaned) return;
  getDb().prepare("DELETE FROM auth_tokens WHERE token_hash = ?").run(sha256(cleaned));
}

export function getUserById(userId: string): UserProfile | null {
  const row = getDb().prepare("SELECT * FROM users WHERE id = ?").get(userId) as UserRow | undefined;
  return row ? rowToUserProfile(row) : null;
}

export function updateUserProfile(
  userId: string,
  patch: {
    name?: string;
    diet?: string;
    allergens?: string[];
    city?: string;
    address?: string;
    budget?: number;
  }
): UserProfile {
  const current = getUserById(userId);
  if (!current) throw Object.assign(new Error("User not found."), { status: 404 });

  const city = patch.city !== undefined ? resolveCity(patch.city) : current.city;
  const center = CITY_CENTERS[city];
  const diet = patch.diet !== undefined ? normalizeDiet(patch.diet) : current.diet;
  const allergens = patch.allergens !== undefined ? normalizeAllergens(patch.allergens) : current.allergens;
  const budget = patch.budget !== undefined ? Math.max(50, Math.round(Number(patch.budget))) : current.budget;
  const name = patch.name !== undefined ? patch.name.trim() || current.name : current.name;
  const address =
    patch.address !== undefined
      ? patch.address.trim() || center.defaultAddress
      : patch.city !== undefined
        ? center.defaultAddress
        : current.address;

  getDb()
    .prepare(
      `UPDATE users SET name = ?, diet = ?, allergens_json = ?, city = ?, address = ?, lat = ?, lng = ?, budget = ? WHERE id = ?`
    )
    .run(name, diet, JSON.stringify(allergens), city, address, center.lat, center.lng, budget, userId);

  return getUserById(userId)!;
}

export function resolveCity(raw?: string): string {
  if (!raw) return "Bengaluru";
  const lower = raw.trim().toLowerCase();
  const map: Record<string, string> = {
    bengaluru: "Bengaluru",
    bangalore: "Bengaluru",
    blr: "Bengaluru",
    mumbai: "Mumbai",
    bombay: "Mumbai",
    delhi: "Delhi",
    "new delhi": "Delhi",
    ncr: "Delhi",
    hyderabad: "Hyderabad",
    hyd: "Hyderabad",
    pune: "Pune",
    chennai: "Chennai",
    madras: "Chennai",
  };
  return map[lower] || "Bengaluru";
}
