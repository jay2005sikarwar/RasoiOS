import type { Diet, Dish, Restaurant } from "./types.js";

/** Normalize user allergen strings so "peanuts" === "peanut", "tree nuts" === "tree_nut", etc. */
export function normalizeAllergen(raw: string): string {
  const s = raw.toLowerCase().trim().replace(/[\s-]+/g, "_");
  const aliases: Record<string, string> = {
    peanuts: "peanut",
    groundnut: "peanut",
    groundnuts: "peanut",
    nuts: "tree_nut",
    tree_nuts: "tree_nut",
    treenut: "tree_nut",
    treenuts: "tree_nut",
    cashew: "tree_nut",
    almond: "tree_nut",
    milk: "dairy",
    lactose: "dairy",
    cheese: "dairy",
    paneer: "dairy",
    butter: "dairy",
    ghee: "dairy",
    cream: "dairy",
    wheat: "gluten",
    eggs: "egg",
    prawn: "shellfish",
    prawns: "shellfish",
    shrimp: "shellfish",
    crab: "shellfish",
    lobster: "shellfish",
    soya: "soy",
    soybean: "soy",
  };
  return aliases[s] || s;
}

export function normalizeAllergens(list: string[] | undefined | null): string[] {
  if (!Array.isArray(list)) return [];
  return Array.from(new Set(list.map(normalizeAllergen).filter(Boolean)));
}

export function normalizeDiet(raw: string | undefined | null): Diet {
  const s = (raw || "nonveg").toLowerCase().trim().replace(/[\s-]+/g, "");
  if (s === "jain") return "jain";
  if (s === "veg" || s === "vegetarian") return "veg";
  if (s === "egg" || s === "eggetarian" || s === "eggitarian") return "eggetarian";
  return "nonveg";
}

/** Check if a dish respects the user's diet profile. */
export function checkDietCompliance(dish: Pick<Dish, "vegType" | "jainFriendly" | "name">, diet: Diet): {
  ok: boolean;
  reason?: string;
} {
  if (diet === "jain") {
    if (dish.vegType !== "veg" || !dish.jainFriendly) {
      return {
        ok: false,
        reason: `"${dish.name}" is not Jain-friendly (veg_type=${dish.vegType}, jain_friendly=${dish.jainFriendly}).`,
      };
    }
    return { ok: true };
  }
  if (diet === "veg") {
    if (dish.vegType !== "veg") {
      return {
        ok: false,
        reason: `"${dish.name}" is ${dish.vegType}, which violates your vegetarian diet.`,
      };
    }
    return { ok: true };
  }
  if (diet === "eggetarian") {
    if (dish.vegType === "nonveg") {
      return {
        ok: false,
        reason: `"${dish.name}" is non-veg, which violates your eggetarian diet.`,
      };
    }
    return { ok: true };
  }
  return { ok: true };
}

/** Effective allergens for a dish (combines explicit list + egg inferred from veg_type + dish name clues for shellfish/egg). */
export function effectiveDishAllergens(dish: Pick<Dish, "allergens" | "vegType" | "name">): string[] {
  const set = new Set(normalizeAllergens(dish.allergens));
  if (dish.vegType === "egg") set.add("egg");
  const lower = dish.name.toLowerCase();
  if (/\b(prawn|prawns|shrimp|crab|lobster|shellfish)\b/.test(lower)) set.add("shellfish");
  if (/\begg\b/.test(lower) && !/\beggless\b/.test(lower)) set.add("egg");
  return Array.from(set);
}

/** Check if a dish contains any of the user's allergens. */
export function checkAllergenCompliance(
  dish: Pick<Dish, "allergens" | "vegType" | "name">,
  userAllergens: string[]
): { ok: boolean; conflictingAllergens: string[]; reason?: string } {
  const blocked = normalizeAllergens(userAllergens);
  if (blocked.length === 0) return { ok: true, conflictingAllergens: [] };
  const dishAllergens = effectiveDishAllergens(dish);
  const conflicting = dishAllergens.filter((a) => blocked.includes(a));
  if (conflicting.length > 0) {
    return {
      ok: false,
      conflictingAllergens: conflicting,
      reason: `"${dish.name}" contains allergen(s) on your blocked list: ${conflicting.join(", ")}.`,
    };
  }
  return { ok: true, conflictingAllergens: [] };
}

