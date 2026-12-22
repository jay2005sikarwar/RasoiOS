import type { CartView, OrderPreview, OrderRecord, RestaurantItem, ToolTraceEntry, UserProfile } from "./types";

const TOKEN_KEY = "rasoios_token";

export const UNAUTHORIZED_EVENT = "rasoios:unauthorized";

function handleUnauthorized(): void {
  saveToken(null);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
  }
}

const DEFAULT_PROD_API = "https://rasoios-xc88.onrender.com";

/** Backend origin: uses VITE_API_URL when set, auto-connects Vercel deploys to Render, and stays same-origin locally. */
export const API_ORIGIN = (
  import.meta.env.VITE_API_URL ||
  (typeof window !== "undefined" && window.location.hostname.endsWith(".vercel.app") ? DEFAULT_PROD_API : "")
)
  .trim()
  .replace(/\/+$/, "");

export function getApiOrigin(): string {
  return API_ORIGIN || window.location.origin;
}

export function getApiUrl(path: string): string {
  return `${API_ORIGIN}/api${path}`;
}

export function getMcpUrl(): string {
  return `${getApiOrigin()}/mcp`;
}

export function getSavedToken(): string | null {
  return (
    localStorage.getItem(TOKEN_KEY) ||
    localStorage.getItem("bhojanbot_token") ||
    localStorage.getItem("twiggy_genie_token")
  );
}

export function saveToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.removeItem("bhojanbot_token");
    localStorage.removeItem("twiggy_genie_token");
  } else {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem("bhojanbot_token");
    localStorage.removeItem("twiggy_genie_token");
  }
}

