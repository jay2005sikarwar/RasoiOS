export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  diet: Diet;
  allergens: string[];
  city: string;
  address: string;
  lat: number;
  lng: number;
  budget: number;
  createdAt: string;
}

export interface CartItem {
  dishId: string;
  dishName: string;
  restaurantId: string;
  restaurantName: string;
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  prepMinutes: number;
}

export interface CartView {
  userId: string;
  restaurantId: string | null;
  restaurantName: string | null;
  restaurantIsOpen: boolean | null;
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  tax: number;
  total: number;
  estimatedEtaMinutes: number | null;
  exceedsHighValueLimit: boolean;
  exceedsUserBudget: boolean;
  updatedAt: string | null;
}

export interface OrderPreview {
  confirmationId: string;
  expiresAt: string;
  cart: CartView;
  deliveryAddress: string;
  requiresHighValueConfirm: boolean;
  highValueThreshold: number;
  safetyChecks: {
    dietVerified: boolean;
    allergenFree: boolean;
    restaurantOpen: boolean;
    withinBudget: boolean;
    highValueApprovalRequired: boolean;
  };
  warnings: string[];
  summary: string;
}

export interface OrderEvent {
  status: string;
  note: string;
  timestamp: string;
}

export interface OrderRecord {
  id: string;
  restaurantId: string;
  restaurantName: string;
  status: "PLACED" | "ACCEPTED" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  tax: number;
  total: number;
  deliveryAddress: string;
  estimatedEtaMinutes: number;
  confirmationId: string;
  highValueConfirmed: boolean;
  deliveryOtp: string;
  deliveryPartner: string;
  deliveredAt: string | null;
  customerVerified: boolean;
  customerVerifiedAt: string | null;
  customerFeedback: string | null;
  createdAt: string;
  updatedAt: string;
  events: OrderEvent[];
}

export interface ToolTraceEntry {
  id: string;
  name: string;
  args: Record<string, unknown>;
  ok?: boolean;
  durationMs?: number;
  summary?: string;
  result?: Record<string, unknown>;
  error?: string;
  pending?: boolean;
}

export interface RecommendedDish {
  dishId: string;
  name: string;
  restaurantId: string;
  restaurantName: string;
  price: number;
  spiceLevel: number;
  vegType: string;
  jainFriendly: boolean;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolTraceEntry[];
  warnings?: string[];
  preview?: OrderPreview | null;
  order?: OrderRecord | null;
  recommendedDishes?: RecommendedDish[];
  quickReplies?: string[];
  engine?: string;
  latencyMs?: number;
  timestamp: string;
}

export interface RestaurantItem {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  injection_warning: boolean;
  rating: number;
  is_open: boolean;
  estimated_eta_minutes: number;
  matching_safe_dishes: number;
  min_dish_price: number | null;
}
