// Live LLM adapter. The browser NEVER holds an API key: it calls a same-origin endpoint (server/index.mjs
// locally, api/concierge.mjs on Vercel) that holds the provider keys (Groq / Gemini free tiers, etc.). If the endpoint is missing (static HTML, offline),
// the app uses the deterministic planner and says so on every message.

import type { Intent } from '../types';
import { RESTAURANTS } from '../data/seed';

export interface LlmTurn {
  reply: string;
  intentPatch?: Partial<Intent>;
  restaurantIds?: string[];
  provider?: string; model?: string;
  action?: { type: 'none' | 'propose_booking' | 'propose_time_change' | 'open_group' | 'set_travel'; restaurantId?: string; time?: string; rideId?: string };
}
export interface Health { llm: boolean; mcp: boolean; model?: string; provider?: string; fallbacks?: string[] }

let health: Health | null | undefined;
export async function getHealth(): Promise<Health | null> {
  if (health !== undefined) return health ?? null;
  if (location.protocol === 'file:') return (health = null);
  try {
    const ctl = new AbortController(); const id = setTimeout(() => ctl.abort(), 1500);
    const r = await fetch('/api/health', { signal: ctl.signal }); clearTimeout(id);
    health = r.ok ? await r.json() : null;
  } catch { health = null; }
  return health ?? null;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const IDS = new Set(RESTAURANTS.map((r) => r.id));

/** Validate model output against the schema and our data. Anything unknown is dropped, not trusted. */
export function validate(raw: unknown): LlmTurn | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.reply !== 'string' || !o.reply.trim()) return null;
  const out: LlmTurn = { reply: o.reply.slice(0, 700) };
  if (typeof o._provider === 'string') out.provider = o._provider.slice(0, 20);
  if (typeof o._model === 'string') out.model = o._model.slice(0, 60);
  if (Array.isArray(o.restaurantIds)) out.restaurantIds = (o.restaurantIds as unknown[]).filter((x): x is string => typeof x === 'string' && IDS.has(x)).slice(0, 3);
  if (o.intentPatch && typeof o.intentPatch === 'object') {
    const p = o.intentPatch as Record<string, unknown>; const ip: Partial<Intent> = {};
    if (typeof p.party === 'number' && p.party > 0 && p.party <= 12) ip.party = Math.round(p.party);
    if (typeof p.budget === 'number' && p.budget >= 100) ip.budget = Math.round(p.budget);
    if (typeof p.tightestBudget === 'number' && p.tightestBudget >= 100) ip.tightestBudget = Math.round(p.tightestBudget);
    if (typeof p.cuisine === 'string') ip.cuisine = p.cuisine.toLowerCase().slice(0, 30);
    if (typeof p.time === 'string' && HHMM.test(p.time)) ip.time = p.time;
    if (p.diet === 'veg' || p.diet === 'jain' || p.diet === 'vegan' || p.diet === 'any') ip.diet = p.diet;
    if (typeof p.womenPref === 'boolean') ip.womenPref = p.womenPref;
    if (typeof p.openAt === 'string' && HHMM.test(p.openAt)) ip.openAt = p.openAt;
    out.intentPatch = ip;
  }
  if (o.action && typeof o.action === 'object') {
    const a = o.action as Record<string, unknown>;
    const type = a.type as NonNullable<LlmTurn['action']>['type'];
    if (['none', 'propose_booking', 'propose_time_change', 'open_group', 'set_travel'].includes(type)) {
      out.action = { type };
      if (typeof a.restaurantId === 'string' && IDS.has(a.restaurantId)) out.action.restaurantId = a.restaurantId;
      if (typeof a.time === 'string' && HHMM.test(a.time)) out.action.time = a.time;
      if (typeof a.rideId === 'string' && /^[a-z-]{3,20}$/.test(a.rideId)) out.action.rideId = a.rideId;
      if (type === 'propose_booking' && !out.action.restaurantId) out.action = { type: 'none' };
      if (type === 'propose_time_change' && !out.action.time) out.action = { type: 'none' };
    }
  }
  return out;
}

export async function askLLM(messages: { role: 'user' | 'assistant'; text: string }[], context: unknown): Promise<LlmTurn> {
  const ctl = new AbortController(); const id = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch('/api/concierge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: messages.slice(-12), context }), signal: ctl.signal });
    if (!r.ok) throw new Error(`concierge ${r.status}`);
    const v = validate(await r.json());
    if (!v) throw new Error('invalid model output');
    return v;
  } finally { clearTimeout(id); }
}
