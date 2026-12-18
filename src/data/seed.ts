import type { MenuItem, Restaurant, Customisation, Reservation, Participant } from '../types';

// ALL DATA IN THIS FILE IS SIMULATED. Restaurant names are fictional placeholders for a Powai pilot,
// not real partners. Replace with search_restaurants_dineout results in Live Mode.

export const CAMPUS = { name: 'IIT Bombay Main Gate', lat: 19.1259, lng: 72.9165 };

export const RESTAURANTS: Restaurant[] = [
  { id: 'r1', name: 'Trattoria Lakeside', area: 'Hiranandani Gardens, Powai', cuisines: ['Italian', 'Pizza', 'Pasta'], rating: 4.4, ratingCount: '2.1K+', costForTwo: 1100, distanceKm: 2.6, lat: 19.1178, lng: 72.9097, hue: 14, emoji: '🍕', vegFriendly: true, pureVeg: false, offer: { label: 'Flat 20% off on food bill', pct: 20, cap: 600 }, tags: ['Wood-fired', 'Group seating'], preorderEnabled: true, closesAt: '23:30' },
  { id: 'r2', name: 'Pasta Republic', area: 'Powai Plaza, Central Ave', cuisines: ['Italian', 'Continental'], rating: 4.2, ratingCount: '980+', costForTwo: 900, distanceKm: 2.1, lat: 19.1196, lng: 72.9058, hue: 36, emoji: '🍝', vegFriendly: true, pureVeg: false, offer: { label: '15% off up to ₹300', pct: 15, cap: 300 }, tags: ['Student favourite', 'Quick service'], preorderEnabled: true, closesAt: '23:00' },
  { id: 'r3', name: 'Forno & Co.', area: 'Galleria, Hiranandani', cuisines: ['Italian', 'Cafe', 'Desserts'], rating: 4.6, ratingCount: '3.4K+', costForTwo: 1500, distanceKm: 3.0, lat: 19.1187, lng: 72.9081, hue: 350, emoji: '🧀', vegFriendly: true, pureVeg: false, offer: { label: 'Flat 10% off', pct: 10, cap: 400 }, tags: ['Date night', 'Live music Fri'], preorderEnabled: true, closesAt: '00:00' },
  { id: 'r4', name: 'Green Basil Kitchen', area: 'Powai Lake Road', cuisines: ['Italian', 'Healthy', 'Pure Veg'], rating: 4.3, ratingCount: '640+', costForTwo: 800, distanceKm: 1.6, lat: 19.1284, lng: 72.9062, hue: 110, emoji: '🥗', vegFriendly: true, pureVeg: true, offer: { label: '25% off up to ₹250', pct: 25, cap: 250 }, tags: ['Pure veg', 'Jain options'], preorderEnabled: true, closesAt: '22:45' },
  { id: 'r5', name: 'Brew Theory Café', area: 'Near Hiranandani Hospital', cuisines: ['Cafe', 'Continental', 'Beverages'], rating: 4.1, ratingCount: '1.2K+', costForTwo: 600, distanceKm: 2.3, lat: 19.1170, lng: 72.9125, hue: 28, emoji: '☕', vegFriendly: true, pureVeg: false, offer: { label: 'Flat 15% off', pct: 15, cap: 200 }, tags: ['Study-friendly', 'Wi-Fi'], preorderEnabled: false, closesAt: '23:00' },
  { id: 'r6', name: 'Tandoor Trail', area: 'Saki Vihar Road, Powai', cuisines: ['North Indian', 'Mughlai'], rating: 4.0, ratingCount: '2.8K+', costForTwo: 700, distanceKm: 1.9, lat: 19.1205, lng: 72.9190, hue: 20, emoji: '🍛', vegFriendly: true, pureVeg: false, offer: { label: '20% off up to ₹350', pct: 20, cap: 350 }, tags: ['Large groups', 'Birthday-friendly'], preorderEnabled: true, closesAt: '23:30' },
];

