import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BadgePercent,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  KeyRound,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Smartphone,
  Tag,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react";
import type { CartView, OrderPreview, UserProfile } from "../lib/types";
import { getDishImage } from "../lib/foodImages";
import { VegBadge } from "./BrandUI";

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
    subtitle: "For Jain profiles",
    minSubtotal: 149,
    jainOnly: true,
    compute: () => 40,
  },
  {
    code: "FREEDEL",
    title: "FREE Delivery",
    subtitle: "Save ₹25 delivery fee",
    minSubtotal: 0,
    compute: (_s, deliveryFee) => deliveryFee,
  },
];

export const CheckoutPage: React.FC<{
  user: UserProfile;
  cart: CartView;
  preview: OrderPreview | null;
  busy?: boolean;
  onBack: () => void;
  onAddMore: () => void;
  onQtyChange: (dishId: string, qty: number) => void;
  onClearCart: () => void;
  onPreview: () => void;
  onConfirmPlace: (confirmationId: string, highValueConfirmed: boolean) => void;
}> = ({
  user,
  cart,
  preview,
  busy,
  onBack,
  onAddMore,
  onQtyChange,
  onClearCart,
  onPreview,
  onConfirmPlace,
}) => {
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [payment, setPayment] = useState<"upi" | "card" | "cod">("upi");
  const [instructions, setInstructions] = useState("");
  const [upiId, setUpiId] = useState("");
  const [upiPaid, setUpiPaid] = useState(false);
  const [cardNumber, setCardNumber] = useState("");
  const [cardName, setCardName] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
  const [payError, setPayError] = useState("");

  // Generate a clean deterministic demo QR matrix from order amount
  const qrCells = useMemo(() => {
    const size = 21;
    const cells: Array<[number, number]> = [];
    const inFinder = (r: number, c: number) =>
      (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
    let seed = (netPayForQrSeed(cart.total, cart.itemCount)) >>> 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (inFinder(r, c)) {
          const lr = r >= size - 7 ? r - (size - 7) : r;
          const lc = c >= size - 7 ? c - (size - 7) : c;
          const border = lr === 0 || lr === 6 || lc === 0 || lc === 6;
          const core = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
          if (border || core) cells.push([r, c]);
        } else {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          if ((seed >>> 24) % 2 === 0) cells.push([r, c]);
        }
      }
    }
    return cells;
  }, [cart.total, cart.itemCount]);

  function netPayForQrSeed(t: number, n: number) {
    return (t * 2654435761 + n * 40503) | 0;
  }

  const formatCardNum = (v: string) =>
    v.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");

  const formatExpiry = (v: string) => {
    const d = v.replace(/\D/g, "").slice(0, 4);
    return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
  };

  const handlePlaceValidated = () => {
    setPayError("");
    if (payment === "card") {
      if (cardNumber.replace(/\s/g, "").length < 12 || !cardName.trim() || cardExpiry.length < 4 || cardCvv.length < 3) {
        setPayError("Please enter demo card number, name, expiry (MM/YY), and CVV.");
        return;
      }
    }
    if (preview) onConfirmPlace(preview.confirmationId, preview.requiresHighValueConfirm);
  };

  const subtotal = cart.subtotal;
  const deliveryFee = cart.deliveryFee;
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
  const netPay = Math.max(0, cart.total - discount);
  const totalSavings = discount + (deliveryFee === 0 ? 25 : 0);

  return (
    <div
      className="min-h-full py-6 px-4 sm:px-8 bg-cover bg-center bg-fixed"
      style={{
        backgroundImage:
          "linear-gradient(180deg, rgba(244,245,247,0.91) 0%, rgba(244,245,247,0.96) 100%), url('/img/thali.jpg')",
      }}
    >
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Checkout Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 text-xs font-bold text-zinc-800 shadow-xs cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <div>
              <h1 className="font-display font-extrabold text-xl text-zinc-900 tracking-tight">
                Secure Checkout
              </h1>
              <p className="text-xs text-zinc-500">
                Review your order from <strong className="text-zinc-800">{cart.restaurantName}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClearCart}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-rose-50 hover:text-[#E23744] hover:border-rose-200 text-xs font-semibold text-zinc-600 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Cart
          </button>
        </div>

        {/* Two-Column Swiggy/Zomato Checkout Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5 items-start">
          {/* Left Column */}
          <div className="space-y-4">
            {/* Step 1: Delivery Address */}
            <section className="rounded-2xl bg-white border border-zinc-200/90 p-5 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-rose-50 text-[#E23744] flex items-center justify-center shrink-0">
                    <MapPin className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-zinc-900">Delivery Address</h2>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-[#267E3E]">
                        <CheckCircle2 className="w-2.5 h-2.5" /> Verified
                      </span>
                    </div>
                    <p className="text-xs text-zinc-600 mt-0.5">{user.address}</p>
                    <p className="text-[11px] text-zinc-500 mt-1 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#E23744]" />
                      Estimated delivery in <strong className="text-zinc-800">{cart.estimatedEtaMinutes} mins</strong>
                    </p>
                  </div>
                </div>
              </div>
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Add delivery instructions (e.g. Ring bell, leave at gate, less spicy)..."
                className="w-full rounded-xl border border-zinc-200 bg-[#F4F5F7] px-3.5 py-2 text-xs text-zinc-800 placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#E23744]"
              />
            </section>

            {/* Step 2: Order Items */}
            <section className="rounded-2xl bg-white border border-zinc-200/90 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-zinc-900">Items in your order ({cart.itemCount})</h2>
                  <p className="text-[11px] text-[#267E3E] font-medium flex items-center gap-1 mt-0.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    All items verified for your {user.diet} profile
                    {user.allergens.length > 0 && ` (no ${user.allergens.join(", ")})`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onAddMore}
                  className="text-xs font-bold text-[#E23744] hover:underline cursor-pointer"
                >
                  + Add more
                </button>
              </div>

              <div className="divide-y divide-zinc-100">
                {cart.items.map((item) => (
                  <div key={item.dishId} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3.5">
                    <img
                      src={getDishImage(item.dishName)}
                      alt={item.dishName}
                      className="w-16 h-16 rounded-xl object-cover shrink-0 bg-zinc-100"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <VegBadge type={item.vegType} />
                        <span className="text-sm font-bold text-zinc-900 truncate">{item.dishName}</span>
                      </div>
                      <p className="text-[11px] text-zinc-500">
                        ₹{item.unitPrice} each · Spice {item.spiceLevel}/5 {item.jainFriendly ? "· Jain-friendly" : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex items-center rounded-lg border border-zinc-200 bg-[#F4F5F7]">
                        <button
                          type="button"
                          onClick={() => onQtyChange(item.dishId, item.quantity - 1)}
                          className="p-1.5 text-zinc-700 hover:text-zinc-900 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-extrabold text-zinc-900">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => onQtyChange(item.dishId, item.quantity + 1)}
                          className="p-1.5 text-zinc-700 hover:text-zinc-900 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-bold text-zinc-900 w-14 text-right">₹{item.lineTotal}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Step 3: Payment Method (Interactive UPI QR, Card Form, Cash) */}
            <section className="rounded-2xl bg-white border border-zinc-200/90 p-5 shadow-xs space-y-3.5">
              <h2 className="text-sm font-bold text-zinc-900">Payment Method</h2>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: "upi" as const, label: "UPI / QR", sub: "Scan demo QR", icon: Smartphone },
                  { id: "card" as const, label: "Card", sub: "Credit / Debit", icon: CreditCard },
                  { id: "cod" as const, label: "Cash", sub: "Pay on delivery", icon: Wallet },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = payment === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setPayment(opt.id);
                        setPayError("");
                      }}
                      className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                        active
                          ? "border-[#E23744] bg-rose-50/60 ring-1 ring-[#E23744]/20"
                          : "border-zinc-200 bg-white hover:border-zinc-300"
                      }`}
                    >
                      <Icon className={`w-4 h-4 mb-1.5 ${active ? "text-[#E23744]" : "text-zinc-500"}`} />
                      <div className="text-xs font-bold text-zinc-900">{opt.label}</div>
                      <div className="text-[10px] text-zinc-500">{opt.sub}</div>
                    </button>
                  );
                })}
              </div>

              {/* UPI Demo QR Generator */}
              {payment === "upi" && (
                <div className="rounded-xl border border-zinc-200 bg-[#FAF9F7] p-4 flex flex-col sm:flex-row items-center gap-4">
                  <div className="bg-white p-2.5 rounded-xl border border-zinc-200 shadow-xs shrink-0">
                    <svg viewBox="0 0 21 21" className="w-28 h-28 block" shapeRendering="crispEdges">
                      <rect width="21" height="21" fill="#FFFFFF" />
                      {qrCells.map(([r, c], i) => (
                        <rect key={i} x={c} y={r} width="1" height="1" fill="#18181B" />
                      ))}
                    </svg>
                  </div>
                  <div className="flex-1 space-y-2 text-xs text-center sm:text-left">
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                      DEMO QR · ₹{netPay}
                    </div>
                    <p className="text-zinc-700 font-semibold">
                      Scan with GPay, PhonePe, or Paytm
                    </p>
                    <p className="text-[11px] text-zinc-500">UPI ID: <strong className="text-zinc-800">rasoios.demo@upi</strong></p>
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="Or enter your UPI ID (optional)"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-[#E23744]"
                    />
                    <button
                      type="button"
                      onClick={() => setUpiPaid(true)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                        upiPaid
                          ? "bg-[#267E3E] text-white"
                          : "bg-zinc-900 text-white hover:bg-zinc-800"
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {upiPaid ? "Demo Payment Verified" : "Simulate QR Paid"}
                    </button>
                  </div>
                </div>
              )}

              {/* Card Details Form */}
              {payment === "card" && (
                <div className="rounded-xl border border-zinc-200 bg-[#FAF9F7] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-800">Enter Card Details</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                      Demo only — use fake card
                    </span>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(formatCardNum(e.target.value))}
                    placeholder="4242 4242 4242 4242"
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 tracking-wider focus:outline-none focus:border-[#E23744]"
                  />
                  <input
                    type="text"
                    value={cardName}
                    onChange={(e) => setCardName(e.target.value)}
                    placeholder="Name on card"
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:outline-none focus:border-[#E23744]"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                      placeholder="MM/YY"
                      className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:outline-none focus:border-[#E23744]"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, "").slice(0, 4))}
                      placeholder="CVV"
                      className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:outline-none focus:border-[#E23744]"
                    />
                  </div>
                </div>
              )}

              {/* Cash on Delivery Note */}
              {payment === "cod" && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#267E3E] shrink-0" />
                  <span>Pay <strong>₹{netPay}</strong> in cash or scan the partner’s QR at your doorstep.</span>
                </div>
              )}

              {payError && (
                <p className="text-[11px] font-medium text-[#E23744] bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
                  {payError}
                </p>
              )}

              <div className="flex items-center gap-2 rounded-xl bg-[#F4F5F7] px-3 py-2 text-[11px] text-zinc-600">
                <KeyRound className="w-3.5 h-3.5 text-[#E23744] shrink-0" />
                <span>You’ll receive a unique <strong>4-digit Delivery PIN</strong> after placing the order to verify drop-off safely.</span>
              </div>
            </section>
          </div>

          {/* Right Column: Offers & Bill Summary */}
          <div className="space-y-4 lg:sticky lg:top-6">
            {/* Free Delivery Progress */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-800">
                  <Truck className={`w-4 h-4 ${remainingForFreeDel === 0 ? "text-[#267E3E]" : "text-[#E23744]"}`} />
                  {remainingForFreeDel === 0
                    ? "FREE delivery unlocked!"
                    : `Add ₹${remainingForFreeDel} more for FREE delivery`}
                </span>
                <span className="text-[11px] text-zinc-400">₹{subtotal}/{FREE_DELIVERY_MIN}</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    remainingForFreeDel === 0 ? "bg-[#267E3E]" : "bg-[#E23744]"
                  }`}
                  style={{ width: `${freeDelPct}%` }}
                />
              </div>
            </div>

            {/* Smart Coupons */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-zinc-900">
                <BadgePercent className="w-4 h-4 text-[#E23744]" />
                Available Coupons
              </div>
              <div className="space-y-2">
                {eligibleOffers.map((o) => {
                  const isSelected = activeCoupon?.code === o.code;
                  const isBest = bestOffer?.code === o.code;
                  return (
                    <div
                      key={o.code}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] ${
                        isSelected
                          ? "border-emerald-300 bg-emerald-50"
                          : o.ok
                            ? "border-zinc-200 bg-white"
                            : "border-zinc-100 bg-zinc-50 opacity-55"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-zinc-900">{o.code}</span>
                          {isBest && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#267E3E] text-white">
                              Best
                            </span>
                          )}
                        </div>
                        <p className="text-zinc-500 truncate">{o.title}</p>
                      </div>
                      <button
                        type="button"
                        disabled={!o.ok}
                        onClick={() => setAppliedCode(isSelected ? null : o.code)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 ${
                          isSelected
                            ? "bg-[#267E3E] text-white cursor-pointer"
                            : o.ok
                              ? "bg-rose-50 text-[#E23744] hover:bg-[#E23744] hover:text-white cursor-pointer"
                              : "bg-zinc-200 text-zinc-400 cursor-not-allowed"
                        }`}
                      >
                        {isSelected ? (
                          <span className="inline-flex items-center gap-0.5">
                            <Check className="w-2.5 h-2.5" /> Applied
                          </span>
                        ) : (
                          "APPLY"
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bill Breakdown & Place Order Button */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs space-y-3.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500">Bill Details</h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-zinc-600">
                  <span>Item total</span>
                  <span>₹{cart.subtotal}</span>
                </div>
                <div className="flex justify-between text-zinc-600">
                  <span>Delivery fee</span>
                  <span>{cart.deliveryFee === 0 ? <span className="text-[#267E3E] font-bold">FREE</span> : `₹${cart.deliveryFee}`}</span>
                </div>
                <div className="flex justify-between text-zinc-600">
                  <span>GST &amp; charges (5%)</span>
                  <span>₹{cart.tax}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-[#267E3E] font-semibold">
                    <span>Coupon ({activeCoupon!.code})</span>
                    <span>-₹{discount}</span>
                  </div>
                )}
                <div className="flex justify-between font-extrabold text-zinc-900 text-base pt-2.5 border-t border-zinc-100">
                  <span>To Pay</span>
                  <span>₹{netPay}</span>
                </div>
              </div>

              {totalSavings > 0 && (
                <div className="rounded-lg bg-[#267E3E] text-white px-3 py-1.5 text-[11px] font-bold flex items-center justify-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" />
                  Total savings ₹{totalSavings}
                </div>
              )}

              {cart.exceedsHighValueLimit && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 flex items-start gap-2 text-[11px] text-amber-800">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>Order exceeds ₹2,000. Clicking below confirms this high-value order.</span>
                </div>
              )}

              {preview ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePlaceValidated}
                  className="w-full py-3 rounded-xl bg-[#E23744] hover:bg-[#c82d39] text-white text-sm font-extrabold shadow-md shadow-rose-200 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {preview.requiresHighValueConfirm
                    ? `Confirm & Place Order · ₹${netPay}`
                    : `Place Order · ₹${netPay}`}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onPreview}
                  className="w-full py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-bold transition-colors cursor-pointer"
                >
                  Review &amp; Place Order · ₹{netPay}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