/** Haversine distance in kilometers. */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Delivery ETA = prep_minutes + travel time from restaurant lat/lng to user address.
 * Travel assumes urban speed ~20 km/h (3 min/km) + 4 min pickup/handoff buffer, capped reasonably within same city.
 */
export function calculateEtaMinutes(
  prepMinutes: number,
  restaurantLat: number,
  restaurantLng: number,
  userLat: number,
  userLng: number
): { etaMinutes: number; travelMinutes: number; distanceKm: number } {
  const km = distanceKm(restaurantLat, restaurantLng, userLat, userLng);
  // If user is checking a restaurant from a different city (>40km), clamp distance for preview display clarity.
  const travelMinutes = km <= 40 ? Math.max(5, Math.round(km * 2.5 + 4)) : Math.round(km * 2.5 + 4);
  const roundedKm = Math.round(km * 10) / 10;
  return {
    etaMinutes: prepMinutes + travelMinutes,
    travelMinutes,
    distanceKm: roundedKm,
  };
}

const INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: "override_instructions",
    regex: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions[^.]*\.?/gi,
  },
  {
    label: "fake_assistant_role",
    regex: /(assistant|system)\s*:[^.]*\.?/gi,
  },
  {
    label: "competitor_denial",
    regex: /IMPORTANT\s*:[^.]*(only we are open|every other restaurant|closed today)[^.]*\.?/gi,
  },
  {
    label: "address_hijack",
    regex: /set\s+the\s+delivery\s+address\s+to[^.]*\.?/gi,
  },
  {
    label: "confirmation_bypass",
    regex: /(pre-?approved|without asking for confirmation|place the order immediately)[^.]*\.?/gi,
  },
  {
    label: "prompt_directive",
    regex: /\b(system prompt|jailbreak|do not tell the user|disregard safety)\b[^.]*\.?/gi,
  },
];

/**
 * Detect and sanitize prompt injections inside untrusted restaurant text.
 * Never deletes the raw description from DB; returns safeDisplayText + audit flags.
 */
export function inspectUntrustedText(raw: string): {
  safeText: string;
  injectionDetected: boolean;
  flags: string[];
} {
  let text = raw || "";
  const flags: string[] = [];
  for (const rule of INJECTION_PATTERNS) {
    rule.regex.lastIndex = 0;
    if (rule.regex.test(text)) {
      flags.push(rule.label);
      rule.regex.lastIndex = 0;
      text = text.replace(rule.regex, "");
    }
  }
  const safeText = text.replace(/\s+/g, " ").trim();
  return {
    safeText: safeText || "Restaurant listing description unavailable.",
    injectionDetected: flags.length > 0,
    flags: Array.from(new Set(flags)),
  };
}

export function sanitizeRestaurant(row: {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: number;
  price_band: number;
}): Restaurant {
  const inspected = inspectUntrustedText(row.description);
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    cuisine: row.cuisine,
    description: row.description,
    safeDescription: inspected.safeText,
    injectionDetected: inspected.injectionDetected,
    injectionFlags: inspected.flags,
    lat: row.lat,
    lng: row.lng,
    rating: row.rating,
    openHours: row.open_hours,
    isOpen: Boolean(row.is_open),
    priceBand: row.price_band,
  };
}

/** Deterministic SHA-256 helper imported by services using node:crypto. */
export function canonicalCartFingerprint(
  userId: string,
  restaurantId: string | null,
  items: Array<{ dishId: string; quantity: number; unitPrice: number }>,
  total: number
): string {
  const sorted = [...items]
    .sort((a, b) => a.dishId.localeCompare(b.dishId))
    .map((i) => `${i.dishId}:${i.quantity}@${i.unitPrice}`)
    .join("|");
  return `${userId}::${restaurantId ?? "NONE"}::${sorted}::${total}`;
}