const spice: Customisation = { id: 'spice', label: 'Spice level', options: [{ id: 'mild', label: 'Mild', price: 0 }, { id: 'medium', label: 'Medium', price: 0 }, { id: 'hot', label: 'Hot', price: 0 }] };
const pizzaAdd: Customisation = { id: 'add', label: 'Add-ons', multi: true, options: [{ id: 'cheese', label: 'Extra cheese', price: 60 }, { id: 'jalapeno', label: 'Jalapeños', price: 40 }, { id: 'olives', label: 'Black olives', price: 40 }] };
const pastaBase: Customisation = { id: 'pasta', label: 'Pasta', options: [{ id: 'penne', label: 'Penne', price: 0 }, { id: 'spaghetti', label: 'Spaghetti', price: 0 }, { id: 'gf', label: 'Gluten-free penne', price: 50 }] };
const sugar: Customisation = { id: 'sugar', label: 'Sweetness', options: [{ id: 'reg', label: 'Regular', price: 0 }, { id: 'less', label: 'Less sugar', price: 0 }] };

type T = Omit<MenuItem, 'id' | 'restaurantId' | 'available'>;
export const italian: T[] = [
  { name: 'Margherita Pizza', desc: 'San Marzano tomato, fior di latte, basil, wood-fired', price: 349, prepMin: 18, station: 'oven', holdMin: 8, diet: 'veg', allergens: ['gluten', 'dairy'], emoji: '🍕', category: 'Pizza', customisations: [pizzaAdd] },
  { name: 'Spicy Chicken Pepperoni Pizza', desc: 'Chicken pepperoni, chilli oil, mozzarella', price: 449, prepMin: 18, station: 'oven', holdMin: 8, diet: 'nonveg', allergens: ['gluten', 'dairy'], emoji: '🍕', category: 'Pizza', customisations: [pizzaAdd, spice] },
  { name: 'Alfredo Pasta', desc: 'Parmesan cream, garlic, parsley', price: 399, prepMin: 22, station: 'stove', holdMin: 6, diet: 'veg', allergens: ['gluten', 'dairy'], emoji: '🍝', category: 'Pasta', customisations: [pastaBase] },
  { name: 'Arrabbiata Penne', desc: 'Tomato, garlic, chilli flakes', price: 329, prepMin: 15, station: 'stove', holdMin: 6, diet: 'veg', allergens: ['gluten'], emoji: '🍝', category: 'Pasta', customisations: [pastaBase, spice] },
  { name: 'Mushroom Risotto', desc: 'Arborio, porcini, parmesan', price: 429, prepMin: 25, station: 'stove', holdMin: 5, diet: 'veg', allergens: ['dairy'], emoji: '🍚', category: 'Mains', customisations: [] },
  { name: 'Garlic Bread with Cheese', desc: 'House focaccia, garlic butter, mozzarella', price: 189, prepMin: 8, station: 'oven', holdMin: 6, diet: 'veg', allergens: ['gluten', 'dairy'], emoji: '🥖', category: 'Starters', customisations: [] },
  { name: 'Peri Peri Chicken Wings', desc: 'Six wings, peri peri glaze', price: 299, prepMin: 14, station: 'grill', holdMin: 7, diet: 'nonveg', allergens: [], emoji: '🍗', category: 'Starters', customisations: [spice] },
  { name: 'Caesar Salad', desc: 'Romaine, croutons, parmesan, eggless dressing', price: 249, prepMin: 6, station: 'cold', holdMin: 12, diet: 'veg', allergens: ['gluten', 'dairy'], emoji: '🥗', category: 'Starters', customisations: [] },
  { name: 'Cold Coffee', desc: 'Double shot, milk, ice', price: 159, prepMin: 5, station: 'bar', holdMin: 10, diet: 'veg', allergens: ['dairy'], emoji: '🧋', category: 'Beverages', customisations: [sugar] },
  { name: 'Fresh Lime Soda', desc: 'Sweet, salted or mixed', price: 99, prepMin: 3, station: 'bar', holdMin: 10, diet: 'veg', allergens: [], emoji: '🍋', category: 'Beverages', customisations: [] },
  { name: 'Tiramisu', desc: 'Mascarpone, espresso, cocoa', price: 229, prepMin: 3, station: 'cold', holdMin: 20, diet: 'veg', allergens: ['dairy', 'egg', 'gluten'], emoji: '🍰', category: 'Desserts', customisations: [] },
  { name: 'Farmhouse Pizza', desc: 'Peppers, mushroom, olives, sweetcorn, mozzarella', price: 400, prepMin: 18, station: 'oven', holdMin: 8, diet: 'veg', allergens: ['gluten', 'dairy'], emoji: '🍕', category: 'Pizza', customisations: [] },
  { name: 'Peri Peri Fries', desc: 'Crinkle-cut fries, peri peri dust', price: 199, prepMin: 7, station: 'stove', holdMin: 5, diet: 'veg', allergens: [], emoji: '🍟', category: 'Starters', customisations: [] },
];
export const indian: T[] = [
  { name: 'Paneer Tikka', desc: 'Tandoor-charred cottage cheese', price: 299, prepMin: 16, station: 'grill', holdMin: 7, diet: 'veg', allergens: ['dairy'], emoji: '🧀', category: 'Starters', customisations: [spice] },
  { name: 'Butter Chicken', desc: 'Tomato-butter gravy', price: 389, prepMin: 20, station: 'stove', holdMin: 10, diet: 'nonveg', allergens: ['dairy'], emoji: '🍛', category: 'Mains', customisations: [spice] },
  { name: 'Dal Makhani', desc: 'Slow-cooked black lentils', price: 279, prepMin: 10, station: 'stove', holdMin: 15, diet: 'veg', allergens: ['dairy'], emoji: '🥘', category: 'Mains', customisations: [] },
  { name: 'Butter Naan', desc: 'Tandoor bread', price: 69, prepMin: 6, station: 'oven', holdMin: 4, diet: 'veg', allergens: ['gluten', 'dairy'], emoji: '🫓', category: 'Breads', customisations: [] },
  { name: 'Veg Biryani', desc: 'Dum-cooked basmati', price: 299, prepMin: 22, station: 'stove', holdMin: 12, diet: 'veg', allergens: [], emoji: '🍚', category: 'Mains', customisations: [spice] },
  { name: 'Sweet Lassi', desc: 'Chilled yoghurt drink', price: 119, prepMin: 4, station: 'bar', holdMin: 10, diet: 'veg', allergens: ['dairy'], emoji: '🥛', category: 'Beverages', customisations: [] },
];
export const cafe: T[] = [
  { name: 'Grilled Veg Sandwich', desc: 'Pesto, peppers, cheddar', price: 229, prepMin: 9, station: 'grill', holdMin: 6, diet: 'veg', allergens: ['gluten', 'dairy'], emoji: '🥪', category: 'Bites', customisations: [] },
  { name: 'Loaded Nachos', desc: 'Salsa, cheese sauce, jalapeños', price: 249, prepMin: 8, station: 'oven', holdMin: 6, diet: 'veg', allergens: ['dairy'], emoji: '🌮', category: 'Bites', customisations: [] },
  { name: 'Cold Coffee', desc: 'Double shot, milk, ice', price: 169, prepMin: 5, station: 'bar', holdMin: 10, diet: 'veg', allergens: ['dairy'], emoji: '🧋', category: 'Beverages', customisations: [sugar] },
  { name: 'Brownie with Ice Cream', desc: 'Warm chocolate brownie', price: 199, prepMin: 5, station: 'cold', holdMin: 4, diet: 'veg', allergens: ['gluten', 'dairy', 'egg'], emoji: '🍫', category: 'Desserts', customisations: [] },
];

