// Read-side helpers for the dining plan: guests, transport legs and the Split Smart input.
// Both one-organiser mode and Plan Together read the same guest list and the same engine.

import { computeSplit, toPaise, type AllocPart, type SplitInput, type SplitMethod, type TransportLeg } from './engine/money';
import { GST_RATE, SERVICE_RATE, estimatePerPerson, linePrice } from './engine/pricing';
import { activeRes, getState, restaurantOf, type State } from './store';
import type { CartLine, Participant } from './types';

export const guestsOf = (s: State): Participant[] => s.group?.participants ?? [];
export const organiserOf = (s: State) => guestsOf(s).find((p) => p.isOrganiser) ?? guestsOf(s)[0];

/** Display names, disambiguating duplicates ("Riya", "Riya (2)") without ever using names as keys. */
export function nameMap(ps: Participant[]): Record<string, string> {
  const seen: Record<string, number> = {}; const out: Record<string, string> = {};
  ps.forEach((p, idx) => { const base = (p.placeholder ? '' : (p.name || '').replace(' (you)', '').trim()) || `Guest ${idx + 1}`; const k = base.toLowerCase(); seen[k] = (seen[k] ?? 0) + 1; out[p.id] = seen[k] > 1 ? `${base} (${seen[k]})` : base; });
  return out;
}

/** Rides as separate transport groups. Default: the booked ride, one leg per vehicle, riders filled
 *  in guest order up to each vehicle's capacity. The organiser can change riders, fares and payers. */
export function legsFor(s: State): TransportLeg[] {
  if (s.split.legs) return s.split.legs;
  const j = s.journey; if (!j || !j.totalFare) return [];
  const ids = guestsOf(s).map((p) => p.id);
  const n = Math.max(1, Number(j.rideLabel.match(/×(\d+)/)?.[1] ?? 1));
  const per = Math.ceil(ids.length / n);
  const fare = toPaise(j.totalFare);
  const fares = Array.from({ length: n }, (_, i) => Math.floor(fare / n) + (i < fare % n ? 1 : 0));
  return fares.map((f, i) => ({ id: `ride-${i + 1}`, label: n > 1 ? `${j.rideLabel.replace(/ ×\d+/, '')} — vehicle ${i + 1}` : j.rideLabel, farePaise: f, riders: ids.slice(i * per, (i + 1) * per), payerId: ids[i * per] ?? null }));
}

export function moneyLines(lines: CartLine[]) {
  return lines.map((l) => ({ id: l.id, name: l.id, unitPaise: toPaise(l.qty ? linePrice(l) / l.qty : 0), qty: l.qty }));
}

/** Lines that are actually on the bill: approved, and not flagged unavailable by the kitchen. */
export function billLines(s: State): CartLine[] {
  const t = s.tickets.find((x) => x.reservationId === s.activeResId);
  const unav = new Set(t?.items.filter((i) => i.status === 'unavailable').map((i) => i.lineId));
  return s.cart.filter((l) => (!l.proposedBy || l.approved) && !unav.has(l.id));
}

export function splitInputFor(s: State, over: Partial<SplitInput> = {}): SplitInput | null {
  const res = activeRes(s); const r = res ? restaurantOf(res.restaurantId) : restaurantOf(s.draft.restaurantId);
  if (!r) return null;
  const names = nameMap(guestsOf(s));
  const sp = s.split;
  return {
    guests: guestsOf(s).map((p) => ({ id: p.id, name: names[p.id] })),
    lines: moneyLines(billLines(s)), alloc: sp.alloc,
    offer: r.offer ? { pct: r.offer.pct, capPaise: toPaise(r.offer.cap) } : null,
    gstBps: Math.round(GST_RATE * 10000), serviceBps: Math.round(SERVICE_RATE * 10000), serviceOn: s.serviceCharge,
    transport: legsFor(s), method: sp.method, equalIds: sp.equalIds ?? undefined, custom: sp.custom,
    restaurantPayerId: sp.restaurantPayerId, extraPayments: sp.extraPayments, repayments: sp.repayments, actualRestaurantPaise: sp.actualPaise,
    ...over,
  };
}
export function planSplit(s: State, method?: SplitMethod) { const i = splitInputFor(s, method ? { method } : {}); return i ? computeSplit(i) : null; }

/** One person's estimated outing spend, for their private Budget Guard.
 *  With dishes assigned to them: their share from Split Smart (incl. offer, GST, their rides).
 *  Before ordering: typical spend per head at this restaurant plus their ride share. */
export function estimateFor(s: State, pid: string, extraLines: { line: CartLine; parts: AllocPart[] }[] = []) {
  const res = activeRes(s); const r = res ? restaurantOf(res.restaurantId) : restaurantOf(s.draft.restaurantId);
  if (!r) return null;
  const extraAlloc = Object.fromEntries(extraLines.map((x) => [x.line.id, x.parts]));
  // Their own pending proposals count towards their own estimate ("if the organiser approves it").
  const lines = [...billLines(s), ...s.cart.filter((l) => l.proposedBy === pid && !l.approved), ...extraLines.map((x) => x.line)];
  const mine = lines.some((l) => [...(s.split.alloc[l.id] ?? []), ...(extraAlloc[l.id] ?? [])].some((p) => p.people.includes(pid)));
  const inp = splitInputFor(s, { lines: moneyLines(lines), alloc: { ...s.split.alloc, ...extraAlloc }, method: s.split.method === 'custom' ? 'dutch' : s.split.method, restaurantPayerId: null, extraPayments: [], repayments: [] });
  const party = Math.max(guestsOf(s).length, 1);
  if (inp && (mine || s.split.method === 'equal') && lines.length) {
    const sp = computeSplit(inp); const me = sp.people.find((p) => p.id === pid);
    if (me) return { total: Math.round(me.total / 100), food: Math.round(me.restaurant / 100), travel: Math.round(me.transport / 100), basis: 'dishes' as const };
  }
  const pp = estimatePerPerson(r, party);
  const legs = legsFor(s); const myLeg = legs.length ? legs.reduce((a, l) => a + (l.riders.includes(pid) ? l.farePaise / Math.max(l.riders.length, 1) : 0), 0) / 100 : null;
  const travel = myLeg != null ? Math.round(myLeg * 2) : pp.travel; // round trip
  return { total: pp.meal + travel, food: pp.meal, travel, basis: 'typical' as const };
}

// Test hook (demo only): the split exactly as the UI computes it.
if (typeof window !== 'undefined') {
  const w = window as unknown as { __dineout?: Record<string, unknown> };
  setTimeout(() => { if (w.__dineout) w.__dineout.split = (m?: SplitMethod) => planSplit(getState(), m); }, 0);
}
