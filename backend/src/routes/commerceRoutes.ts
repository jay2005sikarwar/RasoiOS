import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import {
  addToCart,
  cancelOrder,
  clearCart,
  CommerceError,
  getMenu,
  getUserFavorites,
  listUserOrders,
  placeOrder,
  postOrderUpdate,
  previewOrder,
  searchRestaurants,
  setCartItemQuantity,
  trackOrder,
  verifyOrderDelivery,
  viewCart,
} from "../services/commerceService.js";
import {
  computeRiderTelemetry,
  subscribeOrder,
  subscribeOrderTelemetry,
  subscribeUserOrders,
} from "../services/orderSimulator.js";
import { CITIES } from "../domain/types.js";

export const commerceRouter = Router();

function handleError(res: import("express").Response, err: unknown): void {
  if (err instanceof CommerceError) {
    res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
    return;
  }
  const e = err as Error;
  res.status(500).json({ error: e.message || "Internal server error" });
}

commerceRouter.get("/meta", (_req, res) => {
  res.json({
    cities: CITIES,
    cuisines: ["South Indian", "North Indian", "Biryani", "Chinese", "Street Food", "Healthy", "Seafood", "Desserts"],
    allergens: ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"],
    diets: ["veg", "jain", "eggetarian", "nonveg"],
  });
});

// Restaurants & Menus
commerceRouter.get("/restaurants", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const q = req.query;
    const result = searchRestaurants(req.user!, {
      city: typeof q.city === "string" ? q.city : undefined,
      cuisine: typeof q.cuisine === "string" ? q.cuisine : undefined,
      query: typeof q.query === "string" ? q.query : undefined,
      vegOnly: q.veg_only === "true" || q.vegOnly === "true",
      jainOnly: q.jain_only === "true" || q.jainOnly === "true",
      maxPrice: q.max_price ? Number(q.max_price) : undefined,
      minRating: q.min_rating ? Number(q.min_rating) : undefined,
      maxEtaMinutes: q.max_eta ? Number(q.max_eta) : undefined,
      minSpiceLevel: q.min_spice ? Number(q.min_spice) : undefined,
      maxSpiceLevel: q.max_spice ? Number(q.max_spice) : undefined,
      openOnly: q.open_only === "true",
      limit: q.limit ? Number(q.limit) : 20,
    });
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.get("/restaurants/:id/menu", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const q = req.query;
    const menu = getMenu(req.user!, req.params.id, {
      includeUnsafe: q.include_unsafe !== "false",
      maxPrice: q.max_price ? Number(q.max_price) : undefined,
      minSpiceLevel: q.min_spice ? Number(q.min_spice) : undefined,
      maxSpiceLevel: q.max_spice ? Number(q.max_spice) : undefined,
      search: typeof q.search === "string" ? q.search : undefined,
    });
    res.json(menu);
  } catch (err) {
    handleError(res, err);
  }
});

// Cart
commerceRouter.get("/cart", requireAuth, (req: AuthenticatedRequest, res) => {
  res.json(viewCart(req.user!));
});

const addCartSchema = z.object({
  dishId: z.string().min(1),
  quantity: z.number().int().min(1).max(50).optional().default(1),
  replaceCart: z.boolean().optional().default(false),
});

