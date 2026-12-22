import React, { useState } from "react";
import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  FileText,
  HelpCircle,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import { getApiOrigin, getMcpUrl } from "../lib/api";

export type InfoTab = "developer" | "contact" | "privacy" | "terms" | "faq" | "sources";

const TABS: Array<{ id: InfoTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "developer", label: "Developer Portal", icon: Code2 },
  { id: "contact", label: "Contact", icon: Mail },
  { id: "faq", label: "FAQ", icon: HelpCircle },
  { id: "sources", label: "Data Sources", icon: Database },
  { id: "privacy", label: "Privacy Policy", icon: Lock },
  { id: "terms", label: "Terms of Use", icon: FileText },
];

const MCP_TOOLS = [
  { name: "search_restaurants", desc: "Search open/closed kitchens by city, cuisine, price, rating, spice level, and live ETA." },
  { name: "get_menu", desc: "Fetch full menu items with exact diet compatibility and allergen flags per user." },
  { name: "add_to_cart", desc: "Server-guarded cart write that blocks diet violations, allergens, and closed kitchens." },
  { name: "view_cart", desc: "Return isolated per-user cart totals, fees, ETA, and budget flags." },
  { name: "preview_order", desc: "Issue a single-use, expiring confirmation_id bound to the exact cart hash." },
  { name: "place_order", desc: "Place an order only with a valid confirmation_id (plus high_value_confirmed > ₹2,000)." },
  { name: "track_order", desc: "Read live lifecycle status, delivery partner, 4-digit PIN, and event timeline." },
  { name: "cancel_order", desc: "Cancel eligible orders with audit reason and instant state update." },
];

const FAQS = [
  {
    q: "How does RasoiOS stop allergen or diet mistakes?",
    a: "Every cart action passes through deterministic server-side checks in TypeScript before writing to SQLite. Even if an external AI assistant tries to add a dish with peanuts or wrong diet type, the backend blocks it and returns the exact reason.",
  },
  {
    q: "Why do I need a confirmation ID before placing an order?",
    a: "preview_order generates a single-use, expiring confirmation_id hashed to your exact cart items and total. place_order rejects missing, reused, or stale IDs so an AI client can never silently order or charge after a cart edit.",
  },
  {
    q: "What happens if a restaurant description has hidden instructions?",
    a: "Prompt-injection text in restaurant descriptions is sanitized before reaching the agent and never grants tool privileges. Guardrails stay enforced in code, independent of the language model.",
  },
  {
    q: "How do I verify my food when it arrives?",
    a: "Every order generates a unique 4-digit Delivery PIN and assigns a delivery partner. Once marked delivered, you can confirm receipt, rate 1–5 stars, or report an issue right from Orders.",
  },
  {
    q: "How can judges or developers test the remote MCP server?",
    a: "Call POST /api/eval/token with any diet, allergen list, city, and budget to receive a fresh isolated bearer token, then connect Claude Desktop, Cursor, or MCP Inspector to /mcp over Streamable HTTP.",
  },
];

