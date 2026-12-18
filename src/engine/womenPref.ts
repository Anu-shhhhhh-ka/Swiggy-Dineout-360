// Preferred by Women — a community-preference signal for discovery. NOT a safety rating.
//
// Model
// - Evidence is a list of venue-experience reviews. A review only counts towards this category if the
//   reviewer chose to contribute it (opt-in). Nobody has to declare gender to book or to use the filter,
//   and gender is never inferred from names, photos or behaviour.
// - The badge is awarded by a transparent rule (PROPOSED product rule, not a validated safety standard):
//     ≥ MIN_REVIEWS eligible reviews in the last RECENT_DAYS, mean comfort ≥ MIN_COMFORT,
//     and ≥ MIN_RECOMMEND share recommending the venue for an evening outing.
// - Insufficient evidence → no badge and an explicit "not enough feedback" state. No badge never means
//   a venue is unsafe.
// - In this prototype every venue's evidence is DEMO FEEDBACK generated from seeded parameters, plus any
//   reviews submitted on this device. Nothing here is a real customer review.

import { useSyncExternalStore } from 'react';

export const RULE = { MIN_REVIEWS: 12, MIN_COMFORT: 4.2, MIN_RECOMMEND: 0.75, RECENT_DAYS: 180 } as const;
const DAY = 86_400_000;

export interface VenueReview {
  id: string; rid: string; source: 'demo' | 'device';
  at: number;
  comfort: number; ambience: number; location: number; transport: number; // 1–5
  recommendEvening: boolean;
  womenCategory: boolean;   // reviewer opted in to count towards "Preferred by Women"
  text?: string;            // optional, moderated; shown without any identity
  reported?: boolean;       // hidden pending moderation
}

export interface WomenPref {
  rid: string;
  badge: boolean;
  eligible: number;          // eligible, recent, not-reported reviews in the category
  avgComfort: number | null; avgAmbience: number | null; avgLocation: number | null; avgTransport: number | null;
  overall: number | null;    // mean of the four categories
  recommendPct: number | null;
  confidence: 'none' | 'low' | 'medium' | 'high';
  demo: boolean;             // evidence is (at least partly) demo feedback
  reason: string;            // one-line, honest explanation
  recent: { id: string; text: string; when: string; demo: boolean }[];
}

// ---- demo evidence: deterministic, clearly labelled ----
// Per-venue seed: [number of opted-in reviews, mean comfort]. Chosen so the demo shows venues WITH the
// badge, venues with too few reviews (no badge), and venues with enough reviews but mixed comfort.
const SEED: Record<string, [number, number]> = {
  r1: [32, 4.5], r2: [9, 4.4], r3: [27, 4.6], r4: [21, 4.4], r5: [6, 4.3], r6: [18, 3.9],
};
const SNIPPETS = ['Staff were attentive and the seating felt relaxed.', 'Well lit outside, easy to get an auto back to campus.', 'Comfortable for a late dinner with friends.', 'Busy but friendly; we felt at ease.', 'Good place to wait for a cab afterwards.', 'Quiet corner seating, polite service.'];

function rng(seed: number) { let x = seed % 2147483647 || 7; return () => (x = (x * 48271) % 2147483647) / 2147483647; }
function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return Math.abs(h); }

/** Seed for venues added by the campus module: derived from their own demo parameter, still labelled demo. */
export function seedFor(rid: string, metaScore?: number): [number, number] {
  if (SEED[rid]) return SEED[rid];
  const r = rng(hash(rid))();
  const n = r < 0.3 ? Math.round(3 + r * 20) : Math.round(12 + r * 30); // ~30% of venues: too few reviews
  return [n, metaScore ?? 4 + r * 0.7];
}

const demoCache = new Map<string, VenueReview[]>();
export function demoReviews(rid: string, now: number, metaScore?: number): VenueReview[] {
  const key = rid + ':' + Math.floor(now / DAY);
  const hit = demoCache.get(key); if (hit) return hit;
  const [n, mean] = seedFor(rid, metaScore);
  const R = rng(hash(rid) + 11);
  const clamp = (v: number) => Math.max(1, Math.min(5, Math.round(v)));
  const out: VenueReview[] = Array.from({ length: n + Math.round(n * 0.6) }, (_, i) => {
    const c = clamp(mean + (R() - 0.5) * 1.6);
    return { id: `demo-${rid}-${i}`, rid, source: 'demo', at: now - Math.floor(R() * 240) * DAY,
      comfort: c, ambience: clamp(mean + (R() - 0.5) * 1.4), location: clamp(mean - 0.2 + (R() - 0.5) * 1.6), transport: clamp(mean - 0.3 + (R() - 0.5) * 1.8),
      recommendEvening: c >= 4 || R() > 0.7, womenCategory: i < n, text: R() > 0.6 ? SNIPPETS[Math.floor(R() * SNIPPETS.length)] : undefined };
  });
  demoCache.set(key, out); return out;
}

