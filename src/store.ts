// Shared application state: one store used by the customer app, the restaurant dashboard and the deck.
// Persisted to localStorage and synchronised across tabs via BroadcastChannel + storage events.
// The simulated clock is anchored (anchorReal, anchorSim, speed) so every tab derives the same "now"
// without writing state on every frame. Engine ticks are idempotent (deterministic ids) so two open
// tabs converge instead of duplicating alerts or tickets.

import { useRef, useSyncExternalStore } from 'react';
import type { Alert, CartLine, ChatMsg, Feedback, GroupPlan, Intent, Journey, KitchenConfig, KitchenTicket, Reservation, Research, RideOption, TicketItem } from './types';
import { DEFAULT_CONFIG, MIN, snapshot, type PlanSnapshot, allActiveReady, canFireItem, canFlagUnavailable, canMarkItemReady, canTicket, fmtTime, planTicket } from './engine/scheduler';
import { EMPTY_INTENT } from './engine/assistant';
import { RESTAURANTS, STUDENTS, seedReservations } from './data/seed';
import { itemOf, modsText } from './engine/pricing';
import { allocatedQty, removeGuestFromAlloc, resizeAlloc, type AllocPart, type Allocation, type Repayment, type SplitMethod, type TransportLeg } from './engine/money';

/** Split Smart state. Consumption ("who ate it") lives here, separate from the cart and the kitchen
 *  ticket, so changing how a bill is shared never touches restaurant instructions. */
export interface SplitState {
  alloc: Allocation;
  allocQty: Record<string, number>;      // line qty when last allocated — keeps allocation in step with qty edits
  method: SplitMethod;
  equalIds: string[] | null;             // equal split: who shares (null = everyone)
  custom: Record<string, number>;        // custom split, paise per person
  restaurantPayerId: string | null;
  extraPayments: { payerId: string; amountPaise: number }[];
  repayments: Repayment[];
  actualPaise: number | null;            // final bill from the restaurant, if different from the estimate
  legs: TransportLeg[] | null;           // null = derive from the booked ride
}
export const EMPTY_SPLIT: SplitState = { alloc: {}, allocQty: {}, method: 'dutch', equalIds: null, custom: {}, restaurantPayerId: 'p1', extraPayments: [], repayments: [], actualPaise: null, legs: null };

const KEY = 'dineout360.v4';

export interface State {
  v: 4;
  clock: { anchorReal: number; anchorSim: number; speed: number; running: boolean };
  date: string;
  intent: Intent;
  chat: ChatMsg[];
  group: GroupPlan | null;
  draft: { restaurantId: string | null; date: string; time: string | null; guests: number };
  bookingError: string | null;
  reservations: Reservation[];
  activeResId: string | null;
  journey: Journey | null;
  cart: CartLine[];
  tickets: KitchenTicket[];
  alerts: Alert[];
  configs: Record<string, KitchenConfig>;   // per-restaurant preparation rules
  autoPartner: boolean;                     // public test: a simulated partner accepts and starts on time
  research: Research;
  feedback: Feedback | null;
  serviceCharge: boolean;
  remindersSent: boolean;
  demoStep: number;
  storyMode: 'hero' | 'full' | 'women';
  locationShared: boolean;
  screen: Screen;
  viewRid: string | null;
  delayCompare: { at: number; delayMin: number; before: PlanSnapshot } | null;
  showAllTimes: boolean;
  split: SplitState;
  campus?: any; // eslint-disable-line @typescript-eslint/no-explicit-any -- teammate campus module state (src/campus)
}
export type Screen = 'home' | 'ai' | 'detail' | 'guests' | 'group' | 'book' | 'confirmed' | 'rides' | 'menu' | 'live' | 'bill' | 'split' | 'done' | 'late' | 'campus';

