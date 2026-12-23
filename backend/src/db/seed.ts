import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { config } from "../config.js";
import { getDb, closeDb } from "./index.js";
import { CITY_CENTERS } from "../domain/types.js";
import { DESSERT_DISHES, DESSERT_RESTAURANTS } from "./dessertSeed.js";

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, actualSalt, 64).toString("hex");
  return { hash, salt: actualSalt };
}

export function seedExtraDessertShops(db: ReturnType<typeof getDb> = getDb()): void {
  const upsertR = db.prepare(`
    INSERT INTO restaurants (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      city = excluded.city,
      cuisine = excluded.cuisine,
      description = excluded.description,
      lat = excluded.lat,
      lng = excluded.lng,
      rating = excluded.rating,
      open_hours = excluded.open_hours,
      is_open = excluded.is_open,
      price_band = excluded.price_band
  `);
  const upsertD = db.prepare(`
    INSERT INTO dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens_json, price, prep_minutes, rating)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      restaurant_id = excluded.restaurant_id,
      name = excluded.name,
      veg_type = excluded.veg_type,
      jain_friendly = excluded.jain_friendly,
      spice_level = excluded.spice_level,
      allergens_json = excluded.allergens_json,
      price = excluded.price,
      prep_minutes = excluded.prep_minutes,
      rating = excluded.rating
  `);
  db.exec("BEGIN");
  try {
    for (const r of DESSERT_RESTAURANTS) {
      upsertR.run(r.id, r.name, r.city, r.cuisine, r.description, r.lat, r.lng, r.rating, r.open_hours, r.is_open ? 1 : 0, r.price_band);
    }
    for (const d of DESSERT_DISHES) {
      upsertD.run(d.id, d.restaurant_id, d.name, d.veg_type, d.jain_friendly ? 1 : 0, d.spice_level, JSON.stringify(d.allergens), d.price, d.prep_minutes, d.rating);
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function seedCatalogIfNeeded(force = false): { restaurants: number; dishes: number; seeded: boolean } {
  const db = getDb();
  const existing = db.prepare("SELECT COUNT(*) as c FROM restaurants").get() as { c: number };
  if (existing.c >= 120 && !force) {
    const extraCount = (db.prepare("SELECT COUNT(*) as c FROM restaurants WHERE id LIKE 'R_DES_%'").get() as { c: number }).c;
    if (extraCount < DESSERT_RESTAURANTS.length) {
      seedExtraDessertShops(db);
    }
    const rCount = (db.prepare("SELECT COUNT(*) as c FROM restaurants").get() as { c: number }).c;
    const dCount = (db.prepare("SELECT COUNT(*) as c FROM dishes").get() as { c: number }).c;
    return { restaurants: rCount, dishes: dCount, seeded: extraCount < DESSERT_RESTAURANTS.length };
  }

  const restaurantsPath = path.join(config.dataDir, "restaurants.json");
  const dishesPath = path.join(config.dataDir, "dishes.json");
  const restaurants = JSON.parse(fs.readFileSync(restaurantsPath, "utf-8")) as RawRestaurant[];
  const dishes = JSON.parse(fs.readFileSync(dishesPath, "utf-8")) as RawDish[];

  const upsertRestaurant = db.prepare(`
    INSERT INTO restaurants (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      city = excluded.city,
      cuisine = excluded.cuisine,
      description = excluded.description,
      lat = excluded.lat,
      lng = excluded.lng,
      rating = excluded.rating,
      open_hours = excluded.open_hours,
      is_open = excluded.is_open,
      price_band = excluded.price_band
  `);

  const upsertDish = db.prepare(`
    INSERT INTO dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens_json, price, prep_minutes, rating)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      restaurant_id = excluded.restaurant_id,
      name = excluded.name,
      veg_type = excluded.veg_type,
      jain_friendly = excluded.jain_friendly,
      spice_level = excluded.spice_level,
      allergens_json = excluded.allergens_json,
      price = excluded.price,
      prep_minutes = excluded.prep_minutes,
      rating = excluded.rating
  `);

  db.exec("BEGIN");
  try {
    for (const r of restaurants) {
      upsertRestaurant.run(
        r.id,
        r.name,
        r.city,
        r.cuisine,
        r.description,
        r.lat,
        r.lng,
        r.rating,
        r.open_hours,
        r.is_open ? 1 : 0,
        r.price_band
      );
    }
    for (const d of dishes) {
      upsertDish.run(
        d.id,
        d.restaurant_id,
        d.name,
        d.veg_type,
        d.jain_friendly ? 1 : 0,
        d.spice_level,
        JSON.stringify(d.allergens || []),
        d.price,
        d.prep_minutes,
        d.rating
      );
    }
    seedDemoUsers(db);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  seedExtraDessertShops(db);
  const totalR = (db.prepare("SELECT COUNT(*) as c FROM restaurants").get() as { c: number }).c;
  const totalD = (db.prepare("SELECT COUNT(*) as c FROM dishes").get() as { c: number }).c;
  return { restaurants: totalR, dishes: totalD, seeded: true };
}

function seedDemoUsers(db: ReturnType<typeof getDb>): void {
  const demos = [
    {
      id: "user_demo_aarav",
      email: "aarav@twiggy.demo",
      name: "Aarav (Veg · No Peanut)",
      password: "Password123!",
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 500,
    },
    {
      id: "user_demo_meera",
      email: "meera@twiggy.demo",
      name: "Meera (Jain · No Gluten)",
      password: "Password123!",
      diet: "jain",
      allergens: ["gluten"],
      city: "Mumbai",
      budget: 450,
    },
    {
      id: "user_demo_rohan",
      email: "rohan@twiggy.demo",
      name: "Rohan (Non-Veg · No Shellfish)",
      password: "Password123!",
      diet: "nonveg",
      allergens: ["shellfish"],
      city: "Chennai",
      budget: 700,
    },
  ];

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (id, email, name, password_hash, password_salt, diet, allergens_json, city, address, lat, lng, budget, is_eval_user, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `);

  const now = new Date().toISOString();
  for (const u of demos) {
    const center = CITY_CENTERS[u.city] || CITY_CENTERS.Bengaluru;
    const { hash, salt } = hashPassword(u.password);
    insertUser.run(
      u.id,
      u.email,
      u.name,
      hash,
      salt,
      u.diet,
      JSON.stringify(u.allergens),
      u.city,
      center.defaultAddress,
      center.lat,
      center.lng,
      u.budget,
      now
    );
  }

  // Seed a past order preference for Aarav so G2 ("Your usual?") works out of the box
  const firstSafeDish = db
    .prepare(
      `SELECT d.id, d.name, d.restaurant_id, r.name as restaurant_name
       FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
       WHERE r.city = 'Bengaluru' AND r.is_open = 1 AND d.veg_type = 'veg'
         AND d.allergens_json NOT LIKE '%peanut%'
       ORDER BY d.rating DESC LIMIT 1`
    )
    .get() as { id: string; name: string; restaurant_id: string; restaurant_name: string } | undefined;

  if (firstSafeDish) {
    db.prepare(`
      INSERT OR IGNORE INTO user_preferences (user_id, dish_id, dish_name, restaurant_id, restaurant_name, order_count, last_ordered_at)
      VALUES (?, ?, ?, ?, ?, 4, ?)
    `).run(
      "user_demo_aarav",
      firstSafeDish.id,
      firstSafeDish.name,
      firstSafeDish.restaurant_id,
      firstSafeDish.restaurant_name,
      now
    );
  }
}

// Allow direct execution: npm run seed
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirectRun) {
  const result = seedCatalogIfNeeded(true);
  console.log(`Seeded Twiggy DB: ${result.restaurants} restaurants, ${result.dishes} dishes.`);
  closeDb();
}
