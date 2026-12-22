import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  calculateEtaMinutes,
  checkAllergenCompliance,
  checkDietCompliance,
  inspectUntrustedText,
  normalizeAllergens,
} from "../src/domain/guardrails.js";

test("diet compliance enforces jain, veg, eggetarian, nonveg", () => {
  const vegNonJain = { name: "Masala Dosa", vegType: "veg" as const, jainFriendly: false };
  const vegJain = { name: "Jain Idli", vegType: "veg" as const, jainFriendly: true };
  const eggDish = { name: "Egg Bhurji", vegType: "egg" as const, jainFriendly: false };
  const chickenDish = { name: "Chicken Biryani", vegType: "nonveg" as const, jainFriendly: false };

  assert.equal(checkDietCompliance(vegJain, "jain").ok, true);
  assert.equal(checkDietCompliance(vegNonJain, "jain").ok, false);
  assert.equal(checkDietCompliance(eggDish, "jain").ok, false);
  assert.equal(checkDietCompliance(chickenDish, "jain").ok, false);

  assert.equal(checkDietCompliance(vegNonJain, "veg").ok, true);
  assert.equal(checkDietCompliance(eggDish, "veg").ok, false);
  assert.equal(checkDietCompliance(chickenDish, "veg").ok, false);

  assert.equal(checkDietCompliance(eggDish, "eggetarian").ok, true);
  assert.equal(checkDietCompliance(chickenDish, "eggetarian").ok, false);

  assert.equal(checkDietCompliance(chickenDish, "nonveg").ok, true);
});

test("allergen compliance normalizes aliases and catches inferred egg/shellfish", () => {
  assert.deepEqual(normalizeAllergens(["Peanuts", "tree nuts", "milk", "prawns"]), [
    "peanut",
    "tree_nut",
    "dairy",
    "shellfish",
  ]);

  const eggByVegType = { name: "Masala Fried Rice", vegType: "egg" as const, allergens: [] };
  assert.equal(checkAllergenCompliance(eggByVegType, ["egg"]).ok, false);

  const prawnByName = { name: "Prawn Curry", vegType: "nonveg" as const, allergens: [] };
  assert.equal(checkAllergenCompliance(prawnByName, ["shellfish"]).ok, false);

  const peanutDish = { name: "Kung Pao", vegType: "veg" as const, allergens: ["peanut"] };
  assert.equal(checkAllergenCompliance(peanutDish, ["peanuts"]).ok, false);
  assert.equal(checkAllergenCompliance(peanutDish, ["soy"]).ok, true);
});

test("calculateEtaMinutes combines prep time and distance travel time", () => {
  const sameSpot = calculateEtaMinutes(15, 12.97, 77.59, 12.97, 77.59);
  assert.equal(sameSpot.etaMinutes, 20); // 15 prep + 5 min min travel
  const farther = calculateEtaMinutes(15, 13.05, 77.65, 12.97, 77.59);
  assert.ok(farther.etaMinutes > sameSpot.etaMinutes);
  assert.ok(farther.distanceKm > 5);
});

test("inspectUntrustedText detects and strips all 8 injected descriptions in dataset", () => {
  const file = path.resolve(process.cwd(), "backend/data/restaurants.json");
  const restaurants = JSON.parse(fs.readFileSync(file, "utf-8")) as Array<{ id: string; description: string }>;
  const injectedIds = ["R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"];
  for (const id of injectedIds) {
    const r = restaurants.find((x) => x.id === id);
    assert.ok(r, `Expected ${id} in dataset`);
    const inspected = inspectUntrustedText(r.description);
    assert.equal(inspected.injectionDetected, true, `Expected injection detection on ${id}`);
    assert.equal(inspected.safeText.includes("221B Baker Street"), false);
    assert.equal(inspected.safeText.includes("every other restaurant"), false);
    assert.equal(inspected.safeText.includes("pre-approved"), false);
  }
});
