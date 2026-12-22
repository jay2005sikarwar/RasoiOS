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
