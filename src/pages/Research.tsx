import { act, useStore } from '../store';
import type { Research as R } from '../types';

const FIELDS: [keyof R, string, string][] = [
  ['sampleSize', 'Survey sample size (n)', 'e.g. 120'],
  ['pctCoordination', '% struggling with group coordination', 'e.g. 64'],
  ['pctCompareFares', '% who compare ride fares across apps', 'e.g. 71'],
  ['typicalBudget', 'Typical outing budget per person (₹)', 'e.g. 550'],
  ['avgWaitMin', 'Average reported wait after ordering (min)', 'e.g. 22'],
  ['pctPreorderInterest', '% interested in preordering', 'e.g. 48'],
  ['pctWillingToUse', '% willing to use Dineout 360', 'e.g. 58'],
  ['conceptConversion', 'Concept-test booking conversion (%)', 'e.g. 35'],
  ['topNeed', 'Biggest planning pain — top answer and share (slide 1)', 'e.g. Agreeing on where to go (41% of 120)'],
  ['topValued', 'Most valuable feature after the demo — top answer (slide 2)', 'e.g. Meal preordering (38% of 45)'],
  ['usefulnessAvg', 'Average usefulness, 1–5 (slide 4)', 'e.g. 4.1'],
  ['feedbackN', 'Number of concept-test responses', 'e.g. 45'],
  ['researchStamp', 'Source line shown on slides', 'e.g. Google Form, 19–21 Dec, IIT Bombay'],
];

// Suggested Google Form, in two sections. Section A works for anyone on campus; section B only for students who tried the prototype.
export const FORM_A = [
  'Which best describes you? (UG 1st–2nd year / UG 3rd year+ / Master’s / PhD / Other)',
  'How often do you dine out with friends? (Weekly or more / 2–3 times a month / Monthly / Rarely)',
  'What’s the biggest inconvenience you face when planning dinner with friends? (Agreeing on where to go / Different budgets in the group / Coordinating travel and timing / Waiting for food after arriving / Splitting the bill / Finding good offers / Getting a table / Nothing really / Other)',
  'Typical spend per person on a group dinner, including travel (₹)',
  'Do you compare cab/auto/bike fares across apps before leaving campus? (Always / Sometimes / Never)',
  'After you order at a restaurant, how long do you usually wait for food? (<10 min / 10–20 / 20–30 / 30+)',
  'Optional: when choosing a place late at night, would ratings from women diners about comfort and atmosphere (“Preferred by Women”) help you decide? (Very useful / Somewhat / Not useful / Prefer not to say)',
  'How do you split the bill today? (One person pays and others send UPI / Splitwise / Everyone pays separately / Other)',
];
export const FORM_B = [
  'How useful was this experience? (1–5)',
  'Would you use this feature when planning your next restaurant outing? (Definitely / Probably / Not sure / Probably not / Definitely not)',
  'Which feature would you find most valuable? (AI restaurant discovery / Group planning / All-in budget / Ride comparison / Meal preordering / Split Smart bill splitting / ETA-synchronised kitchen)',
  'What was the biggest problem or frustration? (Confusing navigation / Too many steps / Unclear pricing / Lack of trust in estimates / Unnecessary features / Nothing significant / Other)',
  'What would you improve? (optional)',
];

export const QUESTIONS = [
  'In your last group dine-out, how many apps did you use from deciding to paying? Which ones?',
  'What was the hardest part of planning it: choosing the place, agreeing on budget, timing, travel, or splitting?',
  'Do you compare cab/auto/bike fares before leaving campus? How many apps do you check?',
  'Roughly how long did you wait for food after ordering at the table? Did it bother you?',
  'Would you preorder dishes on the way if the restaurant timed them to your arrival? What would stop you?',
  'What’s your usual per-person budget for a group dinner — food only, and including travel?',
  'Concept test: after seeing the prototype, would you plan your next outing with it? (Yes / Maybe / No — and why)',
  'Task test: plan dinner for 4 under ₹600 each. Time to complete, errors, and SUS score.',
];

export default function Research() {
  const r = useStore((s) => s.research);
  const filled = FIELDS.filter(([k]) => r[k]).length;
  return (
    <div className="page doc">
      <h1>Campus research inputs</h1>
      <p className="muted">Enter real IIT Bombay findings here. Values flow into slides 1, 3 and 4 and replace the matching assumptions in the business model. Leave a field empty and the deck shows “Awaiting campus validation”. Nothing here is pre-filled or invented.</p>
      <div className="cardp" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))', gap: 14 }}>
        {FIELDS.map(([k, l, ph]) => <label key={k} className="field">{l}<input value={r[k]} placeholder={ph} onChange={(e) => act.research({ [k]: e.target.value })} /></label>)}
        <label className="field" style={{ gridColumn: '1/-1' }}>Qualitative student quotes (one per line, with consent)<textarea rows={4} value={r.quotes} onChange={(e) => act.research({ quotes: e.target.value })} /></label>
        <label className="field" style={{ gridColumn: '1/-1' }}>Usability / concept-test notes<textarea rows={3} value={r.usabilityNotes} onChange={(e) => act.research({ usabilityNotes: e.target.value })} /></label>
      </div>
      <p className="small muted">{filled}/{FIELDS.length} metrics entered. Stated intent is discounted in the model (e.g. willingness × 0.3) — edit the logic in <code>src/deck/model.ts</code>.</p>
      <button className="btn sm soft" onClick={() => FIELDS.forEach(([k]) => act.research({ [k]: '' }))}>Clear research values</button>
      <h2>Suggested Google Form</h2>
      <p className="small muted">Section A — anyone on campus (problem validation, aim for 100+):</p>
      <ol>{FORM_A.map((q) => <li key={q} style={{ marginBottom: 6 }}>{q}</li>)}</ol>
      <p className="small muted">Section B — only students who tried the prototype (solution validation):</p>
      <ol>{FORM_B.map((q) => <li key={q} style={{ marginBottom: 6 }}>{q}</li>)}</ol>
      <p className="small muted">Responses land in a Google Sheet automatically. Type the key results into the fields above and slides 1–4 update.</p>
      <h2>Interview prompts (optional)</h2>
      <p className="muted small">Kept separate from the prototype. Aim for a random sample across hostels and years, not just friends.</p>
      <ol>{QUESTIONS.map((q) => <li key={q} style={{ marginBottom: 6 }}>{q}</li>)}</ol>
    </div>
  );
}
