import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgePercent,
  CheckCircle2,
  ChevronDown,
  Flame,
  MapPin,
  Mic,
  MicOff,
  Package,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  User,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { api, getApiUrl, getSavedToken, saveToken, streamGenieChat, UNAUTHORIZED_EVENT } from "./lib/api";
import type {
  CartView,
  ChatMessage,
  OrderPreview,
  OrderRecord,
  RecommendedDish,
  RestaurantItem,
  ToolTraceEntry,
  UserProfile,
} from "./lib/types";
import { getDishImage, getRestaurantImage } from "./lib/foodImages";
import { BrandMark, RatingPill } from "./components/BrandUI";
import { AuthModal } from "./components/AuthModal";
import { ProfileMcpDrawer } from "./components/ProfileMcpDrawer";
import { ActivitySummary } from "./components/ToolTracePill";
import { OrderTimelineCard } from "./components/OrderTimelineCard";
import { RestaurantMenuModal } from "./components/RestaurantMenuModal";
import { CheckoutPage } from "./components/CheckoutPage";
import { OrdersPage } from "./components/OrdersPage";
import { InfoModal, type InfoTab } from "./components/InfoModal";
import { SafetyDemoSection } from "./components/SafetyDemoSection";
import { SiteFooter } from "./components/SiteFooter";
import { GenieWorkspace } from "./components/GenieWorkspace";
import { GroupOrderModal } from "./components/GroupOrderModal";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];

