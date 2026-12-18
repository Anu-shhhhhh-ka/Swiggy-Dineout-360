// ETA-synchronised kitchen scheduling engine.
// Principle: fire each dish so it finishes close to the customer's confirmed arrival, not when ordered.
// Pure functions only — the store calls these on every tick so customer and restaurant views agree.

import type { KitchenConfig, KitchenTicket, Station, TicketItem, TicketStatus } from '../types';

export const MIN = 60_000;

export const DEFAULT_CONFIG: KitchenConfig = {
  readyBufferMin: 5,
  notifyThresholdMin: 5,
  loadFactor: 0.25,
  stationCapacity: { oven: 3, stove: 3, grill: 2, cold: 2, bar: 2 },
  autoFire: true,
  simulateStaff: true,
};

/** Prep time adjusted for kitchen load: a fully loaded kitchen (1.0) adds up to 40%. */
export function effectivePrep(item: Pick<TicketItem, 'prepMin'>, cfg: KitchenConfig): number {
  return Math.ceil(item.prepMin * (1 + 0.4 * cfg.loadFactor));
}

const active = (i: TicketItem) => i.status !== 'unavailable' && i.status !== 'served';

export interface PlanResult {
  items: TicketItem[];
  targetReady: number;
  projectedReady: number;
  suggestedStart: number;
  feasibility: KitchenTicket['feasibility'];
}

/**
 * Backward-schedule queued items from targetReady, per station, respecting lane capacity.
 * Dishes that tolerate the least holding are placed in the slots that finish at the target; overflow
 * on a busy station is stacked earlier (sequential). Different stations run in parallel.
 * Items already cooking keep their real start (never restarted or paused). Items whose ideal
 * start is in the past are pulled to "now" and the ticket is flagged.
 */
export function planTicket(items: TicketItem[], eta: number, now: number, cfg: KitchenConfig): PlanResult {
  const targetReady = eta - cfg.readyBufferMin * MIN;
  const next = items.map((i) => ({ ...i }));
  const byStation = new Map<Station, TicketItem[]>();
  for (const it of next) {
    if (it.status !== 'queued') continue;
    const list = byStation.get(it.station) ?? [];
    list.push(it);
    byStation.set(it.station, list);
  }
  for (const [station, list] of byStation) {
    const lanes = Array.from({ length: Math.max(1, cfg.stationCapacity[station]) }, () => targetReady);
    // Least hold-tolerant dishes get the slot that finishes at the target; overflow stacks earlier.
    list.sort((a, b) => a.holdMin - b.holdMin || effectivePrep(b, cfg) - effectivePrep(a, cfg));
    for (const it of list) {
      let li = 0;
      for (let k = 1; k < lanes.length; k++) if (lanes[k] > lanes[li]) li = k; // lane that frees latest
      const start = lanes[li] - effectivePrep(it, cfg) * MIN;
      it.plannedStart = start;
      lanes[li] = start;
    }
  }
  let projectedReady = 0;
  let suggestedStart = Infinity;
  for (const it of next) {
    if (!active(it)) continue;
    let end: number;
    if (it.status === 'ready') end = it.readyAt ?? now;
    else if (it.status === 'cooking') end = Math.max(now, (it.startedAt ?? now) + it.prepMin * MIN);
    else {
      const start = Math.max(it.plannedStart, now);
      end = start + effectivePrep(it, cfg) * MIN;
      suggestedStart = Math.min(suggestedStart, it.plannedStart);
    }
    projectedReady = Math.max(projectedReady, end);
  }
  if (!isFinite(suggestedStart)) suggestedStart = now;
  let feasibility: PlanResult['feasibility'] = 'on_track';
  if (projectedReady > targetReady + 2 * MIN) feasibility = 'cannot_meet';
  else if (next.some((i) => i.status === 'queued') && suggestedStart - now < 3 * MIN) feasibility = 'tight';
  return { items: next, targetReady, projectedReady, suggestedStart, feasibility };
}

// ---- Valid state transitions (guarded; the UI disables what the guard rejects) ----

const TICKET_FLOW: Record<TicketStatus, TicketStatus[]> = {
  submitted: ['accepted', 'rejected', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['served'],
  served: [],
  rejected: [],
  cancelled: [],
};
export const canTicket = (from: TicketStatus, to: TicketStatus) => TICKET_FLOW[from].includes(to);

export function canMarkItemReady(t: KitchenTicket, it: TicketItem) {
  return t.status === 'preparing' && it.status === 'cooking';
}
export function canFireItem(t: KitchenTicket, it: TicketItem) {
  return (t.status === 'preparing' || t.status === 'ready') && it.status === 'queued';
}
export function canFlagUnavailable(t: KitchenTicket, it: TicketItem) {
  return ['submitted', 'accepted', 'preparing'].includes(t.status) && it.status === 'queued';
}
export function allActiveReady(t: KitchenTicket) {
  const a = t.items.filter(active);
  return a.length > 0 && a.every((i) => i.status === 'ready');
}

export function fmtTime(ms: number) {
  const d = new Date(ms);
  let h = d.getHours();
  const m = d.getMinutes().toString().padStart(2, '0');
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ap}`;
}
export const minsBetween = (a: number, b: number) => Math.round((b - a) / MIN);

export interface DishWindow { lineId: string; name: string; qty: number; station: Station; status: TicketItem['status']; start: number; end: number }
export interface PlanSnapshot { eta: number; prepStart: number; targetReady: number; dishes: DishWindow[] }

/** Where each dish sits on the timeline right now (planned, cooking or done). Used for before/after views. */
export function snapshot(t: KitchenTicket, eta: number, now: number, cfg: KitchenConfig): PlanSnapshot {
  const dishes = t.items.filter((i) => i.status !== 'unavailable').map((i) => {
    const start = i.startedAt ?? Math.max(i.plannedStart, now);
    const end = i.readyAt ?? start + (i.status === 'queued' ? effectivePrep(i, cfg) : i.prepMin) * MIN;
    return { lineId: i.lineId, name: i.name, qty: i.qty, station: i.station, status: i.status, start, end };
  });
  const queued = t.items.filter((i) => i.status === 'queued').map((i) => i.plannedStart);
  const started = t.items.filter((i) => i.startedAt).map((i) => i.startedAt!);
  const prepStart = queued.length && !started.length ? Math.min(...queued) : Math.min(...started, ...queued);
  return { eta, prepStart, targetReady: t.targetReady, dishes };
}
