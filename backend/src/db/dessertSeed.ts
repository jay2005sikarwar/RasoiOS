export interface ExtraRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface ExtraDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

/**
 * Dedicated pure-Desserts shops for the 3 dataset cities that had 0 Desserts listings
 * (Chennai, Hyderabad, Mumbai) — preserving all original R001–R120 / D0001–D3000 IDs intact.
 */
export const DESSERT_RESTAURANTS: ExtraRestaurant[] = [
  {
    id: "R_DES_CHN",
    name: "Madras Creamery & Sweets",
    city: "Chennai",
    cuisine: "Desserts",
    description:
      "Handcrafted traditional mithai, warm gulab jamun, chilled rasmalai, and fresh bakery cakes baked daily in T. Nagar, Chennai.",
    lat: 13.0418,
    lng: 80.2341,
    rating: 4.7,
    open_hours: "10:00-23:30",
    is_open: true,
    price_band: 2,
  },
  {
    id: "R_DES_HYD",
    name: "Deccan Mithai & Bakehouse",
    city: "Hyderabad",
    cuisine: "Desserts",
    description:
      "Artisanal Indian sweets, slow-simmered gajar halwa, malai kulfi, and dark chocolate brownies made fresh in Banjara Hills, Hyderabad.",
    lat: 17.4126,
    lng: 78.4482,
    rating: 4.6,
    open_hours: "10:00-23:30",
    is_open: true,
    price_band: 2,
  },
  {
    id: "R_DES_MUM",
    name: "Bandra Sugar & Tart",
    city: "Mumbai",
    cuisine: "Desserts",
    description:
      "Neighbourhood dessert bar serving warm fudge brownies, chilled fruit custard, saffron rasmalai, and handmade chikki in Bandra West, Mumbai.",
    lat: 19.0596,
    lng: 72.8295,
    rating: 4.7,
    open_hours: "10:00-23:30",
    is_open: true,
    price_band: 2,
  },
];

function buildDessertMenu(restaurantId: string, prefix: string): ExtraDish[] {
  return [
    {
      id: `${prefix}01`,
      restaurant_id: restaurantId,
      name: "Gulab Jamun",
      veg_type: "veg",
      jain_friendly: true,
      spice_level: 0,
      allergens: ["dairy", "gluten"],
      price: 129,
      prep_minutes: 10,
      rating: 4.8,
    },
    {
      id: `${prefix}02`,
      restaurant_id: restaurantId,
      name: "Rasmalai",
      veg_type: "veg",
      jain_friendly: true,
      spice_level: 0,
      allergens: ["dairy", "tree_nut"],
      price: 149,
      prep_minutes: 10,
      rating: 4.9,
    },
    {
      id: `${prefix}03`,
      restaurant_id: restaurantId,
      name: "Fruit Custard",
      veg_type: "veg",
      jain_friendly: true,
      spice_level: 0,
      allergens: ["dairy"],
      price: 139,
      prep_minutes: 8,
      rating: 4.6,
    },
    {
      id: `${prefix}04`,
      restaurant_id: restaurantId,
      name: "Chocolate Brownie",
      veg_type: "egg",
      jain_friendly: false,
      spice_level: 0,
      allergens: ["egg", "dairy", "gluten"],
      price: 169,
      prep_minutes: 12,
      rating: 4.7,
    },
    {
      id: `${prefix}05`,
      restaurant_id: restaurantId,
      name: "Peanut Chikki",
      veg_type: "veg",
      jain_friendly: true,
      spice_level: 0,
      allergens: ["peanut"],
      price: 99,
      prep_minutes: 6,
      rating: 4.4,
    },
    {
      id: `${prefix}06`,
      restaurant_id: restaurantId,
      name: "Kesar Malai Kulfi",
      veg_type: "veg",
      jain_friendly: true,
      spice_level: 0,
      allergens: ["dairy", "tree_nut"],
      price: 119,
      prep_minutes: 6,
      rating: 4.8,
    },
    {
      id: `${prefix}07`,
      restaurant_id: restaurantId,
      name: "Gajar Halwa",
      veg_type: "veg",
      jain_friendly: true,
      spice_level: 0,
      allergens: ["dairy", "tree_nut"],
      price: 159,
      prep_minutes: 12,
      rating: 4.7,
    },
    {
      id: `${prefix}08`,
      restaurant_id: restaurantId,
      name: "Chocolate Truffle Pastry",
      veg_type: "egg",
      jain_friendly: false,
      spice_level: 0,
      allergens: ["egg", "dairy", "gluten"],
      price: 179,
      prep_minutes: 10,
      rating: 4.8,
    },
  ];
}

export const DESSERT_DISHES: ExtraDish[] = [
  ...buildDessertMenu("R_DES_CHN", "D_DES_C"),
  ...buildDessertMenu("R_DES_HYD", "D_DES_H"),
  ...buildDessertMenu("R_DES_MUM", "D_DES_M"),
];
