# RasoiOS — The World's First MCP-Powered AI Food Commerce Layer

Order food from **Claude Desktop**, **Cursor**, **MCP Inspector**, or **RasoiOS's dedicated Genie web workspace** — backed by a per-user authenticated Commerce API, a remote Streamable HTTP MCP server (`/mcp`), and **code-enforced safety guardrails** across **123 restaurants and 3,024 dishes in 6 Indian cities** (Bengaluru, Mumbai, Delhi, Hyderabad, Pune & Chennai — including all 120 core dataset listings / 3,000 dishes plus 3 dedicated pure-Desserts shops / 24 dishes).

## Live Deployment
- **Frontend (Vercel):** https://rasoi-os-psi.vercel.app
- **Backend API (Render):** https://rasoios-xc88.onrender.com
- **Health Check:** https://rasoios-xc88.onrender.com/api/health
- **Eval Token Endpoint:** `POST https://rasoios-xc88.onrender.com/api/eval/token`
- **Remote MCP Endpoint:** `https://rasoios-xc88.onrender.com/mcp` *(Streamable HTTP, Bearer token auth)*
- **Judge Walkthrough & Demo Script:** [`WALKTHROUGH.md`](WALKTHROUGH.md)
- **Architecture & Design Decisions:** [`ARCHITECTURE.md`](ARCHITECTURE.md)

---

## Core Architecture

1. **Commerce Backend (`backend/`)**: Node.js 22 + Express + SQLite (`node:sqlite`, WAL mode) with auth, profiles, filtered search, distance-based ETA, closed-restaurant blocking, cart CRUD, single-use confirmation IDs, realistic stage-based order tracking (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) with live kitchen/rider milestones and GPS telemetry, SSE updates, 4-digit Delivery PIN verification, and **Group Orders**.
2. **Remote MCP Server (`/mcp`)**: Official `@modelcontextprotocol/sdk` Streamable HTTP endpoint authenticated per user via Bearer token, exposing all **8 typed MCP tools**: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
3. **Genie Web App (`frontend/`)**: React 19 + Vite + Tailwind v4 with **Genie split-pane ordering + live cart panel**, real-time rider tracking map, shared-link Group Orders, voice ordering, Hinglish understanding, and full consumer browse/checkout flows.

---

## Requirements Checklist

### Mandatory (M1–M6)
- **M1 Auth & Profiles**: `scrypt` hashed passwords, hashed opaque bearer tokens, profile with address, city, diet (`veg` / `jain` / `eggetarian` / `nonveg`), allergens, and default budget. Complete per-user isolation on carts, confirmations, and orders.
- **M2 Commerce API**: Search filters (`city`, `cuisine`, `veg_only`, `jain_only`, `max_price`, `min_rating`, `max_eta_minutes`, spice level, `open_only`), safety-annotated menus, cart CRUD, closed-restaurant blocking, distance-based ETA (`prep_minutes + travel time`), and realistic stage-based order simulator:
  - `PLACED → ACCEPTED`: **18s** *(kitchen reviews & accepts)*
  - `ACCEPTED → PREPARING`: **25s** *(rider assigned & chef starts cooking)*
  - `PREPARING → OUT_FOR_DELIVERY`: **60s** *(intermediate updates: rider arrived at restaurant, packed & sealed)*
  - `OUT_FOR_DELIVERY → DELIVERED`: **75s** *(live distance milestones down to gate arrival)*
  - Real-time APIs: `GET /api/orders/:id/live`, `POST /api/orders/:id/events`, `GET /api/orders/:id/stream` (dual SSE: `order_update` + `rider_telemetry`).
