export const DELIVERY_TIERS = [
  {
    id: "standard",
    name: "Standard Delivery",
    fee: 100,
    eta: "20–30 min",
    description: "Reliable boda pickup and drop-off anywhere in Baraton."
  },
  {
    id: "express",
    name: "Express Priority",
    fee: 150,
    eta: "10–18 min",
    description: "Direct single-stop dispatch straight to your hostel or gate."
  },
  {
    id: "bulk",
    name: "Bulk & Errand Run",
    fee: 250,
    eta: "35–50 min",
    description: "Multi-shop groceries, water refills, or hostel group orders."
  }
];

export const ORDER_STEPS = [
  { key: "pending", label: "Order placed", detail: "Waiting for dispatch review" },
  { key: "confirmed", label: "Confirmed", detail: "Rider assigned to your pickup" },
  { key: "picked", label: "Picked up", detail: "Order collected from the vendor" },
  { key: "on the way", label: "On the way", detail: "Rider heading to your drop-off" },
  { key: "delivered", label: "Delivered", detail: "Completed at your destination" }
];

export const BARATON_LANDMARKS = [
  { id: "main-gate", name: "UEAB Main Gate", lat: 0.2587, lng: 35.0835, x: 46, y: 52 },
  { id: "baraton-centre", name: "Baraton Centre", lat: 0.2612, lng: 35.0861, x: 64, y: 34 },
  { id: "mens-hostels", name: "Men's Hostels", lat: 0.2562, lng: 35.0848, x: 56, y: 74 },
  { id: "womens-hostels", name: "Women's Hostels", lat: 0.2569, lng: 35.0808, x: 26, y: 69 },
  { id: "pharmacy-row", name: "Pharmacy & Shops", lat: 0.2621, lng: 35.0842, x: 50, y: 21 },
  { id: "kapsabet-rd", name: "Kapsabet Road Junction", lat: 0.2634, lng: 35.0882, x: 80, y: 18 },
  { id: "library", name: "University Library", lat: 0.2582, lng: 35.0819, x: 32, y: 46 }
];

export const DEFAULT_VENDORS = [
  {
    id: "highland-kitchen",
    name: "Highland Kitchen",
    category: "food",
    description: "Hot pilau, grilled chicken, chapati, and daily student meal boxes.",
    prepTimeMinutes: 15,
    deliveryFee: 100,
    imageUrl: "/images/vendor_food_meal.jpg",
    isOpen: true,
    published: true
  },
  {
    id: "baraton-fresh-mart",
    name: "Baraton Fresh Mart",
    category: "groceries",
    description: "Fresh Nandi produce, milk, bread, eggs, and hostel pantry staples.",
    prepTimeMinutes: 10,
    deliveryFee: 100,
    imageUrl: "/images/vendor_groceries.jpg",
    isOpen: true,
    published: true
  },
  {
    id: "carepoint-chemist",
    name: "CarePoint Chemist",
    category: "pharmacy",
    description: "OTC remedies, first-aid supplies, sanitizers, and daily wellness packs.",
    prepTimeMinutes: 10,
    deliveryFee: 100,
    imageUrl: "/images/vendor_pharmacy.jpg",
    isOpen: true,
    published: true
  },
  {
    id: "campus-print-books",
    name: "Campus Print & Books",
    category: "stationery",
    description: "Spiral binding, lecture prints, hardcover notebooks, and pens.",
    prepTimeMinutes: 12,
    deliveryFee: 100,
    imageUrl: "/images/vendor_stationery.jpg",
    isOpen: true,
    published: true
  }
];

