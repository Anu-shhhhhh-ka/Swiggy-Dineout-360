// Split Smart — the one financial engine used by organiser mode, Plan Together, the bill and budgets.
//
// Rules
// - All arithmetic is in integer paise. Rupee amounts only appear at the UI edge.
// - "Who ate it" (allocation) and "who paid" (payments) are separate inputs.
// - A dish can be split by quantity (2 of 3 garlic breads to Kabir) and each part among any set of
//   people, equally by default or by custom weights (e.g. 75 / 25).
// - Anything nobody was assigned to stays in an explicit `unallocated` bucket. It is never silently
//   spread over everyone; Dutch settlement is blocked until it is resolved.
// - Discount, GST, service charge and any actual-vs-estimated bill difference are spread in proportion
//   to each person's item value, using largest-remainder rounding with a fixed tie order, so every
//   distributed column adds back to its total exactly.
// - A ride is only shared by the people who took that ride.

export type Paise = number;
export const toPaise = (rupees: number): Paise => Math.round(rupees * 100);
export const rupees = (p: Paise) => p / 100;

export interface MoneyGuest { id: string; name: string }
export interface MoneyLine { id: string; name: string; unitPaise: Paise; qty: number }
/** One allocation part: `qty` units of the line, consumed by `people`, equally unless `weights` given. */
export interface AllocPart { qty: number; people: string[]; weights?: Record<string, number> }
export type Allocation = Record<string, AllocPart[]>;
export interface TransportLeg { id: string; label: string; farePaise: Paise; riders: string[]; payerId: string | null }
export interface Repayment { id: string; from: string; to: string; amountPaise: Paise }
export type SplitMethod = 'equal' | 'dutch' | 'custom';

export interface SplitInput {
  guests: MoneyGuest[];
  lines: MoneyLine[];
  alloc: Allocation;
  offer: { pct: number; capPaise: Paise } | null;
  gstBps: number;                 // 500 = 5%
  serviceBps: number;             // 1000 = 10%
  serviceOn: boolean;
  transport: TransportLeg[];
  method: SplitMethod;
  equalIds?: string[];            // equal split: who shares the restaurant bill (default: all guests)
  custom?: Record<string, Paise>; // custom split: what each person pays in total
  restaurantPayerId: string | null;
  restaurantPaidPaise?: Paise | null; // if only part of the bill was paid by that person
  extraPayments?: { payerId: string; amountPaise: Paise }[]; // other people who paid part of the restaurant bill
  repayments?: Repayment[];       // money already sent between friends
  actualRestaurantPaise?: Paise | null; // final bill from the restaurant, if it differs from the estimate
}

export interface PersonShare {
  id: string; name: string;
  items: Paise; discount: Paise; gst: Paise; service: Paise; adjust: Paise;
  restaurant: Paise; transport: Paise; total: Paise;
  paid: Paise; balance: Paise;     // balance > 0: is owed money; < 0: owes money
}
export interface LineShare { lineId: string; byPerson: Record<string, Paise>; unallocatedQty: number; unallocated: Paise }
export interface SplitResult {
  people: PersonShare[];
  lines: LineShare[];
  unallocated: { items: Paise; restaurant: Paise };
  transportUnallocated: Paise;
  restaurant: { subtotal: Paise; discount: Paise; taxable: Paise; gst: Paise; service: Paise; estimated: Paise; actual: Paise | null; total: Paise };
  transportTotal: Paise;
  grandTotal: Paise;
  customDiff: Paise;               // custom mode: grand total minus what people were given (0 when it reconciles)
  vendorPaid: Paise; vendorUnpaid: Paise;
  settlements: { from: string; to: string; amountPaise: Paise }[];
  issues: string[];
  ready: boolean;                  // true when everything is allocated, paid for and reconciles
}

const UNALLOC = '__unallocated__';

/** Split `total` in proportion to integer-scaled `weights`; remainder paise go to the largest fractions,
 *  ties broken by position. Always returns integers summing exactly to `total` (negative totals too). */
