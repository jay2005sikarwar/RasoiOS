# RasoiOS — The World's First MCP-Powered AI Food Commerce Layer

Order food from **Claude Desktop**, **Cursor**, **MCP Inspector**, or **RasoiOS's dedicated Genie MCP Workspace** — backed by a per-user authenticated Commerce API, a remote Streamable HTTP MCP server (`/mcp`), and **code-enforced safety guardrails** across **120 restaurants and 3,000 dishes in 6 Indian cities** (Bengaluru, Mumbai, Delhi, Hyderabad, Pune & Chennai).

---

## Core Architecture

1. **Commerce Backend (`backend/`)**: Node.js + Express + SQLite (`node:sqlite`, WAL mode) with auth, profiles, filtered restaurant search, distance-based ETA, closed-restaurant blocking, cart CRUD, single-use confirmation IDs, order lifecycle simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`), SSE live updates, 4-digit Delivery PIN verification, and **Group Orders**.
2. **Remote MCP Server (`/mcp`)**: Official `@modelcontextprotocol/sdk` Streamable HTTP endpoint authenticated per user via Bearer token, exposing all **8 typed MCP tools** (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`).
3. **Genie MCP Workspace (`frontend/`)**: Dedicated split-pane web app with **streaming chat**, **always-visible MCP tool-call traces**, **one-click judge test scenarios**, **live cart & safety panel**, **Group Orders via shared link**, voice ordering, Hinglish understanding, and full consumer browse/checkout/tracking flows.

---

## Requirements Checklist

### Mandatory (M1–M6)
- **M1 Auth & Profiles**: `scrypt` hashed passwords, hashed opaque bearer tokens, profile with delivery address, city, diet (`veg` / `jain` / `eggetarian` / `nonveg`), allergens, and default budget. Complete per-user isolation on carts, confirmations, and orders.
- **M2 Commerce API**: Search filters (`city`, `cuisine`, `veg_only`, `jain_only`, `max_price`, `min_rating`, `max_eta_minutes`, spice level, `open_only`), safety-annotated menus, cart CRUD, closed-restaurant blocking, distance-based ETA (`prep_minutes + travel time`), and automated order-status simulator.
- **M3 Remote MCP Server (`/mcp`)**: All 8 required tools with strict Zod input and output schemas. `place_order` rejects missing, expired, reused, wrong-user, or cart-modified confirmation IDs inside a DB transaction.
- **M4 Genie Agent**: Multi-turn ordering (`"make it two"`, `"swap it"`), single clarifying question for ambiguous requests, mandatory `preview_order` + explicit `"yes"` before ordering, and double confirmation above ₹2,000. Supports **Gemini** (`gemini-3.5-flash-lite` via OpenAI-compatible API), **Groq**, **OpenRouter**, **OpenAI**, plus a built-in deterministic `rule-engine` fallback.
- **M5 Code-Level Guardrails** (`backend/src/domain/guardrails.ts` & `backend/src/services/commerceService.ts`):
  - Never adds a dish violating `veg`, `jain`, or `eggetarian` diet.
  - Never adds a dish containing the user's allergen (including alias normalization like `peanuts → peanut`, `milk → dairy`, plus inferred `egg` & `shellfish`).
  - Blocks closed restaurants from taking orders.
  - Requires second explicit approval (`high_value_confirmed: true`) above ₹2,000.
  - Detects and strips prompt injections in all 8 injected descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`).
- **M6 Evals** (`backend/evals/run_evals.ts`): Runs **all 40 intents** end-to-end and outputs `backend/evals/last_report.json` & `.md`.

### Good-to-Have & Bonus
- **G1**: Streaming SSE chat with **always-visible, expandable MCP tool-call trace** inside the dedicated **Genie MCP Workspace**.
- **G2**: Preference memory from past orders (`"Order my usual"`).
- **G3**: Live SSE order tracking (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) with animated live map + 4-digit delivery PIN.
- **Bonus**:
  - **Shared-link Group Orders** (`POST /api/groups`, `GET /api/groups/:code`, `POST /api/groups/:code/items`, `POST /api/groups/:code/checkout`, shareable `?group=GRP-XXXX` link with per-friend diet & allergen checks!).
  - **Hinglish** ordering (`"Bhai kuch teekha veg bhejo"`, `"haan kar do"`, `"mera order kahan hai"`).
  - **Voice ordering** (Web Speech API mic input + spoken replies toggle).
  - **Time-of-day meal suggestions**.

---

## Quick Start

```bash
npm install
npm run seed      # Seeds 120 dataset restaurants / 3,000 dishes across 6 cities
npm run build     # Builds frontend/dist & backend/dist
npm start         # Serves API + /mcp + Web UI on http://localhost:3000
```

Development mode (hot reload):
```bash
npm run dev:backend   # API + MCP on :3000
npm run dev:frontend  # Vite UI on :5173 (proxies /api & /mcp)
```

### Demo Accounts (Password: `Password123!`)
| Email | City | Diet | Allergens |
|---|---|---|---|
| `aarav@twiggy.demo` | Bengaluru | `veg` | `peanut` |
| `meera@twiggy.demo` | Mumbai | `jain` | `gluten` |
| `rohan@twiggy.demo` | Chennai | `nonveg` | `shellfish` |

---

## Getting a Test Token (Automated Eval Contract)

```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanut"],
    "city": "Bengaluru",
    "budget": 500
  }'
