// Public student test: welcome + consent → optional need question → task choice → the real prototype,
// with an optional challenge tracker and an in-app feedback survey. Research results are never shown here.

import { CheckCircle2, ChevronDown, ChevronUp, Circle, Flag, Info, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Phone from '../customer/Phone';
import { Photo } from '../customer/ui';
import { HERO_PHOTO } from '../data/photos';
import { act, activeTicket, clock, getState, useStore } from '../store';
import {
  STEPS, endAttempt, enableTracking, flush, getAttempt, getProfile, getSession, getVersion, lastSendError, reportError, researchConfigured,
  setScreen, startAttempt, submitFeedback, submitPresurvey, subscribe, track, updateProfile, type Cohort, type FeedbackAnswers,
} from './track';

const useResearch = () => { useSyncExternalStore(subscribe, getVersion); return { profile: getProfile(), attempt: getAttempt() }; };

/** Stable per-visitor shuffle, so option order can't bias every respondent the same way. */
function shuffled<T>(items: T[], seed: string, fixedTail = 0): T[] {
  const head = items.slice(0, items.length - fixedTail); const tail = items.slice(items.length - fixedTail);
  let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const out = [...head];
  for (let i = out.length - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = h % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return [...out, ...tail];
}

export const NEEDS: [string, string][] = [
  ['agreeing_place', 'Agreeing on where to go'], ['budget_differences', 'Different budgets in the group'], ['travel_timing', 'Coordinating travel and timing'],
  ['waiting_food', 'Waiting for food after arriving'], ['splitting_bill', 'Splitting the bill'], ['finding_offers', 'Finding good offers'],
  ['booking_table', 'Getting a table'], ['nothing', 'Nothing really bothers me'], ['other', 'Something else'],
];
export const COHORTS: [Cohort, string][] = [['ug_1_2', 'UG, 1st–2nd year'], ['ug_3_plus', 'UG, 3rd year+'], ['pg', 'Master’s'], ['phd', 'PhD'], ['other', 'Other']];
export const FUTURE: [string, string][] = [['definitely', 'Definitely'], ['probably', 'Probably'], ['not_sure', 'Not sure'], ['probably_not', 'Probably not'], ['definitely_not', 'Definitely not']];
export const FEATURES: [string, string][] = [['ai_discovery', 'AI restaurant discovery'], ['group_planning', 'Group planning'], ['all_in_budget', 'All-in budget'], ['ride_comparison', 'Ride comparison'], ['meal_preorder', 'Meal preordering'], ['eta_kitchen', 'ETA-synchronised kitchen'], ['split_smart', 'Split Smart']];
export const PROBLEMS: [string, string][] = [['confusing_navigation', 'Confusing navigation'], ['too_many_steps', 'Too many steps'], ['unclear_pricing', 'Unclear pricing'], ['distrust_estimates', 'Lack of trust in estimates'], ['unnecessary_features', 'Unnecessary features'], ['nothing_significant', 'Nothing significant'], ['other', 'Other']];

function Onboarding() {
  const { profile } = useResearch();
  const [stage, setStage] = useState<'welcome' | 'need' | 'task'>(profile.consent ? (profile.consent === 'granted' && !profile.presurveyDone ? 'need' : 'task') : 'welcome');
  const [need, setNeed] = useState<string | null>(null);
  const [other, setOther] = useState('');
  const [cohort, setCohort] = useState<Cohort | null>(profile.cohort);
  const [busy, setBusy] = useState(false);
  const needs = useMemo(() => shuffled(NEEDS, profile.visitorId, 2), [profile.visitorId]);

  const consent = (yes: boolean) => {
    updateProfile({ consent: yes ? 'granted' : 'declined' });
    if (yes) { track('research_consent_granted'); track('prototype_opened'); setStage('need'); } else setStage('task');
  };
  const sendNeed = async () => {
    setBusy(true);
    updateProfile({ cohort });
    try { if (need) await submitPresurvey(need, need === 'other' ? other : ''); else updateProfile({ presurveyDone: true }); } catch (e) { reportError(e); updateProfile({ presurveyDone: true }); }
    setBusy(false); setStage('task');
  };
  const begin = (mode: 'challenge' | 'explore') => { startAttempt(mode); updateProfile({ onboarded: true }); act.go(mode === 'challenge' ? 'home' : 'home'); };

  return (
    <div className="onb">
      {stage === 'welcome' && (
        <div className="onb-in">
          <Photo src={HERO_PHOTO} alt="Friends at a restaurant" h={190} radius={22} />
          <div className="onb-kick"><Sparkles size={13} />Dineout 360 • student test</div>
          <h2>Help shape the future of dining out on campus.</h2>
          <p>We’re testing a new Swiggy Dineout experience built around college students. Explore the prototype and tell us what works.</p>
          <div className="onb-note"><Info size={15} /><span>A student-made concept for Swiggy Food for Thought 2.0 — <b>not an official Swiggy service</b>. Restaurants, prices, rides and bookings are simulated. Nothing is really booked or charged.</span></div>
          <div className="onb-data">
            <div className="b row" style={{ gap: 6 }}><ShieldCheck size={15} color="var(--green)" />If you agree, we collect only:</div>
            <ul>
              <li>Anonymous interactions — which screens and buttons you use, timings, errors</li>
              <li>Answers you choose to give in two short, optional questionnaires</li>
            </ul>
            <div className="xs muted">No name, phone, email or location. We never store what you type to the AI. A random ID kept in this browser links your visit; withdraw anytime from “About this research”.</div>
          </div>
          <button className="btn block" onClick={() => consent(true)}>I agree — take part</button>
          <button className="btn soft block" style={{ marginTop: 8 }} onClick={() => consent(false)}>No thanks, just explore</button>
        </div>
      )}
      {stage === 'need' && (
        <div className="onb-in">
          <div className="onb-kick">Optional • 1 question</div>
          <h3>What’s the biggest inconvenience you face when planning dinner with friends?</h3>
          <div className="col" style={{ gap: 7, marginTop: 10 }}>
            {needs.map(([k, l]) => <button key={k} className={`opt-btn ${need === k ? 'on' : ''}`} onClick={() => setNeed(k)}>{need === k ? <CheckCircle2 size={16} /> : <Circle size={16} />}{l}</button>)}
          </div>
          {need === 'other' && <input className="onb-text" maxLength={200} value={other} onChange={(e) => setOther(e.target.value)} placeholder="In a few words (please no personal details)" />}
          <div className="b small" style={{ marginTop: 16 }}>Which best describes you? <span className="muted">(optional)</span></div>
          <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>{COHORTS.map(([k, l]) => <button key={k} className={`chip ${cohort === k ? 'on' : ''}`} onClick={() => setCohort(cohort === k ? null : k)}>{l}</button>)}</div>
          <button className="btn block" style={{ marginTop: 18 }} disabled={busy} onClick={sendNeed}>{busy ? 'Saving…' : need ? 'Continue' : 'Skip'}</button>
        </div>
      )}
      {stage === 'task' && (
        <div className="onb-in">
          <div className="onb-kick"><Flag size={13} />Your goal</div>
          <h3>You’re planning dinner for four friends near IIT Bombay.</h3>
          <p>Your restaurant budget is <b>₹600 per person</b>. Discover a restaurant, compare travel options, make a demo reservation and try preordering food.</p>
          <ol className="onb-steps">{STEPS.map((s) => <li key={s.key}><b>{s.label}</b><span className="xs muted">{s.hint}</span></li>)}</ol>
          <div className="xs muted" style={{ margin: '6px 0 14px' }}>There are no right answers — skip, go back or stop whenever you like. We’re testing the product, not you.</div>
          <button className="btn block" onClick={() => begin('challenge')}>Start challenge</button>
          <button className="btn soft block" style={{ marginTop: 8 }} onClick={() => begin('explore')}>Explore freely</button>
        </div>
      )}
    </div>
  );
}

function TaskBar({ onFeedback }: { onFeedback: (why: 'done' | 'stopped' | 'explore') => void }) {
  const { attempt } = useResearch();
  const [open, setOpen] = useState(false);
  if (!attempt) return null;
  const done = STEPS.filter((s) => attempt.steps[s.key]).length;
  if (attempt.mode === 'explore' || attempt.endedAt) return (
    <div className="taskbar">
      <span className="xs b" style={{ flex: 1 }}>{attempt.mode === 'explore' ? 'Exploring freely' : attempt.completedAt ? 'Challenge complete ✓' : 'Challenge stopped'}</span>
      {!attempt.completedAt && attempt.mode === 'explore' && <button className="tb-btn" onClick={() => startAttempt('challenge')}>Try the challenge</button>}
      <button className="tb-btn on" onClick={() => onFeedback('explore')}>Give feedback</button>
    </div>
  );
  return (
    <div className={`taskbar ${open ? 'open' : ''}`}>
      <button className="row" style={{ flex: 1, gap: 8, textAlign: 'left' }} onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="tb-ring" style={{ ['--p' as string]: `${(done / STEPS.length) * 100}%` }}><b>{done}</b></span>
        <span className="xs b">Challenge • {done} of {STEPS.length}{attempt.completedAt ? ' — done!' : ''}</span>
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {open && (
        <div className="tb-panel">
          {STEPS.map((s) => <div key={s.key} className={`tb-step ${attempt.steps[s.key] ? 'done' : ''}`}>{attempt.steps[s.key] ? <CheckCircle2 size={15} /> : <Circle size={15} />}<span><b>{s.label}</b><br /><span className="xs muted">{s.hint}</span></span></div>)}
          <div className="row" style={{ gap: 6, marginTop: 8 }}>
            {attempt.completedAt ? <button className="btn sm" onClick={() => onFeedback('done')}>Give feedback</button>
              : <button className="btn sm soft" onClick={() => { endAttempt('abandoned'); setOpen(false); onFeedback('stopped'); }}>Stop challenge</button>}
            <button className="btn sm soft" onClick={() => setOpen(false)}>Hide</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Feedback({ why, onClose }: { why: 'done' | 'stopped' | 'explore'; onClose: () => void }) {
  const { profile } = useResearch();
  const [a, setA] = useState<FeedbackAnswers>({ usefulness: null, future_use: null, valued_feature: null, biggest_problem: null, problem_other: '', improve: '' });
  const [okConsent, setOkConsent] = useState(profile.consent === 'granted');
  const [state, setState] = useState<'form' | 'sending' | 'error' | 'thanks'>('form');
  const [err, setErr] = useState('');
  const features = useMemo(() => shuffled(FEATURES, profile.visitorId + 'f'), [profile.visitorId]);
  const problems = useMemo(() => shuffled(PROBLEMS, profile.visitorId + 'p', 2), [profile.visitorId]);
  const set = (p: Partial<FeedbackAnswers>) => setA({ ...a, ...p });
  const send = async () => {
    if (!okConsent) return;
    if (profile.consent !== 'granted') { updateProfile({ consent: 'granted' }); track('research_consent_granted'); }
    setState('sending');
    try { await submitFeedback(a); setState('thanks'); }
    catch (e) { setErr(researchConfigured ? 'We couldn’t save your answers. Check your connection and try again.' : 'The research database isn’t connected on this copy of the prototype, so answers can’t be saved.'); reportError(e); setState('error'); }
  };
  const Choice = ({ opts, val, on }: { opts: [string, string][]; val: string | null; on: (v: string | null) => void }) => (
    <div className="row wrap" style={{ gap: 6 }}>{opts.map(([k, l]) => <button key={k} className={`chip ${val === k ? 'on' : ''}`} aria-pressed={val === k} onClick={() => on(val === k ? null : k)}>{l}</button>)}</div>
  );
  if (state === 'thanks') return (
    <div className="sheet-bg"><div className="sheet" style={{ textAlign: 'center', padding: '28px 20px' }}>
      <div style={{ fontSize: 40 }}>🙏</div>
      <div className="b" style={{ fontSize: 19, marginTop: 6 }}>Thank you!</div>
      <p className="small muted">Your answers were saved anonymously. They’ll directly shape what we build next.</p>
      <button className="btn block" onClick={onClose}>Keep exploring</button>
    </div></div>
  );
  return (
    <div className="sheet-bg">
      <div className="sheet fb">
        <div className="between"><div className="b" style={{ fontSize: 17 }}>{why === 'done' ? 'Nice — challenge complete!' : 'Before you go…'}</div><button onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="xs muted" style={{ marginBottom: 6 }}>5 quick questions, all optional. About a minute.</div>
        <div className="fq"><div className="b small">1. How useful was this experience?</div>
          <div className="row" style={{ gap: 6 }}>{[1, 2, 3, 4, 5].map((n) => <button key={n} className={`rate ${a.usefulness === n ? 'on' : ''}`} aria-pressed={a.usefulness === n} onClick={() => set({ usefulness: a.usefulness === n ? null : n })}>{n}</button>)}</div>
          <div className="between xs muted" style={{ marginTop: 3 }}><span>Not useful</span><span>Very useful</span></div></div>
        <div className="fq"><div className="b small">2. Would you use this feature when planning your next restaurant outing?</div><Choice opts={FUTURE} val={a.future_use} on={(v) => set({ future_use: v })} /></div>
        <div className="fq"><div className="b small">3. Which feature would you find most valuable?</div><Choice opts={features} val={a.valued_feature} on={(v) => set({ valued_feature: v })} /></div>
        <div className="fq"><div className="b small">4. What was the biggest problem or frustration?</div><Choice opts={problems} val={a.biggest_problem} on={(v) => set({ biggest_problem: v })} />
          {a.biggest_problem === 'other' && <input className="onb-text" maxLength={200} value={a.problem_other} onChange={(e) => set({ problem_other: e.target.value })} placeholder="What got in the way?" />}</div>
        <div className="fq"><div className="b small">5. What would you improve? <span className="muted">(optional)</span></div>
          <textarea className="onb-text" rows={3} maxLength={1000} value={a.improve} onChange={(e) => set({ improve: e.target.value })} placeholder="Please don’t include names or contact details" /></div>
        {profile.consent !== 'granted' && <label className="row small" style={{ gap: 8, margin: '6px 0' }}><input type="checkbox" checked={okConsent} onChange={(e) => setOkConsent(e.target.checked)} />I agree to send these answers anonymously for this research.</label>}
        {state === 'error' && <div className="toast critical" style={{ margin: '8px 0' }}>{err}</div>}
        <button className="btn block" disabled={state === 'sending' || !okConsent} onClick={send}>{state === 'sending' ? 'Saving…' : state === 'error' ? 'Try again' : 'Submit feedback'}</button>
        <button className="btn soft block" style={{ marginTop: 8 }} onClick={onClose}>Skip survey</button>
      </div>
    </div>
  );
}

function About({ onClose }: { onClose: () => void }) {
  const { profile } = useResearch();
  return (
    <div className="sheet-bg" onClick={onClose}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <div className="between"><div className="b" style={{ fontSize: 17 }}>About this research</div><button onClick={onClose} aria-label="Close"><X size={18} /></button></div>
      <p className="small">Dineout 360 is a student concept for Swiggy Food for Thought 2.0, tested with IIT Bombay students. It is not an official Swiggy service; everything you book, order or pay for here is simulated.</p>
      <p className="small"><b>What we record (only with consent):</b> anonymous events such as “opened the menu” or “confirmed a demo reservation”, with timestamps, the screen and the demo restaurant id; your optional survey answers; optional year-of-study group. <b>Never:</b> names, contact details, location, or what you type to the AI.</p>
      <p className="small">Anonymous ID: <code>{profile.visitorId.slice(0, 8)}</code> (quote it if you want your data deleted). Browser IDs aren’t verified people, so counts are approximate.</p>
      <div className="kv"><span>Research tracking</span><b>{profile.consent === 'granted' ? 'On' : 'Off'}</b></div>
      {profile.consent === 'granted'
        ? <button className="btn soft block" onClick={() => { updateProfile({ consent: 'declined' }); onClose(); }}>Withdraw consent — stop tracking</button>
        : <button className="btn block" onClick={() => { updateProfile({ consent: 'granted' }); track('research_consent_granted'); track('prototype_opened'); onClose(); }}>Take part in the research</button>}
      {!researchConfigured && <div className="xs muted" style={{ marginTop: 8 }}>This copy isn’t connected to a research database, so nothing leaves your browser.</div>}
    </div></div>
  );
}

export default function StudentApp() {
  const { profile, attempt } = useResearch();
  const [fb, setFb] = useState<null | 'done' | 'stopped' | 'explore'>(null);
  const [about, setAbout] = useState(false);
  const screen = useStore((s) => s.screen);
  const ticket = useStore((s) => activeTicket(s));
  const cmpAt = useStore((s) => s.delayCompare?.at ?? null);
  const autoPartner = useStore((s) => s.autoPartner);
  const shownDone = useRef(false);

  useEffect(() => {
    enableTracking(true);
    act.set({ autoPartner: true });
    if (!getState().clock.running) clock.play();
    if (getProfile().consent === 'granted') track('prototype_opened');
    const onErr = (e: ErrorEvent) => reportError(e.error ?? e.message);
    const onRej = (e: PromiseRejectionEvent) => reportError(e.reason);
    window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onRej);
    return () => { enableTracking(false); window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onRej); void flush(); };
  }, []);
  useEffect(() => { setScreen(screen); }, [screen]);
  // Simulated partner (public test only): accepts a new preorder a few seconds after it arrives.
  useEffect(() => {
    if (!ticket || ticket.status !== 'submitted' || !autoPartner) return;
    const id = setTimeout(() => { const t = activeTicket(getState()); if (t && t.status === 'submitted') act.accept(t.id); }, 3500);
    return () => clearTimeout(id);
  }, [ticket?.id, ticket?.status, ticket?.version, autoPartner]);
  const res = useStore((s) => s.reservations.find((r) => r.id === s.activeResId));
  useEffect(() => { if (ticket && ['accepted', 'preparing', 'ready'].includes(ticket.status)) track('restaurant_preorder_accepted', { restaurantId: res?.restaurantId, onceKey: `acc:${ticket.id}:${ticket.version}` }); }, [ticket?.status, ticket?.version]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!cmpAt || !ticket) return;
    const before = getState().delayCompare!.before; const after = ticket.items.filter((i) => i.status === 'queued').map((i) => i.plannedStart);
    const shift = after.length ? Math.round((Math.min(...after) - before.prepStart) / 60000) : 0;
    track('kitchen_schedule_updated', { restaurantId: res?.restaurantId, onceKey: `ksu:${cmpAt}`, props: { shift_min: shift, fired_before: before.dishes.filter((d) => d.status !== 'queued').length } });
  }, [cmpAt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (attempt?.completedAt && !shownDone.current) { shownDone.current = true; setTimeout(() => setFb('done'), 1200); } }, [attempt?.completedAt]);

  const onboarding = !profile.onboarded;
  return (
    <div className="student">
      <div className="student-bar">
        <span className="row" style={{ gap: 8 }}><span className="logo-sm">🍽</span><b>Dineout 360</b><span className="xs muted">concept prototype • not an official Swiggy service</span></span>
        <button className="xs b" onClick={() => setAbout(true)}>About this research</button>
      </div>
      <div className="solo">
        <Phone
          top={!onboarding ? <TaskBar onFeedback={(w) => setFb(w)} /> : null}
          overlay={<>
            {onboarding && <Onboarding />}
            {fb && <Feedback why={fb} onClose={() => { if (fb === 'done') endAttempt('finished'); setFb(null); }} />}
            {about && <About onClose={() => setAbout(false)} />}
          </>}
        />
      </div>
      {lastSendError && profile.internal && <div className="xs" style={{ position: 'fixed', bottom: 4, left: 4, color: 'var(--red)' }}>team debug: {lastSendError} • session {getSession().id.slice(0, 8)}</div>}
    </div>
  );
}
