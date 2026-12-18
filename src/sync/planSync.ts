// Real Plan Together: the organiser's plan is mirrored to Supabase (migration 0003) so friends can open
// an invite link on their own phones. The organiser's phone is the source of truth for everything except
// what friends own (their vote, diet, arrival, joining, and dish proposals), which the database applies
// through narrow member operations and the organiser's phone merges back in.
//
// Never shared: personal budgets (privacy/vault.ts stays on each phone), research data, payment details.

import { useSyncExternalStore } from 'react';
import { SUPABASE_ANON_KEY, SUPABASE_URL, researchConfigured } from '../research/track';
import { activeRes, activeTicket, getState, setState, type State } from '../store';
import type { CartLine, Participant } from '../types';

export const liveAvailable = researchConfigured;
const KEY = 'd360.plan.v1';

export interface PlanLink { code: string; role: 'organiser' | 'member'; key: string; pid: string; version: number; invite?: string }
export interface SharedPlan {
  v: 1;
  group: State['group']; draft: State['draft']; cart: CartLine[]; split: State['split'];
  reservation: { id: string; ref: string; restaurantId: string; date: string; time: string; guests: number; status: string; offerLabel: string | null } | null;
  journey: { rideLabel: string; totalFare: number; plannedDeparture: number; status: string; delayMin: number; pickupMin: number; travelMin: number; startedAt: number | null; arrivedAt: number | null } | null;
  ticket: { status: string; items: { name: string; qty: number; status: string }[] } | null;
  serviceCharge: boolean;
}

export class RpcError extends Error { status: number; code?: string; constructor(msg: string, status: number, code?: string) { super(msg); this.status = status; this.code = code; } }
export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` }, body: JSON.stringify(args) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new RpcError(body?.message || `HTTP ${r.status}`, r.status, body?.code);
  return body as T;
}

export function sharedSlice(s: State): SharedPlan {
  const res = activeRes(s); const t = activeTicket(s); const j = s.journey;
  return {
    v: 1, group: s.group, draft: s.draft, cart: s.cart, split: s.split, serviceCharge: s.serviceCharge,
    reservation: res ? { id: res.id, ref: res.ref, restaurantId: res.restaurantId, date: res.date, time: res.time, guests: res.guests, status: res.status, offerLabel: res.offerLabel } : null,
    journey: j ? { rideLabel: j.rideLabel, totalFare: j.totalFare, plannedDeparture: j.plannedDeparture, status: j.status, delayMin: j.delayMin, pickupMin: j.pickupMin, travelMin: j.travelMin, startedAt: j.startedAt, arrivedAt: j.arrivedAt } : null,
    ticket: t ? { status: t.status, items: t.items.map((i) => ({ name: i.name, qty: i.qty, status: i.status })) } : null,
  };
}

// ---------- link storage + status ----------
type Status = { link: PlanLink | null; state: 'off' | 'syncing' | 'synced' | 'error'; lastSync: number | null; error: string | null };
let status: Status = { link: readLink(), state: readLink() ? 'synced' : 'off', lastSync: null, error: null };
const listeners = new Set<() => void>();
function emit(p: Partial<Status>) { status = { ...status, ...p }; for (const l of listeners) l(); }
export function useSync() { return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => status); }
function readLink(): PlanLink | null { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.role === 'organiser' ? v : null; } catch { return null; } }
function saveLink(l: PlanLink | null) { try { if (l) localStorage.setItem(KEY, JSON.stringify(l)); else localStorage.removeItem(KEY); } catch { /* ignore */ } emit({ link: l }); }

export function inviteUrl(code: string) {
  const base = location.href.split('#')[0].replace(/\/(join\/[A-Z0-9]+|test|research-admin|partner.*)$/, '/');
  return `${base}#/join/${code}`;
}

// ---------- organiser: create, push, merge ----------
let lastSent = '';
let declined = new Set<string>();

export async function startSharing(): Promise<PlanLink> {
  if (status.link) return status.link;
  emit({ state: 'syncing', error: null });
  const slice = sharedSlice(getState());
  const out = await rpc<{ code: string; organiser_key: string; version: number }>('plan_create', { p_state: slice });
  const link: PlanLink = { code: out.code, role: 'organiser', key: out.organiser_key, pid: getState().group?.participants.find((p) => p.isOrganiser)?.id ?? 'p1', version: out.version, invite: getState().group?.inviteCode };
  lastSent = JSON.stringify(slice);
  saveLink(link); emit({ state: 'synced', lastSync: Date.now() });
  ensureLoop();
  return link;
}
export function stopSharing() { saveLink(null); emit({ state: 'off' }); lastSent = ''; }
export function declineProposal(lineId: string) { declined.add(lineId); }

