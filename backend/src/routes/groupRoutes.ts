import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import {
  checkAllergenCompliance,
  checkDietCompliance,
  normalizeAllergens,
} from "../domain/guardrails.js";
import type { Diet, VegType } from "../domain/types.js";
import { previewOrder, viewCart } from "../services/commerceService.js";

export const groupRouter = Router();

const createGroupSchema = z.object({
  restaurantId: z.string().min(1),
});

const addGroupItemSchema = z.object({
  participantName: z.string().min(1).max(60),
  participantDiet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional().default("nonveg"),
  participantAllergens: z.array(z.string()).optional().default([]),
  dishId: z.string().min(1),
  quantity: z.number().int().min(1).max(20).optional().default(1),
});

function buildGroupPayload(code: string) {
  const db = getDb();
  const group = db
    .prepare(
      `SELECT g.code, g.host_user_id, g.host_name, g.restaurant_id, g.restaurant_name, g.status, g.created_at,
              r.city, r.cuisine, r.is_open, r.rating
       FROM group_orders g
       JOIN restaurants r ON r.id = g.restaurant_id
       WHERE g.code = ?`
    )
    .get(code.toUpperCase()) as
    | {
        code: string;
        host_user_id: string;
        host_name: string;
        restaurant_id: string;
        restaurant_name: string;
        status: string;
        created_at: string;
        city: string;
        cuisine: string;
        is_open: number;
        rating: number;
      }
    | undefined;

  if (!group) return null;

  const items = db
    .prepare(
      `SELECT id, participant_name, participant_diet, dish_id, dish_name, veg_type, unit_price, quantity, added_at
       FROM group_order_items
       WHERE group_code = ?
       ORDER BY added_at ASC`
    )
    .all(group.code) as Array<{
    id: number;
    participant_name: string;
    participant_diet: string;
    dish_id: string;
    dish_name: string;
    veg_type: string;
    unit_price: number;
    quantity: number;
    added_at: string;
  }>;

  const menu = db
    .prepare(
      `SELECT id, name, veg_type, jain_friendly, spice_level, allergens_json, price, prep_minutes, rating
       FROM dishes
       WHERE restaurant_id = ?
       ORDER BY rating DESC`
    )
    .all(group.restaurant_id) as Array<{
    id: string;
    name: string;
    veg_type: VegType;
    jain_friendly: number;
    spice_level: number;
    allergens_json: string;
    price: number;
    prep_minutes: number;
    rating: number;
  }>;

  const subtotal = items.reduce((sum, it) => sum + it.unit_price * it.quantity, 0);
  const participants = Array.from(new Set(items.map((it) => it.participant_name)));

  return {
    code: group.code,
    hostUserId: group.host_user_id,
    hostName: group.host_name,
    restaurantId: group.restaurant_id,
    restaurantName: group.restaurant_name,
    city: group.city,
    cuisine: group.cuisine,
    rating: group.rating,
    isOpen: Boolean(group.is_open),
    status: group.status,
    createdAt: group.created_at,
    subtotal,
    itemCount: items.reduce((s, it) => s + it.quantity, 0),
    participants,
    items: items.map((it) => ({
      id: it.id,
      participantName: it.participant_name,
      participantDiet: it.participant_diet,
      dishId: it.dish_id,
      dishName: it.dish_name,
      vegType: it.veg_type,
      unitPrice: it.unit_price,
      quantity: it.quantity,
      lineTotal: it.unit_price * it.quantity,
      addedAt: it.added_at,
    })),
    menu: menu.map((d) => ({
      id: d.id,
      name: d.name,
      veg_type: d.veg_type,
      jain_friendly: Boolean(d.jain_friendly),
      spice_level: d.spice_level,
      allergens: JSON.parse(d.allergens_json || "[]") as string[],
      price: d.price,
      prep_minutes: d.prep_minutes,
      rating: d.rating,
    })),
  };
}

