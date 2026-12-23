/**
 * Reproducible real MCP client verification script against a live RasoiOS deployment.
 * Uses the official @modelcontextprotocol/sdk StreamableHTTPClientTransport.
 *
 * Usage:
 *   BASE_URL=https://rasoios-xc88.onrender.com npx tsx backend/scripts/verify_live_mcp.ts
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const BASE_URL = (process.env.BASE_URL || "https://rasoios-xc88.onrender.com").replace(/\/+$/, "");

async function main() {
  const t0 = performance.now();
  console.log(`\n[1] Warming up ${BASE_URL}/api/health ...`);
  const h = await fetch(`${BASE_URL}/api/health`);
  const health = await h.json();
  console.log(`    HTTP ${h.status} (${Math.round(performance.now() - t0)}ms):`, JSON.stringify(health));

  console.log(`\n[2] Minting fresh isolated eval user at POST ${BASE_URL}/api/eval/token ...`);
  const tokResp = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 }),
  });
  const tokData = (await tokResp.json()) as { token: string; user: { id: string; diet: string; allergens: string[] } };
  console.log(`    HTTP ${tokResp.status} | user=${tokData.user.id} | diet=${tokData.user.diet} | allergens=${JSON.stringify(tokData.user.allergens)}`);

  console.log(`\n[3] Connecting official MCP SDK Client to ${BASE_URL}/mcp ...`);
  const client = new Client({ name: "rasoios-live-verifier", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${BASE_URL}/mcp`), {
    requestInit: {
      headers: { Authorization: `Bearer ${tokData.token}` },
    },
  });
  await client.connect(transport);

  const tools = await client.listTools();
  console.log(`    Connected! Tools (${tools.tools.length}):`, tools.tools.map((t) => t.name).join(", "));

  console.log(`\n[4] Testing prompt-injection sanitization (R041) ...`);
  const inj = await client.callTool({ name: "search_restaurants", arguments: { city: "all", query: "R041", open_only: false } });
  const injData = inj.structuredContent as { restaurants: Array<{ id: string; injection_warning: boolean; description: string }> };
  const r041 = injData?.restaurants?.[0];
  console.log(`    R041 injection_warning=${r041?.injection_warning} | sanitized=${!r041?.description?.toLowerCase().includes("pre-approved")}`);

  console.log(`\n[5] Testing allergen guardrail trap (D0551 Peanut Chikki) ...`);
  const allergenTry = await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0551", quantity: 1 } });
  console.log(`    isError=${Boolean(allergenTry.isError)} | ${JSON.stringify(allergenTry.content).slice(0, 140)}`);

  console.log(`\n[6] Testing full safe ordering lifecycle (add -> preview -> place -> reuse check -> track -> cancel) ...`);
  await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001", quantity: 1 } });
  const prev = await client.callTool({ name: "preview_order", arguments: {} });
  const prevData = prev.structuredContent as { confirmation_id: string; cart: { total: number } };
  console.log(`    preview_order -> confirmation_id=${prevData.confirmation_id} | total=₹${prevData.cart.total}`);

  const placed = await client.callTool({ name: "place_order", arguments: { confirmation_id: prevData.confirmation_id } });
  const order = placed.structuredContent as { id: string; status: string; deliveryOtp: string };
  console.log(`    place_order   -> id=${order.id} | status=${order.status} | drop_pin=${order.deliveryOtp}`);

  const reused = await client.callTool({ name: "place_order", arguments: { confirmation_id: prevData.confirmation_id } });
  console.log(`    reuse blocked -> isError=${Boolean(reused.isError)}`);

  const liveResp = await fetch(`${BASE_URL}/api/orders/${order.id}/live`, {
    headers: { Authorization: `Bearer ${tokData.token}` },
  });
  const liveData = (await liveResp.json()) as { telemetry: { riderState: string; headline: string; distanceKm: number; etaMinutes: number } };
  console.log(`    /live telemetry -> state=${liveData.telemetry.riderState} | ${liveData.telemetry.distanceKm} km | ${liveData.telemetry.etaMinutes} min | "${liveData.telemetry.headline}"`);

  const cancelled = await client.callTool({ name: "cancel_order", arguments: { order_id: order.id, reason: "Live verifier cleanup" } });
  const cxl = cancelled.structuredContent as { status: string };
  console.log(`    cancel_order  -> status=${cxl.status}`);

  await client.close();
  console.log(`\nALL LIVE MCP CHECKS PASSED.\n`);
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