function today(ms: number) { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function at(date: string, hhmm: string) { const [y, m, d] = date.split('-').map(Number); const [h, mi] = hhmm.split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime(); }

const EMPTY_RESEARCH: Research = { sampleSize: '', pctCoordination: '', pctCompareFares: '', typicalBudget: '', avgWaitMin: '', pctPreorderInterest: '', pctWillingToUse: '', conceptConversion: '', usabilityNotes: '', quotes: '', testers: '', started: '', completed: '', completionRate: '', bookingConversion: '', preorderAdoption: '', usefulnessAvg: '', feedbackN: '', topNeed: '', topValued: '', sayDo: '', funnel: '', researchStamp: '' };

// Per-restaurant preparation rules (demo). Each partner tunes its own buffer, load and station capacity.
export const SEED_CONFIGS: Record<string, KitchenConfig> = {
  r1: DEFAULT_CONFIG,
  r2: { ...DEFAULT_CONFIG, readyBufferMin: 3, loadFactor: 0.4, stationCapacity: { ...DEFAULT_CONFIG.stationCapacity, stove: 4 } },
  r3: { ...DEFAULT_CONFIG, readyBufferMin: 6, loadFactor: 0.2 },
  r4: { ...DEFAULT_CONFIG, readyBufferMin: 4, loadFactor: 0.1, stationCapacity: { ...DEFAULT_CONFIG.stationCapacity, cold: 3 } },
  r6: { ...DEFAULT_CONFIG, readyBufferMin: 6, loadFactor: 0.35, stationCapacity: { ...DEFAULT_CONFIG.stationCapacity, oven: 4, grill: 3 } },
};

function seedTickets(date: string, now: number): KitchenTicket[] {
  // Other groups' preorders (DEMO DATA) so each partner's kitchen queue isn't empty.
  const mk = (rid: string, key: string, idx: number, qty: number): TicketItem => {
    const m = itemOf(`${rid}-m${idx}`)!;
    return { lineId: `${key}-${idx}`, itemId: m.id, name: m.name, qty, station: m.station, prepMin: m.prepMin, holdMin: m.holdMin, mods: '', assignee: 'shared', status: 'queued', plannedStart: 0, startedAt: null, readyAt: null };
  };
  const one = (id: string, rid: string, resId: string, time: string, guests: number, items: TicketItem[], status: KitchenTicket['status']): KitchenTicket => {
    const eta = at(date, time); const p = planTicket(items, eta, now, SEED_CONFIGS[rid]);
    return { id, idempotencyKey: resId, reservationId: resId, version: 1, guests, items: p.items, status, submittedAt: now - 40 * MIN, acceptedAt: status === 'submitted' ? null : now - 35 * MIN, startedAt: status === 'preparing' ? now : null, readyAt: null, restaurantDelayMin: 0, rejectReason: null, targetReady: p.targetReady, feasibility: p.feasibility, projectedReady: p.projectedReady, lastNotifiedEta: eta, etaAtAcceptance: status === 'submitted' ? null : eta };
  };
  return [
    one('KT-S2', 'r1', 'seed-2', '20:00', 6, [mk('r1', 's2', 1, 2), mk('r1', 's2', 2, 1), mk('r1', 's2', 6, 2), mk('r1', 's2', 9, 6)], 'preparing'),
    one('KT-S5', 'r2', 'seed-5', '19:45', 3, [mk('r2', 's5', 3, 2), mk('r2', 's5', 8, 1), mk('r2', 's5', 10, 3)], 'accepted'),
    one('KT-S7', 'r6', 'seed-7', '20:15', 8, [mk('r6', 's7', 1, 3), mk('r6', 's7', 2, 2), mk('r6', 's7', 4, 8), mk('r6', 's7', 6, 4)], 'submitted'),
  ];
}

export function initialState(): State {
  const real = Date.now();
  const date = today(real);
  const simStart = at(date, '18:55');
  const group: GroupPlan = { id: 'G1', mode: 'organiser', inviteCode: 'POWAI-' + Math.random().toString(36).slice(2, 6).toUpperCase(), shortlist: [], participants: STUDENTS.map((s, i) => ({ ...s, id: `p${i + 1}` })), locked: false, chosenId: null, travelPref: null };
  return {
    v: 4,
    clock: { anchorReal: real, anchorSim: simStart, speed: 1, running: false },
    date,
    intent: EMPTY_INTENT,
    chat: [{ id: 'c0', role: 'ai', text: 'Hi! Tell me who’s coming, your budget and when you want to reach. I’ll sort the table, travel and food.', chips: ['We are four IIT Bombay students, want Italian food near Powai, budget ₹600 each, and want to reach by 8 PM', 'Four of us want dinner somewhere nice, but one friend has only ₹450 including travel', 'Cafés near IIT Bombay'] }],
    group,
    draft: { restaurantId: null, date, time: null, guests: 4 },
    bookingError: null,
    reservations: seedReservations(date, simStart),
    activeResId: null,
    journey: null,
    cart: [],
    tickets: seedTickets(date, simStart),
    alerts: [],
    configs: SEED_CONFIGS,
    autoPartner: true,
    research: EMPTY_RESEARCH,
    feedback: null,
    serviceCharge: false,
    remindersSent: false,
    demoStep: 0,
    storyMode: 'hero',
    locationShared: true,
    screen: 'campus',
    viewRid: null,
    delayCompare: null,
    showAllTimes: false,
    split: EMPTY_SPLIT,
  };
}

// ---------------- store plumbing ----------------
let state: State = load();
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(KEY) : null;

function load(): State {
  try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s.v === 4) return { ...initialState(), ...s, research: { ...EMPTY_RESEARCH, ...(s.research ?? {}) } }; } } catch { /* storage unavailable */ }
  return initialState();
}
function persist() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ } }
function emit() { for (const l of listeners) l(); }

export function setState(fn: (s: State) => State, broadcast = true) {
  const next = fn(state);
  if (next === state) return;
  state = next;
  persist();
  if (broadcast) channel?.postMessage(state);
  emit();
}
channel?.addEventListener('message', (e) => { state = e.data as State; emit(); });
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { try { state = JSON.parse(e.newValue); emit(); } catch { /* ignore */ } } });

export function getState() { return state; }
export function useStore<T>(sel: (s: State) => T): T {
  // Cache the selection per state object so derived arrays don't change identity between renders.
  const cache = useRef<{ s: State | null; v: T }>({ s: null, v: undefined as T });
  return useSyncExternalStore(subscribe, () => {
    if (cache.current.s !== state) cache.current = { s: state, v: sel(state) };
    return cache.current.v;
  });
}
function subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); }