export function apportion(total: Paise, weights: number[]): Paise[] {
  const n = weights.length; if (!n) return [];
  if (total < 0) return apportion(-total, weights).map((x) => -x);
  const w = weights.map((x) => Math.max(0, Math.round(x * 1000)));
  const W = w.reduce((a, b) => a + b, 0);
  const ws = W > 0 ? w : w.map(() => 1);
  const WS = W > 0 ? W : n;
  const base = ws.map((x) => Math.floor((total * x) / WS));
  const frac = ws.map((x, i) => ({ i, r: (total * x) % WS }));
  let rest = total - base.reduce((a, b) => a + b, 0);
  frac.sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; rest > 0; k = (k + 1) % n, rest--) base[frac[k].i]++;
  return base;
}

const bps = (amount: Paise, rate: number) => Math.floor((amount * rate + 5000) / 10000); // round half up

export function computeSplit(inp: SplitInput): SplitResult {
  const ids = inp.guests.map((g) => g.id);
  const known = new Set(ids);
  const issues: string[] = [];
  const items: Record<string, Paise> = Object.fromEntries([...ids, UNALLOC].map((i) => [i, 0]));
  const lineShares: LineShare[] = [];

  // 1) Items: each line's parts, then whatever quantity is left over is unallocated.
  for (const l of inp.lines) {
    if (l.qty <= 0) continue;
    const by: Record<string, Paise> = {};
    let usedQty = 0;
    for (const part of inp.alloc[l.id] ?? []) {
      const q = Math.max(0, Math.min(part.qty, l.qty - usedQty)); if (!q) continue;
      const ppl = part.people.filter((p) => known.has(p));
      if (!ppl.length) continue; // part with nobody left (e.g. guest removed) → stays unallocated
      usedQty += q;
      const amt = l.unitPaise * q;
      const sh = apportion(amt, ppl.map((p) => part.weights?.[p] ?? 1));
      ppl.forEach((p, i) => { by[p] = (by[p] ?? 0) + sh[i]; items[p] += sh[i]; });
    }
    const uq = l.qty - usedQty;
    const ua = uq * l.unitPaise;
    items[UNALLOC] += ua;
    lineShares.push({ lineId: l.id, byPerson: by, unallocatedQty: uq, unallocated: ua });
  }

  // 2) Restaurant bill: discount, GST, service on the whole bill, then spread by item value.
  const keys = [...ids, UNALLOC];
  const weights = keys.map((k) => items[k]);
  const subtotal = weights.reduce((a, b) => a + b, 0);
  const discount = inp.offer ? Math.min(Math.round((subtotal * inp.offer.pct) / 100), inp.offer.capPaise) : 0;
  const taxable = subtotal - discount;
  const gst = bps(taxable, inp.gstBps);
  const service = inp.serviceOn ? bps(taxable, inp.serviceBps) : 0;
  const estimated = taxable + gst + service;
  const actual = inp.actualRestaurantPaise != null && inp.actualRestaurantPaise > 0 ? inp.actualRestaurantPaise : null;
  const total = actual ?? estimated;
  const dShare = apportion(discount, weights);
  const taxW = keys.map((_, i) => weights[i] - dShare[i]);
  const gShare = apportion(gst, taxW);
  const sShare = apportion(service, taxW);
  const aShare = apportion(total - estimated, taxW);
  if (actual != null && actual !== estimated) issues.push(`Final bill differs from the estimate by ${fmt(actual - estimated)}; the difference is shared in proportion to what each person had.`);

  // 3) Transport: each leg only among its riders.
  let transportTotal = 0, transportUnallocated = 0;
  const trans: Record<string, Paise> = Object.fromEntries(ids.map((i) => [i, 0]));
  for (const leg of inp.transport) {
    transportTotal += leg.farePaise;
    const riders = leg.riders.filter((r) => known.has(r));
    if (!riders.length) { transportUnallocated += leg.farePaise; if (leg.farePaise) issues.push(`Nobody is marked as riding “${leg.label}”.`); continue; }
    const sh = apportion(leg.farePaise, riders.map(() => 1));
    riders.forEach((r, i) => { trans[r] += sh[i]; });
  }
  const grandTotal = total + transportTotal;

  // 4) Method → what each person owes.
  const dutch = ids.map((id, i) => ({ id, items: items[id], discount: dShare[i], gst: gShare[i], service: sShare[i], adjust: aShare[i], restaurant: items[id] - dShare[i] + gShare[i] + sShare[i] + aShare[i] }));
  const ui = keys.length - 1;
  const unallocRestaurant = items[UNALLOC] - dShare[ui] + gShare[ui] + sShare[ui] + aShare[ui];
  let owes: Record<string, Paise>;
  let customDiff = 0;
  if (inp.method === 'equal') {
    const eq = (inp.equalIds?.length ? inp.equalIds : ids).filter((x) => known.has(x));
    const sh = apportion(total, eq.map(() => 1));
    owes = Object.fromEntries(ids.map((id) => [id, (eq.includes(id) ? sh[eq.indexOf(id)] : 0) + trans[id]]));
    if (transportUnallocated) owes[ids[0]] += 0; // reported as an issue above
  } else if (inp.method === 'custom') {
    owes = Object.fromEntries(ids.map((id) => [id, Math.max(0, Math.round(inp.custom?.[id] ?? 0))]));
    customDiff = grandTotal - Object.values(owes).reduce((a, b) => a + b, 0);
    if (customDiff !== 0) issues.push(customDiff > 0 ? `${fmt(customDiff)} of the bill isn’t covered by anyone yet.` : `Custom amounts are ${fmt(-customDiff)} more than the bill.`);
  } else {
    owes = Object.fromEntries(dutch.map((d) => [d.id, d.restaurant + trans[d.id]]));
    if (items[UNALLOC] > 0) issues.push(`${fmt(unallocRestaurant)} of dishes isn’t assigned to anyone. Assign it, or choose “share equally” for those dishes.`);
  }

  // 5) Who paid. Restaurant bill (one or more payers), each ride's payer, repayments already made.
  const paid: Record<string, Paise> = Object.fromEntries(ids.map((i) => [i, 0]));
  let vendorPaid = 0;
  const extra = (inp.extraPayments ?? []).filter((p) => known.has(p.payerId) && p.amountPaise > 0);
  const extraSum = extra.reduce((a, p) => a + p.amountPaise, 0);
  for (const p of extra) { paid[p.payerId] += p.amountPaise; vendorPaid += p.amountPaise; }
  if (inp.restaurantPayerId && known.has(inp.restaurantPayerId)) {
    const amt = inp.restaurantPaidPaise != null ? Math.max(0, inp.restaurantPaidPaise) : Math.max(0, total - extraSum);
    paid[inp.restaurantPayerId] += amt; vendorPaid += amt;
  }
  for (const leg of inp.transport) if (leg.payerId && known.has(leg.payerId)) { paid[leg.payerId] += leg.farePaise; vendorPaid += leg.farePaise; }
  for (const r of inp.repayments ?? []) if (known.has(r.from) && known.has(r.to) && r.amountPaise > 0) { paid[r.from] += r.amountPaise; paid[r.to] -= r.amountPaise; }
  const vendorUnpaid = grandTotal - vendorPaid;
  if (vendorUnpaid > 0) issues.push(`${fmt(vendorUnpaid)} hasn’t been marked as paid by anyone.`);
  if (vendorUnpaid < 0) issues.push(`Payments are ${fmt(-vendorUnpaid)} more than the bill.`);

  const people: PersonShare[] = inp.guests.map((g, i) => {
    const d = dutch[i];
    const showD = inp.method === 'dutch';
    const t = owes[g.id];
    return { id: g.id, name: g.name, items: d.items, discount: showD ? d.discount : 0, gst: showD ? d.gst : 0, service: showD ? d.service : 0, adjust: showD ? d.adjust : 0,
      restaurant: t - trans[g.id], transport: trans[g.id], total: t, paid: paid[g.id], balance: paid[g.id] - t };
  });

  const blocking = (inp.method === 'dutch' && items[UNALLOC] > 0) || customDiff !== 0 || vendorUnpaid !== 0 || transportUnallocated > 0;
  return {
    people, lines: lineShares,
    unallocated: { items: items[UNALLOC], restaurant: inp.method === 'dutch' ? unallocRestaurant : 0 },
    transportUnallocated,
    restaurant: { subtotal, discount, taxable, gst, service, estimated, actual, total },
    transportTotal, grandTotal, customDiff, vendorPaid, vendorUnpaid,
    settlements: blocking ? [] : settle(people),
    issues, ready: !blocking,
  };
}

