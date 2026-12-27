import React, { useRef, useEffect } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Flame,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import type {
  CartView,
  ChatMessage,
  OrderPreview,
  OrderRecord,
  RecommendedDish,
  UserProfile,
} from "../lib/types";
import { getDishImage } from "../lib/foodImages";
import { BrandMark } from "./BrandUI";
import { ActivitySummary } from "./ToolTracePill";
import { CartOrderPanel } from "./CartOrderPanel";
import { OrderTimelineCard } from "./OrderTimelineCard";

function renderFormatted(text: string): React.ReactNode {
  const lines = text.split("\n");
  return lines.map((line, li) => {
    const parts = line.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).map((seg, si) => {
      if (seg.startsWith("**") && seg.endsWith("**")) {
        return (
          <strong key={si} className="font-semibold text-zinc-900">
            {seg.slice(2, -2)}
          </strong>
        );
      }
      if (seg.startsWith("_") && seg.endsWith("_")) {
        return (
          <em key={si} className="italic text-amber-700">
            {seg.slice(1, -1)}
          </em>
        );
      }
      return <React.Fragment key={si}>{seg}</React.Fragment>;
    });
    return (
      <React.Fragment key={li}>
        {parts}
        {li < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

function SpiceBadge({ level }: { level: number }) {
  if (level <= 0) return <span className="text-[10px] text-zinc-400">Mild</span>;
  const label = level <= 2 ? "Mild" : level === 3 ? "Medium" : "Spicy";
  const color = level <= 2 ? "text-emerald-700" : level === 3 ? "text-amber-700" : "text-rose-600";
  return (
    <span className={`inline-flex items-center gap-0.5 text-[10px] font-medium ${color}`}>
      <Flame className="w-2.5 h-2.5" /> {label}
    </span>
  );
}

const QUICK_PROMPTS = [
  { label: "Spicy under ₹300", prompt: "Order something spicy under ₹300 that arrives in 30 minutes" },
  { label: "Quick delivery", prompt: "Something quick under ₹250" },
  { label: "Dessert under ₹150", prompt: "Dessert under ₹150" },
  { label: "Order my usual", prompt: "Order my usual" },
  { label: "Kuch teekha bhejo", prompt: "Bhai kuch teekha veg bhejo ₹350 ke andar" },
  { label: "Make it two", prompt: "make it two" },
];

export const GenieWorkspace: React.FC<{
  user: UserProfile;
  messages: ChatMessage[];
  input: string;
  streaming: boolean;
  listening: boolean;
  cart: CartView | null;
  preview: OrderPreview | null;
  orders: OrderRecord[];
  onInputChange: (val: string) => void;
  onSend: (override?: string) => void;
  onReset: () => void;
  onBack: () => void;
  onToggleVoice: () => void;
  onOpenGroupOrder: () => void;
  onAddRecommended: (dish: RecommendedDish) => void;
  onQtyChange: (dishId: string, qty: number) => void;
  onClearCart: () => void;
  onPreview: () => void;
  onConfirmPlace: (confirmationId: string, highValueConfirmed: boolean) => void;
  onCancelOrder: (orderId: string) => void;
  onVerifyOrder: (orderId: string, received: boolean, feedback?: string, rating?: number) => Promise<void> | void;
  onReorder: (order: OrderRecord) => void;
}> = ({
  user,
  messages,
  input,
  streaming,
  listening,
  cart,
  preview,
  orders,
  onInputChange,
  onSend,
  onReset,
  onBack,
  onToggleVoice,
  onOpenGroupOrder,
  onAddRecommended,
  onQtyChange,
  onClearCart,
  onPreview,
  onConfirmPlace,
  onCancelOrder,
  onVerifyOrder,
  onReorder,
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#F4F5F7]">
      {/* Dedicated Genie MCP Status Sub-Header */}
      <div className="shrink-0 bg-white border-b border-zinc-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-bold text-zinc-800 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </button>
          <div className="h-5 w-px bg-zinc-200 hidden sm:block" />
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="font-display font-extrabold text-sm text-zinc-900 truncate">
              Genie · Order Assistant
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-[#267E3E] border border-emerald-200">
            <ShieldCheck className="w-3.5 h-3.5" />
            {user.diet}
            {user.allergens.length > 0 ? ` · No ${user.allergens.join(", ")}` : ""}
            {` · ₹${user.budget}`}
          </span>
          <button
            type="button"
            onClick={onOpenGroupOrder}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-800 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-[#0D3B22]" />
            <span className="hidden sm:inline">Group Order</span>
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onReset}
              title="Reset conversation"
              className="p-1.5 rounded-xl border border-zinc-200 bg-white text-zinc-500 hover:text-zinc-900 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Split-Pane Layout: Streaming Chat + Visible MCP Tool Calls | Live Cart Panel */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* LEFT PANE: Streaming Chat & Expanded MCP Tool-Call Trace */}
        <section className="flex-1 flex flex-col min-h-0 min-w-0 lg:border-r border-zinc-200 bg-[#F4F5F7]">
          {/* One-click consumer quick prompts */}
          <div className="shrink-0 px-4 sm:px-5 py-2 border-b border-zinc-200/80 bg-white/80 flex items-center gap-2 overflow-x-auto">
            <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider shrink-0">
              Try:
            </span>
            {QUICK_PROMPTS.map((s) => (
              <button
                key={s.label}
                type="button"
                disabled={streaming}
                onClick={() => onSend(s.prompt)}
                className="px-2.5 py-1 rounded-full border border-zinc-200 bg-white hover:border-[#0D3B22] hover:text-[#0D3B22] text-xs font-semibold text-zinc-700 whitespace-nowrap transition-colors disabled:opacity-50 cursor-pointer"
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* Scrollable Messages */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
            {messages.length === 0 ? (
              <div className="max-w-xl mx-auto py-8 space-y-5">
                <div className="rounded-3xl border border-zinc-200 bg-white p-6 sm:p-7 shadow-xs space-y-4">
                  <div className="flex items-center gap-3.5">
                    <BrandMark size="lg" />
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D3B22] mb-0.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Ordering in {user.city}
                      </span>
                      <h2 className="font-display text-2xl font-extrabold text-zinc-900">
                        What are you craving today?
                      </h2>
                      <p className="text-sm text-zinc-500">
                        Type in English or Hinglish — every dish is checked against your diet and allergies before adding.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-zinc-700">
                    {[
                      "Easy updates like \"make it two\" or \"swap it\"",
                      "Strict diet & allergen safety on every item",
                      "Always asks your approval before ordering",
                      "Live delivery tracking with 4-digit drop PIN",
                    ].map((point) => (
                      <div
                        key={point}
                        className="flex items-start gap-2 rounded-xl bg-zinc-50 border border-zinc-200/80 p-2.5"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#267E3E] shrink-0 mt-0.5" />
                        <span>{point}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {QUICK_PROMPTS.slice(0, 4).map((s) => (
                      <button
                        key={s.prompt}
                        type="button"
                        onClick={() => onSend(s.prompt)}
                        className="px-3.5 py-2 rounded-xl border border-zinc-200 bg-[#FAF9F7] hover:border-[#E23744] hover:text-[#E23744] text-xs font-semibold text-zinc-800 transition-colors cursor-pointer"
                      >
                        “{s.prompt}”
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg, msgIdx) => {
                const isLatestMessage = msgIdx === messages.length - 1;
                return (
                <div
                  key={msg.id}
                  className={`flex gap-3 max-w-3xl mx-auto ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {msg.role === "assistant" && (
                    <div className="mt-0.5">
                      <BrandMark size="sm" />
                    </div>
                  )}

                  <div className={`max-w-[88%] space-y-2.5 ${msg.role === "user" ? "items-end flex flex-col" : "w-full"}`}>
                    {/* Subtle collapsed human-friendly check summary (zero code names!) */}
                    {msg.role === "assistant" && msg.toolCalls && msg.toolCalls.length > 0 && (
                      <ActivitySummary entries={msg.toolCalls} />
                    )}

                    {/* Safety warnings */}
                    {msg.warnings && msg.warnings.length > 0 && (
                      <div className="space-y-1.5">
                        {msg.warnings.map((w, i) => (
                          <div
                            key={i}
                            className="flex items-start gap-2 text-xs rounded-xl border border-amber-200 bg-amber-50 text-amber-800 px-3 py-2"
                          >
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                            <span>{w}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Thinking indicator */}
                    {msg.role === "assistant" && !msg.content && streaming && (
                      <div className="inline-flex items-center gap-2.5 rounded-2xl rounded-bl-md bg-white border border-zinc-200 px-4 py-3 text-xs text-zinc-500 shadow-xs">
                        <span className="flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#E23744] animate-bounce" style={{ animationDelay: "0ms" }} />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#E23744] animate-bounce" style={{ animationDelay: "120ms" }} />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#E23744] animate-bounce" style={{ animationDelay: "240ms" }} />
                        </span>
                        <span>Checking menus near you…</span>
                      </div>
                    )}

                    {/* Message bubble */}
                    {(msg.content || msg.role === "user") && (
                      <div
                        className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          msg.role === "user"
                            ? "bg-[#E23744] text-white rounded-br-md shadow-xs"
                            : "bg-white border border-zinc-200/90 text-zinc-800 rounded-bl-md shadow-xs"
                        }`}
                      >
                        {msg.role === "user" ? msg.content : renderFormatted(msg.content)}
                      </div>
                    )}

                    {/* Recommended dishes (deduplicated clean names) */}
                    {msg.recommendedDishes && msg.recommendedDishes.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                        {Array.from(
                          new Map(
                            msg.recommendedDishes.map((item) => {
                              const clean = item.name.replace(/\s*\((Combo|Large|Regular|Special)\)\s*$/i, "").trim();
                              return [clean.toLowerCase(), { ...item, name: clean }];
                            })
                          ).values()
                        )
                          .slice(0, 4)
                          .map((d) => (
                          <div
                            key={d.dishId}
                            className="rounded-2xl border border-zinc-200 bg-white p-2.5 flex items-center gap-3 shadow-xs"
                          >
                            <img
                              src={getDishImage(d.name, undefined, d.dishId)}
                              alt={d.name}
                              className="w-14 h-14 rounded-xl object-cover shrink-0 bg-zinc-100"
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-xs font-bold text-zinc-900 truncate">{d.name}</p>
                              <p className="text-[11px] text-zinc-500 truncate">{d.restaurantName}</p>
                              <div className="flex items-center gap-2 pt-0.5">
                                <span className="text-xs font-extrabold text-zinc-900">₹{d.price}</span>
                                <SpiceBadge level={d.spiceLevel} />
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onAddRecommended(d)}
                              className="px-3 py-1.5 rounded-lg bg-white border border-emerald-600/40 text-[#267E3E] hover:bg-[#267E3E] hover:text-white text-xs font-extrabold transition-colors shrink-0 cursor-pointer"
                            >
                              ADD
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Inline Order Timeline Card */}
                    {msg.order && (
                      <div className="max-w-md pt-0.5">
                        <OrderTimelineCard
                          order={msg.order}
                          onCancel={onCancelOrder}
                          onVerify={onVerifyOrder}
                          onReorder={onReorder}
                        />
                      </div>
                    )}

                    {/* Quick reply chips — disable outdated confirmation buttons when a newer message exists */}
                    {msg.quickReplies && msg.quickReplies.length > 0 && !streaming && isLatestMessage && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {msg.quickReplies.map((qr) => (
                          <button
                            key={qr}
                            type="button"
                            onClick={() => onSend(qr)}
                            className="px-3 py-1.5 rounded-full border border-zinc-200 bg-white hover:border-[#E23744] hover:text-[#E23744] text-zinc-700 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                          >
                            {qr}
                          </button>
                        ))}
                      </div>
                    )}
                    {msg.quickReplies && msg.quickReplies.length > 0 && !isLatestMessage && msg.preview && (
                      <span className="inline-block text-[11px] text-zinc-400 italic pl-1">
                        Preview superseded by newer update
                      </span>
                    )}
                  </div>
                </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Chat Input Bar */}
          <div className="shrink-0 border-t border-zinc-200 bg-white p-3.5 sm:px-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSend();
              }}
              className="max-w-3xl mx-auto flex items-center gap-2"
            >
              <button
                type="button"
                onClick={onToggleVoice}
                title="Voice order"
                className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                  listening
                    ? "bg-rose-50 border-[#E23744] text-[#E23744] animate-subtle-pulse"
                    : "bg-[#F4F5F7] border-zinc-200 text-zinc-600 hover:text-zinc-900"
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => onInputChange(e.target.value)}
                placeholder='Ask Genie… e.g. "spicy veg under ₹300 in 30 min" or "make it two"'
                className="flex-1 rounded-xl border border-zinc-200 bg-[#F4F5F7] px-4 py-2.5 text-sm text-zinc-900 placeholder-zinc-500 focus:outline-none focus:bg-white focus:border-[#E23744] transition-all"
              />
              <button
                type="submit"
                disabled={streaming || !input.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#E23744] hover:bg-[#c82d39] text-white text-sm font-bold disabled:opacity-40 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </div>
        </section>

        {/* RIGHT PANE: Live Cart, Safety Checks, Confirmation ID & SSE Orders Panel */}
        <aside className="hidden lg:flex w-[320px] xl:w-[360px] shrink-0 flex-col min-h-0 min-w-0 bg-white overflow-y-auto overflow-x-hidden">
          <CartOrderPanel
            user={user}
            cart={cart}
            preview={preview}
            orders={orders}
            busy={streaming}
            onQtyChange={onQtyChange}
            onClearCart={onClearCart}
            onPreview={onPreview}
            onConfirmPlace={onConfirmPlace}
            onCancelOrder={onCancelOrder}
            onVerifyOrder={onVerifyOrder}
            onReorder={onReorder}
          />
        </aside>
      </div>
    </div>
  );
};