// ---------------- clock ----------------
export function simNow(s: State = state) {
  const c = s.clock; return c.running ? c.anchorSim + (Date.now() - c.anchorReal) * c.speed : c.anchorSim;
}
let nowTick = 0; const nowListeners = new Set<() => void>();
setInterval(() => { nowTick++; for (const l of nowListeners) l(); }, 250);
export function useNow() { useSyncExternalStore((l) => { nowListeners.add(l); return () => nowListeners.delete(l); }, () => nowTick); return simNow(); }

export const clock = {
  setSpeed(speed: number) { setState((s) => ({ ...s, clock: { anchorReal: Date.now(), anchorSim: simNow(s), speed, running: true } })); },
  play() { setState((s) => ({ ...s, clock: { ...s.clock, anchorReal: Date.now(), anchorSim: simNow(s), running: true } })); },
  pause() { setState((s) => ({ ...s, clock: { ...s.clock, anchorReal: Date.now(), anchorSim: simNow(s), running: false } })); },
  jump(mins: number) { setState((s) => ({ ...s, clock: { ...s.clock, anchorReal: Date.now(), anchorSim: simNow(s) + mins * MIN } })); tick(); },
  jumpTo(ms: number) { setState((s) => ({ ...s, clock: { ...s.clock, anchorReal: Date.now(), anchorSim: Math.max(simNow(s), ms) } })); tick(); },
};

// ---------------- derived helpers ----------------
export const activeRes = (s: State = state) => s.reservations.find((r) => r.id === s.activeResId) ?? null;
export const restaurantOf = (id: string | null | undefined) => RESTAURANTS.find((r) => r.id === id) ?? null;

export function journeyEta(j: Journey, now: number) {
  const start = j.startedAt ?? Math.max(now, j.plannedDeparture);
  return start + (j.pickupMin + j.travelMin + j.delayMin) * MIN;
}
export function ticketEta(s: State, t: KitchenTicket, now: number) {
  const res = s.reservations.find((r) => r.id === t.reservationId);
  if (s.journey && t.reservationId === s.activeResId) {
    if (s.journey.status === 'arrived' && s.journey.arrivedAt) return s.journey.arrivedAt;
    return journeyEta(s.journey, now);
  }
  return res ? at(res.date, res.time) : now;
}
export const activeTicket = (s: State = state) => s.tickets.find((t) => t.reservationId === s.activeResId) ?? null;

let alertSeq = 0;
export const cfgFor = (s: State, rid: string | null | undefined): KitchenConfig => (rid && s.configs?.[rid]) || DEFAULT_CONFIG;
export const ridOf = (s: State, t: KitchenTicket) => s.reservations.find((r) => r.id === t.reservationId)?.restaurantId ?? null;

function pushAlert(s: State, a: Omit<Alert, 'id' | 'at' | 'ack'> & { id?: string }, now: number): State {
  const id = a.id ?? `a${now}-${alertSeq++}`;
  if (s.alerts.some((x) => x.id === id)) return s;
  return { ...s, alerts: [{ id, at: now, ack: false, audience: a.audience, level: a.level, text: a.text, restaurantId: a.restaurantId }, ...s.alerts].slice(0, 80) };
}
const updTicket = (s: State, id: string, fn: (t: KitchenTicket) => KitchenTicket): State => ({ ...s, tickets: s.tickets.map((t) => (t.id === id ? fn(t) : t)) });

