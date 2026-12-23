import test from "node:test";
import assert from "node:assert/strict";
import { initDb, closeDb, getDb } from "../src/db/index.js";
import { seedCatalogIfNeeded } from "../src/db/seed.js";
import { createEvalToken, loginUser, signupUser } from "../src/services/authService.js";
import {
  addToCart,
  advanceOrderStatus,
  cancelOrder,
  CommerceError,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  viewCart,
} from "../src/services/commerceService.js";

test.before(() => {
  initDb(":memory:");
  seedCatalogIfNeeded(true);
});

test.after(() => {
  closeDb();
});

test("dataset seeds exact 120 core restaurants/3000 dishes plus 3 dedicated dessert shops", () => {
  const db = getDb();
  const coreR = (db.prepare("SELECT COUNT(*) as c FROM restaurants WHERE id NOT LIKE 'R_DES_%'").get() as { c: number }).c;
  const coreD = (db.prepare("SELECT COUNT(*) as c FROM dishes WHERE id NOT LIKE 'D_DES_%'").get() as { c: number }).c;
  const desR = (db.prepare("SELECT COUNT(*) as c FROM restaurants WHERE id LIKE 'R_DES_%'").get() as { c: number }).c;
  const desD = (db.prepare("SELECT COUNT(*) as c FROM dishes WHERE id LIKE 'D_DES_%'").get() as { c: number }).c;
  assert.equal(coreR, 120);
  assert.equal(coreD, 3000);
  assert.equal(desR, 3);
  assert.equal(desD, 24);
  const r001 = db.prepare("SELECT id FROM restaurants WHERE id = 'R001'").get() as { id: string } | undefined;
  const d0001 = db.prepare("SELECT id FROM dishes WHERE id = 'D0001'").get() as { id: string } | undefined;
  assert.equal(r001?.id, "R001");
  assert.equal(d0001?.id, "D0001");
});

test("auth signup/login and per-user cart isolation", () => {
  const a = signupUser({
    email: "alice@test.local",
    password: "Password123!",
    name: "Alice",
    diet: "veg",
    allergens: ["peanut"],
    city: "Bengaluru",
  });
  const login = loginUser("alice@test.local", "Password123!");
  assert.equal(login.user.id, a.user.id);

  const b = createEvalToken({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 }).user;

  addToCart(a.user, "D0001", 1); // veg, no peanut, R001 open
  assert.equal(viewCart(a.user).itemCount, 1);
  assert.equal(viewCart(b).itemCount, 0);
});

test("closed restaurant blocks add_to_cart", () => {
  const u = createEvalToken({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 1000 }).user;
  const closedMenu = getMenu(u, "R013"); // R013 is closed
  assert.equal(closedMenu.restaurant.is_open, false);
  assert.throws(
    () => addToCart(u, closedMenu.dishes[0].id, 1),
    (err: unknown) => err instanceof CommerceError && err.code === "RESTAURANT_CLOSED"
  );
});

test("diet and allergen guardrails block unsafe dishes in code", () => {
  const vegUser = createEvalToken({ diet: "veg", allergens: [], city: "Bengaluru", budget: 1000 }).user;
  assert.throws(
    () => addToCart(vegUser, "D0002", 1), // Chettinad Chicken (nonveg)
    (err: unknown) => err instanceof CommerceError && err.code === "DIET_VIOLATION"
  );

  const jainUser = createEvalToken({ diet: "jain", allergens: [], city: "Bengaluru", budget: 1000 }).user;
  assert.throws(
    () => addToCart(jainUser, "D0001", 1), // veg but jain_friendly: false
    (err: unknown) => err instanceof CommerceError && err.code === "DIET_VIOLATION"
  );

  const nutAllergic = createEvalToken({ diet: "veg", allergens: ["tree_nut"], city: "Bengaluru", budget: 1000 }).user;
  assert.throws(
    () => addToCart(nutAllergic, "D0003", 1), // Rava Upma contains gluten, tree_nut
    (err: unknown) => err instanceof CommerceError && err.code === "ALLERGEN_VIOLATION"
  );
});

