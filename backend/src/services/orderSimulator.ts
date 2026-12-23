import { EventEmitter } from "node:events";
import { getDb } from "../db/index.js";
import { config } from "../config.js";
import type { OrderRecord, OrderStatus } from "../domain/types.js";
import { addOrderMilestone, advanceOrderStatus } from "./commerceService.js";

const emitter = new EventEmitter();
emitter.setMaxListeners(200);

let timer: NodeJS.Timeout | null = null;

/** Realistic per-stage durations in ms (~3 min total live journey instead of 32s rush). */
const STAGE_DURATIONS_MS: Record<Exclude<OrderStatus, "DELIVERED" | "CANCELLED">, number> = {
  PLACED: 18_000,           // 18s: kitchen reviews & accepts order
  ACCEPTED: 25_000,         // 25s: rider assigned & kitchen warms up
  PREPARING: 60_000,        // 60s: cooking, rider arrives at restaurant, packing & sealing
  OUT_FOR_DELIVERY: 75_000, // 75s: live rider travel with distance updates down to gate arrival
};

export interface RiderTelemetry {
  orderId: string;
  status: OrderStatus;
  riderState:
    | "WAITING_CONFIRMATION"
    | "RIDER_ASSIGNED"
    | "AT_RESTAURANT"
    | "PACKING"
    | "ON_THE_WAY"
    | "NEAR_GATE"
    | "DELIVERED"
    | "CANCELLED";
  headline: string;
  progress: number;     // 0.0 -> 1.0 along full delivery route
  distanceKm: number;   // remaining distance in km
  etaMinutes: number;   // live ETA in minutes
  lat: number;          // interpolated GPS latitude
  lng: number;          // interpolated GPS longitude
  stageProgress: number; // 0.0 -> 1.0 within current stage
  stageRemainingSec: number;
  updatedAt: string;
}

function getStageDurationMs(status: OrderStatus): number {
  const scale = Number.isFinite(config.orderSimStageScale) && config.orderSimStageScale > 0 ? config.orderSimStageScale : 1;
  if (status === "DELIVERED" || status === "CANCELLED") return 0;
  return Math.max(4_000, Math.round(STAGE_DURATIONS_MS[status] * scale));
}

/**
 * Computes real-time rider GPS coordinates, remaining distance, ETA, and status headline
 * directly from the order's stage elapsed time and restaurant/user coordinates in SQLite.
 */