// ---------------- engine tick (idempotent) ----------------
export function tick() {
  setState((s0) => {
    const now = simNow(s0);
    let s = s0;
    let changed = false;
    const pending: KitchenTicket[] = [];
    const tickets = s.tickets.map((t) => {
      if (['rejected', 'cancelled', 'served'].includes(t.status)) return t;
      const eta = ticketEta(s, t, now);
      const cfg = cfgFor(s, ridOf(s, t));
      let items = t.items;
      // Auto-fire (restaurant has already started the ticket) and simulated staff completion.
      if (t.status === 'preparing' || t.status === 'ready') {
        items = items.map((it0) => {
          let it = it0;
          if (it.status === 'queued' && cfg.autoFire && it.plannedStart <= now) it = { ...it, status: 'cooking' as const, startedAt: Math.max(it.plannedStart, t.startedAt ?? it.plannedStart) };
          if (it.status === 'cooking' && cfg.simulateStaff && it.startedAt && now >= it.startedAt + it.prepMin * MIN) it = { ...it, status: 'ready' as const, readyAt: it.startedAt + it.prepMin * MIN };
          return it;
        });
      }
      const p = planTicket(items, eta, now, cfg);
      let nt: KitchenTicket = { ...t, items: p.items, targetReady: p.targetReady, projectedReady: p.projectedReady, feasibility: p.feasibility };
      // Public test: a simulated partner starts the ticket at its suggested time (real partners tap Start).
      if (s.autoPartner && nt.status === 'accepted' && nt.items.some((i) => i.status === 'queued' && i.plannedStart <= now)) nt = { ...nt, status: 'preparing', startedAt: now };
      if (nt.status === 'preparing' && cfg.simulateStaff && allActiveReady(nt)) nt = { ...nt, status: 'ready', readyAt: Math.max(...nt.items.map((i) => i.readyAt ?? 0)) };
      if (nt.status === 'ready' && nt.items.some((i) => i.status === 'queued' || i.status === 'cooking')) nt = { ...nt, status: 'preparing' }; // table add-ons
      if (JSON.stringify(nt) !== JSON.stringify(t)) changed = true;
      if (nt.status === 'accepted') { const due = nt.items.filter((i) => i.status === 'queued').map((i) => i.plannedStart); if (due.length && Math.min(...due) <= now) pending.push(nt); }
      return nt;
    });
    if (changed) s = { ...s, tickets };
    for (const d of pending) s = pushAlert(s, { id: `due-${d.id}`, restaurantId: ridOf(s, d) ?? undefined, audience: 'restaurant', level: 'warn', text: `${d.id}: suggested preparation start reached — tap “Start preparation”.` }, now);

    // ETA-shift notifications for the active group's ticket.
    const t = activeTicket(s);
    if (t && s.journey && s.journey.status !== 'arrived' && ['accepted', 'preparing', 'submitted'].includes(t.status)) {
      const eta = ticketEta(s, t, now);
      const last = t.lastNotifiedEta ?? eta;
      const shift = Math.round((eta - last) / MIN);
      const rid = ridOf(s, t) ?? undefined;
      if (Math.abs(shift) >= cfgFor(s, rid).notifyThresholdMin) {
        const late = shift > 0;
        s = pushAlert(s, { id: `eta-${t.id}-${Math.round(eta / MIN)}`, restaurantId: rid, audience: 'restaurant', level: 'warn', text: `${t.id}: customer arrival ${late ? 'delayed' : 'earlier'} by ${Math.abs(shift)} min — new ETA ${fmtTime(eta)}. Schedule ${t.status === 'preparing' ? 'updated for dishes not yet fired' : 'recalculated'}.` }, now);
        s = pushAlert(s, { id: `eta-c-${t.id}-${Math.round(eta / MIN)}`, audience: 'customer', level: 'info', text: `Your ETA has shifted to ${fmtTime(eta)}. We've notified the restaurant.` }, now);
        const cooking = t.items.filter((i) => i.status === 'cooking' || i.status === 'ready');
        if (late && cooking.length) s = pushAlert(s, { id: `hold-${t.id}-${Math.round(eta / MIN)}`, restaurantId: rid, audience: 'restaurant', level: 'critical', text: `${cooking.map((i) => i.name).join(', ')} already fired — may wait ${Math.max(0, Math.round((eta - t.projectedReady) / MIN))} min. Consider holding warm or re-firing on arrival.` }, now);
        s = updTicket(s, t.id, (x) => ({ ...x, lastNotifiedEta: eta }));
      }
      const t2 = activeTicket(s)!;
      if (t2.feasibility === 'cannot_meet' && t2.status !== 'submitted') s = pushAlert(s, { id: `miss-${t2.id}-${Math.round(t2.projectedReady / (5 * MIN))}`, restaurantId: rid, audience: 'restaurant', level: 'critical', text: `${t2.id}: kitchen may miss the target readiness window (projected ${fmtTime(t2.projectedReady)} vs target ${fmtTime(t2.targetReady)}).` }, now);
      if (s.journey?.status === 'in_transit' && eta - now <= 5 * MIN && eta > now) s = pushAlert(s, { id: `near-${t2.id}`, restaurantId: rid, audience: 'restaurant', level: 'info', text: `${t2.id}: party of ${t2.guests} arriving in ~${Math.max(1, Math.round((eta - now) / MIN))} min.` }, now);
    }

    // Journey status from the clock (arrival itself is a manual tap).
    if (s.journey && s.journey.startedAt && s.journey.status !== 'arrived') {
      const st: Journey['status'] = now < s.journey.startedAt + s.journey.pickupMin * MIN ? 'waiting_pickup' : 'in_transit';
      if (st !== s.journey.status) s = { ...s, journey: { ...s.journey, status: st } };
    }
    return s;
  }, true);
}
setInterval(() => { if (state.clock.running) tick(); }, 1000);