export function build(rid: string, list: T[], priceAdj = 0, filterVeg = false): MenuItem[] {
  return list
    .filter((m) => !filterVeg || m.diet === 'veg')
    .map((m, i) => ({ ...m, price: Math.round((m.price + priceAdj) / 10) * 10 - 1, id: `${rid}-m${i + 1}`, restaurantId: rid, available: true }));
}

export const MENUS: Record<string, MenuItem[]> = {
  r1: build('r1', italian, 0).map((m) => ({ ...m, price: italian.find((x) => x.name === m.name)!.price })), // brief's reference prices
  r2: build('r2', italian, -30),
  r3: build('r3', italian, 90),
  r4: build('r4', italian, -20, true),
  r5: build('r5', cafe, 0),
  r6: build('r6', indian, 0),
};

export function slotsFor(r: Restaurant, date: string): { id: string; time: string; label: 'lunch' | 'dinner'; left: number; dealFree: boolean }[] {
  // Deterministic pseudo-availability so the same restaurant/date always shows the same slots.
  const seed = (r.id.charCodeAt(1) * 7 + date.split('-').reduce((a, b) => a + Number(b), 0)) % 11;
  const times = ['12:30', '13:00', '13:30', '19:00', '19:30', '19:45', '20:00', '20:15', '20:30', '21:00', '21:30', '22:00'];
  return times.map((t, i) => ({
    id: `${r.id}-${date}-${t}`,
    time: t,
    label: Number(t.slice(0, 2)) < 16 ? 'lunch' : 'dinner',
    left: (i * 3 + seed) % 7 === 0 ? 0 : ((i + seed) % 5) + 1,
    dealFree: true,
  }));
}

