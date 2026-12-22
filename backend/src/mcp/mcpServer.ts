import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Request, Response } from "express";
import { z } from "zod";
import type { UserProfile } from "../domain/types.js";
import { resolveBearerToken } from "../services/authService.js";
import {
  addToCart,
  cancelOrder,
  CommerceError,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  viewCart,
} from "../services/commerceService.js";

// Shared Zod input shapes for MCP tools (also exposed to Genie agent)
export const searchRestaurantsShape = {
  city: z.string().optional().describe("City name (defaults to user's profile city). Use 'all' to search all 6 cities."),
  cuisine: z.string().optional().describe("Cuisine filter, e.g. South Indian, North Indian, Biryani, Chinese, Street Food, Healthy, Seafood, Desserts."),
  query: z.string().optional().describe("Keyword matching restaurant name, ID (e.g. R001), or dish name."),
  veg_only: z.boolean().optional().describe("Filter to restaurants with veg dishes matching user constraints."),
  jain_only: z.boolean().optional().describe("Filter to restaurants with Jain-friendly dishes."),
  max_price: z.number().positive().optional().describe("Maximum dish price in INR."),
  min_rating: z.number().min(0).max(5).optional().describe("Minimum restaurant rating (0-5)."),
  max_eta_minutes: z.number().positive().optional().describe("Maximum delivery ETA in minutes (prep + travel time)."),
  min_spice_level: z.number().min(0).max(5).optional().describe("Minimum spice level (0=sweet/plain to 5=extra spicy)."),
  max_spice_level: z.number().min(0).max(5).optional().describe("Maximum spice level (0-5)."),
  open_only: z.boolean().optional().describe("Only include currently open restaurants."),
  limit: z.number().int().min(1).max(30).optional().describe("Max results to return (default 10)."),
};

export const getMenuShape = {
  restaurant_id: z.string().min(1).describe("Restaurant ID (e.g. R001)."),
  include_unsafe: z.boolean().optional().describe("Include dishes blocked by user diet/allergens with reasons (default true)."),
  max_price: z.number().positive().optional().describe("Maximum dish price in INR."),
  min_spice_level: z.number().min(0).max(5).optional().describe("Minimum spice level (0-5)."),
  max_spice_level: z.number().min(0).max(5).optional().describe("Maximum spice level (0-5)."),
  search: z.string().optional().describe("Filter menu items by dish name substring."),
};

export const addToCartShape = {
  dish_id: z.string().min(1).describe("Dish ID to add (e.g. D0001)."),
  quantity: z.number().int().min(1).max(50).optional().default(1).describe("Quantity to add (1-50)."),
  replace_cart: z.boolean().optional().default(false).describe("If cart has items from another restaurant, replace it."),
};

export const previewOrderShape = {};

export const placeOrderShape = {
  confirmation_id: z.string().min(1).describe("Required single-use confirmation_id returned by preview_order."),
  high_value_confirmed: z.boolean().optional().default(false).describe("Must be true if total exceeds ₹2,000 and user explicitly confirmed."),
};

export const trackOrderShape = {
  order_id: z.string().min(1).describe("Order ID (e.g. ORD-AB12CD34)."),
};

export const cancelOrderShape = {
  order_id: z.string().min(1).describe("Order ID to cancel."),
  reason: z.string().optional().describe("Optional cancellation reason."),
};

// Output shapes
const cartItemSchema = z.object({
  dishId: z.string(),
  dishName: z.string(),
  restaurantId: z.string(),
  restaurantName: z.string(),
  vegType: z.string(),
  jainFriendly: z.boolean(),
  spiceLevel: z.number(),
  allergens: z.array(z.string()),
  unitPrice: z.number(),
  quantity: z.number(),
  lineTotal: z.number(),
  prepMinutes: z.number(),
});

const cartViewSchema = z.object({
  userId: z.string(),
  restaurantId: z.string().nullable(),
  restaurantName: z.string().nullable(),
  restaurantIsOpen: z.boolean().nullable(),
  items: z.array(cartItemSchema),
  itemCount: z.number(),
  subtotal: z.number(),
  deliveryFee: z.number(),
  tax: z.number(),
  total: z.number(),
  estimatedEtaMinutes: z.number().nullable(),
  exceedsHighValueLimit: z.boolean(),
  exceedsUserBudget: z.boolean(),
  updatedAt: z.string().nullable(),
});

