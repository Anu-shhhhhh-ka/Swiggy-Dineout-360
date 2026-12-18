// Consent-gated product analytics for the public student test.
// - Nothing is sent before the visitor explicitly grants research consent.
// - Only the event name and a small whitelist of non-sensitive metadata are sent: no names, phone numbers,
//   location, chat text or free-text inputs (feedback text goes only through submitFeedback, by choice).
// - Events go to a Supabase Postgres function (ingest_events) that validates and rate-limits them; the
//   browser holds only the public anon key, which cannot read any research table.
// - Team/admin/dev traffic is flagged `internal` and excluded from research metrics.

export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
export const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
export const researchConfigured = !!(SUPABASE_URL && SUPABASE_ANON_KEY);
export const APP_VERSION = '4.0.0';

export type EventName =
  | 'prototype_opened' | 'research_consent_granted' | 'test_started' | 'test_abandoned'
  | 'ai_assistant_opened' | 'ai_query_submitted' | 'restaurant_recommended' | 'restaurant_selected'
  | 'group_created' | 'group_vote_submitted' | 'budget_guard_viewed' | 'budget_warning_shown'
  | 'reservation_started' | 'demo_reservation_confirmed' | 'ride_comparison_viewed' | 'ride_option_selected'
  | 'menu_opened' | 'menu_item_added' | 'preorder_submitted' | 'restaurant_preorder_accepted'
  | 'eta_delay_simulated' | 'kitchen_schedule_updated' | 'journey_completed' | 'feedback_submitted' | 'app_error'
  // v4 — Split Smart, organiser mode, private budgets. Props never include money values, budgets or names.
  | 'organiser_mode_selected' | 'collaborative_mode_selected' | 'guest_added' | 'dish_allocation_changed'
  | 'split_mode_selected' | 'bill_split_viewed' | 'private_budget_guard_enabled' | 'budget_warning_displayed' | 'payment_summary_shared';

export type Cohort = 'ug_1_2' | 'ug_3_plus' | 'pg' | 'phd' | 'other';
export type StepKey = 'discover' | 'book' | 'travel' | 'preorder';
export interface Attempt { id: string; mode: 'challenge' | 'explore'; startedAt: number; steps: Record<StepKey, number | null>; completedAt: number | null; endedAt: number | null }
interface Profile { visitorId: string; consent: 'granted' | 'declined' | null; cohort: Cohort | null; presurveyDone: boolean; internal: boolean; onboarded: boolean }