export const DEFAULT_CATALOG_ITEMS = [
  {
    id: "item-pilau-combo",
    vendorId: "highland-kitchen",
    vendorName: "Highland Kitchen",
    name: "Chicken Pilau & Chapati Box",
    category: "food",
    description: "Spiced beef or chicken pilau, kachumbari salad, and two warm chapatis.",
    price: 280,
    unit: "Meal box",
    imageUrl: "/images/vendor_food_meal.jpg",
    available: true,
    published: true
  },
  {
    id: "item-ugali-beef",
    vendorId: "highland-kitchen",
    vendorName: "Highland Kitchen",
    name: "Grilled Chicken & Salad",
    category: "food",
    description: "Char-grilled chicken skewers with fresh tomato onion salad.",
    price: 320,
    unit: "Plate",
    imageUrl: "/images/vendor_food_meal.jpg",
    available: true,
    published: true
  },
  {
    id: "item-breakfast-bundle",
    vendorId: "baraton-fresh-mart",
    vendorName: "Baraton Fresh Mart",
    name: "Hostel Breakfast Pack",
    category: "groceries",
    description: "1L fresh milk, sliced bread, 6 farm eggs, and 4 ripe avocados.",
    price: 390,
    unit: "Bundle",
    imageUrl: "/images/vendor_groceries.jpg",
    available: true,
    published: true
  },
  {
    id: "item-fresh-greens",
    vendorId: "baraton-fresh-mart",
    vendorName: "Baraton Fresh Mart",
    name: "Market Produce Tote",
    category: "groceries",
    description: "Sukuma wiki, tomatoes, onions, and coriander picked fresh today.",
    price: 240,
    unit: "Bag",
    imageUrl: "/images/vendor_groceries.jpg",
    available: true,
    published: true
  },
  {
    id: "item-first-aid",
    vendorId: "carepoint-chemist",
    vendorName: "CarePoint Chemist",
    name: "Dorm First-Aid Essentials",
    category: "pharmacy",
    description: "Bandages, antiseptic wipes, hand sanitizer, and pain relief pack.",
    price: 450,
    unit: "Kit",
    imageUrl: "/images/vendor_pharmacy.jpg",
    available: true,
    published: true
  },
  {
    id: "item-study-pack",
    vendorId: "campus-print-books",
    vendorName: "Campus Print & Books",
    name: "Lecture Note & Notebook Set",
    category: "stationery",
    description: "Two hardcover A5 notebooks, two gel pens, and 20-page print credit.",
    price: 350,
    unit: "Pack",
    imageUrl: "/images/vendor_stationery.jpg",
    available: true,
    published: true
  }
];

export const QUICK_REORDER_PRESETS = [
  {
    id: "preset-lunch",
    label: "Chicken Pilau & Chapati",
    category: "food",
    itemSummary: "1x Chicken Pilau & Chapati Box (Highland Kitchen)",
    subtotal: 280
  },
  {
    id: "preset-water",
    label: "20L Drinking Water Refill",
    category: "errands",
    itemSummary: "1x 20L purified water refill pickup from Baraton Centre",
    subtotal: 120
  },
  {
    id: "preset-breakfast",
    label: "Milk, Bread & Eggs Pack",
    category: "groceries",
    itemSummary: "1x Hostel Breakfast Pack (Baraton Fresh Mart)",
    subtotal: 390
  },
  {
    id: "preset-print",
    label: "Bind & Print Assignment",
    category: "stationery",
    itemSummary: "Lecture notes printing and spiral binding from Campus Print",
    subtotal: 150
  }
];

export const WHATSAPP_NUMBER = "254700000000";

export function buildWhatsAppUrl(orderText) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(orderText)}`;
}

export function generateOrderCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `BX-${suffix}`;
}

export function coordsToMapPoint(lat, lng) {
  // Maps Baraton coordinates around UEAB (0.255..0.265 lat, 35.079..35.090 lng) to percentage SVG coordinates
  const minLat = 0.2545;
  const maxLat = 0.265;
  const minLng = 35.079;
  const maxLng = 35.09;
  const clampedLat = Math.min(maxLat, Math.max(minLat, Number(lat) || 0.2587));
  const clampedLng = Math.min(maxLng, Math.max(minLng, Number(lng) || 35.0835));
  const x = ((clampedLng - minLng) / (maxLng - minLng)) * 84 + 8;
  const y = (1 - (clampedLat - minLat) / (maxLat - minLat)) * 80 + 10;
  return { x, y };
}
