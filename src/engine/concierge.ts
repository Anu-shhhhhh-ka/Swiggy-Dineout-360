// Concierge turn logic. Two interchangeable brains share one contract:
//   1. offlineTurn  — deterministic planner (always available, used in demo and as fallback)
//   2. LLM via adapters/llm.ts — only proposes intent changes, restaurant ids and actions; every number
//      a user sees on a card is computed here from structured data, never taken from model text.
// Transactional actions (book, move booking) are returned as buttons that open a confirmation step.

import { MENUS, RESTAURANTS, slotsFor } from '../data/seed';
import type { ChatMsg, Intent, Participant } from '../types';
import { parse, recommend, summarise, to12, type Kind } from './assistant';
import { evaluate, fitAll, type BudgetPerson } from './budget';
import { estimatePerPerson } from './pricing';
import { rideOptions, roadKm } from './rides';
import { activeRes, getState, simNow, type State } from '../store';
import { womenPref } from './womenPref';

let n = 0;
export const mid = () => 'm' + Date.now().toString(36) + (n++);

/** Only budgets the user stated in this chat. Friends' private limits are never read here. */
export function budgetPeople(_s: State, intent: Intent): BudgetPerson[] {
  const party = intent.party ?? 0;
  if (intent.tightestBudget && party) {
    // Hypothetical group from the request: one member at the stated all-in budget, the rest unconstrained.
    return Array.from({ length: party }, (_, k) => ({ id: `h${k}`, name: k === 0 ? 'Friend with ₹' + intent.tightestBudget : `Member ${k + 1}`, budget: k === 0 ? intent.tightestBudget! : 99999, foodCap: null }));
  }
  return [];
}

function slotText(rid: string, time: string | null, date: string) {
  const r = RESTAURANTS.find((x) => x.id === rid)!;
  if (!time) return '';
  const sl = slotsFor(r, date).find((x) => x.time === time);
  return sl && sl.left > 0 ? `${to12(time)} open (${sl.left} left)` : `${to12(time)} full`;
}

export function focusRestaurant(s: State): string | null {
  const res = activeRes(s);
  if (res) return res.restaurantId;
  return [...s.chat].reverse().find((m) => m.cards?.length)?.cards?.[0] ?? null;
}