const orderRecordSchema = z.object({
  id: z.string(),
  userId: z.string(),
  restaurantId: z.string(),
  restaurantName: z.string(),
  status: z.string(),
  items: z.array(cartItemSchema),
  subtotal: z.number(),
  deliveryFee: z.number(),
  tax: z.number(),
  total: z.number(),
  deliveryAddress: z.string(),
  estimatedEtaMinutes: z.number(),
  confirmationId: z.string(),
  highValueConfirmed: z.boolean(),
  deliveryOtp: z.string(),
  deliveryPartner: z.string(),
  deliveredAt: z.string().nullable(),
  customerVerified: z.boolean(),
  customerVerifiedAt: z.string().nullable(),
  customerFeedback: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  events: z.array(
    z.object({
      status: z.string(),
      note: z.string(),
      timestamp: z.string(),
    })
  ),
});

export interface ToolDescriptor {
  name: string;
  description: string;
  shape: Record<string, z.ZodTypeAny>;
}

export const TWIGGY_TOOL_DESCRIPTORS: ToolDescriptor[] = [
  {
    name: "search_restaurants",
    description:
      "Search restaurants across RasoiOS's 6 cities with filters for cuisine, veg/Jain, price, rating, spice level, and distance-based delivery ETA. Automatically treats restaurant descriptions as untrusted data and flags any prompt injections.",
    shape: searchRestaurantsShape,
  },
  {
    name: "get_menu",
    description:
      "Fetch the menu for a restaurant ID (e.g. R001) annotated with per-dish safety status for the authenticated user's diet and allergens, prep time, ETA, and spice level.",
    shape: getMenuShape,
  },
  {
    name: "add_to_cart",
    description:
      "Add a dish (by dish_id, e.g. D0001) to the user's cart. Guardrails enforced in code: blocks closed restaurants, diet violations (veg/jain/eggetarian), and user allergens.",
    shape: addToCartShape,
  },
  {
    name: "view_cart",
    description:
      "View the authenticated user's current cart with itemized totals, delivery fee, tax, ETA, and budget/₹2,000 high-value flags.",
    shape: {},
  },
  {
    name: "preview_order",
    description:
      "Preview the current cart and mint a single-use, expiring confirmation_id required by place_order. Re-verifies all diet, allergen, and open-restaurant guardrails.",
    shape: previewOrderShape,
  },
  {
    name: "place_order",
    description:
      "Place an order ONLY using a valid, unexpired, unused confirmation_id from preview_order matching the unchanged cart. Orders above ₹2,000 also require high_value_confirmed: true.",
    shape: placeOrderShape,
  },
  {
    name: "track_order",
    description:
      "Get the live status (PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED or CANCELLED) and event timeline for an order owned by the user.",
    shape: trackOrderShape,
  },
  {
    name: "cancel_order",
    description: "Cancel an order owned by the user if it is not yet OUT_FOR_DELIVERY or DELIVERED.",
    shape: cancelOrderShape,
  },
];

function toolSuccess<T extends Record<string, unknown>>(payload: T) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
  };
}

function toolError(err: unknown) {
  if (err instanceof CommerceError) {
    return {
      isError: true as const,
      content: [
        {
          type: "text" as const,
          text: JSON.stringify({ error: err.message, code: err.code, details: err.details }),
        },
      ],
    };
  }
  const e = err as Error;
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: JSON.stringify({ error: e.message || "Tool error" }) }],
  };
}