commerceRouter.post("/cart/items", requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = addCartSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid cart payload", issues: parsed.error.issues });
    return;
  }
  try {
    const cart = addToCart(req.user!, parsed.data.dishId, parsed.data.quantity, {
      replaceCart: parsed.data.replaceCart,
    });
    res.json(cart);
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.put("/cart/items/:dishId", requireAuth, (req: AuthenticatedRequest, res) => {
  const qty = Number(req.body?.quantity);
  if (!Number.isInteger(qty) || qty < 0 || qty > 50) {
    res.status(400).json({ error: "quantity must be an integer between 0 and 50." });
    return;
  }
  try {
    res.json(setCartItemQuantity(req.user!, req.params.dishId, qty));
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.delete("/cart", requireAuth, (req: AuthenticatedRequest, res) => {
  res.json(clearCart(req.user!));
});

// Orders
commerceRouter.post("/orders/preview", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    res.json(previewOrder(req.user!));
  } catch (err) {
    handleError(res, err);
  }
});

const placeOrderSchema = z.object({
  confirmationId: z.string().min(1),
  highValueConfirmed: z.boolean().optional().default(false),
});

commerceRouter.post("/orders", requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = placeOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid order payload", issues: parsed.error.issues });
    return;
  }
  try {
    const order = placeOrder(req.user!, parsed.data.confirmationId, {
      highValueConfirmed: parsed.data.highValueConfirmed,
    });
    res.status(201).json(order);
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.get("/orders", requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({
    orders: listUserOrders(req.user!, 20),
    favorites: getUserFavorites(req.user!, 5),
  });
});

// Live SSE stream for all of a user's order updates (G3)
commerceRouter.get("/orders/stream", requireAuth, (req: AuthenticatedRequest, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const unsub = subscribeUserOrders(req.user!.id, (order) => {
    res.write(`event: order_update\ndata: ${JSON.stringify(order)}\n\n`);
  });

  const keepAlive = setInterval(() => {
    res.write(`: ping\n\n`);
  }, 15000);

  req.on("close", () => {
    clearInterval(keepAlive);
    unsub();
  });
});

commerceRouter.get("/orders/:id", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    res.json(trackOrder(req.user!, req.params.id));
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.get("/orders/:id/live", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const order = trackOrder(req.user!, req.params.id);
    const telemetry = computeRiderTelemetry(order);
    res.json({ order, telemetry });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.post("/orders/:id/events", requireAuth, (req: AuthenticatedRequest, res) => {
  const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 240) : "";
  const advance = Boolean(req.body?.advance);
  if (!note && !advance) {
    res.status(400).json({ error: "Provide a status note or set advance: true." });
    return;
  }
  try {
    const order = postOrderUpdate(req.user!, req.params.id, note, advance);
    const telemetry = computeRiderTelemetry(order);
    res.json({ order, telemetry });
  } catch (err) {
    handleError(res, err);
  }
});

// Live SSE stream for a single order (G3: pushes real-time order updates + rider GPS telemetry)
commerceRouter.get("/orders/:id/stream", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const initial = trackOrder(req.user!, req.params.id);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    res.write(`event: order_update\ndata: ${JSON.stringify(initial)}\n\n`);
    res.write(`event: rider_telemetry\ndata: ${JSON.stringify(computeRiderTelemetry(initial))}\n\n`);

    const unsub = subscribeOrder(initial.id, (order) => {
      res.write(`event: order_update\ndata: ${JSON.stringify(order)}\n\n`);
      res.write(`event: rider_telemetry\ndata: ${JSON.stringify(computeRiderTelemetry(order))}\n\n`);
      if (order.status === "DELIVERED" || order.status === "CANCELLED") {
        setTimeout(() => res.end(), 250);
      }
    });

    const unsubTel = subscribeOrderTelemetry(initial.id, (telemetry) => {
      res.write(`event: rider_telemetry\ndata: ${JSON.stringify(telemetry)}\n\n`);
    });

    const keepAlive = setInterval(() => {
      res.write(`: ping\n\n`);
    }, 15000);

    req.on("close", () => {
      clearInterval(keepAlive);
      unsub();
      unsubTel();
    });
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.post("/orders/:id/cancel", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const reason = typeof req.body?.reason === "string" ? req.body.reason : "Cancelled by user";
    res.json(cancelOrder(req.user!, req.params.id, reason));
  } catch (err) {
    handleError(res, err);
  }
});

commerceRouter.post("/orders/:id/verify", requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const received = Boolean(req.body?.received);
    const feedback = typeof req.body?.feedback === "string" ? req.body.feedback.slice(0, 300) : undefined;
    const rating = typeof req.body?.rating === "number" ? Math.round(req.body.rating) : undefined;
    res.json(verifyOrderDelivery(req.user!, req.params.id, received, feedback, rating));
  } catch (err) {
    handleError(res, err);
  }
});