const PKEY = 'd360.research.profile.v1';
const SKEY = 'd360.research.session.v1';
const QKEY = 'd360.research.queue.v1';
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16); }));
const read = <T,>(k: string, store: Storage): T | null => { try { const v = store.getItem(k); return v ? JSON.parse(v) as T : null; } catch { return null; } };
const write = (k: string, v: unknown, store: Storage) => { try { store.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };

let profile: Profile = read<Profile>(PKEY, localStorage) ?? { visitorId: uuid(), consent: null, cohort: null, presurveyDone: false, internal: false, onboarded: false };
// Team members open the public link with ?team=1 once; developer builds are always internal.
if (typeof location !== 'undefined' && /[?&]team=1\b/.test(location.search)) profile.internal = true;
if (import.meta.env.DEV) profile.internal = true;
write(PKEY, profile, localStorage);

interface Session { id: string; startedAt: number; lastActive: number; attempt: Attempt | null; sent: string[] }
function loadSession(): Session {
  const s = read<Session>(SKEY, localStorage);
  if (s && Date.now() - s.lastActive < 30 * 60_000) return s;      // a session ends after 30 min of inactivity
  return { id: uuid(), startedAt: Date.now(), lastActive: Date.now(), attempt: null, sent: [] };
}
let session = loadSession();
const saveSession = () => { session.lastActive = Date.now(); write(SKEY, session, localStorage); };
saveSession();

let enabled = false;       // only the public student app turns tracking on
let screen = 'onboarding';
const listeners = new Set<() => void>();
let version = 0;
const emit = () => { version++; listeners.forEach((l) => l()); };
export const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export const getVersion = () => version;

export const getProfile = () => profile;
export const getSession = () => session;
export const getAttempt = () => session.attempt;
export const setScreen = (s: string) => { screen = s; };
export function enableTracking(on: boolean) { enabled = on; }

export function updateProfile(patch: Partial<Profile>) { profile = { ...profile, ...patch }; write(PKEY, profile, localStorage); emit(); }

const device = () => (window.innerWidth < 700 ? 'mobile' : window.innerWidth < 1100 ? 'tablet' : 'desktop');

interface Wire { event_id: string; session_id: string; visitor_id: string; attempt_id: string | null; event_name: EventName; screen: string; restaurant_id: string | null; scenario: string | null; props: Record<string, string | number | boolean>; client_ts: string; internal: boolean; cohort: Cohort | null; device: string; app_version: string }
let queue: Wire[] = read<Wire[]>(QKEY, localStorage) ?? [];
let timer: number | undefined; let backoff = 2000; let flushing = false;
export let lastSendError: string | null = null;

const ONCE: EventName[] = ['prototype_opened', 'research_consent_granted', 'test_started', 'journey_completed', 'test_abandoned', 'feedback_submitted'];

/** Defence in depth: never send money, budget or identity fields (the database rejects them too). */
const MONEY_KEYS = /^(budget|limit|target|amount|estimate|gap|total|paid|owed|upi|phone|email|name)$/i;

export function track(name: EventName, o: { restaurantId?: string | null; props?: Record<string, string | number | boolean>; onceKey?: string } = {}) {
  if (!enabled) return;
  if (profile.consent !== 'granted') { progressFrom(name, o.restaurantId); return; } // local progress only, nothing sent
  const att = session.attempt;
  // Client-side dedupe for milestones and explicitly keyed events (server dedupes too).
  const key = o.onceKey ?? (ONCE.includes(name) ? `${name}:${att?.id ?? ''}` : null);
  if (key) { if (session.sent.includes(key)) return; session.sent.push(key); saveSession(); }
  const w: Wire = {
    event_id: uuid(), session_id: session.id, visitor_id: profile.visitorId, attempt_id: att && !att.endedAt ? att.id : null,
    event_name: name, screen, restaurant_id: o.restaurantId ?? null, scenario: att && !att.endedAt ? att.mode : 'explore',
    props: Object.fromEntries(Object.entries(o.props ?? {}).filter(([k]) => !MONEY_KEYS.test(k))), client_ts: new Date().toISOString(), internal: profile.internal, cohort: profile.cohort, device: device(), app_version: APP_VERSION,
  };
  queue.push(w); if (queue.length > 300) queue = queue.slice(-300);
  write(QKEY, queue, localStorage);
  saveSession();
  progressFrom(name, o.restaurantId);
  const urgent = ['test_started', 'demo_reservation_confirmed', 'preorder_submitted', 'journey_completed', 'research_consent_granted', 'test_abandoned'].includes(name);
  schedule(urgent ? 300 : 2500);
}

function schedule(ms: number) { if (timer) clearTimeout(timer); timer = window.setTimeout(flush, ms); }

async function rpc(fn: string, body: unknown, keepalive = false) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST', keepalive,
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return r.json();
}

export async function flush(keepalive = false) {
  if (flushing || !queue.length) return;
  if (!researchConfigured) { lastSendError = 'Research backend not configured — events kept locally only.'; emit(); return; }
  flushing = true;
  const batch = queue.slice(0, 50);
  try {
    await rpc('ingest_events', { p_events: batch }, keepalive);
    queue = queue.slice(batch.length); write(QKEY, queue, localStorage); backoff = 2000; lastSendError = null;
    if (queue.length) schedule(200);
  } catch (e) {
    lastSendError = String((e as Error).message || e);
    if (/\b(400|22023)\b/.test(lastSendError)) { queue = queue.slice(batch.length); write(QKEY, queue, localStorage); } // invalid batch: drop, don't loop
    backoff = Math.min(backoff * 2, 60000); schedule(backoff);
  } finally { flushing = false; emit(); }
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { void flush(true); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flush(true); });
}