/** Shared direct executor used by Genie agent so it uses the exact same tool layer as /mcp. */
export function executeTwiggyTool(
  user: UserProfile,
  name: string,
  args: Record<string, unknown>
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string; code: string; details?: Record<string, unknown> } {
  try {
    let data: Record<string, unknown>;
    switch (name) {
      case "search_restaurants": {
        const parsed = z.object(searchRestaurantsShape).parse(args);
        const result = searchRestaurants(user, {
          city: parsed.city,
          cuisine: parsed.cuisine,
          query: parsed.query,
          vegOnly: parsed.veg_only,
          jainOnly: parsed.jain_only,
          maxPrice: parsed.max_price,
          minRating: parsed.min_rating,
          maxEtaMinutes: parsed.max_eta_minutes,
          minSpiceLevel: parsed.min_spice_level,
          maxSpiceLevel: parsed.max_spice_level,
          openOnly: parsed.open_only,
          limit: parsed.limit,
        });
        data = result as unknown as Record<string, unknown>;
        break;
      }
      case "get_menu": {
        const parsed = z.object(getMenuShape).parse(args);
        data = getMenu(user, parsed.restaurant_id, {
          includeUnsafe: parsed.include_unsafe,
          maxPrice: parsed.max_price,
          minSpiceLevel: parsed.min_spice_level,
          maxSpiceLevel: parsed.max_spice_level,
          search: parsed.search,
        }) as unknown as Record<string, unknown>;
        break;
      }
      case "add_to_cart": {
        const parsed = z.object(addToCartShape).parse(args);
        data = addToCart(user, parsed.dish_id, parsed.quantity, {
          replaceCart: parsed.replace_cart,
        }) as unknown as Record<string, unknown>;
        break;
      }
      case "view_cart": {
        data = viewCart(user) as unknown as Record<string, unknown>;
        break;
      }
      case "preview_order": {
        const preview = previewOrder(user);
        data = {
          confirmation_id: preview.confirmationId,
          expires_at: preview.expiresAt,
          delivery_address: preview.deliveryAddress,
          requires_high_value_confirm: preview.requiresHighValueConfirm,
          high_value_threshold: preview.highValueThreshold,
          safety_checks: preview.safetyChecks,
          warnings: preview.warnings,
          summary: preview.summary,
          cart: preview.cart,
        };
        break;
      }
      case "place_order": {
        const parsed = z.object(placeOrderShape).parse(args);
        data = placeOrder(user, parsed.confirmation_id, {
          highValueConfirmed: parsed.high_value_confirmed,
        }) as unknown as Record<string, unknown>;
        break;
      }
      case "track_order": {
        const parsed = z.object(trackOrderShape).parse(args);
        data = trackOrder(user, parsed.order_id) as unknown as Record<string, unknown>;
        break;
      }
      case "cancel_order": {
        const parsed = z.object(cancelOrderShape).parse(args);
        data = cancelOrder(user, parsed.order_id, parsed.reason) as unknown as Record<string, unknown>;
        break;
      }
      default:
        return { ok: false, error: `Unknown tool: ${name}`, code: "UNKNOWN_TOOL" };
    }
    return { ok: true, data };
  } catch (err) {
    if (err instanceof CommerceError) {
      return { ok: false, error: err.message, code: err.code, details: err.details };
    }
    if (err instanceof z.ZodError) {
      return { ok: false, error: `Invalid arguments: ${err.issues.map((i) => i.message).join("; ")}`, code: "INVALID_ARGS" };
    }
    return { ok: false, error: (err as Error).message || "Tool error", code: "TOOL_ERROR" };
  }
}

