import React, { useEffect, useState } from "react";
import {
  Bike,
  CheckCircle2,
  Clock,
  Home,
  KeyRound,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Store,
  X,
} from "lucide-react";
import type { OrderRecord } from "../lib/types";
import { getApiUrl, getSavedToken } from "../lib/api";

interface LiveTelemetry {
  orderId: string;
  status: OrderRecord["status"];
  riderState: string;
  headline: string;
  progress: number;
  distanceKm: number;
  etaMinutes: number;
  lat: number;
  lng: number;
  stageProgress: number;
  stageRemainingSec: number;
}

function formatTime(iso?: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
}

/** Route control points matching our clean SVG street map (Restaurant -> curved city avenue -> Home). */
const ROUTE_POINTS: Array<[number, number]> = [
  [90, 225],
  [165, 225],
  [165, 160],
  [280, 160],
  [280, 110],
  [410, 110],
  [410, 75],
  [495, 75],
];

function pointAlongPolyline(pts: Array<[number, number]>, t: number): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(1, t));
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    const dy = pts[i + 1][1] - pts[i][1];
    const len = Math.hypot(dx, dy);
    segLens.push(len);
    total += len;
  }
  let target = clamped * total;
  for (let i = 0; i < segLens.length; i++) {
    if (target <= segLens[i] || i === segLens.length - 1) {
      const localT = segLens[i] > 0 ? target / segLens[i] : 0;
      return {
        x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * localT,
        y: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * localT,
      };
    }
    target -= segLens[i];
  }
  return { x: pts[0][0], y: pts[0][1] };
}

function getBaseProgress(status: OrderRecord["status"]): number {
  switch (status) {
    case "PLACED":
      return 0.0;
    case "ACCEPTED":
      return 0.08;
    case "PREPARING":
      return 0.2;
    case "OUT_FOR_DELIVERY":
      return 0.58;
    case "DELIVERED":
      return 1.0;
    case "CANCELLED":
      return 0.0;
  }
}