export function offlineTurn(text: string): { msgs: ChatMsg[]; intent: Intent; kind: Kind; draftTime?: string } {
  const s = getState();
  const { intent, kind } = parse(text, s.intent);
  const people = budgetPeople(s, intent);
  const focus = focusRestaurant(s);
  const steps: string[] = [];
  const msg = (text: string, extra: Partial<ChatMsg> = {}): ChatMsg => ({ id: mid(), role: 'ai', text, source: 'offline', steps, budgetIds: people.map((p) => p.id), ...extra });

  if (kind === 'unknown') return { intent, kind, msgs: [msg('I plan group dine-outs: restaurant, table, travel and preorder. Tell me how many of you, a budget and a time.', { chips: ['4 of us, Italian, ₹600 each, reach by 8 PM', 'Four of us want dinner somewhere nice, but one friend has only ₹450 including travel'] })] };

  if (kind === 'fits_everyone') {
    if (people.length < 2) return { intent, kind, msgs: [msg('Friends’ budgets are private, so I can’t see them. Tell me the tightest budget you know of, e.g. “one friend has ₹450 including travel”.', { actions: [{ label: 'Start Plan Together', action: 'group', primary: true }] })] };
    const all = fitAll(people);
    steps.push(`Checked ${all.length} restaurants against ${people.length} budgets`, 'Food estimate + round-trip ride share per person');
    const fits = all.filter((g) => g.allFit);
    if (!fits.length) {
      const closest = [...all].sort((a, b) => a.over.reduce((x, y) => x + y.gap, 0) - b.over.reduce((x, y) => x + y.gap, 0))[0];
      return { intent, kind, msgs: [msg(`None of the ${all.length} places fits every budget. Closest is ${closest.r.name}: ${closest.over.map((o) => `${o.p.name} over by ₹${o.gap}`).join(', ')}. Options: a personal food cap, a cheaper ride, or splitting travel differently.`, { cards: [closest.r.id] })] };
    }
    return { intent, kind, msgs: [msg(`${fits.length} of ${all.length} places fit everyone’s all-in budget: ${fits.map((f) => `${f.r.name} (max ₹${Math.max(...f.rows.map((r) => r.total))}/person)`).join(', ')}. These are estimates — the final bill depends on what each person orders.`, { cards: fits.slice(0, 3).map((f) => f.r.id), chips: ['Would it be cheaper to walk?', 'Move the booking to 8:15'] })] };
  }

  if (kind === 'walk_compare') {
    if (!focus) return { intent, kind, msgs: [msg('Which restaurant? Ask for recommendations first and I’ll compare walking against a ride.')] };
    const r = RESTAURANTS.find((x) => x.id === focus)!;
    const party = activeRes(s)?.guests ?? intent.party ?? 4;
    const opts = rideOptions(r, party);
    const walk = opts.find((o) => o.mode === 'walk')!;
    const ride = s.journey ? opts.find((o) => o.id === s.journey!.rideId) : opts.filter((o) => o.feasible && ['auto', 'cab', 'cab_xl'].includes(o.mode)).sort((a, b) => a.totalFare - b.totalFare)[0];
    const bus = opts.find((o) => o.mode === 'bus')!;
    steps.push(`Road distance ~${roadKm(r)} km to ${r.name}`, `Compared walk, bus and ${ride?.provider} ${ride?.label}`);
    if (walk.feasible) return { intent, kind, msgs: [msg(`Yes — walking to ${r.name} is free and takes about ${walk.travelMin} min (~${roadKm(r)} km). The ${ride?.provider} ${ride?.label} costs ₹${ride?.perPerson}/person each way and takes ~${(ride?.pickupMin ?? 0) + (ride?.travelMin ?? 0)} min incl. pickup. Walking saves ₹${(ride?.perPerson ?? 0) * 2}/person round trip.`, { actions: [{ label: 'Use walking in the budget', action: 'travel:walk' }] })] };
    return { intent, kind, msgs: [msg(`Walking isn’t practical: ${r.name} is ~${roadKm(r)} km by road, about ${walk.travelMin} min on foot at night. The cheapest option is the bus (~₹${bus.perPerson}/person each way, ~${bus.pickupMin + bus.travelMin} min incl. wait, route not verified). ${ride?.provider} ${ride?.label} is ₹${ride?.perPerson}/person each way and keeps the group together.`, { actions: [{ label: 'Use bus in the budget', action: 'travel:best-bus' }] })] };
  }

  if (kind === 'veg_check' && focus) {
    const r = RESTAURANTS.find((x) => x.id === focus)!;
    const veg = MENUS[r.id].filter((m) => m.diet === 'veg');
    steps.push(`Read ${MENUS[r.id].length} menu items at ${r.name}`);
    return { intent, kind, msgs: [msg(r.pureVeg ? `${r.name} is a pure-veg kitchen — all ${veg.length} dishes on its demo menu are vegetarian.` : `Yes. ${r.name} has ${veg.length} vegetarian dishes on its demo menu (e.g. ${veg.slice(0, 3).map((v) => v.name).join(', ')}). The kitchen is shared — ask staff if cross-contact matters.`, { cards: [r.id] })] };
  }

  if (kind === 'time_change' && intent.time) {
    const res = activeRes(s);
    if (res) {
      const r = RESTAURANTS.find((x) => x.id === res.restaurantId)!;
      const sl = slotsFor(r, res.date).find((x) => x.time === intent.time);
      steps.push(`get_available_slots(${r.name}, ${res.date}) — demo adapter`);
      if (!sl || sl.left === 0) {
        const alt = slotsFor(r, res.date).filter((x) => x.left > 0 && x.label === 'dinner').map((x) => x.time).slice(0, 3);
        return { intent, kind, msgs: [msg(`${to12(intent.time)} is full at ${r.name}. Open dinner slots: ${alt.map(to12).join(', ')}.`, { chips: alt.map((a) => `Move the booking to ${to12(a)}`) })] };
      }
      return { intent, kind, msgs: [msg(`${to12(intent.time)} is open at ${r.name} (${sl.left} tables left). Moving changes your departure time and re-times the kitchen. Confirm to move ${res.ref} from ${to12(res.time)} to ${to12(intent.time)}.`, { actions: [{ label: `Move to ${to12(intent.time)}`, action: `move:${intent.time}`, primary: true }] })] };
    }
    const ids = [...s.chat].reverse().find((m) => m.cards?.length)?.cards ?? recommend(intent).map((x) => x.r.id);
    steps.push(`Checked ${ids.length} restaurants for ${to12(intent.time)}`);
    return { intent, kind, draftTime: intent.time, msgs: [msg(`No booking yet, so I’ve set ${to12(intent.time)} as your preferred time. ` + ids.map((rid) => `${RESTAURANTS.find((r) => r.id === rid)!.name}: ${slotText(rid, intent.time, s.draft.date)}.`).join(' '), { cards: ids })] };
  }

  if (kind === 'book' && focus) return { intent, kind, msgs: [msg(`Ready to book ${RESTAURANTS.find((r) => r.id === focus)!.name}. You’ll confirm date, time and guests on the next screen — nothing is reserved until you do.`, { actions: [{ label: 'Review booking', action: `book:${focus}`, primary: true }] })] };
  if (kind === 'group') return { intent, kind, msgs: [msg('Plan Together lets friends join by link (no account), set their diet, vote and keep a private budget only they can see. Or plan for everyone yourself — nobody else needs the app.', { actions: [{ label: 'Start Plan Together', action: 'group', primary: true }] })] };

  const late = !!(intent.womenPref || intent.openAt);
  if (!intent.party && !late) return { intent, kind, msgs: [msg('How many of you are going?', { chips: ['2 of us', '4 of us', '6 of us'] })] };

  const recs = recommend(intent);
  if (late) {
    steps.push(`Checked ${RESTAURANTS.length} Dineout restaurants near IIT Bombay`);
    if (intent.openAt) steps.push(`Kept places open at ${to12(intent.openAt)} (simulated opening hours, across midnight)`);
    if (intent.womenPref) steps.push('Kept places with the Preferred by Women badge (≥12 eligible reviews, comfort ≥ 4.2/5, ≥ 75% recommend — demo feedback)');
    if (intent.budget) steps.push(`Kept typical food spend ≤ ₹${intent.budget}/person`);
    const want = [intent.openAt && `open at ${to12(intent.openAt)}`, intent.womenPref && 'preferred by women', intent.budget && `under ₹${intent.budget}/person on food`, intent.cuisine].filter(Boolean).join(', ');
    const caveat = intent.womenPref ? ' “Preferred by Women” is community feedback (demo data here), not a safety guarantee — and a place without the badge may simply not have enough feedback yet.' : '';
    if (!recs.length) return { intent, kind, msgs: [msg(`I couldn’t find a place that is ${want}. I won’t stretch the rules to fill the list.${caveat} Try a different time, a higher budget, or turning off one filter.`, { chips: ['Show places open after 11 PM', 'Show women-preferred places at any time'] })] };
    const lead = `${recs.length} place${recs.length > 1 ? 's' : ''} ${want} for ${intent.party ?? 2}${intent.party ? '' : ' (tell me if more are coming)'}. ${recs[0].r.name} ranks first${intent.transportEase ? ' — it also scores best for getting transport afterwards' : ''}. Open a card to see the evidence, ride estimates and closing time.${caveat}`;
    return { intent, kind, msgs: [msg(lead, { cards: recs.map((x) => x.r.id), chips: ['Which of these is cheapest including the cab?', 'Would it be cheaper to walk?'] })] };
  }
  if (!intent.party) return { intent, kind, msgs: [msg('How many of you are going?', { chips: ['2 of us', '4 of us', '6 of us'] })] };
  steps.push(`Scored ${RESTAURANTS.length} Dineout restaurants near IIT Bombay`, 'Estimated food (offer + 5% GST) and shared ride per person');
  if (intent.time) steps.push(`Checked ${to12(intent.time)} slot availability`);
  if (people.length) steps.push(`Checked budgets for ${people.length} people`);
  let lead: string;
  if (kind === 'cheapest_all_in') { const b = recs[0]; lead = `${b.r.name} is the cheapest all-in: about ₹${b.perPerson.total}/person — ₹${b.perPerson.meal} food + ₹${b.perPerson.travel} travel (${b.perPerson.ride?.provider} ${b.perPerson.ride?.label.toLowerCase()} there and back, simulated fare).`; }
  else if (kind === 'veg_list') lead = `Vegetarian-friendly picks: ${recs.map((x) => `${x.r.name}${x.r.pureVeg ? ' (pure veg)' : ''}`).join(', ')}. Pure-veg kitchens first; others mark veg dishes clearly.`;
  else if (kind === 'cheaper') lead = `Lower-cost options${intent.budget ? `, aiming for ~₹${intent.budget}/head on food` : ''}:`;
  else if (intent.tightestBudget) {
    const fit = recs.filter((x) => x.perPerson.total <= intent.tightestBudget!);
    lead = fit.length ? `${fit.length} of these keep your friend within ₹${intent.tightestBudget} all-in (food + their share of a shared ride). ${fit[0].r.name} is the best-rated that fits at ~₹${fit[0].perPerson.total}.` : `Nothing “nice” fits ₹${intent.tightestBudget} all-in with typical spend. The closest is ${recs[0].r.name} at ~₹${recs[0].perPerson.total}; a food cap would be needed.`;
  } else {
    const fit = intent.budget ? recs.filter((x) => x.withinBudget).length : null;
    lead = `${recs.length} places for ${intent.party}${intent.cuisine ? ` • ${intent.cuisine}` : ''}.${fit !== null ? ` ${fit} fit ₹${intent.budget}/head on food.` : ''} Cards show estimated food + shared travel per person.`;
  }
  const ask = intent.time ? '' : ' What time do you want to reach?';
  return { intent, kind, draftTime: intent.time ?? undefined, msgs: [msg(lead + ask, { cards: recs.map((x) => x.r.id), chips: ask ? ['7:30 PM', '8 PM', '8:30 PM'] : ['One friend has only ₹450 including travel', 'Can you show vegetarian-friendly places?', 'Would it be cheaper to walk?', 'Which option costs the least including the cab?'], actions: [{ label: 'Plan together with friends', action: 'group' }] })] };
}

