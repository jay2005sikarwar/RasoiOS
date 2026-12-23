import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowLeft, Flame, Search, ShieldAlert, X } from "lucide-react";
import { api } from "../lib/api";
import type { RestaurantItem, UserProfile } from "../lib/types";
import { getDishImage, getRestaurantImage } from "../lib/foodImages";
import { RatingPill, SafeChip, VegBadge } from "./BrandUI";

const CUISINES = ["All", "Biryani", "South Indian", "North Indian", "Street Food", "Chinese", "Healthy", "Seafood", "Desserts"];
const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];

interface MenuDish {
  id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  estimated_eta_minutes: number;
  rating: number;
  safe_for_user: boolean;
  blocked_reasons: string[];
}

interface UniqueMenuDish extends MenuDish {
  displayName: string;
}

/** Strip dataset variant suffixes so repeated items collapse to one clean dish card. */
function getBaseDishName(name: string): string {
  return name.replace(/\s*\((Combo|Large|Regular|Special)\)\s*$/i, "").trim();
}

/** Keep one best entry per distinct dish (prefer safe, then highest rating, then lowest price). */
function dedupeDishes(list: MenuDish[]): UniqueMenuDish[] {
  const bestByKey = new Map<string, UniqueMenuDish>();
  for (const d of list) {
    const displayName = getBaseDishName(d.name);
    const key = displayName.toLowerCase();
    const existing = bestByKey.get(key);
    if (!existing) {
      bestByKey.set(key, { ...d, displayName });
      continue;
    }
    const betterSafety = d.safe_for_user && !existing.safe_for_user;
    const sameSafety = d.safe_for_user === existing.safe_for_user;
    const betterRating = sameSafety && d.rating > existing.rating;
    const betterPrice = sameSafety && d.rating === existing.rating && d.price < existing.price;
    if (betterSafety || betterRating || betterPrice) {
      bestByKey.set(key, { ...d, displayName });
    }
  }
  return Array.from(bestByKey.values()).sort((a, b) => {
    if (a.safe_for_user !== b.safe_for_user) return a.safe_for_user ? -1 : 1;
    return b.rating - a.rating;
  });
}

