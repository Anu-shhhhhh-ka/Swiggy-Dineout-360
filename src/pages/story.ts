// Demo stories. Every step performs real store actions, so the state it produces is identical to a
// user clicking through. Two modes:
//   HERO  — 2-minute judge walkthrough: ETA-synchronised preparation, then Split Smart
//   FULL  — the complete journey: campus home → AI → organiser booking → sharing → private budgets → kitchen → split

import { DemoDineout } from '../adapters/dineout';
import { runOffline } from '../customer/AI';
import { departureFor } from '../customer/Rides';
import { RESTAURANTS } from '../data/seed';
import { setMyBudget, setViewer } from '../privacy/vault';
import { RULE, womenPref } from '../engine/womenPref';
import { rideOptions } from '../engine/rides';
import { act, activeRes, activeTicket, at, clock, getState, journeyEta, simNow } from '../store';
import type { CartLine } from '../types';

const dash = (tab: string) => window.dispatchEvent(new CustomEvent('dash-tab', { detail: tab }));
const ask = (t: string) => runOffline(t);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Scroll only the phone screen (never the page) so the narrated element is visible. */
function showInPhone(sel: string, last = false) {
  const c = document.querySelector('.phone-scroll'); const all = document.querySelectorAll(`.phone ${sel}`); const el = last ? all[all.length - 1] : all[0];
  if (c && el) c.scrollTo({ top: el.getBoundingClientRect().top - c.getBoundingClientRect().top + c.scrollTop - 8, behavior: 'smooth' });
}

export interface Step { title: string; say: string; run: () => void | Promise<void> }

const RIDE_ID = 'rapido-cab'; // one vehicle for 4 — keeps the group together

/** Preorder with real allocations: a pizza only Aarav + Riya share, fries for Riya + Kabir, two garlic
 *  breads for everyone, two cold coffees split by quantity. */
function storyCart() {
  const L = (key: string, i: number, qty: number, note = '', choices: Record<string, string[]> = {}): CartLine => ({ id: `d-${key}`, itemId: `r1-m${i}`, qty, choices, note, assignee: 'shared' });
  act.cart(() => [L('farm', 12, 1), L('alf', 3, 1, '', { pasta: ['penne'] }), L('pep', 2, 1, '', { spice: ['medium'] }), L('arr', 4, 1, 'Jain — no onion or garlic', { pasta: ['penne'], spice: ['mild'] }), L('fries', 13, 1), L('gb', 6, 2), L('cc', 9, 2, '', { sugar: ['less'] }), L('ls', 10, 1)]);
  const A = (k: string, parts: { qty: number; people: string[] }[]) => act.alloc(`d-${k}`, parts);
  A('farm', [{ qty: 1, people: ['p1', 'p2'] }]); A('alf', [{ qty: 1, people: ['p1'] }]); A('pep', [{ qty: 1, people: ['p3'] }]); A('arr', [{ qty: 1, people: ['p4'] }]);
  A('fries', [{ qty: 1, people: ['p2', 'p3'] }]); A('gb', [{ qty: 2, people: ['p1', 'p2', 'p3', 'p4'] }]); A('cc', [{ qty: 1, people: ['p1'] }, { qty: 1, people: ['p3'] }]); A('ls', [{ qty: 1, people: ['p2'] }]);
}

