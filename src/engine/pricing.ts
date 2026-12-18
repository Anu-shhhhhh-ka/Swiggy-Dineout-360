import type { CartLine, MenuItem, Participant, Restaurant } from '../types';
import { MENUS } from '../data/seed';
import { cheapestFeasible } from './rides';

export const GST_RATE = 0.05; // restaurant service GST (non-AC/standalone assumption; verify per outlet)
export const SERVICE_RATE = 0.1; // optional, off by default — customers may decline

export function itemOf(id: string): MenuItem | undefined {
  for (const list of Object.values(MENUS)) { const f = list.find((m) => m.id === id); if (f) return f; }
}

export function linePrice(l: CartLine) {
  const m = itemOf(l.itemId); if (!m) return 0;
  let p = m.price;
  for (const c of m.customisations) for (const o of l.choices[c.id] ?? []) p += c.options.find((x) => x.id === o)?.price ?? 0;
  return p * l.qty;
}

export function modsText(l: CartLine) {
  const m = itemOf(l.itemId); if (!m) return '';
  const parts: string[] = [];
  for (const c of m.customisations) for (const o of l.choices[c.id] ?? []) parts.push(c.options.find((x) => x.id === o)?.label ?? o);
  if (l.note) parts.push(`“${l.note}”`);
  return parts.join(', ');
}

export interface Bill { subtotal: number; discount: number; taxable: number; gst: number; service: number; food: number; transport: number; total: number }

export function bill(lines: CartLine[], r: Restaurant, transport: number, serviceOn: boolean, offerApplies: boolean): Bill {
  const subtotal = lines.reduce((a, l) => a + linePrice(l), 0);
  const discount = offerApplies && r.offer ? Math.min(Math.round(subtotal * r.offer.pct / 100), r.offer.cap) : 0;
  const taxable = subtotal - discount;
  const gst = Math.round(taxable * GST_RATE);
  const service = serviceOn ? Math.round(taxable * SERVICE_RATE) : 0;
  const food = taxable + gst + service;
  return { subtotal, discount, taxable, gst, service, food, transport, total: food + transport };
}

/** Each person pays for items assigned to them; shared items, discount, taxes and transport are split
 *  in proportion to their item value (shared/transport equally). */
export function split(lines: CartLine[], people: Participant[], b: Bill) {
  const own: Record<string, number> = Object.fromEntries(people.map((p) => [p.id, 0]));
  let shared = 0;
  for (const l of lines) { const v = linePrice(l); if (l.assignee in own) own[l.assignee] += v; else shared += v; }
  const n = people.length || 1;
  return people.map((p) => {
    const gross = own[p.id] + shared / n;
    const ratio = b.subtotal ? gross / b.subtotal : 1 / n;
    const foodShare = Math.round(b.food * ratio);
    const transportShare = Math.round(b.transport / n);
    return { person: p, items: Math.round(gross), food: foodShare, transport: transportShare, total: foodShare + transportShare };
  });
}

/** Planning estimate before anyone orders: typical spend per head from cost-for-two, minus offer, plus GST, plus cheapest ride. */
export function estimatePerPerson(r: Restaurant, party: number) {
  const food = r.costForTwo / 2;
  const off = r.offer ? Math.min(food * r.offer.pct / 100, r.offer.cap / party) : 0;
  const meal = Math.round((food - off) * (1 + GST_RATE));
  const ride = cheapestFeasible(r, party);
  const travel = ride ? Math.round(ride.totalFare * 2 / party) : 0; // round trip
  return { meal, travel, total: meal + travel, ride };
}
