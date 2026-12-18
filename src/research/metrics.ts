// Research analytics computation layer. Pure functions over raw rows returned by
// admin_research_data(). Every metric carries its numerator, denominator and definition so the
// dashboard can show exactly how it was calculated. Internal/admin traffic is already excluded by the
// database function unless explicitly requested.

export interface RSession { session_id: string; visitor_id: string; cohort: string | null; device: string | null; first_seen: string; last_seen: string; is_internal?: boolean }
export interface REvent { session_id: string; visitor_id: string; attempt_id: string | null; event_name: string; screen: string | null; restaurant_id: string | null; scenario: string | null; props: Record<string, unknown>; client_ts: string }
export interface RFeedback { session_id: string; visitor_id: string; attempt_key: string; usefulness: number | null; future_use: string | null; valued_feature: string | null; biggest_problem: string | null; problem_other: string | null; improve: string | null; created_at: string }
export interface RPresurvey { session_id: string; visitor_id: string; inconvenience: string; other_text: string | null; created_at: string }
export interface RawData { sessions: RSession[]; events: REvent[]; feedback: RFeedback[]; presurvey: RPresurvey[]; generated_at?: string }
export interface Filters { from?: string; to?: string; cohort?: string; completion?: 'all' | 'completed' | 'incomplete' }

