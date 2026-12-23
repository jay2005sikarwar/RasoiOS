/** 10 unique restaurant cover photos (bhojan-hero.jpg stays exclusive to the main hero banner!). */
export const PHOTO_POOL = [
  "/img/biryani.jpg",
  "/img/north-indian.jpg",
  "/img/south-indian.jpg",
  "/img/chaat.jpg",
  "/img/chinese.jpg",
  "/img/thali.jpg",
  "/img/tikka.jpg",
  "/img/street-food.jpg",
  "/img/desserts.jpg",
  "/img/healthy.jpg",
] as const;

export const CUISINE_IMAGES: Record<string, string> = {
  Biryani: "/img/biryani.jpg",
  "South Indian": "/img/south-indian.jpg",
  "North Indian": "/img/north-indian.jpg",
  "Street Food": "/img/chaat.jpg",
  Chinese: "/img/chinese.jpg",
  Desserts: "/img/desserts.jpg",
  Healthy: "/img/healthy.jpg",
  Seafood: "/img/dishes/prawn-curry.jpg",
};

/**
 * Exact 1-to-1 photo mapping for ALL 46 unique base dishes in backend/data/dishes.json.
 * Variant suffixes like (Combo), (Large), (Regular), (Special) are stripped before matching
 * so "Idli Sambar (Combo)" ALWAYS shows Idli Sambar — never a generic thali!
 */
const EXACT_DISH_IMAGES: Record<string, string> = {
  "aloo paratha": "/img/dishes/aloo-paratha.jpg",
  "bhel puri": "/img/dishes/bhel-puri.jpg",
  "butter chicken": "/img/dishes/butter-chicken.jpg",
  "chettinad chicken": "/img/dishes/chettinad-chicken.jpg",
  "chicken kathi roll": "/img/dishes/kathi-roll.jpg",
  "chilli paneer": "/img/dishes/chilli-paneer.jpg",
  "chocolate brownie": "/img/dishes/brownie.jpg",
  "chole bhature": "/img/dishes/chole-bhature.jpg",
  "crab masala": "/img/dishes/crab-masala.jpg",
  dabeli: "/img/dishes/dabeli.jpg",
  "dal makhani": "/img/dishes/dal-makhani.jpg",
  "egg biryani": "/img/dishes/egg-biryani.jpg",
  "egg fried rice": "/img/dishes/egg-fried-rice.jpg",
  "fish fry": "/img/dishes/fish-fry.jpg",
  "fruit custard": "/img/dishes/fruit-custard.jpg",
  "grilled chicken bowl": "/img/tikka.jpg",
  "gulab jamun": "/img/desserts.jpg",
  "hyderabadi chicken biryani": "/img/biryani.jpg",
  "idli sambar": "/img/dishes/idli.jpg",
  "jeera rice": "/img/dishes/jeera-rice.jpg",
  "kadai paneer": "/img/north-indian.jpg",
  "kung pao chicken": "/img/dishes/kung-pao.jpg",
  "lemon rice": "/img/dishes/lemon-rice.jpg",
  "masala dosa": "/img/south-indian.jpg",
  "medu vada": "/img/dishes/medu-vada.jpg",
  "millet khichdi": "/img/dishes/millet-khichdi.jpg",
  "mutton biryani": "/img/dishes/mutton-biryani.jpg",
  "mysore masala dosa": "/img/south-indian.jpg",
  "paneer biryani": "/img/dishes/paneer-biryani.jpg",
  "paneer butter masala": "/img/north-indian.jpg",
  "paneer tikka salad": "/img/healthy.jpg",
  "pani puri": "/img/dishes/pani-puri.jpg",
  "pav bhaji": "/img/street-food.jpg",
  "peanut chikki": "/img/dishes/peanut-chikki.jpg",
  "prawn curry": "/img/dishes/prawn-curry.jpg",
  "quinoa salad": "/img/dishes/quinoa-salad.jpg",
  rasmalai: "/img/dishes/rasmalai.jpg",
  "rava upma": "/img/dishes/upma.jpg",
  "rogan josh": "/img/dishes/rogan-josh.jpg",
  "schezwan fried rice": "/img/dishes/schezwan-rice.jpg",
  "sprouts chaat": "/img/dishes/sprouts-chaat.jpg",
  "vada pav": "/img/dishes/vada-pav.jpg",
  "veg dum biryani": "/img/biryani.jpg",
  "veg hakka noodles": "/img/chinese.jpg",
  "veg manchurian": "/img/dishes/veg-manchurian.jpg",
  "veg thali (coastal)": "/img/thali.jpg",
};