export const RestaurantMenuModal: React.FC<{
  user: UserProfile;
  initialQuery?: string;
  initialCuisine?: string;
  initialCity?: string;
  initialRestaurant?: RestaurantItem | null;
  onClose: () => void;
  onAddDish: (dishId: string, dishName: string, sourceRest?: RestaurantItem | null) => Promise<void>;
}> = ({ user, initialQuery = "", initialCuisine = "All", initialCity, initialRestaurant = null, onClose, onAddDish }) => {
  const [city, setCity] = useState(initialCity || user.city);
  const [query, setQuery] = useState(initialQuery);
  const [cuisine, setCuisine] = useState(initialCuisine);
  const [sortBy, setSortBy] = useState<"rating" | "eta" | "price">("rating");
  const [restaurants, setRestaurants] = useState<RestaurantItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedRest, setSelectedRest] = useState<RestaurantItem | null>(initialRestaurant);
  const [dishes, setDishes] = useState<MenuDish[]>([]);
  const [loadingMenu, setLoadingMenu] = useState(Boolean(initialRestaurant));
  const [menuQuery, setMenuQuery] = useState("");
  const [safeOnly, setSafeOnly] = useState(false);

  useEffect(() => {
    setLoading(true);
    setLoadError("");
    const params: Record<string, string> = { city, limit: "30" };
    if (cuisine !== "All") params.cuisine = cuisine;
    if (query.trim()) params.query = query.trim();
    api
      .searchRestaurants(params)
      .then((res) => setRestaurants(res.restaurants))
      .catch((err) => {
        setRestaurants([]);
        setLoadError((err as Error).message || "Could not load restaurants.");
      })
      .finally(() => setLoading(false));
  }, [city, cuisine, query]);

  useEffect(() => {
    if (!initialRestaurant) return;
    setLoadingMenu(true);
    api
      .getMenu(initialRestaurant.id)
      .then((m) => setDishes(m.dishes))
      .finally(() => setLoadingMenu(false));
  }, [initialRestaurant]);

  const openMenu = async (r: RestaurantItem) => {
    setSelectedRest(r);
    setMenuQuery("");
    setSafeOnly(false);
    setLoadingMenu(true);
    try {
      const m = await api.getMenu(r.id);
      setDishes(m.dishes);
    } finally {
      setLoadingMenu(false);
    }
  };

  const uniqueDishes = useMemo(() => dedupeDishes(dishes), [dishes]);

  const filteredDishes = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    return uniqueDishes.filter((d) => {
      if (safeOnly && !d.safe_for_user) return false;
      if (q && !d.displayName.toLowerCase().includes(q) && !d.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [uniqueDishes, menuQuery, safeOnly]);

  const sortedRestaurants = useMemo(() => {
    const copy = [...restaurants];
    if (sortBy === "eta") copy.sort((a, b) => a.estimated_eta_minutes - b.estimated_eta_minutes);
    else if (sortBy === "price") copy.sort((a, b) => (a.min_dish_price ?? 999) - (b.min_dish_price ?? 999));
    else copy.sort((a, b) => b.rating - a.rating);
    return copy;
  }, [restaurants, sortBy]);

  const safeCount = useMemo(() => uniqueDishes.filter((d) => d.safe_for_user).length, [uniqueDishes]);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[88vh] rounded-2xl border border-zinc-200 bg-white flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedRest && (
              <button
                type="button"
                onClick={() => setSelectedRest(null)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-700 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="truncate">
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-base text-zinc-900 truncate">
                  {selectedRest ? selectedRest.name : `Restaurants in ${city}`}
                </h2>
                {selectedRest && <RatingPill rating={selectedRest.rating} />}
              </div>
              <p className="text-xs text-zinc-500">
                {selectedRest
                  ? `${selectedRest.cuisine} · ${selectedRest.estimated_eta_minutes} mins · ${uniqueDishes.length} dishes (${safeCount} fit your ${user.diet} profile)`
                  : `${restaurants.length} restaurants · ${user.diet}${user.allergens.length ? ` · No ${user.allergens.join(", ")}` : ""}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!selectedRest ? (
          <>
            <div className="px-5 py-3 border-b border-zinc-100 space-y-2.5 bg-[#F4F5F7] shrink-0">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={`Search restaurants or dishes in ${city}...`}
                    className="w-full rounded-xl border border-zinc-200 bg-white pl-9 pr-8 py-2.5 text-xs text-zinc-900 focus:outline-none focus:border-[#E23744]"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "rating" | "eta" | "price")}
                  aria-label="Sort restaurants"
                  className="hidden sm:block rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-xs font-semibold text-zinc-700 focus:outline-none focus:border-[#E23744] cursor-pointer shrink-0"
                >
                  <option value="rating">Top rated</option>
                  <option value="eta">Fastest</option>
                  <option value="price">Low to high</option>
                </select>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  aria-label="Select city"
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-xs font-semibold text-zinc-800 focus:outline-none focus:border-[#E23744] cursor-pointer shrink-0"
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {CUISINES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCuisine(c)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                      cuisine === c
                        ? "bg-[#E23744] border-[#E23744] text-white"
                        : "bg-white border-zinc-200 text-zinc-700 hover:border-zinc-300"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {/* Outer scroll container + INNER grid = zero flexbox squishing EVER */}
            <div className="overflow-y-auto p-4 bg-[#F4F5F7] flex-1 min-h-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {loading ? (
                <div className="col-span-full py-12 text-center text-xs text-zinc-500">Loading restaurants...</div>
              ) : loadError ? (
                <div className="col-span-full py-10">
                  <div className="max-w-md mx-auto rounded-2xl border border-amber-200 bg-white p-6 text-center space-y-2.5 shadow-sm">
                    <AlertCircle className="w-7 h-7 text-amber-600 mx-auto" />
                    <p className="text-sm font-bold text-zinc-900">Could not load restaurants</p>
                    <p className="text-xs text-zinc-500">{loadError}</p>
                  </div>
                </div>
              ) : restaurants.length === 0 ? (
                <div className="col-span-full py-10">
                  <div className="max-w-md mx-auto rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-2.5 shadow-sm">
                    <AlertCircle className="w-7 h-7 text-[#E23744] mx-auto" />
                    <p className="text-sm font-bold text-zinc-900">
                      {query.trim()
                        ? `"${query.trim()}" is not available`
                        : cuisine !== "All"
                          ? `No ${cuisine} spots open right now`
                          : "No restaurants found"}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {query.trim()
                        ? `We couldn't find any open restaurant serving "${query.trim()}" in ${city}.`
                        : cuisine !== "All"
                          ? `Try another cuisine or switch cities to browse more kitchens.`
                          : `Try switching cities or clearing your filters.`}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setCuisine("All");
                      }}
                      className="px-4 py-1.5 rounded-lg bg-[#E23744] text-white text-xs font-semibold hover:bg-[#c82d39] cursor-pointer"
                    >
                      Show all restaurants
                    </button>
                  </div>
                </div>
              ) : (
                sortedRestaurants.map((r, idx) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => void openMenu(r)}
                    className="group block w-full text-left rounded-2xl bg-white border border-zinc-200/80 overflow-hidden hover:shadow-lg transition-all cursor-pointer"
                  >
                    <div className="relative h-40 w-full overflow-hidden bg-zinc-100">
                      <img
                        src={getRestaurantImage(r.cuisine, r.id, r.name, idx)}
                        alt={r.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                      <span
                        className={`absolute top-2.5 right-2.5 text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          r.is_open ? "bg-white/95 text-[#267E3E]" : "bg-zinc-900/85 text-white"
                        }`}
                      >
                        {r.is_open ? `${r.estimated_eta_minutes} MINS` : "CLOSED"}
                      </span>
                      {r.min_dish_price && (
                        <span className="absolute bottom-2.5 left-2.5 text-white text-xs font-extrabold tracking-tight drop-shadow">
                          ITEMS AT ₹{r.min_dish_price}
                        </span>
                      )}
                    </div>
                    <div className="p-3.5 space-y-1 bg-white">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-zinc-900 truncate">{r.name}</span>
                        <RatingPill rating={r.rating} />
                      </div>
                      <p className="text-xs text-zinc-500 truncate">{r.cuisine} · {r.city}</p>
                      <p className="text-[11px] font-semibold text-[#267E3E]">
                        {r.matching_safe_dishes} dishes match your diet
                      </p>
                    </div>
                  </button>
                ))
              )}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="px-5 py-3 border-b border-zinc-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-[#F4F5F7] shrink-0">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={menuQuery}
                  onChange={(e) => setMenuQuery(e.target.value)}
                  placeholder={`Search in ${selectedRest.name}'s menu...`}
                  className="w-full rounded-xl border border-zinc-200 bg-white pl-9 pr-8 py-2 text-xs text-zinc-900 focus:outline-none focus:border-[#E23744]"
                />
                {menuQuery && (
                  <button
                    type="button"
                    onClick={() => setMenuQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSafeOnly((v) => !v)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors shrink-0 cursor-pointer ${
                  safeOnly
                    ? "bg-[#267E3E] border-[#267E3E] text-white"
                    : "bg-white border-zinc-200 text-zinc-700 hover:border-emerald-300"
                }`}
              >
                Safe only ({safeCount})
              </button>
            </div>

            <div className="overflow-y-auto p-4 bg-[#F4F5F7] flex-1 min-h-0">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {loadingMenu ? (
                <div className="col-span-full py-12 text-center text-xs text-zinc-500">Loading menu...</div>
              ) : filteredDishes.length === 0 ? (
                <div className="col-span-full py-10 px-4">
                  <div className="max-w-md mx-auto rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-2.5 shadow-sm">
                    <AlertCircle className="w-7 h-7 text-[#E23744] mx-auto" />
                    <p className="text-sm font-bold text-zinc-900">
                      {menuQuery.trim()
                        ? `"${menuQuery.trim()}" is not available on this menu`
                        : "No safe dishes available here"}
                    </p>
                    <p className="text-xs text-zinc-500">
                      We checked all {uniqueDishes.length} items at {selectedRest.name}.
                    </p>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      {menuQuery.trim() && (
                        <button
                          type="button"
                          onClick={() => setMenuQuery("")}
                          className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                        >
                          Show all {uniqueDishes.length} items
                        </button>
                      )}
                      {menuQuery.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            const q = menuQuery.trim();
                            setSelectedRest(null);
                            setCuisine("All");
                            setQuery(q);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#E23744] text-white text-xs font-semibold hover:bg-[#c82d39] cursor-pointer"
                        >
                          Search all in {city}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                filteredDishes.map((d) => (
                  <div
                    key={d.id}
                    className={`rounded-2xl border p-3 flex items-center gap-3 ${
                      d.safe_for_user ? "bg-white border-zinc-200/80" : "bg-zinc-50 border-zinc-200 opacity-75"
                    }`}
                  >
                    <img
                      src={getDishImage(d.displayName, selectedRest.cuisine)}
                      alt={d.displayName}
                      className="w-20 h-20 rounded-xl object-cover shrink-0 bg-zinc-100"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <VegBadge type={d.veg_type} />
                        {d.rating >= 4.8 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                            Bestseller
                          </span>
                        )}
                        {d.safe_for_user ? (
                          <SafeChip />
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-[#E23744] border border-rose-200">
                            <ShieldAlert className="w-2.5 h-2.5" /> Blocked
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-zinc-900 truncate">{d.displayName}</p>
                      <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                        <span className="font-extrabold text-zinc-900 text-xs">₹{d.price}</span>
                        <span className="inline-flex items-center gap-0.5">
                          <Flame className="w-3 h-3 text-orange-500" /> {d.spice_level}/5
                        </span>
                        <RatingPill rating={d.rating} />
                      </div>
                      {!d.safe_for_user && d.blocked_reasons.length > 0 && (
                        <p className="text-[10px] text-[#E23744] leading-tight truncate">{d.blocked_reasons[0]}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={!d.safe_for_user || !selectedRest.is_open}
                      onClick={async () => {
                        await onAddDish(d.id, d.displayName, selectedRest);
                        onClose();
                      }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold shrink-0 border transition-colors ${
                        d.safe_for_user && selectedRest.is_open
                          ? "bg-white border-emerald-600/40 text-[#267E3E] hover:bg-[#267E3E] hover:text-white shadow-xs cursor-pointer"
                          : "bg-zinc-100 border-zinc-200 text-zinc-400 cursor-not-allowed"
                      }`}
                    >
                      {!selectedRest.is_open ? "Closed" : d.safe_for_user ? "ADD" : "Blocked"}
                    </button>
                  </div>
                ))
              )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