// ---------------- task attempts ----------------
export const STEPS: { key: StepKey; label: string; hint: string }[] = [
  { key: 'discover', label: 'Find a restaurant', hint: 'Ask Swiggy AI or browse, then open a restaurant' },
  { key: 'book', label: 'Make a demo reservation', hint: 'Pick a time and confirm' },
  { key: 'travel', label: 'Compare travel options', hint: 'Choose how you’d get there' },
  { key: 'preorder', label: 'Try preordering food', hint: 'Add dishes and send the preorder' },
];
const STEP_EVENT: Partial<Record<EventName, StepKey>> = { restaurant_selected: 'discover', demo_reservation_confirmed: 'book', ride_option_selected: 'travel', preorder_submitted: 'preorder' };

export function startAttempt(mode: 'challenge' | 'explore') {
  if (session.attempt && !session.attempt.endedAt && session.attempt.mode === mode) return session.attempt;
  session.attempt = { id: uuid(), mode, startedAt: Date.now(), steps: { discover: null, book: null, travel: null, preorder: null }, completedAt: null, endedAt: null };
  saveSession(); emit();
  if (mode === 'challenge') track('test_started');
  return session.attempt;
}
export function endAttempt(reason: 'abandoned' | 'finished') {
  const a = session.attempt; if (!a || a.endedAt) return;
  if (reason === 'abandoned' && !a.completedAt && a.mode === 'challenge') track('test_abandoned', { props: { steps_done: Object.values(a.steps).filter(Boolean).length } });
  a.endedAt = Date.now(); saveSession(); emit();
}
function progressFrom(name: EventName, restaurantId?: string | null) {
  const a = session.attempt; const step = STEP_EVENT[name];
  if (!a || a.endedAt || !step) return;
  if (!a.steps[step]) { a.steps[step] = Date.now(); saveSession(); emit(); }
  void restaurantId;
  if (a.mode === 'challenge' && !a.completedAt && STEPS.every((s) => a.steps[s.key])) {
    a.completedAt = Date.now(); saveSession();
    track('journey_completed', { props: { seconds: Math.round((a.completedAt - a.startedAt) / 1000) } });
    emit();
  }
}

// ---------------- surveys ----------------
export async function submitPresurvey(inconvenience: string, otherText: string) {
  if (profile.consent !== 'granted') return;
  updateProfile({ presurveyDone: true });
  if (!researchConfigured) return;
  await rpc('submit_presurvey', { p: { session_id: session.id, visitor_id: profile.visitorId, inconvenience, other_text: otherText || null, cohort: profile.cohort, internal: profile.internal } });
}
export interface FeedbackAnswers { usefulness: number | null; future_use: string | null; valued_feature: string | null; biggest_problem: string | null; problem_other: string; improve: string }
export async function submitFeedback(a: FeedbackAnswers) {
  if (!researchConfigured) throw new Error('Research backend not configured');
  await flush();
  await rpc('submit_feedback', { p: { session_id: session.id, visitor_id: profile.visitorId, attempt_id: session.attempt?.id ?? null, ...a, problem_other: a.problem_other || null, improve: a.improve || null, internal: profile.internal } });
  track('feedback_submitted', { props: { answered: [a.usefulness, a.future_use, a.valued_feature, a.biggest_problem].filter((x) => x !== null).length } });
}

export function reportError(err: unknown) {
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  track('app_error', { props: { error: msg.replace(/[^\w .:,'()-]/g, '').slice(0, 110) } });
}

import { useEffect } from 'react';
/** Fire an event once when a screen/component mounts (per dedupe key, if given). */
export function useTrackMount(name: EventName, o: Parameters<typeof track>[1] = {}, deps: unknown[] = []) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { track(name, o); }, deps);
}