function normalizeDishName(name: string): string {
  return (name || "")
    .replace(/\s*\((Combo|Large|Regular|Special)\)\s*$/i, "")
    .trim()
    .toLowerCase();
}

function numericHash(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function getDishImage(dishName: string, cuisine?: string, dishId?: string): string {
  const key = normalizeDishName(dishName);
  if (EXACT_DISH_IMAGES[key]) return EXACT_DISH_IMAGES[key];

  // Fallback keyword checks (strictly checked WITHOUT matching "(Combo)"!)
  if (/\bidli\b/.test(key)) return "/img/dishes/idli.jpg";
  if (/\bmedu\b|\bvada\b/.test(key) && !/vada pav/.test(key)) return "/img/dishes/medu-vada.jpg";
  if (/\bvada pav\b/.test(key)) return "/img/dishes/vada-pav.jpg";
  if (/\bupma\b/.test(key)) return "/img/dishes/upma.jpg";
  if (/\blemon rice\b/.test(key)) return "/img/dishes/lemon-rice.jpg";
  if (/\bchettinad\b/.test(key)) return "/img/dishes/chettinad-chicken.jpg";
  if (/\bdosa\b/.test(key)) return "/img/south-indian.jpg";
  if (/\bpani puri\b|\bgolgappa\b/.test(key)) return "/img/dishes/pani-puri.jpg";
  if (/\bbhel\b/.test(key)) return "/img/dishes/bhel-puri.jpg";
  if (/\bdabeli\b/.test(key)) return "/img/dishes/dabeli.jpg";
  if (/\bsamosa\b|\bchaat\b/.test(key)) return "/img/chaat.jpg";
  if (/\bchole\b|\bbhature\b/.test(key)) return "/img/dishes/chole-bhature.jpg";
  if (/\bparatha\b/.test(key)) return "/img/dishes/aloo-paratha.jpg";
  if (/\bbutter chicken\b/.test(key)) return "/img/dishes/butter-chicken.jpg";
  if (/\brogan josh\b/.test(key)) return "/img/dishes/rogan-josh.jpg";
  if (/\bfish\b/.test(key)) return "/img/dishes/fish-fry.jpg";
  if (/\bprawn\b|\bshrimp\b/.test(key)) return "/img/dishes/prawn-curry.jpg";
  if (/\bcrab\b/.test(key)) return "/img/dishes/crab-masala.jpg";
  if (/\bdal makhani\b/.test(key)) return "/img/dishes/dal-makhani.jpg";
  if (/\bjeera rice\b/.test(key)) return "/img/dishes/jeera-rice.jpg";
  if (/\brasmalai\b/.test(key)) return "/img/dishes/rasmalai.jpg";
  if (/\bbrownie\b|\bpastry\b|\btruffle\b|\bcake\b/.test(key)) return "/img/dishes/brownie.jpg";
  if (/\bcustard\b/.test(key)) return "/img/dishes/fruit-custard.jpg";
  if (/\bchikki\b/.test(key)) return "/img/dishes/peanut-chikki.jpg";
  if (/\bgulab jamun\b|\bhalwa\b/.test(key)) return "/img/desserts.jpg";
  if (/\bkulfi\b|\bpeda\b|\bmilk cake\b|\bkaju\b|\bbarfi\b|\brasgulla\b|\bmithai\b/.test(key)) return "/img/dishes/rasmalai.jpg";
  if (/\bkathi\b|\broll\b/.test(key)) return "/img/dishes/kathi-roll.jpg";
  if (/\bchilli paneer\b/.test(key)) return "/img/dishes/chilli-paneer.jpg";
  if (/\bchilli potato\b|\bfries\b/.test(key)) return "/img/street-food.jpg";
  if (/\bmanchurian\b/.test(key)) return "/img/dishes/veg-manchurian.jpg";
  if (/\bkung pao\b/.test(key)) return "/img/dishes/kung-pao.jpg";
  if (/\bfried rice\b/.test(key)) return "/img/dishes/egg-fried-rice.jpg";
  if (/\bnoodle\b|\bmaggi\b/.test(key)) return "/img/chinese.jpg";
  if (/\bkhichdi\b/.test(key)) return "/img/dishes/millet-khichdi.jpg";
  if (/\bquinoa\b/.test(key)) return "/img/dishes/quinoa-salad.jpg";
  if (/\bsalad\b|\bsprouts\b/.test(key)) return "/img/healthy.jpg";
  if (/\bbiryani\b/.test(key)) return "/img/biryani.jpg";
  if (/\bpav bhaji\b|\bsandwich\b|\bkabab\b/.test(key)) return "/img/street-food.jpg";
  if (/\bplatter\b|\bthali\b/.test(key)) return "/img/thali.jpg";
  if (/\bbutt?er naan\b|\broti\b|\bnaan\b/.test(key)) return "/img/north-indian.jpg";
  if (/\bsteamed rice\b|\bpulao\b|\bchole rice\b|\bdal rice\b/.test(key)) return "/img/dishes/jeera-rice.jpg";
  if (/\bda+l\b|\bkofta\b|\baloo\b|\bmix veg\b/.test(key)) return "/img/dishes/dal-makhani.jpg";
  if (/\butt?apam\b/.test(key)) return "/img/south-indian.jpg";
  if (/\bsoup\b/.test(key)) return "/img/dishes/veg-manchurian.jpg";
  if (/\btikka\b|\bmushroom\b/.test(key)) return "/img/tikka.jpg";
  if (/\bpaneer\b/.test(key)) return "/img/north-indian.jpg";
  if (cuisine && CUISINE_IMAGES[cuisine]) return CUISINE_IMAGES[cuisine];
  if (dishId) return PHOTO_POOL[numericHash(dishId) % PHOTO_POOL.length];
  return "/img/thali.jpg";
}

/**
 * 16 distinct, real, watermark-free restaurant & café interior photos (local in public/img/restaurants/).
 * Used exclusively on restaurant cards — food close-ups stay strictly on dish menu items!
 */
export const RESTAURANT_INTERIOR_POOL = [
  "/img/restaurants/pexels-12.jpg", // Glasshouse chandelier dining hall
  "/img/restaurants/pexels-03.jpg", // Moody candlelit dining room
  "/img/restaurants/rest-01.jpg",   // Modern wood-fired oven bistro
  "/img/restaurants/pexels-06.jpg", // Warm bustling restaurant & bar
  "/img/restaurants/pexels-02.jpg", // Sunlit white-linen dining room
  "/img/restaurants/pexels-05.jpg", // Warm botanical rattan evening lounge
  "/img/restaurants/pexels-04.jpg", // Cozy modern café with plants
  "/img/restaurants/rest-02.jpg",   // Ornate dark-wood fine dining room
  "/img/restaurants/pexels-08.jpg", // Royal velvet dining hall
  "/img/restaurants/pexels-09.jpg", // Exposed-brick modern café
  "/img/restaurants/pexels-10.jpg", // Industrial-chic bistro seating
  "/img/restaurants/pexels-11.jpg", // Bright artisanal bakery café
  "/img/restaurants/rest-05.jpg",   // Classic green-velvet chandelier brasserie
  "/img/restaurants/pexels-07.jpg", // Ambient lantern evening café
  "/img/restaurants/pexels-01.jpg", // Warm backlit lounge interior
  "/img/restaurants/rest-07.jpg",   // Rustic warm wood dining taverna
] as const;

/**
 * Returns a real restaurant/café interior photo for every restaurant card,
 * stepping deterministically through the 16-photo interior pool so adjacent cards stay distinct.
 */
export function getRestaurantImage(
  _cuisine: string,
  restaurantId?: string,
  restaurantName?: string,
  cardIndex?: number
): string {
  const normName = (restaurantName || "").trim().toLowerCase();
  if (normName.includes("madras creamery")) return "/img/restaurants/pexels-11.jpg";
  if (normName.includes("deccan mithai")) return "/img/restaurants/pexels-07.jpg";
  if (normName.includes("bandra sugar")) return "/img/restaurants/pexels-09.jpg";
  const pool = RESTAURANT_INTERIOR_POOL;
  if (typeof cardIndex === "number") {
    const seedOffset = restaurantId ? numericHash(restaurantId) % 3 : 0;
    return pool[(cardIndex + seedOffset) % pool.length];
  }
  const h = restaurantId ? numericHash(restaurantId) : normName ? numericHash(normName) : 0;
  return pool[h % pool.length];
}
