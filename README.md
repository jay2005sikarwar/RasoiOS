<<<<<<< HEAD
# RasoiOS — The World's First MCP-Powered AI Food Commerce Layer

Order food from **Claude Desktop**, **Cursor**, **MCP Inspector**, or **RasoiOS's dedicated Genie MCP Workspace** — backed by a per-user authenticated Commerce API, a remote Streamable HTTP MCP server (`/mcp`), and **code-enforced safety guardrails** across **120 restaurants and 3,000 dishes in 6 Indian cities** (Bengaluru, Mumbai, Delhi, Hyderabad, Pune & Chennai).

## Live Deployment
- **Frontend (Vercel)**: https://rasoi-os-psi.vercel.app
- **Backend API (Render)**: https://rasoios-xc88.onrender.com
- **Health Check**: https://rasoios-xc88.onrender.com/api/health
- **Eval Token Endpoint**: `POST https://rasoios-xc88.onrender.com/api/eval/token`
- **Remote MCP Endpoint**: `https://rasoios-xc88.onrender.com/mcp` *(Streamable HTTP, Bearer token auth)*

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
=======
# 🧞‍♂️ RasoiOS

> **A smart, safety-first AI food delivery platform built around the Model Context Protocol (MCP).**

Twiggy Genie enables users to search restaurants, inspect menus, build carts, preview orders, place orders, track live delivery progress, and cancel orders safely—either through Twiggy’s own streaming web chat or **any external MCP-compatible AI assistant** (Claude, ChatGPT, Cursor, MCP Inspector).

---

## 📊 Key Highlights

| Metric | Value |
| :--- | :--- |
| **Restaurants Seeded** | 120 (preserving original dataset IDs) |
| **Dishes Seeded** | 3,000 |
| **Cities Covered** | 7 (Bengaluru, Mumbai, Delhi, Mathura, Hyderabad, Pune, Chennai) |
| **MCP Tools Exposed** | 8 typed tools via Streamable HTTP |
| **Automated Tests** | 13 / 13 passed (100%) |
| **40-Intent Eval** | 40 / 40 passed (0 constraint violations) |
| **Avg Latency (Rule Engine)** | 8 ms (zero API cost) |

---

## 🏗️ What Was Built

### 1. Commerce Backend & User Profiles
* **Full Dataset Integration:** 120 restaurants and 3,000 dishes loaded into SQLite with relational integrity.
* **User Accounts & Isolation:** Secure signup, login, logout, and isolated carts, order histories, and confirmation records per user.
* **Rich User Profiles:** Editable preferences including diet (`veg`, `jain`, `eggetarian`, `non-veg`), allergen blocklists (`peanut`, `dairy`, `gluten`, `soy`, `shellfish`, `egg`, `tree nut`), city, delivery address, and default budget.
* **Smart Filtering & ETA:** Filter by city, cuisine, diet, price, rating, spice level, open status, and dynamically calculated delivery ETA (prep time + distance travel time).
* **Live Order Simulator:** Automated status lifecycle progression with real-time updates:
  `PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`

---

### 2. Remote MCP Server (`/mcp`)
* **Standardized Connectivity:** A Streamable HTTP MCP endpoint authenticated per user via Bearer tokens—connects seamlessly to Claude, ChatGPT, Cursor, or MCP Inspector.
* **8 Typed Tools:**
  1. Search Restaurants
  2. View Menu (safety-annotated)
  3. Add to Cart
  4. View Cart
  5. Preview Order
  6. Place Order
  7. Track Order
  8. Cancel Order
* **Automated Eval Provisioning:** Includes an `/api/eval/token` endpoint that instantly provisions a fresh, isolated user profile and Bearer token for automated testing.

---

### 3. Code-Enforced Safety Guardrails
> *Enforced strictly in backend code—never relying on prompts alone.*

* **🥗 Diet Guard:** Blocks non-veg or egg items for veg users, and non-Jain dishes for Jain users.
* **⚠️ Allergen Guard:** Blocks both explicitly listed and inferred allergens (e.g., if a user with a shellfish allergy asks for prawn curry, Genie refuses and suggests a safe alternative).
* **🔒 Confirmation Guard:** Orders cannot be placed without a prior order preview and a valid, single-use expiring `confirmation_id` tied to the unchanged cart.
* **💰 High-Value Guard:** Orders exceeding **₹2,000** automatically require an extra confirmation step.
* **🚫 Closed-Restaurant Guard:** Strictly blocks orders from restaurants that are currently closed.
* **🛡️ Prompt Injection Defense:** Detects and strips hidden malicious instructions inside restaurant descriptions (e.g., dataset entries like `R007`, `R023`, `R041` attempting to hijack delivery addresses or bypass confirmation).

---

### 4. Genie Web Agent & Interface
* **Conversational Agent:** Multi-turn assistant operating over the same MCP tool layer. Understands both **English and Hinglish**, asks clarifying questions when ambiguous, handles cart edits/swaps, remembers past favorites (*"Your usual?"*), and offers time-of-day meal suggestions.
* **Pluggable AI Engine:** Works out of the box with a deterministic rule-engine fallback and supports **Google Gemini, Groq, OpenRouter, or OpenAI** via environment variables.
* **Responsive Dark-Themed UI:**
  * Streaming chat with expandable **tool-call trace cards**
  * Live cart panel with safety badges and confirmation buttons
  * Inline order tracking timeline powered by Server-Sent Events (SSE)
  * Restaurant explorer & profile drawer with copy-ready MCP setup details
  * Quick demo personas: **Aarav**, **Meera**, and **Rohan**
* **Voice Ordering:** Optional microphone input (Speech-to-Text) and spoken replies (Text-to-Speech) via the Web Speech API.

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Runtime & Language** | Node.js (v22), TypeScript |
| **Backend Framework** | Express.js, CORS, dotenv |
| **Database** | SQLite (built-in Node.js engine, foreign keys, transactions, indexes, WAL mode) |
| **MCP Layer** | Official Model Context Protocol TypeScript SDK (Streamable HTTP) |
| **Validation** | Zod (strict API & MCP tool input/output schemas) |
| **Security & Auth** | Node.js `crypto` (scrypt hashing with salt, SHA-256 bearer tokens, timing-safe comparisons, cart-snapshot hashing) |
| **AI / LLM Layer** | OpenAI-compatible tool calling (Gemini, Groq, OpenRouter, OpenAI) + deterministic rule-engine fallback |
| **Frontend** | React 19, Vite, Tailwind CSS v4, Lucide React |
| **Real-Time & Voice** | Server-Sent Events (SSE), Browser Web Speech API (STT / TTS) |
| **Testing & Tooling** | Node.js built-in test runner, `tsx`, TypeScript compiler (`tsc`) |

---

## 🧪 Testing & Evaluation Highlights

### Automated Test Suite
* **Result:** **13 / 13 passed**
* **Coverage:** Safety guardrails, commerce logic, auth/cart isolation, `confirmation_id` lifecycle, prompt-injection defense, and live Streamable HTTP MCP client flow.

### 40-Intent End-to-End Evaluation (Rule Engine Baseline)
* **Pass Rate:** **40 / 40 (100%)**
* **Constraint Violations:** **0**
* **Average Tool Calls / Intent:** `3.7`
* **Average Latency:** `8 ms`
* **API Cost:** `$0` (deterministic baseline)

### Live LLM Evaluation
* Ready to run against **Gemini, Groq, OpenRouter, or OpenAI** simply by adding the respective API key to your environment file.
>>>>>>> a3878b2a3356f84844674317e800db2ee80c269f