export const STEPS: Step[] = [
  { title: 'Student opens Swiggy on campus', say: 'Aarav opens Swiggy: Food, Instamart, Dineout and Scenes, tuned for IIT Bombay. He goes to Dineout — normal discovery, plus one new entry point: Plan with Swiggy AI.', run: () => { setViewer('p1'); act.go('home'); dash('res'); } },
  { title: 'Asks the AI concierge', say: 'One sentence: four of us, Italian, ₹600 each, reach by 8. The planner shows what it checked and estimates food plus shared travel per person.', run: () => { act.go('ai'); ask('We are four IIT Bombay students, want Italian food near Powai, budget ₹600 each, and want to reach by 8 PM'); } },
  { title: 'Follow-up: cheapest including the cab', say: 'He asks which option is cheapest including the cab — the ranking changes using the same structured data.', run: () => { act.go('ai'); ask('Which option costs the least including the cab?'); } },
  { title: 'One organiser plans for everyone', say: '“Who’s joining you?” Four diners, names typed in. Aarav keeps the default — he plans for everyone, so his friends don’t need the app at all.', run: () => { act.draft({ restaurantId: 'r1', date: getState().date, time: '20:00' }); act.setGuestCount(4); act.setMode('organiser'); act.go('guests'); } },
  { title: 'Organiser reserves the table', say: 'Aarav confirms 4 guests at 8 PM. In demo mode this is clearly labelled — live mode would call Dineout’s book_table once, after this confirmation.', run: async () => {
      act.draft({ restaurantId: 'r1', time: '20:00', date: getState().date });
      if (!activeRes()) { const r = await DemoDineout.bookTable({ restaurantId: 'r1', slotId: `r1-${getState().date}-20:00`, reservationTime: '20:00', guestCount: getState().draft.guests }); if (r.ok) act.confirmReservation(r.orderId, 'Flat 20% off on food bill'); }
      act.go('confirmed'); dash('res');
    } },
  { title: 'Compares travel & total cost', say: 'Uber, Ola, Rapido, bus and walking side by side with per-person cost. One Rapido cab keeps everyone together.', run: async () => {
      const res = activeRes()!; act.go('rides'); await wait(300);
      const o = rideOptions(RESTAURANTS[0], res.guests).find((x) => x.id === RIDE_ID)!;
      act.chooseRide(o, departureFor(res.date, res.time, o));
    } },
  { title: 'Preorder with selective sharing', say: 'Aarav orders for everyone and tags each dish: the ₹400 pizza is only Aarav + Riya, fries are Riya + Kabir, garlic bread is for everyone, and the two cold coffees go to different people.', run: async () => {
      act.go('menu'); storyCart(); await wait(400); act.submitPreorder(); act.go('live'); dash('kitchen');
    } },
  { title: 'Friends join — budgets stay private', say: 'Aarav switches to Plan Together without losing anything. On Ananya’s phone she sets a private ₹450 limit and proposes a tiramisu: only she sees “your estimated spend is above your target”.', run: async () => {
      act.setMode('together'); act.group((g) => ({ ...g, participants: g.participants.map((p) => ({ ...p, joined: true })) }));
      setViewer('p4'); setMyBudget('p4', { limit: 450, enabled: true });
      if (!getState().cart.some((l) => l.id === 'd-tira')) { act.cart((c) => [...c, { id: 'd-tira', itemId: 'r1-m11', qty: 1, choices: {}, note: '', assignee: 'shared', proposedBy: 'p4' }]); act.alloc('d-tira', [{ qty: 1, people: ['p4'] }]); }
      act.go('split'); await wait(350); showInPhone('.pguard');
    } },
  { title: 'The organiser can’t see it', say: 'Back on Aarav’s phone: the tiramisu is a proposal waiting for approval, but there is no trace of Ananya’s limit or warning anywhere — the shared plan never contained it.', run: async () => { setViewer('p1'); act.go('split'); await wait(300); showInPhone('.pguard'); } },
  { title: 'Restaurant accepts — nothing cooks yet', say: 'On the partner console the ticket needs approval. The restaurant accepts; cooking still waits for the right time.', run: () => { const t = activeTicket(); if (t) act.accept(t.id); act.go('live'); dash('kitchen'); } },
  { title: 'Kitchen timed to arrival', say: 'It’s 7:20. From the cab’s ETA, each dish gets a start time so it finishes about 5 minutes before the group arrives.', run: () => { clock.pause(); clock.jumpTo(at(getState().date, '19:20')); dash('eta'); act.go('live'); } },
  { title: 'Simulate 12-minute traffic delay', say: 'Rapido shows a 12-minute pickup delay. Before vs after: arrival 7:55 → 8:07, kitchen start 7:25 → 7:37. Every dish that hadn’t started moves; the student and the restaurant are both told.', run: () => { clock.jump(2); act.delay(12); dash('eta'); act.go('live'); } },
  { title: 'Chef starts on the new schedule', say: 'At 7:37 the chef taps Start preparation — nothing was cooked early. The group leaves; dishes fire while they travel.', run: () => { const t = activeTicket()!; const st = Math.min(...t.items.filter((i) => i.status === 'queued').map((i) => i.plannedStart)); clock.jumpTo(st); act.startPrep(t.id); const j = getState().journey!; clock.jumpTo(j.plannedDeparture); act.startJourney(); clock.setSpeed(10); dash('kitchen'); } },
  { title: 'They arrive, food is ready', say: 'They tap I’ve arrived. The restaurant sees it and seats them; the dishes finished just before they walked in.', run: () => { const j = getState().journey!; clock.jumpTo(journeyEta(j, simNow())); act.arrive(); act.go('live'); dash('eta'); } },
  { title: 'Split Smart settles up', say: 'Itemised split: each person pays for what they ate, offer and GST follow item value, and the cab is shared only by the four who rode. Aarav paid the restaurant and the cab, so Split Smart lists three payments to him — ready to share on WhatsApp. No money moves in the prototype.', run: async () => { clock.pause(); act.splitSet({ method: 'dutch', restaurantPayerId: 'p1' }); act.go('split'); dash('insights'); await wait(400); showInPhone('.settle'); } },
];