/** Merge what friends own from the remote plan into the organiser's local plan. */
export function mergeMemberFields(local: State, remote: SharedPlan): State {
  if (!local.group || !remote.group) return local;
  const lp = local.group.participants; const rp = remote.group.participants;
  const byId = new Map(rp.map((p) => [p.id, p]));
  const merged: Participant[] = lp.map((p) => {
    const r = byId.get(p.id); if (!r || p.isOrganiser) return p;
    return { ...p, vote: r.vote, diet: r.diet, arrival: r.arrival, joined: r.joined || p.joined, ...(p.placeholder && r.name && !r.placeholder ? { name: r.name, placeholder: false } : {}) };
  });
  // Friends who added themselves ("I'm not on the list")
  for (const r of rp) if (!lp.some((p) => p.id === r.id) && r.joined && !r.isOrganiser) merged.push(r);
  // Proposals: add new ones, drop withdrawn ones, keep the organiser's approvals/edits
  const remoteProps = remote.cart.filter((l) => l.proposedBy && !l.approved);
  let cart = local.cart.filter((l) => !(l.proposedBy && !l.approved && !remoteProps.some((x) => x.id === l.id) && remote.cart.every((x) => x.id !== l.id)));
  const alloc = { ...local.split.alloc }; const allocQty = { ...local.split.allocQty };
  for (const l of remoteProps) if (!cart.some((x) => x.id === l.id) && !declined.has(l.id)) {
    cart = [...cart, l];
    if (remote.split?.alloc?.[l.id]) { alloc[l.id] = remote.split.alloc[l.id]; allocQty[l.id] = remote.split.allocQty?.[l.id] ?? l.qty; }
  }
  return { ...local, group: { ...local.group, participants: merged }, draft: { ...local.draft, guests: merged.length }, cart, split: { ...local.split, alloc, allocQty } };
}

async function push() {
  const link = status.link; if (!link) return;
  if (link.invite && getState().group?.inviteCode !== link.invite) { stopSharing(); return; } // demo was reset: stop mirroring
  const slice = sharedSlice(getState()); const js = JSON.stringify(slice);
  if (js === lastSent) return;
  emit({ state: 'syncing' });
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await rpc<{ ok: boolean; version: number; conflict?: boolean; state?: SharedPlan }>('plan_update', { p_code: link.code, p_key: link.key, p_state: sharedSlice(getState()), p_base_version: status.link!.version });
    if (r.ok) { lastSent = JSON.stringify(sharedSlice(getState())); saveLink({ ...status.link!, version: r.version }); emit({ state: 'synced', lastSync: Date.now(), error: null }); return; }
    if (r.conflict && r.state) { setState((s) => mergeMemberFields(s, r.state!)); saveLink({ ...status.link!, version: r.version }); }
  }
}

async function pull() {
  const link = status.link; if (!link) return;
  if (link.invite && getState().group?.inviteCode !== link.invite) { stopSharing(); return; }
  const v = await rpc<number>('plan_version', { p_code: link.code });
  if (v <= link.version) { emit({ lastSync: Date.now(), state: 'synced' }); return; }
  const r = await rpc<{ version: number; state: SharedPlan }>('plan_get', { p_code: link.code });
  setState((s) => mergeMemberFields(s, r.state));
  saveLink({ ...status.link!, version: r.version });
  emit({ lastSync: Date.now(), state: 'synced' });
}

let timer: ReturnType<typeof setInterval> | null = null;
let busy = false;
function ensureLoop() {
  if (timer || typeof window === 'undefined') return;
  timer = setInterval(async () => {
    if (!status.link || busy || document.visibilityState === 'hidden') return;
    busy = true;
    try { await pull(); await push(); }
    catch (e) { const err = e as RpcError; emit({ state: 'error', error: err.status === 404 ? 'This plan has expired.' : err.message }); if (err.status === 404) stopSharing(); }
    finally { busy = false; }
  }, 2500);
}
if (typeof window !== 'undefined' && status.link) ensureLoop();

// ---------- friend (member) side ----------
const mkey = (code: string) => `d360.member.${code}`;
export function memberOf(code: string): { pid: string; key: string } | null { try { return JSON.parse(localStorage.getItem(mkey(code)) || 'null'); } catch { return null; } }
export async function joinPlan(code: string, pid: string | null, name: string | null) {
  const r = await rpc<{ participant_id: string; member_key: string }>('plan_join', { p_code: code, p_participant: pid, p_name: name });
  const m = { pid: r.participant_id, key: r.member_key };
  try { localStorage.setItem(mkey(code), JSON.stringify(m)); } catch { /* ignore */ }
  return m;
}
export function memberOp(code: string, m: { pid: string; key: string }, op: Record<string, unknown>) {
  return rpc<{ ok: boolean; version: number }>('plan_member_op', { p_code: code, p_participant: m.pid, p_key: m.key, p_op: op });
}
export function fetchPlan(code: string) { return rpc<{ code: string; version: number; state: SharedPlan; claimed: string[] }>('plan_get', { p_code: code }); }
export function fetchVersion(code: string) { return rpc<number>('plan_version', { p_code: code }); }