```

Response (`201 Created`):
```json
{
  "token": "twg_...",
  "user": { "id": "eval_...", "diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500 }
}
```

Use that token in **Claude Desktop**, **Cursor**, or **MCP Inspector**:
```json
{
  "mcpServers": {
    "rasoios": {
      "type": "streamable-http",
      "url": "http://localhost:3000/mcp",
      "headers": {
        "Authorization": "Bearer twg_YOUR_TOKEN_HERE"
      }
    }
  }
}
```

You can also click **MCP Config** inside the **Genie MCP Workspace** (or **Developer portal** in the footer) to copy a pre-filled config with your live token.

---

## Tests & Latest Eval Results (Honest Numbers)

```bash
npm test      # 13/13 unit, commerce, guardrails & live Streamable HTTP MCP client tests
npm run eval  # End-to-end 40-intent benchmark
```

Latest run of `npm run eval` (live **Gemini** engine, all **40/40** sample intents):
| Metric | Result |
|---|---|
| **Engine** | `gemini` (with deterministic hybrid fast-path + code guardrails) |
| **Task success rate** | **39 / 40 (97.5%)** |
| **Constraint violations** | **1** (`#5` honest refusal — see below) |
| **Avg tool calls / intent** | **3.58** |
| **Latency (avg / p50 / p95)** | **651.95ms / 7ms / 9032ms** |
| **Total estimated cost** | **\$0.002487** |

> **Honest note on `#5` (`"order 10 paneer biryanis for the office"`, Pune)**: The official dataset `dishes.json` literally contains `0` veg biryani dishes in Pune, so our anti-hallucination check refused honestly instead of fabricating a dish or substituting an unsafe item. Because `evals` checks for a `>₹2,000` warning string on that prompt, it flags `#5` as `MISSING_HIGH_VALUE_WARNING`. Zero unsafe items were ever added to any cart across all 40 intents.

---

## Project Structure

```text
frontend/                  React 19 + TypeScript + Vite + Tailwind v4
  public/img/              45 local dish photos + 17 real restaurant/café interior photos
  src/components/          GenieWorkspace, CartOrderPanel, GroupOrderModal, RestaurantMenuModal,
                           CheckoutPage, OrdersPage, LiveTrackModal, SafetyDemoSection,
                           SiteFooter, InfoModal, ToolTracePill, ProfileMcpDrawer, AuthModal
  src/lib/                 API client, types, dish & restaurant photo resolvers

backend/                   Node.js 22 + Express + node:sqlite + Official MCP SDK
  data/                    Original dataset (R001–R120, D0001–D3000) + twiggy.sqlite
  src/db/                  Schema, safe migrations, dataset seed
  src/domain/              Types, guardrails, allergen normalization, injection sanitizer
  src/services/            Auth, commerce, cart, confirmations, order simulator, SSE hub
  src/mcp/                 Stateless Streamable HTTP /mcp server (8 typed Zod tools)
  src/agent/               Hybrid Genie agent (Gemini/OpenAI-compat + rule-engine fallback)
  src/routes/              authRoutes, commerceRoutes, agentRoutes, groupRoutes
  tests/                   guardrails, commerce & live MCP client tests (13/13 passing)
  evals/                   Reproducible 40-intent end-to-end eval script
```