// ---------------- actions ----------------
// ---- plan helpers ----
function newGuestId(ps: { id: string }[], k: number) { let i = ps.length + 1 + k; while (ps.some((p) => p.id === `p${i}`)) i++; return `p${i}`; }
/** Grow with placeholders or shrink from the end (never the organiser). One list for both modes. */
function resizeGuests(s: State, n: number): State {
  if (!s.group) return s;
  const want = Math.max(1, Math.min(12, n));
  let ps = s.group.participants; let next = s;
  if (want > ps.length) {
    const add = Array.from({ length: want - ps.length }, (_, i) => ({ id: newGuestId(ps, i), name: '', placeholder: true, isOrganiser: false, joined: false, diet: 'any' as const, vote: null, arrival: '20:00' }));
    ps = [...ps, ...add];
  } else {
    while (ps.length > want) { const last = [...ps].reverse().find((p) => !p.isOrganiser)!; next = dropGuest(next, last.id); ps = ps.filter((p) => p.id !== last.id); }
  }
  return { ...next, group: { ...next.group!, participants: ps }, draft: { ...next.draft, guests: want } };
}
/** Remove a guest from allocations, rides, payments; orphaned food stays visibly unassigned. */
function dropGuest(s: State, id: string): State {
  const { alloc } = removeGuestFromAlloc(s.split.alloc, id);
  const sp = s.split;
  const legs = sp.legs?.map((l) => ({ ...l, riders: l.riders.filter((r) => r !== id), payerId: l.payerId === id ? null : l.payerId })) ?? null;
  const custom = { ...sp.custom }; delete custom[id];
  return { ...s, split: { ...sp, alloc, legs, custom, equalIds: sp.equalIds?.filter((x) => x !== id) ?? null, restaurantPayerId: sp.restaurantPayerId === id ? null : sp.restaurantPayerId,
    extraPayments: sp.extraPayments.filter((p) => p.payerId !== id), repayments: sp.repayments.filter((r) => r.from !== id && r.to !== id) } };
}
/** Keep allocations in step with cart edits: removed lines drop out, changed quantities resize. */
function reconcileSplit(s: State): State {
  const alloc: Allocation = {}; const allocQty: Record<string, number> = {};
  for (const l of s.cart) {
    const parts = s.split.alloc[l.id]; if (!parts) continue;
    const old = s.split.allocQty[l.id] ?? l.qty;
    alloc[l.id] = old === l.qty ? parts : resizeAlloc(parts, old, l.qty);
    allocQty[l.id] = l.qty;
  }
  return { ...s, split: { ...s.split, alloc, allocQty } };
}
const pendingAlloc = (lines: (CartLine & { alloc?: AllocPart[] })[]) => Object.fromEntries(lines.filter((l) => l.alloc).map((l) => [l.id, l.alloc!]));
/** Kitchen plating hint only: one eater → their id, otherwise "shared". */
function platingFor(s: State, l: CartLine) { const p = s.split.alloc[l.id]; return p && p.length === 1 && p[0].people.length === 1 && allocatedQty(p) === l.qty ? p[0].people[0] : 'shared'; }