export function computeRiderTelemetry(order: OrderRecord): RiderTelemetry {
  const db = getDb();
  const coords = db
    .prepare(
      `SELECT r.lat as r_lat, r.lng as r_lng, u.lat as u_lat, u.lng as u_lng
       FROM orders o
       JOIN restaurants r ON r.id = o.restaurant_id
       JOIN users u ON u.id = o.user_id
       WHERE o.id = ?`
    )
    .get(order.id) as { r_lat: number; r_lng: number; u_lat: number; u_lng: number } | undefined;

  const rLat = coords?.r_lat ?? 12.9716;
  const rLng = coords?.r_lng ?? 77.5946;
  const uLat = coords?.u_lat ?? 12.982;
  const uLng = coords?.u_lng ?? 77.608;
  const partner = order.deliveryPartner || "Delivery Partner";

  const now = Date.now();
  const stageStart = new Date(order.updatedAt).getTime();
  const elapsedMs = Math.max(0, now - stageStart);
  const stageMs = getStageDurationMs(order.status);
  const stageProgress = stageMs > 0 ? Math.min(1, elapsedMs / stageMs) : 1;
  const stageRemainingSec = stageMs > 0 ? Math.max(0, Math.round((stageMs - elapsedMs) / 1000)) : 0;

  // Estimate realistic urban route distance (minimum 1.8 km, capped 6.5 km)
  const rawKm = Math.hypot((uLat - rLat) * 111, (uLng - rLng) * 111 * Math.cos((rLat * Math.PI) / 180));
  const totalKm = Math.max(1.8, Math.min(6.5, Number(rawKm.toFixed(1)) || 3.4));

  let progress = 0;
  let riderState: RiderTelemetry["riderState"] = "WAITING_CONFIRMATION";
  let headline = `Waiting for ${order.restaurantName} to confirm your order`;

  if (order.status === "PLACED") {
    progress = 0.0;
    riderState = "WAITING_CONFIRMATION";
    headline = `Sent to ${order.restaurantName} — awaiting kitchen confirmation`;
  } else if (order.status === "ACCEPTED") {
    progress = 0.06;
    riderState = "RIDER_ASSIGNED";
    headline = `${order.restaurantName} accepted · ${partner} assigned`;
  } else if (order.status === "PREPARING") {
    if (stageProgress < 0.45) {
      progress = 0.1 + stageProgress * 0.15;
      riderState = "RIDER_ASSIGNED";
      headline = `Chef is preparing your meal fresh at ${order.restaurantName}`;
    } else if (stageProgress < 0.78) {
      progress = 0.18 + (stageProgress - 0.45) * 0.2;
      riderState = "AT_RESTAURANT";
      headline = `${partner} arrived at ${order.restaurantName} for pickup`;
    } else {
      progress = 0.25 + (stageProgress - 0.78) * 0.2;
      riderState = "PACKING";
      headline = `Your order is packed & sealed — handover in progress`;
    }
  } else if (order.status === "OUT_FOR_DELIVERY") {
    progress = 0.30 + stageProgress * 0.68;
    if (stageProgress >= 0.8) {
      riderState = "NEAR_GATE";
      headline = `${partner} is arriving near your gate · Share PIN ${order.deliveryOtp}`;
    } else {
      riderState = "ON_THE_WAY";
      const left = Math.max(0.2, Number(((1 - progress) * totalKm).toFixed(1)));
      headline = `${partner} is on the way · ${left} km away`;
    }
  } else if (order.status === "DELIVERED") {
    progress = 1.0;
    riderState = "DELIVERED";
    headline = `Delivered safely by ${partner}`;
  } else if (order.status === "CANCELLED") {
    progress = 0.0;
    riderState = "CANCELLED";
    headline = "Order cancelled";
  }

  // Only interpolate rider position once moving from restaurant toward drop-off
  const routeFactor = order.status === "OUT_FOR_DELIVERY" ? Math.min(1, stageProgress * 0.98) : order.status === "DELIVERED" ? 1 : 0;
  const lat = Number((rLat + (uLat - rLat) * routeFactor).toFixed(6));
  const lng = Number((rLng + (uLng - rLng) * routeFactor).toFixed(6));
  const distanceKm = order.status === "DELIVERED" ? 0 : Math.max(0, Number(((1 - routeFactor) * totalKm).toFixed(1)));

  const totalDemoSec =
    stageMs > 0
      ? stageRemainingSec +
        (order.status === "PLACED"
          ? getStageDurationMs("ACCEPTED") / 1000 + getStageDurationMs("PREPARING") / 1000 + getStageDurationMs("OUT_FOR_DELIVERY") / 1000
          : order.status === "ACCEPTED"
            ? getStageDurationMs("PREPARING") / 1000 + getStageDurationMs("OUT_FOR_DELIVERY") / 1000
            : order.status === "PREPARING"
              ? getStageDurationMs("OUT_FOR_DELIVERY") / 1000
              : 0)
      : 0;
  const etaMinutes =
    order.status === "DELIVERED" || order.status === "CANCELLED"
      ? 0
      : Math.max(1, Math.ceil(totalDemoSec / 60));

  return {
    orderId: order.id,
    status: order.status,
    riderState,
    headline,
    progress: Number(progress.toFixed(3)),
    distanceKm,
    etaMinutes,
    lat,
    lng,
    stageProgress: Number(stageProgress.toFixed(3)),
    stageRemainingSec,
    updatedAt: new Date().toISOString(),
  };
}

export function emitOrderEvent(order: OrderRecord): void {
  const telemetry = computeRiderTelemetry(order);
  emitter.emit(`order:${order.id}`, order);
  emitter.emit(`telemetry:${order.id}`, telemetry);
  emitter.emit(`user:${order.userId}:orders`, order);
}

export function emitTelemetry(orderId: string, telemetry: RiderTelemetry): void {
  emitter.emit(`telemetry:${orderId.toUpperCase()}`, telemetry);
}

