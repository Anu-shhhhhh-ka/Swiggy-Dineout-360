// Deterministic demo concierge. Parses natural-language requests into a structured Intent, keeps
// context across turns, and ranks restaurants with a transparent score. A live LLM can replace
// `parse` via the same Intent/action interface (see adapters/llm.ts); transactional actions stay
// behind explicit user taps in the UI either way.

import type { Diet, Intent, Restaurant } from '../types';
import { RESTAURANTS } from '../data/seed';
import { estimatePerPerson } from './pricing';
import { openAtTime, womenPref } from './womenPref';

type CpMeta = { h?: { open: string; close: string; h24?: boolean }; women?: number };
const cpOf = (r: Restaurant): CpMeta => (r as unknown as { cp?: CpMeta }).cp ?? {};
const hh12 = (x: string) => { const [h, m] = x.split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h >= 12 ? 'PM' : 'AM'}`; };

export const EMPTY_INTENT: Intent = { party: null, cuisine: null, budget: null, area: null, time: null, diet: null, occasion: null, tightestBudget: null, sort: 'match' };

const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, couple: 2 };
const CUISINES = ['italian', 'pizza', 'pasta', 'cafe', 'café', 'north indian', 'indian', 'continental', 'healthy', 'mughlai', 'biryani', 'chinese'];

function parseTime(t: string): string | null {
  const m = t.match(/(?:by|at|for|around|reach(?: by)?|before)?\s*(\d{1,2})(?::|\.)?(\d{2})?\s*(pm|am|p\.m\.)?/i);
  const all = [...t.matchAll(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(pm|am)\b/gi)];
  const hit = all[0] ?? (/(\d{1,2})[:.](\d{2})/.exec(t) as RegExpExecArray | null);
  if (!hit && !m) return null;
  if (!hit) return null;
  let h = Number(hit[1]); const mm = hit[2] ? Number(hit[2]) : 0; const ap = (hit[3] || '').toLowerCase();
  if (ap.startsWith('p') && h < 12) h += 12;
  if (!ap && h < 12 && h >= 5) h += 12; // "8:15" in a dinner context
  if (h > 23 || mm > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export type Kind = 'search' | 'cheaper' | 'veg_check' | 'veg_list' | 'walk_compare' | 'fits_everyone' | 'cheapest_all_in' | 'time_change' | 'book' | 'group' | 'unknown';
export interface ParseResult { intent: Intent; kind: Kind; }

export function parse(text: string, prev: Intent): ParseResult {
  const t = text.toLowerCase();
  const i: Intent = { ...prev };
  let kind: ParseResult['kind'] = 'search';

  const party = t.match(/\b(\d{1,2})\s*(?:of us|people|students|friends|guests|pax|persons)\b/) || t.match(/\bwe are\s+(\d{1,2})\b/) || t.match(/\bfor\s+(\d{1,2})\b(?!\s*(?:pm|am|:))/);
  const word = t.match(/\b(one|two|three|four|five|six|seven|eight|couple)\b(?:\s+of us|\s+(?:iit|people|students|friends|guests))?/);
  if (party) i.party = Number(party[1]);
  else if (word && /(we are|for|of us|students|friends|people|guests|dinner for|birthday)/.test(t)) i.party = NUM[word[1]];

  // "one friend has only ₹450 including travel" → an ALL-IN constraint for the tightest member, not a food budget.
  const tight = t.match(/(?:only|just|max(?:imum)?|budget of|has)\s*(?:₹|rs\.?|inr)?\s*(\d{3,4})[^.?!]*?(?:includ|incl\b|with (?:travel|cab|transport)|all[- ]in|total)/);
  if (tight) i.tightestBudget = Number(tight[1]);
  const budget = !tight && t.match(/(?:₹|rs\.?|inr|under|budget|below|max)\s*(\d{3,4})/);
  if (budget) i.budget = Number(budget[1]);
  if (/\b(nice|good|best|great|fancy|special)\b/.test(t) && !/cheap/.test(t)) i.sort = 'rating';

  for (const c of CUISINES) if (t.includes(c)) { i.cuisine = c === 'café' ? 'cafe' : c === 'pizza' || c === 'pasta' ? 'italian' : c; break; }
  if (/powai|hiranandani|iit|campus|galleria/.test(t)) i.area = 'Powai';

  // Late-night discovery: "after midnight", "after 11 PM", "late-night", "open till 2 AM".
  const after = t.match(/after\s+(midnight|(\d{1,2})(?:[:.](\d{2}))?\s*(pm|am)?)/);
  if (after) {
    if (after[1] === 'midnight') i.openAt = '00:15';
    else { let h = Number(after[2]); const mm = Number(after[3] ?? 0); const ap = after[4]; if (ap === 'pm' && h < 12) h += 12; if (!ap && h >= 9 && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; const tot = (h * 60 + mm + 15) % 1440; i.openAt = `${String(Math.floor(tot / 60)).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`; }
  } else if (/late[- ]?night|open late|till late|past midnight/.test(t)) i.openAt = i.openAt ?? '23:30';
  if (/preferred by women|women[- ]preferred|(reviews?|ratings?|feedback) (from|by) women|good (for|with) women|women (like|prefer|recommend)|\bwomen\b/.test(t)) i.womenPref = true;
  if (/(convenient|easy|easier) (transport|ride|cab|travel|to get back)|transport (back|afterwards)/.test(t)) i.transportEase = true;

  const time = after ? null : parseTime(t);
  if (time) i.time = time;

  if (/\bjain\b/.test(t)) i.diet = 'jain';
  else if (/\bvegan\b/.test(t)) i.diet = 'vegan';
  else if (/\b(pure veg|vegetarian|veg only)\b/.test(t)) i.diet = 'veg';

  if (/birthday/.test(t)) i.occasion = 'birthday';
  else if (/farewell/.test(t)) i.occasion = 'farewell';
  else if (/date/.test(t)) i.occasion = 'date';
  else if (/before .*event|quick/.test(t)) i.occasion = 'quick';

  if (/(fits?|within|works for)\b.*\b(every(one|body)|all of us|everyone'?s|our) ?(budget)?|everyone'?s budget/.test(t)) kind = 'fits_everyone';
  else if (/\bwalk(ing)?\b/.test(t)) kind = 'walk_compare';
  else if (/(veg(etarian)?[- ]friendly|show .*veg|veg(etarian)? (places|options|restaurants))/.test(t)) { kind = 'veg_list'; i.diet = 'veg'; i.vegFriendly = true; }
  else if (/(move|shift|change|reschedule|push).*(booking|reservation|table)/.test(t) && time) kind = 'time_change';
  else if (/cheaper|less expensive|lower budget|something cheap/.test(t)) { kind = 'cheaper'; i.sort = 'cheapest'; if (i.budget) i.budget = Math.round(i.budget * 0.8 / 50) * 50; }
  else if (/(least|cheapest|lowest).*(cab|ride|travel|transport|including)|all[- ]in/.test(t)) { kind = 'cheapest_all_in'; i.sort = 'cheapest_all_in'; }
  else if (/(does|do|is).*(veg|vegetarian)|veg options/.test(t)) kind = 'veg_check';
  else if (/(instead|change|move|shift|can we book for|book for)/.test(t) && time) kind = 'time_change';
  else if (/\b(book|reserve|confirm)\b/.test(t)) kind = 'book';
  else if (/(group|friends vote|plan together|invite)/.test(t)) kind = 'group';
  else if (!i.party && !budget && !time && !i.cuisine && !i.openAt && !i.womenPref && !/(dinner|lunch|eat|food|restaurant|cafe|\bgo\b|place)/.test(t)) kind = 'unknown';

  return { intent: i, kind };
}

export interface Rec { r: Restaurant; score: number; perPerson: ReturnType<typeof estimatePerPerson>; why: string[]; withinBudget: boolean }

export function recommend(i: Intent, limit = 3): Rec[] {
  const party = i.party ?? 2;
  const lateMode = !!(i.womenPref || i.openAt);
  const now = Date.now();
  // Hard filters for late-night discovery: badge evidence, simulated opening hours, and (here) budget.
  const pool = RESTAURANTS.filter((r) => {
    if (i.womenPref && !womenPref(r.id, now, cpOf(r).women).badge) return false;
    if (i.openAt && !openAtTime(cpOf(r).h, i.openAt)) return false;
    if (lateMode && i.budget && estimatePerPerson(r, party).meal > i.budget) return false;
    if (lateMode && i.cuisine && !r.cuisines.some((c) => c.toLowerCase().includes(i.cuisine!.replace('north ', '')))) return false;
    return true;
  });
  const scored = pool.map((r) => {
    const pp = estimatePerPerson(r, party);
    const why: string[] = [];
    let s = r.rating * 10;
    const cuisineHit = i.cuisine ? r.cuisines.some((c) => c.toLowerCase().includes(i.cuisine!.replace('north ', ''))) : true;
    if (i.cuisine) { if (cuisineHit) { s += 30; why.push(`${r.cuisines[0]} menu`); } else s -= 40; }
    const withinBudget = i.budget ? pp.meal <= i.budget : true;
    if (i.budget) { if (withinBudget) { s += 20; why.push(`~₹${pp.meal}/head food, under ₹${i.budget}`); } else s -= (pp.meal - i.budget) / 10; }
    if (i.diet && i.diet !== 'any') { if (r.pureVeg) { s += 15; why.push('Pure veg kitchen'); } else if (r.vegFriendly) why.push('Veg options marked'); }
    if (i.womenPref) { const w = womenPref(r.id, now, cpOf(r).women); why.unshift(`Preferred by Women: ${w.avgComfort}/5 from ${w.eligible} eligible reviews (demo feedback)`); s += (w.avgComfort ?? 0) * 6; if (i.transportEase) s += (w.avgTransport ?? 0) * 8; }
    if (i.openAt) { const h = cpOf(r).h; why.unshift(h?.h24 ? 'Open 24 hours (simulated)' : `Open till ${h ? hh12(h.close) : r.closesAt} (simulated hours)`); }
    if (r.offer) why.push(r.offer.label);
    if (r.distanceKm < 2.2) why.push(`${r.distanceKm} km from campus`);
    if (i.occasion === 'birthday' && r.tags.some((t) => /group|birthday/i.test(t))) { s += 8; why.push('Good for groups'); }
    if (r.preorderEnabled) s += 4; else why.push('No preorder (pilot)');
    if (i.sort === 'rating') s += r.rating * 25;
    if (i.vegFriendly) s += r.pureVeg ? 25 : r.vegFriendly ? 8 : -30;
    if (i.tightestBudget) { if (pp.total <= i.tightestBudget) { s += 30; why.unshift(`₹${pp.total} all-in fits ₹${i.tightestBudget}`); } else s -= 40 + (pp.total - i.tightestBudget) / 5; }
    const fit = (i.cuisine && !cuisineHit ? -2000 : 0) + (i.diet === 'jain' || i.diet === 'vegan' ? (r.pureVeg ? 0 : -50) : 0);
    if (i.sort === 'cheapest') s = 1000 - pp.meal + fit;
    if (i.sort === 'cheapest_all_in') s = 1000 - pp.total + fit;
    return { r, score: s, perPerson: pp, why: why.slice(0, lateMode ? 4 : 3), withinBudget };
  });
  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function missingQuestion(i: Intent): string | null {
  if (!i.party) return 'How many of you are going?';
  if (!i.time) return 'What time do you want to reach?';
  return null;
}

export function summarise(i: Intent): string[] {
  const out: string[] = [];
  if (i.party) out.push(`${i.party} people`);
  if (i.cuisine) out.push(i.cuisine[0].toUpperCase() + i.cuisine.slice(1));
  if (i.budget) out.push(`₹${i.budget}/head`);
  if (i.area) out.push(i.area);
  if (i.time) out.push(`by ${to12(i.time)}`);
  if (i.diet && i.diet !== 'any') out.push(i.diet === 'veg' ? 'Vegetarian' : i.diet[0].toUpperCase() + i.diet.slice(1));
  if (i.occasion) out.push(i.occasion[0].toUpperCase() + i.occasion.slice(1));
  if (i.tightestBudget) out.push(`Tightest: ₹${i.tightestBudget} all-in`);
  if (i.sort === 'rating') out.push('Top rated');
  if (i.openAt) out.push(`Open at ${to12(i.openAt)}`);
  if (i.womenPref) out.push('Preferred by Women');
  return out;
}

export function to12(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

export const dietLabel = (d: Diet) => ({ veg: 'Vegetarian', nonveg: 'Non-veg', jain: 'Jain', vegan: 'Vegan', any: 'No restriction' })[d];