// ---- reviews submitted on this device (prototype stand-in for a moderated backend) ----
const DKEY = 'd360.venuefb.v1';
const reported = new Set<string>();
const listeners = new Set<() => void>();
let device: VenueReview[] = (() => { try { return JSON.parse(localStorage.getItem(DKEY) || '[]'); } catch { return []; } })();
let version = 0;
const save = () => { try { localStorage.setItem(DKEY, JSON.stringify(device)); } catch { /* ignore */ } version++; for (const l of listeners) l(); };
export function useFeedbackVersion() { return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => version); }

/** One review per booking (duplicate submissions are refused). Returns false if already submitted. */
export function submitReview(bookingId: string, r: Omit<VenueReview, 'id' | 'source'>): boolean {
  const id = 'dev-' + bookingId;
  if (device.some((x) => x.id === id)) return false;
  device = [...device, { ...r, id, source: 'device', text: r.text?.replace(/[\u0000-\u001f]/g, ' ').slice(0, 200) }];
  save(); return true;
}
export const hasReviewed = (bookingId: string) => device.some((x) => x.id === 'dev-' + bookingId);
/** Report a review for moderation: hidden from snippets and from the score until reviewed. */
export function reportReview(id: string) { reported.add(id); device = device.map((x) => (x.id === id ? { ...x, reported: true } : x)); version++; for (const l of listeners) l(); }

export function womenPref(rid: string, now: number, metaScore?: number): WomenPref {
  const all = [...demoReviews(rid, now, metaScore), ...device.filter((x) => x.rid === rid)].filter((x) => !x.reported && !reported.has(x.id));
  const el = all.filter((x) => x.womenCategory && now - x.at <= RULE.RECENT_DAYS * DAY);
  const avg = (k: 'comfort' | 'ambience' | 'location' | 'transport') => (el.length ? Math.round((el.reduce((a, x) => a + x[k], 0) / el.length) * 10) / 10 : null);
  const avgComfort = avg('comfort'), avgAmbience = avg('ambience'), avgLocation = avg('location'), avgTransport = avg('transport');
  const overall = el.length ? Math.round(((avgComfort! + avgAmbience! + avgLocation! + avgTransport!) / 4) * 10) / 10 : null;
  const recommendPct = el.length ? Math.round((el.filter((x) => x.recommendEvening).length / el.length) * 100) : null;
  const enough = el.length >= RULE.MIN_REVIEWS;
  const badge = enough && (avgComfort ?? 0) >= RULE.MIN_COMFORT && (recommendPct ?? 0) >= RULE.MIN_RECOMMEND * 100;
  const confidence = !el.length ? 'none' : el.length < RULE.MIN_REVIEWS ? 'low' : el.length < 30 ? 'medium' : 'high';
  const demo = el.some((x) => x.source === 'demo');
  const reason = !enough
    ? `Not enough feedback yet (${el.length} of ${RULE.MIN_REVIEWS} needed). This says nothing about the venue either way.`
    : badge ? `${avgComfort}/5 comfort from ${el.length} eligible reviews; ${recommendPct}% recommend it for an evening out.`
    : `${el.length} eligible reviews, but comfort (${avgComfort}/5) or recommendations (${recommendPct}%) are below the badge rule. This is not a judgement that the venue is unsafe.`;
  const fmtWhen = (t: number) => { const d = Math.round((now - t) / DAY); return d < 1 ? 'today' : d < 30 ? `${d} days ago` : `${Math.round(d / 30)} months ago`; };
  const recent = el.filter((x) => x.text).sort((a, b) => b.at - a.at).slice(0, 3).map((x) => ({ id: x.id, text: x.text!, when: fmtWhen(x.at), demo: x.source === 'demo' }));
  return { rid, badge, eligible: el.length, avgComfort, avgAmbience, avgLocation, avgTransport, overall, recommendPct, confidence, demo, reason, recent };
}

/** Simulated opening hours check that works across midnight (e.g. 18:00–02:00). */
export function openAtTime(h: { open: string; close: string; h24?: boolean } | undefined, hhmm: string): boolean {
  if (!h) return false;
  if (h.h24) return true;
  const t = (x: string) => { const [a, b] = x.split(':').map(Number); return a * 60 + b; };
  const o = t(h.open), c = t(h.close), m = t(hhmm);
  if (o === c) return true;
  return o < c ? m >= o && m < c : m >= o || m < c;
}
