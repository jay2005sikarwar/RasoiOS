export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type VegType = "veg" | "egg" | "nonveg";
export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export const ORDER_LIFECYCLE: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"] as const;

export const CITY_CENTERS: Record<string, { lat: number; lng: number; defaultAddress: string }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946, defaultAddress: "MG Road, Indiranagar, Bengaluru" },
  Mumbai: { lat: 19.076, lng: 72.8777, defaultAddress: "Bandra West, Mumbai" },
  Delhi: { lat: 28.6139, lng: 77.209, defaultAddress: "Connaught Place, New Delhi" },
  Hyderabad: { lat: 17.385, lng: 78.4867, defaultAddress: "Banjara Hills, Hyderabad" },
  Pune: { lat: 18.5204, lng: 73.8567, defaultAddress: "Koregaon Park, Pune" },
  Chennai: { lat: 13.0827, lng: 80.2707, defaultAddress: "T. Nagar, Chennai" },
};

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
  isEvalUser: boolean;
  createdAt: string;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  safeDescription: string;
  injectionDetected: boolean;
  injectionFlags: string[];
  lat: number;
  lng: number;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
}

export interface Dish {
  id: string;
  restaurantId: string;
  name: string;
  vegType: VegType;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: number;
  prepMinutes: number;
  rating: number;
}

export interface CartItemView {
  dishId: string;
  dishName: string;
  restaurantId: string;
  restaurantName: string;
  vegType: VegType;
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
  items: CartItemView[];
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
  status: OrderStatus;
  note: string;
  timestamp: string;
}

export interface OrderRecord {
  id: string;
  userId: string;
  restaurantId: string;
  restaurantName: string;
  status: OrderStatus;
  items: CartItemView[];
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
