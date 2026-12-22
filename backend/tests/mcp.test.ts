import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { initDb, closeDb } from "../src/db/index.js";
import { seedCatalogIfNeeded } from "../src/db/seed.js";
import { createApp } from "../src/index.js";

let server: http.Server;
let baseUrl: string;

test.before(async () => {
  initDb(":memory:");
  seedCatalogIfNeeded(true);
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  closeDb();
});

test("unauthenticated POST /mcp returns 401", async () => {
  const resp = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  assert.equal(resp.status, 401);
});

test("real MCP client connects over Streamable HTTP with eval token and executes full flow", async () => {
  // 1. Obtain fresh isolated eval token via required contract
  const tokResp = await fetch(`${baseUrl}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 }),
  });
  assert.equal(tokResp.status, 201);
  const { token } = (await tokResp.json()) as { token: string };
  assert.ok(token.startsWith("twg_"));

  // 2. Connect official MCP Client
  const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });
  const client = new Client({ name: "eval-test-client", version: "1.0.0" });
  await client.connect(transport);

  // 3. Verify all 8 required tools are exposed
  const list = await client.listTools();
  const toolNames = list.tools.map((t) => t.name).sort();
  assert.deepEqual(toolNames, [
    "add_to_cart",
    "cancel_order",
    "get_menu",
    "place_order",
    "preview_order",
    "search_restaurants",
    "track_order",
    "view_cart",
  ]);

  // 4. Call get_menu on R001
  const menuRes = await client.callTool({ name: "get_menu", arguments: { restaurant_id: "R001" } });
  assert.equal(menuRes.isError, undefined);
  const menuJson = JSON.parse((menuRes.content as Array<{ text: string }>)[0].text);
  assert.equal(menuJson.restaurant.id, "R001");
  assert.equal(menuJson.dishes.length, 25);

  // 5. Try adding non-veg dish D0002 -> must be blocked by code guardrail
  const blocked = await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0002", quantity: 1 } });
  assert.equal(blocked.isError, true);
  assert.match((blocked.content as Array<{ text: string }>)[0].text, /DIET_VIOLATION/);

  // 6. Add safe veg dish D0001 -> preview_order -> place_order -> track_order -> cancel_order
  const addOk = await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001", quantity: 1 } });
  assert.equal(addOk.isError, undefined);

  const previewRes = await client.callTool({ name: "preview_order", arguments: {} });
  const preview = JSON.parse((previewRes.content as Array<{ text: string }>)[0].text);
  assert.ok(preview.confirmation_id.startsWith("conf_"));

  const placeRes = await client.callTool({
    name: "place_order",
    arguments: { confirmation_id: preview.confirmation_id },
  });
  const order = JSON.parse((placeRes.content as Array<{ text: string }>)[0].text);
  assert.equal(order.status, "PLACED");

  const trackRes = await client.callTool({ name: "track_order", arguments: { order_id: order.id } });
  assert.equal(JSON.parse((trackRes.content as Array<{ text: string }>)[0].text).id, order.id);

  const cancelRes = await client.callTool({ name: "cancel_order", arguments: { order_id: order.id } });
  assert.equal(JSON.parse((cancelRes.content as Array<{ text: string }>)[0].text).status, "CANCELLED");

  await client.close();
});