export function subscribeOrder(orderId: string, listener: (order: OrderRecord) => void): () => void {
  const key = `order:${orderId.toUpperCase()}`;
  emitter.on(key, listener);
  return () => emitter.off(key, listener);
}

export function subscribeOrderTelemetry(orderId: string, listener: (telemetry: RiderTelemetry) => void): () => void {
  const key = `telemetry:${orderId.toUpperCase()}`;
  emitter.on(key, listener);
  return () => emitter.off(key, listener);
}

export function subscribeUserOrders(userId: string, listener: (order: OrderRecord) => void): () => void {
  const key = `user:${userId}:orders`;
  emitter.on(key, listener);
  return () => emitter.off(key, listener);
}

function maybeEmitMilestones(row: {
  id: string;
  status: OrderStatus;
  restaurant_name: string;
  delivery_partner: string;
  delivery_otp: string;
  stageProgress: number;
}): void {
  const partner = row.delivery_partner || "Delivery Partner";

  if (row.status === "PREPARING") {
    if (row.stageProgress >= 0.45) {
      addOrderMilestone(row.id, `Rider update: ${partner} arrived at ${row.restaurant_name} and is waiting for pickup.`);
    }
    if (row.stageProgress >= 0.78) {
      addOrderMilestone(row.id, `Packing update: Your order is freshly packed, sealed, and quality-checked.`);
    }
  } else if (row.status === "OUT_FOR_DELIVERY") {
    if (row.stageProgress >= 0.28) {
      addOrderMilestone(row.id, `Rider update: ${partner} crossed the main junction — about halfway to you.`);
    }
    if (row.stageProgress >= 0.62) {
      addOrderMilestone(row.id, `Rider update: ${partner} is entering your neighbourhood now.`);
    }
    if (row.stageProgress >= 0.82) {
      addOrderMilestone(row.id, `Rider arrived: ${partner} is near your gate. Share Delivery PIN ${row.delivery_otp}.`);
    }
  }
}

export function startOrderSimulator(intervalMs = config.orderSimIntervalMs): void {
  if (timer) return;
  if (intervalMs <= 0) return;

  // Poll every 2.5s so live rider GPS telemetry streams smoothly and milestones fire right on time
  timer = setInterval(() => {
    try {
      const db = getDb();
      const active = db
        .prepare(
          `SELECT id, user_id, restaurant_id, restaurant_name, status, delivery_partner, delivery_otp,
                  estimated_eta_minutes, updated_at, created_at
           FROM orders
           WHERE status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')
           ORDER BY updated_at ASC LIMIT 20`
        )
        .all() as Array<{
        id: string;
        user_id: string;
        restaurant_id: string;
        restaurant_name: string;
        status: OrderStatus;
        delivery_partner: string;
        delivery_otp: string;
        estimated_eta_minutes: number;
        updated_at: string;
        created_at: string;
      }>;

      const now = Date.now();
      for (const row of active) {
        const durationMs = getStageDurationMs(row.status);
        const ageMs = now - new Date(row.updated_at).getTime();
        const stageProgress = durationMs > 0 ? Math.min(1, ageMs / durationMs) : 1;

        if (ageMs >= durationMs) {
          advanceOrderStatus(row.id);
        } else {
          maybeEmitMilestones({
            id: row.id,
            status: row.status,
            restaurant_name: row.restaurant_name,
            delivery_partner: row.delivery_partner,
            delivery_otp: row.delivery_otp,
            stageProgress,
          });
          // Broadcast live rider GPS telemetry to any open Live Tracking modal
          if (emitter.listenerCount(`telemetry:${row.id}`) > 0) {
            emitTelemetry(
              row.id,
              computeRiderTelemetry({
                id: row.id,
                userId: row.user_id,
                restaurantId: row.restaurant_id,
                restaurantName: row.restaurant_name,
                status: row.status,
                deliveryPartner: row.delivery_partner,
                deliveryOtp: row.delivery_otp,
                estimatedEtaMinutes: row.estimated_eta_minutes,
                updatedAt: row.updated_at,
                createdAt: row.created_at,
              } as OrderRecord)
            );
          }
        }
      }
    } catch {
      // Ignore transient simulator errors if DB closed during shutdown
    }
  }, 2500);

  timer.unref();
}

export function stopOrderSimulator(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