export const act = {
  reset() { const fresh = initialState(); setState((s) => ({ ...fresh, campus: s.campus ? { ...s.campus, tab: 'main', stack: [{ n: 'home', p: {} }], dine: undefined, ff: undefined } : undefined })); },
  go(screen: Screen, viewRid?: string | null) { setState((s) => ({ ...s, screen, viewRid: viewRid === undefined ? s.viewRid : viewRid })); if (typeof window !== 'undefined') document.querySelector('.phone-scroll')?.scrollTo(0, 0); },
  set(patch: Partial<State>) { setState((s) => ({ ...s, ...patch })); },
  chat(msgs: ChatMsg[], intent?: Intent) { setState((s) => ({ ...s, chat: [...s.chat, ...msgs], intent: intent ?? s.intent })); },
  draft(patch: Partial<State['draft']>) { setState((s) => { const n = { ...s, draft: { ...s.draft, ...patch }, bookingError: null }; return patch.guests !== undefined ? resizeGuests(n, patch.guests) : n; }); },
  group(fn: (g: GroupPlan) => GroupPlan) { setState((s) => (s.group ? { ...s, group: fn(s.group) } : s)); },

  confirmReservation(ref: string, offerLabel: string | null) {
    setState((s) => {
      const d = s.draft; if (!d.restaurantId || !d.time) return s;
      const existing = s.reservations.find((r) => r.id === s.activeResId && r.status === 'confirmed');
      if (existing) return s; // guard against double-submit
      const res: Reservation = { id: 'res-' + ref, ref, mode: 'demo', restaurantId: d.restaurantId, date: d.date, time: d.time, guests: d.guests, organiser: 'Aarav S. (Dineout 360)', status: 'confirmed', offerLabel, table: null, createdAt: simNow(s), source: 'dineout360' };
      const now = simNow(s);
      let n: State = { ...s, reservations: [...s.reservations, res], activeResId: res.id, bookingError: null };
      n = pushAlert(n, { restaurantId: d.restaurantId, audience: 'restaurant', level: 'info', text: `New Dineout 360 reservation ${ref}: ${d.guests} guests at ${d.time}.` }, now);
      return n;
    });
  },
  /** Demo reschedule. Documented Dineout MCP tools have no modify call, so live mode would hand off instead. */
  moveReservation(time: string) {
    setState((s) => {
      const res = activeRes(s); if (!res || res.status !== 'confirmed' || res.time === time) return s;
      const now = simNow(s);
      let n: State = { ...s, reservations: s.reservations.map((r) => (r.id === res.id ? { ...r, time } : r)), draft: { ...s.draft, time } };
      if (n.journey && !n.journey.startedAt) { const shift = at(res.date, time) - at(res.date, res.time); n = { ...n, journey: { ...n.journey, plannedDeparture: n.journey.plannedDeparture + shift } }; }
      const tk = activeTicket(n); if (tk) { const e2 = ticketEta(n, tk, now); n = updTicket(n, tk.id, (x) => ({ ...x, lastNotifiedEta: e2 })); }
      n = pushAlert(n, { restaurantId: res.restaurantId, audience: 'restaurant', level: 'warn', text: `${res.ref} moved from ${res.time} to ${time} by the guest. Preorder re-timed automatically.` }, now);
      n = pushAlert(n, { audience: 'customer', level: 'info', text: `Booking moved to ${time}. Departure and kitchen timing updated.` }, now);
      return n;
    });
    tick();
  },
  bookingError(e: string) { setState((s) => ({ ...s, bookingError: e })); },

  chooseRide(o: RideOption, departure: number) {
    setState((s) => ({ ...s, journey: { rideId: o.id, rideLabel: `${o.provider} ${o.label}${o.vehicles > 1 ? ` ×${o.vehicles}` : ''}`, provider: o.provider, totalFare: o.totalFare, pickupMin: o.pickupMin, travelMin: o.travelMin, plannedDeparture: departure, startedAt: null, delayMin: 0, status: 'planned', arrivedAt: null, manualOnly: !s.locationShared } }));
    tick();
  },
  startJourney() { setState((s) => (s.journey && !s.journey.startedAt ? { ...s, journey: { ...s.journey, startedAt: simNow(s), status: 'waiting_pickup' } } : s)); tick(); },
  /** Traffic/pickup delay. Captures the plan BEFORE the change so both apps can show before vs after. */
  delay(min: number) {
    setState((s) => {
      if (!s.journey || s.journey.status === 'arrived') return s;
      const now = simNow(s); const t = activeTicket(s);
      const before = t && !['rejected', 'cancelled', 'served'].includes(t.status) ? snapshot(t, journeyEta(s.journey, now), now, cfgFor(s, ridOf(s, t))) : null;
      const alerts = s.alerts.map((a) => (a.audience === 'customer' && a.text.includes('Kitchen plans') ? { ...a, ack: true } : a)); // superseded by the new plan
      return { ...s, alerts, journey: { ...s.journey, delayMin: s.journey.delayMin + min }, delayCompare: before ? { at: now, delayMin: min, before } : s.delayCompare };
    });
    tick();
  },
  arrive() {
    setState((s) => {
      if (!s.journey || s.journey.status === 'arrived') return s;
      const now = simNow(s);
      const table = 'T' + (7 + (s.activeResId?.length ?? 0) % 5);
      let n: State = { ...s, journey: { ...s.journey, status: 'arrived', arrivedAt: now }, reservations: s.reservations.map((r) => (r.id === s.activeResId ? { ...r, status: 'checked_in', table } : r)) };
      const t = activeTicket(n);
      n = pushAlert(n, { restaurantId: activeRes(n)?.restaurantId, audience: 'restaurant', level: 'info', text: `${activeRes(n)?.ref}: guests have arrived (${fmtTime(now)}). Seat at ${table}.${t ? ` Preorder ${t.id} is ${t.status}.` : ''}` }, now);
      return n;
    });
    tick();
  },

  cart(fn: (c: CartLine[]) => CartLine[]) { setState((s) => reconcileSplit({ ...s, cart: fn(s.cart) })); },

  // ---- guest list (one list for both modes; ids are stable) ----
  setMode(mode: GroupPlan['mode']) { setState((s) => (s.group ? { ...s, group: { ...s.group, mode } } : s)); },
  setGuestCount(n: number) { setState((s) => resizeGuests(s, n)); },
  renameGuest(id: string, name: string) { setState((s) => (s.group ? { ...s, group: { ...s.group, participants: s.group.participants.map((p) => (p.id === id ? { ...p, name, placeholder: !name.trim() } : p)) } } : s)); },
  removeGuest(id: string) {
    setState((s) => {
      if (!s.group) return s; const p = s.group.participants.find((x) => x.id === id); if (!p || p.isOrganiser) return s;
      const n = dropGuest(s, id); const ps = n.group!.participants.filter((x) => x.id !== id);
      return { ...n, group: { ...n.group!, participants: ps }, draft: { ...n.draft, guests: ps.length } };
    });
  },
  /** Who ate it. Never touches the kitchen ticket. */
  alloc(lineId: string, parts: AllocPart[]) {
    setState((s) => { const l = s.cart.find((x) => x.id === lineId); if (!l) return s; return { ...s, split: { ...s.split, alloc: { ...s.split.alloc, [lineId]: parts }, allocQty: { ...s.split.allocQty, [lineId]: l.qty } } }; });
  },
  splitSet(patch: Partial<SplitState>) { setState((s) => ({ ...s, split: { ...s.split, ...patch } })); },
  approveLine(lineId: string, ok: boolean) { setState((s) => reconcileSplit({ ...s, cart: ok ? s.cart.map((l) => (l.id === lineId ? { ...l, approved: true } : l)) : s.cart.filter((l) => l.id !== lineId) })); },

  /** Submit or amend the preorder. One ticket per reservation (idempotency key) — never duplicates. */
  submitPreorder() {
    setState((s) => {
      const res = activeRes(s); if (!res) return s;
      const lines = s.cart.filter((l) => !l.proposedBy || l.approved); // friends' proposals wait for the organiser
      if (!lines.length) return s;
      const now = simNow(s);
      const existing = s.tickets.find((t) => t.idempotencyKey === res.id);
      if (existing && existing.status !== 'submitted' && existing.status !== 'rejected') return s; // locked after acceptance
      const items: TicketItem[] = lines.map((l) => { const m = itemOf(l.itemId)!; return { lineId: l.id, itemId: m.id, name: m.name, qty: l.qty, station: m.station, prepMin: m.prepMin, holdMin: m.holdMin, mods: modsText(l), assignee: platingFor(s, l), status: m.available ? 'queued' : 'unavailable', plannedStart: 0, startedAt: null, readyAt: null }; });
      const base: KitchenTicket = existing && existing.status === 'submitted'
        ? { ...existing, version: existing.version + 1, items, submittedAt: now }
        : { id: 'KT-' + res.ref.replace('DEMO-', ''), idempotencyKey: res.id, reservationId: res.id, version: existing ? existing.version + 1 : 1, guests: res.guests, items, status: 'submitted', submittedAt: now, acceptedAt: null, startedAt: null, readyAt: null, restaurantDelayMin: 0, rejectReason: null, targetReady: 0, feasibility: 'on_track', projectedReady: 0, lastNotifiedEta: null, etaAtAcceptance: null };
      const eta = ticketEta(s, base, now);
      const p = planTicket(base.items, eta, now, cfgFor(s, res.restaurantId));
      const t = { ...base, items: p.items, targetReady: p.targetReady, projectedReady: p.projectedReady, feasibility: p.feasibility, lastNotifiedEta: eta };
      let n: State = { ...s, tickets: existing ? s.tickets.map((x) => (x.id === existing.id ? t : x)) : [...s.tickets, t] };
      n = pushAlert(n, { restaurantId: res.restaurantId, audience: 'restaurant', level: 'warn', text: `${t.id} ${existing ? `amended (v${t.version})` : 'received'} — order needs restaurant approval.` }, now);
      return n;
    });
  },

  /** After arrival: add items at the table. They are appended to the same ticket and fired now. */
  addAtTable(lines: CartLine[]) {
    setState((s) => {
      const t = activeTicket(s); const now = simNow(s); if (!t) return s;
      const add: TicketItem[] = lines.map((l) => { const m = itemOf(l.itemId)!; return { lineId: l.id, itemId: m.id, name: m.name + ' (table add-on)', qty: l.qty, station: m.station, prepMin: m.prepMin, holdMin: m.holdMin, mods: modsText(l), assignee: l.assignee, status: 'queued', plannedStart: now, startedAt: null, readyAt: null }; });
      let n = updTicket(reconcileSplit({ ...s, cart: [...s.cart, ...lines], split: { ...s.split, alloc: { ...s.split.alloc, ...pendingAlloc(lines) }, allocQty: { ...s.split.allocQty, ...Object.fromEntries(lines.map((l) => [l.id, l.qty])) } } }), t.id, (x) => ({ ...x, items: [...x.items, ...add], status: x.status === 'ready' ? 'preparing' : x.status }));
      n = pushAlert(n, { restaurantId: ridOf(n, t) ?? undefined, audience: 'restaurant', level: 'info', text: `${t.id}: ${add.length} table add-on item(s) — fire now.` }, now);
      return n;
    });
    tick();
  },

  replaceUnavailable(lineId: string, newItemId: string) {
    setState((s) => {
      const t = activeTicket(s); if (!t) return s; const m = itemOf(newItemId)!; const now = simNow(s);
      const old = s.cart.find((l) => l.id === lineId);
      const line: CartLine = { id: 'l' + now.toString(36), itemId: newItemId, qty: old?.qty ?? 1, choices: {}, note: '', assignee: old?.assignee ?? 'shared' };
      const it: TicketItem = { lineId: line.id, itemId: m.id, name: m.name + ' (swap)', qty: line.qty, station: m.station, prepMin: m.prepMin, holdMin: m.holdMin, mods: '', assignee: line.assignee, status: 'queued', plannedStart: now, startedAt: null, readyAt: null };
      let n: State = { ...s, cart: [...s.cart.filter((l) => l.id !== lineId), line] };
      n = updTicket(n, t.id, (x) => ({ ...x, items: [...x.items.filter((i) => i.lineId !== lineId), it] }));
      n = pushAlert(n, { restaurantId: ridOf(n, t) ?? undefined, audience: 'restaurant', level: 'info', text: `${t.id}: customer swapped an unavailable item for ${m.name}.` }, now);
      return n;
    });
    tick();
  },
  dropUnavailable(lineId: string) {
    setState((s) => { const t = activeTicket(s); if (!t) return s; return updTicket({ ...s, cart: s.cart.filter((l) => l.id !== lineId) }, t.id, (x) => ({ ...x, items: x.items.filter((i) => i.lineId !== lineId) })); });
  },

  // ---- restaurant actions (guarded) ----
  accept(id: string) {
    setState((s) => { const t = s.tickets.find((x) => x.id === id); if (!t || !canTicket(t.status, 'accepted')) return s; const now = simNow(s); const eta = ticketEta(s, t, now);
      let n = updTicket(s, id, (x) => ({ ...x, status: 'accepted', acceptedAt: now, etaAtAcceptance: eta, lastNotifiedEta: eta }));
      if (t.reservationId === s.activeResId) { const nt = n.tickets.find((x) => x.id === id)!; const start = Math.min(...nt.items.filter((i) => i.status === 'queued').map((i) => i.plannedStart));
        n = pushAlert(n, { audience: 'customer', level: 'info', text: `Your restaurant has confirmed your preorder. Kitchen plans to begin preparing your meal around ${fmtTime(isFinite(start) ? start : now)}.` }, now); }
      return n; });
    tick();
  },
  reject(id: string, reason: string) {
    setState((s) => { const t = s.tickets.find((x) => x.id === id); if (!t || !canTicket(t.status, 'rejected')) return s; const now = simNow(s);
      let n = updTicket(s, id, (x) => ({ ...x, status: 'rejected', rejectReason: reason }));
      if (t.reservationId === s.activeResId) n = pushAlert(n, { audience: 'customer', level: 'warn', text: `The restaurant couldn’t accept your preorder (${reason}). Your table is still booked — you can order at the table or edit and resubmit.` }, now);
      return n; });
  },
  startPrep(id: string) {
    setState((s) => { const t = s.tickets.find((x) => x.id === id); if (!t || !canTicket(t.status, 'preparing')) return s; const now = simNow(s);
      // Chef starts the ticket: fire items that are due now (or overdue). Later items fire at their planned time.
      let n = updTicket(s, id, (x) => ({ ...x, status: 'preparing', startedAt: now, items: x.items.map((i) => (i.status === 'queued' && i.plannedStart <= now + MIN ? { ...i, status: 'cooking', startedAt: now } : i)) }));
      if (t.reservationId === s.activeResId) n = pushAlert(n, { audience: 'customer', level: 'info', text: `Kitchen has started preparing your meal (${fmtTime(now)}).` }, now);
      return n; });
    tick();
  },
  fireItem(id: string, lineId: string) { setState((s) => { const t = s.tickets.find((x) => x.id === id); const it = t?.items.find((i) => i.lineId === lineId); if (!t || !it || !canFireItem(t, it)) return s; const now = simNow(s); return updTicket(s, id, (x) => ({ ...x, status: x.status === 'ready' ? 'preparing' : x.status, items: x.items.map((i) => (i.lineId === lineId ? { ...i, status: 'cooking', startedAt: now } : i)) })); }); },
  itemReady(id: string, lineId: string) { setState((s) => { const t = s.tickets.find((x) => x.id === id); const it = t?.items.find((i) => i.lineId === lineId); if (!t || !it || !canMarkItemReady(t, it)) return s; const now = simNow(s); return updTicket(s, id, (x) => ({ ...x, items: x.items.map((i) => (i.lineId === lineId ? { ...i, status: 'ready', readyAt: now } : i)) })); }); tick(); },
  orderReady(id: string) { setState((s) => { const t = s.tickets.find((x) => x.id === id); if (!t || !canTicket(t.status, 'ready') || !allActiveReady(t)) return s; const now = simNow(s); let n = updTicket(s, id, (x) => ({ ...x, status: 'ready', readyAt: now })); if (t.reservationId === s.activeResId) n = pushAlert(n, { audience: 'customer', level: 'info', text: 'Your preorder is ready. It will be served as soon as you’re seated.' }, now); return n; }); },
  served(id: string) { setState((s) => { const t = s.tickets.find((x) => x.id === id); if (!t || !canTicket(t.status, 'served')) return s; return updTicket(s, id, (x) => ({ ...x, status: 'served', items: x.items.map((i) => (i.status === 'ready' ? { ...i, status: 'served' } : i)) })); }); },
  editPrep(id: string, lineId: string, prepMin: number) { setState((s) => updTicket(s, id, (x) => ({ ...x, items: x.items.map((i) => (i.lineId === lineId && i.status !== 'ready' ? { ...i, prepMin: Math.max(1, prepMin) } : i)) }))); tick(); },
  unavailable(id: string, lineId: string) {
    setState((s) => { const t = s.tickets.find((x) => x.id === id); const it = t?.items.find((i) => i.lineId === lineId); if (!t || !it || !canFlagUnavailable(t, it)) return s; const now = simNow(s);
      let n = updTicket(s, id, (x) => ({ ...x, items: x.items.map((i) => (i.lineId === lineId ? { ...i, status: 'unavailable' } : i)) }));
      if (t.reservationId === s.activeResId) n = pushAlert(n, { id: `unav-${lineId}`, audience: 'customer', level: 'warn', text: `${it.name} is unavailable today. Swap it or remove it — nothing will be charged for it.` }, now);
      return n; });
    tick();
  },
  kitchenDelay(id: string, min: number) {
    setState((s) => { const t = s.tickets.find((x) => x.id === id); if (!t) return s; const now = simNow(s);
      let n = updTicket(s, id, (x) => ({ ...x, restaurantDelayMin: x.restaurantDelayMin + min, items: x.items.map((i) => (i.status === 'queued' || i.status === 'cooking' ? { ...i, prepMin: i.prepMin + min } : i)) }));
      if (t.reservationId === s.activeResId) n = pushAlert(n, { audience: 'customer', level: 'warn', text: `The kitchen is running about ${min} min behind. Your food may reach the table a little after you’re seated — the restaurant will update you.` }, now);
      return n; });
    tick();
  },
  ack(id: string) { setState((s) => ({ ...s, alerts: s.alerts.map((a) => (a.id === id ? { ...a, ack: true } : a)) })); },
  config(rid: string, patch: Partial<KitchenConfig>) { setState((s) => ({ ...s, configs: { ...s.configs, [rid]: { ...cfgFor(s, rid), ...patch } } })); tick(); },
  research(patch: Partial<Research>) { setState((s) => ({ ...s, research: { ...s.research, ...patch } })); },
};

if (typeof window !== 'undefined') (window as unknown as { __dineout: unknown }).__dineout = { getState, act, clock, tick };
