// Business-case model v2. Every input is an ASSUMPTION (editable on slide 4) unless replaced by a
// campus-survey value from the Research tab — survey findings are shown separately and never invented.
// No actual Swiggy unit economics are used or implied.
//
// Structure (per pilot campus, per month):
//   completed incremental reservations = (new group outings won + extra outings by existing users)
//                                        × (1 − cannibalisation) × (1 − no-show/cancellation)
//   contribution per completed incremental reservation
//        = bill × assumed platform revenue %  + preorder attach × preorder fee  − student incentive
//   campus contribution = bookings × unit contribution − per-campus ops − partner onboarding (amortised)
//   platform fixed cost is shared across campuses → "campuses needed" to cover it.

import type { Research } from '../types';

export interface Inputs {
  students: number; pctDineMonthly: number; outingsPerMonth: number; groupSize: number; baseDineoutShare: number;
  upliftPp: number; freqUpliftPct: number; attachRate: number; cannibalPct: number; noShowPct: number;
  billPerGroup: number; revenuePct: number; preorderFee: number; incentive: number;
  opsPilot: number; opsScale: number; partners: number; onboardPerPartner: number; amortMonths: number; platformFixed: number;
}

export const DEFAULTS: Inputs = {
  students: 12000, pctDineMonthly: 60, outingsPerMonth: 2, groupSize: 4, baseDineoutShare: 12,
  upliftPp: 4, freqUpliftPct: 5, attachRate: 20, cannibalPct: 25, noShowPct: 10,
  billPerGroup: 2200, revenuePct: 7, preorderFee: 25, incentive: 40,
  opsPilot: 40000, opsScale: 15000, partners: 10, onboardPerPartner: 5000, amortMonths: 12, platformFixed: 300000,
};

export const GROUPS: { title: string; keys: (keyof Inputs)[]; col: 1 | 2 }[] = [
  { title: 'Campus market', keys: ['students', 'pctDineMonthly', 'outingsPerMonth', 'groupSize', 'baseDineoutShare'], col: 1 },
  { title: 'Unit economics (per completed booking)', keys: ['billPerGroup', 'revenuePct', 'preorderFee', 'incentive'], col: 1 },
  { title: 'Adoption (scenario-adjusted)', keys: ['upliftPp', 'freqUpliftPct', 'attachRate', 'cannibalPct', 'noShowPct'], col: 2 },
  { title: 'Costs', keys: ['opsPilot', 'opsScale', 'partners', 'onboardPerPartner', 'amortMonths', 'platformFixed'], col: 2 },
];

export const LABELS: Record<keyof Inputs, string> = {
  students: 'Students on campus', pctDineMonthly: '% in group outings monthly', outingsPerMonth: 'Outings / student / month', groupSize: 'Group size', baseDineoutShare: 'Already on Dineout %',
  upliftPp: 'New outings won (pp)', freqUpliftPct: 'Extra outings, existing users %', attachRate: 'Preorder attach %', cannibalPct: 'Cannibalisation %', noShowPct: 'No-show / cancellation %',
  billPerGroup: 'Bill per group ₹', revenuePct: 'Platform revenue % (assumed)', preorderFee: 'Preorder fee ₹', incentive: 'Student incentive ₹',
  opsPilot: 'Campus ops / month, pilot ₹', opsScale: 'Campus ops / month, scale ₹', partners: 'Partner restaurants', onboardPerPartner: 'Onboarding per partner ₹', amortMonths: 'Amortised over (months)', platformFixed: 'Shared platform / month ₹',
};

const num = (s: string) => { const v = parseFloat(s.replace(/[^\d.]/g, '')); return isFinite(v) ? v : null; };

export interface Evidence { label: string; value: string | null; feeds: string | null }
/** Survey findings, listed separately. Where entered, they replace (discounted) matching assumptions. */
export function evidence(r: Research): Evidence[] {
  return [
    { label: 'Sample size', value: r.sampleSize || null, feeds: null },
    { label: 'Struggle with group coordination', value: r.pctCoordination ? r.pctCoordination + '%' : null, feeds: null },
    { label: 'Compare ride fares across apps', value: r.pctCompareFares ? r.pctCompareFares + '%' : null, feeds: null },
    { label: 'Typical budget per person', value: r.typicalBudget ? '₹' + r.typicalBudget : null, feeds: 'Bill per group = budget × group size' },
    { label: 'Interested in preordering', value: r.pctPreorderInterest ? r.pctPreorderInterest + '%' : null, feeds: 'Attach % = interest × 0.4' },
    { label: 'Would use Dineout 360', value: r.pctWillingToUse ? r.pctWillingToUse + '%' : null, feeds: 'New outings won = willing × 0.3 × 0.4' },
    { label: 'Concept-test booking conversion', value: r.conceptConversion ? r.conceptConversion + '%' : null, feeds: 'Overrides “willing” for new outings: × 0.4' },
  ];
}

