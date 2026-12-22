import React, { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Loader2, ShieldAlert } from "lucide-react";
import type { ToolTraceEntry } from "../lib/types";

const FRIENDLY_LABELS: Record<string, string> = {
  search_restaurants: "Searched open restaurants",
  get_menu: "Checked menu & dietary safety",
  add_to_cart: "Added item to your cart",
  view_cart: "Reviewed your cart",
  preview_order: "Prepared bill summary",
  place_order: "Placed your order",
  track_order: "Checked live order status",
  cancel_order: "Cancelled order",
};

export const ActivitySummary: React.FC<{ entries: ToolTraceEntry[]; defaultOpen?: boolean }> = ({
  entries,
}) => {
  const [open, setOpen] = useState(false);

  if (!entries || entries.length === 0) return null;

  const isPending = entries.some((e) => e.pending);
  const hasBlocked = entries.some((e) => !e.pending && !e.ok);

  const label = isPending
    ? FRIENDLY_LABELS[entries[entries.length - 1].name] || "Checking menus near you…"
    : hasBlocked
      ? "Safety check applied"
      : `${entries.length} ${entries.length === 1 ? "check" : "checks"} completed`;

  return (
    <div className="inline-flex flex-col max-w-full">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full border transition-colors self-start cursor-pointer ${
          isPending
            ? "bg-amber-50 border-amber-200 text-amber-700"
            : hasBlocked
              ? "bg-rose-50 border-rose-200 text-rose-700"
              : "bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
        }`}
      >
        {isPending ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : hasBlocked ? (
          <ShieldAlert className="w-3 h-3" />
        ) : (
          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
        )}
        <span>{label}</span>
        {open ? <ChevronDown className="w-3 h-3 opacity-60" /> : <ChevronRight className="w-3 h-3 opacity-60" />}
      </button>

      {open && (
        <div className="mt-2 rounded-xl border border-zinc-200 bg-white p-3 shadow-xs space-y-2 text-xs max-w-sm">
          {entries.map((entry) => (
            <div key={entry.id} className="flex items-start gap-2 min-w-0">
              {entry.pending ? (
                <Loader2 className="w-3.5 h-3.5 text-amber-500 animate-spin mt-0.5 shrink-0" />
              ) : entry.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="font-medium text-zinc-800 leading-tight">
                  {FRIENDLY_LABELS[entry.name] || "Checked your request"}
                </p>
                <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                  {entry.pending ? "In progress…" : entry.error || entry.summary}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