/** Fewest practical repayments: largest debtor pays largest creditor, repeat. Deterministic order. */
export function settle(people: { id: string; balance: Paise }[]) {
  const order = new Map(people.map((p, i) => [p.id, i]));
  const by = (a: { id: string; amt: number }, b: { id: string; amt: number }) => b.amt - a.amt || order.get(a.id)! - order.get(b.id)!;
  const cred = people.filter((p) => p.balance > 0).map((p) => ({ id: p.id, amt: p.balance })).sort(by);
  const debt = people.filter((p) => p.balance < 0).map((p) => ({ id: p.id, amt: -p.balance })).sort(by);
  const out: { from: string; to: string; amountPaise: Paise }[] = [];
  let i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    const x = Math.min(debt[i].amt, cred[j].amt);
    if (x > 0) out.push({ from: debt[i].id, to: cred[j].id, amountPaise: x });
    debt[i].amt -= x; cred[j].amt -= x;
    if (debt[i].amt === 0) i++;
    if (cred[j].amt === 0) j++;
  }
  return out;
}

/** ₹ with paise only when needed: 20000 → ₹200, 17450 → ₹174.50 */
export function fmt(p: Paise) {
  const neg = p < 0; const a = Math.abs(p);
  const r = Math.floor(a / 100), ps = a % 100;
  return (neg ? '−' : '') + '₹' + r.toLocaleString('en-IN') + (ps ? '.' + String(ps).padStart(2, '0') : '');
}

