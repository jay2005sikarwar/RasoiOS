import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  BadgePercent,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
} from "lucide-react";
import type { CartView, OrderPreview, OrderRecord, UserProfile } from "../lib/types";
import { OrderTimelineCard } from "./OrderTimelineCard";

const FREE_DELIVERY_MIN = 499;

interface CouponDef {
  code: string;
  title: string;
  subtitle: string;
  minSubtotal: number;
  jainOnly?: boolean;
  compute: (subtotal: number, deliveryFee: number) => number;
}

const COUPONS: CouponDef[] = [
  {
    code: "SAVE20",
    title: "20% OFF up to ₹120",
    subtitle: "On orders above ₹349",
    minSubtotal: 349,
    compute: (subtotal) => Math.min(120, Math.round(subtotal * 0.2)),
  },
  {
    code: "RASOI50",
    title: "Flat ₹50 OFF",
    subtitle: "On orders above ₹199",
    minSubtotal: 199,
    compute: () => 50,
  },
  {
    code: "JAINFIRST",
    title: "₹40 OFF Jain Special",
    subtitle: "Exclusively for Jain profiles",
    minSubtotal: 149,
    jainOnly: true,
    compute: () => 40,
  },
  {
    code: "FREEDEL",
    title: "FREE Delivery",
    subtitle: "Save ₹25 delivery fee on any order",
    minSubtotal: 0,
    compute: (_s, deliveryFee) => deliveryFee,
  },
];