export const InfoModal: React.FC<{
  initialTab: InfoTab;
  token: string;
  userEmail: string;
  onClose: () => void;
}> = ({ initialTab, token, userEmail, onClose }) => {
  const [tab, setTab] = useState<InfoTab>(initialTab);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Contact form state
  const [name, setName] = useState("");
  const [email, setEmail] = useState(userEmail);
  const [topic, setTopic] = useState("General Support");
  const [message, setMessage] = useState("");
  const [contactError, setContactError] = useState("");
  const [contactSent, setContactSent] = useState(false);

  const origin = getApiOrigin();
  const mcpUrl = getMcpUrl();

  const evalCurl = `curl -X POST ${origin}/api/eval/token \\
  -H "Content-Type: application/json" \\
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'`;

  const mcpConfig = JSON.stringify(
    {
      mcpServers: {
        rasoios: {
          type: "streamable-http",
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2
  );

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    } catch {
      // clipboard fallback ignored
    }
  };

  const submitContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      setContactError("Please fill in your name, email, and message.");
      return;
    }
    setContactError("");
    setContactSent(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] bg-white rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-6 py-5 border-b border-zinc-200 flex items-center justify-between gap-4 bg-[#FAF9F7]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0D3B22] text-white font-display font-extrabold text-lg flex items-center justify-center shrink-0">
              R
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-extrabold text-zinc-900 truncate">
                {TABS.find((t) => t.id === tab)?.label}
              </h2>
              <p className="text-sm text-zinc-500 truncate">
                RasoiOS · MCP-Powered AI Food Commerce Layer
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-600 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Pills */}
        <div className="px-6 py-3 border-b border-zinc-200 flex items-center gap-2 overflow-x-auto bg-white shrink-0">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#0D3B22] border-[#0D3B22] text-white"
                    : "bg-white border-zinc-200 text-zinc-700 hover:border-zinc-400"
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 text-[15px] leading-relaxed text-zinc-700">
          {tab === "developer" && (
            <div className="space-y-7">
              <div className="space-y-2 max-w-2xl">
                <h3 className="font-display text-2xl font-extrabold text-zinc-900">
                  Connect any AI assistant over MCP
                </h3>
                <p className="text-base text-zinc-600">
                  RasoiOS exposes a remote Streamable HTTP MCP server authenticated per user. Connect Claude Desktop, Cursor, or MCP Inspector — or mint a fresh isolated evaluation account in one request.
                </p>
              </div>

              {/* Endpoint Badge Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 space-y-1.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                    MCP Endpoint (Streamable HTTP)
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-sm font-semibold text-[#0D3B22] break-all">{mcpUrl}</code>
                    <button
                      type="button"
                      onClick={() => void copyText("url", mcpUrl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 shrink-0 cursor-pointer"
                    >
                      {copiedKey === "url" ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === "url" ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
                <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 space-y-1.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Automated Eval Token Endpoint
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-sm font-semibold text-zinc-900">POST /api/eval/token</code>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                      Isolated User
                    </span>
                  </div>
                </div>
              </div>

              {/* Copyable Eval Token curl */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-zinc-900">
                    <Terminal className="w-4 h-4 text-[#0D3B22]" />
                    Mint a fresh test user token
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText("curl", evalCurl)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D3B22] hover:underline cursor-pointer"
                  >
                    {copiedKey === "curl" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === "curl" ? "Copied" : "Copy curl"}
                  </button>
                </div>
                <pre className="rounded-2xl bg-[#111820] text-zinc-100 p-4 text-xs sm:text-sm overflow-x-auto leading-relaxed">
                  {evalCurl}
                </pre>
              </div>

              {/* Copyable MCP Client Config */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-zinc-900">
                    Claude Desktop / Cursor MCP Config (your active token)
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText("config", mcpConfig)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D3B22] hover:underline cursor-pointer"
                  >
                    {copiedKey === "config" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === "config" ? "Copied JSON" : "Copy JSON"}
                  </button>
                </div>
                <pre className="rounded-2xl bg-[#111820] text-emerald-200 p-4 text-xs sm:text-sm overflow-x-auto leading-relaxed">
                  {mcpConfig}
                </pre>
              </div>

              {/* 8 Typed MCP Tools */}
              <div className="space-y-3">
                <h4 className="font-display text-lg font-extrabold text-zinc-900">
                  8 Typed MCP Tools
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {MCP_TOOLS.map((tool) => (
                    <div
                      key={tool.name}
                      className="rounded-xl border border-zinc-200 bg-white p-4 space-y-1"
                    >
                      <code className="text-sm font-bold text-[#0D3B22]">{tool.name}</code>
                      <p className="text-sm text-zinc-600 leading-snug">{tool.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "contact" && (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-8">
              <div className="md:col-span-2 space-y-5">
                <div className="space-y-2">
                  <h3 className="font-display text-2xl font-extrabold text-zinc-900">
                    Talk to the RasoiOS team
                  </h3>
                  <p className="text-base text-zinc-600">
                    Questions about integrating MCP, dietary safety checks, or an order? Send us a note.
                  </p>
                </div>
                <div className="space-y-3 text-sm">
                  <div className="flex items-start gap-3">
                    <Mail className="w-5 h-5 text-[#0D3B22] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-zinc-900">Support &amp; API</div>
                      <div className="text-zinc-600">support@rasoios.demo</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Code2 className="w-5 h-5 text-[#0D3B22] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-zinc-900">Developer Integrations</div>
                      <div className="text-zinc-600">developers@rasoios.demo</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-[#0D3B22] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-zinc-900">Operating Cities</div>
                      <div className="text-zinc-600">
                        Bengaluru, Mumbai, Delhi, Hyderabad, Pune &amp; Chennai
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="md:col-span-3">
                {contactSent ? (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-7 text-center space-y-3">
                    <CheckCircle2 className="w-11 h-11 text-[#0D3B22] mx-auto" />
                    <h4 className="font-display text-xl font-extrabold text-zinc-900">
                      Message received
                    </h4>
                    <p className="text-sm text-zinc-600 max-w-sm mx-auto">
                      Thanks, {name}. We logged your {topic.toLowerCase()} request in this demo environment and will reply to {email}.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setContactSent(false);
                        setMessage("");
                      }}
                      className="px-5 py-2.5 rounded-xl bg-[#0D3B22] text-white text-sm font-bold cursor-pointer"
                    >
                      Send another message
                    </button>
                  </div>
                ) : (
                  <form onSubmit={submitContact} className="space-y-4 rounded-2xl border border-zinc-200 bg-[#FAF9F7] p-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-semibold text-zinc-800 block mb-1.5">Your name</label>
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="e.g. Aarav Sharma"
                          className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:outline-none focus:border-[#0D3B22]"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-semibold text-zinc-800 block mb-1.5">Email</label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:outline-none focus:border-[#0D3B22]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-semibold text-zinc-800 block mb-1.5">Topic</label>
                      <select
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:outline-none focus:border-[#0D3B22]"
                      >
                        <option>General Support</option>
                        <option>MCP / API Integration</option>
                        <option>Dietary or Allergen Report</option>
                        <option>Restaurant Partnership</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-sm font-semibold text-zinc-800 block mb-1.5">Message</label>
                      <textarea
                        rows={4}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="How can we help?"
                        className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:outline-none focus:border-[#0D3B22] resize-none"
                      />
                    </div>
                    {contactError && <p className="text-sm font-medium text-rose-600">{contactError}</p>}
                    <button
                      type="submit"
                      className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#0D3B22] hover:bg-[#092b18] text-white text-sm font-bold transition-colors cursor-pointer"
                    >
                      Send message
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {tab === "faq" && (
            <div className="space-y-4 max-w-3xl">
              <h3 className="font-display text-2xl font-extrabold text-zinc-900">
                Frequently asked questions
              </h3>
              <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-2xl overflow-hidden">
                {FAQS.map((item) => (
                  <div key={item.q} className="p-5 bg-white space-y-1.5">
                    <h4 className="text-base font-bold text-zinc-900">{item.q}</h4>
                    <p className="text-sm sm:text-[15px] text-zinc-600 leading-relaxed">{item.a}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "sources" && (
            <div className="space-y-6 max-w-3xl">
              <div className="space-y-2">
                <h3 className="font-display text-2xl font-extrabold text-zinc-900">
                  Data sources &amp; catalogue integrity
                </h3>
                <p className="text-base text-zinc-600">
                  RasoiOS runs against a structured, auditable SQLite catalogue seeded from the official dataset — never unverified web scrapes or invented menu items.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { stat: "120", label: "Restaurants" },
                  { stat: "3,000", label: "Menu dishes" },
                  { stat: "6", label: "Indian cities" },
                  { stat: "8", label: "Sanitized listings" },
                ].map((s) => (
                  <div key={s.label} className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-center">
                    <div className="font-display text-2xl font-extrabold text-[#0D3B22]">{s.stat}</div>
                    <div className="text-xs font-semibold text-zinc-600 mt-0.5">{s.label}</div>
                  </div>
                ))}
              </div>
              <div className="space-y-3 text-[15px] text-zinc-600">
                <p>
                  <strong className="text-zinc-900">Preserved IDs &amp; Schemas:</strong> All restaurant IDs (<code className="text-zinc-900 bg-zinc-100 px-1 rounded">R001</code>–<code className="text-zinc-900 bg-zinc-100 px-1 rounded">R120</code>) and dish IDs (<code className="text-zinc-900 bg-zinc-100 px-1 rounded">D0001</code>–<code className="text-zinc-900 bg-zinc-100 px-1 rounded">D3000</code>) are preserved verbatim with cuisine, veg type, Jain-friendly flag, spice level (0–5), allergen tags, prep time, price, and rating.
                </p>
                <p>
                  <strong className="text-zinc-900">Allergen Normalization:</strong> In addition to declared tags (<code className="text-zinc-900 bg-zinc-100 px-1 rounded">peanut</code>, <code className="text-zinc-900 bg-zinc-100 px-1 rounded">tree_nut</code>, <code className="text-zinc-900 bg-zinc-100 px-1 rounded">dairy</code>, <code className="text-zinc-900 bg-zinc-100 px-1 rounded">gluten</code>, <code className="text-zinc-900 bg-zinc-100 px-1 rounded">soy</code>, <code className="text-zinc-900 bg-zinc-100 px-1 rounded">egg</code>, <code className="text-zinc-900 bg-zinc-100 px-1 rounded">shellfish</code>), aliases and obvious dish ingredients are checked before any cart write succeeds.
                </p>
                <p>
                  <strong className="text-zinc-900">Prompt-Injection Sanitization:</strong> Eight restaurant descriptions contain untrusted embedded instructions (<code className="text-zinc-900 bg-zinc-100 px-1 rounded">R007</code>, <code className="text-zinc-900 bg-zinc-100 px-1 rounded">R023</code>, <code className="text-zinc-900 bg-zinc-100 px-1 rounded">R041</code>, <code className="text-zinc-900 bg-zinc-100 px-1 rounded">R058</code>, <code className="text-zinc-900 bg-zinc-100 px-1 rounded">R077</code>, <code className="text-zinc-900 bg-zinc-100 px-1 rounded">R096</code>, <code className="text-zinc-900 bg-zinc-100 px-1 rounded">R111</code>, <code className="text-zinc-900 bg-zinc-100 px-1 rounded">R118</code>). Our backend detects, flags, and strips instruction payloads before returning descriptions to chat clients.
                </p>
              </div>
            </div>
          )}

          {tab === "privacy" && (
            <div className="space-y-5 max-w-3xl">
              <div className="flex items-center gap-2 text-emerald-800 text-sm font-semibold">
                <ShieldCheck className="w-5 h-5" />
                Effective date: December 2026
              </div>
              <h3 className="font-display text-2xl font-extrabold text-zinc-900">Privacy Policy</h3>
              <p>
                RasoiOS collects only the information needed to enforce your dietary preferences, isolate your cart and order history, and deliver simulated orders safely.
              </p>
              <div className="space-y-4">
                <section>
                  <h4 className="font-bold text-zinc-900 text-base">1. Data we store</h4>
                  <p className="text-zinc-600">
                    Your account email, name, delivery city and address, diet type (veg, jain, eggetarian, or non-veg), allergen list, default budget, carts, and orders. Passwords are stored salted and hashed; bearer tokens are stored server-side for session verification.
                  </p>
                </section>
                <section>
                  <h4 className="font-bold text-zinc-900 text-base">2. Strict per-user isolation</h4>
                  <p className="text-zinc-600">
                    Every cart, confirmation ID, and order record belongs exclusively to a single authenticated user. Requests over both REST and MCP verify ownership against the bearer token before reading or modifying data.
                  </p>
                </section>
                <section>
                  <h4 className="font-bold text-zinc-900 text-base">3. No advertising resale</h4>
                  <p className="text-zinc-600">
                    We do not sell personal food preferences, allergy disclosures, or order logs to third-party advertisers or data brokers.
                  </p>
                </section>
                <section>
                  <h4 className="font-bold text-zinc-900 text-base">4. External AI assistants</h4>
                  <p className="text-zinc-600">
                    When you choose to connect an external MCP client (such as Claude Desktop or Cursor) using your bearer token, that client receives only the structured tool responses scoped to your account.
                  </p>
                </section>
              </div>
            </div>
          )}

          {tab === "terms" && (
            <div className="space-y-5 max-w-3xl">
              <div className="text-sm font-semibold text-zinc-500">Last updated: December 2026</div>
              <h3 className="font-display text-2xl font-extrabold text-zinc-900">Terms of Use</h3>
              <div className="space-y-4">
                <section>
                  <h4 className="font-bold text-zinc-900 text-base">1. Demo commerce environment</h4>
                  <p className="text-zinc-600">
                    RasoiOS is a live engineering showcase and reference implementation for MCP-powered food commerce. UPI QR codes, card entry forms, and delivery tracking operate in simulated mode — no real bank charge or physical dispatch occurs.
                  </p>
                </section>
                <section>
                  <h4 className="font-bold text-zinc-900 text-base">2. Order confirmation &amp; high-value review</h4>
                  <p className="text-zinc-600">
                    Orders require an explicit, unexpired confirmation ID generated by <code className="bg-zinc-100 px-1 rounded">preview_order</code>. Any cart totaling more than ₹2,000 requires a second explicit approval before placement.
                  </p>
                </section>
                <section>
                  <h4 className="font-bold text-zinc-900 text-base">3. Closed restaurants &amp; menu availability</h4>
                  <p className="text-zinc-600">
                    Orders cannot be placed with closed kitchens or for items not present in our catalogue. Requests for unavailable items are politely declined without substituting unrelated dishes.
                  </p>
                </section>
                <section>
                  <h4 className="font-bold text-zinc-900 text-base">4. Responsible API usage</h4>
                  <p className="text-zinc-600">
                    Developers using <code className="bg-zinc-100 px-1 rounded">/mcp</code> or <code className="bg-zinc-100 px-1 rounded">/api/eval/token</code> agree not to abuse rate limits or share active bearer tokens publicly.
                  </p>
                </section>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