// ---------------- allocation helpers (pure) ----------------

export type AllocChoice = { kind: 'later' } | { kind: 'people'; people: string[] };

/** Allocation of the whole line to one set of people, equal shares. */
export const allTo = (qty: number, people: string[]): AllocPart[] => (people.length ? [{ qty, people }] : []);

export function allocatedQty(parts: AllocPart[] | undefined) { return (parts ?? []).reduce((a, p) => a + (p.people.length ? p.qty : 0), 0); }

/** Keep allocation in step with a changed quantity. A whole-line single allocation scales with it;
 *  otherwise extra units stay unallocated and removed units are taken off the last parts first. */
export function resizeAlloc(parts: AllocPart[] | undefined, oldQty: number, newQty: number): AllocPart[] {
  const ps = (parts ?? []).map((p) => ({ ...p }));
  if (ps.length === 1 && ps[0].qty === oldQty) return [{ ...ps[0], qty: newQty }];
  let over = allocatedQty(ps) - newQty;
  for (let i = ps.length - 1; i >= 0 && over > 0; i--) { const cut = Math.min(over, ps[i].qty); ps[i].qty -= cut; over -= cut; }
  return ps.filter((p) => p.qty > 0);
}

/** Remove a guest everywhere. Parts that become empty fall back to unallocated (the UI warns). */
export function removeGuestFromAlloc(alloc: Allocation, guestId: string): { alloc: Allocation; orphaned: number } {
  let orphaned = 0;
  const out: Allocation = {};
  for (const [lineId, parts] of Object.entries(alloc)) {
    out[lineId] = parts.map((p) => {
      if (!p.people.includes(guestId)) return p;
      const people = p.people.filter((x) => x !== guestId);
      const weights = p.weights ? Object.fromEntries(Object.entries(p.weights).filter(([k]) => k !== guestId)) : undefined;
      if (!people.length) orphaned += p.qty;
      return { ...p, people, weights };
    }).filter((p) => p.people.length);
  }
  return { alloc: out, orphaned };
}

/** Human description of a line's allocation: "shared by Aarav + Riya", "Kabir", "2 unassigned". */
export function describeAlloc(parts: AllocPart[] | undefined, qty: number, nameOf: (id: string) => string, everyone: string[]): string {
  const ps = (parts ?? []).filter((p) => p.people.length);
  const left = qty - allocatedQty(ps);
  const one = (p: AllocPart) => {
    const isAll = everyone.length > 1 && p.people.length === everyone.length && everyone.every((e) => p.people.includes(e));
    const who = isAll ? 'everyone' : p.people.map(nameOf).join(' + ');
    const pct = p.weights && p.people.length > 1 ? ` (${p.people.map((x) => Math.round(((p.weights![x] ?? 1) / p.people.reduce((a, y) => a + (p.weights![y] ?? 1), 0)) * 100) + '%').join(' / ')})` : '';
    return (p.people.length > 1 || isAll ? `shared by ${who}` : `for ${who}`) + pct;
  };
  const parts2 = ps.map((p) => (ps.length > 1 || p.qty !== qty ? `${p.qty}× ` : '') + one(p));
  if (left > 0) parts2.push(left === qty ? 'not assigned yet' : `${left} not assigned`);
  return parts2.join(' • ');
}