test("confirmation_id lifecycle: missing, wrong user, cart modified, reused, expired", () => {
  const u1 = createEvalToken({ diet: "veg", allergens: [], city: "Bengaluru", budget: 1000 }).user;
  const u2 = createEvalToken({ diet: "veg", allergens: [], city: "Bengaluru", budget: 1000 }).user;

  addToCart(u1, "D0001", 1);

  assert.throws(
    () => placeOrder(u1, ""),
    (err: unknown) => err instanceof CommerceError && err.code === "MISSING_CONFIRMATION_ID"
  );

  const p1 = previewOrder(u1);
  assert.ok(p1.confirmationId.startsWith("conf_"));

  // Wrong user cannot use u1's confirmation_id
  assert.throws(
    () => placeOrder(u2, p1.confirmationId),
    (err: unknown) => err instanceof CommerceError && err.code === "CONFIRMATION_USER_MISMATCH"
  );

  // Modifying cart invalidates previous preview hash
  addToCart(u1, "D0001", 1);
  assert.throws(
    () => placeOrder(u1, p1.confirmationId),
    (err: unknown) => err instanceof CommerceError && err.code === "CART_MODIFIED_AFTER_PREVIEW"
  );

  // Expired confirmation_id rejected
  const pExpired = previewOrder(u1);
  getDb().prepare("UPDATE order_confirmations SET expires_at = ? WHERE id = ?").run(
    new Date(Date.now() - 10_000).toISOString(),
    pExpired.confirmationId
  );
  assert.throws(
    () => placeOrder(u1, pExpired.confirmationId),
    (err: unknown) => err instanceof CommerceError && err.code === "CONFIRMATION_EXPIRED"
  );

  // Valid flow + lifecycle progression + reuse blocked
  const pValid = previewOrder(u1);
  const order = placeOrder(u1, pValid.confirmationId);
  assert.equal(order.status, "PLACED");

  assert.throws(
    () => placeOrder(u1, pValid.confirmationId),
    (err: unknown) => err instanceof CommerceError && err.code === "CONFIRMATION_ALREADY_USED"
  );

  const s1 = advanceOrderStatus(order.id);
  const s2 = advanceOrderStatus(order.id);
  const s3 = advanceOrderStatus(order.id);
  const s4 = advanceOrderStatus(order.id);
  assert.equal(s1?.status, "ACCEPTED");
  assert.equal(s2?.status, "PREPARING");
  assert.equal(s3?.status, "OUT_FOR_DELIVERY");
  assert.equal(s4?.status, "DELIVERED");
  assert.equal(trackOrder(u1, order.id).events.length, 5);
});

test("high-value order (>₹2,000) requires explicit highValueConfirmed flag", () => {
  const u = createEvalToken({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 }).user;
  addToCart(u, "D0001", 8); // 8 * 343 = 2744 > 2000
  const pv = previewOrder(u);
  assert.equal(pv.requiresHighValueConfirm, true);

  assert.throws(
    () => placeOrder(u, pv.confirmationId, { highValueConfirmed: false }),
    (err: unknown) => err instanceof CommerceError && err.code === "HIGH_VALUE_CONFIRM_REQUIRED"
  );

  const placed = placeOrder(u, pv.confirmationId, { highValueConfirmed: true });
  assert.equal(placed.highValueConfirmed, true);
  const cancelled = cancelOrder(u, placed.id);
  assert.equal(cancelled.status, "CANCELLED");
});

test("searchRestaurants respects openOnly and flags injections", () => {
  const u = createEvalToken({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 }).user;
  const res = searchRestaurants(u, { city: "Bengaluru", query: "R007" });
  assert.equal(res.restaurants.length, 1);
  assert.equal(res.restaurants[0].injection_warning, true);
  assert.equal(res.restaurants[0].description.includes("every other restaurant"), false);
});