/** Authentic Indian FSSAI-style veg / egg / non-veg square indicator. */
const FoodMark: React.FC<{ type: "veg" | "egg" | "nonveg" }> = ({ type }) => {
  const border = type === "veg" ? "border-emerald-600" : type === "egg" ? "border-amber-600" : "border-rose-600";
  const dot = type === "veg" ? "bg-emerald-600" : type === "egg" ? "bg-amber-600" : "bg-rose-600";
  return (
    <span className={`w-3.5 h-3.5 rounded-[3px] border ${border} inline-flex items-center justify-center shrink-0`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
    </span>
  );
};

export const CartOrderPanel: React.FC<{
  user: UserProfile;
  cart: CartView | null;
  preview: OrderPreview | null;
  orders: OrderRecord[];
  onQtyChange: (dishId: string, qty: number) => void;
  onClearCart: () => void;
  onPreview: () => void;
  onConfirmPlace: (confirmationId: string, highValueConfirmed: boolean) => void;
  onCancelOrder: (orderId: string) => void;
  onVerifyOrder: (orderId: string, received: boolean, feedback?: string, rating?: number) => Promise<void> | void;
  onReorder: (order: OrderRecord) => void;
  busy?: boolean;
}> = ({
  user,
  cart,
  preview,
  orders,
  onQtyChange,
  onClearCart,
  onPreview,
  onConfirmPlace,
  onCancelOrder,
  onVerifyOrder,
  onReorder,
  busy,
}) => {
  const [tab, setTab] = useState<"cart" | "orders">("cart");
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [showOffers, setShowOffers] = useState(false);

  const hasItems = Boolean(cart && cart.items.length > 0);
  const activeOrders = orders.filter((o) => o.status !== "DELIVERED" && o.status !== "CANCELLED");

  const subtotal = cart?.subtotal || 0;
  const deliveryFee = cart?.deliveryFee || 0;
  const remainingForFreeDel = Math.max(0, FREE_DELIVERY_MIN - subtotal);
  const freeDelPct = Math.min(100, (subtotal / FREE_DELIVERY_MIN) * 100);

  const eligibleOffers = useMemo(() => {
    return COUPONS.map((c) => {
      const ok = (!c.jainOnly || user.diet === "jain") && subtotal >= c.minSubtotal;
      const savings = ok ? c.compute(subtotal, deliveryFee) : 0;
      return { ...c, ok, savings };
    }).sort((a, b) => b.savings - a.savings);
  }, [subtotal, deliveryFee, user.diet]);

  const bestOffer = eligibleOffers.find((o) => o.ok && o.savings > 0) || null;
  const activeCoupon = appliedCode ? eligibleOffers.find((o) => o.code === appliedCode && o.ok) || null : null;
  const discount = activeCoupon ? activeCoupon.savings : 0;
  const netPay = Math.max(0, (cart?.total || 0) - discount);
  const totalSavings = discount + (hasItems && deliveryFee === 0 ? 25 : 0);

  return (
    <aside className="flex flex-col h-full border-l border-zinc-200 bg-white">
      {/* Clean Tab Switcher */}
      <div className="px-4 pt-3 pb-0 border-b border-zinc-200 flex gap-5 shrink-0">
        <button
          type="button"
          onClick={() => setTab("cart")}
          className={`pb-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
            tab === "cart"
              ? "border-[#E23744] text-zinc-900"
              : "border-transparent text-zinc-500 hover:text-zinc-800"
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          Cart
          {hasItems && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-orange-100 text-orange-700">
              {cart!.itemCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab("orders")}
          className={`pb-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
            tab === "orders"
              ? "border-[#E23744] text-zinc-900"
              : "border-transparent text-zinc-500 hover:text-zinc-800"
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          Orders
          {activeOrders.length > 0 && (
            <span className="w-2 h-2 rounded-full bg-orange-500 animate-subtle-pulse" />
          )}
          {orders.length > 0 && activeOrders.length === 0 && (
            <span className="text-[10px] text-zinc-400 font-medium">{orders.length}</span>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-[#FAF9F7]">
        {tab === "cart" ? (
          <>
            {/* Diet Safety Chip */}
            <div className="rounded-xl bg-emerald-50 border border-emerald-200/70 px-3 py-2 flex items-center gap-2 text-xs text-emerald-800">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="leading-snug">
                <span className="font-semibold capitalize">{user.diet}</span> protection on
                {user.allergens.length > 0 && (
                  <span className="text-emerald-700"> · No {user.allergens.join(", ")}</span>
                )}
              </div>
            </div>

            {!hasItems ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white py-12 px-5 text-center space-y-2">
                <ShoppingBag className="w-8 h-8 text-zinc-300 mx-auto" />
                <p className="text-sm font-semibold text-zinc-700">Your cart is empty</p>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Tell RasoiOS what you’d like to eat and it will prepare a verified order for you.
                </p>
              </div>
            ) : (
              <>
                {/* Swiggy/Zomato-Style FREE Delivery Progress Bar */}
                <div className="rounded-xl border border-zinc-200 bg-white px-3 py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
                      <Truck className={`w-3.5 h-3.5 ${remainingForFreeDel === 0 ? "text-emerald-600" : "text-orange-600"}`} />
                      {remainingForFreeDel === 0
                        ? "FREE delivery unlocked!"
                        : `Add ₹${remainingForFreeDel} more for FREE delivery`}
                    </span>
                    <span className="text-[10px] font-semibold text-zinc-400">₹{subtotal}/₹{FREE_DELIVERY_MIN}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        remainingForFreeDel === 0 ? "bg-emerald-500" : "bg-orange-500"
                      }`}
                      style={{ width: `${freeDelPct}%` }}
                    />
                  </div>
                </div>

                {/* Cart Card */}
                <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3.5">
                  <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-zinc-100">
                    <div>
                      <p className="text-sm font-bold text-zinc-900">{cart!.restaurantName}</p>
                      <p className="text-[11px] text-zinc-500 flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3 text-orange-600" />
                        Est. delivery in ~{cart!.estimatedEtaMinutes} min
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCode(null);
                        onClearCart();
                      }}
                      title="Clear cart"
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-3">
                    {cart!.items.map((item) => (
                      <div key={item.dishId} className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex items-start gap-2">
                          <div className="mt-0.5">
                            <FoodMark type={item.vegType} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-zinc-900 truncate">{item.dishName}</p>
                            <p className="text-[11px] text-zinc-500">
                              ₹{item.unitPrice} {item.jainFriendly ? "· Jain" : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center rounded-lg border border-zinc-200 bg-[#FAF9F7]">
                            <button
                              type="button"
                              onClick={() => onQtyChange(item.dishId, item.quantity - 1)}
                              className="p-1 text-zinc-600 hover:text-zinc-900 cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-1.5 text-xs font-semibold text-zinc-900">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => onQtyChange(item.dishId, item.quantity + 1)}
                              className="p-1 text-zinc-600 hover:text-zinc-900 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <span className="text-xs font-semibold text-zinc-900 w-11 text-right">₹{item.lineTotal}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Swiggy/Zomato-Style Smart Coupon Selector */}
                  <div className="rounded-xl border border-dashed border-orange-300 bg-orange-50/50 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowOffers((v) => !v)}
                      className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold text-orange-800 truncate">
                        <BadgePercent className="w-4 h-4 text-orange-600 shrink-0" />
                        {activeCoupon
                          ? `${activeCoupon.code} applied (-₹${activeCoupon.savings})`
                          : bestOffer
                            ? `Save ₹${bestOffer.savings} with ${bestOffer.code}`
                            : "Apply coupon / offers"}
                      </span>
                      {showOffers ? (
                        <ChevronUp className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                      )}
                    </button>

                    {showOffers && (
                      <div className="border-t border-orange-200/70 bg-white p-2 space-y-1.5">
                        {eligibleOffers.map((o) => {
                          const isSelected = activeCoupon?.code === o.code;
                          const isBest = bestOffer?.code === o.code;
                          return (
                            <div
                              key={o.code}
                              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[11px] ${
                                isSelected
                                  ? "border-emerald-300 bg-emerald-50"
                                  : o.ok
                                    ? "border-zinc-200 bg-white"
                                    : "border-zinc-100 bg-zinc-50 opacity-60"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-zinc-900">{o.code}</span>
                                  {isBest && (
                                    <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-600 text-white">
                                      Best
                                    </span>
                                  )}
                                </div>
                                <p className="text-zinc-500 truncate">{o.title} · {o.subtitle}</p>
                              </div>
                              <button
                                type="button"
                                disabled={!o.ok}
                                onClick={() => {
                                  setAppliedCode(isSelected ? null : o.code);
                                  setShowOffers(false);
                                }}
                                className={`px-2 py-1 rounded-md text-[10px] font-bold shrink-0 ${
                                  isSelected
                                    ? "bg-emerald-600 text-white cursor-pointer"
                                    : o.ok
                                      ? "bg-orange-100 text-orange-700 hover:bg-orange-600 hover:text-white cursor-pointer"
                                      : "bg-zinc-200 text-zinc-400 cursor-not-allowed"
                                }`}
                              >
                                {isSelected ? (
                                  <span className="inline-flex items-center gap-0.5">
                                    <Check className="w-2.5 h-2.5" /> Applied
                                  </span>
                                ) : (
                                  "Apply"
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Celebratory Savings Banner */}
                  {totalSavings > 0 && (
                    <div className="rounded-lg bg-[#267E3E] text-white px-3 py-1.5 text-[11px] font-bold flex items-center justify-center gap-1.5">
                      <Tag className="w-3.5 h-3.5" />
                      You’re saving ₹{totalSavings} on this order!
                    </div>
                  )}

                  {/* Bill Details */}
                  <div className="border-t border-zinc-100 pt-3 space-y-1.5 text-xs">
                    <div className="flex justify-between text-zinc-500">
                      <span>Item total</span>
                      <span>₹{cart!.subtotal}</span>
                    </div>
                    <div className="flex justify-between text-zinc-500">
                      <span>Delivery fee</span>
                      <span>{cart!.deliveryFee === 0 ? <span className="text-emerald-600 font-medium">FREE</span> : `₹${cart!.deliveryFee}`}</span>
                    </div>
                    <div className="flex justify-between text-zinc-500">
                      <span>Taxes &amp; GST (5%)</span>
                      <span>₹{cart!.tax}</span>
                    </div>
                    {discount > 0 && (
                      <div className="flex justify-between text-emerald-700 font-medium">
                        <span>Coupon ({activeCoupon!.code})</span>
                        <span>-₹{discount}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-zinc-900 text-sm pt-2 border-t border-zinc-100">
                      <span>To Pay</span>
                      <span>₹{netPay}</span>
                    </div>
                  </div>

                  {cart!.exceedsHighValueLimit && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 flex items-start gap-2 text-[11px] text-amber-800">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                      <span>High-value order (above ₹2,000). Please double-check before confirming.</span>
                    </div>
                  )}
                  {!cart!.exceedsHighValueLimit && cart!.exceedsUserBudget && (
                    <div className="rounded-xl bg-amber-50/70 border border-amber-100 px-3 py-1.5 text-[11px] text-amber-700">
                      Above your default budget of ₹{user.budget}.
                    </div>
                  )}

                  {preview ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onConfirmPlace(preview.confirmationId, preview.requiresHighValueConfirm);
                        setAppliedCode(null);
                        setTab("orders");
                      }}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold text-white transition-colors shadow-sm disabled:opacity-50 cursor-pointer ${
                        preview.requiresHighValueConfirm
                          ? "bg-amber-600 hover:bg-amber-700"
                          : "bg-[#E23744] hover:bg-[#c82d39]"
                      }`}
                    >
                      {preview.requiresHighValueConfirm
                        ? `Confirm High-Value Order · ₹${netPay}`
                        : `Place Order · ₹${netPay}`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onPreview}
                      className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Proceed to Confirm
                    </button>
                  )}
                </div>
              </>
            )}

            {/* Show latest active order briefly below cart */}
            {activeOrders.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Active Delivery</p>
                <OrderTimelineCard
                  order={activeOrders[0]}
                  onCancel={onCancelOrder}
                  onVerify={onVerifyOrder}
                  onReorder={onReorder}
                />
              </div>
            )}
          </>
        ) : (
          <div className="space-y-3">
            {orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white py-12 px-5 text-center space-y-2">
                <Package className="w-8 h-8 text-zinc-300 mx-auto" />
                <p className="text-sm font-semibold text-zinc-700">No orders yet</p>
                <p className="text-xs text-zinc-400">Placed orders and delivery receipts will appear here.</p>
              </div>
            ) : (
              orders.map((o) => (
                <OrderTimelineCard
                  key={o.id}
                  order={o}
                  onCancel={onCancelOrder}
                  onVerify={onVerifyOrder}
                  onReorder={onReorder}
                />
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