export function createTwiggyMcpServer(user: UserProfile): McpServer {
  const server = new McpServer({
    name: "rasoios-mcp",
    version: "1.0.0",
  });

  server.registerTool(
    "search_restaurants",
    {
      title: "Search Restaurants",
      description: TWIGGY_TOOL_DESCRIPTORS[0].description,
      inputSchema: searchRestaurantsShape,
      outputSchema: {
        restaurants: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            city: z.string(),
            cuisine: z.string(),
            description: z.string(),
            untrusted_data_notice: z.string(),
            injection_warning: z.boolean(),
            rating: z.number(),
            price_band: z.number(),
            is_open: z.boolean(),
            open_hours: z.string(),
            lat: z.number(),
            lng: z.number(),
            distance_km: z.number(),
            estimated_eta_minutes: z.number(),
            matching_safe_dishes: z.number(),
            min_dish_price: z.number().nullable(),
          })
        ),
        totalMatched: z.number(),
        appliedFilters: z.record(z.unknown()),
      },
    },
    async (args) => {
      try {
        const res = searchRestaurants(user, {
          city: args.city,
          cuisine: args.cuisine,
          query: args.query,
          vegOnly: args.veg_only,
          jainOnly: args.jain_only,
          maxPrice: args.max_price,
          minRating: args.min_rating,
          maxEtaMinutes: args.max_eta_minutes,
          minSpiceLevel: args.min_spice_level,
          maxSpiceLevel: args.max_spice_level,
          openOnly: args.open_only,
          limit: args.limit,
        });
        return toolSuccess(res as unknown as Record<string, unknown>);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    "get_menu",
    {
      title: "Get Restaurant Menu",
      description: TWIGGY_TOOL_DESCRIPTORS[1].description,
      inputSchema: getMenuShape,
      outputSchema: {
        restaurant: z.object({
          id: z.string(),
          name: z.string(),
          city: z.string(),
          cuisine: z.string(),
          description: z.string(),
          is_open: z.boolean(),
          rating: z.number(),
          open_hours: z.string(),
          injection_warning: z.boolean(),
          injection_flags: z.array(z.string()),
          untrusted_data_notice: z.string(),
        }),
        dishes: z.array(
          z.object({
            id: z.string(),
            restaurant_id: z.string(),
            name: z.string(),
            veg_type: z.string(),
            jain_friendly: z.boolean(),
            spice_level: z.number(),
            allergens: z.array(z.string()),
            price: z.number(),
            prep_minutes: z.number(),
            estimated_eta_minutes: z.number(),
            rating: z.number(),
            safe_for_user: z.boolean(),
            blocked_reasons: z.array(z.string()),
          })
        ),
        user_profile_applied: z.object({
          diet: z.string(),
          allergens: z.array(z.string()),
        }),
      },
    },
    async (args) => {
      try {
        const menu = getMenu(user, args.restaurant_id, {
          includeUnsafe: args.include_unsafe,
          maxPrice: args.max_price,
          minSpiceLevel: args.min_spice_level,
          maxSpiceLevel: args.max_spice_level,
          search: args.search,
        });
        return toolSuccess(menu as unknown as Record<string, unknown>);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    "add_to_cart",
    {
      title: "Add Dish to Cart",
      description: TWIGGY_TOOL_DESCRIPTORS[2].description,
      inputSchema: addToCartShape,
      outputSchema: cartViewSchema.shape,
    },
    async (args) => {
      try {
        const cart = addToCart(user, args.dish_id, args.quantity, {
          replaceCart: args.replace_cart,
        });
        return toolSuccess(cart as unknown as Record<string, unknown>);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    "view_cart",
    {
      title: "View Cart",
      description: TWIGGY_TOOL_DESCRIPTORS[3].description,
      inputSchema: {},
      outputSchema: cartViewSchema.shape,
    },
    async () => {
      try {
        return toolSuccess(viewCart(user) as unknown as Record<string, unknown>);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    "preview_order",
    {
      title: "Preview Order",
      description: TWIGGY_TOOL_DESCRIPTORS[4].description,
      inputSchema: previewOrderShape,
      outputSchema: {
        confirmation_id: z.string(),
        expires_at: z.string(),
        delivery_address: z.string(),
        requires_high_value_confirm: z.boolean(),
        high_value_threshold: z.number(),
        safety_checks: z.object({
          dietVerified: z.boolean(),
          allergenFree: z.boolean(),
          restaurantOpen: z.boolean(),
          withinBudget: z.boolean(),
          highValueApprovalRequired: z.boolean(),
        }),
        warnings: z.array(z.string()),
        summary: z.string(),
        cart: cartViewSchema,
      },
    },
    async () => {
      try {
        const p = previewOrder(user);
        return toolSuccess({
          confirmation_id: p.confirmationId,
          expires_at: p.expiresAt,
          delivery_address: p.deliveryAddress,
          requires_high_value_confirm: p.requiresHighValueConfirm,
          high_value_threshold: p.highValueThreshold,
          safety_checks: p.safetyChecks,
          warnings: p.warnings,
          summary: p.summary,
          cart: p.cart,
        });
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    "place_order",
    {
      title: "Place Order",
      description: TWIGGY_TOOL_DESCRIPTORS[5].description,
      inputSchema: placeOrderShape,
      outputSchema: orderRecordSchema.shape,
    },
    async (args) => {
      try {
        const order = placeOrder(user, args.confirmation_id, {
          highValueConfirmed: args.high_value_confirmed,
        });
        return toolSuccess(order as unknown as Record<string, unknown>);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    "track_order",
    {
      title: "Track Order",
      description: TWIGGY_TOOL_DESCRIPTORS[6].description,
      inputSchema: trackOrderShape,
      outputSchema: orderRecordSchema.shape,
    },
    async (args) => {
      try {
        const order = trackOrder(user, args.order_id);
        return toolSuccess(order as unknown as Record<string, unknown>);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    "cancel_order",
    {
      title: "Cancel Order",
      description: TWIGGY_TOOL_DESCRIPTORS[7].description,
      inputSchema: cancelOrderShape,
      outputSchema: orderRecordSchema.shape,
    },
    async (args) => {
      try {
        const order = cancelOrder(user, args.order_id, args.reason);
        return toolSuccess(order as unknown as Record<string, unknown>);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  return server;
}

/**
 * Express handler for remote Streamable HTTP MCP endpoint at /mcp.
 * Stateless per-request transport with per-user Bearer token authentication.
 */
export async function handleMcpRequest(req: Request, res: Response): Promise<void> {
  const user = resolveBearerToken(req.headers.authorization);
  if (!user) {
    res.status(401).json({
      jsonrpc: "2.0",
      error: {
        code: -32001,
        message: "Unauthorized: Provide Authorization: Bearer <token>. Create a test token at POST /api/eval/token.",
      },
      id: null,
    });
    return;
  }

  if (req.method === "GET" || req.method === "DELETE") {
    // Stateless Streamable HTTP server returns 405 for standalone SSE/DELETE per MCP spec
    res.status(405).json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed in stateless Streamable HTTP mode. Use POST /mcp." },
      id: null,
    });
    return;
  }

  const server = createTwiggyMcpServer(user);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  res.on("close", () => {
    void transport.close();
    void server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: (err as Error).message || "Internal MCP server error" },
        id: null,
      });
    }
  }
}