const IDX = (title: string) => STEPS.findIndex((s) => s.title === title);

export const HERO_STEPS: Step[] = [
  { title: 'Set the scene', say: 'Aarav booked Trattoria Lakeside for four at 8 PM with Swiggy AI, planning for everyone himself, and preordered with dishes tagged to who eats them. The restaurant accepted — but nothing is cooking yet.', run: async () => {
      for (let i = 0; i <= IDX('Restaurant accepts — nothing cooks yet'); i++) { if (STEPS[i].title.startsWith('Friends join') || STEPS[i].title.startsWith('The organiser')) continue; await STEPS[i].run(); await wait(120); }
      act.go('live'); dash('eta');
    } },
  { ...STEPS[IDX('Kitchen timed to arrival')], say: 'The restaurant console times each dish from the group’s live ETA: start = arrival − prep time − a 5-minute buffer. Alfredo starts first; drinks last.' },
  STEPS[IDX('Simulate 12-minute traffic delay')],
  STEPS[IDX('Chef starts on the new schedule')],
  STEPS[IDX('They arrive, food is ready')],
  { ...STEPS[IDX('Split Smart settles up')], say: 'The outing closes in Split Smart: the ₹400 pizza is only on Aarav’s and Riya’s shares, the cab only on the riders’, and three reminders settle everything. Table, travel, food and split — planned by one person.' },
];

// Late-night discovery with Preferred by Women: one venue with enough (clearly simulated) positive
// feedback, one with too little feedback and therefore no badge, then transport and booking.
export const WOMEN_STEPS: Step[] = [
  { title: 'Late night after a study session', say: 'It’s 11:40 PM. On Dineout the “Preferred by Women” chip is highlighted because it’s late — but it is not switched on for anyone automatically.', run: () => { setViewer('p1'); clock.pause(); clock.jumpTo(at(getState().date, '23:40')); act.go('home'); } },
  { title: 'Asks Swiggy AI', say: 'She asks for places open after midnight and preferred by women. The planner applies both rules — simulated opening hours across midnight, and the evidence-based badge — and says the signal is community feedback, not a safety guarantee.', run: () => { act.go('ai'); ask('Which restaurants near IIT Bombay are open after midnight and preferred by women?'); } },
  { title: 'Opens the evidence behind the badge', say: 'One tap shows why: comfort, ambience, location and transport ratings, how many eligible reviews, the badge rule, and that everything here is demo feedback.', run: async () => {
      const top = getState().chat.filter((m) => m.cards?.length).slice(-1)[0]?.cards?.[0] ?? 'r1';
      (window as unknown as { __womenOpen?: string }).__womenOpen = top; act.go('detail', top); await wait(350); showInPhone('.wcard');
    } },
  { title: 'A place without enough feedback', say: 'Another venue has too few reviews, so there is no badge — and the app says plainly that this says nothing about the place either way.', run: async () => {
      const r = RESTAURANTS.find((x) => womenPref(x.id, simNow(), (x as unknown as { cp?: { women?: number } }).cp?.women).eligible < RULE.MIN_REVIEWS) ?? RESTAURANTS[1];
      (window as unknown as { __womenOpen?: string }).__womenOpen = r.id; act.go('detail', r.id); await wait(350); showInPhone('.wcard');
    } },
  { title: 'Checks the ride back, then books', say: 'Back on the badged venue: closing time, distance, ride estimates with hand-off, and “share plan with a trusted friend”. Then “Who’s joining you?” and booking as usual.', run: async () => {
      const top = getState().chat.filter((m) => m.cards?.length).slice(-1)[0]?.cards?.[0] ?? 'r1';
      act.go('detail', top); await wait(350); showInPhone('[data-testid=late-travel]'); await wait(1200); act.draft({ restaurantId: top }); act.go('guests');
    } },
];

export const SCENARIO_3: Step[] = [
  { title: 'Scenario 3a: dish unavailable', say: 'The kitchen flags an item as 86’d. The student is told immediately and can swap or remove it.', run: () => { const t = activeTicket(); const it = t?.items.find((i) => i.status === 'queued'); if (t && it) act.unavailable(t.id, it.lineId); act.go('live'); dash('kitchen'); } },
  { title: 'Scenario 3b: kitchen running late', say: 'The restaurant sends a 10-minute delay. Projected completion moves past arrival and the customer gets a transparent message.', run: () => { const t = activeTicket(); if (t) act.kitchenDelay(t.id, 10); act.go('live'); dash('eta'); } },
];

export const fastForward = (min: number) => clock.jump(min);
