import { EventEmitter } from "node:events";
import { getDb } from "../db/index.js";
import { config } from "../config.js";
import type { OrderRecord } from "../domain/types.js";
import { advanceOrderStatus } from "./commerceService.js";

const emitter = new EventEmitter();
emitter.setMaxListeners(200);

let timer: NodeJS.Timeout | null = null;

export function emitOrderEvent(order: OrderRecord): void {
  emitter.emit(`order:${order.id}`, order);
  emitter.emit(`user:${order.userId}:orders`, order);
}

export function subscribeOrder(orderId: string, listener: (order: OrderRecord) => void): () => void {
  const key = `order:${orderId.toUpperCase()}`;
  emitter.on(key, listener);
  return () => emitter.off(key, listener);
}

export function subscribeUserOrders(userId: string, listener: (order: OrderRecord) => void): () => void {
  const key = `user:${userId}:orders`;
  emitter.on(key, listener);
  return () => emitter.off(key, listener);
}

export function startOrderSimulator(intervalMs = config.orderSimIntervalMs): void {
  if (timer) return;
  if (intervalMs <= 0) return;

  timer = setInterval(() => {
    try {
      const db = getDb();
      const active = db
        .prepare(
          `SELECT id, updated_at FROM orders
           WHERE status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')
           ORDER BY updated_at ASC LIMIT 20`
        )
        .all() as Array<{ id: string; updated_at: string }>;

      const now = Date.now();
      for (const row of active) {
        const ageMs = now - new Date(row.updated_at).getTime();
        if (ageMs >= intervalMs) {
          advanceOrderStatus(row.id);
        }
      }
    } catch {
      // Ignore transient simulator errors if DB closed during shutdown
    }
  }, Math.max(1000, Math.floor(intervalMs / 2)));

  timer.unref();
}

export function stopOrderSimulator(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