async function apiFetch<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const token = getSavedToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(opts.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const resp = await fetch(getApiUrl(path), { ...opts, headers });
  const data = await resp.json().catch(() => ({}));
  if (resp.status === 401 && token && !path.startsWith("/auth/")) {
    handleUnauthorized();
    throw new Error("Your session expired. Please sign in again.");
  }
  if (!resp.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${resp.status})`);
  }
  return data as T;
}

export const api = {
  signup: (payload: {
    email: string;
    password: string;
    name: string;
    diet: string;
    allergens: string[];
    city: string;
    address?: string;
    budget?: number;
  }) => apiFetch<{ user: UserProfile; token: string }>("/auth/signup", { method: "POST", body: JSON.stringify(payload) }),

  login: (email: string, password: string) =>
    apiFetch<{ user: UserProfile; token: string }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),

  getProfile: () =>
    apiFetch<{ user: UserProfile; favorites: Array<{ dishId: string; dishName: string; restaurantName: string; orderCount: number }> }>("/profile"),

  updateProfile: (patch: Partial<Pick<UserProfile, "name" | "diet" | "allergens" | "city" | "address" | "budget">>) =>
    apiFetch<{ user: UserProfile }>("/profile", { method: "PUT", body: JSON.stringify(patch) }),

  getSuggestions: () =>
    apiFetch<{
      mealPeriod: string;
      engine: string;
      favorites: Array<{ dishId: string; dishName: string; restaurantName: string; orderCount: number }>;
      prompts: string[];
    }>("/agent/suggestions"),

  resetAgent: () => apiFetch<{ ok: boolean }>("/agent/reset", { method: "POST" }),

  getCart: () => apiFetch<CartView>("/cart"),

  addToCart: (dishId: string, quantity = 1, replaceCart = false) =>
    apiFetch<CartView>("/cart/items", { method: "POST", body: JSON.stringify({ dishId, quantity, replaceCart }) }),

  updateCartItem: (dishId: string, quantity: number) =>
    apiFetch<CartView>(`/cart/items/${dishId}`, { method: "PUT", body: JSON.stringify({ quantity }) }),

  clearCart: () => apiFetch<CartView>("/cart", { method: "DELETE" }),

  previewOrder: () => apiFetch<OrderPreview>("/orders/preview", { method: "POST" }),

  placeOrder: (confirmationId: string, highValueConfirmed = false) =>
    apiFetch<OrderRecord>("/orders", {
      method: "POST",
      body: JSON.stringify({ confirmationId, highValueConfirmed }),
    }),

  listOrders: () => apiFetch<{ orders: OrderRecord[] }>("/orders"),

  cancelOrder: (orderId: string) =>
    apiFetch<OrderRecord>(`/orders/${orderId}/cancel`, { method: "POST", body: JSON.stringify({ reason: "Cancelled by user" }) }),

  verifyOrder: (orderId: string, received: boolean, feedback?: string, rating?: number) =>
    apiFetch<OrderRecord>(`/orders/${orderId}/verify`, {
      method: "POST",
      body: JSON.stringify({ received, feedback, rating }),
    }),

  searchRestaurants: (params: Record<string, string>) => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch<{ restaurants: RestaurantItem[]; totalMatched: number }>(`/restaurants?${qs}`);
  },

  getMenu: (restaurantId: string) =>
    apiFetch<{
      restaurant: { id: string; name: string; city: string; cuisine: string; description: string; is_open: boolean; rating: number; injection_warning: boolean };
      dishes: Array<{
        id: string;
        name: string;
        veg_type: "veg" | "egg" | "nonveg";
        jain_friendly: boolean;
        spice_level: number;
        allergens: string[];
        price: number;
        estimated_eta_minutes: number;
        rating: number;
        safe_for_user: boolean;
        blocked_reasons: string[];
      }>;
    }>(`/restaurants/${restaurantId}/menu`),

  createGroupOrder: (restaurantId: string) =>
    apiFetch<import("../components/GroupOrderModal").GroupOrderData>("/groups", {
      method: "POST",
      body: JSON.stringify({ restaurantId }),
    }),

  getGroupOrder: (code: string) =>
    apiFetch<import("../components/GroupOrderModal").GroupOrderData>(`/groups/${encodeURIComponent(code)}`),

  addGroupOrderItem: (
    code: string,
    payload: {
      participantName: string;
      participantDiet: string;
      participantAllergens: string[];
      dishId: string;
      quantity: number;
    }
  ) =>
    apiFetch<import("../components/GroupOrderModal").GroupOrderData>(`/groups/${encodeURIComponent(code)}/items`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  removeGroupOrderItem: (code: string, itemId: number) =>
    apiFetch<import("../components/GroupOrderModal").GroupOrderData>(
      `/groups/${encodeURIComponent(code)}/items/${itemId}`,
      { method: "DELETE" }
    ),

  checkoutGroupOrder: (code: string) =>
    apiFetch<{
      ok: boolean;
      group: import("../components/GroupOrderModal").GroupOrderData;
      cart: CartView;
      preview: OrderPreview | null;
    }>(`/groups/${encodeURIComponent(code)}/checkout`, { method: "POST" }),
};

export interface StreamHandlers {
  onThinking?: (label: string) => void;
  onToolStart: (entry: ToolTraceEntry) => void;
  onToolResult: (entry: ToolTraceEntry) => void;
  onDelta: (text: string) => void;
  onDone: (payload: {
    reply: string;
    toolCalls: ToolTraceEntry[];
    engine: string;
    latencyMs: number;
    preview: OrderPreview | null;
    cart: CartView | null;
    order: OrderRecord | null;
    warnings: string[];
    recommendedDishes: Array<{
      dishId: string;
      name: string;
      restaurantId: string;
      restaurantName: string;
      price: number;
      spiceLevel: number;
      vegType: string;
      jainFriendly: boolean;
    }>;
    quickReplies: string[];
  }) => void;
  onError: (err: string) => void;
}

export async function streamGenieChat(message: string, handlers: StreamHandlers): Promise<void> {
  const token = getSavedToken();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 28000);
  let resp: Response;
  try {
    resp = await fetch(getApiUrl("/agent/chat"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ message }),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timeout);
    const isAbort = (err as Error)?.name === "AbortError";
    handlers.onError(isAbort ? "Response timed out — please try again." : (err as Error).message || "Network error");
    return;
  }

  if (!resp.ok || !resp.body) {
    clearTimeout(timeout);
    if (resp.status === 401 && token) {
      handleUnauthorized();
      handlers.onError("Your session expired — please sign in again.");
      return;
    }
    const text = await resp.text().catch(() => "");
    handlers.onError(text || `Chat failed (${resp.status})`);
    return;
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() || "";

      for (const chunk of chunks) {
        const lines = chunk.split("\n");
        let event = "message";
        let dataRaw = "";
        for (const line of lines) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) dataRaw += line.slice(5).trim();
        }
        if (!dataRaw) continue;
        try {
          const data = JSON.parse(dataRaw);
          if (event === "thinking") handlers.onThinking?.(data.label || "Thinking...");
          else if (event === "tool_start") handlers.onToolStart({ ...data, pending: true });
          else if (event === "tool_result") handlers.onToolResult({ ...data, pending: false });
          else if (event === "delta") handlers.onDelta(data.text || "");
          else if (event === "done") handlers.onDone(data);
          else if (event === "error") handlers.onError(data.error || "Unknown error");
        } catch {
          // Ignore malformed frame
        }
      }
    }
  } finally {
    clearTimeout(timeout);
  }
}