export function withResearch(i: Inputs, r: Research): { inputs: Inputs; sourced: Partial<Record<keyof Inputs, string>> } {
  const o = { ...i }; const src: Partial<Record<keyof Inputs, string>> = {};
  // Stated intent overstates behaviour: discount heavily (× 0.3 intent-to-action, × 0.4 share of outings this applies to).
  const will = num(r.pctWillingToUse); if (will !== null) { o.upliftPp = +(will * 0.3 * 0.4).toFixed(1); src.upliftPp = `Survey ${will}% willing × 0.3 × 0.4`; }
  const conv = num(r.conceptConversion); if (conv !== null) { o.upliftPp = +(conv * 0.4).toFixed(1); src.upliftPp = `Concept test ${conv}% × 0.4`; }
  const pre = num(r.pctPreorderInterest); if (pre !== null) { o.attachRate = Math.round(pre * 0.4); src.attachRate = `Survey ${pre}% interested × 0.4`; }
  const bud = num(r.typicalBudget); if (bud !== null) { o.billPerGroup = Math.round(bud * o.groupSize); src.billPerGroup = `Survey ₹${bud}/person × ${o.groupSize}`; }
  return { inputs: o, sourced: src };
}

export const SCENARIOS: { k: string; adj: (i: Inputs) => Inputs }[] = [
  { k: 'Conservative', adj: (i) => ({ ...i, upliftPp: i.upliftPp * 0.5, freqUpliftPct: i.freqUpliftPct * 0.5, attachRate: i.attachRate * 0.5, noShowPct: Math.min(30, i.noShowPct * 1.5), cannibalPct: Math.min(60, i.cannibalPct * 1.4) }) },
  { k: 'Base', adj: (i) => i },
  { k: 'Optimistic', adj: (i) => ({ ...i, upliftPp: i.upliftPp * 1.5, freqUpliftPct: i.freqUpliftPct * 1.5, attachRate: Math.min(60, i.attachRate * 1.5), noShowPct: i.noShowPct * 0.8 }) },
];

export function run(i: Inputs) {
  const groupOutings = (i.students * i.pctDineMonthly / 100) * i.outingsPerMonth / i.groupSize;
  const existing = groupOutings * i.baseDineoutShare / 100;
  const gross = groupOutings * i.upliftPp / 100 + existing * i.freqUpliftPct / 100;
  const completed = gross * (1 - i.cannibalPct / 100) * (1 - i.noShowPct / 100);
  const revPerBooking = i.billPerGroup * i.revenuePct / 100;
  const preorderPerBooking = (i.attachRate / 100) * i.preorderFee;
  const unit = revPerBooking + preorderPerBooking - i.incentive; // incentive paid only on completed bookings
  const onboardMonthly = (i.partners * i.onboardPerPartner) / Math.max(1, i.amortMonths);
  const variable = completed * unit;
  const campusPilot = variable - i.opsPilot - onboardMonthly;
  const campusScale = variable - i.opsScale - onboardMonthly;
  const beBookingsPilot = unit > 0 ? (i.opsPilot + onboardMonthly) / unit : Infinity;
  const beBookingsScale = unit > 0 ? (i.opsScale + onboardMonthly) / unit : Infinity;
  // Uplift (pp of all group outings) needed to break even at scale, holding other assumptions.
  const perPp = groupOutings / 100 * (1 - i.cannibalPct / 100) * (1 - i.noShowPct / 100) * unit;
  const existingPart = existing * i.freqUpliftPct / 100 * (1 - i.cannibalPct / 100) * (1 - i.noShowPct / 100) * unit;
  const upliftNeededScale = perPp > 0 ? Math.max(0, (i.opsScale + onboardMonthly - existingPart) / perPp) : Infinity;
  const campusesForPlatform = campusScale > 0 ? i.platformFixed / campusScale : Infinity;
  return { groupOutings, existing, gross, completed, revPerBooking, preorderPerBooking, unit, onboardMonthly, variable, campusPilot, campusScale, beBookingsPilot, beBookingsScale, upliftNeededScale, campusesForPlatform, gmv: completed * i.billPerGroup };
}