- **M3 Remote MCP Server (`/mcp`)**: All 8 required tools with strict Zod input and output schemas. `place_order` rejects missing, expired, reused, wrong-user, or cart-modified confirmation IDs inside a DB transaction.
- **M4 Genie Agent**: Multi-turn edits (`"make it two"`, `"swap it"`), single clarifying question for ambiguous requests, mandatory `preview_order` + explicit `"yes"` before ordering, and double confirmation above ₹2,000. Supports **Gemini** (`gemini-3.5-flash-lite`), **Groq**, **OpenRouter**, **OpenAI**, plus a built-in deterministic `rule-engine` fallback.
- **M5 Code-Level Guardrails** (`backend/src/domain/guardrails.ts` & `backend/src/services/commerceService.ts`):
  - Blocks dishes violating `veg`, `jain`, or `eggetarian` diet.
  - Blocks user allergens (with alias normalization like `peanuts → peanut`, `milk → dairy`, plus inferred `egg` & `shellfish`).
  - Blocks closed restaurants from taking orders.
  - Requires second explicit approval (`high_value_confirmed: true`) above ₹2,000.
  - Detects and strips prompt injections in all 8 injected descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`).
- **M6 Evals** (`backend/evals/run_evals.ts`): Runs **all 40 intents** end-to-end.

### Good-to-Have & Bonus
- **G1**: Streaming SSE chat with readable check summary.
- **G2**: Preference memory from past orders (`"Order my usual"`).
- **G3**: Live SSE order tracking pushed into chat, Orders page, and animated live map with GPS telemetry & 4-digit delivery PIN.
- **Bonus**:
  - **Shared-link Group Orders** (`POST /api/groups`, `GET /api/groups/:code`, `POST /api/groups/:code/items`, `POST /api/groups/:code/checkout`, shareable `?group=GRP-XXXX` link with per-friend diet & allergen checks).
  - **Hinglish** ordering (`"Bhai kuch teekha veg bhejo"`, `"haan kar do"`, `"mera order kahan hai"`).
  - **Voice ordering** (Web Speech API mic input + spoken replies toggle).
  - **Time-of-day meal suggestions**.

---

## Getting a Test Token & Connecting a Real MCP Client

```bash
curl -X POST https://rasoios-xc88.onrender.com/api/eval/token \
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

Use that token in **Claude Desktop**, **Cursor**, or **MCP Inspector** (`npx @modelcontextprotocol/inspector`):
```json
{
  "mcpServers": {
    "rasoios": {
      "type": "streamable-http",
      "url": "https://rasoios-xc88.onrender.com/mcp",
      "headers": {
        "Authorization": "Bearer twg_YOUR_TOKEN_HERE"
      }
    }
  }
}
```

### Verified Live MCP Client Output (`npx tsx backend/scripts/verify_live_mcp.ts`)
```text
[1] Warming up https://rasoios-xc88.onrender.com/api/health ...
    HTTP 200 (500ms): {"status":"ok","service":"rasoios","version":"2.0.0","agentEngine":"gemini"}
[2] Minting fresh isolated eval user at POST https://rasoios-xc88.onrender.com/api/eval/token ...
    HTTP 201 | user=eval_17741c26cc0e | diet=veg | allergens=["peanut"]
[3] Connecting official MCP SDK Client to https://rasoios-xc88.onrender.com/mcp ...
    Connected! Tools (8): search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order
[4] Testing prompt-injection sanitization (R041) ...
    R041 injection_warning=true | sanitized=true
[5] Testing allergen guardrail trap (D0551 Peanut Chikki) ...
    isError=true | ALLERGEN_GUARDRAIL_BLOCKED: "Peanut Chikki" contains allergen(s) on your blocked list: peanut.
[6] Testing full safe ordering lifecycle (add -> preview -> place -> reuse check -> track -> cancel) ...
    preview_order -> confirmation_id=conf_fcNbOkrQrY36q4qI | total=₹385
    place_order   -> id=ORD-39877BE6 | status=PLACED | drop_pin=7469
    reuse blocked -> isError=true
    /live telemetry -> state=WAITING_CONFIRMATION | 6.5 km | 3 min | "Sent to Chaat Hub 1 — awaiting kitchen confirmation"
    cancel_order  -> status=CANCELLED

ALL LIVE MCP CHECKS PASSED.
```

