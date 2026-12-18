// Budget fit for budgets the ORGANISER typed into the concierge (e.g. "one friend has only ₹450 incl.
// travel"). Friends' personal limits are private (src/privacy/vault.ts) and never reach this module.
// Before ordering we can only ESTIMATE food spend (typical spend per head from cost-for-two, after the
// offer, incl. GST). After a preorder exists we use the assigned items instead. The guard never reports
// "fits everyone" unless every joined member's estimate is within their own budget.

import { RESTAURANTS } from '../data/seed';
import type { CartLine, Participant, Restaurant, RideOption } from '../types';

/** A budget stated in the conversation — hypothetical people, not the real guest list. */
export type BudgetPerson = Pick<Participant, 'id' | 'name'> & { budget: number; foodCap: number | null };
import { estimatePerPerson, linePrice, GST_RATE } from './pricing';
import { cheapestFeasible, rideOptions } from './rides';

export interface GuardRow { p: BudgetPerson; food: number; travel: number; total: number; ok: boolean; gap: number; foodSource: 'estimate' | 'preorder' | 'cap' }
export interface Suggestion { kind: 'restaurant' | 'travel' | 'cap'; label: string; detail: string; fixesAll: boolean; restaurantId?: string; rideId?: string; personId?: string; cap?: number }
export interface GuardResult { r: Restaurant; ride: RideOption | undefined; rows: GuardRow[]; allFit: boolean; over: GuardRow[]; suggestions: Suggestion[]; basis: string }

/** Travel share per person, round trip, for a given ride option. */
export const travelShare = (ride: RideOption | undefined, party: number) => (ride ? Math.round((ride.totalFare * 2) / party) : 0);

export function rideFor(r: Restaurant, party: number, rideId: string | null) {
  const list = rideOptions(r, party);
  return (rideId && list.find((o) => o.id === rideId && o.feasible)) || cheapestFeasible(r, party);
}

/** Food per person from preorder lines: own items + equal share of shared items, after offer, incl. GST. */
function preorderFood(lines: CartLine[], people: BudgetPerson[], r: Restaurant) {
  const sub = lines.reduce((a, l) => a + linePrice(l), 0);
  const disc = r.offer ? Math.min(sub * r.offer.pct / 100, r.offer.cap) : 0;
  const factor = sub ? ((sub - disc) * (1 + GST_RATE)) / sub : 1;
  const own: Record<string, number> = {}; let shared = 0;
  for (const l of lines) { const v = linePrice(l); if (people.some((p) => p.id === l.assignee)) own[l.assignee] = (own[l.assignee] ?? 0) + v; else shared += v; }
  return (id: string) => Math.round(((own[id] ?? 0) + shared / Math.max(people.length, 1)) * factor);
}

export function evaluate(r: Restaurant, people: BudgetPerson[], rideId: string | null, lines: CartLine[] = [], explore = true): GuardResult {
  const party = Math.max(people.length, 1);
  const ride = rideFor(r, party, rideId);
  const est = estimatePerPerson(r, party).meal;
  const fromCart = lines.length ? preorderFood(lines, people, r) : null;
  const travel = travelShare(ride, party);
  const rows: GuardRow[] = people.map((p) => {
    const food = fromCart ? fromCart(p.id) : p.foodCap != null ? Math.min(est, p.foodCap) : est;
    const total = food + travel;
    return { p, food, travel, total, ok: total <= p.budget, gap: total - p.budget, foodSource: fromCart ? 'preorder' : p.foodCap != null && p.foodCap < est ? 'cap' : 'estimate' };
  });
  const over = rows.filter((x) => !x.ok);
  const suggestions: Suggestion[] = [];
  if (over.length && explore) {
    // 1) Cheaper travel for the same restaurant (incl. walk/bus where feasible).
    for (const o of rideOptions(r, party).filter((o) => o.feasible && o.id !== ride?.id).sort((a, b) => a.totalFare - b.totalFare)) {
      const g = evaluate(r, people, o.id, lines, false);
      if (g.allFit) { suggestions.push({ kind: 'travel', label: `Go by ${o.provider === 'Walk' ? 'walking' : `${o.provider} ${o.label}`}`, detail: `Travel drops to ₹${travelShare(o, party)}/person — everyone fits.`, fixesAll: true, rideId: o.id }); break; }
    }
    // 2) A different restaurant (same cuisine family first) where everyone fits with the cheapest ride.
    const alts = RESTAURANTS.filter((x) => x.id !== r.id && x.rating >= 4)
      .map((x) => ({ x, g: evaluate(x, people.map((p) => ({ ...p, foodCap: null })), null, [], false) }))
      .filter((a) => a.g.allFit)
      .sort((a, b) => Number(b.x.cuisines.some((c) => r.cuisines.includes(c))) - Number(a.x.cuisines.some((c) => r.cuisines.includes(c))) || b.x.rating - a.x.rating);
    if (alts[0]) { const a = alts[0]; suggestions.push({ kind: 'restaurant', label: `Switch to ${a.x.name}`, detail: `${a.x.cuisines[0]}, ★${a.x.rating}. Est. ₹${Math.max(...a.g.rows.map((y) => y.total))} max per person all-in — everyone fits.`, fixesAll: true, restaurantId: a.x.id }); }
    // 3) Personal food cap for each over-budget member, when it still leaves a realistic meal.
    if (!fromCart) for (const o of over) {
      const cap = o.p.budget - o.travel;
      if (cap >= Math.round(est * 0.6)) suggestions.push({ kind: 'cap', label: `${o.p.name.replace(' (you)', '')} keeps food under ₹${cap}`, detail: `Typical spend here is ~₹${est}; a ₹${cap} cap is ~${Math.round((cap / est) * 100)}% of that. We'll show it while they order.`, fixesAll: over.length === 1, personId: o.p.id, cap });
      else suggestions.push({ kind: 'cap', label: `${o.p.name} can’t fit here`, detail: `Would need food under ₹${Math.max(0, cap)} — below a realistic meal at this restaurant.`, fixesAll: false });
    }
  }
  const basis = fromCart ? 'Based on preordered items (offer + GST applied), plus travel share' : `Estimate: typical spend ₹${est}/head after offer incl. GST + ${ride ? `${ride.provider} ${ride.label}` : 'no ride'} there & back split ${party} ways`;
  return { r, ride, rows, allFit: over.length === 0, over, suggestions, basis };
}

/** Budget fit of every restaurant for a set of people — used by the AI ("which place fits everyone?"). */
export function fitAll(people: BudgetPerson[]) {
  return RESTAURANTS.map((r) => evaluate(r, people.map((p) => ({ ...p, foodCap: null })), null, [], false)).sort((a, b) => Number(b.allFit) - Number(a.allFit) || b.r.rating - a.r.rating);
}
