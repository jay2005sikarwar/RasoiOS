import React, { useState } from "react";
import { ArrowLeft, Package, ShoppingBag } from "lucide-react";
import type { OrderRecord } from "../lib/types";
import { OrderTimelineCard } from "./OrderTimelineCard";

export const OrdersPage: React.FC<{
  orders: OrderRecord[];
  onBack: () => void;
  onBrowseMenu: () => void;
  onCancelOrder: (orderId: string) => void;
  onVerifyOrder: (orderId: string, received: boolean, feedback?: string, rating?: number) => Promise<void> | void;
  onReorder: (order: OrderRecord) => void;
}> = ({ orders, onBack, onBrowseMenu, onCancelOrder, onVerifyOrder, onReorder }) => {
  const [filter, setFilter] = useState<"all" | "active" | "delivered" | "cancelled">("all");

  const filtered = orders.filter((o) => {
    if (filter === "active") return o.status !== "DELIVERED" && o.status !== "CANCELLED";
    if (filter === "delivered") return o.status === "DELIVERED";
    if (filter === "cancelled") return o.status === "CANCELLED";
    return true;
  });

  const activeCount = orders.filter((o) => o.status !== "DELIVERED" && o.status !== "CANCELLED").length;

  return (
    <div
      className="min-h-full py-6 px-4 sm:px-8 bg-cover bg-center bg-fixed"
      style={{
        backgroundImage:
          "linear-gradient(180deg, rgba(244,245,247,0.90) 0%, rgba(244,245,247,0.95) 100%), url('/img/chaat.jpg')",
      }}
    >
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
              <h1 className="font-display font-extrabold text-xl text-zinc-900 tracking-tight">My Orders</h1>
              <p className="text-xs text-zinc-500">
                {orders.length} total · {activeCount} active in progress
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-white border border-zinc-200 p-1 rounded-xl self-start">
            {(
              [
                { id: "all", label: `All (${orders.length})` },
                { id: "active", label: `Active (${activeCount})` },
                { id: "delivered", label: "Delivered" },
                { id: "cancelled", label: "Cancelled" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  filter === t.id ? "bg-[#E23744] text-white" : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white py-16 px-6 text-center space-y-3">
            <Package className="w-10 h-10 text-zinc-300 mx-auto" />
            <div>
              <p className="text-sm font-bold text-zinc-800">No orders here yet</p>
              <p className="text-xs text-zinc-500 mt-0.5">Explore restaurants near you and place your first order.</p>
            </div>
            <button
              type="button"
              onClick={onBrowseMenu}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E23744] hover:bg-[#c82d39] text-white text-xs font-bold cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Browse Restaurants
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((o) => (
              <OrderTimelineCard
                key={o.id}
                order={o}
                onCancel={onCancelOrder}
                onVerify={onVerifyOrder}
                onReorder={onReorder}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