export const STUDENTS: Omit<Participant, 'id'>[] = [
  // Demo guest list. No budgets here: personal limits are private and device-local (src/privacy/vault.ts).
  { name: 'Aarav (you)', isOrganiser: true, joined: true, diet: 'any', vote: null, arrival: '20:00' },
  { name: 'Riya', isOrganiser: false, joined: false, diet: 'veg', vote: null, arrival: '20:00' },
  { name: 'Kabir', isOrganiser: false, joined: false, diet: 'any', vote: null, arrival: '20:15' },
  { name: 'Ananya', isOrganiser: false, joined: false, diet: 'jain', vote: null, arrival: '20:00' },
];

export function seedReservations(date: string, now: number): Reservation[] {
  const mk = (i: number, rid: string, time: string, guests: number, organiser: string, status: Reservation['status'], src: Reservation['source']): Reservation => ({
    id: `seed-${i}`, ref: `DEMO-S${100 + i}`, mode: 'demo', restaurantId: rid, date, time, guests, organiser, status, offerLabel: null, table: status === 'checked_in' ? `T${i + 2}` : null, createdAt: now - i * 3600_000, source: src,
  });
  return [
    mk(1, 'r1', '19:30', 2, 'Meera S.', 'checked_in', 'dineout'),
    mk(2, 'r1', '20:00', 6, 'Rohan K. (Birthday)', 'confirmed', 'dineout'),
    mk(3, 'r1', '20:30', 3, 'Walk-in hold', 'confirmed', 'walk-in'),
    mk(4, 'r1', '21:00', 4, 'Ishaan P.', 'confirmed', 'dineout'),
    mk(5, 'r2', '19:45', 3, 'Neha G.', 'confirmed', 'dineout'),
    mk(6, 'r2', '20:30', 5, 'Hostel 4 Council', 'confirmed', 'dineout'),
    mk(7, 'r6', '20:15', 8, 'Farewell — Civil Dept', 'confirmed', 'dineout'),
    mk(8, 'r6', '21:00', 2, 'Arjun M.', 'confirmed', 'walk-in'),
    mk(9, 'r4', '20:00', 4, 'Sana Q.', 'confirmed', 'dineout'),
  ];
}