/** Create a new shareable group order link. */
groupRouter.post("/groups", requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = createGroupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "restaurantId is required." });
    return;
  }
  const db = getDb();
  const rest = db
    .prepare("SELECT id, name, is_open FROM restaurants WHERE id = ?")
    .get(parsed.data.restaurantId) as { id: string; name: string; is_open: number } | undefined;

  if (!rest) {
    res.status(404).json({ error: "Restaurant not found." });
    return;
  }
  if (!rest.is_open) {
    res.status(409).json({ error: `"${rest.name}" is currently closed and cannot accept group orders.` });
    return;
  }

  const code = `GRP-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  db.prepare(
    `INSERT INTO group_orders (code, host_user_id, host_name, restaurant_id, restaurant_name, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'OPEN', ?)`
  ).run(code, req.user!.id, req.user!.name.split(" ")[0], rest.id, rest.name, new Date().toISOString());

  res.status(201).json(buildGroupPayload(code));
});

/** Public read of a shared group order by its link code. */
groupRouter.get("/groups/:code", (req, res) => {
  const payload = buildGroupPayload(req.params.code);
  if (!payload) {
    res.status(404).json({ error: "Group order not found." });
    return;
  }
  res.json(payload);
});

/** Public friend join — adds an item WITH deterministic diet & allergen guardrails per participant. */
groupRouter.post("/groups/:code/items", (req, res) => {
  const code = req.params.code.toUpperCase();
  const parsed = addGroupItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please provide your name, dishId, and quantity." });
    return;
  }
  const db = getDb();
  const group = db
    .prepare("SELECT code, restaurant_id, status FROM group_orders WHERE code = ?")
    .get(code) as { code: string; restaurant_id: string; status: string } | undefined;

  if (!group) {
    res.status(404).json({ error: "Group order not found." });
    return;
  }
  if (group.status !== "OPEN") {
    res.status(409).json({ error: "This group order has already been moved to checkout." });
    return;
  }

  const rest = db
    .prepare("SELECT is_open, name FROM restaurants WHERE id = ?")
    .get(group.restaurant_id) as { is_open: number; name: string } | undefined;
  if (!rest || !rest.is_open) {
    res.status(409).json({ error: "This restaurant is closed." });
    return;
  }

  const dish = db
    .prepare(
      `SELECT id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens_json, price, prep_minutes, rating
       FROM dishes WHERE id = ? AND restaurant_id = ?`
    )
    .get(parsed.data.dishId, group.restaurant_id) as
    | {
        id: string;
        restaurant_id: string;
        name: string;
        veg_type: VegType;
        jain_friendly: number;
        spice_level: number;
        allergens_json: string;
        price: number;
        prep_minutes: number;
        rating: number;
      }
    | undefined;

  if (!dish) {
    res.status(404).json({ error: "Dish not found on this restaurant's menu." });
    return;
  }

  const dishObj = {
    name: dish.name,
    vegType: dish.veg_type,
    jainFriendly: Boolean(dish.jain_friendly),
    allergens: JSON.parse(dish.allergens_json || "[]") as string[],
  };
  const dietCheck = checkDietCompliance(dishObj, parsed.data.participantDiet as Diet);
  const allergenCheck = checkAllergenCompliance(
    dishObj,
    normalizeAllergens(parsed.data.participantAllergens)
  );
  const reasons = [dietCheck.reason, allergenCheck.reason].filter(Boolean) as string[];

  if (!dietCheck.ok || !allergenCheck.ok) {
    res.status(422).json({
      error: `Blocked by safety guardrail: ${reasons.join(" ")}`,
      reasons,
    });
    return;
  }

  db.prepare(
    `INSERT INTO group_order_items (group_code, participant_name, participant_diet, dish_id, dish_name, veg_type, unit_price, quantity, added_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    code,
    parsed.data.participantName.trim(),
    parsed.data.participantDiet,
    dish.id,
    dish.name,
    dish.veg_type,
    dish.price,
    parsed.data.quantity,
    new Date().toISOString()
  );

  res.status(201).json(buildGroupPayload(code));
});

/** Remove an item from an open group order. */
groupRouter.delete("/groups/:code/items/:itemId", (req, res) => {
  const code = req.params.code.toUpperCase();
  const itemId = Number(req.params.itemId);
  const db = getDb();
  const group = db
    .prepare("SELECT status FROM group_orders WHERE code = ?")
    .get(code) as { status: string } | undefined;
  if (!group) {
    res.status(404).json({ error: "Group order not found." });
    return;
  }
  if (group.status !== "OPEN") {
    res.status(409).json({ error: "Group order is already locked." });
    return;
  }
  db.prepare("DELETE FROM group_order_items WHERE id = ? AND group_code = ?").run(itemId, code);
  res.json(buildGroupPayload(code));
});

/** Host merges all group items into their personal cart & runs preview_order (single-use confirmation_id). */
groupRouter.post("/groups/:code/checkout", requireAuth, (req: AuthenticatedRequest, res) => {
  const code = req.params.code.toUpperCase();
  const db = getDb();
  const group = db
    .prepare("SELECT code, host_user_id, restaurant_id, status FROM group_orders WHERE code = ?")
    .get(code) as { code: string; host_user_id: string; restaurant_id: string; status: string } | undefined;

  if (!group) {
    res.status(404).json({ error: "Group order not found." });
    return;
  }
  if (group.host_user_id !== req.user!.id) {
    res.status(403).json({ error: "Only the host who created this group link can move it to checkout." });
    return;
  }

  const items = db
    .prepare("SELECT dish_id, SUM(quantity) as qty FROM group_order_items WHERE group_code = ? GROUP BY dish_id")
    .all(code) as Array<{ dish_id: string; qty: number }>;

  if (items.length === 0) {
    res.status(400).json({ error: "Add at least one item before moving to checkout." });
    return;
  }

  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(req.user!.id);
    const ins = db.prepare(
      `INSERT INTO cart_items (user_id, dish_id, restaurant_id, quantity, updated_at) VALUES (?, ?, ?, ?, ?)`
    );
    for (const it of items) {
      ins.run(req.user!.id, it.dish_id, group.restaurant_id, it.qty, now);
    }
    db.prepare("UPDATE group_orders SET status = 'CHECKED_OUT' WHERE code = ?").run(code);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  const cart = viewCart(req.user!);
  let preview = null;
  try {
    preview = previewOrder(req.user!);
  } catch {
    preview = null;
  }

  res.json({ ok: true, group: buildGroupPayload(code), cart, preview });
});
