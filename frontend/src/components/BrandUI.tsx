import React from "react";
import { ShieldCheck } from "lucide-react";

/** Crisp, real consumer food-delivery brand monogram (zero robot/AI clichés). */
export const BrandMark: React.FC<{ size?: "sm" | "md" | "lg" }> = ({ size = "md" }) => {
  const cls =
    size === "sm"
      ? "w-8 h-8 rounded-full text-sm"
      : size === "lg"
        ? "w-12 h-12 rounded-2xl text-xl"
        : "w-9 h-9 rounded-xl text-base";
  return (
    <div
      className={`${cls} bg-[#E23744] text-white font-display font-extrabold inline-flex items-center justify-center shadow-xs shrink-0 select-none`}
    >
      R
    </div>
  );
};

export const VegBadge: React.FC<{ type: "veg" | "egg" | "nonveg" }> = ({ type }) => {
  const border = type === "veg" ? "border-[#267E3E]" : type === "egg" ? "border-amber-600" : "border-[#E23744]";
  const dot = type === "veg" ? "bg-[#267E3E]" : type === "egg" ? "bg-amber-600" : "bg-[#E23744]";
  return (
    <span className={`w-3.5 h-3.5 rounded-[3px] border ${border} inline-flex items-center justify-center shrink-0 bg-white`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
    </span>
  );
};

export const RatingPill: React.FC<{ rating: number }> = ({ rating }) => (
  <span className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-[#267E3E] text-white text-xs font-bold leading-none shrink-0">
    {rating.toFixed(1)} ★
  </span>
);

export const SafeChip: React.FC = () => (
  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-[#267E3E] border border-emerald-200">
    <ShieldCheck className="w-2.5 h-2.5" /> Safe
  </span>
);
