import React, { useState } from "react";
import {
  AlertCircle,
  Bike,
  CheckCircle2,
  ChefHat,
  Clock,
  KeyRound,
  MapPin,
  Navigation,
  PackageCheck,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Star,
  X,
  XCircle,
} from "lucide-react";
import type { OrderRecord } from "../lib/types";
import { LiveTrackModal } from "./LiveTrackModal";

const STEPS = [
  { key: "PLACED", label: "Placed", icon: Clock },
  { key: "ACCEPTED", label: "Accepted", icon: CheckCircle2 },
  { key: "PREPARING", label: "Preparing", icon: ChefHat },
  { key: "OUT_FOR_DELIVERY", label: "On the way", icon: Bike },
  { key: "DELIVERED", label: "Delivered", icon: PackageCheck },
] as const;

function formatTime(iso?: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
}

export const OrderTimelineCard: React.FC<{
  order: OrderRecord;
  onCancel?: (orderId: string) => void;
  onVerify?: (orderId: string, received: boolean, feedback?: string, rating?: number) => Promise<void> | void;
  onReorder?: (order: OrderRecord) => void;
}> = ({ order, onCancel, onVerify, onReorder }) => {
  const [showReceipt, setShowReceipt] = useState(false);
  const [showLiveTrack, setShowLiveTrack] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [rating, setRating] = useState(5);
  const [verifyError, setVerifyError] = useState("");

  const isCancelled = order.status === "CANCELLED";
  const isDelivered = order.status === "DELIVERED";
  const activeIdx = Math.max(0, STEPS.findIndex((s) => s.key === order.status));
  const progressPct = isCancelled ? 0 : (activeIdx / (STEPS.length - 1)) * 100;
  const canCancel = order.status === "PLACED" || order.status === "ACCEPTED" || order.status === "PREPARING";
  const hasFeedback = Boolean(order.customerVerifiedAt);

  const handleVerify = async (received: boolean) => {
    if (!onVerify) return;
    setVerifying(true);
    setVerifyError("");
    try {
      await onVerify(
        order.id,
        received,
        received ? "Verified received in good condition" : "Reported missing or wrong item",
        received ? rating : undefined
      );
    } catch (err) {
      setVerifyError((err as Error).message || "Could not verify delivery. Please restart server if outdated.");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <>
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-zinc-900 truncate">{order.restaurantName}</span>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                  isCancelled
                    ? "bg-rose-50 text-rose-700 border border-rose-200"
                    : isDelivered
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-orange-50 text-orange-700 border border-orange-200"
                }`}
              >
                {isDelivered
                  ? "Delivered"
                  : isCancelled
                    ? "Cancelled"
                    : order.status.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Order #{order.id.replace("ORD-", "")} · ₹{order.total} ·{" "}
              {isDelivered && order.deliveredAt
                ? `Delivered at ${formatTime(order.deliveredAt)}`
                : `Est. ${order.estimatedEtaMinutes} min`}
            </p>
          </div>
          {canCancel && onCancel && (
            <button
              type="button"
              onClick={() => onCancel(order.id)}
              className="text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>

        {/* Clean Progress Bar */}
        {isCancelled ? (
          <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
            <XCircle className="w-4 h-4 shrink-0" />
            <span>This order was cancelled. No charge applied.</span>
          </div>
        ) : (
          <div className="space-y-2 pt-1">
            <div className="h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isDelivered ? "bg-emerald-500" : "bg-orange-500"
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px]">
              {STEPS.map((s, i) => {
                const done = i <= activeIdx;
                return (
                  <span key={s.key} className={done ? "text-zinc-900 font-semibold" : "text-zinc-400"}>
                    {s.label}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Courier & Delivery Verification PIN + Latest Live Restaurant/Rider News */}
        {!isCancelled && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF9F7] border border-zinc-100 px-3 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Bike className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                <span className="text-zinc-600 truncate">
                  Partner: <strong className="text-zinc-900 font-medium">{order.deliveryPartner || "Ravi Kumar"}</strong>
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0 bg-white border border-zinc-200 rounded-lg px-2 py-0.5">
                <KeyRound className="w-3 h-3 text-zinc-400" />
                <span className="text-[11px] font-semibold text-zinc-800">PIN {order.deliveryOtp || "----"}</span>
              </div>
            </div>
            {!isDelivered && order.events && order.events.length > 0 && (
              <p className="text-[11px] text-zinc-600 px-1 flex items-start gap-1.5 leading-snug">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0 animate-subtle-pulse" />
                <span>{order.events[order.events.length - 1].note}</span>
              </p>
            )}
          </div>
        )}

        {/* Delivery Verification Section */}
        {isDelivered && (
          <div className="border-t border-zinc-100 pt-2.5 space-y-2">
            {order.customerVerified ? (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                <span className="inline-flex items-center gap-1.5 font-medium truncate">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  Verified by you
                </span>
                <span className="text-[11px] text-emerald-700 shrink-0">{formatTime(order.customerVerifiedAt)}</span>
              </div>
            ) : hasFeedback ? (
              <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Issue flagged ({formatTime(order.customerVerifiedAt)}). Support will review.</span>
              </div>
            ) : (
              onVerify && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-zinc-600">Did your order arrive safely?</p>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRating(n)}
                          className="p-0.5 cursor-pointer"
                          title={`Rate ${n} star`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              n <= rating ? "fill-amber-400 text-amber-400" : "text-zinc-300"
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={verifying}
                      onClick={() => void handleVerify(true)}
                      className="py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {verifying ? "Saving..." : "Yes, received"}
                    </button>
                    <button
                      type="button"
                      disabled={verifying}
                      onClick={() => void handleVerify(false)}
                      className="py-1.5 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-zinc-700 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Report issue
                    </button>
                  </div>
                  {verifyError && (
                    <p className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                      {verifyError}
                    </p>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {/* Footer Actions: Live Track + Receipt + Reorder */}
        <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
          <span className="text-[11px] text-zinc-400 truncate max-w-[140px]">
            {order.items.map((i) => `${i.quantity}× ${i.dishName}`).join(", ")}
          </span>
          <div className="flex items-center gap-2.5 shrink-0">
            {!isCancelled && (
              <button
                type="button"
                onClick={() => setShowLiveTrack(true)}
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                  isDelivered
                    ? "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                    : "border-[#E23744]/30 bg-rose-50 text-[#E23744] hover:bg-[#E23744] hover:text-white"
                }`}
              >
                <Navigation className="w-3 h-3" />
                Track Live
              </button>
            )}
            {(isDelivered || isCancelled) && onReorder && (
              <button
                type="button"
                onClick={() => onReorder(order)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-600 hover:text-zinc-900 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reorder
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowReceipt(true)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600 hover:text-orange-700 cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5" />
              Receipt
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Live Delivery Agent Tracker Modal */}
      {showLiveTrack && (
        <LiveTrackModal
          order={order}
          onClose={() => setShowLiveTrack(false)}
          onCancel={onCancel}
        />
      )}

      {/* Digital Receipt Modal */}
      {showReceipt && (
        <div className="fixed inset-0 z-50 bg-zinc-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-zinc-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-zinc-900 text-sm">Order Receipt &amp; Proof of Delivery</h3>
                <p className="text-xs text-zinc-500">Order #{order.id.replace("ORD-", "")} · {order.restaurantName}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowReceipt(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
              <div className="rounded-xl bg-[#FAF9F7] border border-zinc-200/80 p-3 space-y-1.5">
                <div className="flex items-start gap-2 text-zinc-700">
                  <MapPin className="w-3.5 h-3.5 text-orange-600 mt-0.5 shrink-0" />
                  <span>{order.deliveryAddress}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-zinc-500 pl-5">
                  <span>Partner: {order.deliveryPartner || "Ravi Kumar"}</span>
                  <span className="font-semibold text-zinc-800">PIN: {order.deliveryOtp || "----"}</span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Items Ordered</p>
                {order.items.map((item) => (
                  <div key={item.dishId} className="flex justify-between text-zinc-800">
                    <span>{item.quantity}× {item.dishName}</span>
                    <span className="font-medium">₹{item.lineTotal}</span>
                  </div>
                ))}
                <div className="border-t border-zinc-100 pt-2 space-y-1 text-zinc-500">
                  <div className="flex justify-between"><span>Subtotal</span><span>₹{order.subtotal}</span></div>
                  <div className="flex justify-between"><span>Delivery fee</span><span>{order.deliveryFee === 0 ? "FREE" : `₹${order.deliveryFee}`}</span></div>
                  <div className="flex justify-between"><span>GST (5%)</span><span>₹{order.tax}</span></div>
                  <div className="flex justify-between font-bold text-zinc-900 text-sm pt-1 border-t border-zinc-100">
                    <span>Total Paid</span>
                    <span>₹{order.total}</span>
                  </div>
                </div>
              </div>

              {order.customerFeedback && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-800">
                  <strong>Customer Note:</strong> {order.customerFeedback}
                </div>
              )}

              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Delivery Timeline</p>
                <div className="space-y-2 border-l-2 border-zinc-100 pl-3 ml-1">
                  {order.events.map((ev, idx) => (
                    <div key={idx} className="relative">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 absolute -left-[17px] top-1" />
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-zinc-800">
                          {ev.status.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}
                        </span>
                        <span className="text-[11px] text-zinc-400">{formatTime(ev.timestamp)}</span>
                      </div>
                      <p className="text-[11px] text-zinc-500">{ev.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