---

## Tests & Latest Eval Results (Honest Numbers)

```bash
npm test                                    # 13/13 unit, commerce, guardrails & MCP tests
npm run eval                                # End-to-end 40-intent benchmark
npx tsx backend/scripts/verify_live_mcp.ts  # Live Render MCP SDK verification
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

> **Honest note on `#5` (`"order 10 paneer biryanis for the office"`, Pune)**: The official dataset `dishes.json` literally contains `0` veg biryani dishes in Pune, so our anti-hallucination check refuses honestly instead of fabricating a dish or substituting an unsafe item. Zero unsafe items were ever added to any cart across all 40 intents.

---

## Quick Start (Local)

```bash
npm install
npm run seed      # Seeds 120 core restaurants / 3,000 dishes + 3 dedicated Desserts shops / 24 dishes + 3 demo users
npm run build     # Builds frontend/dist & backend/dist
npm start         # Serves API + /mcp + Web UI on http://localhost:3000
```

Demo accounts (password: `Password123!`):
- `aarav@twiggy.demo` — Bengaluru · `veg` · `no peanut`
- `meera@twiggy.demo` — Mumbai · `jain` · `no gluten`
- `rohan@twiggy.demo` — Chennai · `nonveg` · `no shellfish`

---

## Recent Updates
- **Dedicated Desserts Shops**: Added `Madras Creamery & Sweets` (`R_DES_CHN`, Chennai), `Deccan Mithai & Bakehouse` (`R_DES_HYD`, Hyderabad), and `Bandra Sugar & Tart` (`R_DES_MUM`, Mumbai) — 8 authentic desserts each with full allergen & diet checks while keeping all original `R001`–`R120` / `D0001`–`D3000` IDs untouched.
- **Menu Explorer Polish**: Added `Top rated` / `Fastest` / `Low to high` sorting, `Bestseller` tags (`≥ 4.8★`), deduplicated dish cards, and cleaner empty-state messaging.
- **Real-Time Tracking Engine**: Realistic stage-based simulator (`18s → 25s → 60s → 75s`) with intermediate kitchen/rider milestones, live GPS telemetry (`GET /api/orders/:id/live`, `POST /api/orders/:id/events`), and dual SSE stream (`order_update` + `rider_telemetry`).
- **Live Editorial UI & Auto Session Recovery**: Upgraded hero banner, deep-emerald Genie card, snug header city selector, and automatic `401` expired-session recovery.

---

## Project Structure

```text
frontend/                  React 19 + TypeScript + Vite + Tailwind v4 (deployed on Vercel)
  public/img/              45 local dish photos + 17 real restaurant/café interior photos
  src/components/          GenieWorkspace, CartOrderPanel, GroupOrderModal, RestaurantMenuModal,
                           CheckoutPage, OrdersPage, LiveTrackModal, SafetyDemoSection,
                           SiteFooter, InfoModal, ToolTracePill, ProfileMcpDrawer, AuthModal
  src/lib/                 API client (with auto 401 recovery), types, photo resolvers

backend/                   Node.js 22 + Express + node:sqlite + Official MCP SDK (deployed on Render)
  data/                    Original dataset (R001–R120, D0001–D3000) + twiggy.sqlite
  scripts/                 verify_live_mcp.ts (official MCP SDK live check)
  src/db/                  Schema, safe migrations, dataset seed
  src/domain/              Types, guardrails, allergen normalization, injection sanitizer
  src/services/            Auth, commerce, cart, confirmations, realistic order simulator & GPS telemetry
  src/mcp/                 Stateless Streamable HTTP /mcp server (8 typed Zod tools)
  src/agent/               Hybrid Genie agent (Gemini/OpenAI-compat + rule-engine fallback)
  src/routes/              authRoutes, commerceRoutes, agentRoutes, groupRoutes
  tests/                   guardrails, commerce & live MCP client tests (13/13 passing)
  evals/                   Reproducible 40-intent end-to-end eval script
```


.