export interface Ratio { n: number; d: number; pct: number | null; def: string }
const ratio = (n: number, d: number, def: string): Ratio => ({ n, d, pct: d ? n / d : null, def });
export const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Wilson score interval (95%) for a proportion — honest error bars for small samples. */
export function wilson(n: number, d: number): [number, number] | null {
  if (!d) return null; const z = 1.96, p = n / d, den = 1 + z * z / d;
  const c = (p + z * z / (2 * d)) / den, h = (z * Math.sqrt(p * (1 - p) / d + z * z / (4 * d * d))) / den;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
export const qualifier = (d: number) => (d < 10 ? 'very small sample — anecdotal only' : d < 30 ? 'small sample — directional, not conclusive' : d < 100 ? 'moderate sample' : '');

export const FEATURE_LABEL: Record<string, string> = { ai_discovery: 'AI restaurant discovery', group_planning: 'Group planning', all_in_budget: 'All-in budget', ride_comparison: 'Ride comparison', meal_preorder: 'Meal preordering', eta_kitchen: 'ETA-synchronised kitchen', split_smart: 'Split Smart' };
/** "Actually used" = the action that shows the feature was used, not merely viewed. Aligned with the survey's feature list. */
export const FEATURE_USE_EVENT: Record<string, string> = { ai_discovery: 'ai_query_submitted', group_planning: 'group_vote_submitted', all_in_budget: 'private_budget_guard_enabled', ride_comparison: 'ride_option_selected', meal_preorder: 'preorder_submitted', eta_kitchen: 'eta_delay_simulated', split_smart: 'payment_summary_shared' };
export const NEED_LABEL: Record<string, string> = { agreeing_place: 'Agreeing on where to go', budget_differences: 'Different budgets in the group', travel_timing: 'Coordinating travel and timing', waiting_food: 'Waiting for food after arriving', splitting_bill: 'Splitting the bill', finding_offers: 'Finding good offers', booking_table: 'Getting a table', nothing: 'Nothing really', other: 'Something else' };
export const FUTURE_LABEL: Record<string, string> = { definitely: 'Definitely', probably: 'Probably', not_sure: 'Not sure', probably_not: 'Probably not', definitely_not: 'Definitely not' };
export const PROBLEM_LABEL: Record<string, string> = { confusing_navigation: 'Confusing navigation', too_many_steps: 'Too many steps', unclear_pricing: 'Unclear pricing', distrust_estimates: 'Lack of trust in estimates', unnecessary_features: 'Unnecessary features', nothing_significant: 'Nothing significant', other: 'Other' };

export const FUNNEL: { key: string; label: string; test: (ev: Set<string>) => boolean }[] = [
  { key: 'opened', label: 'Opened (consented)', test: () => true },
  { key: 'started', label: 'Started challenge', test: (e) => e.has('test_started') },
  { key: 'discovery', label: 'Used discovery', test: (e) => e.has('ai_query_submitted') || e.has('restaurant_recommended') || e.has('restaurant_selected') },
  { key: 'selected', label: 'Selected restaurant', test: (e) => e.has('restaurant_selected') },
  { key: 'booked', label: 'Confirmed demo reservation', test: (e) => e.has('demo_reservation_confirmed') },
  { key: 'rides', label: 'Viewed ride comparison', test: (e) => e.has('ride_comparison_viewed') },
  { key: 'preordered', label: 'Preordered', test: (e) => e.has('preorder_submitted') },
  { key: 'completed', label: 'Completed task', test: (e) => e.has('journey_completed') },
];

const ts = (s: string) => new Date(s).getTime();

export function compute(raw: RawData, f: Filters = {}) {
  const from = f.from ? ts(f.from) : -Infinity, to = f.to ? ts(f.to) + 86_399_999 : Infinity;
  const evBySession = new Map<string, REvent[]>();
  for (const e of raw.events) { const t = ts(e.client_ts); if (t < from || t > to) continue; (evBySession.get(e.session_id) ?? evBySession.set(e.session_id, []).get(e.session_id)!).push(e); }
  const names = (sid: string) => new Set((evBySession.get(sid) ?? []).map((e) => e.event_name));
  let sessions = raw.sessions.filter((s) => evBySession.has(s.session_id));
  if (f.cohort && f.cohort !== 'all') sessions = sessions.filter((s) => (s.cohort ?? 'unspecified') === f.cohort);
  if (f.completion === 'completed') sessions = sessions.filter((s) => names(s.session_id).has('journey_completed'));
  if (f.completion === 'incomplete') sessions = sessions.filter((s) => names(s.session_id).has('test_started') && !names(s.session_id).has('journey_completed'));
  const sids = new Set(sessions.map((s) => s.session_id));
  const events = raw.events.filter((e) => sids.has(e.session_id) && ts(e.client_ts) >= from && ts(e.client_ts) <= to);
  const feedback = raw.feedback.filter((x) => sids.has(x.session_id));
  const presurvey = raw.presurvey.filter((x) => sids.has(x.session_id));
  const S = sessions.length;
  const sessWith = (name: string) => sessions.filter((s) => names(s.session_id).has(name)).length;

  const visitors = new Set(sessions.map((s) => s.visitor_id));
  const testers = new Set(events.filter((e) => e.event_name === 'test_started').map((e) => e.visitor_id));
  const started = new Map<string, number>(); const completed = new Map<string, number>();
  for (const e of events) {
    if (!e.attempt_id) continue;
    if (e.event_name === 'test_started') started.set(e.attempt_id, Math.min(started.get(e.attempt_id) ?? Infinity, ts(e.client_ts)));
    if (e.event_name === 'journey_completed') completed.set(e.attempt_id, ts(e.client_ts));
  }
  const completedStarted = [...completed.keys()].filter((a) => started.has(a));
  const completionTimes = completedStarted.map((a) => (completed.get(a)! - started.get(a)!) / 1000);
  const durations = sessions.map((s) => { const xs = (evBySession.get(s.session_id) ?? []).map((e) => ts(e.client_ts)); return xs.length ? (Math.max(...xs) - Math.min(...xs)) / 1000 : 0; });
  const startedSessions = sessions.filter((s) => names(s.session_id).has('test_started'));

  const fbAnswered = (k: keyof RFeedback) => feedback.filter((x) => x[k] !== null && x[k] !== '');
  const dist = (k: keyof RFeedback, keys: string[]) => keys.map((key) => ({ key, n: feedback.filter((x) => String(x[k]) === key).length }));
  const useful = fbAnswered('usefulness').map((x) => Number(x.usefulness));
  const fut = fbAnswered('future_use');
  const likely = fut.filter((x) => x.future_use === 'definitely' || x.future_use === 'probably').length;
  const valuedAns = fbAnswered('valued_feature');

  const featureUse = Object.keys(FEATURE_USE_EVENT).map((k) => ({ key: k, label: FEATURE_LABEL[k], ...ratio(sessWith(FEATURE_USE_EVENT[k]), S, `sessions with ${FEATURE_USE_EVENT[k]} ÷ consented sessions`) }));
  const respondentSids = new Set(valuedAns.map((x) => x.session_id));
  const sayDo = Object.keys(FEATURE_USE_EVENT).map((k) => ({
    key: k, label: FEATURE_LABEL[k],
    say: ratio(valuedAns.filter((x) => x.valued_feature === k).length, valuedAns.length, 'respondents naming it most valuable ÷ respondents answering Q3'),
    doAll: ratio(sessWith(FEATURE_USE_EVENT[k]), S, `sessions with ${FEATURE_USE_EVENT[k]} ÷ consented sessions`),
    doResp: ratio([...respondentSids].filter((sid) => names(sid).has(FEATURE_USE_EVENT[k])).length, respondentSids.size, 'Q3 respondents whose session used it ÷ Q3 respondents'),
  }));

  // Strict funnel: a session counts at a stage only if it also reached every earlier stage.
  const funnel = FUNNEL.map((st, i) => {
    const strict = sessions.filter((s) => { const e = names(s.session_id); return FUNNEL.slice(0, i + 1).every((x) => x.test(e)); }).length;
    const loose = sessions.filter((s) => st.test(names(s.session_id))).length;
    return { key: st.key, label: st.label, n: strict, loose };
  }).map((x, i, arr) => ({ ...x, ofFirst: arr[0].n ? x.n / arr[0].n : null, ofPrev: i && arr[i - 1].n ? x.n / arr[i - 1].n : null }));

  const pair = (a: string, b: string, label: string) => { const sa = sessWith(a); const sb = sessions.filter((s) => { const e = names(s.session_id); return e.has(a) && e.has(b); }).length; return { label, started: sa, finished: sb, abandonment: sa ? 1 - sb / sa : null, def: `1 − (sessions with ${a} and ${b}) ÷ (sessions with ${a})` }; };
  const errors = events.filter((e) => e.event_name === 'app_error').length;

  const sessionRows = sessions.map((s) => {
    const ev = (evBySession.get(s.session_id) ?? []).sort((a, b) => ts(a.client_ts) - ts(b.client_ts));
    const stepEv = ['restaurant_selected', 'demo_reservation_confirmed', 'ride_option_selected', 'preorder_submitted'];
    const done = stepEv.filter((x) => ev.some((e) => e.event_name === x));
    const lastStep = [...ev].reverse().find((e) => stepEv.includes(e.event_name))?.event_name ?? null;
    return { id: s.session_id.slice(0, 8), start: ev[0]?.client_ts ?? s.first_seen, duration: ev.length ? (ts(ev[ev.length - 1].client_ts) - ts(ev[0].client_ts)) / 1000 : 0,
      scenario: ev.some((e) => e.event_name === 'test_started') ? 'challenge' : 'explore', steps: done.length, lastStep, completed: ev.some((e) => e.event_name === 'journey_completed'),
      feedback: feedback.some((x) => x.session_id === s.session_id), errors: ev.filter((e) => e.event_name === 'app_error').length, cohort: s.cohort, device: s.device };
  }).sort((a, b) => ts(b.start) - ts(a.start));

  const byDay = new Map<string, { sessions: number; completed: number }>();
  for (const r of sessionRows) { const d = r.start.slice(0, 10); const v = byDay.get(d) ?? { sessions: 0, completed: 0 }; v.sessions++; if (r.completed) v.completed++; byDay.set(d, v); }

  const usefulByCompletion = (done: boolean) => { const xs = feedback.filter((x) => x.usefulness !== null && names(x.session_id).has('journey_completed') === done).map((x) => Number(x.usefulness)); return { n: xs.length, mean: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null }; };

  return {
    empty: S === 0 && feedback.length === 0 && presurvey.length === 0,
    S, visitors: visitors.size, testers: testers.size,
    started: started.size, completed: completedStarted.length,
    completionRate: ratio(completedStarted.length, started.size, 'task attempts with journey_completed ÷ task attempts with test_started'),
    medianCompletionSec: median(completionTimes), medianSessionSec: median(durations),
    aiQueries: events.filter((e) => e.event_name === 'ai_query_submitted').length,
    aiSessions: ratio(sessWith('ai_query_submitted'), S, 'sessions with ai_query_submitted ÷ consented sessions'),
    selection: ratio(sessions.filter((s) => FUNNEL[2].test(names(s.session_id)) && names(s.session_id).has('restaurant_selected')).length, sessions.filter((s) => FUNNEL[2].test(names(s.session_id))).length, 'sessions selecting a restaurant ÷ sessions using discovery'),
    booking: ratio(sessions.filter((s) => names(s.session_id).has('reservation_started') && names(s.session_id).has('demo_reservation_confirmed')).length, sessWith('reservation_started'), 'sessions confirming a demo reservation ÷ sessions opening the booking screen'),
    bookingOfStarters: ratio(startedSessions.filter((s) => names(s.session_id).has('demo_reservation_confirmed')).length, startedSessions.length, 'challenge sessions confirming a demo reservation ÷ challenge sessions'),
    rides: ratio(sessions.filter((s) => names(s.session_id).has('demo_reservation_confirmed') && names(s.session_id).has('ride_comparison_viewed')).length, sessWith('demo_reservation_confirmed'), 'booked sessions viewing ride comparison ÷ booked sessions'),
    preorder: ratio(sessions.filter((s) => names(s.session_id).has('demo_reservation_confirmed') && names(s.session_id).has('preorder_submitted')).length, sessWith('demo_reservation_confirmed'), 'booked sessions submitting a preorder ÷ booked sessions'),
    abandonment: [pair('ai_assistant_opened', 'ai_query_submitted', 'AI assistant'), pair('group_created', 'group_vote_submitted', 'Plan Together'), pair('reservation_started', 'demo_reservation_confirmed', 'Booking'), pair('ride_comparison_viewed', 'ride_option_selected', 'Ride comparison'), pair('menu_opened', 'preorder_submitted', 'Preorder')],
    errors, errorsPerSession: S ? errors / S : null, sessionsWithErrors: sessions.filter((s) => names(s.session_id).has('app_error')).length,
    funnel, featureUse, sayDo,
    feedbackN: feedback.length,
    usefulness: { dist: [1, 2, 3, 4, 5].map((k) => ({ key: String(k), n: useful.filter((x) => x === k).length })), n: useful.length, mean: useful.length ? useful.reduce((a, b) => a + b, 0) / useful.length : null },
    usefulCompleted: usefulByCompletion(true), usefulIncomplete: usefulByCompletion(false),
    futureUse: { dist: dist('future_use', Object.keys(FUTURE_LABEL)), n: fut.length, likely: ratio(likely, fut.length, '(Definitely + Probably) ÷ respondents answering Q2') },
    valued: { dist: dist('valued_feature', Object.keys(FEATURE_LABEL)), n: valuedAns.length },
    problems: { dist: dist('biggest_problem', Object.keys(PROBLEM_LABEL)), n: fbAnswered('biggest_problem').length },
    openText: feedback.filter((x) => x.improve || x.problem_other).map((x) => ({ text: [x.problem_other, x.improve].filter(Boolean).join(' — '), completed: names(x.session_id).has('journey_completed'), at: x.created_at })),
    needs: { dist: Object.keys(NEED_LABEL).map((k) => ({ key: k, n: presurvey.filter((x) => x.inconvenience === k).length })), n: presurvey.length, other: presurvey.filter((x) => x.other_text).map((x) => x.other_text!) },
    sessionRows, byDay: [...byDay.entries()].sort().map(([day, v]) => ({ day, ...v })),
    cohorts: Array.from(new Set(raw.sessions.map((s) => s.cohort ?? 'unspecified'))),
  };
}
export type Metrics = ReturnType<typeof compute>;

export const pct = (x: number | null | undefined, digits = 0) => (x === null || x === undefined ? '—' : `${(x * 100).toFixed(digits)}%`);
export const secs = (x: number | null) => (x === null ? '—' : x < 60 ? `${Math.round(x)} s` : `${Math.floor(x / 60)} min ${Math.round(x % 60)} s`);

/** Calculated (never hard-coded) findings, each with its sample size and a confidence qualifier. */
export function findings(m: Metrics) {
  const out: { text: string; n: number; ci?: [number, number] | null; note: string }[] = [];
  const add = (text: string, n: number, d: number, ci = true) => out.push({ text, n: d, ci: ci ? wilson(n, d) : null, note: qualifier(d) });
  if (m.started) add(`${pct(m.bookingOfStarters.pct)} of consented test starters completed the restaurant booking step (${m.bookingOfStarters.n} of ${m.bookingOfStarters.d}).`, m.bookingOfStarters.n, m.bookingOfStarters.d);
  if (m.started) add(`${pct(m.completionRate.pct)} of challenge attempts completed all four steps (${m.completed} of ${m.started}); median time ${secs(m.medianCompletionSec)}.`, m.completed, m.started);
  if (m.preorder.d) add(`${pct(m.preorder.pct)} of testers who made a demo booking went on to preorder (${m.preorder.n} of ${m.preorder.d}).`, m.preorder.n, m.preorder.d);
  if (m.needs.n) { const top = [...m.needs.dist].sort((a, b) => b.n - a.n)[0]; add(`Most-cited planning pain before seeing the product: “${NEED_LABEL[top.key]}” — ${pct(top.n / m.needs.n)} of ${m.needs.n} respondents.`, top.n, m.needs.n); }
  if (m.usefulness.n) out.push({ text: `Average usefulness ${m.usefulness.mean!.toFixed(2)} / 5 from ${m.usefulness.n} ratings${m.usefulCompleted.n && m.usefulIncomplete.n ? ` (completed: ${m.usefulCompleted.mean!.toFixed(2)}, n=${m.usefulCompleted.n}; not completed: ${m.usefulIncomplete.mean!.toFixed(2)}, n=${m.usefulIncomplete.n})` : ''}.`, n: m.usefulness.n, note: qualifier(m.usefulness.n) });
  if (m.futureUse.n) add(`${pct(m.futureUse.likely.pct)} say they would probably or definitely use it for their next outing (${m.futureUse.likely.n} of ${m.futureUse.n}).`, m.futureUse.likely.n, m.futureUse.n);
  const gaps = m.sayDo.filter((x) => x.say.d && x.doResp.d).map((x) => ({ ...x, gap: (x.say.pct ?? 0) - (x.doResp.pct ?? 0) })).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  if (gaps[0] && Math.abs(gaps[0].gap) >= 0.1) { const g = gaps[0]; out.push({ text: `Say vs do — ${g.label}: ${pct(g.say.pct)} of respondents call it most valuable, while ${pct(g.doResp.pct)} of the same respondents actually used it.`, n: g.say.d, note: qualifier(g.say.d) }); }
  if (m.problems.n) { const top = [...m.problems.dist].filter((x) => x.key !== 'nothing_significant').sort((a, b) => b.n - a.n)[0]; if (top?.n) add(`Most frequent friction: “${PROBLEM_LABEL[top.key]}” (${top.n} of ${m.problems.n} answering).`, top.n, m.problems.n); }
  const worst = [...m.abandonment].filter((x) => x.started >= 3 && x.abandonment !== null).sort((a, b) => b.abandonment! - a.abandonment!)[0];
  if (worst) add(`Highest feature drop-off: ${worst.label} — ${pct(worst.abandonment)} of sessions that opened it didn’t finish (${worst.started - worst.finished} of ${worst.started}).`, worst.started - worst.finished, worst.started);
  if (m.S) out.push({ text: `${m.errors} app error(s) recorded across ${m.S} sessions (${m.sessionsWithErrors} session(s) affected).`, n: m.S, note: '' });
  return out;
}

// ---------------- exports ----------------
const csvCell = (v: unknown) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = (rows: Record<string, unknown>[]) => rows.length ? [Object.keys(rows[0]).join(','), ...rows.map((r) => Object.values(r).map(csvCell).join(','))].join('\n') : '';

export function feedbackCsv(raw: RawData, m: Metrics) {
  const completed = new Set(raw.events.filter((e) => e.event_name === 'journey_completed').map((e) => e.session_id));
  return toCsv(raw.feedback.map((x) => ({ session: x.session_id.slice(0, 8), submitted_at: x.created_at, task_completed: completed.has(x.session_id), usefulness: x.usefulness, future_use: x.future_use, most_valued: x.valued_feature, biggest_problem: x.biggest_problem, problem_other: x.problem_other, improve: x.improve }))) || (m && '');
}
export function metricsCsv(m: Metrics) {
  const rows: Record<string, unknown>[] = [
    { metric: 'Consented sessions', value: m.S, numerator: '', denominator: '', definition: 'sessions with at least one consented event' },
    { metric: 'Anonymous visitors (approx.)', value: m.visitors, numerator: '', denominator: '', definition: 'distinct browser IDs — not verified people' },
    { metric: 'Unique testers (approx.)', value: m.testers, numerator: '', denominator: '', definition: 'distinct browser IDs with test_started' },
    { metric: 'Task attempts started', value: m.started, numerator: '', denominator: '', definition: 'distinct attempt_id with test_started' },
    { metric: 'Task attempts completed', value: m.completed, numerator: '', denominator: '', definition: 'started attempts with journey_completed' },
    ...([['Completion rate', m.completionRate], ['AI usage', m.aiSessions], ['Restaurant selection conversion', m.selection], ['Demo booking conversion', m.booking], ['Booking step (of challenge starters)', m.bookingOfStarters], ['Ride comparison usage', m.rides], ['Preorder adoption', m.preorder], ['Likely to use', m.futureUse.likely]] as [string, Ratio][]).map(([k, r]) => ({ metric: k, value: r.pct === null ? '' : r.pct.toFixed(4), numerator: r.n, denominator: r.d, definition: r.def })),
    { metric: 'Median completion time (s)', value: m.medianCompletionSec ?? '', numerator: '', denominator: m.completed, definition: 'median(journey_completed − test_started) per completed attempt' },
    { metric: 'Median session time (s)', value: m.medianSessionSec ?? '', numerator: '', denominator: m.S, definition: 'median(last − first event) per session' },
    { metric: 'Average usefulness (1–5)', value: m.usefulness.mean?.toFixed(3) ?? '', numerator: '', denominator: m.usefulness.n, definition: 'mean of answered Q1' },
    { metric: 'Errors per session', value: m.errorsPerSession?.toFixed(3) ?? '', numerator: m.errors, denominator: m.S, definition: 'app_error events ÷ sessions' },
    ...m.funnel.map((f) => ({ metric: `Funnel: ${f.label}`, value: f.n, numerator: f.n, denominator: m.funnel[0].n, definition: 'strict: reached this and every earlier stage' })),
    ...m.featureUse.map((f) => ({ metric: `Feature used: ${f.label}`, value: f.pct?.toFixed(4) ?? '', numerator: f.n, denominator: f.d, definition: f.def })),
    ...m.sayDo.map((f) => ({ metric: `Stated most valuable: ${f.label}`, value: f.say.pct?.toFixed(4) ?? '', numerator: f.say.n, denominator: f.say.d, definition: f.say.def })),
    ...m.abandonment.map((a) => ({ metric: `Abandonment: ${a.label}`, value: a.abandonment?.toFixed(4) ?? '', numerator: a.started - a.finished, denominator: a.started, definition: a.def })),
    ...m.needs.dist.map((x) => ({ metric: `Need: ${NEED_LABEL[x.key]}`, value: x.n, numerator: x.n, denominator: m.needs.n, definition: 'pre-survey answers' })),
  ];
  return toCsv(rows);
}

export function summaryMarkdown(m: Metrics, f: Filters) {
  const L: string[] = [];
  L.push('# Dineout 360 — campus test research summary', '', `Generated ${new Date().toLocaleString()} • filters: ${JSON.stringify(f)}`, '');
  L.push('## Sample', `- Consented sessions: ${m.S} (anonymous visitors ≈ ${m.visitors}; browser IDs are not verified individuals)`, `- Challenge attempts: ${m.started} started, ${m.completed} completed`, `- Feedback responses: ${m.feedbackN}; need-question responses: ${m.needs.n}`, '');
  L.push('## Engagement', `- Completion rate: ${pct(m.completionRate.pct)} (${m.completionRate.n}/${m.completionRate.d})`, `- Median time to complete: ${secs(m.medianCompletionSec)}; median session: ${secs(m.medianSessionSec)}`, `- AI queries: ${m.aiQueries}; sessions using AI: ${pct(m.aiSessions.pct)} (${m.aiSessions.n}/${m.aiSessions.d})`, `- Demo booking conversion: ${pct(m.booking.pct)} (${m.booking.n}/${m.booking.d}); preorder adoption: ${pct(m.preorder.pct)} (${m.preorder.n}/${m.preorder.d}); ride comparison: ${pct(m.rides.pct)} (${m.rides.n}/${m.rides.d})`, '');
  L.push('## Funnel (strict, sessions)', ...m.funnel.map((x) => `- ${x.label}: ${x.n}${x.ofFirst !== null ? ` (${pct(x.ofFirst)})` : ''}`), '');
  L.push('## Ratings', `- Usefulness: mean ${m.usefulness.mean?.toFixed(2) ?? '—'} (n=${m.usefulness.n}); distribution ${m.usefulness.dist.map((d) => `${d.key}:${d.n}`).join(' ')}`, `- Likely to use: ${pct(m.futureUse.likely.pct)} (n=${m.futureUse.n})`, '');
  L.push('## Say vs do', ...m.sayDo.map((x) => `- ${x.label}: said most valuable ${pct(x.say.pct)} (n=${x.say.d}) • used by respondents ${pct(x.doResp.pct)} (n=${x.doResp.d}) • used by all sessions ${pct(x.doAll.pct)} (n=${x.doAll.d})`), '');
  L.push('## Friction', ...m.problems.dist.filter((d) => d.n).map((d) => `- ${PROBLEM_LABEL[d.key]}: ${d.n}`), ...m.abandonment.map((a) => `- ${a.label} drop-off: ${pct(a.abandonment)} (${a.started - a.finished}/${a.started})`), '');
  L.push('## Original need (asked before using the prototype)', ...m.needs.dist.filter((d) => d.n).map((d) => `- ${NEED_LABEL[d.key]}: ${d.n} (${pct(d.n / m.needs.n)})`), '');
  L.push('## Qualitative', ...m.openText.slice(0, 30).map((t) => `- “${t.text}”${t.completed ? ' (completed task)' : ''}`), '');
  L.push('## Findings', ...findings(m).map((x) => `- ${x.text}${x.ci ? ` [95% CI ${pct(x.ci[0])}–${pct(x.ci[1])}]` : ''}${x.note ? ` — ${x.note}` : ''}`), '');
  L.push('## Measurement limitations', '- Self-selected, consented IIT Bombay sample; not representative of all students.', '- Visitors are counted by browser ID: one person on two devices counts twice; cleared storage creates a new ID.', '- The prototype simulates restaurants, prices, rides and bookings; behaviour in a demo is not commercial adoption.', '- Stated intent (“would use”) typically overstates real behaviour.', '- Team and admin sessions are excluded via an internal flag; any untagged team testing would still be counted.');
  return L.join('\n');
}
