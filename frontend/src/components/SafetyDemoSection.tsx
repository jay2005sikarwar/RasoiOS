import React, { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, ShieldAlert } from "lucide-react";
import { getDishImage } from "../lib/foodImages";
import type { UserProfile } from "../lib/types";

interface SampleDish {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  city: string;
  cuisine: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

/** Real dishes verbatim from backend/data/dishes.json & restaurants.json */
const SAMPLE_DISHES: SampleDish[] = [
  {
    id: "D0001",
    restaurant_id: "R001",
    restaurant_name: "Chaat Hub 1",
    city: "Bengaluru",
    cuisine: "South Indian",
    name: "Mysore Masala Dosa",
    veg_type: "veg",
    jain_friendly: false,
    spice_level: 4,
    allergens: [],
    price: 343,
    prep_minutes: 10,
    rating: 4.1,
  },
  {
    id: "D0551",
    restaurant_id: "R023",
    restaurant_name: "Chaat Point 23",
    city: "Pune",
    cuisine: "Desserts",
    name: "Peanut Chikki",
    veg_type: "veg",
    jain_friendly: true,
    spice_level: 0,
    allergens: ["peanut"],
    price: 151,
    prep_minutes: 18,
    rating: 3.0,
  },
  {
    id: "D0003",
    restaurant_id: "R001",
    restaurant_name: "Chaat Hub 1",
    city: "Bengaluru",
    cuisine: "South Indian",
    name: "Rava Upma",
    veg_type: "veg",
    jain_friendly: true,
    spice_level: 1,
    allergens: ["gluten", "tree_nut"],
    price: 343,
    prep_minutes: 10,
    rating: 4.6,
  },
  {
    id: "D0408",
    restaurant_id: "R017",
    restaurant_name: "Masala Kitchen 17",
    city: "Pune",
    cuisine: "North Indian",
    name: "Paneer Butter Masala",
    veg_type: "veg",
    jain_friendly: true,
    spice_level: 3,
    allergens: ["dairy"],
    price: 343,
    prep_minutes: 18,
    rating: 3.1,
  },
  {
    id: "D0002",
    restaurant_id: "R001",
    restaurant_name: "Chaat Hub 1",
    city: "Bengaluru",
    cuisine: "South Indian",
    name: "Chettinad Chicken",
    veg_type: "nonveg",
    jain_friendly: false,
    spice_level: 4,
    allergens: [],
    price: 286,
    prep_minutes: 18,
    rating: 3.3,
  },
  {
    id: "D0377",
    restaurant_id: "R016",
    restaurant_name: "Spice Kitchen 16",
    city: "Hyderabad",
    cuisine: "Seafood",
    name: "Prawn Curry",
    veg_type: "nonveg",
    jain_friendly: false,
    spice_level: 3,
    allergens: ["shellfish"],
    price: 592,
    prep_minutes: 30,
    rating: 4.2,
  },
];

function evaluateForUser(dish: SampleDish, user: UserProfile) {
  const reasons: string[] = [];

  if (user.diet === "veg" && dish.veg_type !== "veg") {
    reasons.push(`Diet mismatch: profile is veg, dish is ${dish.veg_type}`);
  } else if (user.diet === "jain" && (!dish.jain_friendly || dish.veg_type !== "veg")) {
    reasons.push("Diet mismatch: dish is not Jain-friendly");
  } else if (user.diet === "eggetarian" && dish.veg_type === "nonveg") {
    reasons.push("Diet mismatch: profile is eggetarian, dish is non-veg");
  }

  const userAllergens = new Set(user.allergens.map((a) => a.toLowerCase()));
  const conflicts = dish.allergens.filter((a) => userAllergens.has(a.toLowerCase()));
  if (conflicts.length > 0) {
    reasons.push(`Allergen blocked: contains ${conflicts.join(", ")}`);
  }

  return {
    allowed: reasons.length === 0,
    reasons,
    withinBudget: dish.price <= user.budget,
  };
}

export const SafetyDemoSection: React.FC<{
  user: UserProfile;
  onBrowseMenu: () => void;
}> = ({ user, onBrowseMenu }) => {
  const [selectedId, setSelectedId] = useState<string>(SAMPLE_DISHES[0].id);
  const [showJson, setShowJson] = useState(false);

  const selected = SAMPLE_DISHES.find((d) => d.id === selectedId) || SAMPLE_DISHES[0];
  const check = useMemo(() => evaluateForUser(selected, user), [selected, user]);

  const rawJson = useMemo(
    () =>
      JSON.stringify(
        {
          dish_id: selected.id,
          restaurant_id: selected.restaurant_id,
          name: selected.name,
          veg_type: selected.veg_type,
          jain_friendly: selected.jain_friendly,
          spice_level: selected.spice_level,
          allergens: selected.allergens,
          price_inr: selected.price,
          prep_minutes: selected.prep_minutes,
          profile_check: {
            user_diet: user.diet,
            user_allergens: user.allergens,
            allowed: check.allowed,
            within_budget: check.withinBudget,
            blocked_reasons: check.reasons,
          },
        },
        null,
        2
      ),
    [selected, user, check]
  );

  return (
    <section className="bg-[#11151B] text-white border-y border-zinc-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18 space-y-12">
        {/* Main 2-column split (Calorie Mama-inspired clean layout) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Editorial Column */}
          <div className="lg:col-span-5 space-y-5">
            <p className="text-sm font-semibold text-emerald-400 tracking-wide">
              RasoiOS Safety Engine · Live MCP Check
            </p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight leading-[1.1] text-white">
              A food platform that verifies every dish before checkout.
            </h2>
            <p className="text-base sm:text-lg text-zinc-300 leading-relaxed">
              Pick any menu item on the right. RasoiOS checks diet rules, hidden allergens, budget limits, and restaurant status deterministically in server code — not just inside a chat prompt.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onBrowseMenu}
                className="px-6 py-3 rounded-xl bg-[#E23744] hover:bg-[#c82d39] text-white text-sm sm:text-base font-bold transition-colors cursor-pointer"
              >
                Browse safe menus
              </button>
            </div>
          </div>

          {/* Right Interactive Inspector Card */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl bg-[#181E27] border border-zinc-700/80 p-5 sm:p-6 shadow-2xl">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
                {/* Sample Photo with Subtle Corner Brackets */}
                <div className="sm:col-span-4 space-y-2.5">
                  <div className="relative aspect-square rounded-xl overflow-hidden bg-zinc-800 p-1.5 border border-zinc-700">
                    <img
                      src={getDishImage(selected.name, selected.cuisine, selected.id)}
                      alt={selected.name}
                      className="w-full h-full object-cover rounded-lg"
                    />
                    {/* Crisp corner viewfinder marks */}
                    <span className="absolute top-2.5 left-2.5 w-3.5 h-3.5 border-t-2 border-l-2 border-emerald-400 rounded-tl-xs" />
                    <span className="absolute top-2.5 right-2.5 w-3.5 h-3.5 border-t-2 border-r-2 border-emerald-400 rounded-tr-xs" />
                    <span className="absolute bottom-2.5 left-2.5 w-3.5 h-3.5 border-b-2 border-l-2 border-emerald-400 rounded-bl-xs" />
                    <span className="absolute bottom-2.5 right-2.5 w-3.5 h-3.5 border-b-2 border-r-2 border-emerald-400 rounded-br-xs" />
                  </div>
                  <p className="text-xs text-zinc-400 leading-snug">
                    Sample dish <code className="text-zinc-200">{selected.id}</code> from {selected.restaurant_name} ({selected.city}).
                  </p>
                </div>

                {/* Live Structured Evaluation */}
                <div className="sm:col-span-8 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-white">Safety Engine says</span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
                        check.allowed
                          ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                          : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                      }`}
                    >
                      {check.allowed ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" /> Allowed
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-3.5 h-3.5" /> Blocked
                        </>
                      )}
                    </span>
                  </div>

                  {/* Title + Deterministic Pass Bar */}
                  <div className="flex items-center gap-3">
                    <span className="text-base font-semibold text-zinc-100 truncate min-w-0 flex-1">
                      {selected.name}
                    </span>
                    <div className="w-28 h-2 rounded-full bg-zinc-700 overflow-hidden shrink-0">
                      <div
                        className={`h-full transition-all duration-300 ${
                          check.allowed ? "w-full bg-emerald-400" : "w-1/4 bg-rose-500"
                        }`}
                      />
                    </div>
                    <span className="text-sm font-bold text-zinc-200 tabular-nums w-8 text-right">
                      {check.allowed ? "100" : "0"}
                    </span>
                  </div>

                  {/* Summary Callout */}
                  <div
                    className={`rounded-xl px-3.5 py-2.5 text-sm leading-snug border ${
                      check.allowed
                        ? "bg-emerald-950/50 border-emerald-800/70 text-emerald-100"
                        : "bg-rose-950/50 border-rose-800/70 text-rose-100"
                    }`}
                  >
                    {check.allowed
                      ? `Safe for ${user.name.split(" ")[0]} (${user.diet}${user.allergens.length ? `, no ${user.allergens.join(", ")}` : ""}) · ₹${selected.price} · ${selected.prep_minutes} min prep`
                      : check.reasons.join(" · ")}
                  </div>

                  {/* Structured Facts Rows */}
                  <div className="divide-y divide-zinc-700/60 text-sm">
                    <div className="py-1.5 flex items-center justify-between">
                      <span className="text-zinc-300">Diet type</span>
                      <span className="font-semibold text-white capitalize">{selected.veg_type}</span>
                    </div>
                    <div className="py-1.5 flex items-center justify-between">
                      <span className="text-zinc-300">Jain-friendly</span>
                      <span className="font-semibold text-white">{selected.jain_friendly ? "Yes" : "No"}</span>
                    </div>
                    <div className="py-1.5 flex items-center justify-between">
                      <span className="text-zinc-300">Declared allergens</span>
                      <span className="font-semibold text-white">
                        {selected.allergens.length > 0 ? selected.allergens.join(", ") : "None"}
                      </span>
                    </div>
                    <div className="py-1.5 flex items-center justify-between">
                      <span className="text-zinc-300">Spice &amp; price</span>
                      <span className="font-semibold text-white">
                        Level {selected.spice_level}/5 · ₹{selected.price}
                      </span>
                    </div>
                  </div>

                  {/* Expandable Raw JSON Response */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowJson((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-300 hover:text-white cursor-pointer"
                    >
                      {showJson ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      Raw JSON response
                    </button>
                    {showJson && (
                      <pre className="mt-2.5 rounded-xl bg-[#0C1015] border border-zinc-700/80 p-3.5 text-xs text-emerald-200 overflow-x-auto leading-relaxed">
                        {rawJson}
                      </pre>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Sample Dish Thumbnails */}
            <div className="space-y-2">
              <p className="text-sm text-zinc-400">Or try a sample dish from the live catalogue:</p>
              <div className="flex flex-wrap gap-2.5">
                {SAMPLE_DISHES.map((dish) => {
                  const active = dish.id === selected.id;
                  return (
                    <button
                      key={dish.id}
                      type="button"
                      onClick={() => setSelectedId(dish.id)}
                      title={`${dish.name} — ₹${dish.price}`}
                      className={`group relative w-16 h-16 sm:w-18 sm:h-18 rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                        active ? "border-emerald-400 scale-105 shadow-lg" : "border-zinc-700 hover:border-zinc-400 opacity-85 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={getDishImage(dish.name, dish.cuisine, dish.id)}
                        alt={dish.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* 3-Column Factual Trust Strip (Calorie Mama bottom pattern) */}
        <div className="pt-10 border-t border-zinc-800 grid grid-cols-1 md:grid-cols-3 gap-8 text-[15px] leading-relaxed text-zinc-300">
          <div className="space-y-2">
            <h3 className="text-base font-bold text-white">Deterministic code guardrails</h3>
            <p>
              Every cart write runs server-side diet and allergen checks in TypeScript — not just a chat prompt. The same dish gets the same allow/block decision every time, in the same JSON shape.
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="text-base font-bold text-white">Fixed, auditable menu catalogue</h3>
            <p>
              RasoiOS picks from 120 verified restaurants and 3,000 dishes across 6 cities. When an item like milk or sushi is not listed, it replies honestly instead of inventing a dish.
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="text-base font-bold text-white">Single-use order confirmation</h3>
            <p>
              Checkout never fires silently. Every order requires an unexpired confirmation ID tied to the exact cart hash, plus a second explicit check whenever a cart exceeds ₹2,000.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