const CUISINE_CARDS = [
  { name: "Biryani", img: "/img/biryani.jpg" },
  { name: "South Indian", img: "/img/south-indian.jpg" },
  { name: "North Indian", img: "/img/thali.jpg" },
  { name: "Street Food", img: "/img/chaat.jpg" },
  { name: "Chinese", img: "/img/chinese.jpg" },
  { name: "Healthy", img: "/img/healthy.jpg" },
  { name: "Desserts", img: "/img/desserts.jpg" },
  { name: "Seafood", img: "/img/tikka.jpg" },
];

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

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(getSavedToken());
  const [booting, setBooting] = useState(Boolean(getSavedToken()));
  const [cart, setCart] = useState<CartView | null>(null);
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [suggestions, setSuggestions] = useState<{
    mealPeriod: string;
    engine: string;
    prompts: string[];
  }>({ mealPeriod: "Today", engine: "rule-engine", prompts: [] });
  const [showProfile, setShowProfile] = useState(false);
  const [showCatalog, setShowCatalog] = useState(false);
  const [infoTab, setInfoTab] = useState<InfoTab | null>(null);
  const [showGroupOrder, setShowGroupOrder] = useState<boolean>(() =>
    Boolean(new URLSearchParams(window.location.search).get("group"))
  );
  const [groupInitCode] = useState<string | null>(() => new URLSearchParams(window.location.search).get("group"));
  const [activeView, setActiveView] = useState<"browse" | "genie" | "checkout" | "orders">("browse");
  const [viewHistory, setViewHistory] = useState<Array<"browse" | "genie" | "checkout" | "orders">>([]);
  const [returnToCatalogRest, setReturnToCatalogRest] = useState<RestaurantItem | null>(null);
  const [catalogInitQuery, setCatalogInitQuery] = useState("");
  const [catalogInitCuisine, setCatalogInitCuisine] = useState("All");
  const [catalogInitCity, setCatalogInitCity] = useState<string | undefined>(undefined);
  const [catalogInitRest, setCatalogInitRest] = useState<RestaurantItem | null>(null);

  /** Push a view onto the 1-step Back stack (synced with browser Back button). */
  const navigateTo = (next: "browse" | "genie" | "checkout" | "orders", fromCatalogRest?: RestaurantItem | null) => {
    if (next === activeView) return;
    setViewHistory((prev) => [...prev, activeView]);
    if (fromCatalogRest !== undefined) setReturnToCatalogRest(fromCatalogRest);
    setActiveView(next);
    window.history.pushState({ view: next }, "");
  };

  /** Pop EXACTLY ONE step back (never skips straight to Home). */
  const goBackOneStep = () => {
    if (activeView === "checkout" && returnToCatalogRest) {
      const restToOpen = returnToCatalogRest;
      setReturnToCatalogRest(null);
      setActiveView(viewHistory[viewHistory.length - 1] || "browse");
      setViewHistory((prev) => prev.slice(0, -1));
      setCatalogInitRest(restToOpen);
      setShowCatalog(true);
      return;
    }
    setViewHistory((prev) => {
      if (prev.length === 0) {
        setActiveView("browse");
        return prev;
      }
      const previous = prev[prev.length - 1];
      setActiveView(previous);
      return prev.slice(0, -1);
    });
  };

  useEffect(() => {
    const onPop = () => {
      if (infoTab) {
        setInfoTab(null);
        return;
      }
      if (showCatalog) {
        setShowCatalog(false);
        return;
      }
      if (showProfile) {
        setShowProfile(false);
        return;
      }
      if (viewHistory.length > 0) {
        goBackOneStep();
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [infoTab, showCatalog, showProfile, viewHistory, activeView, returnToCatalogRest]);
  const [navSearch, setNavSearch] = useState("");
  const [topRestaurants, setTopRestaurants] = useState<RestaurantItem[]>([]);
  const [homeFilter, setHomeFilter] = useState<"all" | "rating" | "fast" | "budget">("all");
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const [voiceOn, setVoiceOn] = useState(false);
  const [listening, setListening] = useState(false);
  const browseScrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const showToast = (text: string, tone: "ok" | "err" = "ok") => {
    setToast({ text, tone });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 3600);
  };

  useEffect(() => {
    if (!token) {
      setBooting(false);
      return;
    }
    // Load profile, cart, orders, suggestions, and top restaurants ALL IN PARALLEL
    Promise.all([api.getProfile(), api.getCart(), api.listOrders(), api.getSuggestions()])
      .then(([prof, c, o, s]) => {
        setUser(prof.user);
        setCart(c);
        setOrders(o.orders);
        setSuggestions({ mealPeriod: s.mealPeriod, engine: s.engine, prompts: s.prompts });
        return api.searchRestaurants({ city: prof.user.city, open_only: "true", limit: "9" });
      })
      .then((r) => {
        if (r) setTopRestaurants(r.restaurants);
      })
      .catch(() => {
        saveToken(null);
        setToken(null);
      })
      .finally(() => setBooting(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (messages.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    } else if (browseScrollRef.current) {
      browseScrollRef.current.scrollTop = 0;
    }
  }, [messages, streaming]);

  useEffect(() => {
    if (activeView === "browse" && messages.length === 0 && browseScrollRef.current) {
      browseScrollRef.current.scrollTop = 0;
    }
  }, [activeView, messages.length]);

  // Auto sign-out cleanly whenever the server returns 401 (e.g. after a cloud restart clears sessions)
  useEffect(() => {
    const onUnauth = () => {
      setUser(null);
      setToken(null);
      setCart(null);
      setPreview(null);
      setOrders([]);
      setMessages([]);
      setShowCatalog(false);
      setShowProfile(false);
      setActiveView("browse");
      showToast("Session expired — please sign in again.", "err");
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauth);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live SSE order status updates
  useEffect(() => {
    if (!user || !token) return;
    const es = new EventSource(getApiUrl(`/orders/stream?token=${encodeURIComponent(token)}`));
    es.addEventListener("order_update", (evt) => {
      try {
        const updated = JSON.parse((evt as MessageEvent).data) as OrderRecord;
        setOrders((prev) => {
          const exists = prev.some((o) => o.id === updated.id);
          return exists ? prev.map((o) => (o.id === updated.id ? updated : o)) : [updated, ...prev];
        });
        setMessages((prev) =>
          prev.map((m) => (m.order && m.order.id === updated.id ? { ...m, order: updated } : m))
        );
      } catch {
        // ignore parse error
      }
    });
    return () => es.close();
  }, [user, token]);

  const refreshAll = async (cityOverride?: string) => {
    const targetCity = cityOverride || user?.city || "Bengaluru";
    const [c, o, s, r] = await Promise.all([
      api.getCart(),
      api.listOrders(),
      api.getSuggestions(),
      api.searchRestaurants({ city: targetCity, open_only: "true", limit: "9" }),
    ]);
    setCart(c);
    setOrders(o.orders);
    setSuggestions({ mealPeriod: s.mealPeriod, engine: s.engine, prompts: s.prompts });
    setTopRestaurants(r.restaurants);
  };

  const handleSwitchCity = async (nextCity: string) => {
    if (!user || nextCity === user.city) return;
    try {
      const res = await api.updateProfile({ city: nextCity });
      setUser(res.user);
      setHomeFilter("all");
      await refreshAll(res.user.city);
      showToast(`Now showing restaurants in ${res.user.city}`, "ok");
    } catch (err) {
      showToast((err as Error).message, "err");
    }
  };

  const handleAuthenticated = async (u: UserProfile, tok: string) => {
    setUser(u);
    setToken(tok);
    setMessages([]);
    setPreview(null);
    await refreshAll(u.city);
  };

  const speak = (text: string) => {
    if (!voiceOn || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const plain = text.replace(/[*_`]/g, "").slice(0, 260);
      const utter = new SpeechSynthesisUtterance(plain);
      utter.lang = "en-IN";
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech errors
    }
  };

  const sendMessage = async (textToSend?: string) => {
    const text = (textToSend ?? input).trim();
    if (!text || streaming) return;
    setInput("");

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };
    const botId = `a_${Date.now() + 1}`;
    const placeholder: ChatMessage = {
      id: botId,
      role: "assistant",
      content: "",
      toolCalls: [],
      timestamp: new Date().toISOString(),
    };
    if (activeView === "browse") navigateTo("genie");
    setMessages((prev) => [...prev, userMsg, placeholder]);
    setStreaming(true);

    try {
      await streamGenieChat(text, {
        onToolStart: (entry: ToolTraceEntry) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botId ? { ...m, toolCalls: [...(m.toolCalls || []), entry] } : m
            )
          );
        },
        onToolResult: (entry: ToolTraceEntry) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botId
                ? {
                    ...m,
                    toolCalls: (m.toolCalls || []).map((tc) => (tc.id === entry.id ? entry : tc)),
                  }
                : m
            )
          );
        },
        onDelta: (chunk: string) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === botId ? { ...m, content: m.content + chunk } : m))
          );
        },
        onDone: (payload) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botId
                ? {
                    ...m,
                    content: payload.reply,
                    toolCalls: payload.toolCalls,
                    warnings: payload.warnings,
                    preview: payload.preview,
                    order: payload.order,
                    recommendedDishes: payload.recommendedDishes,
                    quickReplies: payload.quickReplies,
                    engine: payload.engine,
                    latencyMs: payload.latencyMs,
                  }
                : m
            )
          );
          if (payload.cart) setCart(payload.cart);
          setPreview(payload.preview);
          if (payload.order) {
            setOrders((prev) => {
              const exists = prev.some((o) => o.id === payload.order!.id);
              return exists
                ? prev.map((o) => (o.id === payload.order!.id ? payload.order! : o))
                : [payload.order!, ...prev];
            });
          }
          speak(payload.reply);
        },
        onError: (err) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === botId ? { ...m, content: `Sorry, something went wrong: ${err}` } : m))
          );
        },
      });
    } finally {
      setStreaming(false);
    }
  };

  const toggleVoiceInput = () => {
    const SR =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SR) {
      alert("Voice input requires Chrome or Edge with Web Speech API support.");
      return;
    }
    if (listening) {
      setListening(false);
      return;
    }
    const rec = new SR() as {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
    };
    rec.lang = "en-IN";
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setInput(transcript);
        void sendMessage(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleQtyChange = async (dishId: string, qty: number) => {
    const c = await api.updateCartItem(dishId, qty);
    setCart(c);
    setPreview(null);
  };

  const handleClearCart = async () => {
    const c = await api.clearCart();
    setCart(c);
    setPreview(null);
  };

  const handlePreview = async () => {
    const p = await api.previewOrder();
    setPreview(p);
    setCart(p.cart);
  };

  const handleConfirmPlace = async (confirmationId: string, highValueConfirmed: boolean) => {
    try {
      const ord = await api.placeOrder(confirmationId, highValueConfirmed);
      setPreview(null);
      setCart(await api.getCart());
      setOrders((prev) => [ord, ...prev.filter((o) => o.id !== ord.id)]);
      setReturnToCatalogRest(null);
      setViewHistory([]);
      setActiveView("browse");
      setMessages((prev) => [
        ...prev,
        {
          id: `ord_${Date.now()}`,
          role: "assistant",
          content: `Order placed at **${ord.restaurantName}** for **₹${ord.total}**. Share Delivery PIN **${ord.deliveryOtp}** with your delivery partner **${ord.deliveryPartner}** when your order arrives.`,
          order: ord,
          timestamp: new Date().toISOString(),
        },
      ]);
      showToast(`Order placed! Delivery PIN: ${ord.deliveryOtp}`, "ok");
    } catch (err) {
      showToast((err as Error).message, "err");
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      const ord = await api.cancelOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.id === ord.id ? ord : o)));
      setMessages((prev) => prev.map((m) => (m.order && m.order.id === ord.id ? { ...m, order: ord } : m)));
      showToast(`Order cancelled`, "ok");
    } catch (err) {
      showToast((err as Error).message, "err");
    }
  };

  const handleVerifyOrder = async (orderId: string, received: boolean, feedback?: string, rating?: number) => {
    try {
      const ord = await api.verifyOrder(orderId, received, feedback, rating);
      setOrders((prev) => prev.map((o) => (o.id === ord.id ? ord : o)));
      setMessages((prev) => prev.map((m) => (m.order && m.order.id === ord.id ? { ...m, order: ord } : m)));
      showToast(received ? "Delivery verified! Thanks for confirming." : "Issue reported — support notified.", received ? "ok" : "err");
    } catch (err) {
      showToast((err as Error).message || "Could not verify delivery.", "err");
      throw err;
    }
  };

  const handleReorder = async (order: OrderRecord) => {
    try {
      let latestCart: CartView | null = null;
      for (let i = 0; i < order.items.length; i++) {
        latestCart = await api.addToCart(order.items[i].dishId, order.items[i].quantity, i === 0);
      }
      if (latestCart) setCart(latestCart);
      const pv = await api.previewOrder();
      setPreview(pv);
      navigateTo("checkout", null);
      showToast(`Redirected to checkout with ${order.items.length} item(s)!`, "ok");
    } catch (err) {
      showToast((err as Error).message, "err");
    }
  };

  const handleResetChat = async () => {
    await api.resetAgent();
    setMessages([]);
    setPreview(null);
    setReturnToCatalogRest(null);
    setViewHistory([]);
    setActiveView("browse");
  };

  const openCatalog = (opts?: { query?: string; cuisine?: string; city?: string; restaurant?: RestaurantItem | null }) => {
    setCatalogInitQuery(opts?.query || "");
    setCatalogInitCuisine(opts?.cuisine || "All");
    setCatalogInitCity(opts?.city);
    setCatalogInitRest(opts?.restaurant || null);
    setShowCatalog(true);
    window.history.pushState({ modal: "catalog" }, "");
  };

  const handleAddFromMenu = async (dishId: string, dishName: string, sourceRest?: RestaurantItem | null) => {
    try {
      const c = await api.addToCart(dishId, 1, true);
      setCart(c);
      const p = await api.previewOrder();
      setPreview(p);
      setShowCatalog(false);
      navigateTo("checkout", sourceRest || null);
      showToast(`Added ${dishName} — review your order!`, "ok");
    } catch (err) {
      showToast((err as Error).message, "err");
    }
  };

  const handleAddRecommended = async (dish: RecommendedDish) => {
    await handleAddFromMenu(dish.dishId, dish.name);
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F6F3] text-zinc-500 text-sm">
        Loading RasoiOS...
      </div>
    );
  }

  if (!user || !token) {
    return <AuthModal onAuthenticated={(u, t) => void handleAuthenticated(u, t)} />;
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[#F7F6F3]">
      {/* Real Swiggy/Zomato-Style Header */}
      <header className="h-16 shrink-0 border-b border-zinc-200/90 bg-white px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 shadow-[0_1px_3px_rgba(0,0,0,0.03)] z-20 overflow-hidden">
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => void handleResetChat()}
            className="flex items-center gap-2.5 cursor-pointer"
            title="Home"
          >
            <BrandMark />
          </button>
          <div className="text-left leading-tight">
            <button
              type="button"
              onClick={() => void handleResetChat()}
              className="font-display font-extrabold text-lg text-zinc-900 tracking-tight block cursor-pointer"
            >
              RasoiOS
            </button>
            <div className="relative inline-flex items-center gap-1 text-xs font-semibold text-zinc-600 hover:text-[#E23744] transition-colors">
              <MapPin className="w-3.5 h-3.5 text-[#E23744] shrink-0" />
              <span>{user.city}</span>
              <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
              <select
                value={user.city}
                onChange={(e) => void handleSwitchCity(e.target.value)}
                aria-label="Switch delivery city"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Live Header Search Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (navSearch.trim()) {
              openCatalog({ query: navSearch.trim() });
              setNavSearch("");
            } else {
              openCatalog();
            }
          }}
          className="hidden md:flex flex-1 min-w-0 max-w-xs lg:max-w-sm relative"
        >
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder="Search for biryani, dosa, or restaurants..."
            className="w-full rounded-xl border border-zinc-200 bg-[#F4F5F7] pl-10 pr-4 py-2 text-sm text-zinc-900 placeholder-zinc-500 focus:outline-none focus:bg-white focus:border-[#E23744] transition-colors"
          />
        </form>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigateTo("genie")}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-sm font-bold transition-colors cursor-pointer ${
              activeView === "genie"
                ? "border-[#0D3B22] bg-[#0D3B22] text-white"
                : "border-emerald-700/30 bg-emerald-50 hover:bg-[#0D3B22] text-[#0D3B22] hover:text-white"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Genie</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGroupOrder(true)}
            title="Group order with shared link"
            className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-semibold text-zinc-800 transition-colors cursor-pointer"
          >
            <Users className="w-4 h-4 text-[#0D3B22]" />
            <span className="hidden xl:inline">Group</span>
          </button>

          <button
            type="button"
            onClick={() => openCatalog()}
            className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-semibold text-zinc-800 transition-colors cursor-pointer"
          >
            <Store className="w-4 h-4 text-[#E23744]" />
            Menu
          </button>

          <button
            type="button"
            onClick={() => navigateTo("orders")}
            className={`relative flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
              activeView === "orders"
                ? "border-[#E23744] bg-rose-50 text-[#E23744]"
                : "border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800"
            }`}
          >
            <Package className="w-4 h-4" />
            <span className="hidden sm:inline">Orders</span>
            {orders.some((o) => o.status !== "DELIVERED" && o.status !== "CANCELLED") ? (
              <span className="w-2 h-2 rounded-full bg-[#E23744] animate-subtle-pulse" />
            ) : orders.length > 0 ? (
              <span className="text-xs font-bold text-zinc-400">{orders.length}</span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => navigateTo("checkout", null)}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-sm font-bold transition-colors cursor-pointer ${
              activeView === "checkout"
                ? "border-[#E23744] bg-[#E23744] text-white"
                : cart && cart.items.length > 0
                  ? "border-[#267E3E] bg-[#267E3E] text-white hover:bg-[#1f6933]"
                  : "border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800"
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="hidden sm:inline">Cart</span>
            {cart && cart.itemCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-white/25 text-xs font-extrabold leading-none">
                {cart.itemCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setVoiceOn((v) => !v)}
            title={voiceOn ? "Voice replies on" : "Voice replies off"}
            className={`hidden md:inline-flex p-2 rounded-xl border transition-colors cursor-pointer ${
              voiceOn
                ? "border-rose-300 bg-rose-50 text-[#E23744]"
                : "border-zinc-200 bg-white text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
            }`}
          >
            {voiceOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowProfile(true)}
            className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border border-zinc-200 bg-white hover:border-zinc-300 transition-colors cursor-pointer"
          >
            <div className="w-7 h-7 rounded-full bg-zinc-900 text-white flex items-center justify-center">
              <User className="w-3.5 h-3.5" />
            </div>
            <div className="text-left leading-tight hidden lg:block">
              <div className="text-xs font-bold text-zinc-900">{user.name.split(" ")[0]}</div>
              <div className="text-[10px] font-semibold text-[#267E3E] capitalize">
                {user.diet}
                {user.allergens.length ? ` · No ${user.allergens[0]}` : ""}
              </div>
            </div>
          </button>
        </div>
      </header>

      {/* Dedicated Full-Page Views: Genie MCP Workspace | Orders | Checkout | Home */}
      {activeView === "genie" ? (
        <GenieWorkspace
          user={user}
          messages={messages}
          input={input}
          streaming={streaming}
          listening={listening}
          cart={cart}
          preview={preview}
          orders={orders}
          onInputChange={setInput}
          onSend={(override) => void sendMessage(override)}
          onReset={() => void handleResetChat()}
          onBack={goBackOneStep}
          onToggleVoice={toggleVoiceInput}
          onOpenGroupOrder={() => setShowGroupOrder(true)}
          onAddRecommended={(dish) => void handleAddRecommended(dish)}
          onQtyChange={(id, qty) => void handleQtyChange(id, qty)}
          onClearCart={() => void handleClearCart()}
          onPreview={() => void handlePreview()}
          onConfirmPlace={(cid, hv) => void handleConfirmPlace(cid, hv)}
          onCancelOrder={(id) => void handleCancelOrder(id)}
          onVerifyOrder={(id, rec, fb, r) => handleVerifyOrder(id, rec, fb, r)}
          onReorder={(o) => void handleReorder(o)}
        />
      ) : activeView === "orders" ? (
        <div className="flex-1 overflow-y-auto">
          <OrdersPage
            orders={orders}
            onBack={goBackOneStep}
            onBrowseMenu={() => openCatalog()}
            onCancelOrder={(id) => void handleCancelOrder(id)}
            onVerifyOrder={(id, rec, fb, r) => handleVerifyOrder(id, rec, fb, r)}
            onReorder={(o) => void handleReorder(o)}
          />
        </div>
      ) : activeView === "checkout" ? (
        <div className="flex-1 overflow-y-auto">
          {cart && cart.items.length > 0 ? (
            <CheckoutPage
              user={user}
              cart={cart}
              preview={preview}
              busy={streaming}
              onBack={goBackOneStep}
              onAddMore={() => {
                const match = topRestaurants.find((r) => r.id === cart.restaurantId) || null;
                openCatalog({ restaurant: match });
              }}
              onQtyChange={(id, qty) => void handleQtyChange(id, qty)}
              onClearCart={() => {
                void handleClearCart();
              }}
              onPreview={() => void handlePreview()}
              onConfirmPlace={(cid, hv) => void handleConfirmPlace(cid, hv)}
            />
          ) : (
            <div className="min-h-full bg-[#F4F5F7] flex items-center justify-center p-6">
              <div className="w-full max-w-md rounded-3xl bg-white border border-zinc-200 shadow-sm p-8 text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-rose-50 text-[#E23744] flex items-center justify-center mx-auto">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-extrabold text-zinc-900">Your cart is empty</h2>
                  <p className="text-xs text-zinc-500 leading-relaxed">
                    Add your favorite dishes to start an order, apply coupons, and get live delivery tracking.
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={goBackOneStep}
                    className="px-4 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-bold text-zinc-700 cursor-pointer"
                  >
                    ← Go Back
                  </button>
                  <button
                    type="button"
                    onClick={() => openCatalog()}
                    className="px-4 py-2 rounded-xl bg-[#E23744] hover:bg-[#c82d39] text-white text-xs font-bold cursor-pointer"
                  >
                    Browse Menu
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* Main Discovery Feed / Order Chat Column */}
        <main className={`flex-1 flex flex-col min-h-0 overflow-hidden ${messages.length === 0 ? "bg-white" : "bg-[#F4F5F7]"}`}>
          <div
            ref={browseScrollRef}
            className={`flex-1 overflow-y-auto relative ${messages.length > 0 ? "bg-cover bg-center bg-fixed" : ""}`}
            style={
              messages.length > 0
                ? {
                    backgroundImage:
                      "linear-gradient(180deg, rgba(244,245,247,0.88) 0%, rgba(244,245,247,0.92) 50%, rgba(244,245,247,0.95) 100%), url('/img/thali.jpg')",
                  }
                : undefined
            }
          >
            {messages.length === 0 ? (
              <div>
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-10">
                {/* Editorial Food Hero Banner */}
                <div className="relative rounded-[28px] overflow-hidden min-h-[340px] sm:min-h-[390px] flex items-center bg-[#14110F] shadow-[0_24px_60px_-24px_rgba(17,17,19,0.42)] border border-black/10">
                  <img
                    src="/bhojan-hero.jpg"
                    alt="Fresh Indian food spread"
                    className="absolute inset-0 w-full h-full object-cover object-right scale-[1.02] select-none pointer-events-none"
                  />
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        "linear-gradient(96deg, rgba(16,13,11,0.95) 0%, rgba(16,13,11,0.82) 42%, rgba(16,13,11,0.28) 72%, rgba(16,13,11,0.14) 100%)",
                    }}
                  />
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        "radial-gradient(600px circle at 12% 20%, rgba(226,55,68,0.18), transparent 60%)",
                    }}
                  />

                  <div className="relative z-10 w-full p-7 sm:p-11 lg:p-12 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
                    <div className="max-w-xl space-y-5">
                      <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs sm:text-sm font-semibold tracking-wide text-zinc-100">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-subtle-pulse" />
                        {user.city} · {topRestaurants.length} kitchens open right now
                      </span>

                      <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-extrabold text-white tracking-[-0.03em] leading-[1.04]">
                        Fresh food,
                        <br />
                        <span className="text-amber-200">checked</span> for you.
                      </h1>

                      <p className="text-base sm:text-lg text-zinc-200/90 leading-relaxed max-w-md">
                        Every dish verified for your{" "}
                        <span className="text-white font-semibold capitalize">{user.diet}</span>
                        {user.allergens.length > 0 ? ` · No ${user.allergens.join(", ")}` : ""} profile before it reaches your cart.
                      </p>

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => openCatalog()}
                          className="group inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#E23744] hover:bg-[#cc2f3b] text-white text-sm sm:text-base font-bold shadow-[0_12px_28px_-10px_rgba(226,55,68,0.75)] transition-all hover:-translate-y-0.5 cursor-pointer"
                        >
                          <span>Browse Restaurants</span>
                          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 border-t border-white/12 text-xs sm:text-sm text-zinc-300">
                        <div>
                          <span className="font-display font-extrabold text-white text-base mr-1.5">120+</span>
                          Verified kitchens
                        </div>
                        <div className="hidden sm:block h-3.5 w-px bg-white/20" />
                        <div>
                          <span className="font-display font-extrabold text-white text-base mr-1.5">~25m</span>
                          Avg delivery
                        </div>
                        <div className="hidden sm:block h-3.5 w-px bg-white/20" />
                        <div>
                          <span className="font-display font-extrabold text-white text-base mr-1.5">6</span>
                          Indian cities
                        </div>
                      </div>
                    </div>

                    {/* Crisp Floating Active Protection Card */}
                    <button
                      type="button"
                      onClick={() => setShowProfile(true)}
                      className="hidden lg:flex flex-col gap-3 w-[250px] shrink-0 text-left rounded-2xl bg-zinc-950/65 hover:bg-zinc-950/78 backdrop-blur-md border border-white/15 p-4 shadow-2xl transition-all hover:-translate-y-0.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                          <ShieldCheck className="w-4 h-4" />
                          Safety Active
                        </span>
                        <span className="text-[11px] font-semibold text-zinc-300 underline underline-offset-2">
                          Edit
                        </span>
                      </div>
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between py-1 border-b border-white/10">
                          <span className="text-zinc-400">Diet</span>
                          <span className="font-bold text-white capitalize">{user.diet}</span>
                        </div>
                        <div className="flex items-center justify-between py-1 border-b border-white/10">
                          <span className="text-zinc-400">Blocked</span>
                          <span className="font-bold text-white truncate max-w-[130px] capitalize">
                            {user.allergens.length > 0 ? user.allergens.join(", ") : "None"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between py-1">
                          <span className="text-zinc-400">Budget</span>
                          <span className="font-bold text-amber-200">₹{user.budget}</span>
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Elevated Signature Deep-Emerald Genie Quick-Order Card */}
                <section className="relative rounded-[28px] overflow-hidden bg-gradient-to-br from-[#082B18] via-[#0E4025] to-[#072314] text-white p-7 sm:p-9 shadow-[0_22px_50px_-24px_rgba(13,59,34,0.65)] border border-emerald-700/35">
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        "radial-gradient(520px circle at 85% 20%, rgba(52,211,153,0.16), transparent 55%), radial-gradient(400px circle at 8% 95%, rgba(251,191,36,0.10), transparent 55%)",
                    }}
                  />
                  <img
                    src="/img/thali.jpg"
                    alt=""
                    aria-hidden="true"
                    className="hidden md:block absolute -right-10 -bottom-14 w-72 h-72 object-cover rounded-full opacity-[0.14] pointer-events-none select-none ring-1 ring-white/20"
                  />

                  <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
                    <div className="lg:col-span-6 space-y-4">
                      <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-400/12 border border-emerald-300/25 text-xs font-bold uppercase tracking-wider text-emerald-200">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        Genie · Ordering in {user.city}
                      </span>

                      <h2 className="font-display text-3xl sm:text-[34px] font-extrabold tracking-[-0.02em] leading-[1.12]">
                        What are you craving
                        <br className="hidden sm:block" /> in {user.city}?
                      </h2>

                      <p className="text-sm sm:text-[15px] text-emerald-100/85 leading-relaxed max-w-lg">
                        Type in English or Hinglish. We verify every dish against your{" "}
                        <span className="font-semibold text-white capitalize">{user.diet}</span>
                        {user.allergens.length > 0 ? ` · No ${user.allergens.join(", ")}` : ""} profile and confirm your bill first.
                      </p>

                      <div className="flex flex-wrap gap-2 pt-0.5">
                        {[
                          `Spicy veg under ₹300 in ${user.city}`,
                          `Best rated in ${user.city}`,
                          `Dessert under ₹150`,
                          `Bhai kuch teekha bhejo`,
                        ].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => void sendMessage(chip)}
                            className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/18 text-xs font-semibold text-white transition-all hover:-translate-y-0.5 cursor-pointer"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="lg:col-span-6 space-y-3.5">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void sendMessage();
                        }}
                        className="rounded-2xl bg-white p-2 flex items-center gap-2 shadow-[0_20px_45px_-16px_rgba(0,0,0,0.45)] ring-1 ring-white/40 focus-within:ring-4 focus-within:ring-emerald-300/30 transition-all"
                      >
                        <button
                          type="button"
                          onClick={toggleVoiceInput}
                          title="Voice order"
                          className={`p-2.5 rounded-xl transition-colors cursor-pointer shrink-0 ${
                            listening
                              ? "bg-rose-50 text-[#E23744] animate-subtle-pulse"
                              : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200 hover:text-zinc-950"
                          }`}
                        >
                          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        </button>
                        <input
                          type="text"
                          value={input}
                          onChange={(e) => setInput(e.target.value)}
                          placeholder='Try "spicy veg under ₹300" or "dosa"'
                          className="flex-1 min-w-0 px-2 py-2.5 text-sm sm:text-[15px] text-zinc-900 placeholder-zinc-400 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={streaming || !input.trim()}
                          className="px-5 py-2.5 rounded-xl bg-[#E23744] hover:bg-[#cc2f3b] text-white text-sm font-bold disabled:opacity-45 flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0"
                        >
                          <Send className="w-4 h-4" />
                          <span>Ask</span>
                        </button>
                      </form>

                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-100/85 px-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                            Live cart sync
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                            Approval first
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                            Drop PIN
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigateTo("genie")}
                          className="inline-flex items-center gap-1 font-bold text-white hover:text-emerald-200 underline underline-offset-4 cursor-pointer"
                        >
                          <span>Open full assistant</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </section>

                {/* "What's on your mind?" Evenly Spaced Cuisine Strip */}
                <section className="space-y-5 pb-8 border-b border-zinc-200/80">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-extrabold text-2xl sm:text-[26px] text-zinc-900 tracking-tight">
                      What’s on your mind?
                    </h2>
                    <button
                      type="button"
                      onClick={() => openCatalog()}
                      className="text-sm font-bold text-[#E23744] hover:underline cursor-pointer"
                    >
                      See all →
                    </button>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-3 sm:gap-4">
                    {CUISINE_CARDS.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => openCatalog({ cuisine: c.name })}
                        className="group flex flex-col items-center gap-2.5 cursor-pointer"
                      >
                        <div className="w-16 h-16 sm:w-20 sm:h-20 lg:w-24 lg:h-24 rounded-full overflow-hidden border border-zinc-200 group-hover:border-[#E23744] transition-colors bg-zinc-100">
                          <img
                            src={c.img}
                            alt={c.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                        <span className="text-sm font-semibold text-zinc-800 group-hover:text-zinc-950 text-center leading-tight">
                          {c.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Crisp Offers Strip */}
                <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {[
                    { code: "SAVE20", title: "20% OFF up to ₹120", sub: "Orders above ₹349", icon: BadgePercent, tint: "text-[#E23744] bg-rose-50" },
                    { code: "RASOI50", title: "Flat ₹50 OFF", sub: "Orders above ₹199", icon: BadgePercent, tint: "text-amber-700 bg-amber-50" },
                    { code: "FREEDEL", title: "FREE Delivery", sub: "Orders ₹499 & above", icon: Truck, tint: "text-[#267E3E] bg-emerald-50" },
                  ].map((offer) => {
                    const Icon = offer.icon;
                    return (
                      <div
                        key={offer.code}
                        className="rounded-2xl border border-zinc-200 bg-white px-4 py-3.5 flex items-center gap-3.5 hover:border-zinc-300 transition-colors"
                      >
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${offer.tint}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-zinc-900 truncate">{offer.title}</p>
                          <p className="text-xs text-zinc-500 truncate">{offer.sub}</p>
                        </div>
                        <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-zinc-100 text-zinc-700 shrink-0">
                          {offer.code}
                        </span>
                      </div>
                    );
                  })}
                </section>

                {/* Top Restaurants Grid with Live Filter Chips */}
                {topRestaurants.length > 0 && (
                  <section className="space-y-5 pt-1 pb-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <h2 className="font-display font-extrabold text-2xl sm:text-[26px] text-zinc-900 tracking-tight">
                        Top restaurants in {user.city}
                      </h2>
                      <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                        {(
                          [
                            { id: "all", label: "All" },
                            { id: "rating", label: "Ratings 4.5+" },
                            { id: "fast", label: "Fast Delivery" },
                            { id: "budget", label: "Under ₹200" },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setHomeFilter(f.id)}
                            className={`px-3.5 py-1.5 rounded-full text-sm font-semibold border whitespace-nowrap transition-colors cursor-pointer ${
                              homeFilter === f.id
                                ? "bg-zinc-900 border-zinc-900 text-white"
                                : "bg-white border-zinc-200 text-zinc-700 hover:border-zinc-400"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => openCatalog()}
                          className="text-sm font-bold text-[#E23744] hover:underline whitespace-nowrap pl-1 cursor-pointer"
                        >
                          See all →
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                      {topRestaurants
                        .filter((r) => {
                          if (homeFilter === "rating") return r.rating >= 4.5;
                          if (homeFilter === "fast") return r.estimated_eta_minutes <= 30;
                          if (homeFilter === "budget") return (r.min_dish_price ?? 999) <= 200;
                          return true;
                        })
                        .map((r, idx) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => openCatalog({ restaurant: r })}
                          className="group text-left rounded-2xl bg-white overflow-hidden transition-transform hover:-translate-y-0.5 cursor-pointer"
                        >
                          <div className="relative h-48 rounded-2xl overflow-hidden bg-zinc-100">
                            <img
                              src={getRestaurantImage(r.cuisine, r.id, r.name, idx)}
                              alt={r.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                            <span className="absolute top-3 right-3 text-xs font-bold px-2.5 py-1 rounded-md bg-white text-zinc-900 shadow-xs">
                              {r.estimated_eta_minutes} mins
                            </span>
                            {r.min_dish_price && (
                              <span className="absolute bottom-3 left-3 text-white text-base font-extrabold tracking-tight drop-shadow">
                                ITEMS AT ₹{r.min_dish_price}
                              </span>
                            )}
                          </div>
                          <div className="pt-3 pb-1 px-0.5 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-lg font-bold text-zinc-900 truncate">{r.name}</h3>
                              <RatingPill rating={r.rating} />
                            </div>
                            <p className="text-sm text-zinc-600 truncate">{r.cuisine} · {r.city}</p>
                            <p className="text-xs font-semibold text-[#267E3E]">
                              {r.matching_safe_dishes} {user.diet}-safe items
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
                </div>

                {/* Edge-to-Edge Interactive Safety Inspector & 3-Column Trust Row */}
                <SafetyDemoSection
                  user={user}
                  onBrowseMenu={() => openCatalog()}
                />

                {/* Edge-to-Edge Deep Forest Green Footer */}
                <SiteFooter
                  onOpenInfo={(tab) => setInfoTab(tab)}
                  onBrowseMenu={(opts) => {
                    if (opts?.city) {
                      void handleSwitchCity(opts.city);
                      openCatalog({ city: opts.city });
                    } else {
                      openCatalog(opts);
                    }
                  }}
                  onOpenOrders={() => navigateTo("orders")}
                  onOpenCart={() => navigateTo("checkout", null)}
                />
              </div>
            ) : (
              <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 space-y-5">
                {/* Clean Back to Home Bar inside Chat */}
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200/80">
                  <button
                    type="button"
                    onClick={() => void handleResetChat()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 text-xs font-bold text-zinc-800 shadow-xs cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back to Home
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigateTo("orders")}
                      className="text-xs font-semibold text-zinc-600 hover:text-[#E23744] cursor-pointer"
                    >
                      View all orders
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleResetChat()}
                      className="p-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:text-zinc-900 cursor-pointer"
                      title="New search"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {messages.map((msg, msgIdx) => {
                  const isLatestMessage = msgIdx === messages.length - 1;
                  return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    {msg.role === "assistant" && (
                      <div className="mt-0.5">
                        <BrandMark size="sm" />
                      </div>
                    )}

                    <div className={`max-w-[86%] space-y-2.5 ${msg.role === "user" ? "items-end flex flex-col" : "w-full"}`}>
                      {/* Compact collapsed activity summary (zero clutter) */}
                      {msg.role === "assistant" && msg.toolCalls && msg.toolCalls.length > 0 && (
                        <ActivitySummary entries={msg.toolCalls} />
                      )}

                      {/* Safety Alerts */}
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

                      {/* Thinking Indicator */}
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

                      {/* Message Bubble */}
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

                      {/* Real Dish Photo Recommendation Cards */}
                      {msg.recommendedDishes && msg.recommendedDishes.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                          {msg.recommendedDishes.slice(0, 4).map((d) => (
                            <div
                              key={d.dishId}
                              className="rounded-2xl border border-zinc-200/90 bg-white p-2.5 flex items-center gap-3 shadow-xs hover:shadow-md transition-all"
                            >
                              <img
                                src={getDishImage(d.name)}
                                alt={d.name}
                                className="w-16 h-16 rounded-xl object-cover shrink-0 bg-zinc-100"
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
                                onClick={() => void handleAddRecommended(d)}
                                className="px-3 py-1.5 rounded-lg bg-white border border-emerald-600/40 text-[#267E3E] hover:bg-[#267E3E] hover:text-white text-xs font-extrabold transition-colors shrink-0 cursor-pointer shadow-xs"
                              >
                                ADD
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Inline Order Card */}
                      {msg.order && (
                        <div className="max-w-md pt-0.5">
                          <OrderTimelineCard
                            order={msg.order}
                            onCancel={(id) => void handleCancelOrder(id)}
                            onVerify={(id, rec, fb, r) => handleVerifyOrder(id, rec, fb, r)}
                            onReorder={(o) => void handleReorder(o)}
                          />
                        </div>
                      )}

                      {/* Quick Action Chips — only active on latest message */}
                      {isLatestMessage && msg.quickReplies && msg.quickReplies.length > 0 && !streaming && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {msg.quickReplies.map((qr) => (
                            <button
                              key={qr}
                              type="button"
                              onClick={() => void sendMessage(qr)}
                              className="px-3 py-1.5 rounded-full border border-zinc-200 bg-white hover:border-[#E23744] hover:text-[#E23744] text-zinc-700 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                            >
                              {qr}
                            </button>
                          ))}
                        </div>
                      )}
                      {!isLatestMessage && msg.preview && (
                        <p className="text-[11px] font-medium text-zinc-400 italic pt-0.5">
                          Preview superseded by newer update
                        </p>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Persistent Bottom Order Bar (only inside active chat — never under the home footer) */}
          {messages.length > 0 && (
          <div className="shrink-0 border-t border-zinc-200 bg-white p-3.5 sm:px-6 shadow-[0_-2px_8px_rgba(0,0,0,0.03)]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
              className="max-w-3xl mx-auto flex items-center gap-2"
            >
              <button
                type="button"
                onClick={toggleVoiceInput}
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
                onChange={(e) => setInput(e.target.value)}
                placeholder='Tell us what you crave… e.g. "spicy veg meal under ₹300 in 30 min"'
                className="flex-1 rounded-xl border border-zinc-200 bg-[#F4F5F7] px-4 py-2.5 text-sm text-zinc-900 placeholder-zinc-500 focus:outline-none focus:bg-white focus:ring-2 focus:ring-rose-500/15 focus:border-[#E23744] transition-all"
              />
              <button
                type="submit"
                disabled={streaming || !input.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#E23744] hover:bg-[#c82d39] text-white text-sm font-bold shadow-xs disabled:opacity-40 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </div>
          )}
        </main>
      </div>
      )}

      {/* Preferences & MCP Drawer */}
      {showProfile && (
        <ProfileMcpDrawer
          user={user}
          token={token}
          onClose={() => setShowProfile(false)}
          onUpdated={(u) => {
            setUser(u);
            setHomeFilter("all");
            void refreshAll(u.city);
          }}
          onLogout={() => {
            saveToken(null);
            setUser(null);
            setToken(null);
            setShowProfile(false);
          }}
        />
      )}

      {/* Floating Toast Notification */}
      {toast && (
        <div
          className={`fixed top-18 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full text-xs font-semibold shadow-lg border transition-all ${
            toast.tone === "ok"
              ? "bg-emerald-600 text-white border-emerald-700"
              : "bg-rose-600 text-white border-rose-700"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Restaurant & Safe-Menu Explorer Modal */}
      {showCatalog && (
        <RestaurantMenuModal
          user={user}
          initialQuery={catalogInitQuery}
          initialCuisine={catalogInitCuisine}
          initialCity={catalogInitCity}
          initialRestaurant={catalogInitRest}
          onClose={() => setShowCatalog(false)}
          onAddDish={handleAddFromMenu}
        />
      )}

      {/* Privacy, Terms, Contact, Developer Portal, FAQ & Data Sources Modal */}
      {infoTab && (
        <InfoModal
          initialTab={infoTab}
          token={token}
          userEmail={user.email}
          onClose={() => setInfoTab(null)}
        />
      )}

      {/* Shared-Link Group Order Modal (Bonus) */}
      {showGroupOrder && (
        <GroupOrderModal
          user={user}
          initialCode={groupInitCode}
          restaurants={topRestaurants}
          onClose={() => setShowGroupOrder(false)}
          onMergedToCheckout={(c, p) => {
            setCart(c);
            setPreview(p);
            navigateTo("checkout", null);
            showToast("Group cart merged — review & confirm your order!", "ok");
          }}
        />
      )}
    </div>
  );
}