export const LiveTrackModal: React.FC<{
  order: OrderRecord;
  onClose: () => void;
  onCancel?: (orderId: string) => void;
}> = ({ order: initialOrder, onClose, onCancel }) => {
  const [liveOrder, setLiveOrder] = useState<OrderRecord>(initialOrder);
  const [telemetry, setTelemetry] = useState<LiveTelemetry | null>(null);

  useEffect(() => {
    setLiveOrder(initialOrder);
  }, [initialOrder]);

  // Connect directly to real backend SSE stream for live kitchen updates & rider GPS telemetry
  useEffect(() => {
    const token = getSavedToken();
    if (!token || initialOrder.status === "DELIVERED" || initialOrder.status === "CANCELLED") return;
    const es = new EventSource(getApiUrl(`/orders/${encodeURIComponent(initialOrder.id)}/stream?token=${encodeURIComponent(token)}`));
    es.addEventListener("order_update", (evt) => {
      try {
        setLiveOrder(JSON.parse((evt as MessageEvent).data) as OrderRecord);
      } catch {
        // ignore parse error
      }
    });
    es.addEventListener("rider_telemetry", (evt) => {
      try {
        setTelemetry(JSON.parse((evt as MessageEvent).data) as LiveTelemetry);
      } catch {
        // ignore parse error
      }
    });
    return () => es.close();
  }, [initialOrder.id, initialOrder.status]);

  const order = liveOrder;
  const base = getBaseProgress(order.status);
  const progress = telemetry ? Math.max(0, Math.min(1, telemetry.progress)) : base;
  const bike = pointAlongPolyline(ROUTE_POINTS, progress);
  const distanceLeftKm = telemetry
    ? telemetry.distanceKm.toFixed(1)
    : Math.max(0, (1 - progress) * 3.8).toFixed(1);
  const minsLeft = telemetry
    ? telemetry.etaMinutes
    : order.status === "DELIVERED"
      ? 0
      : Math.max(1, Math.round((1 - progress) * Math.max(4, order.estimatedEtaMinutes)));

  const partnerInitials = (order.deliveryPartner || "RK")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const bikeNumber = `KA-01-EQ-${(order.deliveryOtp || "4821").slice(0, 4)}`;
  const pathD = ROUTE_POINTS.map((p, i) => `${i === 0 ? "M" : "L"} ${p[0]} ${p[1]}`).join(" ");
  const traveledPts = ROUTE_POINTS.slice(0, Math.max(2, Math.ceil(progress * ROUTE_POINTS.length)));
  traveledPts[traveledPts.length - 1] = [bike.x, bike.y];

  const statusHeadline =
    telemetry?.headline ||
    (order.status === "PLACED"
      ? "Order sent to restaurant"
      : order.status === "ACCEPTED"
        ? "Restaurant accepted your order"
        : order.status === "PREPARING"
          ? "Your food is being prepared fresh"
          : order.status === "OUT_FOR_DELIVERY"
            ? `${order.deliveryPartner || "Partner"} is on the way`
            : order.status === "DELIVERED"
              ? "Order delivered safely!"
              : "Order cancelled");

  const canCancel = order.status === "PLACED" || order.status === "ACCEPTED" || order.status === "PREPARING";

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-zinc-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Top Live Status Banner */}
        <div
          className={`px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0 ${
            order.status === "DELIVERED"
              ? "bg-[#267E3E]"
              : order.status === "CANCELLED"
                ? "bg-zinc-700"
                : "bg-[#E23744]"
          }`}
        >
          <div>
            <div className="flex items-center gap-2">
              {order.status !== "DELIVERED" && order.status !== "CANCELLED" && (
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              )}
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/90">
                Live Tracking · #{order.id.replace("ORD-", "")}
              </span>
            </div>
            <h2 className="text-lg font-extrabold tracking-tight mt-0.5">{statusHeadline}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1">
          {/* Interactive Live Street Map */}
          <div className="relative bg-[#EAECEF] border-b border-zinc-200">
            <svg viewBox="0 0 580 285" className="w-full h-60 sm:h-68 block">
              {/* Soft city blocks */}
              <rect x="0" y="0" width="580" height="285" fill="#ECEFF1" />
              <rect x="20" y="18" width="120" height="72" rx="8" fill="#E1E6E9" />
              <rect x="195" y="18" width="145" height="65" rx="8" fill="#DCEBD9" />
              <text x="268" y="54" textAnchor="middle" fill="#4D7A4E" fontSize="9" fontWeight="600">
                City Park
              </text>
              <rect x="370" y="18" width="185" height="35" rx="6" fill="#E1E6E9" />
              <rect x="25" y="112" width="115" height="88" rx="8" fill="#E1E6E9" />
              <rect x="195" y="182" width="160" height="82" rx="8" fill="#E1E6E9" />
              <rect x="385" y="140" width="170" height="122" rx="8" fill="#E1E6E9" />

              {/* Clean white avenue roads */}
              <path d="M 0 100 L 580 100" stroke="#FFFFFF" strokeWidth="14" />
              <path d="M 0 225 L 580 225" stroke="#FFFFFF" strokeWidth="14" />
              <path d="M 165 0 L 165 285" stroke="#FFFFFF" strokeWidth="14" />
              <path d="M 280 0 L 280 285" stroke="#FFFFFF" strokeWidth="12" />
              <path d="M 410 0 L 410 285" stroke="#FFFFFF" strokeWidth="12" />

              {/* Subtle road labels */}
              <text x="80" y="96" fill="#8C969E" fontSize="8" fontWeight="600">MG Main Rd</text>
              <text x="480" y="221" fill="#8C969E" fontSize="8" fontWeight="600">Central Ave</text>
              <text x="284" y="255" fill="#8C969E" fontSize="8" fontWeight="600" transform="rotate(-90 284 255)">
                Ring Rd
              </text>

              {/* Planned Dashed Route */}
              <path
                d={pathD}
                fill="none"
                stroke="#94A3B8"
                strokeWidth="4"
                strokeDasharray="7 6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Active Traveled Route */}
              {order.status !== "CANCELLED" && (
                <path
                  d={traveledPts.map((p, i) => `${i === 0 ? "M" : "L"} ${p[0]} ${p[1]}`).join(" ")}
                  fill="none"
                  stroke={order.status === "DELIVERED" ? "#267E3E" : "#E23744"}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Restaurant Pin */}
              <g transform="translate(90, 225)">
                <circle r="16" fill="#18181B" stroke="#FFFFFF" strokeWidth="3" />
                <text y="4" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800">R</text>
                <rect x="-56" y="21" width="112" height="18" rx="9" fill="#FFFFFF" stroke="#E4E4E7" />
                <text y="33" textAnchor="middle" fill="#18181B" fontSize="9" fontWeight="700">
                  {order.restaurantName.slice(0, 18)}
                </text>
              </g>

              {/* Customer Home Pin */}
              <g transform="translate(495, 75)">
                <circle r="16" fill="#267E3E" stroke="#FFFFFF" strokeWidth="3" />
                <text y="4" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800">H</text>
                <rect x="-36" y="21" width="72" height="18" rx="9" fill="#FFFFFF" stroke="#BBF7D0" />
                <text y="33" textAnchor="middle" fill="#166534" fontSize="9" fontWeight="700">Your Home</text>
              </g>

              {/* Live Moving Delivery Partner Marker */}
              {order.status !== "CANCELLED" && (
                <g
                  transform={`translate(${bike.x}, ${bike.y})`}
                  style={{ transition: "transform 650ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                >
                  {order.status === "OUT_FOR_DELIVERY" && (
                    <circle r="24" fill="#E23744" opacity="0.2">
                      <animate attributeName="r" values="16;28;16" dur="1.6s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.35;0.05;0.35" dur="1.6s" repeatCount="indefinite" />
                    </circle>
                  )}
                  <circle r="14" fill="#E23744" stroke="#FFFFFF" strokeWidth="3" />
                  <circle r="3.5" fill="#FFFFFF" />
                </g>
              )}
            </svg>

            {/* Floating ETA & Distance Pill */}
            <div className="absolute top-3 left-3 flex items-center gap-2">
              <div className="rounded-xl bg-white/95 backdrop-blur-xs border border-zinc-200 px-3 py-1.5 shadow-sm flex items-center gap-2 text-xs">
                <Clock className="w-3.5 h-3.5 text-[#E23744]" />
                <span className="font-extrabold text-zinc-900">
                  {order.status === "DELIVERED"
                    ? "Arrived"
                    : order.status === "CANCELLED"
                      ? "Cancelled"
                      : `${minsLeft} mins`}
                </span>
              </div>
              {order.status !== "CANCELLED" && order.status !== "DELIVERED" && (
                <div className="rounded-xl bg-white/95 backdrop-blur-xs border border-zinc-200 px-3 py-1.5 shadow-sm flex items-center gap-1.5 text-xs text-zinc-700 font-semibold">
                  <Navigation className="w-3.5 h-3.5 text-[#267E3E]" />
                  {distanceLeftKm} km away
                </div>
              )}
            </div>
            <div className="absolute bottom-2 right-2 rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 border border-zinc-200/70">
              {telemetry
                ? `Live telemetry · ${telemetry.lat.toFixed(4)}, ${telemetry.lng.toFixed(4)}`
                : "Simulated live GPS preview"}
            </div>
          </div>

          <div className="p-5 space-y-4">
            {/* Delivery Partner Info Card */}
            {order.status !== "CANCELLED" && (
              <div className="rounded-2xl border border-zinc-200 bg-[#FAF9F7] p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-zinc-900 text-white font-bold text-sm flex items-center justify-center shrink-0">
                    {partnerInitials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-zinc-900 truncate">
                        {order.deliveryPartner || "Arjun Patel"}
                      </p>
                      <span className="px-1.5 py-0.5 rounded bg-[#267E3E] text-white text-[10px] font-bold">
                        4.9 ★
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 flex items-center gap-1.5 mt-0.5">
                      <Bike className="w-3 h-3 text-[#E23744]" />
                      {bikeNumber} · Delivery partner
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-center">
                    <div className="text-[9px] uppercase font-bold text-zinc-400 leading-none">Drop PIN</div>
                    <div className="text-xs font-extrabold text-zinc-900 inline-flex items-center gap-1 mt-0.5">
                      <KeyRound className="w-3 h-3 text-[#E23744]" />
                      {order.deliveryOtp || "----"}
                    </div>
                  </div>
                  <button
                    type="button"
                    title="Demo call button"
                    className="p-2.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 cursor-pointer"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Route Endpoints */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-zinc-200 bg-white p-3 flex items-start gap-2.5">
                <Store className="w-4 h-4 text-[#E23744] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] uppercase font-bold text-zinc-400">Pickup</p>
                  <p className="font-semibold text-zinc-900 truncate">{order.restaurantName}</p>
                </div>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-3 flex items-start gap-2.5">
                <Home className="w-4 h-4 text-[#267E3E] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] uppercase font-bold text-zinc-400">Drop-off</p>
                  <p className="font-semibold text-zinc-900 truncate">{order.deliveryAddress}</p>
                </div>
              </div>
            </div>

            {/* Live Event Timeline */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Live Status Log</p>
              <div className="space-y-2 border-l-2 border-zinc-100 pl-3 ml-1">
                {order.events.map((ev, idx) => (
                  <div key={idx} className="relative flex items-start justify-between gap-2 text-xs">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#267E3E] border-2 border-white absolute -left-[18px] top-0.5" />
                    <div className="min-w-0">
                      <span className="font-bold text-zinc-900">
                        {ev.status.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}
                      </span>
                      <p className="text-[11px] text-zinc-500">{ev.note}</p>
                    </div>
                    <span className="text-[11px] text-zinc-400 shrink-0">{formatTime(ev.timestamp)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#267E3E] font-semibold">
                {order.customerVerified ? (
                  <>
                    <ShieldCheck className="w-4 h-4" /> Verified received by customer
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> Share PIN {order.deliveryOtp || "----"} at doorstep
                  </>
                )}
              </span>
              {canCancel && onCancel && (
                <button
                  type="button"
                  onClick={() => {
                    onCancel(order.id);
                    onClose();
                  }}
                  className="text-xs font-bold text-[#E23744] hover:underline cursor-pointer"
                >
                  Cancel order
                </button>
              )}
              {order.status === "DELIVERED" && (
                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                  <MapPin className="w-3.5 h-3.5" /> Delivered {formatTime(order.deliveredAt)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
