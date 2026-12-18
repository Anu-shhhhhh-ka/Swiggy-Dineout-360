// Swiggy Dineout MCP adapter.
//
// Tool names and the call sequence follow the public docs (checked 18 Dec 2026):
//   https://mcp.swiggy.com/builders/docs/reference/dineout/
//   https://mcp.swiggy.com/builders/docs/build/recipes/book-a-table/
//   search_restaurants_dineout(latitude, longitude, query) -> results, nextOffset
//   get_restaurant_details(restaurantId, latitude, longitude)
//   get_available_slots(restaurantId, date, latitude, longitude)   // up to 7 days from date
//   book_table(restaurantId, slotId, itemId, reservationTime, guestCount, latitude, longitude)  // free reservations; NOT idempotent
//   get_booking_status(orderId)
//   create_cart(...)  // paid prebook deals only (isFree=false), followed by payment tools
//
// LIVE MODE is not wired in this prototype: MCP calls need the documented OAuth flow and must run
// server-side so tokens never reach the browser. `LiveDineout` below shows the contract a small
// backend proxy (e.g. POST /api/mcp/dineout) would fulfil. The app runs entirely on DemoDineout.

import { RESTAURANTS, slotsFor, CAMPUS } from '../data/seed';
import type { Restaurant, Slot } from '../types';

export type DineoutError = 'SLOT_UNAVAILABLE' | 'RESTAURANT_NOT_BOOKABLE' | 'BOOKING_WINDOW_CLOSED' | 'UNAUTHORISED' | 'SERVER_ERROR';

export interface DineoutPort {
  mode: 'demo' | 'live';
  searchRestaurants(query: string): Promise<Restaurant[]>;
  getAvailableSlots(restaurantId: string, date: string): Promise<Slot[]>;
  bookTable(p: { restaurantId: string; slotId: string; reservationTime: string; guestCount: number }): Promise<{ ok: true; orderId: string } | { ok: false; error: DineoutError; orderId?: string }>;
}

export const DemoDineout: DineoutPort = {
  mode: 'demo',
  async searchRestaurants(query) {
    const q = query.toLowerCase();
    return RESTAURANTS.filter((r) => !q || r.name.toLowerCase().includes(q) || r.cuisines.some((c) => c.toLowerCase().includes(q)) || r.area.toLowerCase().includes(q));
  },
  async getAvailableSlots(restaurantId, date) {
    const r = RESTAURANTS.find((x) => x.id === restaurantId);
    return r ? slotsFor(r, date) : [];
  },
  async bookTable({ restaurantId, slotId }) {
    const r = RESTAURANTS.find((x) => x.id === restaurantId);
    if (!r) return { ok: false, error: 'RESTAURANT_NOT_BOOKABLE' };
    const date = slotId.split('-').slice(1, 4).join('-');
    const s = slotsFor(r, date).find((x) => x.id === slotId);
    if (!s || s.left === 0) return { ok: false, error: 'SLOT_UNAVAILABLE' };
    return { ok: true, orderId: 'DEMO-' + Math.random().toString(36).slice(2, 8).toUpperCase() };
  },
};

/**
 * Live client: calls our own server (server/index.mjs), which holds the OAuth token and forwards
 * JSON-RPC tools/call to https://mcp.swiggy.com/dineout. Read tools are open; book_table / create_cart
 * are refused by the server unless `confirmed` is true, and are never retried (not idempotent).
 * Response shapes are passed through raw: mapping them onto our Restaurant type must be verified
 * against real responses before the demo UI is switched to live data.
 */
export async function mcpTool(tool: string, args: Record<string, unknown>, confirmed = false): Promise<{ ok: boolean; data?: unknown; error?: string; code?: number }> {
  try {
    const r = await fetch('/api/mcp/dineout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool, arguments: args, confirmed }) });
    return await r.json();
  } catch (e) { return { ok: false, error: String(e) }; }
}

export const LiveDineout = {
  mode: 'live' as const,
  search: (query: string) => mcpTool('search_restaurants_dineout', { latitude: CAMPUS.lat, longitude: CAMPUS.lng, query }),
  details: (restaurantId: string) => mcpTool('get_restaurant_details', { restaurantId, latitude: CAMPUS.lat, longitude: CAMPUS.lng }),
  slots: (restaurantId: string, date: string) => mcpTool('get_available_slots', { restaurantId, date, latitude: CAMPUS.lat, longitude: CAMPUS.lng }),
  /** Call ONLY after the user has confirmed date, time and party size on screen. */
  book: (p: { restaurantId: string; slotId: string; itemId: string; reservationTime: string; guestCount: number }) => mcpTool('book_table', { ...p, latitude: CAMPUS.lat, longitude: CAMPUS.lng }, true),
  status: (orderId: string) => mcpTool('get_booking_status', { orderId }),
};

export const MCP_REQUEST_EXAMPLE = {
  tool: 'book_table',
  arguments: { restaurantId: '<from search>', slotId: '<from get_available_slots>', itemId: '<free deal id>', reservationTime: '20:00', guestCount: 4, latitude: CAMPUS.lat, longitude: CAMPUS.lng },
};