/** Structured, grounded context sent to an LLM. The model may only reference these ids and numbers. */
export function groundedContext(s: State, intent: Intent) {
  const people = budgetPeople(s, intent);
  const party = intent.party ?? people.length ?? 4;
  const res = activeRes(s);
  return {
    now: new Date(simNow(s)).toString(), campus: 'IIT Bombay, Powai', intent,
    activeReservation: res ? { ref: res.ref, restaurantId: res.restaurantId, date: res.date, time: res.time, guests: res.guests } : null,
    statedBudgetsAllIn: people.map((p) => ({ id: p.id, name: p.name, budget: p.budget === 99999 ? null : p.budget })),
    restaurants: RESTAURANTS.map((r) => {
      const pp = estimatePerPerson(r, party || 4);
      const g = people.length > 1 ? evaluate(r, people, null, [], false) : null;
      const walk = rideOptions(r, party || 4).find((o) => o.mode === 'walk')!;
      return { id: r.id, name: r.name, cuisines: r.cuisines, rating: r.rating, costForTwo: r.costForTwo, distanceKm: r.distanceKm, pureVeg: r.pureVeg, vegDishes: MENUS[r.id].filter((m) => m.diet === 'veg').length, offer: r.offer?.label ?? null, preorder: r.preorderEnabled,
        estimatePerPerson: { food: pp.meal, travelRoundTrip: pp.travel, total: pp.total, ride: pp.ride ? `${pp.ride.provider} ${pp.ride.label}` : null },
        walkable: walk.feasible, walkMinutes: walk.travelMin,
        budgetFit: g ? { allFit: g.allFit, over: g.over.map((o) => ({ name: o.p.name, by: o.gap })) } : null,
        openDinnerSlots: slotsFor(r, s.draft.date).filter((x) => x.left > 0 && x.label === 'dinner').map((x) => x.time),
        hoursSimulated: (r as unknown as { cp?: { h?: unknown } }).cp?.h ?? { close: r.closesAt },
        womenPref: (() => { const w = womenPref(r.id, simNow(s), (r as unknown as { cp?: { women?: number } }).cp?.women); return { badge: w.badge, eligibleReviews: w.eligible, comfort: w.avgComfort, recommendPct: w.recommendPct, transportEase: w.avgTransport, demoFeedback: true }; })() };
    }),
    rules: 'Fares, offers, opening hours and review scores are simulated demo data. Preferred by Women is not a safety rating. Bookings need explicit user confirmation in the app.',
  };
}
